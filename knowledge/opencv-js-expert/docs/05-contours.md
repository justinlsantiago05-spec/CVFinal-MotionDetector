# Contours: finding, drawing and features

**Source(s):**
- https://docs.opencv.org/4.13.0/d5/daa/tutorial_js_contours_begin.html
- https://docs.opencv.org/4.13.0/dc/dcf/tutorial_js_contour_features.html

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

## Finding and drawing
- "For better accuracy, use binary images. So before finding contours, apply threshold or canny edge detection."
- "Since opencv 3.2 source image is not modified by this function."
- "Object to be found should be white and background should be black."
- `cv.findContours(image, contours, hierarchy, mode, method, offset = new cv.Point(0,0))`:
  - `contours = new cv.MatVector()` and `hierarchy = new cv.Mat()`.
  - `mode` is a `cv.RetrievalModes` value (we use `cv.RETR_EXTERNAL`).
  - `method`: `cv.CHAIN_APPROX_NONE` (all points) or `cv.CHAIN_APPROX_SIMPLE` ("removes all redundant points and compresses the contour").
- `cv.drawContours(image, contours, contourIdx, color, thickness = 1, lineType = cv.LINE_8, hierarchy, maxLevel, offset)`. A negative `contourIdx` draws all; a negative `thickness` fills.

## Features (JS signatures)
- `cv.moments(array, binaryImage = false)`
- `cv.contourArea(contour, oriented = false)`
- `cv.arcLength(curve, closed)`
- `cv.approxPolyDP(curve, approxCurve, epsilon, closed)`
- `cv.convexHull(points, hull, clockwise = false, returnPoints = true)`
- `cv.isContourConvex(cnt)`
- `cv.boundingRect(points)` returns `{x, y, width, height}`
- `cv.minAreaRect(points)`
- `cv.minEnclosingCircle(points)`
- `cv.fitEllipse(points)`
- `cv.fitLine(points, line, distType, param, reps, aeps)`

## Project usage
- Filter contours with `contourArea ≥ minArea`, where minArea comes from the min-size slider as a percent of the frame.
- Each box is `boundingRect`.
- Motion % is `countNonZero(mask)/(w·h)`.
