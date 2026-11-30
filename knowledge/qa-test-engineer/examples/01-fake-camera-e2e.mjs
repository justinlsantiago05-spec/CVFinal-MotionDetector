// Example 01 — E2E with Chromium's fake camera, plus the denied-permission path.
//   * --use-fake-ui-for-media-stream     auto-accepts the permission prompt
//   * --use-fake-device-for-media-stream feeds a test pattern to getUserMedia()
//   * (optional) --use-file-for-fake-video-capture=fixtures/motion.y4m for deterministic scenes
// The denied path is simulated with an init-script stub (see the comment below for why).
// Run: node knowledge/qa-test-engineer/examples/01-fake-camera-e2e.mjs
// Sources: https://webrtc.github.io/webrtc-org/testing/
//          https://playwright.dev/docs/api/class-browsertype  (launch `args`)
//          https://playwright.dev/docs/api/class-page#page-add-init-script (stubbing APIs before page scripts)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../../_tools/serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const server = await startServer();
const url = `${server.url}/knowledge/qa-test-engineer/examples/fixtures/mini-app.html`;
const results = {};
try {
  // Happy path
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const page = await browser.newPage();
  await page.goto(url);
  await page.getByRole('button', { name: 'Start camera' }).click();
  await page.getByRole('status').filter({ hasText: 'Watching' }).waitFor({ timeout: 10_000 });
  results.happy = await page.evaluate(() => ({ w: document.getElementById('v').videoWidth, h: document.getElementById('v').videoHeight }));
  assert.ok(results.happy.w > 0 && results.happy.h > 0, 'video has frames');
  await browser.close();

  // Denied path. Verified in headless Chromium: WITHOUT --use-fake-ui-for-media-stream, getUserMedia rejects with
  // NotSupportedError (not NotAllowedError), and neither context.grantPermissions(['camera']), CDP
  // Browser.setPermission(camera: denied) nor --deny-permission-prompts changes that. So the dependable way to test
  // the denial UX is to stub getUserMedia before any page script runs (page.addInitScript).
  const b2 = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const p2 = await b2.newPage();
  await p2.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  });
  await p2.goto(url);
  await p2.getByRole('button', { name: 'Start camera' }).click();
  await p2.getByRole('status').filter({ hasNotText: 'Waiting' }).waitFor({ timeout: 10_000 });
  results.denied = await p2.getByRole('status').textContent();
  // Unknown errors must still produce a readable message (the app maps unlisted names to a generic error):
  const p3 = await b2.newPage();
  await p3.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotSupportedError')); });
  await p3.goto(url);
  await p3.getByRole('button', { name: 'Start camera' }).click();
  await p3.getByRole('status').filter({ hasNotText: 'Waiting' }).waitFor({ timeout: 10_000 });
  results.unknown = await p3.getByRole('status').textContent();
  await b2.close();

  assert.equal(results.denied, 'Camera access is off.');
  assert.equal(results.unknown, 'Camera error (NotSupportedError)');
  console.log('PASS 01-fake-camera-e2e', JSON.stringify(results));
} finally { await server.close(); }
