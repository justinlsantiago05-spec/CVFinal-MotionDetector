// Example 02 — Canny edges → contours → shape features (approxPolyDP, boundingRect, contourArea).
// Draws a filled rectangle and a filled circle, finds their outlines with cv.Canny,
// then classifies each external contour by the number of polygon vertices.
// Sources: https://docs.opencv.org/4.13.0/d7/de1/tutorial_js_canny.html
//          https://docs.opencv.org/4.13.0/d5/daa/tutorial_js_contours_begin.html
//          https://docs.opencv.org/4.13.0/dc/dcf/tutorial_js_contour_features.html

function cannyContoursExample(cv) {
  const img = cv.Mat.zeros(200, 300, cv.CV_8UC1);
  const edges = new cv.Mat();
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  try {
    cv.rectangle(img, new cv.Point(20, 20), new cv.Point(120, 100), new cv.Scalar(255), -1);
    cv.circle(img, new cv.Point(220, 100), 50, new cv.Scalar(255), -1);

    // threshold1 = minVal, threshold2 = maxVal for hysteresis; apertureSize 3 (Sobel), L2gradient false
    cv.Canny(img, edges, 50, 150, 3, false);
    cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const shapes = [];
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);
      const approx = new cv.Mat();
      try {
        const peri = cv.arcLength(c, true);
        cv.approxPolyDP(c, approx, 0.02 * peri, true);   // epsilon = 2 % of perimeter
        const r = cv.boundingRect(c);
        shapes.push({ vertices: approx.rows, kind: approx.rows === 4 ? 'rectangle' : approx.rows > 6 ? 'circle' : 'other',
                      rect: r, area: Math.round(cv.contourArea(c)) });
      } finally { approx.delete(); c.delete(); }
    }
    shapes.sort((a, b) => a.rect.x - b.rect.x);
    const pass = shapes.length === 2 && shapes[0].kind === 'rectangle' && shapes[1].kind === 'circle'
      && Math.abs(shapes[0].rect.width - 101) <= 2 && Math.abs(shapes[1].rect.width - 101) <= 3;
    return { pass, edgePixels: cv.countNonZero(edges), shapes };
  } finally {
    img.delete(); edges.delete(); contours.delete(); hierarchy.delete();
  }
}
if (typeof module !== 'undefined') module.exports = { cannyContoursExample };
