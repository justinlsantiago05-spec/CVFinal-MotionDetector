# Geometric transforms and perspective warp

**Source(s):**
- https://docs.opencv.org/4.13.0/dd/d52/tutorial_js_geometric_transformations.html

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

## Perspective transformation (quoted)
- "For perspective transformation, you need a 3x3 transformation matrix. Straight lines will remain straight even after the transformation."
- "You need 4 points on the input image and corresponding points on the output image. Among these 4 points, 3 of them should not be collinear."
- Find the matrix with `cv.getPerspectiveTransform(src, dst)`, where `src` and `dst` are the quadrangle vertices.
- Then call `cv.warpPerspective(src, dst, M, dsize, flags = cv.INTER_LINEAR, borderMode = cv.BORDER_CONSTANT, borderValue = new cv.Scalar())`:
  - `M` is a "3 × 3 transformation matrix (cv.CV_64FC1 type)".
  - `flags` combines `INTER_LINEAR`/`INTER_NEAREST` and optionally `WARP_INVERSE_MAP`.

## Building the point Mats
- `cv.matFromArray(4, 1, cv.CV_32FC2, [x0,y0, x1,y1, x2,y2, x3,y3])`.
- Delete the two point Mats and the returned `M` afterwards.

## Related (same tutorial)
- `cv.resize`, `cv.warpAffine` + `cv.getAffineTransform` (3 point pairs), and `cv.getRotationMatrix2D`.

## Verified here (`examples/03-perspective-warp-adaptive-threshold.js`)
- A round trip (rectangle → tilted quad → rectangle) returns a 200×140 page, and `M.type() === cv.CV_64FC1`.
- After `adaptiveThreshold`, the text rows are 100 % dark and the blank rows 0 %.
