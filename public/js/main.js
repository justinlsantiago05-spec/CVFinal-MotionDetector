// App wiring (owner: frontend-engineer). The state machine is the single source of UI state; render() is the only place a
// state becomes DOM. camera.js, db.js and (through camera.js) the worker are used ONLY through their contracts (CLAUDE.md).
import { DEFAULT_SETTINGS, PROCESS_W, PROCESS_H, FPS, MAX_EVENTS } from './ui/config.js';
import { COPY, fmt } from './ui/copy.js';
import { createStateMachine, PILL, CAMERA_ERRORS, ERROR_STATES, RUNNING, copyKey } from './ui/state-machine.js';
import { announce } from './ui/announce.js';
import { initDialogs, openDialog } from './ui/dialogs.js';
import { bindSlider, createPersister } from './ui/sliders.js';
import { showError, showOverlay, showNotice, clearError, showInfo, flushInfo, setStatusDetail } from './ui/banners.js';
import { showToast } from './ui/toasts.js';
import { createLibrary, confirmAlert } from './ui/library.js';
import { startCamera, stopCamera, createDetector, makeEventBlobs } from './camera.js';
import * as dbApi from './db.js';

const $ = (id) => document.getElementById(id);   // never rely on id-named globals (window.status is built in)
const video = $('video'), overlay = $('overlay');

// ---------- copy: every visible string comes from copy.js ----------
const lookup = (path) => path.split('.').reduce((o, k) => o?.[k], COPY);
document.querySelectorAll('[data-copy]').forEach((el) => { const v = lookup(el.dataset.copy); if (typeof v === 'string') el.textContent = v; });
$('stuck-steps').replaceChildren(...COPY.help.stuck.steps.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
const libraryAria = (n) => (n === 1 ? COPY.controls.library.ariaOne : fmt(COPY.controls.library.aria, { n }));
$('library-btn').setAttribute('aria-label', libraryAria(0));
$('health-btn').setAttribute('aria-label', COPY.controls.details.label); $('health-btn').title = COPY.controls.details.label;
initDialogs();

// ---------- settings ----------
let settings = { ...DEFAULT_SETTINGS };
let db = null;                                   // null while closed/blocked: saving and the library are disabled
const persist = createPersister((partial) => { if (db) dbApi.saveSettings(db, partial).catch((e) => console.warn('saveSettings failed', e)); });
const detectorSettings = () => ({ sensitivity: Math.round(settings.sensitivity), minSizePct: settings.minSizePct, mode: settings.mode });
const applyLive = (partial) => { settings = { ...settings, ...partial }; detector?.updateSettings(detectorSettings()); };

const hintEls = { sensitivity: $('sensitivity-hint'), minSize: $('minSize-hint') };
const hintText = (key) => `${COPY.sliders[key].help} ${COPY.sliders[key].min} to ${COPY.sliders[key].max.toLowerCase()}.`;   // end labels live in the hint text
const setHint = (key, text) => { hintEls[key].textContent = text; };
Object.keys(hintEls).forEach((k) => setHint(k, hintText(k)));
const adaptive = () => settings.mode === 'mog2';

const sensSlider = bindSlider($('sensitivity'), $('sensitivity-out'), 'sensitivity', {
  onLive: (p) => { if (!adaptive()) applyLive(p); },       // Adaptive: sensitivity applies on release (it rebuilds the background model)
  onPersist: persist,
  onRelease: (v) => { if (adaptive()) { applyLive({ sensitivity: v }); machine.send('RELEARN'); } setHint('sensitivity', hintText('sensitivity')); },
});
const minSlider = bindSlider($('minSize'), $('minSize-out'), 'minSizePct', { onLive: applyLive, onPersist: persist });
const sens = $('sensitivity');
['pointerdown', 'keydown'].forEach((ev) => sens.addEventListener(ev, () => { if (adaptive()) setHint('sensitivity', COPY.sliders.relearnHint.message); }));
document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', () => {
  if (!r.checked) return;
  applyLive({ mode: r.value }); persist({ mode: r.value });
  machine.send('RELEARN');                                  // either way the detector learns the scene again
}));

