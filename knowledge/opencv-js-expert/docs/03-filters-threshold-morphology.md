# Smoothing, thresholding (incl. adaptive) and morphology

**Source(s):**
- https://docs.opencv.org/4.13.0/dd/d6a/tutorial_js_filtering.html
- https://docs.opencv.org/4.13.0/d7/dd0/tutorial_js_thresholding.html
- https://docs.opencv.org/4.13.0/d4/d76/tutorial_js_morphological_ops.html

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

## Smoothing
- `cv.GaussianBlur(src, dst, ksize, sigmaX, sigmaY = 0, borderType = cv.BORDER_DEFAULT)`. If both sigmas are 0 they are computed from `ksize`.
- `cv.blur(src, dst, ksize, anchor = new cv.Point(-1,-1), borderType)`.
- `cv.medianBlur(src, dst, ksize)`: "aperture linear size; it must be odd and greater than 1".

## Thresholding
- `cv.threshold(src, dst, thresh, maxval, type)`.
- Types: `cv.THRESH_BINARY`, `THRESH_BINARY_INV`, `THRESH_TRUNC`, `THRESH_TOZERO`, `THRESH_OTSU`, `THRESH_TRIANGLE`.
- `cv.adaptiveThreshold(src, dst, maxValue, adaptiveMethod, thresholdType, blockSize, C)`:
  - `src` is an "8-bit single-channel image".
  - `thresholdType` is "either `cv.THRESH_BINARY` or `cv.THRESH_BINARY_INV`".
  - `blockSize` is the neighborhood size "3, 5, 7, and so on".
  - `C` is a "constant subtracted from the mean or weighted mean".
  - Methods: `cv.ADAPTIVE_THRESH_MEAN_C` and `cv.ADAPTIVE_THRESH_GAUSSIAN_C`.

## Morphology
- `cv.erode(src, dst, kernel, anchor = new cv.Point(-1,-1), iterations = 1, borderType = cv.BORDER_CONSTANT, borderValue = cv.morphologyDefaultBorderValue())`. `cv.dilate` has the same signature.
- `cv.morphologyEx(src, dst, op, kernel, anchor, iterations, …)`, where `op` is a `cv.MorphTypes` value (`MORPH_OPEN`, `MORPH_CLOSE`, …).
- `cv.getStructuringElement(shape, ksize, anchor)`. Shapes: `cv.MORPH_RECT`, `MORPH_ELLIPSE`, `MORPH_CROSS`. The kernel is a Mat, so delete it.

## Project usage
- Sensitivity maps to the `threshold` value.
- Noise clean-up is erode ×1 then dilate ×2 with a 3×3 ellipse.
- `adaptiveThreshold` is for uneven lighting in still images. It is **not** used for motion masks: a motion mask thresholds a *difference* image, where a single global threshold (the sensitivity slider) is the right tool.
- Blur size matters (verified in `examples/02`): with a 5×5 blur, 2×2 sensor-noise specks survive the threshold as small blobs, and the **min-area filter** removes them. With 21×21 they mostly vanish before thresholding.
