# Loading OpenCV.js and knowing when it is ready

**Source(s):**
- https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
- https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

## Official guidance
- Get `opencv.js` from the `opencv-{VERSION}-docs.zip` of a GitHub release, from `https://docs.opencv.org/{VERSION}/opencv.js`, or build it yourself ("Build OpenCV.js" tutorial).
- Load it synchronously with `<script src="opencv.js">`, or asynchronously with `async` plus an `onload` callback.
- "Once `opencv.js` is ready, you can access OpenCV objects and functions through `cv` object. The promise-typed `cv` object should be unwrap with `await` operator": `cv = (cv instanceof Promise) ? await cv : cv;`
- The tutorial's final page also defines `var Module = { onRuntimeInitialized() { … 'OpenCV.js is ready.' } }` before the script (Emscripten hook).
- Display a Mat on a `<canvas>` with `cv.imshow('canvasOutput', mat)`. Read one with `cv.imread(imgElement)`.
- "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."

## Verified in this repo (Chromium, prebuilt opencv.js 4.12 from npm, which is our CDN fallback B)
- That build exposes `cv` as a **plain object, not a Promise**, so readiness comes from `onRuntimeInitialized` (≈0.6 s in headless Chromium).
- **Trap:** the object has a legacy `Module.then(func)`. Returning `cv` from an `async` function, `await cv`, or `resolve(cv)` makes the engine call `.then` forever, and the tab hangs and dies. **Delete `cv.then` before handing `cv` to a Promise.** See `examples/run-examples.html`.
- Check `cv.Mat` before attaching `onRuntimeInitialized`. If the runtime already initialized, the callback never fires.
- `cv.imshow`, `cv.imread` and `cv.VideoCapture` use `document`/`HTMLCanvasElement`, so they are **not usable in a Web Worker** (helpers.js source).
