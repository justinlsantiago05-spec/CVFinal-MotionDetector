// Runs browser examples in the pre-installed Chromium via Playwright.
// Each example page sets `window.__result = { pass: boolean, details: any }` when done.
// Usage: node knowledge/_tools/run-browser-examples.mjs knowledge/<agent>/examples/*.html
//   Optional: OPENCV_JS=/path/to/opencv.js (served at /__opencv.js); a page may append ?csp=… to its URL
//   via a sidecar "<page>.query" file containing the query string.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer, REPO_ROOT } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const pages = process.argv.slice(2);
if (!pages.length) { console.error('usage: run-browser-examples.mjs <page.html>...'); process.exit(2); }

const server = await startServer();
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});
let failed = 0;
for (const p of pages) {
  const rel = path.relative(REPO_ROOT, path.resolve(p)).split(path.sep).join('/');
  const queryFile = path.resolve(p) + '.query';
  const query = fs.existsSync(queryFile) ? fs.readFileSync(queryFile, 'utf8').trim() : '';
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const t0 = Date.now();
  try {
    await page.goto(`${server.url}/${rel}${query}`);
    await page.waitForFunction(() => window.__result !== undefined, null, { timeout: 90_000 });
    const r = await page.evaluate(() => window.__result);
    const ok = r.pass === true;
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${rel}  (${Date.now() - t0} ms)`);
    console.log('      ' + JSON.stringify(r.details));
    if (!ok && errors.length) console.log('      errors: ' + errors.join(' | '));
  } catch (e) {
    failed++;
    console.log(`FAIL  ${rel}  ${e.message.split('\n')[0]}`);
    if (errors.length) console.log('      errors: ' + errors.join(' | '));
  }
  await context.close();
}
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
