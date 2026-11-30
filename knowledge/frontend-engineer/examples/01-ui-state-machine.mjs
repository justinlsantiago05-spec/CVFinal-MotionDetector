// Example 01 — the app's UI state machine as a pure, testable ES module (no framework).
// States/events follow Wren's spec (hig-interaction-flow-design skill). The UI renders `state` only;
// camera.js / the worker / db.js only *emit events*. Invalid events are ignored (and reported), never throw.
// Run: node knowledge/frontend-engineer/examples/01-ui-state-machine.mjs
// Source for module syntax: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules

export const TRANSITIONS = {
  LoadingOpenCV:    { OPENCV_READY: 'Ready', OPENCV_FAILED: 'OpenCVFailed' },
  OpenCVFailed:     { RETRY: 'LoadingOpenCV' },
  Ready:            { START: 'RequestingCamera' },
  RequestingCamera: { CAMERA_OK: 'WarmingUp', CAMERA_DENIED: 'CameraDenied', CAMERA_BUSY: 'CameraBusy', NO_CAMERA: 'NoCamera' },
  CameraDenied:     { RETRY: 'RequestingCamera' },
  CameraBusy:       { RETRY: 'RequestingCamera' },
  NoCamera:         { RETRY: 'RequestingCamera' },
  WarmingUp:        { WARM: 'Watching', STOP: 'Stopped', HIDDEN: 'Paused' },
  Watching:         { MOTION: 'Motion', STOP: 'Stopped', HIDDEN: 'Paused' },
  Motion:           { CALM: 'Watching', STOP: 'Stopped', HIDDEN: 'Paused' },
  Paused:           { VISIBLE: 'WarmingUp', STOP: 'Stopped' },
  Stopped:          { START: 'RequestingCamera' },
};
// Events that are valid from any state (recovery).
const GLOBAL = { DETECTOR_RESTARTED: (s) => s, RESET_DATA: () => 'LoadingOpenCV' };

export function createStateMachine(initial = 'LoadingOpenCV', onChange = () => {}) {
  let state = initial;
  return {
    get state() { return state; },
    send(event) {
      const next = TRANSITIONS[state]?.[event] ?? GLOBAL[event]?.(state);
      if (!next) return { ok: false, state, ignored: event };
      const prev = state; state = next;
      if (prev !== next) onChange(next, prev, event);
      return { ok: true, state };
    },
  };
}

// ---- self-test (runs only when executed directly) ----
if (import.meta.url === `file://${process.argv[1]}`) {
  const assert = (await import('node:assert/strict')).default;
  const seen = [];
  const m = createStateMachine('LoadingOpenCV', (n, p, e) => seen.push(`${p} --${e}--> ${n}`));
  for (const e of ['OPENCV_READY', 'START', 'CAMERA_OK', 'WARM', 'MOTION', 'CALM', 'HIDDEN', 'VISIBLE', 'WARM', 'STOP']) m.send(e);
  assert.equal(m.state, 'Stopped');
  assert.deepEqual(m.send('MOTION'), { ok: false, state: 'Stopped', ignored: 'MOTION' }, 'invalid events are ignored');
  const d = createStateMachine('RequestingCamera'); d.send('CAMERA_DENIED'); assert.equal(d.state, 'CameraDenied');
  d.send('RETRY'); assert.equal(d.state, 'RequestingCamera');
  assert.equal(createStateMachine('Watching').send('RESET_DATA').state, 'LoadingOpenCV');
  // every target state is itself a defined state (no typos)
  for (const [s, t] of Object.entries(TRANSITIONS)) for (const n of Object.values(t)) assert.ok(TRANSITIONS[n], `${s} → unknown ${n}`);
  console.log(seen.join('\n'));
  console.log('PASS 01-ui-state-machine');
}