// ---------- state machine -> DOM ----------
const pill = document.querySelector('.status-pill');
const startStop = $('start-stop');
let userStarted = false;      // true while an error would follow the user's own Start/Try again press
let warmedOnce = false;
let resetting = false;     // Reset app data in progress: Start stays disabled until the page reloads

function render(state, prev, event) {
  const key = copyKey(state, event);
  const c = COPY.states[key];
  pill.dataset.state = PILL[state];
  $('status-text').textContent = c.title;
  const running = RUNNING.includes(state);
  const isError = ERROR_STATES.includes(state);
  overlay.classList.toggle('is-warming', state === 'WarmingUp');   // boxes drawn dimmed while learning

  // Ready card: one primary action. The bar's Start/Stop hides while it shows.
  $('ready-card').hidden = state !== 'Ready';
  startStop.hidden = state === 'Ready';
  startStop.textContent = running ? COPY.controls.stop.label : COPY.controls.start.label;
  startStop.disabled = resetting || ['LoadingOpenCV', 'RequestingCamera', 'OpenCVFailed', 'InsecureContext'].includes(state);
  $('ready-start').disabled = resetting;

  clearError();
  if (isError) {
    showError({ title: c.title, message: c.message, action: c.action, onAction: () => errorAction(state),
                help: state === 'CameraDenied' ? COPY.help.cameraDenied : undefined },
              { focus: state === 'OpenCVFailed' || (userStarted && ['Ready', 'RequestingCamera'].includes(prev)) });
    setStatusDetail('');
  } else if (event === 'CAMERA_LOST') {                                  // Stopped + the CameraLost banner (Try again sends START)
    const l = COPY.states.CameraLost;
    showError({ title: l.title, message: l.message, action: l.action, onAction: () => { userStarted = true; machine.send('START'); } }, { focus: true });
    setStatusDetail('');
  } else if (state === 'RequestingCamera') {
    setStatusDetail(c.message, { link: c.action, onLink: cancelRequest });   // quiet Cancel: back to Ready, no banner
    if (userStarted) document.querySelector('#status-detail .link-btn')?.focus();
  } else {
    flushInfo();
    let msg = c.message ?? '';
    if (state === 'Ready') msg = '';                                   // the Ready card holds it
    if (state === 'WarmingUp' && key === 'WarmingUp' && !warmedOnce) msg += ` ${COPY.hints.cameraIndicator}`;
    setStatusDetail(msg.trim());
  }
  if (state === 'WarmingUp') warmedOnce = true;
  if (!['RequestingCamera', ...CAMERA_ERRORS].includes(state) && state !== 'LoadingOpenCV') userStarted = false;

  // One announcement per state change (never per frame). Errors announce title + message inside showError().
  if (event === 'CAMERA_LOST') { /* announced with the banner */ }
  else if (!isError && state !== 'Motion' && !(state === 'Watching' && prev === 'Motion')) announce(COPY.announce[key]);

  // Focus must never fall back to <body> after a control disappears (Cancel link, banner action, Ready card).
  if (prev !== null && !isError && document.activeElement === document.body && !document.querySelector('dialog[open]')) {
    const target = state === 'Ready' ? $('ready-start') : (!startStop.hidden && !startStop.disabled ? startStop : null);
    target?.focus();
  }
}
const machine = createStateMachine('LoadingOpenCV', (next, prev, event) => { render(next, prev, event); enter(next, prev, event); });

