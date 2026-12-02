// camera.js - camera (getUserMedia), frame pump to the CV worker, overlay and JPEG snapshots.
// Owner: camera-media-expert. Contract: CLAUDE.md ("camera.js exports" + "Worker messages").
// Rules: camera opens on the main thread only; audio:false; one frame in flight; every ImageBitmap is
// transferred or closed; tracks stop on Stop and pagehide. See docs/03-webcam-getusermedia.md.

const DEFAULT_VIDEO_CONSTRAINTS = {
  width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 30 }, facingMode: 'user',
};
const WATCHDOG_MS = 5000;     // no reply to a frame for this long -> restart the worker
const LOAD_TIMEOUT_MS = 45000; // no `ready` for this long -> recreate with ?opencv=cdn
const METADATA_TIMEOUT_MS = 10000;

// ---------------------------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------------------------

const streamCleanups = new WeakMap(); // stream -> cleanup (pagehide + track `ended` listeners)

const abortError = (msg = 'Camera request cancelled.') => new DOMException(msg, 'AbortError');

/**
 * Open the camera on the main thread. Call from a user gesture (the Start button).
 * Rejects with the ORIGINAL DOMException from getUserMedia (NotAllowedError, NotFoundError,
 * NotReadableError, ...) so the UI can map `err.name`. Unknown names (e.g. NotSupportedError) must be
 * handled by callers as a generic camera error. Special cases:
 *  - OverconstrainedError: retried exactly once, silently, with `{video:true}`.
 *  - Insecure context / no API: DOMException 'SecurityError' / 'NotSupportedError'.
 *  - `play()` rejection (autoplay policy etc.) is NOT surfaced as NotAllowedError (that name means
 *    "camera permission denied"). It is wrapped as DOMException('AbortError') with a "video could not
 *    start" message; the original error is in `err.cause`. Tracks are stopped first.
 *  - `opts.signal`: aborting rejects PROMPTLY with AbortError, even while the permission prompt is
 *    open (getUserMedia itself cannot be cancelled). If the user grants later, the late stream is
 *    stopped immediately so the camera light never stays on for an abandoned request.
 *  - `opts.onEnded`: called once if the video track ends mid-session (camera unplugged, taken by
 *    another app: "CameraLost"). Not called by stopCamera().
 * @param {HTMLVideoElement} videoEl
 * @param {MediaTrackConstraints | {video: any}} [constraints] video constraints (or a full
 *        getUserMedia dict with a `video` key). `audio` is always forced to false.
 * @param {{signal?: AbortSignal, onEnded?: (ev: Event) => void}} [opts]
 * @returns {Promise<MediaStream>}
 */
