// Example 03 — Perspective warp + adaptive threshold ("document scanner" round trip).
// 1. Make a flat 200×140 "page" (white, with 3 dark text lines).
// 2. Warp it INTO a tilted quadrilateral in a 400×300 scene (simulates a photo).
// 3. Recover it with getPerspectiveTransform(quad → rectangle) + warpPerspective.
// 4. Binarize with adaptiveThreshold and check the text lines survived.
// Sources: https://docs.opencv.org/4.13.0/dd/d52/tutorial_js_geometric_transformations.html
//          https://docs.opencv.org/4.13.0/d7/dd0/tutorial_js_thresholding.html

function perspectiveWarpExample(cv) {
  const PW = 200, PH = 140, TEXT_ROWS = [35, 70, 105];
  const page = new cv.Mat(PH, PW, cv.CV_8UC1, new cv.Scalar(235));
  const scene = new cv.Mat(), recovered = new cv.Mat(), binary = new cv.Mat();
  // 4 corner points as CV_32FC2 (x,y pairs). 3 of the 4 points must not be collinear.
  const rect = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, PW, 0, PW, PH, 0, PH]);
  const quad = cv.matFromArray(4, 1, cv.CV_32FC2, [70, 40, 330, 75, 310, 260, 45, 225]);
  let toScene = null, toPage = null;
  try {
    for (const y of TEXT_ROWS) cv.line(page, new cv.Point(20, y), new cv.Point(180, y), new cv.Scalar(20), 4);

    toScene = cv.getPerspectiveTransform(rect, quad);      // 3×3, CV_64FC1
    cv.warpPerspective(page, scene, toScene, new cv.Size(400, 300), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(60));

    toPage = cv.getPerspectiveTransform(quad, rect);       // inverse mapping
    cv.warpPerspective(scene, recovered, toPage, new cv.Size(PW, PH), cv.INTER_LINEAR, cv.BORDER_REPLICATE, new cv.Scalar());

    // blockSize must be odd (3,5,7,…); C is subtracted from the local (Gaussian-weighted) mean
    cv.adaptiveThreshold(recovered, binary, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, 15, 10);

    const rowDarkness = y => { let dark = 0; for (let x = 30; x < 170; x++) if (binary.ucharPtr(y, x)[0] === 0) dark++; return dark / 140; };
    const textRows = TEXT_ROWS.map(rowDarkness);
    const blankRows = [52, 88].map(rowDarkness);
    let onlyBinary = true;
    for (let i = 0; i < binary.data.length; i++) if (binary.data[i] !== 0 && binary.data[i] !== 255) { onlyBinary = false; break; }

    const pass = recovered.cols === PW && recovered.rows === PH && onlyBinary
      && textRows.every(d => d > 0.8) && blankRows.every(d => d < 0.1)
      && toScene.type() === cv.CV_64FC1 && toScene.rows === 3 && toScene.cols === 3;
    return { pass, size: [recovered.cols, recovered.rows], onlyBinary,
             textRowDarkness: textRows.map(d => +d.toFixed(2)), blankRowDarkness: blankRows.map(d => +d.toFixed(2)) };
  } finally {
    [page, scene, recovered, binary, rect, quad, toScene, toPage].forEach(m => m && m.delete());
  }
}
if (typeof module !== 'undefined') module.exports = { perspectiveWarpExample };
