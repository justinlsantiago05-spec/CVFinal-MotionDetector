# OpenCV.js Video Analysis tutorials: which technique fits a motion detector

**Source(s):**
- https://docs.opencv.org/4.13.0/de/db6/tutorial_js_table_of_contents_video.html (Video Analysis index)
- https://docs.opencv.org/4.13.0/de/df4/tutorial_js_bg_subtraction.html (Background Subtraction)
- https://docs.opencv.org/4.13.0/db/d7f/tutorial_js_lucas_kanade.html (Optical Flow)
- https://docs.opencv.org/4.13.0/df/def/tutorial_js_meanshift.html (Meanshift and Camshift)

_Retrieved 2026-12-01. Notes are paraphrased from the official pages above; short quotes are marked with quotation marks._

The Video Analysis section has three tutorials.

## 1. Background Subtraction: **our technique**
- "In several applications, we need to extract foreground for further operations like object tracking. Background Subtraction is a well-known method in those cases."
- The tutorial's examples match a static webcam exactly: "a visitor counter where a static camera takes the number of visitors entering or leaving the room".
- "If you have an image of background alone… Just subtract the new image from the background." That is our **running average + absdiff** (example 02).
- "In most of the cases, you may not have such an image, so we need to extract the background from whatever images we have." That is what the running average and **MOG2** (example 03) do.
- "It become more complicated when there is shadow… since shadow is also moving, simple subtraction will mark that also as foreground." MOG2 with `detectShadows=true` marks shadows as 127, so we threshold at 200.
- Details: `07-background-subtraction-and-video.md`.

## 2. Optical Flow: not needed for detection
- "Optical flow is the pattern of apparent motion of image objects between two consecutive frames caused by the movement of object or camera. It is 2D vector field."
- Assumptions: "The pixel intensities of an object do not change between consecutive frames" and "Neighbouring pixels have similar motion."
- Sparse: `cv.calcOpticalFlowPyrLK(prevImg, nextImg, prevPts, nextPts, status, err, winSize = new cv.Size(21,21), maxLevel = 3, criteria, flags = 0, minEigThreshold = 1e-4)`, with points from `cv.goodFeaturesToTrack()` (Shi-Tomasi corners).
- Dense: `cv.calcOpticalFlowFarneback(prev, next, flow, pyrScale, levels, winsize, iterations, polyN, polySigma, flags)`.
- **Why not for us:** optical flow tells *how* things move (direction and speed), at a much higher per-frame cost. We only need *where something changed*. Possible future use: ignoring camera shake, or estimating direction of travel.

## 3. Meanshift / Camshift: not needed for detection
- Meanshift moves a window "to the new location with maximum density" of a probability image (a histogram back-projection of a target you selected). Camshift also adapts the window size ($s=\sqrt{M_{00}/256}$) and orientation.
- `cv.meanShift(probImage, window, criteria)` and `cv.CamShift(probImage, window, criteria)`. `probImage` comes from `cv.calcBackProject`.
- **Why not for us:** these **track a known target** after initialization. A motion detector must find *any* new object without a target model. Possible future use: following one detected object across frames.

## Decision recorded for the team
Detection is background subtraction. **Running average + absdiff** is the default (cheap; sliders apply live). **MOG2** is the optional "adaptive" mode. Their measured trade-offs are in `06-running-average-vs-mog2-verified.md`.
