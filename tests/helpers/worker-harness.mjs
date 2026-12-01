// A page that spawns the REAL public/js/cv-worker.js and feeds it frames built from the committed fixtures
// (room-empty.jpg + the shared person shape from scene.mjs, scaled to 320x240).
import { mountQa } from './test.mjs';

export const HARNESS_HTML = `<!doctype html><meta charset="utf-8"><title>qa worker harness</title><script type="module">
import * as scene from '/__qa/scene.mjs';
const bgBlob = await (await fetch('/__qa/room-empty.jpg')).blob();
const bg = await createImageBitmap(bgBlob);
const big = new OffscreenCanvas(640, 480), bg2 = big.getContext('2d');
const small = new OffscreenCanvas(320, 240), sg = small.getContext('2d');
const W = {}; let seq = 0;
window.spawn = (url) => { const id = ++seq; const q = [], waiters = [];
  const w = new Worker(url);
  const push = (m) => { const f = waiters.shift(); f ? f(m) : q.push(m); };
  w.onmessage = (e) => push(e.data);
  w.onerror = (e) => push({ type: '__onerror', message: e.message });
  W[id] = { w, q, waiters }; return id; };
window.next = (id, ms = 45000) => { const o = W[id]; if (o.q.length) return Promise.resolve(o.q.shift());
  return new Promise((res) => { let done = false; const f = (m) => { if (!done) { done = true; res(m); } };
    o.waiters.push(f); setTimeout(() => { if (!done) { done = true; o.waiters.splice(o.waiters.indexOf(f), 1); res({ type: '__timeout', ms }); } }, ms); }); };
window.send = (id, msg) => W[id].w.postMessage(msg);
window.kill = (id) => { W[id].w.terminate(); delete W[id]; };
// One 320x240 frame of the clip: the empty room, plus the person at x (640-space) when x != null.
async function makeBitmap(x, phase) {
  bg2.drawImage(bg, 0, 0);
  if (x != null) scene.drawPerson(bg2, x, 440, phase);
  sg.drawImage(big, 0, 0, 320, 240);
  return createImageBitmap(small);
}
window.frame = async (id, t, x = null, phase = 0) => { const bmp = await makeBitmap(x, phase); W[id].w.postMessage({ type: 'frame', bmp, t }, [bmp]); };
// send one frame and wait for its reply
window.step = async (id, t, x = null, phase = 0, ms = 5000) => { await window.frame(id, t, x, phase); return window.next(id, ms); };
window.stats = async (id) => { send(id, { type: 'debug-stats' }); return next(id, 3000); };
// Same as the y4m: 48 still, 48 moving (person crosses -60..700), 48 still. Returns every reply.
window.runClip = async (id, segs = { still1: 48, move: 48, still2: 48 }) => { const out = [];
  const total = segs.still1 + segs.move + segs.still2;
  for (let i = 0; i < total; i++) { const m = i - segs.still1; const moving = m >= 0 && m < segs.move;
    const x = moving ? -60 + (m / (segs.move - 1)) * 760 : null;
    const r = await window.step(id, i, x, m * 0.9); r.px = x; r.i = i; out.push(r); }
  return out; };
window.sceneReady = true;
</script>`;

/** Opens the harness in a fresh page of `ctx`. */
export async function openHarness(ctx, baseURL) {
  await mountQa(ctx, { 'worker.html': HARNESS_HTML });
  const page = await ctx.newPage();
  await page.goto(baseURL + '/__qa/worker.html');
  await page.waitForFunction(() => window.sceneReady === true);
  return page;
}
