# 01 — OpenCV.js: Functions Needed, What the Standard Build Includes, and How to Load It

> Topic owner: **CV / pipeline agent**. Read with [02 (Wasm, memory, workers)](02-webassembly-memory-and-workers.md).

## 1. The motion-detection pipeline (per video frame)

```
webcam frame (RGBA)
   │  cv.cvtColor(RGBA → GRAY)          make it 1-channel: 4× less data, color doesn't matter for motion
   ▼
gray
   │  cv.GaussianBlur(ksize 21×21)      remove sensor noise / tiny flicker before comparing
   ▼
blurred
   │  background model  ─────────────── either (A) running average + cv.absdiff
   │                                     or     (B) cv.BackgroundSubtractorMOG2.apply
   ▼
difference / foreground mask
   │  cv.threshold(… THRESH_BINARY)     "changed enough?" → pure black/white mask   (← SENSITIVITY slider)
   ▼
binary mask
   │  cv.erode  then  cv.dilate         erode kills speckles, dilate re-grows + joins blobs  ("clean up the noise")
   │  (or cv.morphologyEx OPEN/CLOSE)
   ▼
clean mask
   │  cv.findContours(RETR_EXTERNAL, CHAIN_APPROX_SIMPLE)
   │  for each contour: cv.contourArea → skip if < minArea   (← MIN-SIZE slider)
   │                    cv.boundingRect → {x, y, width, height}
   ▼
boxes[] + motion size (sum of areas, or cv.countNonZero(mask) / (w·h))
   │  if motion size ≥ trigger AND cooldown elapsed → log "motion event"
   ▼
draw boxes (cv.rectangle on a Mat, or Canvas 2D strokeRect on an overlay)  →  display
```

## 2. Function-by-function reference (JS signatures from the 4.13.0 tutorials)

| Step | Function (JS) | Notes for this app |
|---|---|---|
| Color → gray | `cv.cvtColor(src, dst, cv.COLOR_RGBA2GRAY)` | Canvas `ImageData` is **RGBA**, so use `COLOR_RGBA2GRAY` (not BGR). |
| Blur | `cv.GaussianBlur(src, dst, ksize, sigmaX, sigmaY = 0, borderType = cv.BORDER_DEFAULT)` | `ksize` is `new cv.Size(21, 21)`; both sides **odd**. If both sigmas are 0 they are computed from ksize. 5×5 is enough at 320×240; 21×21 is the classic "smooth a lot" choice for frame differencing. |
| Difference | `cv.absdiff(src1, src2, dst)` | Core function. Same size + type inputs (both `CV_8UC1`). |
| Background model (alt.) | `new cv.BackgroundSubtractorMOG2(history = 500, varThreshold = 16, detectShadows = true)`; `mog.apply(image, fgmask, learningRate = -1)` | Output is 8-bit mask. With `detectShadows=true`, shadows are marked as grey (127) — threshold the mask (e.g. at 200) to drop them. **Must be `.delete()`d manually** (tutorial note). |
| Threshold | `cv.threshold(src, dst, thresh, maxval, type)` | `cv.threshold(diff, mask, T, 255, cv.THRESH_BINARY)`. `T` is driven by the **sensitivity slider** (low T = more sensitive). Other types: `THRESH_BINARY_INV`, `THRESH_TRUNC`, `THRESH_TOZERO`, `THRESH_OTSU`, `THRESH_TRIANGLE`. |
| Structuring element | `cv.getStructuringElement(shape, ksize, anchor = new cv.Point(-1,-1))` | e.g. `cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3,3))`. Returns a **Mat → must be deleted** (create once, reuse). |
| Erode | `cv.erode(src, dst, kernel, anchor = new cv.Point(-1,-1), iterations = 1, borderType = cv.BORDER_CONSTANT, borderValue = cv.morphologyDefaultBorderValue())` | Removes isolated white speckles. |
| Dilate | `cv.dilate(src, dst, kernel, anchor, iterations = 1, …)` | Grows/merges blobs so one person = one box. 2 iterations is typical. |
| Open/close | `cv.morphologyEx(src, dst, op, kernel, anchor, iterations, …)` | `cv.MORPH_OPEN` = erode→dilate (noise removal), `cv.MORPH_CLOSE` = dilate→erode (fill holes). |
| Contours | `cv.findContours(image, contours, hierarchy, mode, method, offset = new cv.Point(0,0))` | `image` must be 8-bit single-channel binary; objects **white** on **black**. `contours = new cv.MatVector()`, `hierarchy = new cv.Mat()`. Use `cv.RETR_EXTERNAL` (outer blobs only) + `cv.CHAIN_APPROX_SIMPLE` (compress points). Since OpenCV 3.2 the source image is not modified. |
| Area | `cv.contourArea(contour, oriented = false)` | Pixels² at the *processing* resolution. Compare against the **min-size slider**. |
| Box | `cv.boundingRect(contour)` | Returns a plain JS object `{x, y, width, height}`. |
| Draw box | `cv.rectangle(img, pt1, pt2, color, thickness = 1, lineType = cv.LINE_8, shift = 0)` | `pt1 = new cv.Point(x, y)`, `pt2 = new cv.Point(x+w, y+h)`, `color = new cv.Scalar(255, 0, 0, 255)` (RGBA). |
| Draw contours (optional) | `cv.drawContours(image, contours, contourIdx, color, thickness = 1, …)` | `contourIdx = -1` draws all. |
| Count motion pixels | `cv.countNonZero(mask)` | Cheap "how much changed" metric → motion % = `countNonZero / (w*h) * 100`. |
| Running average (alt. A) | `mat.convertTo(dst, cv.CV_32F)` + `cv.addWeighted(src1, alpha, src2, beta, gamma, dst)` | See §4 — this replaces `cv.accumulateWeighted`, which is **not** in the build. |
| Show | `cv.imshow(canvasOrId, mat)` | **Main thread only** (see §3.2). |
| Mat from pixels | `cv.matFromImageData(imageData)` or `mat.data.set(imageData.data)` | Works in a worker. Preferred: allocate once, then `src.data.set(...)` each frame. |

