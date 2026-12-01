/* cv-worker.js: OpenCV.js motion-detection worker (CLASSIC worker, uses importScripts).
 *
 * Owners:
 *   - Load/ready, Mat lifecycle, messaging (everything outside the PIPELINE block): webassembly-expert (Kai)
 *   - The PIPELINE block near the end of this file (between its start and end marker lines): opencv-js-expert (Iris)
 *
 * Create it with   new Worker('/js/cv-worker.js')              → loads A (self-hosted), falls back to B (CDN)
 *                  new Worker('/js/cv-worker.js?opencv=cdn')   → forces B (used by the main thread after a 45 s load timeout)
 *   Dev only:      add `debug=1` to enable {type:'debug-stats'|'debug-hang'|'debug-throw'}.
 *
 * Protocol (CLAUDE.md "Contracts", frozen):
 *   main → worker  {type:'init', w, h, settings} · {type:'frame', bmp, t} (bmp transferred) · {type:'settings', settings}
 *                  {type:'reset'} · {type:'stop'}
 *   worker → main  {type:'ready', version, source:'self'|'cdn'}
 *                  {type:'result', boxes:[{x,y,width,height}], motionPct, motionAreaPx, state, ms, w, h, t}
 *                  {type:'error', message, fatal, stage:'load'|'init'|'frame'}
 *   Every `frame` gets exactly one reply (`result` or `error`), except while the dev-only debug-hang is active.
 *   init/settings/reset/stop reply only on error. Errors also carry `op` (the message type that failed) and load
 *   errors carry `source`; both are additive fields.
 *   `fatal:true` means "this worker can't recover: terminate it and create a new one" (load failure, or the Wasm
 *   runtime aborted, e.g. out of memory).
 */
'use strict';

// === LOAD / READY (webassembly-expert) =======================================================================
const OPENCV_SELF = '/vendor/opencv-4.12.0/opencv.js';
const OPENCV_CDN = 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js';
const READY_TIMEOUT_MS = 30000;
const MAX_DIM = 4096;                                   // sanity limit for init w/h

const PARAMS = new URLSearchParams(self.location.search);
const FORCE_CDN = PARAMS.get('opencv') === 'cdn';
const DEBUG = PARAMS.get('debug') === '1';

let source = FORCE_CDN ? 'cdn' : 'self';
let loadFailure = null;                                 // string once loading/initialization has failed for good

// importScripts is synchronous. A 404 or a non-JS MIME type (e.g. text/html from a rewrite) throws NetworkError;
// a JS-typed non-JS body throws SyntaxError (both verified in knowledge/webassembly-expert/examples/03).
try {
  if (FORCE_CDN) {
    importScripts(OPENCV_CDN);
  } else {
    try {
      importScripts(OPENCV_SELF);
    } catch (errA) {
      console.warn(`[cv-worker] self-hosted opencv.js failed (${errName(errA)}); loading CDN backup`);
      source = 'cdn';
      importScripts(OPENCV_CDN);
    }
  }
} catch (errLoad) {
  loadFailure = `Could not load opencv.js from ${source === 'cdn' ? 'the CDN backup' : 'this site'}: ${errName(errLoad)}`;
}

function errName(e) {
  return e && e.name ? `${e.name}: ${e.message}` : String(e);
}

/**
 * Resolve with the initialized `cv` object, or reject after `ms`.
 * TRAP (verified with this exact 4.12 build): the prebuilt glue defines a legacy `Module.then(func)`. Resolving a
 * Promise with an object that has `.then` makes the engine call it forever, so strip it before resolving.
 */
function cvReady(ms = READY_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => { settled = true; reject(new Error(`OpenCV.js init timeout after ${ms / 1000} s`)); }, ms);
    const done = (c) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (c && typeof c.then === 'function') {
        try { delete c.then; } catch (_) { /* non-configurable: fall through */ }
        if (typeof c.then === 'function') c.then = undefined;
      }
      self.cv = c;
      resolve(c);
    };
    const fail = (e) => { if (!settled) { settled = true; clearTimeout(timer); reject(e); } };
    const c = self.cv;
    if (!c) return fail(new Error('opencv.js loaded but the global `cv` is missing'));
    if (c instanceof Promise) return void c.then(done, fail);   // MODULARIZE builds that export a Promise
    if (c.Mat) return done(c);                                  // already initialized: never wait for an event that already fired
    c.onRuntimeInitialized = () => done(c);                     // prebuilt 4.x builds
  });
}

