# What the standard opencv.js build includes (whitelist)

**Source(s):**
- https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py
- https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/helpers.js

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

Only functions listed in `opencv_js.config.py` are exported. At tag 4.13.0:
- **core:** `absdiff, add, addWeighted, bitwise_*, compare, convertScaleAbs, countNonZero, inRange, mean, meanStdDev, merge, minMaxLoc, normalize, split, subtract, flip, …`
- **imgproc:** `adaptiveThreshold, approxPolyDP, arcLength, boundingRect, Canny, circle, contourArea, convexHull, cvtColor, dilate, drawContours, erode, fillPoly, findContours, fitEllipse, GaussianBlur, getPerspectiveTransform, getStructuringElement, line, medianBlur, minAreaRect, morphologyEx, putText, rectangle, resize, threshold, warpAffine, warpPerspective, …`
- **video:** `BackgroundSubtractorMOG2` (constructor + `apply`), `createBackgroundSubtractorMOG2`, `calcOpticalFlowFarneback`, `calcOpticalFlowPyrLK`, `CamShift`, `meanShift`, `TrackerMIL`.
- **Not included:** `accumulateWeighted` (use `convertTo` + `addWeighted`), `imencode`/imgcodecs (use `canvas.toBlob`), and MOG2 setters.
- **helpers.js (always present):** `imread`, `imshow` and `VideoCapture` are DOM-only. `matFromImageData` and `matFromArray` work in workers.
