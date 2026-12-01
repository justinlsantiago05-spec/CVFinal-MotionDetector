// Real public/js/cv-worker.js + real opencv.js (A self-hosted, B jsDelivr routed to the local copy) in Chromium.
// Ported from .scratch/iris/test-pipeline.mjs, .scratch/kai/test-worker.mjs and .scratch/quinn/adv.mjs.
import { test, expect, CDN, VENDOR_URL_GLOB } from '../helpers/test.mjs';
import { openHarness } from '../helpers/worker-harness.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const WORKER_SRC = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public/js/cv-worker.js'), 'utf8');

const INIT = (settings = {}) => ({ type: 'init', w: 320, h: 240, settings: { sensitivity: 50, minSizePct: 1, mode: 'running-average', ...settings } });

/** Spawn a worker in a fresh context. opts: allowCdn, vendor404, query. */
async function setup({ browser, baseURL, egress }, { allowCdn = false, vendor404 = false, query = '?debug=1' } = {}) {
  const ctx = await browser.newContext();
  const seen = { vendor: [] };
  ctx.on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/vendor/')) seen.vendor.push(r.url()); });
  await egress.install(ctx, { allowCdn });
  if (vendor404) await ctx.route(VENDOR_URL_GLOB, (r) => r.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }));
  const page = await openHarness(ctx, baseURL);
  const id = await page.evaluate((q) => spawn('/js/cv-worker.js' + q), query);
  const nx = (ms) => page.evaluate(([i, m]) => next(i, m), [id, ms]);
  const send = (m) => page.evaluate(([i, m]) => send(i, m), [id, m]);
  const step = (t, x = null, phase = 0) => page.evaluate(([i, t, x, p]) => step(i, t, x, p), [id, t, x, phase]);
  const stats = () => page.evaluate((i) => stats(i), id);
  const clip = () => page.evaluate((i) => runClip(i), id);
  return { ctx, page, id, seen, nx, send, step, stats, clip };
}

test.describe('loading: A, B, failure', () => {
  test('ready via A (self-hosted): source self, version 4.12.0, exact message shape; CDN never touched', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress });
    const ready = await w.nx(45000);
    expect(ready.type).toBe('ready');
    expect(ready.source).toBe('self');
    expect(ready.version).toMatch(/^4\.12\.0/);
    expect(Object.keys(ready).sort()).toEqual(['source', 'type', 'version']);
    expect(w.seen.vendor.length).toBe(1);
    expect(egress.log.cdn).toBe(0);
    await w.ctx.close();
  });

  test('forced CDN (?opencv=cdn): source cdn, A is never requested, jsDelivr URL requested exactly once (routed locally)', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress }, { allowCdn: true, query: '?debug=1&opencv=cdn' });
    const ready = await w.nx(45000);
    expect(ready).toMatchObject({ type: 'ready', source: 'cdn' });
    expect(w.seen.vendor).toEqual([]);
    expect(egress.log.cdn).toBe(1);
    await w.send(INIT());
    const r = await w.step(1);
    expect(r.type).toBe('result');
    await w.ctx.close();
  });

  test('fallback B: A answers 404 -> worker loads the pinned CDN URL and still processes frames', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress }, { allowCdn: true, vendor404: true, query: '' });
    const ready = await w.nx(45000);
    expect(ready).toMatchObject({ type: 'ready', source: 'cdn' });
    expect(w.seen.vendor.length).toBe(1);          // A was tried first
    expect(egress.log.cdn).toBe(1);                // then exactly the pinned URL
    await w.send(INIT());
    expect((await w.step(3)).type).toBe('result');
    await w.ctx.close();
  });

  test('A and B both fail -> fatal load error (stage load); frames still get a fatal error reply (never silence)', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress }, { allowCdn: false, vendor404: true, query: '' });
    const e = await w.nx(45000);
    expect(e).toMatchObject({ type: 'error', fatal: true, stage: 'load' });
    expect(typeof e.message).toBe('string');
    const f = await w.step(4);
    expect(f).toMatchObject({ type: 'error', fatal: true, stage: 'load' });
    await w.ctx.close();
    // The CDN request in this test was aborted by the egress guard (allowCdn=false) -> recorded as a violation.
    // That is the intended scenario, so clear it: the assertion below proves the ONLY external URL was the pinned CDN.
    expect(egress.log.violations).toEqual([CDN]);
    egress.log.violations.length = 0;
  });
});

