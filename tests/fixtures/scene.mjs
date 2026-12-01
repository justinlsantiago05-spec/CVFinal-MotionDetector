// Procedural "living room" scene (640x480). Pure canvas 2D code, shared by make-fixtures.mjs (Node via
// Playwright) and by the tests (in-page). Deterministic: a seeded PRNG, no Math.random, no Date.
export const W = 640, H = 480;

/** mulberry32: tiny seeded PRNG. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }

/** The empty room: wall, window, picture, door, sofa, plant, wooden floor, soft vignette, light texture. */
export function drawRoom(g) {
  const rand = rng(1234);
  // wall
  let grad = g.createLinearGradient(0, 0, 0, 360); grad.addColorStop(0, '#d9d2c3'); grad.addColorStop(1, '#bfb6a4');
  g.fillStyle = grad; g.fillRect(0, 0, W, 360);
  // floor + planks
  grad = g.createLinearGradient(0, 360, 0, H); grad.addColorStop(0, '#8a6a47'); grad.addColorStop(1, '#6b4f33');
  g.fillStyle = grad; g.fillRect(0, 360, W, H - 360);
  g.strokeStyle = 'rgba(40,25,10,0.35)'; g.lineWidth = 2;
  for (let i = 0; i < 7; i++) { const y = 372 + i * 17; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) { const x = ((c * 130 + r * 47) % 700) - 20; g.beginPath(); g.moveTo(x, 372 + r * 17); g.lineTo(x, 389 + r * 17); g.stroke(); }
  // baseboard
  g.fillStyle = '#f1ede4'; g.fillRect(0, 350, W, 12);
  // window with sky and cross frame
  grad = g.createLinearGradient(0, 40, 0, 220); grad.addColorStop(0, '#8ec5ee'); grad.addColorStop(1, '#d8eefc');
  g.fillStyle = '#f6f3ec'; g.fillRect(52, 34, 196, 196);
  g.fillStyle = grad; g.fillRect(62, 44, 176, 176);
  g.fillStyle = '#ffffff'; g.globalAlpha = 0.8; g.beginPath(); g.ellipse(120, 100, 36, 14, 0, 0, 7); g.ellipse(150, 94, 28, 12, 0, 0, 7); g.fill(); g.globalAlpha = 1;
  g.fillStyle = '#f6f3ec'; g.fillRect(146, 44, 8, 176); g.fillRect(62, 128, 176, 8);
  // picture frame with abstract art
  g.fillStyle = '#5a4630'; g.fillRect(300, 70, 150, 100);
  g.fillStyle = '#e8d7a5'; g.fillRect(308, 78, 134, 84);
  g.fillStyle = '#c2553b'; g.beginPath(); g.arc(350, 118, 26, 0, 7); g.fill();
  g.fillStyle = '#2f6f8f'; g.fillRect(380, 100, 50, 50);
  // door on the right
  g.fillStyle = '#7a5a3a'; g.fillRect(520, 60, 100, 292);
  g.fillStyle = '#8c6a47'; g.fillRect(530, 72, 80, 120); g.fillRect(530, 206, 80, 130);
  g.fillStyle = '#d9b44a'; g.beginPath(); g.arc(604, 210, 6, 0, 7); g.fill();
  // sofa (left-centre, low)
  g.fillStyle = '#3f5b6e'; rrect(g, 40, 270, 230, 90, 18); rrect(g, 30, 300, 250, 62, 14);
  g.fillStyle = '#4c6c82'; rrect(g, 52, 296, 100, 52, 10); rrect(g, 158, 296, 100, 52, 10);
  g.fillStyle = '#2f4757'; g.fillRect(48, 358, 10, 10); g.fillRect(252, 358, 10, 10);
  // side table + lamp
  g.fillStyle = '#6a4a2c'; g.fillRect(310, 300, 60, 6); g.fillRect(316, 306, 6, 56); g.fillRect(358, 306, 6, 56);
  g.fillStyle = '#8c7a62'; g.fillRect(338, 262, 4, 38);
  g.fillStyle = '#f2d98f'; g.beginPath(); g.moveTo(318, 262); g.lineTo(362, 262); g.lineTo(352, 222); g.lineTo(328, 222); g.closePath(); g.fill();
  // plant
  g.fillStyle = '#9b5a3a'; g.beginPath(); g.moveTo(450, 300); g.lineTo(500, 300); g.lineTo(492, 352); g.lineTo(458, 352); g.closePath(); g.fill();
  g.fillStyle = '#3e7a45';
  for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(475 + (i - 4) * 7, 262 - Math.abs(i - 4) * 4, 8, 34, (i - 4) * 0.25, 0, 7); g.fill(); }
  // vignette
  const v = g.createRadialGradient(W / 2, H / 2, 160, W / 2, H / 2, 420); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.28)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  // fine deterministic grain (keeps the JPEG believable, but small)
  for (let i = 0; i < 1500; i++) { g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)'; g.fillRect(Math.floor(rand() * W), Math.floor(rand() * H), 2, 2); }
}

/** A person-sized shape (about 70 x 230 px), feet at (cx, footY). `phase` swings arms and legs when walking. */
export function drawPerson(g, cx, footY = 440, phase = 0) {
  const s = Math.sin(phase) * 14;
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(cx, footY + 4, 44, 9, 0, 0, 7); g.fill();      // floor shadow
  g.fillStyle = '#23283a';                                                                                  // legs
  rrect(g, cx - 22 + s, footY - 110, 18, 112, 6); rrect(g, cx + 4 - s, footY - 110, 18, 112, 6);
  g.fillStyle = '#111'; rrect(g, cx - 26 + s, footY - 8, 28, 10, 4); rrect(g, cx + 2 - s, footY - 8, 28, 10, 4);
  g.fillStyle = '#b5382e'; rrect(g, cx - 30, footY - 205, 60, 105, 14);                                   // torso (red jacket)
  g.fillStyle = '#9d2f27'; rrect(g, cx - 40 - s * 0.6, footY - 198, 14, 80, 7); rrect(g, cx + 26 + s * 0.6, footY - 198, 14, 80, 7); // arms
  g.fillStyle = '#e2b48f'; g.beginPath(); g.arc(cx, footY - 228, 20, 0, 7); g.fill();                     // head
  g.fillStyle = '#3a2a1d'; g.beginPath(); g.arc(cx, footY - 234, 21, Math.PI, 0); g.fill();               // hair
  g.restore();
}