// ---------- detector (camera.js) ----------
let detector = null;
let openCvInfo = { version: null, source: null };
function onFatalNotRecovering() {
  teardownCamera();
  machine.send('OPENCV_FAILED');
}
detector = createDetector({
  video, overlay, width: PROCESS_W, height: PROCESS_H, fps: FPS, settings: detectorSettings(),
  onReady: (info) => {
    openCvInfo = info;
    if (info.source === 'cdn' && machine.state === 'LoadingOpenCV') {   // the worker fell back to the backup copy by itself: say so on the page
      const f = COPY.states.OpenCVFallback;
      showNotice({ title: f.title, message: f.message, closeLabel: COPY.controls.close.label });
      announce(COPY.announce.OpenCVFallback);
    }
    machine.send('OPENCV_READY');
  },   // ignored by the machine unless LoadingOpenCV
  onFallback: () => {
    if (machine.state !== 'LoadingOpenCV') return;
    setStatusDetail(COPY.states.OpenCVFallback.message, { link: COPY.controls.privacy.label, onLink: openPrivacy });
    announce(COPY.announce.OpenCVFallback);
  },
  onResult: handleResult,
  onError: (e) => {
    if (e.recovering) { console.warn('detector error, restarting:', e.message); return; }   // onRestart follows
    if (e.fatal) { console.error('detector failed:', e.message); onFatalNotRecovering(); }
    else console.warn('detector error:', e.stage, e.message);
  },
  onRestart: (count, reason) => {
    showInfo({ title: COPY.states.DetectorRestarted.title, message: COPY.states.DetectorRestarted.message }, { autoDismissMs: 3000 });
    if (machine.state === 'LoadingOpenCV') return;
    machine.send('DETECTOR_RESTARTED'); machine.send('RELEARN');
    console.info('detector restarted', count, reason);
  },
});
detector.start();   // loads OpenCV right away (state LoadingOpenCV); frames flow once the camera is playing

// ---------- camera ----------
let stream = null, abortCtl = null, reqToken = 0, sessionId = null, sessionEvents = 0;
function endSessionNow() {
  if (db && sessionId != null) dbApi.endSession(db, sessionId, { eventCount: sessionEvents, avgFps: detector?.stats().fps ?? 0 }).catch(() => {});
  sessionId = null; sessionEvents = 0;
}
function teardownCamera() {
  reqToken++; abortCtl?.abort(); abortCtl = null;
  stopCamera(stream); stream = null;
  video.srcObject = null;
  overlay.getContext('2d').clearRect(0, 0, overlay.width, overlay.height);
  detector?.reset();
  endSessionNow();
}
function mapCameraError(err) {
  switch (err?.name) {
    case 'NotAllowedError': return 'CAMERA_DENIED';
    case 'NotFoundError': return 'NO_CAMERA';
    case 'NotReadableError': return 'CAMERA_BUSY';
    case 'SecurityError': return isSecureContext ? 'CAMERA_UNAVAILABLE' : 'INSECURE';
    default: return 'CAMERA_UNAVAILABLE';           // NotSupportedError, AbortError (not user-cancelled), unknown
  }
}
async function beginCamera() {
  const token = ++reqToken;
  abortCtl = new AbortController();
  const { signal } = abortCtl;
  try {
    stream = await startCamera(video, undefined, { signal, onEnded: () => { if (token === reqToken) cameraLost(); } });
  } catch (err) {
    if (token !== reqToken || signal.aborted) return;   // user cancelled: CANCEL already sent
    console.warn('camera error', err?.name, err?.message);
    machine.send(mapCameraError(err));
    return;
  }
  if (token !== reqToken) { stopCamera(stream); stream = null; return; }
  machine.send('CAMERA_OK');
}
function cameraLost() {
  teardownCamera();
  machine.send('CAMERA_LOST');
}
function cancelRequest() { userStarted = false; teardownCamera(); machine.send('CANCEL'); $('ready-start').focus(); }

function enter(state, prev) {
  if (state === 'RequestingCamera') beginCamera();
  if (state === 'WarmingUp' && prev === 'RequestingCamera') {
    detector.reset();                                   // learn the scene fresh
    if (db) dbApi.startSession(db).then((id) => { sessionId = id; sessionEvents = 0; }).catch(() => {});
  }
}

