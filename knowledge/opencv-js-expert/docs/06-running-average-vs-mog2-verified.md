# Running average vs MOG2: measured on the same synthetic webcam

**Source(s):**
- https://docs.opencv.org/4.13.0/de/df4/tutorial_js_bg_subtraction.html
- https://docs.opencv.org/4.13.0/dd/d00/tutorial_js_video_display.html
- https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py (MOG2 binds only the constructor + `apply`; no `accumulateWeighted`)
- Measurements: `examples/02-running-average-motion-boxes.js` and `examples/03-mog2-motion-boxes.js`

_Retrieved/measured 2026-12-01 in headless Chromium with the prebuilt opencv.js 4.12 (the same build as CDN fallback B)._

**Scene** (`examples/00-synthetic-scene.js`): 320×240 static gradient, 4 flickering 2×2 noise specks per frame, then a white 30×30 square moving right 5 px/frame. 30 warm-up frames, then 40 moving frames. Both pipelines use: 5×5 blur, dilate ×2 (3×3), `RETR_EXTERNAL`, min area 0.5 % of the frame.

| Measurement | Running average (α 0.05, T 35) | MOG2 (500, 16, shadows) |
|---|---|---|
| Boxes during warm-up (after 5 frames) | 0 | 0 |
| Noise contours removed by the min-area filter | 132 over 25 frames | (not reached: MOG2 already rejects most flicker) |
| Frames with exactly 1 box containing the square | 38 / 38 | 38 / 38 |
| Extra box length **behind** the square ("ghost trail") | **2 → 38 px**, growing as it moves | **4 px** (only dilation padding) |
| First frame of a brand-new model (raw mask, before any threshold) | (initialized from the first frame) | **every pixel non-zero**: value **127 (shadow)**, or 255 only if the frame is all black (see the correction below) |
| First frame after recreating for a sensitivity change | n/a: sliders apply live | same as a brand-new model: raw mask all 127; **0 %** after our threshold at 200 |
| Shadow pixels (value 127) | n/a | 7 in 40 frames |
| Time for 70 frames (incl. a JS loop counting shadow pixels in MOG2) | ≈ 130 ms | ≈ 1,400 ms |

## Correction (verified 2026-12-01 with the shipped pipeline, `.scratch/iris/test-pipeline.mjs` + `probe-mog2.mjs`)
- **MOG2 first frame:** earlier versions of this note said "100 % foreground". That figure counted *raw non-zero* pixels (`countNonZero(fg)` in example 03, whose `fgPct ≥ 90` check is still true for the raw mask). A probe of the raw mask shows a new MOG2 sets **every pixel of its first frame to 127 (shadow)**, or 255 only for an all-black frame, and all 0 from the second frame (320×240 gradient, flat gray and black frames, varThreshold 36). The shipped pipeline thresholds the mask at 200, so the **first frame after a create or recreate is clean (0 % motion, 0 boxes)**, unless the frame is black.
  - The 30-frame MOG2 warm-up stays, but for other reasons: camera auto-exposure, black start-up frames, and a young model with almost no variance learned.
- **Ghost trail with the shipped settings:** with the 21×21 blur, erode ×1 + dilate ×2 (3×3 ellipse), T 35 and α 0.05, the running average's trail behind the moving square measured **1–3 px** (38/38 frames tracked, one box each). The 2 → 38 px in the table was with a 5×5 blur and **no erode**: the large blur spreads the trail's small per-pixel difference below T, and the erode removes the thin remainder. MOG2 with the shipped settings measured 2–3 px.
- Same run, p95 ms per frame at 320×240 (end-to-end in the worker, headless Chromium): running average 7–10 ms, MOG2 3–4 ms, on both the self-hosted and CDN 4.12.0 builds.

## What this means for the app
- **The running average's ghost trail is real** (large with a small blur and no erode; only 1–3 px with the shipped 21×21 blur + erode, see the correction above). The background model still contains where the object just was. Effects:
  - Boxes are longer than the object on the trailing side.
  - With a high trail, `motionPct` overstates the object's size.
  - Lower `ALPHA` gives a longer memory and longer trails; higher `ALPHA` "absorbs" slow or stopped objects sooner. 0.02–0.1 is the sensible range.
- **MOG2 gives tighter boxes** (the ~10× cost in the table included a JS loop counting shadow pixels; the shipped MOG2 path is not slower than the running average). It also needs a warm-up after **every** construction (auto-exposure, black frames, young model; not a first-frame flood, see the correction):
  - Show "Learning the scene…" and suppress alerts for about 30 frames after start **and** after a sensitivity change.
  - The only way to change `varThreshold` is `delete()` plus a new instance.
- **Keep the min-area filter.** It is what removes sensor-noise blobs when the blur is small.
- **Defaults stand:** running average is the default (cheap, live sliders); MOG2 is the "adaptive" option for scenes with lighting drift.