`cv.Point`, `cv.Size`, `cv.Scalar`, `cv.Rect` are plain JS value objects (defined in `helpers.js`) — they do **not** need `.delete()`. Everything that is a `cv.Mat`, `cv.MatVector`, or an algorithm object (`BackgroundSubtractorMOG2`) **does**.

## 3. What is actually in the standard opencv.js build

The prebuilt `opencv.js` only exports functions listed in the whitelist file
[`platforms/js/opencv_js.config.py`](https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py).
We checked the **4.13.0** tag directly:

### 3.1 Included ✅

| Module | Functions/classes this app uses (all present in the 4.13.0 whitelist) |
|---|---|
| `core` | `absdiff`, `addWeighted`, `countNonZero`, `bitwise_and/or/not`, `mean`, `split`, `merge`, `normalize`, `inRange`, `flip` |
| `imgproc` | `cvtColor`, `GaussianBlur`, `blur`, `medianBlur`, `threshold`, `adaptiveThreshold`, `erode`, `dilate`, `morphologyEx`, `getStructuringElement`, `findContours`, `contourArea`, `boundingRect`, `drawContours`, `rectangle`, `putText`, `resize`, `connectedComponentsWithStats`, `minAreaRect`, `convexHull` |
| `video` | `BackgroundSubtractorMOG2` (constructor + `apply`), `createBackgroundSubtractorMOG2`, base `BackgroundSubtractor` (`apply`, `getBackgroundImage`), `calcOpticalFlowFarneback`, `calcOpticalFlowPyrLK`, `CamShift`, `meanShift`, `TrackerMIL` |
| JS helpers (`helpers.js`, always included) | `cv.imread`, `cv.imshow`, `cv.VideoCapture`, `cv.matFromImageData`, `cv.matFromArray`, `Point`, `Size`, `Rect`, `Scalar`, `MinMaxLoc`, … |

### 3.2 Gotchas found in the source

1. **`cv.accumulateWeighted` is NOT in the build.** The classic "running average background" (PyImageSearch style) must be rebuilt from `convertTo` + `addWeighted` (§4).
2. **`cv.imencode` / `imgcodecs` are NOT in the build.** You cannot JPEG-encode with OpenCV. Encode snapshots with the browser instead: `canvas.toBlob(cb, 'image/jpeg', 0.7)` (main thread) or `offscreenCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 })` (worker).
3. **MOG2 only exposes the constructor and `apply`.** Setters like `setVarThreshold`, `setHistory`, and `setDetectShadows` are **not** bound. Changing MOG2 sensitivity therefore means `delete()`-ing the old subtractor and constructing a new one. That throws away the learned background (expect roughly 1–2 s of "everything is motion" while it re-learns). Debounce the slider and apply on release.
4. **`cv.imshow`, `cv.imread`, `cv.VideoCapture` are DOM-only.** In `helpers.js`:
   - `imshow` does `canvas instanceof HTMLCanvasElement` and throws otherwise. `HTMLCanvasElement` does not exist in a worker.
   - `imread` and `VideoCapture` call `document.getElementById` / `document.createElement('canvas')`.

   → In a Web Worker use `cv.matFromImageData` / `mat.data.set()` to get pixels in. To get results out, send back **box coordinates** (or an `ImageData` built from `mat.data`) and draw on the main thread.