test.describe('pipeline on the fixture clip', () => {
  test('still -> person walks across -> still: boxes follow the person, state motion, then quiet again', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress });
    await w.nx(45000);
    await w.send(INIT());
    const rs = await w.clip();
    // segment 1: warm-up (5) then watching, zero boxes on the still room
    const still1 = rs.slice(0, 48);
    expect(still1.slice(0, 5).every((r) => r.state === 'warming-up')).toBe(true);
    expect(still1.slice(5).every((r) => r.state === 'watching' && r.boxes.length === 0), 'still room: no boxes / no motion').toBe(true);
    // segment 2: person
    const move = rs.slice(48, 96);
    // Central part of the walk (person at x 150..520 of 640, clear of the door and window edges):
    const mid = move.filter((r) => r.px >= 150 && r.px <= 520);
    const tracked = mid.filter((r) => r.state === 'motion' && r.boxes.some((b) => Math.abs(b.x + b.width / 2 - r.px / 2) < 32 && b.height >= 30));
    expect(mid.length).toBeGreaterThan(20);
    expect(tracked.length / mid.length, `central frames in state motion with a box centred on the person: ${tracked.length}/${mid.length}`).toBeGreaterThanOrEqual(0.9);
    // the longest unbroken run of 'motion' is long enough to trigger an event
    let run = 0, best = 0;
    for (const r of move) { run = r.state === 'motion' ? run + 1 : 0; best = Math.max(best, run); }
    expect(best, 'longest consecutive run of state motion').toBeGreaterThanOrEqual(15);
    expect(Math.max(...move.map((r) => r.motionPct))).toBeGreaterThan(3);
    expect(Math.max(...move.map((r) => r.motionAreaPx))).toBeGreaterThan(768);   // > 1 % of 320x240
    // segment 3: after the person left the scene calms down again (running average needs a few frames)
    const still2 = rs.slice(96);
    expect(still2.slice(-10).every((r) => r.state === 'watching' && r.boxes.length === 0), 'back to quiet in the last 10 frames').toBe(true);
    // every reply keeps the contract shape and frame echo
    for (const r of rs) { expect(r.type).toBe('result'); expect(r.w).toBe(320); expect(r.h).toBe(240); expect(r.t).toBe(r.i); }
    await w.ctx.close();
  });

  test('negative control: on the still room alone the worker never reports motion (a person is what triggers it)', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress });
    await w.nx(45000);
    await w.send(INIT());
    const states = [];
    for (let i = 0; i < 60; i++) states.push((await w.step(i)).state);
    expect(states.includes('motion')).toBe(false);
    await w.ctx.close();
  });

  test('warm-up lengths: running-average exactly 5 frames, MOG2 exactly 30; none of them report motion', async ({ browser, baseURL, egress }) => {
    for (const [mode, n] of [['running-average', 5], ['mog2', 30]]) {
      const w = await setup({ browser, baseURL, egress });
      await w.nx(45000);
      await w.send(INIT({ mode }));
      const st = [];
      for (let i = 0; i < n + 10; i++) st.push((await w.step(i)).state);
      expect(st.slice(0, n), `${mode} first ${n}`).toEqual(Array(n).fill('warming-up'));
      expect(st.slice(n), `${mode} after warm-up`).toEqual(Array(10).fill('watching'));
      await w.ctx.close();
    }
  });
});

test.describe('memory handles (debug counter)', () => {
  test('running-average: liveHandles 10 after init, flat over the whole clip, 0 after stop', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress });
    await w.nx(45000);
    expect((await w.stats()).liveHandles).toBe(0);
    await w.send(INIT());
    expect((await w.stats()).liveHandles).toBe(10);
    const counts = [];
    const rs = await w.clip();
    counts.push((await w.stats()).liveHandles);
    expect(rs.length).toBe(144);
    expect(counts).toEqual([10]);
    await w.send({ type: 'stop' });
    const s = await w.stats();
    expect(s.liveHandles).toBe(0);
    expect(s.inited).toBe(false);
    await w.ctx.close();
  });

  test('MOG2: liveHandles 11 after init, still 11 after the clip, and after a sensitivity change (recreate), 0 after stop', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress });
    await w.nx(45000);
    await w.send(INIT({ mode: 'mog2' }));
    expect((await w.stats()).liveHandles).toBe(11);
    await w.clip();
    expect((await w.stats()).liveHandles).toBe(11);
    await w.send({ type: 'settings', settings: { sensitivity: 70 } });
    const r = await w.step(999);
    expect(r.state).toBe('warming-up');          // MOG2 recreated -> warming up again
    expect((await w.stats()).liveHandles).toBe(11);
    await w.send({ type: 'stop' });
    expect((await w.stats()).liveHandles).toBe(0);
    await w.ctx.close();
  });
});