export async function startCamera(videoEl, constraints, opts = {}) {
  if (!globalThis.isSecureContext) throw new DOMException('Camera needs HTTPS or localhost.', 'SecurityError');
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('Camera API is not available.', 'NotSupportedError');
  const { signal, onEnded } = opts;
  if (signal?.aborted) throw abortError();

  let video = DEFAULT_VIDEO_CONSTRAINTS;
  if (constraints) video = ('video' in constraints) ? (constraints.video || true) : constraints;

  // Race getUserMedia against the abort signal. A stream that arrives after abort is stopped.
  let onAbort;
  const aborted = new Promise((_, reject) => {
    if (!signal) return;
    onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
  });
  aborted.catch(() => {}); // avoid an unhandled rejection when nothing is racing any more
  const request = (v) => {
    const p = navigator.mediaDevices.getUserMedia({ audio: false, video: v });
    p.then((late) => { if (signal?.aborted) stopCamera(late); }, () => {});
    return signal ? Promise.race([p, aborted]) : p;
  };

  let stream;
  try {
    try {
      stream = await request(video);
    } catch (err) {
      if (err?.name !== 'OverconstrainedError' || video === true) throw err;
      stream = await request(true);       // M4: one silent retry with any camera
    }
    if (signal?.aborted) { stopCamera(stream); throw abortError(); }

    videoEl.muted = true;               // required for autoplay; there is no audio anyway
    videoEl.playsInline = true;         // iOS Safari: do not go fullscreen
    videoEl.setAttribute('playsinline', '');
    const meta = new Promise((resolve, reject) => {
      if (videoEl.readyState >= 1 && videoEl.srcObject === stream) return resolve();
      const timer = setTimeout(() => reject(new DOMException('Camera gave no video.', 'AbortError')), METADATA_TIMEOUT_MS);
      videoEl.addEventListener('loadedmetadata', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
    meta.catch(() => {});
    videoEl.srcObject = stream;
    await meta;
    try { await videoEl.play(); } catch (e) {
      const wrapped = new DOMException(`The camera video could not start playing (${e?.name ?? 'error'}).`, 'AbortError');
      wrapped.cause = e;
      throw wrapped;
    }
    if (signal?.aborted) throw abortError();
  } catch (err) {
    if (stream) { stopCamera(stream); videoEl.srcObject = null; }
    throw err;
  } finally {
    if (signal && onAbort) signal.removeEventListener('abort', onAbort);
  }

  const onHide = () => stopCamera(stream);
  addEventListener('pagehide', onHide);
  const track = stream.getVideoTracks()[0];
  const endedHandler = (ev) => { try { onEnded?.(ev); } catch (e) { console.error(e); } };
  if (onEnded && track) track.addEventListener('ended', endedHandler, { once: true });
  streamCleanups.set(stream, () => {
    removeEventListener('pagehide', onHide);
    track?.removeEventListener('ended', endedHandler);
  });
  return stream;
}

/** Stop every track (camera light off). Safe to call twice / with null. Does not fire `onEnded`. */
export function stopCamera(stream) {
  if (!stream) return;
  streamCleanups.get(stream)?.();       // detach listeners first (stop() does not fire `ended`, but be safe)
  streamCleanups.delete(stream);
  for (const t of stream.getTracks()) t.stop();
}

// ---------------------------------------------------------------------------------------------
// Detector: worker client + frame pump
// ---------------------------------------------------------------------------------------------

function withCdnParam(url) {
  const u = new URL(url, location.href);
  u.searchParams.set('opencv', 'cdn');
  return u.href;
}

function percentile(sortedAsc, p) {
  if (!sortedAsc.length) return 0;
  return sortedAsc[Math.min(sortedAsc.length - 1, Math.ceil(p * sortedAsc.length) - 1)];
}

const FATAL_RESTART_CAP = 3, FATAL_RESTART_WINDOW_MS = 60000;
const STALL_MS = 1000, INIT_HOLD_MS = 300;

/**
 * Create the detector (worker client + frame pump). Nothing runs until start().
 * Callbacks: onReady({version, source}), onResult(result) (worker result unchanged, incl. `state`),
 * onError({message, fatal, stage}), onRestart(count, reason) with reason 'watchdog' | 'manual' |
 * 'fatal' | 'worker.onerror' | 'worker.onmessageerror', onFallback() when recreated with
 * ?opencv=cdn. By default the detector also draws boxes on `overlay` (autoDraw:false to disable).
 * The detector never saves events.
 *
 * Methods: start(), stop() (terminates the worker, removes listeners; start() may be called again),
 * destroy() (= stop()), updateSettings(s), restart() (manual; no-op unless running), reset() (posts
 * {type:'reset'}; also called automatically when a hidden tab becomes visible), retryLoad() (retry
 * with the primary source first; not counted as a restart), stats().
 * Fatal non-load worker errors auto-restart the worker (max 3 per 60 s); past the cap the pump stops
 * and a fatal onError is sent so the UI can offer "Restart detector" (restart() / retryLoad()).
 * @param {{video: HTMLVideoElement, overlay?: HTMLCanvasElement, width?: number, height?: number,
 *   fps?: number, settings: object, onReady?: Function, onResult?: Function, onError?: Function,
 *   onRestart?: Function, onFallback?: Function, workerUrl?: string, autoDraw?: boolean,
 *   timeouts?: {watchdogMs?: number, loadMs?: number}}} o  `timeouts` exists for tests only.
 */
export function createDetector({
  video, overlay, width = 320, height = 240, fps = 12, settings,
  onReady, onResult, onError, onRestart, onFallback,
  workerUrl = '/js/cv-worker.js', autoDraw = true, timeouts = {},
}) {
  const watchdogMs = timeouts.watchdogMs ?? WATCHDOG_MS;
  const loadMs = timeouts.loadMs ?? LOAD_TIMEOUT_MS;
  const interval = 1000 / fps;

  let worker = null;
  let running = false;
  let ready = false;          // worker sent `ready` and we posted `init`
  let failed = false;         // fatal error: pump stays off until restart()/retryLoad()
  let busy = false;           // a frame is in flight
  let inflightT = null;       // `t` of the frame in flight; replies with another t are stale
  let useCdn = false;
  let source = null, version = null;
  let restarts = 0, lastRestartReason = null;
  let restartTimes = [];      // automatic restarts, for the 3-in-60-s storm guard
  let lastReplyAt = 0, nextDue = 0, initErrors = 0;
  const normSettings = (st) => (st && st.sensitivity != null ? { ...st, sensitivity: Math.round(st.sensitivity) } : st);
  let curSettings = normSettings(settings);
  let loadTimer = 0, watchdogTimer = 0, timerId = 0, rvfcId = 0, stallTimer = 0, scheduled = false;
  let paused = false, wasPaused = false, listening = false;
  const msSamples = [];       // worker-reported ms, last 60
  const replyTimes = [];      // performance.now() of recent replies, for fps
  let fallbackCanvas = null;

  const safe = (fn, ...a) => { try { fn?.(...a); } catch (e) { console.error(e); } };

  // ---- worker lifecycle ----
  function killWorker() {
    clearTimeout(loadTimer); clearTimeout(watchdogTimer);
    busy = false; inflightT = null; ready = false; initErrors = 0;
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      // Note: a `stop` posted right before terminate() is never processed (terminate is immediate).
      // It is a courtesy for a worker that is about to be GC'd, nothing depends on it.
      try { worker.postMessage({ type: 'stop' }); } catch { /* ignore */ }
      worker.terminate();
      worker = null;
    }
  }

  function spawn() {
    killWorker();
    failed = false;
    const url = useCdn ? withCdnParam(workerUrl) : workerUrl;
    let w;
    try { w = new Worker(url); } catch (e) {
      failed = true;
      safe(onError, { message: `Could not start the detector: ${e?.message ?? e}`, fatal: true, stage: 'load' });
      return;
    }
    worker = w;
    w.onmessage = (ev) => { if (worker === w) onWorkerMessage(ev.data); };
    w.onerror = (ev) => {
      if (worker !== w) return;
      console.error('worker error', ev?.message);
      // Before `ready` the script failed to load/parse (404, MIME, CSP): that is a load failure, not a
      // crash. Restarting here would loop forever on a missing file.
      if (!ready) { clearTimeout(loadTimer); onLoadFailure('The detector script failed to load.'); }
      else restartWorker('worker.onerror');
    };
    w.onmessageerror = () => {
      if (worker !== w) return;
      console.error('worker messageerror');
      if (ready) restartWorker('worker.onmessageerror');
    };
    loadTimer = setTimeout(onLoadTimeout, loadMs);
  }

  function onLoadTimeout() {
    if (ready || !worker) return;
    onLoadFailure('The detector did not load in time.');
  }

  /** Load failed (timeout / script error): try the CDN copy once, then give up with a fatal error. */
  function onLoadFailure(message) {
    if (!useCdn) { switchToCdn(); return; }
    failed = true;
    killWorker();
    safe(onError, { message, fatal: true, stage: 'load' });
  }

  function switchToCdn() {
    useCdn = true;
    safe(onFallback);
    spawn();
    if (running) schedule();
  }

  /**
   * Replace the worker. Automatic reasons (watchdog, fatal, worker.onerror/onmessageerror) share a
   * storm guard: at most 3 restarts in 60 s (docs/02 §3 step 8); past that the pump stops and a fatal
   * onError is sent so the UI can offer "Restart detector" (manual restart() clears the guard).
   * `beforeRestart` runs only if the restart really happens. Returns false if the guard blocked it.
   */
  function restartWorker(reason, beforeRestart) {
    if (reason === 'manual') restartTimes = [];
    else {
      const now = performance.now();
      restartTimes = restartTimes.filter(t => now - t < FATAL_RESTART_WINDOW_MS);
      if (restartTimes.length >= FATAL_RESTART_CAP) {
        failed = true; killWorker();
        safe(onError, { message: `The detector keeps failing (${reason}).`, fatal: true, stage: 'frame' });
        return false;
      }
      restartTimes.push(now);
    }
    safe(beforeRestart);
    restarts++; lastRestartReason = reason;
    spawn();
    safe(onRestart, restarts, reason);
    if (running) schedule();
    return true;
  }

  function onWorkerMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case 'ready':
        clearTimeout(loadTimer);
        source = msg.source ?? (useCdn ? 'cdn' : 'self');
        version = msg.version ?? null;
        worker.postMessage({ type: 'init', w: width, h: height, settings: curSettings });
        ready = true;
        safe(onReady, { version, source });
        if (running) schedule();
        break;
      case 'result': {
        // Only the reply to the frame in flight counts; a stale/duplicate reply must not free the pump.
        if (!busy || msg.t !== inflightT) break;
        busy = false; inflightT = null; initErrors = 0; clearTimeout(watchdogTimer);
        const now = performance.now();
        lastReplyAt = now;
        if (typeof msg.ms === 'number') { msSamples.push(msg.ms); if (msSamples.length > 60) msSamples.shift(); }
        replyTimes.push(now); while (replyTimes.length && now - replyTimes[0] > 2000) replyTimes.shift();
        if (autoDraw && overlay) drawBoxes(overlay, msg.boxes ?? [], msg.w ?? width, msg.h ?? height, { video });
        safe(onResult, msg);
        break;
      }
      case 'error':
        // The worker replies to every frame, even on error: an error IS the reply (docs/02 §3 step 4),
        // so it frees the pump just like a result.
        // An init/load error is NOT a frame reply, so it must not free a frame that is still in flight.
        // Only the reply to the pending frame frees it: an error echoing the pending frame's `t`, or
        // op:'messageerror' (the frame could not be deserialized, t:null). Errors for init/settings/
        // reset/load must not clear `busy`.
        if (busy && ((msg.t != null && msg.t === inflightT) || msg.op === 'messageerror')) {
          busy = false; inflightT = null; clearTimeout(watchdogTimer); lastReplyAt = performance.now();
        }
        if (!msg.fatal && (msg.stage === 'init' || msg.op === 'init')) { onInitError(msg); break; }
        if (msg.fatal && msg.stage === 'load' && (msg.source ?? 'self') === 'self' && !useCdn) { switchToCdn(); break; }
        if (msg.fatal) { onFatalError(msg); break; }
        safe(onError, { message: msg.message, fatal: false, stage: msg.stage });
        break;
      default: break;
    }
  }

  /**
   * A failed init leaves the worker un-inited (later frames would error "frame received before init").
   * Re-send init once and hold the pump for INIT_HOLD_MS; a second failure replaces the worker.
   */
  function onInitError(msg) {
    safe(onError, { message: msg.message, fatal: false, stage: 'init' });
    initErrors++;
    if (initErrors >= 2) { initErrors = 0; restartWorker('init-failed'); return; }
    nextDue = performance.now() + INIT_HOLD_MS;
    if (worker) worker.postMessage({ type: 'init', w: width, h: height, settings: curSettings });
  }

  /** Fatal non-load error (Wasm abort, OOM): the worker cannot recover, so replace it (storm-guarded). */
  function onFatalError(msg) {
    if (msg.stage === 'load') {          // already on CDN (or the worker reported cdn): nothing left to try
      failed = true; ready = false; killWorker();
      safe(onError, { message: msg.message, fatal: true, stage: 'load' });
      return;
    }
    restartWorker('fatal', () => safe(onError, { message: msg.message, fatal: true, stage: msg.stage, recovering: true }));
  }

  // ---- frame pump ----
  function cancelSchedule() {
    clearTimeout(timerId); clearTimeout(stallTimer);
    if (rvfcId && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(rvfcId);
    rvfcId = 0; timerId = 0; stallTimer = 0; scheduled = false;
  }
  function schedule() {
    if (scheduled || !running || paused) return;
    scheduled = true;
    if ('requestVideoFrameCallback' in video) {
      rvfcId = video.requestVideoFrameCallback(tick);
      // Safety net: rVFC can stall (no new video frames, some browsers). Tick anyway after STALL_MS.
      stallTimer = setTimeout(() => {
        if (video.cancelVideoFrameCallback && rvfcId) video.cancelVideoFrameCallback(rvfcId);
        tick();
      }, STALL_MS);
    } else timerId = setTimeout(tick, interval);
  }

  async function grabBitmap() {
    try {
      return await createImageBitmap(video, { resizeWidth: width, resizeHeight: height });
    } catch (e) {
      // Older browsers: resize options unsupported. Draw to a small canvas instead.
      if (!fallbackCanvas) { fallbackCanvas = document.createElement('canvas'); fallbackCanvas.width = width; fallbackCanvas.height = height; }
      fallbackCanvas.getContext('2d').drawImage(video, 0, 0, width, height);
      return createImageBitmap(fallbackCanvas);
    }
  }

  async function tick() {
    clearTimeout(stallTimer); clearTimeout(timerId);
    scheduled = false; rvfcId = 0; timerId = 0; stallTimer = 0;
    if (!running || paused) return;
    const now = performance.now();
    // Due-time accumulator: sends average `fps` even though rVFC fires at the camera's own rate.
    if (ready && !failed && !busy && worker && video.readyState >= 2 && video.videoWidth > 0 && now >= nextDue) {
      nextDue += interval;
      if (nextDue < now - interval) nextDue = now;     // we were idle/busy for a while: do not burst
      const w = worker;
      busy = true; inflightT = now;
      clearTimeout(watchdogTimer);
      watchdogTimer = setTimeout(() => { if (worker === w && busy) restartWorker('watchdog'); }, watchdogMs);
      let bmp = null;
      try {
        bmp = await grabBitmap();
        if (worker !== w || !running) { bmp.close(); bmp = null; if (worker === w) { busy = false; inflightT = null; clearTimeout(watchdogTimer); } }
        else { w.postMessage({ type: 'frame', bmp, t: now }, [bmp]); bmp = null; }
      } catch (e) {
        if (bmp) bmp.close();
        if (worker === w) { busy = false; inflightT = null; clearTimeout(watchdogTimer); }
        safe(onError, { message: `Could not read a camera frame: ${e?.message ?? e}`, fatal: false, stage: 'frame' });
      }
    }
    schedule();
  }

  function onVisibility() {
    if (document.hidden) { paused = true; wasPaused = true; cancelSchedule(); }
    else {
      paused = false;
      if (wasPaused) { wasPaused = false; postReset(); }   // background model is stale after a pause
      if (running) schedule();
    }
  }
  function postReset() { if (worker && ready) worker.postMessage({ type: 'reset' }); }
  // pagehide: full stop so state stays consistent (a bfcache restore needs an explicit start()).
  const onPageHide = () => { api.stop(); };

  const api = {
    /** Spawn the worker (if needed) and start pumping frames once it is ready. */
    start() {
      if (running) return;
      running = true; paused = document.hidden; wasPaused = false; nextDue = 0;
      if (!listening) {
        document.addEventListener('visibilitychange', onVisibility);
        addEventListener('pagehide', onPageHide);
        listening = true;
      }
      if (!worker) spawn();
      schedule();
    },
    /** Stop pumping, terminate the worker and remove listeners. Does NOT stop the camera tracks. */
    stop() {
      running = false;
      cancelSchedule();
      killWorker();
      if (listening) {
        document.removeEventListener('visibilitychange', onVisibility);
        removeEventListener('pagehide', onPageHide);
        listening = false;
      }
      if (overlay) overlay.getContext('2d').clearRect(0, 0, overlay.width, overlay.height);
    },
    /** Same as stop(); call when the detector is thrown away. */
    destroy() { api.stop(); },
    /** Post new settings to the worker (sent with `init` if it is not ready yet). */
    updateSettings(s) {
      curSettings = normSettings({ ...curSettings, ...s });
      if (worker && ready) worker.postMessage({ type: 'settings', settings: curSettings });
    },
    /** Manual restart (health panel button): new worker, re-init, counts as a restart. No-op unless running. */
    restart() { if (running) restartWorker('manual'); },
    /** Ask the worker to relearn the background ({type:'reset'}). */
    reset() { postReset(); },
    /** After a fatal load failure: retry with the PRIMARY source first. Not a restart (no count, no onRestart). */
    retryLoad() {
      useCdn = false; failed = false; restartTimes = [];
      if (!running) return;
      spawn();
      schedule();
    },
    stats() {
      const sorted = [...msSamples].sort((a, b) => a - b);
      const now = performance.now();
      const span = replyTimes.length > 1 ? (replyTimes[replyTimes.length - 1] - replyTimes[0]) / 1000 : 0;
      return {
        fps: span > 0 ? +((replyTimes.length - 1) / span).toFixed(1) : 0,
        msAvg: sorted.length ? +(sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(1) : 0,
        msP95: +percentile(sorted, 0.95).toFixed(1),
        restarts, lastRestartReason,
        lastReplyAgoMs: lastReplyAt ? Math.round(now - lastReplyAt) : null,
        source, version,
        inFlight: busy ? 1 : 0,
        paused,
      };
    },
  };
  return api;
}

// ---------------------------------------------------------------------------------------------
// Overlay
// ---------------------------------------------------------------------------------------------

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}
function boxStyle() {
  const stroke = cssVar('--box-stroke', '#ff3b30');
  const width = parseFloat(cssVar('--box-width', '3')) || 3;
  return { stroke, width };
}

/**
 * Draw boxes (in processing coordinates srcW x srcH) on the overlay canvas.
 * The overlay bitmap is sized to the VIDEO size (opts.video, else the <video> in the overlay's
 * parent, else srcW x srcH) so line widths stay constant; CSS scales both together.
 * Mirroring: if the video is mirrored by CSS (e.g. class `.mirrored { transform: scaleX(-1) }`),
 * the overlay gets the same computed transform, so boxes stay on the person. Snapshots are never
 * mirrored.
 * @param {HTMLCanvasElement} overlay
 * @param {{x:number,y:number,width:number,height:number}[]} boxes
 * @param {number} srcW @param {number} srcH
 * @param {{video?: HTMLVideoElement}} [opts]
 */
export function drawBoxes(overlay, boxes, srcW, srcH, opts = {}) {
  const video = opts.video ?? overlay.parentElement?.querySelector('video') ?? null;
  const W = video?.videoWidth || srcW;
  const H = video?.videoHeight || srcH;
  if (overlay.width !== W) overlay.width = W;     // assigning width/height clears; skip if unchanged
  if (overlay.height !== H) overlay.height = H;
  if (video) {
    const t = getComputedStyle(video).transform;
    const want = t && t !== 'none' ? t : '';
    if (overlay.style.transform !== want) overlay.style.transform = want;
  }
  const ctx = overlay.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  if (!boxes?.length) return;
  const { stroke, width } = boxStyle();
  const sx = W / srcW, sy = H / srcH;
  ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.lineJoin = 'round';
  for (const b of boxes) ctx.strokeRect(b.x * sx, b.y * sy, b.width * sx, b.height * sy);
}

// ---------------------------------------------------------------------------------------------
// Snapshots (JPEG). Always finish these BEFORE opening an IndexedDB transaction.
// ---------------------------------------------------------------------------------------------

function frameToCanvas(video, width) {
  if (!video.videoWidth || !video.videoHeight) throw new Error('Camera frame not ready.');
  const c = document.createElement('canvas');
  c.width = width; c.height = Math.round(width * video.videoHeight / video.videoWidth);
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);   // synchronous: one exact frame
  return c;
}
function copyCanvas(src, width = src.width) {
  const c = document.createElement('canvas');
  c.width = width; c.height = Math.round(width * src.height / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}
function drawScaledBoxes(canvas, boxes, srcW, srcH) {
  const ctx = canvas.getContext('2d');
  const { stroke, width } = boxStyle();
  const sx = canvas.width / srcW, sy = canvas.height / srcH;
  ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2, width); ctx.lineJoin = 'round';
  for (const b of boxes ?? []) ctx.strokeRect(b.x * sx, b.y * sy, b.width * sx, b.height * sy);
}
function toJpeg(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('JPEG encoding failed.'))), 'image/jpeg', quality);
  });
}

