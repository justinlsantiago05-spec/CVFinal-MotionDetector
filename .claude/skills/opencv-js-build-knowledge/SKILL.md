---
name: opencv-js-build-knowledge
description: "Know exactly which functions the standard opencv.js build includes (opencv_js.config.py whitelist), which helpers are DOM-only, and build quirks like clone() vs copyTo. Use before calling any cv.* function or when a cv function is undefined."
---

# OpenCV.js build knowledge

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `opencv-js-expert` · **Shared with:** `webassembly-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Verified against `platforms/js/opencv_js.config.py` @ 4.13.0
- ✅ core: `absdiff, addWeighted, countNonZero, bitwise_*, mean, split, merge, normalize, inRange, flip`
- ✅ imgproc: `cvtColor, GaussianBlur, blur, medianBlur, threshold, adaptiveThreshold, erode, dilate, morphologyEx, getStructuringElement, findContours, contourArea, boundingRect, drawContours, rectangle, putText, resize, connectedComponentsWithStats, minAreaRect, convexHull`
- ✅ video: `BackgroundSubtractorMOG2` (**constructor + `apply` only**), `BackgroundSubtractor.apply/getBackgroundImage`, `calcOpticalFlowFarneback/PyrLK`, `CamShift`, `meanShift`
- ❌ **`accumulateWeighted`** (use `convertTo` + `addWeighted`)
- ❌ **`imencode` / imgcodecs** (use `canvas.toBlob` / `OffscreenCanvas.convertToBlob`)
- ❌ MOG2 setters (`setVarThreshold`, `setHistory`, …)

## helpers.js
- `cv.imshow` throws unless given an `HTMLCanvasElement`. `cv.imread`/`cv.VideoCapture` use `document`. **All three are main-thread only.**
- The worker uses `cv.matFromImageData(imageData)` or `mat.data.set(imageData.data)`.
- `cv.Point/Size/Scalar/Rect` are plain JS objects (no delete).
- 4.13 patches `Mat.prototype.clone` back to deep `mat_clone` inside `onRuntimeInitialized`. **Our shipped 4.12 builds (A and B) may still have a shallow `clone()`**, so always use `copyTo` into a pre-allocated Mat.

## Version note (decision A/B)
- Both the primary (self-hosted) and the fallback (CDN) builds are **4.12.0** (`@techstark/opencv-js@4.12.0-release.1`); the whitelist above was read at 4.13.0 source. Use only APIs present in both; everything listed above is.