5. **`mat.clone()` was shallow in some recent builds.** Emscripten ≥ 3.1.71 added a shallow `ClassHandle.clone()`. OpenCV 4.13's `helpers.js` patches `clone` back to the deep `mat_clone` inside `onRuntimeInitialized` (opencv/opencv#27572, #26643). To be safe on any version, keep a background frame with **`src.copyTo(dst)`** into a pre-allocated Mat instead of `clone()`.
6. OpenCV 4.13 `helpers.js` adds `Symbol.dispose` to `cv.Mat` when the runtime supports it. This allows `using m = new cv.Mat()` in TypeScript 5.2+ and in future JS. Don't rely on it; call `.delete()` explicitly.

### 3.3 Custom (smaller) build

To ship less than the ~10 MB prebuilt file, you can build your own `opencv.js` with a trimmed whitelist that lists only the functions in §2. This needs `emsdk` and `python ./platforms/js/build_js.py build_js --build_wasm --config my_config.py`. The relevant `build_js.py` flags:
- `--build_wasm` builds WebAssembly.
- `SINGLE_FILE=1` is on by default. It embeds the `.wasm` as base64 inside `opencv.js`; `--disable_single_file` emits a separate `opencv_js.wasm`.
- `--simd` builds with `-msimd128`.
- `--threads` builds with `USE_PTHREADS=1`, which needs cross-origin isolation (see doc 05).

See [05 — Netlify](05-netlify-deployment.md) for why this matters.

## 4. Two background-model options (pick A as default)

### A. Running average + absdiff (recommended default)
Simple, explainable, and both sliders take effect live with no reset.
```js
// persistent Mats (allocated once): gray, gray32, bg32, bg8, diff, mask, kernel
cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
cv.GaussianBlur(gray, gray, new cv.Size(21, 21), 0);
if (firstFrame) { gray.convertTo(bg32, cv.CV_32F); firstFrame = false; }
gray.convertTo(gray32, cv.CV_32F);
cv.addWeighted(gray32, ALPHA, bg32, 1 - ALPHA, 0, bg32);   // bg = α·frame + (1-α)·bg   (ALPHA ≈ 0.02–0.1)
bg32.convertTo(bg8, cv.CV_8U);
cv.absdiff(gray, bg8, diff);
cv.threshold(diff, mask, thresholdFromSensitivity, 255, cv.THRESH_BINARY);
cv.erode(mask, mask, kernel, new cv.Point(-1, -1), 1);
cv.dilate(mask, mask, kernel, new cv.Point(-1, -1), 2);
```
Alternatively, plain frame differencing compares against the *previous* frame (`gray.copyTo(prev)`). It is cheaper but only detects *moving edges*, and an object that stops moving disappears.

### B. BackgroundSubtractorMOG2 ("adaptive mode")
Handles gradual lighting changes and per-pixel multimodal backgrounds (flickering screens, leaves) better.
```js
const mog = new cv.BackgroundSubtractorMOG2(500, varThresholdFromSensitivity, true);
mog.apply(blurredGray, fgMask);                          // learningRate -1 = automatic
cv.threshold(fgMask, mask, 200, 255, cv.THRESH_BINARY);  // drop shadow pixels (value 127)
// … same erode/dilate/findContours …
mog.delete();                                            // on stop / on sensitivity change
```

## 5. Suggested defaults and slider mappings (processing at 320×240)

