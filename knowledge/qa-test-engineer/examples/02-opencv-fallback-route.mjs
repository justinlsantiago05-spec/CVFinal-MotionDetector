// Example 02 — prove decision A/B without touching the real network:
//   * case "self": route /vendor/opencv-4.13.0/opencv.js → fulfill with the local opencv.js file
//   * case "cdn":  route /vendor/… → 404, and route the pinned jsDelivr URL → fulfill with the local file
//   * the worker under test is the real bootstrap (webassembly-expert example 03) with its DEFAULT URLs
// Also asserts that NO request left for any host other than localhost (the CDN call is intercepted).
// Run: OPENCV_JS=/path/to/opencv.js node knowledge/qa-test-engineer/examples/02-opencv-fallback-route.mjs
// Sources: https://playwright.dev/docs/network  (route.fulfill / abort, glob patterns, page.on('request'))
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../_tools/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const server = await startServer();
if (!server.cvPath) { console.error('Set OPENCV_JS=/path/to/opencv.js'); process.exit(2); }
const WORKER = '/knowledge/webassembly-expert/examples/03-worker-opencv-a-b-fallback/cv-worker.js';
const browser = await chromium.launch();

async function run(caseName) {
  const ctx = await browser.newContext();
  const external = [];
  ctx.on('request', r => { const u = new URL(r.url()); if (u.hostname !== 'localhost') external.push(r.url()); });
  await ctx.route('**/vendor/opencv-4.13.0/opencv.js', route =>
    caseName === 'self' ? route.fulfill({ path: server.cvPath, contentType: 'text/javascript' })
                        : route.fulfill({ status: 404, body: 'Not found' }));
  await ctx.route('https://cdn.jsdelivr.net/**', route => route.fulfill({ path: server.cvPath, contentType: 'text/javascript' }));
  const page = await ctx.newPage();
  await page.goto(`${server.url}/knowledge/qa-test-engineer/examples/fixtures/mini-app.html`);
  const ready = await page.evaluate((src) => new Promise((res, rej) => {
    const w = new Worker(src);                                     // default A/B URLs from the bootstrap
    const t = setTimeout(() => rej(new Error('no ready in 45 s')), 45_000);
    w.onmessage = (e) => { clearTimeout(t); res(e.data); w.terminate(); };
  }), WORKER);
  await ctx.close();
  return { ready, external };
}

try {
  const self = await run('self');
  const cdn = await run('cdn');
  assert.equal(self.ready.type, 'ready'); assert.equal(self.ready.source, 'self');
  assert.equal(cdn.ready.type, 'ready');  assert.equal(cdn.ready.source, 'cdn');
  assert.match(cdn.ready.loadError, /^NetworkError/);
  // The jsDelivr request was *attempted* (and intercepted) only in the cdn case:
  assert.deepEqual(self.external, []);
  assert.deepEqual(cdn.external, ['https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js']);
  console.log('PASS 02-opencv-fallback-route', JSON.stringify({ self: self.ready, cdn: cdn.ready, cdnRequests: cdn.external }));
} finally { await browser.close(); await server.close(); }
