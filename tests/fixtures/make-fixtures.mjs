// Generates the test fixtures, deterministically (same Chromium build -> same bytes):
//   tests/fixtures/room-empty.jpg    640x480 JPEG, the empty room            (committed)
//   tests/fixtures/room-person.jpg   640x480 JPEG, same room + a person shape (committed)
//   tests/fixtures/motion.y4m        320x240 @ 12 fps, 4 s still, 4 s person walks across, 4 s still
//                                    (~16.6 MB, NOT committed: generated on demand, see helpers/ensure-fixtures.mjs)
// Run: node tests/fixtures/make-fixtures.mjs [--y4m-only]
// Uses the preinstalled Playwright + Chromium canvas for drawing and JPEG encoding. No ffmpeg needed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');

export const FPS = 12, OUT_W = 320, OUT_H = 240;
export const SEGMENTS = { still1: 4 * FPS, move: 4 * FPS, still2: 4 * FPS };   // frames

const HTML = '<!doctype html><meta charset="utf-8"><canvas id="c" width="640" height="480"></canvas>';
export async function makeFixtures({ y4mOnly = false } = {}) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('http://fixtures.invalid/**', (r) => {
      const u = new URL(r.request().url());
      if (u.pathname === '/scene.mjs') return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(HERE, 'scene.mjs')) });
      return r.fulfill({ contentType: 'text/html', body: HTML });
    });
    await page.goto('http://fixtures.invalid/');
    await page.evaluate(async () => {
      const s = await import('http://fixtures.invalid/scene.mjs');
      const c = document.getElementById('c'), g = c.getContext('2d', { willReadFrequently: true });
      const jpg = (q) => new Promise((res) => c.toBlob(res, 'image/jpeg', q));
      const b64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let o = ''; for (let i = 0; i < u.length; i += 0x8000) o += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(o); };
      window.__s = s;
      s.drawRoom(g); window.__empty = await b64(await jpg(0.82));
      s.drawPerson(g, 400, 440, 0); window.__person = await b64(await jpg(0.82));
      // decode the committed-style JPEG of the empty room: every clip frame is built from it
      const bin = Uint8Array.from(atob(window.__empty), (ch) => ch.charCodeAt(0));
      window.__bg = await createImageBitmap(new Blob([bin], { type: 'image/jpeg' }));
      window.__small = new OffscreenCanvas(320, 240); window.__sg = window.__small.getContext('2d', { willReadFrequently: true });
    });
    if (!y4mOnly) {
      for (const [name, key] of [['room-empty.jpg', '__empty'], ['room-person.jpg', '__person']]) {
        const buf = Buffer.from(await page.evaluate((k) => window[k], key), 'base64');
        fs.writeFileSync(path.join(HERE, name), buf);
        console.log(`wrote ${name} ${buf.length} bytes`);
      }
    }
    // ---- y4m (I420 / C420jpeg) ----
    const total = SEGMENTS.still1 + SEGMENTS.move + SEGMENTS.still2;
    const out = fs.createWriteStream(path.join(HERE, 'motion.y4m'));
    out.write(`YUV4MPEG2 W${OUT_W} H${OUT_H} F${FPS}:1 Ip A1:1 C420jpeg\n`);
    for (let i = 0; i < total; i++) {
      const b64 = await page.evaluate(([i, S]) => {
        const g = window.__sg, s = window.__s;
        const big = new OffscreenCanvas(640, 480), bg = big.getContext('2d');
        bg.drawImage(window.__bg, 0, 0);
        const m = i - S.still1;
        if (m >= 0 && m < S.move) {                      // person walks left -> right across the frame
          const x = -60 + (m / (S.move - 1)) * 760;
          s.drawPerson(bg, x, 440, m * 0.9);
        }
        g.drawImage(big, 0, 0, 320, 240);
        const d = g.getImageData(0, 0, 320, 240).data, rand = s.rng(9000 + i);
        const Y = new Uint8Array(320 * 240), U = new Uint8Array(160 * 120), V = new Uint8Array(160 * 120);
        for (let p = 0; p < 320 * 240; p++) {            // BT.601 full-ish range + +-2 sensor noise
          const r = d[p * 4], gg = d[p * 4 + 1], b = d[p * 4 + 2];
          Y[p] = Math.max(0, Math.min(255, Math.round(16 + 0.257 * r + 0.504 * gg + 0.098 * b + (rand() * 5 - 2.5))));
        }
        for (let y = 0; y < 120; y++) for (let x = 0; x < 160; x++) {
          let r = 0, gg = 0, b = 0;
          for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = ((2 * y + dy) * 320 + 2 * x + dx) * 4; r += d[q]; gg += d[q + 1]; b += d[q + 2]; }
          r /= 4; gg /= 4; b /= 4;
          U[y * 160 + x] = Math.round(128 - 0.148 * r - 0.291 * gg + 0.439 * b);
          V[y * 160 + x] = Math.round(128 + 0.439 * r - 0.368 * gg - 0.071 * b);
        }
        const all = new Uint8Array(Y.length + U.length + V.length); all.set(Y); all.set(U, Y.length); all.set(V, Y.length + U.length);
        let o = ''; for (let k = 0; k < all.length; k += 0x8000) o += String.fromCharCode(...all.subarray(k, k + 0x8000));
        return btoa(o);
      }, [i, SEGMENTS]);
      out.write('FRAME\n'); out.write(Buffer.from(b64, 'base64'));
    }
    await new Promise((r) => out.end(r));
    console.log(`wrote motion.y4m ${total} frames, ${fs.statSync(path.join(HERE, 'motion.y4m')).size} bytes`);
  } finally { await browser.close(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await makeFixtures({ y4mOnly: process.argv.includes('--y4m-only') });
