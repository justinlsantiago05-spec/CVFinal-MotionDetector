# 02 — WebAssembly, `cv.Mat` Memory Management, and Running OpenCV in a Web Worker

> Topic owner: **performance / worker agent**. Read with [01](01-opencv-js-functions-and-loading.md) and [03](03-webcam-getusermedia.md).

## 1. Why OpenCV.js is fast: WebAssembly

From MDN ("WebAssembly concepts") and webassembly.org:
- WebAssembly (Wasm) is "a low-level bytecode format … designed to be an effective compilation target for source languages like C, C++, Rust". It runs "at near-native speed".
- OpenCV is a C++ library. **Emscripten** compiles it to Wasm and generates the "JavaScript glue code" (the `cv` object, Embind class wrappers like `cv.Mat`).
- Core objects:
  - **Module**: compiled code. It is stateless and can be shared with workers via `postMessage`.
  - **Memory**: "a growable buffer that contains the linear array of bytes". This is the Emscripten heap where every `cv.Mat` pixel buffer lives.
  - **Table**: function references.
  - **Instance**: Module plus its Memory, Table and imports.
- JS calls Wasm exports synchronously, like normal functions. The heavy loops (blur kernels, morphology, contour tracing) run as compiled, typed machine code, not as JIT-guessed JavaScript. OpenCV's own SIMD-optimized code paths are available with the `--simd` build (`-msimd128`).
- Wasm "is specified to be run in a safe, sandboxed execution environment … it will enforce the browser's same-origin and permissions policies." It cannot touch the camera, disk or DOM by itself. All I/O goes through JS.

**Why it's still not free:** every call crosses the JS↔Wasm boundary, and getting pixels in and out means **copying** between JS `ImageData` and the Wasm heap. Keep frames small (320×240) and copy once per frame (`src.data.set(imageData.data)`).

## 2. Why every `cv.Mat` must be deleted

