# Webcam Motion Detector — Research Docs (Index)

A private, browser-only "Ring camera":
1. The user turns on their webcam.
2. **OpenCV.js** (OpenCV compiled to **WebAssembly**) compares each frame to a background model, cleans up noise, and boxes moving objects using contours.
3. When motion is big enough, it logs a **motion event** (JPEG snapshot, timestamp, motion size) to an **IndexedDB** library that survives page refreshes.
4. Sliders control **sensitivity** and **minimum object size**.
5. A **cooldown** limits how often events are saved, and only the **newest 50** snapshots are kept.
6. The app is deployed as a **static site on Netlify**.

Nothing leaves the device: no server, no uploads.

These docs are the shared context for the agent team that will build the app. Each file covers one topic and ends with its sources.

| # | File | Topic | Primary agent |
|---|---|---|---|
| 01 | [01-opencv-js-functions-and-loading.md](01-opencv-js-functions-and-loading.md) | Pipeline; every OpenCV.js function needed with JS signatures; **what the standard build actually includes** (verified against the 4.13.0 whitelist); loading opencv.js and detecting readiness | CV / pipeline |
| 02 | [02-webassembly-memory-and-workers.md](02-webassembly-memory-and-workers.md) | Why Wasm is fast; why every `cv.Mat` must be `.delete()`d (with leak math); Web Worker architecture, backpressure, watchdog | Performance / worker |
| 03 | [03-webcam-getusermedia.md](03-webcam-getusermedia.md) | getUserMedia, constraints, errors, HTTPS & permission rules; why the camera opens on the page and frames are transferred to the worker | Camera / UI |
| 04 | [04-indexeddb-storage.md](04-indexeddb-storage.md) | Schema (events/settings/history), versions & upgrades, transactions, Blobs, cooldown, "keep newest 50" pruning, quotas | Storage |
| 05 | [05-netlify-deployment.md](05-netlify-deployment.md) | Static Netlify deploy; the ~10 MB opencv.js vs Netlify's 10 MB guidance; MIME types; caching headers; CSP/HTTPS | Deploy |
| 06 | [06-troubleshooting-hangs-devtools.md](06-troubleshooting-hangs-devtools.md) | Why it can hang (stuck worker, blocked DB upgrade, Mat leaks…), in-app prevention, step-by-step Chrome DevTools fixes, QA script | QA / reliability |
| — | [expert-roster.md](expert-roster.md) | The 12-agent team: one-line jobs, file ownership, skills and which agents share them, skill matrix | Orchestrator / meta-agent |
| — | [agent-brains.md](agent-brains.md) | Each agent's model (opus / sonnet / haiku) and why, first name, personality, knowledge folder, and the 85 % confidence rule | Orchestrator / meta-agent |

## Architecture at a glance

