# Canny edge detection

**Source(s):**
- https://docs.opencv.org/4.13.0/d7/de1/tutorial_js_canny.html

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

## Algorithm (tutorial theory)
1. Noise reduction with a 5×5 Gaussian filter.
2. Intensity gradient: Sobel in x and y. Edge gradient is `G = √(Gx² + Gy²)` and direction is `θ = atan(Gy/Gx)`.
3. Non-maximum suppression keeps only local maxima along the gradient direction.
4. Hysteresis thresholding with two thresholds:
   - Gradient above `maxVal` is a sure edge; below `minVal` is discarded.
   - In between, a pixel is kept only if it connects to a sure edge.

## Signature
`cv.Canny(image, edges, threshold1, threshold2, apertureSize = 3, L2gradient = false)`
- `image`: 8-bit input.
- `edges`: single-channel 8-bit output of the same size.
- `threshold1` and `threshold2`: the hysteresis thresholds.
- `apertureSize`: the Sobel aperture.
- `L2gradient`: if true, uses √(Gx²+Gy²); otherwise |Gx|+|Gy|.

## Verified here (`examples/02-canny-contours-shapes.js`)
- Canny(50, 150) on a filled rectangle and a filled circle gives 688 edge pixels.
- `findContours(RETR_EXTERNAL)` on the edges finds 2 contours.
- `approxPolyDP(ε = 2 % of the perimeter)` gives 4 vertices for the rectangle and 8 for the circle.
