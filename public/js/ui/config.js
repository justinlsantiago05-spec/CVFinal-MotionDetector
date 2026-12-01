// Shared constants (owner: frontend-engineer).
export const PROCESS_W = 320;
export const PROCESS_H = 240;
export const FPS = 12;
export const COOLDOWN_MS = 10000;
export const MAX_EVENTS = 50;
export const SAVE_DEBOUNCE_MS = 300;
export const DEFAULT_SETTINGS = Object.freeze({ sensitivity: 50, minSizePct: 1, mode: 'running-average', cooldownMs: COOLDOWN_MS });
// Display/health only: the worker keeps its own copy of these URLs.
export const OPENCV_URLS = Object.freeze({
  self: '/vendor/opencv-4.12.0/opencv.js',
  cdn: 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js',
});
