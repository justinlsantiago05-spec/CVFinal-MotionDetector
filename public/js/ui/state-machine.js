// UI state machine (single source of UI state). Modules only emit events; the UI renders `state`.
// Invalid events are ignored (and reported), never thrown.
export const TRANSITIONS = {
  LoadingOpenCV:    { OPENCV_READY: 'Ready', OPENCV_FAILED: 'OpenCVFailed' },
  OpenCVFailed:     { RETRY: 'LoadingOpenCV' },
  Ready:            { START: 'RequestingCamera' },
  RequestingCamera: { CAMERA_OK: 'WarmingUp', CAMERA_DENIED: 'CameraDenied', CAMERA_BUSY: 'CameraBusy', NO_CAMERA: 'NoCamera' },
  CameraDenied:     { RETRY: 'RequestingCamera' },
  CameraBusy:       { RETRY: 'RequestingCamera' },
  NoCamera:         { RETRY: 'RequestingCamera' },
  WarmingUp:        { WARM: 'Watching', STOP: 'Stopped', HIDDEN: 'Paused' },
  Watching:         { MOTION: 'Motion', RELEARN: 'WarmingUp', STOP: 'Stopped', HIDDEN: 'Paused' },
  Motion:           { CALM: 'Watching', RELEARN: 'WarmingUp', STOP: 'Stopped', HIDDEN: 'Paused' },
  Paused:           { VISIBLE: 'WarmingUp', STOP: 'Stopped' },
  Stopped:          { START: 'RequestingCamera' },
};
const GLOBAL = { DETECTOR_RESTARTED: (s) => s, RESET_DATA: () => 'LoadingOpenCV' };

/** @param {string} initial @param {(next:string, prev:string, event:string)=>void} onChange */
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

/** Pill data-state per machine state (Sable's vocabulary). Text comes from copy.js. */
export const PILL = {
  LoadingOpenCV: 'loading', OpenCVFailed: 'error', Ready: 'ready', RequestingCamera: 'loading',
  CameraDenied: 'error', CameraBusy: 'error', NoCamera: 'error', WarmingUp: 'warming', Watching: 'watching',
  Motion: 'motion', Paused: 'paused', Stopped: 'stopped',
};
export const CAMERA_ERRORS = ['CameraDenied', 'CameraBusy', 'NoCamera'];
export const RUNNING = ['WarmingUp', 'Watching', 'Motion', 'Paused'];

/** Which copy-deck key a state renders: a RELEARN into WarmingUp shows "Learning the scene again". */
export const copyKey = (state, event) => (state === 'WarmingUp' && event === 'RELEARN' ? 'Relearning' : state);
