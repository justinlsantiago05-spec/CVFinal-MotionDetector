// App wiring (owner: frontend-engineer). Phase 2 shell: no camera.js / db.js imports yet; integration points are stubs.
// Rule: the state machine is the single source of UI state; render() is the only place state becomes DOM.
import { DEFAULT_SETTINGS, COOLDOWN_MS, MAX_EVENTS } from './ui/config.js';
import { COPY, fmt } from './ui/copy.js';
import { createStateMachine, PILL, CAMERA_ERRORS, ERROR_STATES, RUNNING, copyKey } from './ui/state-machine.js';
import { announce } from './ui/announce.js';
import { initDialogs, openDialog } from './ui/dialogs.js';
import { bindSlider, createPersister } from './ui/sliders.js';
import { showError, clearError, showInfo, flushInfo, setStatusDetail } from './ui/banners.js';
import { showToast } from './ui/toasts.js';
import { createLibrary, confirmAlert, timeOf } from './ui/library.js';

const $ = (id) => document.getElementById(id);   // never rely on id-named globals (window.status is built in)
const simulate = new URLSearchParams(location.search).get('simulate') ?? '';   // Phase-2 shell only: demo states. Remove in Phase 4.

// ---------- copy: every visible string comes from copy.js ----------
const lookup = (path) => path.split('.').reduce((o, k) => o?.[k], COPY);
function applyCopy() {
  document.querySelectorAll('[data-copy]').forEach((el) => { const v = lookup(el.dataset.copy); if (typeof v === 'string') el.textContent = v; });
  $('detail-back').textContent = 'Back';   // TODO(Phase 4): add controls.back to the copy deck (Wren); not in the deck yet
  $('stuck-steps').replaceChildren(...COPY.help.stuck.steps.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  $('library-btn').setAttribute('aria-label', fmt(COPY.controls.library.aria, { n: 0 }));
  $('health-btn').setAttribute('aria-label', COPY.controls.details.label); $('health-btn').title = COPY.controls.details.label;
}
applyCopy();
initDialogs();

// ---------- settings ----------
let settings = { ...DEFAULT_SETTINGS };
// TODO(Phase 4): persist = (p) => db.saveSettings(dbHandle, p); load saved values with db.getSettings first and call .set() on the sliders.
const persist = createPersister((partial) => { console.debug('[settings] persist', partial); });
// TODO(Phase 4): detector.updateSettings(settings) (posts {type:'settings'} to the worker).
const applyLive = (partial) => { settings = { ...settings, ...partial }; };

const hintEls = { sensitivity: $('sensitivity-hint'), minSize: $('minSize-hint') };
const hintText = (key) => `${COPY.sliders[key].help} ${COPY.sliders[key].min} to ${COPY.sliders[key].max}.`;   // end labels live in the hint text
const setHint = (key, text) => { hintEls[key].textContent = text; };
Object.keys(hintEls).forEach((k) => setHint(k, hintText(k)));
const adaptive = () => settings.mode === 'mog2';

bindSlider($('sensitivity'), $('sensitivity-out'), 'sensitivity', {
  onLive: (p) => { if (!adaptive()) applyLive(p); },       // Adaptive: sensitivity applies on release (it rebuilds the background model)
  onPersist: persist,
  onRelease: (v) => { if (adaptive()) { applyLive({ sensitivity: v }); machine.send('RELEARN'); } setHint('sensitivity', hintText('sensitivity')); },
});
bindSlider($('minSize'), $('minSize-out'), 'minSizePct', { onLive: applyLive, onPersist: persist });
// While Sensitivity is held in Adaptive mode, the relearn hint replaces its hint text.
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

function render(state, prev, event) {
  const key = copyKey(state, event);
  const c = COPY.states[key];
  pill.dataset.state = PILL[state];
  $('status-text').textContent = c.title;
  const running = RUNNING.includes(state);
  const isError = ERROR_STATES.includes(state);
  $('overlay').classList.toggle('is-warming', state === 'WarmingUp');   // boxes drawn dimmed while learning (Sable styles .is-warming)

  // Ready card: one primary action. The bar's Start/Stop hides while it shows.
  $('ready-card').hidden = state !== 'Ready';
  startStop.hidden = state === 'Ready';
  startStop.textContent = running ? COPY.controls.stop.label : COPY.controls.start.label;
  startStop.disabled = ['LoadingOpenCV', 'RequestingCamera', 'OpenCVFailed', 'InsecureContext'].includes(state);

  // Errors: banner with the action, focus moves to it only when the user's own press caused it.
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
    if (userStarted) document.querySelector('#status-detail .link-btn')?.focus();   // the pressed button just went away; keep focus on the page
  } else {
    flushInfo();
    let msg = c.message ?? '';
    if (state === 'Ready') msg = '';                                   // the Ready card holds it
    if (state === 'WarmingUp' && key === 'WarmingUp' && !warmedOnce) { msg += ` ${COPY.hints.cameraIndicator}`; }
    setStatusDetail(msg.trim());
  }
  if (state === 'WarmingUp') warmedOnce = true;
  if (!['RequestingCamera', ...CAMERA_ERRORS].includes(state) && state !== 'LoadingOpenCV') userStarted = false;

  // One announcement per state change (never per frame). Errors announce title + message inside showError().
  if (event === 'CAMERA_LOST') { /* announced with the banner (title + message) */ }
  else if (!isError && state !== 'Motion' && !(state === 'Watching' && prev === 'Motion')) announce(COPY.announce[key]);

  if (prev === 'Ready' && !isError && document.activeElement === document.body) startStop.focus();
}
const machine = createStateMachine('LoadingOpenCV', (next, prev, event) => { render(next, prev, event); enter(next, prev, event); });