test.describe('failure injection', () => {
  test('debug-abort (?debug=1): next frame gives a fatal frame error with t echoed, and it stays fatal', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress });
    await w.nx(45000);
    await w.send(INIT());
    await w.send({ type: 'debug-abort' });
    const a1 = await w.step(42);
    expect(a1).toMatchObject({ type: 'error', fatal: true, stage: 'frame', t: 42 });
    const a2 = await w.step(43);
    expect(a2).toMatchObject({ type: 'error', fatal: true });
    await w.ctx.close();
  });

  test('control: without ?debug=1 the debug-abort message is ignored and frames still work', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress }, { query: '' });
    await w.nx(45000);
    await w.send(INIT());
    await w.send({ type: 'debug-abort' });
    expect((await w.step(44)).type).toBe('result');
    await w.ctx.close();
  });

  test('debug-hang (?debug=1): no reply (the watchdog case); stop + init recovers', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress });
    await w.nx(45000);
    await w.send(INIT());
    await w.send({ type: 'debug-hang' });
    await w.page.evaluate((i) => frame(i, 1), w.id);
    expect((await w.nx(1500)).type).toBe('__timeout');
    await w.send({ type: 'stop' }); await w.send(INIT());
    expect((await w.step(2)).type).toBe('result');
    await w.ctx.close();
  });

  test('every bad frame still gets exactly one reply: wrong size, no bitmap, frame before init', async ({ browser, baseURL, egress }) => {
    const w = await setup({ browser, baseURL, egress });
    await w.nx(45000);
    expect(await w.step(1)).toMatchObject({ type: 'error', stage: 'frame', fatal: false });      // before init
    await w.send({ type: 'init', w: 160, h: 120, settings: {} });
    expect(await w.step(2)).toMatchObject({ type: 'error', stage: 'frame', fatal: false });      // 320x240 frame into a 160x120 pipeline
    await w.page.evaluate((i) => send(i, { type: 'frame', t: 3 }), w.id);                         // no bitmap
    expect(await w.nx(3000)).toMatchObject({ type: 'error', stage: 'frame', fatal: false });
    await w.ctx.close();
  });
});

// Negative control for the handle counter: a copy of the worker whose pipeline forgets `contours.get(i).delete()`
// must make liveHandles grow (so the "flat" assertions above can really fail); the same pipeline with the delete stays flat.
const GOOD_PIPE = `
let g = null, k = null, cs = null, hi = null;
function allocatePipeline(cv, w, h, s) { g = new cv.Mat(); k = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3)); cs = new cv.MatVector(); hi = new cv.Mat(); }
function processFrame(cv, srcRGBA, s) {
  cv.cvtColor(srcRGBA, g, cv.COLOR_RGBA2GRAY); cv.threshold(g, g, 60, 255, cv.THRESH_BINARY_INV);
  cv.findContours(g, cs, hi, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
  const boxes = []; for (let i = 0; i < cs.size(); i++) { const c = cs.get(i); try { boxes.push(cv.boundingRect(c)); } finally { c.delete(); } }
  return { boxes, motionPct: 0, motionAreaPx: 0, state: 'watching' };
}
function updatePipelineSettings(cv, p, n) { return { relearn: false }; }
function resetPipeline(cv) {}
function disposePipeline() { for (const m of [g, k, cs, hi]) if (m && !m.isDeleted()) m.delete(); g = k = cs = hi = null; }
`;
const LEAKY_PIPE = GOOD_PIPE.replace('try { boxes.push(cv.boundingRect(c)); } finally { c.delete(); }', 'boxes.push(cv.boundingRect(c)); /* LEAK */');
function withPipeline(body) {
  const A = '// === PIPELINE (opencv-js-expert) ===', B = '// === END PIPELINE ===';
  const a = WORKER_SRC.indexOf(A), b = WORKER_SRC.indexOf(B);
  if (a < 0 || b < 0 || a !== WORKER_SRC.lastIndexOf(A) || b !== WORKER_SRC.lastIndexOf(B)) throw new Error('pipeline markers missing or not unique in cv-worker.js');
  return WORKER_SRC.slice(0, a) + A + '\n' + body + WORKER_SRC.slice(b);
}
test.describe('handle counter negative control', () => {
  for (const [name, body, leaks] of [['good', GOOD_PIPE, false], ['leaky', LEAKY_PIPE, true]]) {
    test(`${name} pipeline copy: person frames (dark shape on the light room) ${leaks ? 'make liveHandles grow' : 'keep liveHandles flat'}`, async ({ browser, baseURL, egress }) => {
      const ctx = await browser.newContext(); await egress.install(ctx);
      await ctx.route(`**/js/cv-worker-${name}.js*`, (r) => r.fulfill({ contentType: 'text/javascript', body: withPipeline(body) }));
      const { openHarness: open } = await import('../helpers/worker-harness.mjs');
      const page = await open(ctx, baseURL);
      const id = await page.evaluate((n) => spawn(`/js/cv-worker-${n}.js?debug=1`), name);
      await page.evaluate((i) => next(i, 45000), id);
      await page.evaluate((i) => send(i, { type: 'init', w: 320, h: 240, settings: {} }), id);
      const live = async () => (await page.evaluate((i) => stats(i), id)).liveHandles;
      const base = await live();
      let boxes = 0;
      for (let t = 0; t < 30; t++) { const r = await page.evaluate(([i, t]) => step(i, t, 400, t), [id, t]); boxes += r.boxes.length; }
      expect(boxes, 'the person frames must produce contours, otherwise the control proves nothing').toBeGreaterThan(30);
      const after = await live();
      if (leaks) expect(after).toBeGreaterThan(base + 30); else expect(after).toBe(base);
      await ctx.close();
    });
  }
});