function errorAction(state) {
  if (state === 'InsecureContext') { location.reload(); return; }
  userStarted = true;
  machine.send('RETRY');
  if (state === 'OpenCVFailed') detector.retryLoad();   // primary source first; not a restart
}
function startPressed() {
  if (resetting) return;
  userStarted = true;
  if (machine.state === 'Ready' && !isSecureContext) { machine.send('INSECURE'); return; }   // checked before startCamera
  if (['Ready', 'Stopped'].includes(machine.state)) machine.send('START');
  else if (CAMERA_ERRORS.includes(machine.state)) machine.send('RETRY');
  else if (RUNNING.includes(machine.state)) { userStarted = false; teardownCamera(); machine.send('STOP'); }
}
startStop.addEventListener('click', startPressed);
$('ready-start').addEventListener('click', startPressed);
document.addEventListener('visibilitychange', () => machine.send(document.hidden ? 'HIDDEN' : 'VISIBLE'));   // camera.js pauses/resets the pump itself
addEventListener('pagehide', () => { endSessionNow(); });   // camera.js stops tracks and the detector on pagehide

// ---------- results ----------
let saving = false, calmSince = 0, lastMotionAnnounceAt = 0;
const CALM_MS = 1000;   // hysteresis: leave Motion only after ~1 s of calm, so a one-frame gap is not a second alarm
function announceMotion(text, { force = false } = {}) {
  const now = Date.now();
  if (!force && now - lastMotionAnnounceAt < settings.cooldownMs) return;   // re-entry inside the cooldown stays quiet
  lastMotionAnnounceAt = now;
  announce(text, { repeat: true });
}
async function handleResult(r) {
  const st = machine.state;
  if (!RUNNING.includes(st) || st === 'Paused') return;
  if (r.state === 'warming-up') {
    if (st === 'Watching' || st === 'Motion') machine.send('RELEARN');     // no alerts, no saves while learning
    return;
  }
  if (st === 'WarmingUp') machine.send('WARM');
  if (r.state === 'watching') {
    if (machine.state !== 'Motion') { calmSince = 0; machine.send('CALM'); return; }
    calmSince ||= performance.now();
    if (performance.now() - calmSince >= CALM_MS) { calmSince = 0; machine.send('CALM'); }
    return;
  }
  if (r.state !== 'motion') return;
  calmSince = 0;
  const entering = machine.state !== 'Motion';
  if (entering) machine.send('MOTION');
  if (saving || !db) { if (entering) announceMotion(COPY.announce.MotionNotSaved); return; }
  saving = true;
  try {
    const boxes = r.boxes ?? [];
    const id = await dbApi.saveMotionEvent(db, {
      timestamp: Date.now(), motionPercent: r.motionPct, motionAreaPx: r.motionAreaPx, boxCount: boxes.length, boxes,
      frameSize: { w: r.w, h: r.h }, settings: detectorSettings(),
    }, () => makeEventBlobs(video, boxes, r.w, r.h), { onQuotaPruned: showStorageFull });
    if (id === null) { if (entering) announceMotion(COPY.announce.MotionNotSaved); }   // inside the cooldown
    else onEventSaved();
  } catch (e) {
    if (e?.name === 'StorageFullError') showStorageFull();
    else console.error('save failed', e);
    if (entering) announceMotion(COPY.announce.MotionNotSaved);
  } finally { saving = false; }
}
function showStorageFull() {
  showInfo({ title: COPY.states.StorageFull.title, message: COPY.states.StorageFull.message, action: COPY.states.StorageFull.action,
             onAction: () => openDialog('library', $('library-btn')), closeOnAction: true });
  library.refresh();
}
async function onEventSaved() {
  sessionEvents++;
  await library.refresh();
  const badge = $('library-badge'); badge.classList.add('is-bumped');
  badge.addEventListener('animationend', () => badge.classList.remove('is-bumped'), { once: true });
  startCooldown(settings.cooldownMs);
  showToast(COPY.library.saved.message);
  lastMotionAnnounceAt = Date.now();
  announce(COPY.announce.MotionSaved, { repeat: true });
}