let cvLib = null;                                       // the initialized `cv`, set once ready
let opencvVersion = null;
const pending = [];                                     // init/settings/reset/stop received before ready (replayed in order)

if (loadFailure) {
  post({ type: 'error', fatal: true, stage: 'load', op: 'load', source, message: loadFailure });
} else {
  cvReady().then((c) => {
    cvLib = c;
    opencvVersion = readVersion(c);
    if (DEBUG) installHandleCounter(c);
    post({ type: 'ready', version: opencvVersion, source });
    while (pending.length) handleMessage(pending.shift());
  }).catch((err) => {
    loadFailure = `OpenCV.js failed to initialize (${source}): ${errorText(err)}`;
    pending.length = 0;
    post({ type: 'error', fatal: true, stage: 'load', op: 'load', source, message: loadFailure });
  });
}

function readVersion(c) {
  try {
    if (typeof c.getVersionString === 'function') return String(c.getVersionString()).trim();
  } catch (_) { /* ignore */ }
  try {
    const m = /OpenCV\s+(\d+\.\d+\.\d+)/.exec(c.getBuildInformation());
    if (m) return m[1];
  } catch (_) { /* ignore */ }
  return 'unknown';
}

// === MAT LIFECYCLE + FRAME BUFFER (webassembly-expert) ======================================================
// The framework owns `src` (CV_8UC4, h×w), the OffscreenCanvas used to read pixels, and the settings object.
// The pipeline owns every other Mat (allocated in allocatePipeline, freed in disposePipeline).
const DEFAULT_SETTINGS = Object.freeze({ sensitivity: 50, minSizePct: 1, mode: 'running-average' }); // mirrors /js/ui/config.js
const MODES = ['running-average', 'mog2'];
const STATES = ['warming-up', 'watching', 'motion'];

let W = 0, H = 0;
let canvas = null, ctx2d = null;
let src = null;
let inited = false;
let settings = normalizeSettings({});
let brokenReason = null;                                // set after a Wasm abort: every later message fails fatally
let framesProcessed = 0;
let debugHang = false, debugThrowNext = false;

function clamp(v, lo, hi, dflt) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
}

/** Complete, clamped settings object (contract ranges: sensitivity 1–100, minSizePct 0.1–10, mode). */
function normalizeSettings(s) {
  const o = s && typeof s === 'object' ? s : {};
  return {
    sensitivity: clamp(o.sensitivity, 1, 100, DEFAULT_SETTINGS.sensitivity),
    minSizePct: clamp(o.minSizePct, 0.1, 10, DEFAULT_SETTINGS.minSizePct),
    mode: MODES.includes(o.mode) ? o.mode : DEFAULT_SETTINGS.mode,
  };
}

function allocateAll(w, h) {
  disposeAll();
  W = w; H = h;
  canvas = new OffscreenCanvas(w, h);
  ctx2d = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx2d) throw new Error('OffscreenCanvas 2D context unavailable');
  src = new cvLib.Mat(h, w, cvLib.CV_8UC4);
  allocatePipeline(cvLib, w, h, settings);
  inited = true;
}

/** Delete every Wasm allocation (pipeline first, then src). Idempotent; reports the first error after cleaning up. */
function disposeAll() {
  let firstErr = null;
  inited = false;
  try { disposePipeline(); } catch (e) { firstErr = e; }
  try { if (src && !src.isDeleted()) src.delete(); } catch (e) { firstErr = firstErr || e; }
  src = null; ctx2d = null; canvas = null; W = 0; H = 0;
  if (firstErr) throw firstErr;
}

// === MESSAGING (webassembly-expert) =========================================================================
function post(msg) {
  self.postMessage(msg);
}

/** Turn anything thrown (Error, string, or an OpenCV C++ exception pointer: a number) into readable text. */
function errorText(err) {
  if (typeof err === 'number') {
    try {
      const ex = cvLib && typeof cvLib.exceptionFromPtr === 'function' ? cvLib.exceptionFromPtr(err) : null;
      if (ex && ex.msg) return `OpenCV exception: ${String(ex.msg).trim()}`;
    } catch (_) { /* fall through */ }
    return `OpenCV exception (code ${err})`;
  }
  if (err && typeof err === 'object' && 'message' in err) return err.name ? `${err.name}: ${err.message}` : String(err.message);
  return String(err);
}

