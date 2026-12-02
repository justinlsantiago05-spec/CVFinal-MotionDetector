---
name: opencv-js-loading-readiness
description: "Load opencv.js inside a classic Web Worker with importScripts, detect readiness (Promise-style cv or onRuntimeInitialized), time out, and fall back from the self-hosted file (A) to the pinned CDN (B). Use when writing the worker bootstrap or debugging 'Loading OpenCV…' hangs."
---

# OpenCV.js loading and readiness

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `webassembly-expert` · **Shared with:** `opencv-js-expert`, `netlify-deploy-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Decision A/B
- **A (primary):** `/vendor/opencv-4.12.0/opencv.js`, self-hosted on Netlify.
- **B (backup):** `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js`, used only if A fails.

## Worker bootstrap (classic worker, NOT `type: 'module'`)
```js
const OPENCV_SELF = '/vendor/opencv-4.12.0/opencv.js';
const OPENCV_CDN  = 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js';
const forceCdn = new URLSearchParams(self.location.search).get('opencv') === 'cdn';
let source = forceCdn ? 'cdn' : 'self';
try { importScripts(forceCdn ? OPENCV_CDN : OPENCV_SELF); }
catch (e) {                         // 404 or non-JS MIME (text/html from a rewrite) → NetworkError; JS-typed garbage → SyntaxError
  if (forceCdn) throw e;
  source = 'cdn'; importScripts(OPENCV_CDN);
}
function cvReady(ms = 30000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('OpenCV.js init timeout')), ms);
    // TRAP (verified): prebuilt builds define a legacy Module.then(func) → resolving a Promise with `cv`
    // makes the engine call .then forever and the worker hangs. Strip it before resolving.
    const done = c => { clearTimeout(t); if (typeof c.then === 'function') delete c.then; self.cv = c; resolve(c); };
    const c = self.cv;
    if (!c) return reject(new Error('cv global missing'));
    if (c instanceof Promise) return c.then(done, reject);   // current MODULARIZE builds
    if (c.Mat) return done(c);                               // already initialized
    c.onRuntimeInitialized = () => done(c);                  // older builds
  });
}
cvReady().then(c => postMessage({ type: 'ready', version: c.getVersionString?.(), source }))
         .catch(err => postMessage({ type: 'error', fatal: true, stage: 'load', source, message: String(err) }));
```
## Shipped protocol details
- Errors carry `op` and, for load errors, `source:'self'|'cdn'`. Frame errors echo `t`.
- A frame sent before `ready` gets a **non-fatal** `error{stage:'frame'}`; init/settings/reset/stop sent before `ready` are queued. A failed `init` leaves the worker un-inited.
- Fatal `stage:'load'` → recreate with `?opencv=cdn`. Fatal with any other stage → terminate and recreate, capped at 3 in 60 s.
- `?debug=1` enables `debug-stats`, `debug-hang`, `debug-throw`, `debug-abort` for tests.

## Main-thread side
- If no `ready` arrives in 45 s, or a fatal `load` error arrives with `source: 'self'`: `worker.terminate()` and recreate it as `new Worker('/js/cv-worker.js?opencv=cdn')`. This covers "file loaded but failed to initialize".
- Show "Loading OpenCV…" with elapsed seconds, then "Ready (OpenCV 4.12.0, self-hosted)" or "(4.12.0, CDN backup)".
- Never attach `onRuntimeInitialized` without first checking `cv.Mat`, or the app hangs forever.
- Never `return cv`, `await cv` or `resolve(cv)` while `cv.then` exists (legacy Emscripten `Module.then`). It loops forever. Delete `cv.then` first (as above). Verified with the prebuilt 4.12 build; see `knowledge/webassembly-expert/examples/03-worker-opencv-a-b-fallback/`.