// ---------- cooldown ring ----------
let cooldownTimer = 0;
function startCooldown(ms) {
  const ring = $('cooldown-ring'), text = $('cooldown-text'), t0 = performance.now();
  clearInterval(cooldownTimer);
  text.hidden = false;
  const tick = () => {
    const left = Math.max(0, ms - (performance.now() - t0));
    ring.style.setProperty('--cooldown-progress', String(left / ms));
    text.textContent = fmt(COPY.library.cooldown.message, { s: Math.ceil(left / 1000) });   // visual only; not in a live region
    if (left <= 0) { clearInterval(cooldownTimer); ring.dataset.state = 'idle'; text.hidden = true; }
  };
  ring.dataset.state = 'cooling'; tick();
  cooldownTimer = setInterval(tick, 250);
}

// ---------- library (db.js adapter) ----------
const library = createLibrary({
  list: async () => (db ? dbApi.listEvents(db, { limit: MAX_EVENTS }) : []),
  remove: async (id) => { if (db) await dbApi.deleteEvent(db, id); },
  restore: async (rec) => { if (db) return dbApi.restoreEvent(db, rec); },
  rename: async (id, name) => { if (db) await dbApi.renameEvent(db, id, name); },
  onCount: (n) => {
    $('library-badge').textContent = String(Math.min(n, MAX_EVENTS));
    $('library-btn').setAttribute('aria-label', libraryAria(n));
    $('h-events').textContent = fmt(COPY.health.values.events, { n });
  },
  onStart: () => { if (['Ready', 'Stopped'].includes(machine.state)) startPressed(); },
});

// ---------- database ----------
let dbStatus = 'opening';
function dbUnavailable() {   // blocked / closed / version change: saving and the library are off until reload
  db = null; dbStatus = 'blocked';
  const c = COPY.states.DBBlocked;
  showOverlay({ title: c.title, message: c.message, action: c.action, onAction: () => location.reload() }, { focus: true });
  library.refresh();
}
async function initDb() {
  try {
    db = await dbApi.openDB({
      onBlocked: dbUnavailable,
      onVersionChange: () => { try { db?.close(); } catch { /* ignore */ } dbUnavailable(); },
      onClose: () => { if (db) dbUnavailable(); },
    });
    dbStatus = 'open';
  } catch (e) {
    console.warn('openDB failed', e?.name, e?.message);
    dbUnavailable();
    return;
  }
  try {
    const saved = await dbApi.getSettings(db);
    settings = { ...settings, ...saved };
    sensSlider.set(settings.sensitivity); minSlider.set(settings.minSizePct);
    $('mode-adaptive').checked = settings.mode === 'mog2'; $('mode-standard').checked = settings.mode !== 'mog2';
    detector.updateSettings(detectorSettings());
    await dbApi.saveSettings(db, { cooldownMs: settings.cooldownMs });   // persist the cooldown (default 10 s)
  } catch (e) { console.warn('settings load failed', e); }
  await library.refresh();
  if (sessionStorage.getItem('reset-done')) {   // we just reloaded after Reset app data finished
    sessionStorage.removeItem('reset-done');
    showToast(COPY.resetDone.message); announce(COPY.announce.ResetDone);
  }
  dbApi.estimateStorage().then((s) => { if (s && s.quota && s.quota < 150 * 1024 * 1024) {   // heuristic only; it can be wrong
      showNotice({ title: COPY.states.Incognito.title, message: COPY.states.Incognito.message, closeLabel: COPY.controls.close.label });
      $('incognito-note').hidden = false;
    } });
}
initDb();