// ---------- integration stubs (Phase 4 replaces these) ----------
let timer = 0;
const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
function enter(state) {
  clearTimeout(timer);
  // TODO(Phase 4): detector.onReady is ignored unless the state is LoadingOpenCV; onRestart(count, reason) -> DetectorRestarted banner + RELEARN.
  // TODO(Phase 4): LoadingOpenCV -> create the detector (camera.js createDetector); onReady -> OPENCV_READY; fatal load error -> OPENCV_FAILED.
  if (state === 'LoadingOpenCV') {
    if (simulate === 'fallback') { setStatusDetail(COPY.states.OpenCVFallback.message, { link: COPY.controls.privacy.label, onLink: openPrivacy }); announce(COPY.announce.OpenCVFallback); }
    later(() => { if (simulate === 'opencv-failed' && !loadFailedOnce) { loadFailedOnce = true; machine.send('OPENCV_FAILED'); } else machine.send('OPENCV_READY'); }, simulate === 'fallback' ? 1500 : 0);
  }
  // TODO(Phase 4): RequestingCamera -> startCamera(video); map NotAllowedError/NotReadableError/NotFoundError to CAMERA_DENIED/BUSY/NO_CAMERA.
  if (state === 'RequestingCamera') later(() => {
    const e = { 'camera-denied': 'CAMERA_DENIED', 'camera-busy': 'CAMERA_BUSY', 'no-camera': 'NO_CAMERA', 'camera-unavailable': 'CAMERA_UNAVAILABLE' }[simulate];
    if (e && !cameraFailedOnce) { cameraFailedOnce = true; machine.send(e); } else machine.send('CAMERA_OK');
  }, 400);
  // TODO(Phase 4): WarmingUp ends when the worker reports state 'watching' (not a timer).
  if (state === 'WarmingUp') later(() => { machine.send('WARM'); if (simulate === 'camera-lost') later(() => machine.send('CAMERA_LOST'), 400); if (simulate === 'motion') later(() => { machine.send('MOTION'); onMotionResult(true); }, 600); }, 1200);
}
let loadFailedOnce = false, cameraFailedOnce = false;

let abortRequest = null;   // TODO(Phase 4): AbortController passed to startCamera(video, constraints, {signal, onEnded})
function cancelRequest() { abortRequest?.abort(); userStarted = false; machine.send('CANCEL'); }
function errorAction(state) {
  if (state === 'InsecureContext') { location.reload(); return; }
  userStarted = true;
  machine.send('RETRY');   // OpenCVFailed: TODO(Phase 4) detector.retryLoad() (no restart banner); camera errors: START again
}
function startPressed() {
  userStarted = true;
  if (machine.state === 'Ready' && (!isSecureContext || simulate === 'insecure')) { machine.send('INSECURE'); return; }   // checked before startCamera
  if (['Ready', 'Stopped'].includes(machine.state)) machine.send('START');
  else if (CAMERA_ERRORS.includes(machine.state)) machine.send('RETRY');
  else if (RUNNING.includes(machine.state)) { userStarted = false; machine.send('STOP'); }   // TODO(Phase 4): detector.stop(); stopCamera(stream)
}
startStop.addEventListener('click', startPressed);
$('ready-start').addEventListener('click', startPressed);
$('library-empty-start').addEventListener('click', () => { /* library closes itself first */ });
document.addEventListener('visibilitychange', () => machine.send(document.hidden ? 'HIDDEN' : 'VISIBLE'));   // TODO(Phase 4): also stop the frame pump
addEventListener('pagehide', () => { /* TODO(Phase 4): stopCamera(stream) so the camera light turns off when the page is left */ });

// ---------- privacy / status sheet ----------
function openPrivacy() {
  openDialog('health', document.activeElement);
  const t = $('privacy-title'); t.tabIndex = -1; t.focus(); t.scrollIntoView({ block: 'start' });
}
$('ready-privacy').addEventListener('click', openPrivacy);

