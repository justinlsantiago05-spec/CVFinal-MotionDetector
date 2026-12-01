---
name: background-modeling
description: "Build and tune the background model: running average via convertTo + addWeighted (default, since accumulateWeighted is not in the build) or BackgroundSubtractorMOG2 (constructor + apply only), plus warm-up. Use when implementing or tuning how 'background' is learned."
---

# Background modeling

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `opencv-js-expert` · **Shared with:** `qa-test-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Mode A: running average + absdiff (DEFAULT)
```js
gray.convertTo(gray32, cv.CV_32F);
if (firstFrame) { gray32.copyTo(bg32); firstFrame = false; }
cv.addWeighted(gray32, ALPHA, bg32, 1 - ALPHA, 0, bg32);   // ALPHA 0.05 shipped (range 0.02–0.1)
bg32.convertTo(bg8, cv.CV_8U);
cv.absdiff(gray, bg8, diff);
```
- `cv.accumulateWeighted` is **not** in the opencv.js whitelist. Don't use it.
- The sliders take effect live, with no reset.

## Mode B: MOG2 ("adaptive")
- `new cv.BackgroundSubtractorMOG2(history=500, varThreshold=16, detectShadows=true)`, then `mog.apply(frame, fgMask)`.
- Shadows = 127 in the mask, so `cv.threshold(fgMask, mask, 200, 255, THRESH_BINARY)` removes them.
- **Only the constructor and `apply` are bound** (no `setVarThreshold`). A sensitivity change means `mog.delete()` plus a new instance. Debounce the slider and apply on release.
- Always `mog.delete()` on stop.

## Warm-up and robustness
- Shipped warm-up: **5 frames for running-average**, **30 for MOG2** (a fresh MOG2 calls ~100 % of the first frame motion). Pre-blur: **21×21 Gaussian for running-average, 5×5 for MOG2** (MOG2 rejects flicker itself). MOG2 `varThreshold = round(64 - 0.56·s)`, history 500, mask threshold 200. Report `state: 'warming-up'` (also after every sensitivity change in MOG2 mode, since MOG2 is recreated). No alerts or event saves while warming up.
- Use `copyTo`, **not** `clone()`. `clone()` was shallow in some Emscripten builds; 4.13 patches it, but our 4.12 builds (A and B) may not.