/** A Wasm abort (OOM, unreachable, Emscripten abort) leaves this OpenCV instance unusable: the worker must be replaced. */
function isFatalRuntimeError(err, text) {
  return (typeof WebAssembly !== 'undefined' && err instanceof WebAssembly.RuntimeError)
    || /\babort|out of memory|cannot enlarge memory/i.test(text);
}

function postError(err, stage, op) {
  const message = errorText(err);
  let fatal = false;
  if (brokenReason || isFatalRuntimeError(err, message)) {
    fatal = true;
    brokenReason = brokenReason || message;
  }
  try {
    post({ type: 'error', message, fatal, stage, op });
  } catch (e) {
    post({ type: 'error', message: String(message), fatal, stage, op: String(op) });
  }
}

function closeBitmap(bmp) {
  try { if (bmp && typeof bmp.close === 'function') bmp.close(); } catch (_) { /* already closed/detached */ }
}

self.onmessage = (ev) => {
  const msg = ev.data;
  try {
    handleMessage(msg);
  } catch (err) {
    // Last-resort guard: handleMessage catches per branch, so this only runs on a bug in the guards themselves.
    if (msg && msg.type === 'frame') closeBitmap(msg.bmp);
    postError(err, msg && msg.type === 'frame' ? 'frame' : 'init', msg && msg.type);
  }
};

self.onmessageerror = () => {
  // A message that could not be deserialized. We can't know if it was a frame, but the main thread may be waiting
  // for a frame reply, so answer as a frame error (one frame in flight → this is the frame it waits for).
  post({ type: 'error', message: 'messageerror: could not deserialize message', fatal: false, stage: 'frame', op: 'frame' });
};

function handleMessage(msg) {
  const type = msg && typeof msg.type === 'string' ? msg.type : '';

  if (type.startsWith('debug-')) {
    if (DEBUG) handleDebug(msg);
    return;                                             // ignored in production
  }

  if (type === 'frame') return onFrame(msg);

  if (!cvLib) {
    if (loadFailure) {
      if (type === 'init' || type === 'settings' || type === 'reset') {
        post({ type: 'error', message: loadFailure, fatal: true, stage: 'load', op: type, source });
      }
      return;
    }
    if (type === 'init' || type === 'settings' || type === 'reset' || type === 'stop') pending.push(msg);
    return;
  }

  try {
    if (brokenReason) throw new Error(`OpenCV runtime aborted earlier (${brokenReason}); restart the worker`);
    switch (type) {
      case 'init': return onInit(msg);
      case 'settings': return onSettings(msg);
      case 'reset': return onReset();
      case 'stop': return onStop();
      default:
        console.warn('[cv-worker] ignoring unknown message type', type);
    }
  } catch (err) {
    if (type === 'init') { try { disposeAll(); } catch (_) { /* best effort */ } }
    postError(err, 'init', type);
  }
}

function onInit(msg) {
  const w = msg.w, h = msg.h;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > MAX_DIM || h > MAX_DIM) {
    throw new RangeError(`init: w and h must be integers in 1..${MAX_DIM}, got ${w}×${h}`);
  }
  settings = normalizeSettings({ ...settings, ...(msg.settings || {}) });
  allocateAll(w, h);
}

function onSettings(msg) {
  const prev = settings;
  const next = normalizeSettings({ ...prev, ...(msg.settings || {}) });
  settings = next;
  if (!inited) return;                                  // applied by allocatePipeline at the next init
  const r = updatePipelineSettings(cvLib, prev, next);
  if (r && r.relearn) resetPipeline(cvLib);
}

function onReset() {
  if (inited) resetPipeline(cvLib);
}

function onStop() {
  debugHang = false;
  disposeAll();
}

