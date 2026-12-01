// Example 02 — the project's DEFAULT detector on a synthetic webcam with a moving square:
//   gray → small blur → running background average (convertTo + addWeighted; accumulateWeighted is NOT in opencv.js)
//   → absdiff → threshold → dilate → findContours → contourArea min-area filter → boundingRect
// Self-checks:
//   1. warm-up (background + flickering specks, no square): 0 boxes after the model settles
//   2. the specks DO produce raw contours, and the min-area filter removes every one of them
//   3. while the square moves: exactly 1 box per frame, and it contains the square's true position
//   4. the box is longer than the square on the trailing side ("ghost trail" — the background average
//      still remembers where the square just was). We measure it, because it is why ALPHA matters.
//   5. no per-frame allocations; everything deleted at the end
// Sources: https://docs.opencv.org/4.13.0/de/df4/tutorial_js_bg_subtraction.html ("Just subtract the new image from the background")
//          https://docs.opencv.org/4.13.0/dd/d00/tutorial_js_video_display.html (allocate Mats once, delete on stop)
//          https://docs.opencv.org/4.13.0/d5/daa/tutorial_js_contours_begin.html, .../dc/dcf/tutorial_js_contour_features.html
// Needs 00-synthetic-scene.js loaded first.

function runningAverageExample(cv, { ALPHA = 0.05, THRESH = 35, MIN_AREA_PCT = 0.5, WARMUP = 30, MOVING = 40 } = {}) {
  const { W, H } = SCENE, MIN_AREA = MIN_AREA_PCT / 100 * W * H;          // 0.5 % of 320×240 = 384 px²
  const scene = createScene(cv);
  const frame = new cv.Mat(H, W, cv.CV_8UC4);
  const gray = new cv.Mat(), gray32 = new cv.Mat(), bg32 = new cv.Mat(), bg8 = new cv.Mat(), diff = new cv.Mat(), mask = new cv.Mat();
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  const contours = new cv.MatVector(), hierarchy = new cv.Mat();
  const mats = [frame, gray, gray32, bg32, bg8, diff, mask, kernel, contours, hierarchy];
  let first = true;

  function detect() {
    cv.cvtColor(frame, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);       // small blur on purpose: specks survive → min-area filter is tested
    gray.convertTo(gray32, cv.CV_32F);
    if (first) { gray32.copyTo(bg32); first = false; }
    bg32.convertTo(bg8, cv.CV_8U);
    cv.absdiff(gray, bg8, diff);                              // compare BEFORE updating the model
    cv.addWeighted(gray32, ALPHA, bg32, 1 - ALPHA, 0, bg32);  // bg = α·frame + (1-α)·bg
    cv.threshold(diff, mask, THRESH, 255, cv.THRESH_BINARY);
    cv.dilate(mask, mask, kernel, new cv.Point(-1, -1), 2);   // join the object into one blob
    cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const boxes = [];
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);
      try { if (cv.contourArea(c) >= MIN_AREA) boxes.push(cv.boundingRect(c)); } finally { c.delete(); }
    }
    return { raw: contours.size(), boxes, motionPct: cv.countNonZero(mask) / (W * H) * 100 };
  }

  try {
    const warm = [], moving = [];
    for (let t = -WARMUP; t < 0; t++) { scene.draw(frame, t); warm.push(detect()); }
    for (let t = 0; t < MOVING; t++) { const s = scene.draw(frame, t); const r = detect(); moving.push({ ...r, s }); }

    const settledWarm = warm.slice(5);
    const tracked = moving.slice(2);                          // first frames: the square just appeared
    const trail = tracked.map(m => m.boxes[0] ? (m.s.x - m.boxes[0].x) : null);
    const checks = {
      warmupBoxesAfterSettling: settledWarm.reduce((n, r) => n + r.boxes.length, 0),               // expect 0
      noiseBlobsSeenBeforeFilter: settledWarm.reduce((n, r) => n + r.raw, 0),                      // expect > 0
      framesWithExactlyOneBox: tracked.filter(m => m.boxes.length === 1).length,                   // expect all
      framesWhereBoxContainsSquare: tracked.filter(m => m.boxes.length === 1 && containsBox(m.boxes[0], m.s)).length,
      trackedFrames: tracked.length,
      ghostTrailPx: { min: Math.min(...trail), max: Math.max(...trail) },                          // trailing extra length
      lastBox: moving.at(-1).boxes[0], lastSquare: moving.at(-1).s,
      motionPctLast: +moving.at(-1).motionPct.toFixed(2),
    };
    const pass = checks.warmupBoxesAfterSettling === 0 && checks.noiseBlobsSeenBeforeFilter > 0
      && checks.framesWithExactlyOneBox === tracked.length && checks.framesWhereBoxContainsSquare === tracked.length
      && checks.ghostTrailPx.min > 0 && checks.ghostTrailPx.max >= 20;   // verified: up to ~38 px trail at ALPHA 0.05
    return { pass, ...checks };
  } finally {
    mats.forEach(m => m.delete()); scene.delete();
    if (!mats.every(m => m.isDeleted())) throw new Error('a Mat was not deleted');
  }
}
if (typeof module !== 'undefined') module.exports = { runningAverageExample };
