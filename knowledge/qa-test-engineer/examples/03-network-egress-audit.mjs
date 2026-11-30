// Example 03 — privacy egress audit: record every request a page makes and fail on anything that is not
// same-origin (the only allowed exception in the real app is the pinned jsDelivr opencv.js in the forced-B test).
// Includes a NEGATIVE CONTROL (fixtures/leaky.html) that must be flagged — proving the audit can fail.
// External requests are aborted, so nothing actually leaves the machine during the test.
// Run: node knowledge/qa-test-engineer/examples/03-network-egress-audit.mjs
// Sources: https://playwright.dev/docs/network  (page.on('request'), route.abort)
//          https://playwright.dev/docs/api/class-browsercontext  (context.on('request') covers all pages)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../_tools/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const ALLOWED_EXTERNAL = new Set(['https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js']);
const server = await startServer();
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

async function audit(path, { interact } = {}) {
  const ctx = await browser.newContext();
  const violations = [], seen = [];
  await ctx.route(url => new URL(url).hostname !== 'localhost', route => route.abort());   // never really send it
  ctx.on('request', r => {
    seen.push(`${r.method()} ${r.url()}`);
    const u = new URL(r.url());
    if (u.hostname !== 'localhost' && !ALLOWED_EXTERNAL.has(r.url())) violations.push(`${r.method()} ${r.url()}`);
  });
  const page = await ctx.newPage();
  await page.goto(server.url + path);
  if (interact) await interact(page);
  await page.waitForTimeout(500);
  await ctx.close();
  return { violations, requests: seen.length };
}

try {
  const app = await audit('/knowledge/qa-test-engineer/examples/fixtures/mini-app.html', {
    interact: async (p) => { await p.getByRole('button', { name: 'Start camera' }).click(); await p.getByText('Watching').waitFor(); } });
  const idb = await audit('/knowledge/indexeddb-expert/examples/02-save-event-blob-cooldown-keep-50.html');
  const snap = await audit('/knowledge/camera-media-expert/examples/03-snapshot-with-boxes.html');
  const leaky = await audit('/knowledge/qa-test-engineer/examples/fixtures/leaky.html');

  assert.deepEqual(app.violations, []); assert.deepEqual(idb.violations, []); assert.deepEqual(snap.violations, []);
  assert.deepEqual(leaky.violations, ['POST https://analytics.example.com/upload'], 'negative control must be caught');
  console.log('PASS 03-network-egress-audit', JSON.stringify({ app, idb, snap, leaky }));
} finally { await browser.close(); await server.close(); }
