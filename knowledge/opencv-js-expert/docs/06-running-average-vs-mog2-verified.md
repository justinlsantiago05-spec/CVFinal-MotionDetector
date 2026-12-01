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
| First frame of a brand-new model | (initialized from the first frame) | **100 % of the frame is foreground** |
| First frame after recreating for a sensitivity change | n/a: sliders apply live | **100 % foreground**, so it must warm up again |
| Shadow pixels (value 127) | n/a | 7 in 40 frames |
| Time for 70 frames (incl. a JS loop counting shadow pixels in MOG2) | ≈ 130 ms | ≈ 1,400 ms |

## What this means for the app
- **The running average's ghost trail is real.** The background model still contains where the object just was. Effects:
  - Boxes are longer than the object on the trailing side.
  - With a high trail, `motionPct` overstates the object's size.
  - Lower `ALPHA` gives a longer memory and longer trails; higher `ALPHA` "absorbs" slow or stopped objects sooner. 0.02–0.1 is the sensible range.
- **MOG2 gives tighter boxes but costs more.** It also needs a warm-up after **every** construction:
  - Show "Learning the scene…" and suppress alerts for about 30 frames after start **and** after a sensitivity change.
  - The only way to change `varThreshold` is `delete()` plus a new instance.
- **Keep the min-area filter.** It is what removes sensor-noise blobs when the blur is small.
- **Defaults stand:** running average is the default (cheap, live sliders); MOG2 is the "adaptive" option for scenes with lighting drift.
