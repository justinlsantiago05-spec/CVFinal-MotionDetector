// Shared synthetic "webcam" for examples 02 and 03 — deterministic, so the examples can check themselves.
//   * static background: a horizontal gray gradient (like a lit wall), RGBA like canvas ImageData
//   * moving object: a white 30×30 square entering at frame 0 and moving right 5 px/frame along y = 100
//   * sensor noise: a few 2×2 bright specks that flicker every frame in the top band (y < 60), far from the square
// Frames with t < 0 are "warm-up" frames: background + noise only (no square).
// Everything is drawn into a Mat the caller allocated ONCE (no per-frame allocation, nothing to leak).

const SCENE = { W: 320, H: 240, SQUARE: 30, SPEED: 5, START_X: 40, Y: 100 };

function createScene(cv) {
  const { W, H } = SCENE;
  const background = new cv.Mat(H, W, cv.CV_8UC4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = 50 + Math.round(60 * x / W);                 // 50 → 110 gradient
    const p = background.ucharPtr(y, x); p[0] = v; p[1] = v; p[2] = v + 5; p[3] = 255;
  }
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // deterministic PRNG

  function squareAt(t) {                                    // ground truth (null during warm-up)
    return t < 0 ? null : { x: SCENE.START_X + t * SCENE.SPEED, y: SCENE.Y, width: SCENE.SQUARE, height: SCENE.SQUARE };
  }
  function draw(dst, t) {                                   // dst: CV_8UC4 W×H, allocated by the caller
    background.copyTo(dst);
    for (let i = 0; i < 4; i++) {                           // flickering noise specks
      const x = Math.floor(rand() * (W - 4)), y = Math.floor(rand() * 56);
      cv.rectangle(dst, new cv.Point(x, y), new cv.Point(x + 1, y + 1), new cv.Scalar(230, 230, 230, 255), -1);
    }
    const s = squareAt(t);
    if (s) cv.rectangle(dst, new cv.Point(s.x, s.y), new cv.Point(s.x + s.width - 1, s.y + s.height - 1), new cv.Scalar(255, 255, 255, 255), -1);
    return s;
  }
  return { draw, squareAt, delete: () => background.delete() };
}

// A detected box "tracks" the square if it fully contains the square's current position.
const containsBox = (box, s) => box.x <= s.x && box.y <= s.y && box.x + box.width >= s.x + s.width && box.y + box.height >= s.y + s.height;
if (typeof module !== 'undefined') module.exports = { SCENE, createScene, containsBox };
