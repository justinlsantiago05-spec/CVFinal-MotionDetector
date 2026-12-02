// UI state machine (single source of UI state). Modules only emit events; the UI renders `state`.
// Invalid events are ignored (and reported), never thrown.
export const TRANSITIONS = {
  LoadingOpenCV:    { OPENCV_READY: 'Ready', OPENCV_FAILED: 'OpenCVFailed' },
  OpenCVFailed:     { RETRY: 'LoadingOpenCV' },
  Ready:            { START: 'RequestingCamera', INSECURE: 'InsecureContext' },
  InsecureContext:  {},   // action is Reload (location.reload()); no transition
  RequestingCamera: { CAMERA_OK: 'WarmingUp', CAMERA_DENIED: 'CameraDenied', CAMERA_BUSY: 'CameraBusy', NO_CAMERA: 'NoCamera', CAMERA_UNAVAILABLE: 'CameraUnavailable', CANCEL: 'Ready' },
  CameraUnavailable:{ RETRY: 'RequestingCamera' },
  CameraDenied:     { RETRY: 'RequestingCamera' },
  CameraBusy:       { RETRY: 'RequestingCamera' },
  NoCamera:         { RETRY: 'RequestingCamera' },
  WarmingUp:        { WARM: 'Watching', STOP: 'Stopped', HIDDEN: 'Paused' },
  Watching:         { MOTION: 'Motion', RELEARN: 'WarmingUp', STOP: 'Stopped', HIDDEN: 'Paused' },
  Motion:           { CALM: 'Watching', RELEARN: 'WarmingUp', STOP: 'Stopped', HIDDEN: 'Paused' },
  Paused:           { VISIBLE: 'WarmingUp', STOP: 'Stopped' },
  Stopped:          { START: 'RequestingCamera' },
};
const CAN_LOSE_CAMERA = ['RequestingCamera', 'WarmingUp', 'Watching', 'Motion', 'Paused'];
const GLOBAL = {
  DETECTOR_RESTARTED: (s) => s, RESET_DATA: () => 'LoadingOpenCV',
  OPENCV_FAILED: (s) => (s === 'OpenCVFailed' ? null : 'OpenCVFailed'),   // detector gave up (fatal, not recovering)
  CAMERA_LOST: (s) => (CAN_LOSE_CAMERA.includes(s) ? 'Stopped' : null),   // track ended mid-session: Stopped + CameraLost banner
};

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
  CameraDenied: 'error', CameraBusy: 'error', NoCamera: 'error', CameraUnavailable: 'error', InsecureContext: 'error', WarmingUp: 'warming', Watching: 'watching',
  Motion: 'motion', Paused: 'paused', Stopped: 'stopped',
};
export const CAMERA_ERRORS = ['CameraDenied', 'CameraBusy', 'NoCamera', 'CameraUnavailable'];   // Try again -> RETRY
export const ERROR_STATES = ['OpenCVFailed', 'InsecureContext', ...CAMERA_ERRORS];
export const RUNNING = ['WarmingUp', 'Watching', 'Motion', 'Paused'];

/** Which copy-deck key a state renders: a RELEARN into WarmingUp shows "Learning the scene again". */
export const copyKey = (state, event) => (state === 'WarmingUp' && event === 'RELEARN' ? 'Relearning' : state);
