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
  Watching:         { MOTION: 'Motion', STOP: 'Stopped', HIDDEN: 'Paused' },
  Motion:           { CALM: 'Watching', STOP: 'Stopped', HIDDEN: 'Paused' },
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

// Placeholder copy + pill data-state (Wren's final copy replaces this in Phase 4).
export const STATE_VIEW = {
  LoadingOpenCV:    { pill: 'loading',  text: 'Loading the detector…' },
  OpenCVFailed:     { pill: 'error',    text: 'Detector failed to load' },
  Ready:            { pill: 'ready',    text: 'Ready' },
  RequestingCamera: { pill: 'loading',  text: 'Waiting for camera permission…' },
  CameraDenied:     { pill: 'error',    text: 'Camera access was denied' },
  CameraBusy:       { pill: 'error',    text: 'Camera is in use by another app' },
  NoCamera:         { pill: 'error',    text: 'No camera found' },
  WarmingUp:        { pill: 'warming',  text: 'Learning the scene…' },
  Watching:         { pill: 'watching', text: 'Watching' },
  Motion:           { pill: 'motion',   text: 'Motion' },
  Paused:           { pill: 'paused',   text: 'Paused while the tab is hidden' },
  Stopped:          { pill: 'stopped',  text: 'Stopped' },
};
