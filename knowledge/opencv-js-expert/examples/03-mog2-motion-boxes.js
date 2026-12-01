// Example 03 — the "adaptive" detector: cv.BackgroundSubtractorMOG2 on the SAME synthetic frames as example 02.
//   gray → small blur → mog.apply(gray, fgMask) → threshold at 200 (drops shadow pixels = 127)
//   → dilate → findContours → min-area filter → boundingRect
// Self-checks:
//   1. warm-up: 0 boxes after the model has learned the background
//   2. moving square: exactly 1 box per frame that contains the square's true position
//   3. MOG2's trail is compared with the running average (example 02)
//   4. sensitivity change: opencv.js binds ONLY the constructor + apply (no setVarThreshold), so changing it means
//      delete() + new instance → the new model must re-learn: we measure how much of the first frame is "motion"
//   5. every Mat AND the MOG2 instance are deleted ("should be deleted manually" — tutorial note)
// Sources: https://docs.opencv.org/4.13.0/de/df4/tutorial_js_bg_subtraction.html
//          https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py  (MOG2: constructor + apply)
// Needs 00-synthetic-scene.js loaded first.

function mog2Example(cv, { HISTORY = 500, VAR_THRESHOLD = 16, MIN_AREA_PCT = 0.5, WARMUP = 30, MOVING = 40 } = {}) {
  const { W, H } = SCENE, MIN_AREA = MIN_AREA_PCT / 100 * W * H;
  const scene = createScene(cv);
  const frame = new cv.Mat(H, W, cv.CV_8UC4), gray = new cv.Mat(), fg = new cv.Mat(), mask = new cv.Mat();
  const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
  const contours = new cv.MatVector(), hierarchy = new cv.Mat();
  const mats = [frame, gray, fg, mask, kernel, contours, hierarchy];
  let mog = new cv.BackgroundSubtractorMOG2(HISTORY, VAR_THRESHOLD, true);   // (history, varThreshold, detectShadows)

  function detect() {
    cv.cvtColor(frame, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
    mog.apply(gray, fg);                                      // learningRate -1 = automatic
    let shadowPx = 0;
    for (let i = 0; i < fg.data.length; i++) if (fg.data[i] === 127) shadowPx++;
    cv.threshold(fg, mask, 200, 255, cv.THRESH_BINARY);       // keep 255 (foreground), drop 127 (shadow)
    cv.dilate(mask, mask, kernel, new cv.Point(-1, -1), 2);
    cv.findContours(mask, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const boxes = [];
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);
      try { if (cv.contourArea(c) >= MIN_AREA) boxes.push(cv.boundingRect(c)); } finally { c.delete(); }
    }
    return { boxes, shadowPx, fgPct: cv.countNonZero(fg) / (W * H) * 100 };
  }

  try {
    const warm = [], moving = [];
    for (let t = -WARMUP; t < 0; t++) { scene.draw(frame, t); warm.push(detect()); }
    for (let t = 0; t < MOVING; t++) { const s = scene.draw(frame, t); moving.push({ ...detect(), s }); }

    // Sensitivity change → recreate (no setters in opencv.js) → measure re-learning cost on the next frame
    mog.delete();
    mog = new cv.BackgroundSubtractorMOG2(HISTORY, 64, true);
    scene.draw(frame, MOVING);
    const firstAfterRecreate = detect();

    const tracked = moving.slice(2);
    const trail = tracked.map(m => m.boxes[0] ? (m.s.x - m.boxes[0].x) : null);
    const checks = {
      firstWarmupFrameFgPct: +warm[0].fgPct.toFixed(1),                                         // model starts empty
      warmupBoxesAfterSettling: warm.slice(5).reduce((n, r) => n + r.boxes.length, 0),          // expect 0
      framesWithExactlyOneBox: tracked.filter(m => m.boxes.length === 1).length,
      framesWhereBoxContainsSquare: tracked.filter(m => m.boxes.length === 1 && containsBox(m.boxes[0], m.s)).length,
      trackedFrames: tracked.length,
      trailPx: { min: Math.min(...trail), max: Math.max(...trail) },
      shadowPxTotal: moving.reduce((n, m) => n + m.shadowPx, 0),
      fgPctFirstFrameAfterRecreate: +firstAfterRecreate.fgPct.toFixed(1),
      lastBox: moving.at(-1).boxes[0], lastSquare: moving.at(-1).s,
    };
    const pass = checks.warmupBoxesAfterSettling === 0 && checks.framesWithExactlyOneBox === tracked.length
      && checks.framesWhereBoxContainsSquare === tracked.length
      && checks.trailPx.max <= 8                       // verified: ~4 px (just dilation padding) vs up to ~38 px for the running average
      && checks.firstWarmupFrameFgPct >= 90            // verified: a new model calls 100 % of the first frame "motion"
      && checks.fgPctFirstFrameAfterRecreate >= 90;    // → after every sensitivity change: warm-up again, suppress alerts
    return { pass, ...checks };
  } finally {
    mats.forEach(m => m.delete()); mog.delete(); scene.delete();
    if (!mats.every(m => m.isDeleted()) || !mog.isDeleted()) throw new Error('something was not deleted');
  }
}
if (typeof module !== 'undefined') module.exports = { mog2Example };