// TODO(Phase 4): poll detector.stats() / db status / estimateStorage() at most 2x per second while the sheet is open; not a live region.
$('restart-detector').addEventListener('click', () => {
  // TODO(Phase 4): detector.restart()
  showInfo({ title: COPY.states.DetectorRestarted.title, message: COPY.states.DetectorRestarted.message }, { autoDismissMs: 3000 });
  machine.send('DETECTOR_RESTARTED'); machine.send('RELEARN');
});
// Reset flow. A delete may be queued behind another tab. While one is queued, Try again must NEVER call resetAllData /
// deleteDatabase again: it only re-shows the guidance, or reloads once onComplete('deleted') has fired.
let resetQueued = false, resetDeleted = false;
function showResetBlocked() {
  const c = COPY.states.ResetBlocked;
  showError({ title: c.title, message: c.message, action: c.action, onAction: () => {
    if (resetDeleted) { location.reload(); return; }          // the queued delete finished
    showResetBlocked();                                         // still waiting: re-show guidance only (no second delete)
  } }, { focus: true });
}
function startReset() {
  if (resetQueued) { showResetBlocked(); return; }
  resetQueued = true;
  // TODO(Phase 4): const r = await resetAllData(db, { onComplete: (s) => { if (s === 'deleted') { resetDeleted = true; sessionStorage flag; location.reload(); } else { resetQueued = false; show error } } });
  //   r === 'blocked' -> showResetBlocked() (never say "deleted" until onComplete('deleted')).
  //   After the reload: toast + announce COPY.resetDone.message.
  if (simulate === 'reset-blocked') { $('health').close(); setTimeout(showResetBlocked, 0); }   // after the dialog's focus-return, so focus lands on the banner
}
$('reset-data').addEventListener('click', () => confirmAlert(COPY.alerts.resetData, $('reset-data'), startReset));
if (simulate === 'incognito') showInfo({ title: COPY.states.Incognito.title, message: COPY.states.Incognito.message }, { silent: true });
if (simulate === 'db-blocked') showError({ title: COPY.states.DBBlocked.title, message: COPY.states.DBBlocked.message, action: COPY.states.DBBlocked.action, onAction: () => location.reload() }, { focus: true });

// ---------- library + cooldown ----------
const demoEvents = [];
async function demoBlob(label, boxes) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d');
  g.fillStyle = '#556'; g.fillRect(0, 0, 320, 240); g.fillStyle = '#fff'; g.font = '20px sans-serif'; g.fillText(label, 16, 32);
  if (boxes) { g.strokeStyle = '#d70015'; g.lineWidth = 3; g.strokeRect(90, 80, 120, 90); }
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.7));
}
if (simulate === 'events') {
  for (let i = 3; i >= 1; i--) {
    const t = Date.now() - i * 60000;
    demoEvents.push({ id: i, t, name: '', motionPct: 1.5 * i, thumbBlob: await demoBlob(`#${i}`, true), resultBlob: await demoBlob(`result ${i}`, true), originalBlob: await demoBlob(`original ${i}`, false) });
  }
}
// TODO(Phase 4): source = db.js adapter (listEvents, renameEvent, deleteEvents) with thumbBlob/resultBlob/originalBlob.
const library = createLibrary({
  list: async () => [...demoEvents].sort((a, b) => b.t - a.t),
  removeMany: async (ids) => { ids.forEach((id) => { const i = demoEvents.findIndex((e) => e.id === id); if (i >= 0) demoEvents.splice(i, 1); }); },
  rename: async (id, name) => { const e = demoEvents.find((x) => x.id === id); if (e) e.name = name; },
  onCount: (n) => {
    $('library-badge').textContent = String(Math.min(n, MAX_EVENTS));
    $('library-btn').setAttribute('aria-label', fmt(COPY.controls.library.aria, { n }));
    $('h-events').textContent = `${n} of ${MAX_EVENTS}`;
  },
  onStart: () => { if (['Ready', 'Stopped'].includes(machine.state)) startPressed(); },
});
await library.refresh();

let cooldownTimer = 0;
function startCooldown(ms = COOLDOWN_MS) {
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
/** Called when a Motion result has been decided. One announcement per event (decided together after the save result). */
function onMotionResult(saved) {
  if (!saved) { announce(COPY.announce.MotionNotSaved, { repeat: true }); return; }
  // TODO(Phase 4): id = await saveMotionEvent(...); if (id === null) -> not saved (cooldown).
  library.add({ id: Date.now(), t: Date.now(), name: '', motionPct: 2.4, thumbBlob: null, resultBlob: new Blob(), originalBlob: new Blob() });
  const badge = $('library-badge'); badge.classList.add('is-bumped');
  badge.addEventListener('animationend', () => badge.classList.remove('is-bumped'), { once: true });
  startCooldown();
  showToast(COPY.library.saved.message);
  announce(COPY.announce.MotionSaved, { repeat: true });
}

render(machine.state, null, null);
enter(machine.state);