function onFrame(msg) {
  const t0 = performance.now();
  const bmp = msg.bmp;
  try {
    if (debugHang) return;                              // dev-only: simulate a stuck worker (no reply)
    if (!cvLib && loadFailure) {
      return post({ type: 'error', message: loadFailure, fatal: true, stage: 'load', op: 'frame', source }); // stage 'load' → client does CDN fallback, not a restart
    }
    if (!cvLib) throw new Error('OpenCV.js is not ready yet');
    if (brokenReason) throw new Error(`OpenCV runtime aborted earlier (${brokenReason}); restart the worker`);
    if (!inited) throw new Error('frame received before init (or after stop)');
    if (!bmp || typeof bmp.width !== 'number' || typeof bmp.close !== 'function') {
      throw new TypeError('frame.bmp must be a transferred ImageBitmap');
    }
    if (bmp.width !== W || bmp.height !== H) {
      throw new RangeError(`frame size ${bmp.width}×${bmp.height} does not match init size ${W}×${H}`);
    }
    ctx2d.drawImage(bmp, 0, 0);
    bmp.close();                                        // free the bitmap's pixels as early as possible
    const img = ctx2d.getImageData(0, 0, W, H);
    src.data.set(img.data);                             // one copy into the Wasm heap (src.data is a fresh view each access)

    if (debugThrowNext) { debugThrowNext = false; debugOpenCvThrow(); }

    const r = processFrame(cvLib, src, settings);
    const out = checkResult(r);
    framesProcessed++;
    post({
      type: 'result', boxes: out.boxes, motionPct: out.motionPct, motionAreaPx: out.motionAreaPx, state: out.state,
      ms: Math.round((performance.now() - t0) * 100) / 100, w: W, h: H, t: msg.t,
    });
  } catch (err) {
    postError(err, 'frame', 'frame');
  } finally {
    closeBitmap(bmp);
  }
}

/** Validate and copy the pipeline's answer into plain, contract-shaped data (no cv objects cross postMessage). */
function checkResult(r) {
  if (!r || typeof r !== 'object') throw new TypeError('processFrame returned no result');
  if (!Array.isArray(r.boxes)) throw new TypeError('processFrame: boxes must be an array');
  const boxes = r.boxes.map((b) => ({ x: +b.x, y: +b.y, width: +b.width, height: +b.height }));
  if (boxes.some((b) => ![b.x, b.y, b.width, b.height].every(Number.isFinite))) {
    throw new TypeError('processFrame: every box needs finite x, y, width, height');
  }
  const motionPct = Number(r.motionPct), motionAreaPx = Number(r.motionAreaPx);
  if (!Number.isFinite(motionPct) || !Number.isFinite(motionAreaPx)) {
    throw new TypeError('processFrame: motionPct and motionAreaPx must be finite numbers');
  }
  if (!STATES.includes(r.state)) throw new TypeError(`processFrame: invalid state ${JSON.stringify(r.state)}`);
  return { boxes, motionPct, motionAreaPx, state: r.state };
}

// === DEV ONLY (?debug=1) ======================================================================================
// Live Embind handle counter. Every Embind object (Mat, MatVector, BackgroundSubtractorMOG2, …) is created by the
// glue through Object.create(prototype, {$$: …}) and freed through ClassHandle.prototype.delete. Hooking both
// counts ALL handles, including ones the pipeline makes (contours.get(i), getStructuringElement, clone, …), so a
// forgotten delete shows up as a growing count. Installed only with ?debug=1.
let liveHandles = null;

function installHandleCounter(c) {
  const classHandleProto = Object.getPrototypeOf(c.Mat.prototype);
  if (!classHandleProto || typeof classHandleProto.delete !== 'function') return;
  liveHandles = new Map();
  const origCreate = Object.create;
  Object.create = function (proto, props) {
    const o = origCreate.call(Object, proto, props);
    if (props && props.$$ && proto && classHandleProto.isPrototypeOf(o)) {
      let name = 'unknown';
      try { name = props.$$.value.ptrType.registeredClass.name; } catch (_) { /* keep unknown */ }
      liveHandles.set(o, name);
    }
    return o;
  };
  const origDelete = classHandleProto.delete;
  classHandleProto.delete = function () {
    origDelete.call(this);
    liveHandles.delete(this);
  };
}