// ---------- status sheet (health) ----------
function openPrivacy() {
  openDialog('health', document.activeElement);
  const t = $('privacy-title'); t.tabIndex = -1; t.focus(); t.scrollIntoView({ block: 'start' });
}
$('ready-privacy').addEventListener('click', openPrivacy);

const fmtBytes = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.round(n / 1e3)} kB`);
const V = COPY.health.values;
const dbLabel = () => (db ? V.dbOpen : ({ blocked: V.dbBlocked, closed: V.dbClosed, opening: V.dbOpening }[dbStatus] ?? V.none));
let healthTimer = 0;
async function refreshHealth() {
  const s = detector.stats();
  $('h-opencv').textContent = s.version ? fmt(V.version, { v: s.version, source: COPY.health.sourceValues[s.source] }) : V.notLoaded;
  $('h-fps').textContent = String(s.fps);
  $('h-ms').textContent = fmt(V.ms, { avg: s.msAvg, p95: s.msP95 });
  $('h-reply').textContent = s.lastReplyAgoMs == null ? V.none : fmt(V.last, { s: (s.lastReplyAgoMs / 1000).toFixed(1) });
  $('h-restarts').textContent = s.lastRestartReason ? fmt(V.restartsWithReason, { n: s.restarts, reason: s.lastRestartReason }) : fmt(V.restarts, { n: s.restarts });
  $('h-camera').textContent = video.videoWidth ? fmt(V.size, { w: video.videoWidth, h: video.videoHeight }) : V.none;
  $('h-db').textContent = dbLabel();
  const est = await dbApi.estimateStorage();
  $('h-storage').textContent = est ? fmt(V.storage, { used: fmtBytes(est.usage), quota: fmtBytes(est.quota) }) : V.none;
}
refreshHealth();   // fills the rows from the deck (no hard-coded duplicates in the HTML)
// At most 2x per second while the sheet is open. Not a live region; plain DOM, works even if the detector is broken.
new MutationObserver(() => {
  const open = $('health').open;
  if (open && !healthTimer) { refreshHealth(); healthTimer = setInterval(refreshHealth, 500); }
  if (!open && healthTimer) { clearInterval(healthTimer); healthTimer = 0; }
}).observe($('health'), { attributes: true, attributeFilter: ['open'] });

$('restart-detector').addEventListener('click', () => detector.restart());   // onRestart shows the banner and sends RELEARN

// Reset flow. A delete may be queued behind another tab. While one is queued, Try again must NEVER call resetAllData /
// deleteDatabase again: it only re-shows the guidance (the page reloads by itself when the queued delete completes).
let resetQueued = false;
function showResetBlocked() {
  const c = COPY.states.ResetBlocked;
  showError({ title: c.title, message: c.message, action: c.action, onAction: () => { showResetBlocked(); } }, { focus: true });
}
async function startReset() {
  if (resetQueued) { showResetBlocked(); return; }
  resetQueued = true;
  resetting = true; startStop.disabled = true; $('ready-start').disabled = true;     // Start stays off until the reload
  teardownCamera(); detector.stop(); $('health').close();
  if (RUNNING.includes(machine.state)) machine.send('STOP');                         // never say Watching/Motion with the camera off
  const handle = db; db = null; dbStatus = 'closed';
  library.refresh();                                                                  // db is null: the library no longer shows old events
  const done = (r) => {
    if (r === 'deleted') { sessionStorage.setItem('reset-done', '1'); location.reload(); }
    else { resetQueued = false; showResetBlocked(); }      // 'error': Try again may start a fresh delete
  };
  try {
    const r = await dbApi.resetAllData(handle, { onComplete: done });
    if (r === 'deleted') done('deleted');
    else setTimeout(showResetBlocked, 0);                  // 'blocked': NOT deleted yet; wait for onComplete
  } catch (e) { console.error('reset failed', e); done('error'); }
}
$('reset-data').addEventListener('click', () => confirmAlert(COPY.alerts.resetData, $('reset-data'), startReset));

render(machine.state, null, null);