- The pixel data of a `cv.Mat` is allocated with C++ `malloc` **inside the Wasm linear memory**, not in the JS heap.
- The JS `cv.Mat` object is only a small handle (Embind `ClassHandle`) pointing into that memory.
- **The JS garbage collector cannot see or free Wasm-heap memory.** When the JS handle is garbage-collected, the C++ buffer stays allocated forever. The OpenCV docs say: *"You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap"* (see Emscripten's Embind "Memory management").
- The same applies to `cv.MatVector`, `cv.BackgroundSubtractorMOG2` ("should be deleted manually"), structuring-element kernels, and **every Mat returned by `contours.get(i)`**.
- `cv.Point`, `cv.Size`, `cv.Scalar`, `cv.Rect` are plain JS objects. They need no delete.

### How fast a leak kills the app

OpenCV.js is linked with `TOTAL_MEMORY=128MB`, `ALLOW_MEMORY_GROWTH=1`, and `WASM_MEM_MAX=1GB` (from `modules/js/CMakeLists.txt`, 4.13.0).

| Leak | Per frame | At 15 fps | Hits 1 GB cap in |
|---|---|---|---|
| one 640×480 RGBA Mat | 1.2 MB | 18 MB/s | **~1 minute** |
| one 320×240 gray Mat | 77 KB | 1.15 MB/s | ~15 minutes |

When the heap can't grow, Emscripten **aborts**: the worker throws (an "out of memory" or "Cannot enlarge memory" style abort). That OpenCV instance is then unusable and must be recreated (terminate the worker and spawn a new one). Long before that, heap growth causes GC pressure and stutter, and on low-RAM devices the tab can crash ("Aw, Snap!").

### Rules for the per-frame loop
1. **Allocate persistent Mats once** (at start, or when the resolution changes) and reuse them every frame: `src`, `gray`, `gray32`, `bg32`, `bg8`, `diff`, `mask`, `kernel`, `contours`, `hierarchy`.
2. If you must create a temporary Mat inside the loop, wrap it in `try { … } finally { m.delete(); }`.
3. Delete every `contours.get(i)` result (see doc 01 §6).
4. Prefer `dst` outputs into pre-allocated Mats over functions that return new Mats.
5. On **stop**, **resolution change**, or **worker shutdown**, delete everything (write one `disposeAll()` function).
6. On a MOG2 sensitivity change: `mog.delete()` before `new cv.BackgroundSubtractorMOG2(...)`.
7. Debug check: in development, count allocations in a wrapper. Also watch the worker's memory in Chrome Task Manager (doc 06). It must stay flat over minutes.

```js
// worker: allocate once
let W, H, src, gray, gray32, bg32, bg8, diff, mask, kernel, contours, hierarchy, ready = false;
function allocate(w, h) {
  disposeAll(); W = w; H = h;
  src = new cv.Mat(H, W, cv.CV_8UC4);
  gray = new cv.Mat(); gray32 = new cv.Mat(); bg32 = new cv.Mat(); bg8 = new cv.Mat();
  diff = new cv.Mat(); mask = new cv.Mat();
  kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
  contours = new cv.MatVector(); hierarchy = new cv.Mat();
  firstFrame = true;
}
function disposeAll() {
  for (const m of [src, gray, gray32, bg32, bg8, diff, mask, kernel, contours, hierarchy]) {
    if (m && !m.isDeleted()) m.delete();
  }
  src = gray = gray32 = bg32 = bg8 = diff = mask = kernel = contours = hierarchy = null;
}
```
(`isDeleted()` is provided on Embind handles.)

## 3. Run the heavy work in a Web Worker so the page never freezes

At 10–15 fps, a few ms of OpenCV per frame on the main thread competes with UI, slider input, layout and IndexedDB callbacks. One slow frame (GC, large blur) causes visible jank. And loading/compiling the ~10 MB opencv.js itself blocks the thread that loads it.

**Architecture:**
```
MAIN THREAD (page)                                 WORKER (cv-worker.js, classic)
──────────────────                                 ──────────────────────────────
getUserMedia → <video>                             importScripts('/vendor/opencv-4.12.0/opencv.js')
UI: sliders, event library, overlay canvas         await cvReady()  → postMessage({type:'ready'})
IndexedDB (events/settings/history)
                                                   on 'init'   → allocate(w,h)
frame pump (only if !busy):                        on 'frame'  → draw ImageBitmap to OffscreenCanvas
  bmp = await createImageBitmap(video,                         → getImageData → src.data.set
          {resizeWidth:320, resizeHeight:240})                 → pipeline (doc 01)
  worker.postMessage({type:'frame', bmp}, [bmp])  ───────────► → postMessage({type:'result', boxes,
                                                  ◄─────────── motionPct, ms})
draw boxes on overlay canvas (scaled to video)
if trigger & cooldown ok → snapshot JPEG → IndexedDB
                                                   on 'settings' → update threshold/minArea (A) or recreate MOG2 (B)
                                                   on 'stop'     → disposeAll()
```

### Key worker facts (MDN "Using Web Workers")
- `importScripts()` loads classic scripts synchronously. It is **not available in module workers** (`new Worker(url, { type: 'module' })`). opencv.js is a UMD script, not an ES module, so create a **classic worker**: `new Worker('/js/cv-worker.js')`.
- Worker scripts must be **same-origin**, so serve opencv.js from your own Netlify site (or use `importScripts` with a full CDN URL, which is allowed for classic workers; see doc 05).
- Workers have **no DOM**. They do have `OffscreenCanvas`, `ImageData`, `createImageBitmap`, `fetch`, **IndexedDB**, `setTimeout`.
- Data passes by structured clone (copy) or **transfer** (zero-copy, sender loses it): `postMessage(msg, [transferables])`. `ImageBitmap` and `ArrayBuffer` are transferable.
- Errors inside the worker fire `worker.onerror` (an `ErrorEvent` with `message`, `filename`, `lineno`). Also listen to `onmessageerror`.
- `worker.terminate()` kills it immediately. This is the only way to recover from a stuck or aborted Wasm instance.

### Where opencv.js comes from (decision A/B)
- **A (primary):** `public/vendor/opencv-4.12.0/opencv.js`, served as `/vendor/opencv-4.12.0/opencv.js`: `@techstark/opencv-js@4.12.0-release.1` `dist/opencv.js`, 10,872,779 bytes, SHA-256 `bd0c3e6448043de04f6a64a12cb7b759f78c3ab8f7c35c9f2e0f71c88bb17103` (see the folder's `README.md`). 4.12.0 because the official 4.13.0 file couldn't be downloaded (user instruction).
- **B (backup):** the same build from `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js`.
- Single file (Wasm embedded as base64), so no `.wasm` request. The initial Wasm heap is 128 MiB (`debug-stats.heapBytes` = 134,217,728 right after load; verified).
- Never overwrite a file under `/vendor/opencv-X.Y.Z/`; add a new versioned folder.

### Backpressure: never queue frames
Send a new frame **only when the worker has answered the previous one** (one frame in flight). Otherwise, if processing takes 80 ms and you post every 66 ms, messages pile up. Memory grows (each queued bitmap holds pixels), latency grows, and the app looks frozen even though it's "working".

### Main-thread side (spec for `camera.js`; implemented by `camera-media-expert`, reviewed by `webassembly-expert`)
1. **Create:** `new Worker('/js/cv-worker.js')` (classic, no `type:'module'`). Start a **45 s load timer**.
2. **Ready:** on `ready{version, source}` clear the load timer, post `init{w:320, h:240, settings}`, start the pump. Show `version` and `source` (`self` = self-hosted, `cdn` = CDN backup) in the health panel.
3. **Load failure → CDN:** if the 45 s timer fires, or an `error{fatal:true, stage:'load'}` arrives while the worker was created **without** `?opencv=cdn`, call `worker.terminate()` and recreate it as `new Worker('/js/cv-worker.js?opencv=cdn')`. If the CDN worker also fails, stop retrying and show the "couldn't load the detector" error (no restart loop).
4. **One frame in flight:** set `busy = true` and `sentAt = performance.now()` when posting a frame; clear `busy` on **`result` or `error`** (both are frame replies). Never send while `busy`. Throttle to the target fps.
5. **Watchdog:** every 1 s, if `busy && performance.now() - sentAt > 5000`: `terminate()`, recreate (keep `?opencv=cdn` if the current worker uses it), wait for `ready`, re-`init` with the current settings, increment `restartCount` (shown in the health panel), resume the pump. The camera stream keeps running.
6. **Fatal errors:** `error{fatal:true}` with **`stage !== 'load'`** (i.e. `'init'` or `'frame'`) means the Wasm runtime aborted (e.g. out of memory) and this worker can never recover. **The main thread must terminate and recreate the worker, and this counts as a restart** (same path as the watchdog: `terminate()`, new Worker keeping `?opencv=cdn` if in use, wait for `ready`, re-`init`, `restartCount++`). `error{fatal:true, stage:'load'}` is handled by step 3 (CDN fallback) instead. `fatal:false` errors are shown/logged; the worker stays usable and is not restarted.
7. **`worker.onerror` / `onmessageerror`:** log, then restart like the watchdog.
8. **Restart storm guard:** count restarts (watchdog, fatal non-load errors, `onerror`) in a sliding window: **at most 3 restarts in 60 s**; past that, stop and show an error with a "Restart detector" button instead of looping.
9. **Stop:** post `stop` (the worker deletes every Mat), then `terminate()` when the detector is torn down. Pause the pump on `document.hidden`.

```js
// camera.js (sketch): one frame in flight + watchdog + CDN fallback
let worker, cdn = false, busy = false, sentAt = 0, restartCount = 0, loadTimer;
function spawn() {
  worker = new Worker(cdn ? '/js/cv-worker.js?opencv=cdn' : '/js/cv-worker.js');
  busy = false;
  loadTimer = setTimeout(() => loadFailed(), 45000);
  worker.onmessage = ({ data }) => {
    if (data.type === 'ready') { clearTimeout(loadTimer); worker.postMessage({ type: 'init', w: PW, h: PH, settings }); onReady(data); }
    else if (data.type === 'result') { busy = false; onResult(data); }
    else if (data.type === 'error') {
      busy = false;                                       // an error IS the frame reply: clear busy or the pump freezes
      if (data.stage === 'load') loadFailed();
      else if (data.fatal) restart('fatal');
      else onError(data);
    }
  };
  worker.onerror = (e) => { onError(e); restart('onerror'); };
  worker.onmessageerror = () => restart('messageerror');
}
function loadFailed() { clearTimeout(loadTimer); worker.terminate(); if (!cdn) { cdn = true; spawn(); } else fail('load'); }
function restart(reason) { clearTimeout(loadTimer); worker.terminate(); restartCount++; onRestart?.({ reason, restartCount }); spawn(); }
async function pumpOnce() {                              // called from requestVideoFrameCallback, throttled to the target fps
  if (busy || document.hidden) return;                    // one frame in flight; never queue
  busy = true; sentAt = performance.now();
  try {
    const bmp = await createImageBitmap(video, { resizeWidth: PW, resizeHeight: PH });
    worker.postMessage({ type: 'frame', bmp, t: sentAt }, [bmp]);   // transfer (zero-copy)
  } catch (e) { busy = false; onError(e); }              // e.g. video not ready yet
}
setInterval(() => { if (busy && performance.now() - sentAt > 5000) restart('watchdog'); }, 1000);
```

### Worker side (`public/js/cv-worker.js`)
The real file is the reference; this is what it guarantees.
- **Loading:** `importScripts('/vendor/opencv-4.12.0/opencv.js')` (A). On failure (404 or non-JS MIME → `NetworkError`; JS-typed garbage → `SyntaxError`) it loads B, `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js`. `?opencv=cdn` skips A.
- **Readiness:** `cvReady()` handles a Promise-style `cv`, checks `cv.Mat` before attaching `onRuntimeInitialized`, has a **30 s timeout**, and **deletes `cv.then` before resolving** (the prebuilt build's legacy `Module.then` makes Promise resolution loop forever; verified). Then it posts `ready{version, source}` (version from `cv.getVersionString()`, `"4.12.0"`), or `error{fatal:true, stage:'load', source}`.
- **`init{w,h,settings}`:** disposes any previous allocation, creates an `OffscreenCanvas(w,h)` with `getContext('2d', {willReadFrequently:true})`, the persistent `src` (`CV_8UC4`), then calls the pipeline's `allocatePipeline`. Replies only on error. An `init` sent before `ready` is queued and replayed.
- **`frame{bmp,t}`:** checks `bmp` is `w×h` (a wrong size is an `error`, not a silent rescale), `drawImage` → `bmp.close()` → `getImageData` → `src.data.set` → `processFrame`. Replies `result{boxes, motionPct, motionAreaPx, state, ms, w, h, t}` (`t` echoed, `ms` = worker time for this frame). The bitmap is closed on every path.
- **`settings{settings}`:** merges and clamps to the contract ranges, calls `updatePipelineSettings`; if it returns `{relearn:true}`, calls `resetPipeline`. **`reset`:** `resetPipeline`. **`stop`:** deletes everything (pipeline, then `src`).
- **Always reply:** every branch is in `try/catch`. Errors are `error{message, fatal, stage, op}`; `stage` is `'init'` for init/settings/reset/stop and `'frame'` for frames. `fatal:true` only for load failure or a Wasm abort (`WebAssembly.RuntimeError`, "Aborted", out of memory); after an abort every later frame also gets a fatal error, so the client must restart the worker (main-thread step 6).
- **Frame-error replies echo `t`** (like results) so the client can match a reply to its in-flight frame.
- **Client obligations:** don't send frames before `ready` (they get a non-fatal error and are dropped; init/settings/reset/stop are queued). A failed `init` disposes everything and leaves the worker un-inited: re-`init` before sending frames.
- **`messageerror`:** answered with `error{stage:'frame', op:'messageerror', t:null}` only while a frame may be in flight (after init and after each frame reply), at most once per frame cycle; otherwise silent (the 5 s watchdog covers it). Pixels are drawn with `globalCompositeOperation = 'copy'`, so a transparent frame never blends with the previous one. `sensitivity` is rounded to an integer, so fractional slider values don't rebuild MOG2.
- **OpenCV exceptions:** C++ exceptions surface in JS as a **number** (a pointer). The worker converts them with `cv.exceptionFromPtr(err).msg`, e.g. `OpenCV exception: OpenCV(4.12.0) …color.cpp:199: error: (-215:Assertion failed) !_src.empty() in function 'cvtColor'` (verified).
- **Dev only (`?debug=1`):** `{type:'debug-stats'}` replies with the live Embind handle count (every `Mat`, `MatVector`, MOG2, `contours.get(i)` result…), the Wasm heap size and frame count; `{type:'debug-hang'}` makes the worker stop answering frames (watchdog test); `{type:'debug-throw'}` makes the next frame throw a real OpenCV exception; `{type:'debug-abort'}` makes the next frame fail fatally (`error{fatal:true, stage:'frame'}`, and every later frame too) to test the client's fatal-restart path. The 4.12 build does not export `cv.abort`, so this throws a `WebAssembly.RuntimeError('Aborted(…)')` through the same classification path a real abort takes. Without `?debug=1` these are ignored.

### Result `state` and the warming-up rule (CLAUDE.md contract)
- `state` is one of **`'warming-up'` | `'watching'` | `'motion'`**.
- `'warming-up'` is reported during background-model warm-up **after start** and **after every relearn** (a `reset`, a mode change, and every MOG2 sensitivity change, since MOG2 has no setters and is recreated). The pipeline decides the length (about 30 frames).
- **No alerts and no event saves while `state === 'warming-up'`.** Boxes may still be drawn.

### Pipeline interface (the `// === PIPELINE (opencv-js-expert) ===` block)
The framework owns `src` and calls exactly these; the pipeline owns all of its own Mats:
- `allocatePipeline(cv, w, h, settings)`: allocate every persistent Mat/kernel/MOG2; start warm-up.
- `processFrame(cv, srcRGBA, settings) → {boxes, motionPct, motionAreaPx, state}`: `srcRGBA` is read-only; `motionPct` is 0–100.
- `updatePipelineSettings(cv, prev, next) → {relearn}`: apply cheap changes; `relearn:true` makes the framework call `resetPipeline`.
- `resetPipeline(cv)`: re-learn the background (recreate MOG2), enter warm-up.
- `disposePipeline()`: delete everything, idempotent.
With `?debug=1`, `debug-stats.liveHandles` must be `1 + persistent pipeline handles` after every frame and `0` after `stop`.

### Getting results back to the page
- **Boxes only** (recommended): send `[{x,y,width,height}]` in processing coordinates. The main thread scales them by `video.videoWidth / PW` and draws with `ctx.strokeRect` on a transparent `<canvas>` overlaid on the `<video>`. This costs almost nothing.
- **Debug mask view** (optional toggle): `new ImageData(new Uint8ClampedArray(rgbaMat.data), W, H)` → transfer `imageData.data.buffer`, then `putImageData` on the main thread. Convert the 1-channel mask to RGBA first with `cv.cvtColor(mask, tmp, cv.COLOR_GRAY2RGBA)`. Don't call `cv.imshow` in the worker (it requires `HTMLCanvasElement`).
- Alternative: transfer an `OffscreenCanvas` to the worker (`canvas.transferControlToOffscreen()`) and draw there. This is more complex and unnecessary here.

### Background tabs
Browsers throttle timers in hidden tabs (Chrome: about once per second at most, and more aggressively after minutes). `requestVideoFrameCallback`/`requestAnimationFrame` may stop entirely. A browser "Ring camera" only reliably detects while the tab is visible. Handle `document.visibilitychange`: pause and show "Paused — tab hidden", or warn the user. Don't let a backlog build up.

## Sources
- MDN WebAssembly concepts: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts
- webassembly.org: https://webassembly.org/
- MDN WebAssembly (JS API index): https://developer.mozilla.org/en-US/docs/WebAssembly
- Emscripten Embind memory management: https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management
- OpenCV JS CMake link flags (4.13.0): https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt
- OpenCV helpers.js (imshow DOM check): https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js
- MDN Using Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- MDN Transferable objects: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
- MDN OffscreenCanvas: https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
- Community pattern (OpenCV + worker): https://dev.to/aralroca/opencv-directly-in-the-browser-webassembly-webworker-423i
