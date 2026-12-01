// The fixtures themselves: sizes, determinism of the committed JPEGs, and that Chromium's fake camera really plays the y4m.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, mountQa } from '../helpers/test.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));

test('sample photos: two 640x480 JPEGs, each under 100 KB; the y4m is under 20 MB with 144 frames', async ({ browser, baseURL, egress }) => {
  const ctx = await browser.newContext(); await egress.install(ctx);
  await mountQa(ctx, { 'blank.html': '<!doctype html><meta charset="utf-8">' });
  const page = await ctx.newPage(); await page.goto(baseURL + '/__qa/blank.html');
  for (const f of ['room-empty.jpg', 'room-person.jpg']) {
    expect(fs.statSync(path.join(HERE, f)).size, f).toBeLessThan(100 * 1024);
    const dims = await page.evaluate(async (u) => { const b = await createImageBitmap(await (await fetch(u)).blob()); return [b.width, b.height]; }, '/__qa/' + f);
    expect(dims, f).toEqual([640, 480]);
  }
  const y4m = path.join(HERE, 'motion.y4m');
  expect(fs.statSync(y4m).size).toBeLessThan(20 * 1024 * 1024);
  const buf = fs.readFileSync(y4m);
  const header = 'YUV4MPEG2 W320 H240 F12:1 Ip A1:1 C420jpeg\n';
  expect(buf.subarray(0, header.length).toString('latin1')).toBe(header);
  expect(buf.length, '144 frames of "FRAME\\n" + 320x240 I420').toBe(header.length + 144 * (6 + 320 * 240 * 3 / 2));
  await ctx.close();
});

test('Chromium fake camera plays the y4m: 320x240, a still phase (frame diff ~0) and a motion phase (large diff)', async ({ browser, baseURL, egress }) => {
  test.setTimeout(60_000);
  const ctx = await browser.newContext({ permissions: ['camera'] }); await egress.install(ctx);
  await mountQa(ctx, { 'cam.html': '<!doctype html><meta charset="utf-8"><video id="v" autoplay muted playsinline></video>' });
  const page = await ctx.newPage(); await page.goto(baseURL + '/__qa/cam.html');
  const r = await page.evaluate(async () => {
    const v = document.getElementById('v');
    v.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
    await v.play();
    const c = new OffscreenCanvas(80, 60), g = c.getContext('2d', { willReadFrequently: true });
    const diffs = []; let prev = null;
    const t0 = performance.now();
    while (performance.now() - t0 < 12500) {
      g.drawImage(v, 0, 0, 80, 60); const d = g.getImageData(0, 0, 80, 60).data;
      if (prev) { let s = 0; for (let i = 0; i < d.length; i += 4) s += Math.abs(d[i] - prev[i]); diffs.push(s / (d.length / 4)); }
      prev = d; await new Promise((r) => setTimeout(r, 250));
    }
    return { w: v.videoWidth, h: v.videoHeight, diffs };
  });
  expect([r.w, r.h]).toEqual([320, 240]);
  const still = r.diffs.filter((d) => d < 1).length, moving = r.diffs.filter((d) => d > 3).length;
  expect(still, 'still samples (clip has 8 of 12 s without motion)').toBeGreaterThanOrEqual(10);
  expect(moving, 'moving samples (person walking)').toBeGreaterThanOrEqual(6);
  await ctx.close();
});