function debugStats() {
  const byType = {};
  if (liveHandles) for (const n of liveHandles.values()) byType[n] = (byType[n] || 0) + 1;
  let heapBytes = null;
  try {
    const heap = cvLib && (cvLib.HEAPU8 || cvLib.HEAP8);
    if (heap) heapBytes = heap.buffer.byteLength;
  } catch (_) { /* not exposed */ }
  return {
    type: 'debug-stats', liveHandles: liveHandles ? liveHandles.size : null, byType, heapBytes,
    framesProcessed, inited, w: W, h: H, source, version: opencvVersion, ready: !!cvLib, loadFailure, brokenReason,
    settings,
  };
}

/** Make OpenCV itself throw (cvtColor on an empty Mat) to exercise the numeric-exception conversion path. */
function debugOpenCvThrow() {
  const empty = new cvLib.Mat();
  const out = new cvLib.Mat();
  try { cvLib.cvtColor(empty, out, cvLib.COLOR_RGBA2GRAY); }
  finally { empty.delete(); out.delete(); }
}

function handleDebug(msg) {
  try {
    switch (msg.type) {
      case 'debug-stats': return post(debugStats());
      case 'debug-hang': debugHang = true; return;     // frames are closed but never answered → watchdog test
      case 'debug-throw': debugThrowNext = true; return;
      default: return;
    }
  } catch (err) {
    postError(err, 'init', msg.type);
  }
}

// === PIPELINE (opencv-js-expert) ===
// Owner: opencv-js-expert (Iris). The framework above calls exactly these five functions. Everything else in this
// block (persistent Mats, kernels, MOG2, warm-up counters, helpers) is private to the pipeline.
//
//   allocatePipeline(cv, w, h, settings) → void
//       Called on every `init`, after the framework has called disposePipeline(). Allocate ALL persistent
//       Mats / MatVectors / kernels / MOG2 here and keep them in `let`s inside this block. Store a copy of
//       `settings` (complete and clamped). Start in warm-up.
//
//   processFrame(cv, srcRGBA, settings) → { boxes, motionPct, motionAreaPx, state }
//       srcRGBA: framework-owned cv.Mat, CV_8UC4, h×w, already holding this frame's pixels. Treat it as
//       READ-ONLY: never delete it, never reassign or resize it.
//       boxes: [{x, y, width, height}] in processing pixels (0..w, 0..h).
//       motionPct: motion area as a percentage of the frame, 0–100. motionAreaPx: motion area in pixels.
//       state: 'warming-up' | 'watching' | 'motion'. Report 'warming-up' during model warm-up after
//       allocate and after every resetPipeline (CLAUDE.md: no alerts or saves while warming up).
//       No per-frame Mats without try/finally delete; delete every contours.get(i).
//       Throwing is fine: the framework catches it and replies error{stage:'frame'}.
//
//   updatePipelineSettings(cv, prev, next) → { relearn: boolean }
//       Called on `settings` only while initialized. `next` is complete and clamped. Store it and apply cheap
//       changes (threshold, min area). Return relearn:true when the background model must be rebuilt (mode
//       change; MOG2 sensitivity change, since MOG2 has no setters). The framework then calls resetPipeline(cv).
//       Do not reset inside this function.
//
//   resetPipeline(cv) → void
//       Re-learn the background from the next frame, using the stored settings (for MOG2: delete + recreate).
//       Enter warm-up. Called on `reset` and after updatePipelineSettings returned relearn:true.
//
//   disposePipeline() → void
//       Delete everything this block owns (guard `m && !m.isDeleted()`), set refs to null. Must be idempotent and
//       safe before any allocate (it runs on stop, before every init, and after a failed init).
//
// Memory check: with ?debug=1, {type:'debug-stats'} returns liveHandles. After init it must equal
// 1 (src) + your persistent handle count, stay constant across frames, and be 0 after `stop`.

let pipeSettings = null;                                // STUB state

function allocatePipeline(cv, w, h, s) {               // STUB: allocates nothing
  pipeSettings = { ...s };
}

function processFrame(cv, srcRGBA, s) {                 // STUB: no motion detection yet
  return { boxes: [], motionPct: 0, motionAreaPx: 0, state: 'watching' };
}

function updatePipelineSettings(cv, prev, next) {      // STUB
  pipeSettings = { ...next };
  return { relearn: false };
}

function resetPipeline(cv) {                            // STUB
}

function disposePipeline() {                            // STUB: nothing to free
  pipeSettings = null;
}
// === END PIPELINE ===