```
┌──────────────────────────── MAIN THREAD (index.html / main.js) ─────────────────────────────┐
│ getUserMedia → <video>  + transparent <canvas> overlay for boxes                            │
│ Sliders (sensitivity, min size) ──► settings → IndexedDB + postMessage to worker             │
│ Frame pump: if !busy → createImageBitmap(video, 320×240) → postMessage(transfer)  ──────┐    │
│ On result: draw boxes; if motion ≥ trigger for N frames AND cooldown passed:            │    │
│     snapshot canvas → toBlob(JPEG) → IndexedDB tx { add event; prune to 50 }            │    │
│ Event library UI (newest first, object URLs revoked)          watchdog (5 s) ◄──────┐   │    │
└─────────────────────────────────────────────────────────────────────────────────────┼───┼────┘
┌──────────────────────────── WEB WORKER (cv-worker.js, classic) ──────────────────────┼───▼───┐
│ importScripts('/vendor/opencv-4.12.0/opencv.js') → await cv ready → 'ready'          │       │
│ persistent Mats; per frame: RGBA→GRAY → GaussianBlur → (running-avg absdiff | MOG2)  │       │
│ → threshold → erode/dilate → findContours → contourArea filter → boundingRect ───────┘       │
│ reply {boxes, motionPct, ms}; always reply (even on error); delete everything on stop        │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

## Key findings & decisions (TL;DR for every agent)

1. **Function availability was verified** against `platforms/js/opencv_js.config.py` at tag 4.13.0. Everything we need is in the standard build: `cvtColor`, `GaussianBlur`, `absdiff`, `addWeighted`, `threshold`, `erode`, `dilate`, `morphologyEx`, `getStructuringElement`, `findContours`, `contourArea`, `boundingRect`, `rectangle`, `countNonZero`, and `BackgroundSubtractorMOG2`.
   - **Not included:** `accumulateWeighted` (use `convertTo` + `addWeighted`) and `imencode` (use `canvas.toBlob`).
   - **MOG2:** only the constructor and `apply` are bound. Changing its sensitivity means recreating it.
2. **Default background model:** running average + `absdiff`. Sliders apply live. MOG2 is an optional "adaptive" mode.
3. **`cv.imshow`, `cv.imread`, and `cv.VideoCapture` need the DOM** (`helpers.js`) and **cannot run in a worker**. The worker uses `matFromImageData` / `mat.data.set` and returns box coordinates; the page draws them.
4. **Every `cv.Mat`, `MatVector`, `contours.get(i)` result, kernel, and MOG2 object must be `.delete()`d.** Allocate per-frame Mats once and reuse them. One leaked 640×480 RGBA Mat per frame at 15 fps hits the 1 GB Wasm cap in about a minute.
5. **The camera is opened on the page** (`getUserMedia` is Window-only and requires HTTPS or localhost). Frames go to a **classic** worker (opencv.js uses `importScripts`, which isn't available in module workers) by transferring an `ImageBitmap`. Keep only **one frame in flight**, and use a **watchdog** to restart a stuck worker.
6. **IndexedDB setup:**
   - Database `motion-detector` v1 with stores `events` (autoIncrement, `timestamp` index), `settings`, and `history`.
   - Add the event and prune to the newest 50 in **one readwrite transaction**. Create the JPEG Blob **before** opening the transaction.
   - Handle `onblocked` and `onversionchange`.
   - Persist `lastEventAt` so the cooldown survives a refresh.
7. **Netlify:**
   - The prebuilt opencv.js is a ~10.4 MB single file with the Wasm embedded as base64. Netlify warns that files over 10 MB may fail to deploy.
   - **Decision: A = self-host the full file (primary), B = pinned jsDelivr CDN (runtime backup).** A custom slim build is a contingency only, used if Netlify rejects the file.
   - Serve it from a **versioned** `/vendor/opencv-X.Y.Z/` path with `Cache-Control: public, max-age=31536000, immutable`, and serve any `.wasm` as `application/wasm`.
   - Netlify provides HTTPS automatically. COOP/COEP is not needed because the standard build isn't threaded.
8. **Hang prevention is a feature:**
   - Timeouts on OpenCV load and on DB open.
   - The worker always replies; a watchdog restarts it.
   - An in-app health panel, plus "Restart detector" and "Reset app data" buttons.
   - DevTools steps (Application → IndexedDB → Delete database; Application → Storage → Clear site data) are documented for users.

## Suggested defaults
Processing 320×240 @ 10–15 fps · blur 21×21 · sensitivity 50 → threshold ≈ 35 · min size 1 % of frame · 3×3 ellipse kernel (erode×1, dilate×2) · trigger ≥ 1 % motion for 3 frames · warm-up 30 frames · cooldown 10 s · keep 50 events · JPEG 640 px @ 0.7 (~30–80 KB each → ~3 MB total).

## Proposed file layout for the build team
```
netlify.toml            public/_headers (or headers in toml)
public/index.html       public/css/app.css
public/js/main.js       (UI, camera, frame pump, overlay, watchdog)
public/js/db.js         (openDB, saveMotionEvent, listEvents, settings, reset)
public/js/cv-worker.js  (classic worker: opencv load, pipeline, Mat lifecycle)
public/vendor/opencv-4.12.0/opencv.js   (+ opencv_js.wasm if non-single-file build)
```

## Primary sources consulted
- OpenCV.js tutorials (4.13.0): https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html, including Using OpenCV.js, Image Processing (smoothing, thresholding, morphology, contours), and Video Analysis (background subtraction, video display).
- OpenCV source at tag 4.13.0: `platforms/js/opencv_js.config.py`, `platforms/js/build_js.py`, `modules/js/src/helpers.js`, `modules/js/src/make_umd.py`, `modules/js/CMakeLists.txt`.
- WebAssembly: https://webassembly.org/ and MDN WebAssembly (concepts, `instantiateStreaming`).
- MDN IndexedDB API and Using IndexedDB; MDN Storage quotas and eviction criteria.
- MDN getUserMedia / Media Capture and Streams; MDN Using Web Workers.
- Chrome DevTools: View and change IndexedDB data: https://developer.chrome.com/docs/devtools/storage/indexeddb
- Netlify docs: custom headers, build troubleshooting (large files), caching.

### Verification notes
- The function whitelist, the DOM dependence of `imshow`/`imread`/`VideoCapture`, the MOG2 bindings, the memory flags, and `SINGLE_FILE` were all read directly from OpenCV's 4.13.0 source.
- The opencv.js file size was measured on the npm-packaged 4.12.0 prebuilt (`@techstark/opencv-js`), because docs.opencv.org could not be downloaded from the research environment. The shipped file is this same 4.12.0 build (A = self-host, B = same version on the CDN), so the measured size applies directly.
- Library behavior was not executed in this research pass. The build team should smoke-test the pipeline in a browser first.
