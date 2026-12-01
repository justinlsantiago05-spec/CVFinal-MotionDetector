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

### Backpressure: never queue frames
Send a new frame **only when the worker has answered the previous one** (one frame in flight). Otherwise, if processing takes 80 ms and you post every 66 ms, messages pile up. Memory grows (each queued bitmap holds pixels), latency grows, and the app looks frozen even though it's "working".

```js
// main.js
let busy = false, lastReply = performance.now();
async function pump() {
  if (!running) return;
  if (!busy && video.readyState >= 2) {
    busy = true;
    const bmp = await createImageBitmap(video, { resizeWidth: PW, resizeHeight: PH });
    worker.postMessage({ type: 'frame', bmp, t: performance.now() }, [bmp]);
  }
  if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(pump);
  else setTimeout(pump, 1000 / TARGET_FPS);
}
worker.onmessage = ({ data }) => {
  if (data.type === 'result') { busy = false; lastReply = performance.now(); handleResult(data); }
  else if (data.type === 'ready') startPump();
  else if (data.type === 'error') showError(data.message);
};
worker.onerror = (e) => { showError(`Worker crashed: ${e.message}`); restartWorker(); };

// watchdog: if the worker hasn't answered in 5 s, it's stuck/aborted → recreate
setInterval(() => { if (running && busy && performance.now() - lastReply > 5000) restartWorker(); }, 1000);
```
Throttle to the target FPS (e.g. skip if less than `1000/TARGET_FPS` ms since the last send) even when `requestVideoFrameCallback` fires at 30–60 Hz.

### Worker side
```js
// cv-worker.js  (classic worker)
importScripts('/vendor/opencv-4.12.0/opencv.js');
let off, octx;
cvReady().then(cv => postMessage({ type: 'ready', version: cv.getVersionString?.() }))
         .catch(err => postMessage({ type: 'error', message: String(err) }));

onmessage = ({ data }) => {
  try {
    if (data.type === 'init') { allocate(data.w, data.h); off = new OffscreenCanvas(data.w, data.h);
                                octx = off.getContext('2d', { willReadFrequently: true }); settings = data.settings; }
    else if (data.type === 'frame') {
      octx.drawImage(data.bmp, 0, 0, W, H); data.bmp.close();          // free the bitmap now
      src.data.set(octx.getImageData(0, 0, W, H).data);
      const t0 = performance.now();
      const { boxes, motionPct } = processFrame();                       // doc 01 pipeline
      postMessage({ type: 'result', boxes, motionPct, ms: performance.now() - t0, w: W, h: H });
    }
    else if (data.type === 'settings') settings = { ...settings, ...data.settings };
    else if (data.type === 'stop') disposeAll();
  } catch (err) {
    // ALWAYS reply, or the main thread's `busy` flag never clears → frozen app
    postMessage({ type: 'error', message: err?.message ?? String(err) });
  }
};
```
Note: OpenCV C++ exceptions surface in JS as a **number** (a pointer), not an Error, in builds without exception catching. Log `cv.exceptionFromPtr?.(err)?.msg ?? err` where available, and always convert to a string.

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