| Parameter | Default | Mapping |
|---|---|---|
| Processing resolution | 320×240 (downscale before sending to the worker) | ~76.8k px; fast on any laptop |
| Target FPS | 10–15 | Motion detection doesn't need 30 fps |
| Blur | 21×21 (A) / 5×5 (B) | odd only |
| Sensitivity slider 1–100 | 50 | A: `T = round(60 - 0.5·s)` → 10…60. B: `varThreshold = round(64 - 0.56·s)` → ~8…64 |
| Min-size slider | 1 % of frame | `minArea = pct/100 · w · h` (store as **percent**, so it's resolution-independent) |
| Kernel | 3×3 ellipse; erode ×1, dilate ×2 | |
| Event trigger | total motion ≥ 1 % for ≥ 3 consecutive frames | debounce avoids single-frame flicker |
| Warm-up | ignore the first ~30 frames | camera auto-exposure / MOG2 learning |
| Cooldown | 10 s | see doc 04 |

## 6. Contour loop pattern (memory-safe)

```js
contours = new cv.MatVector(); hierarchy = new cv.Mat();     // or reuse persistent ones
cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
const boxes = []; let area = 0;
for (let i = 0; i < contours.size(); i++) {
  const c = contours.get(i);            // .get() returns a NEW Mat wrapper → must delete
  try {
    const a = cv.contourArea(c);
    if (a < minArea) continue;
    area += a;
    boxes.push(cv.boundingRect(c));     // {x, y, width, height}
  } finally { c.delete(); }
}
contours.delete(); hierarchy.delete();  // if created per frame
```

## 7. Loading opencv.js and knowing when it is ready

The official "Using OpenCV.js" page (4.13.0) gives these rules:
- Get the file from the docs zip in each GitHub release, from `https://docs.opencv.org/{VERSION}/opencv.js`, or build it yourself.
- Load it with `<script async src="opencv.js">`.
- **"The promise-typed `cv` object should be unwrapped with `await`"**: `cv = (cv instanceof Promise) ? await cv : cv;`
- Or set a global `var Module = { onRuntimeInitialized() { … } }` **before** the script loads.
- "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."

How it works: the build is Emscripten `MODULARIZE=1` with `EXPORT_NAME='cv'`, wrapped in a UMD shim (`make_umd.py`). The shim sets `root.cv = factory()` for window, worker (`importScripts`) and other shells, and the factory returns `cv(Module)` (a Promise in current builds).

**Robust readiness helper (works for Promise-style and older callback-style builds):**
```js
function cvReady(timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('OpenCV.js load timeout')), timeoutMs);
    // Strip the legacy Emscripten Module.then (present in prebuilt builds, e.g. 4.12): resolving a Promise
    // with an object that has .then makes the engine call it forever and the page/worker hangs.
    const done = (c) => { clearTimeout(t); if (typeof c.then === 'function') delete c.then; self.cv = c; resolve(c); };
    let c = self.cv;
    if (!c) return reject(new Error('opencv.js not loaded (404? wrong path?)'));
    if (c instanceof Promise) return c.then(done, reject);
    if (c.Mat) return done(c);                               // already initialized
    c.onRuntimeInitialized = () => done(c);                  // older builds
  });
}
```
Pitfalls (both verified in Chromium):
- Setting `cv.onRuntimeInitialized` **after** the runtime already initialized never fires, and the app hangs on "Loading…". Always check `cv.Mat` first, and always use a timeout.
- Prebuilt opencv.js (e.g. 4.12 from npm, our CDN fallback B) defines a legacy `Module.then`. **Never `return cv` from an async function, `await cv`, or `resolve(cv)` while `cv.then` exists.** The engine treats it as a thenable and loops forever, and the tab freezes. Delete `cv.then` first, as above. Show the loading state in the UI: `getVersionString?.()` once ready.

In this app opencv.js is loaded **inside the worker** with `importScripts('/vendor/opencv-4.12.0/opencv.js')` (classic worker — see doc 02), not on the page.

## Sources
- OpenCV.js tutorials root: https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html
- Using OpenCV.js: https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
- Getting Started with Videos: https://docs.opencv.org/4.13.0/dd/d00/tutorial_js_video_display.html
- Smoothing: https://docs.opencv.org/4.13.0/dd/d6a/tutorial_js_filtering.html
- Thresholding: https://docs.opencv.org/4.13.0/d7/dd0/tutorial_js_thresholding.html
- Morphological ops: https://docs.opencv.org/4.13.0/d4/d76/tutorial_js_morphological_ops.html
- Contours getting started: https://docs.opencv.org/4.13.0/d5/daa/tutorial_js_contours_begin.html
- Contour features: https://docs.opencv.org/4.13.0/dc/dcf/tutorial_js_contour_features.html
- Background subtraction: https://docs.opencv.org/4.13.0/de/df4/tutorial_js_bg_subtraction.html
- Build whitelist (4.13.0): https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py
- JS helpers (4.13.0): https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js
- Build script: https://github.com/opencv/opencv/blob/4.13.0/platforms/js/build_js.py
