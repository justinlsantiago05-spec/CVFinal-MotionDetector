// Example 01 — cv.Mat lifecycle + the project's motion pipeline (running average + absdiff).
// What good looks like:
//   * every Mat is allocated ONCE and reused for every frame
//   * contours.get(i) results are deleted inside the loop
//   * everything is deleted at the end (we verify with isDeleted())
//   * copyTo instead of clone() (clone was shallow in some Emscripten builds)
// Sources: https://docs.opencv.org/4.13.0/de/d06/tutorial_js_basic_ops.html
//          https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
// Runs in a page or a classic worker: call motionPipelineExample(cv).

function motionPipelineExample(cv) {
  const W = 320, H = 240, ALPHA = 0.05, THRESH = 35, MIN_AREA = 0.01 * W * H; // 1 % of frame

  // ---- persistent Mats (allocate once) ----
  const background = new cv.Mat(H, W, cv.CV_8UC4, new cv.Scalar(40, 40, 40, 255));
  const moving = new cv.Mat();
  const gray = new cv.Mat(), gray32 = new cv.Mat(), bg32 = new cv.Mat(), bg8 = new cv.Mat();
  const diff = new cv.Mat(), mask = new cv.Mat();
  const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
  const contours = new cv.MatVector(), hierarchy = new cv.Mat();
  const all = [background, moving, gray, gray32, bg32, bg8, diff, mask, kernel, contours, hierarchy];
  let firstFrame = true;

  function processFrame(srcRGBA) {
    cv.cvtColor(srcRGBA, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(21, 21), 0);
    gray.convertTo(gray32, cv.CV_32F);
    if (firstFrame) { gray32.copyTo(bg32); firstFrame = false; }
    bg32.convertTo(bg8, cv.CV_8U);                               // compare against the model BEFORE updating it
    cv.absdiff(gray, bg8, diff);
    cv.addWeighted(gray32, ALPHA, bg32, 1 - ALPHA, 0, bg32);     // bg = α·frame + (1-α)·bg  (no accumulateWeighted in opencv.js)
    cv.threshold(diff, mask, THRESH, 255, cv.THRESH_BINARY);
    cv.erode(mask, mask, kernel, new cv.Point(-1, -1), 1);
    cv.dilate(mask, mask, kernel, new cv.Point(-1, -1), 2);
    cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const boxes = [];
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);                                   // a NEW Mat wrapper → must be deleted
      try {
        if (cv.contourArea(c) >= MIN_AREA) boxes.push(cv.boundingRect(c));
      } finally { c.delete(); }
    }
    return { boxes, motionPct: +(cv.countNonZero(mask) / (W * H) * 100).toFixed(2) };
  }

  try {
    // 1) a static scene: 30 identical frames → no boxes
    let staticBoxes = 0;
    for (let i = 0; i < 30; i++) staticBoxes += processFrame(background).boxes.length;

    // 2) an object appears: white 70×90 rectangle at (100,60)
    background.copyTo(moving);
    cv.rectangle(moving, new cv.Point(100, 60), new cv.Point(170, 150), new cv.Scalar(255, 255, 255, 255), -1);
    const hit = processFrame(moving);

    // 3) soak: 300 more frames through the same persistent Mats (no new allocations per frame)
    for (let i = 0; i < 300; i++) processFrame(i % 2 ? moving : background);

    const b = hit.boxes[0];
    const containsObject = !!b && b.x <= 100 && b.y <= 60 && b.x + b.width >= 170 && b.y + b.height >= 150;
    return { pass: staticBoxes === 0 && hit.boxes.length === 1 && containsObject,
             staticBoxes, boxes: hit.boxes, motionPct: hit.motionPct };
  } finally {
    all.forEach(m => m.delete());
    if (!all.every(m => m.isDeleted())) throw new Error('a Mat was not deleted');
  }
}
if (typeof module !== 'undefined') module.exports = { motionPipelineExample };