/** JPEG of the ORIGINAL current frame (no boxes). `boxes/srcW/srcH` are accepted for symmetry and ignored. */
export function captureSnapshot(video, boxes, srcW, srcH, { width = 640, quality = 0.7 } = {}) {
  try { return toJpeg(frameToCanvas(video, width), quality); } catch (e) { return Promise.reject(e); }
}

/** JPEG of the current frame WITH boxes drawn (boxes are in srcW x srcH coordinates). */
export function captureResult(video, boxes, srcW, srcH, { width = 640, quality = 0.7 } = {}) {
  try {
    const c = frameToCanvas(video, width);
    drawScaledBoxes(c, boxes, srcW, srcH);
    return toJpeg(c, quality);
  } catch (e) { return Promise.reject(e); }
}

/** Small JPEG (default 160 px wide) for the event grid. */
export function captureThumbnail(video, { width = 160, quality = 0.7 } = {}) {
  try { return toJpeg(frameToCanvas(video, width), quality); } catch (e) { return Promise.reject(e); }
}

/**
 * One frame, three JPEGs: {original, result, thumb}. All canvases are drawn synchronously from the
 * same frame, so the three match. Use as `makeBlobs` for db.saveMotionEvent (awaited by db.js BEFORE
 * its transaction opens). Pass the boxes of the result that triggered the event.
 * @returns {Promise<{original: Blob, result: Blob, thumb: Blob}>}
 */
export function makeEventBlobs(video, boxes, srcW, srcH, { width = 640, quality = 0.7, thumbWidth = 160 } = {}) {
  try {
    const base = frameToCanvas(video, width);
    const withBoxes = copyCanvas(base);
    drawScaledBoxes(withBoxes, boxes, srcW, srcH);
    const thumb = copyCanvas(base, thumbWidth);
    return Promise.all([toJpeg(base, quality), toJpeg(withBoxes, quality), toJpeg(thumb, quality)])
      .then(([original, result, thumbBlob]) => ({ original, result, thumb: thumbBlob }));
  } catch (e) { return Promise.reject(e); }
}
