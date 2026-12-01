// App wiring (owner: frontend-engineer). Phase 2 shell: no camera.js / db.js imports yet.
import { DEFAULT_SETTINGS } from './ui/config.js';
import { createStateMachine, STATE_VIEW } from './ui/state-machine.js';
import { initSheets } from './ui/sheets.js';
import { bindSlider, createPersister } from './ui/sliders.js';

const $ = (id) => document.getElementById(id);   // never rely on id-named globals (window.status is built in)
const pill = document.querySelector('.status-pill');
const pillText = $('status-text');
const live = $('status');
const startStop = $('start-stop');

let settings = { ...DEFAULT_SETTINGS };

// ---- state rendering: the only place that turns state into DOM ----
let lastAnnounced = '';
function render(state) {
  const v = STATE_VIEW[state];
  pill.dataset.state = v.pill;
  pillText.textContent = v.text;
  if (v.text !== lastAnnounced) { lastAnnounced = v.text; live.textContent = v.text; }   // announce on change only
  const running = ['WarmingUp', 'Watching', 'Motion', 'Paused'].includes(state);
  const retry = ['CameraDenied', 'CameraBusy', 'NoCamera'].includes(state);
  startStop.textContent = running ? 'Stop' : retry ? 'Try again' : 'Start camera';
  startStop.disabled = ['LoadingOpenCV', 'RequestingCamera', 'OpenCVFailed'].includes(state);
}
const machine = createStateMachine('LoadingOpenCV', (next) => render(next));
render(machine.state);

// ---- settings ----
// TODO(Phase 4): persist = (p) => db.saveSettings(dbHandle, p); load saved values via db.getSettings first.
const persist = createPersister((partial) => { console.debug('[settings] persist', partial); });
// TODO(Phase 4): detector.updateSettings(settings) (posts {type:'settings'} to the worker).
const applyLive = (partial) => { settings = { ...settings, ...partial }; };
bindSlider($('sensitivity'), $('sensitivity-out'), 'sensitivity', { onLive: applyLive, onPersist: persist });
bindSlider($('minSize'), $('minSize-out'), 'minSizePct', { onLive: applyLive, onPersist: persist });
document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', () => {
  if (!r.checked) return;
  applyLive({ mode: r.value }); persist({ mode: r.value });
}));

// ---- sheets ----
initSheets();

// ---- integration stubs ----
// TODO(Phase 4): load opencv via detector.onReady -> machine.send('OPENCV_READY'); onError(fatal, stage 'load') -> 'OPENCV_FAILED'.
// Shell-only: simulate readiness so the control bar is usable in the static shell.
setTimeout(() => machine.send('OPENCV_READY'), 0);

// TODO(Phase 4): startCamera(video) then createDetector(...).start(); map errors to CAMERA_DENIED/BUSY/NO_CAMERA.
function startDetection() { machine.send('START'); machine.send('CAMERA_OK'); }
// TODO(Phase 4): detector.stop(); stopCamera(stream); revoke object URLs.
function stopDetection() { machine.send('STOP'); }
startStop.addEventListener('click', () => {
  if (['Ready', 'Stopped'].includes(machine.state)) startDetection();
  else if (['CameraDenied', 'CameraBusy', 'NoCamera'].includes(machine.state)) machine.send('RETRY');
  else stopDetection();
});

// TODO(Phase 4): pause pump when hidden: machine.send(document.hidden ? 'HIDDEN' : 'VISIBLE').
document.addEventListener('visibilitychange', () => machine.send(document.hidden ? 'HIDDEN' : 'VISIBLE'));

// TODO(Phase 4): library render (listEvents -> thumbnails via Map<id,url>, revoke on re-render), detail sheet, delete + undo toast,
// health panel polling (<= 2x/s), Restart detector -> detector.restart(), Reset app data -> confirm -> resetAllData(db).
