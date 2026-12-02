// Zero-egress guard self-test (negative control). The real assertion "no host other than localhost, except the routed
// jsDelivr URL in the B test" lives in the `egress` fixture (tests/helpers/test.mjs) and runs after EVERY test.
// This file proves the guard can fail: it would catch a stray request.
import { test, expect, CDN, mountQa } from '../helpers/test.mjs';
const BLANK = '<!doctype html><meta charset="utf-8"><title>blank</title>';

test('guard catches a request to a foreign host (page and worker) and does not count the allowed CDN URL as a violation', async ({ browser, baseURL, egress }) => {
  const ctx = await browser.newContext();
  await egress.install(ctx, { allowCdn: true });
  await mountQa(ctx, { 'blank.html': BLANK });
  const page = await ctx.newPage();
  await page.goto(baseURL + '/__qa/blank.html');
  const res = await page.evaluate(async (cdn) => {
    const out = {};
    for (const [k, u] of Object.entries({ foreign: 'https://example.com/x.js', analytics: 'https://www.google-analytics.com/collect', cdn })) {
      try { await fetch(u, { mode: 'no-cors' }); out[k] = 'ok'; } catch { out[k] = 'blocked'; }
    }
    // a worker is covered too
    const w = new Worker(URL.createObjectURL(new Blob(['fetch("https://tracker.example.net/p",{mode:"no-cors"}).catch(()=>{}).finally(()=>postMessage(1))'])));
    await new Promise((r) => { w.onmessage = r; });
    return out;
  }, CDN);
  expect(res.foreign).toBe('blocked');
  expect(res.cdn).toBe('ok');                                   // routed to the local vendored file
  expect(egress.log.cdn).toBe(1);
  expect(egress.log.violations).toEqual(['https://example.com/x.js', 'https://www.google-analytics.com/collect', 'https://tracker.example.net/p']);
  egress.log.violations.length = 0;                             // expected here; the fixture would otherwise fail the test
  await ctx.close();
});

test('guard blocks the CDN URL when the test did not opt in', async ({ browser, baseURL, egress }) => {
  const ctx = await browser.newContext();
  await egress.install(ctx, { allowCdn: false });
  await mountQa(ctx, { 'blank.html': BLANK });
  const page = await ctx.newPage();
  await page.goto(baseURL + '/__qa/blank.html');
  await page.evaluate((cdn) => fetch(cdn, { mode: 'no-cors' }).catch(() => {}), CDN);
  expect(egress.log.violations).toEqual([CDN]);
  expect(egress.log.cdn).toBe(0);
  egress.log.violations.length = 0;
  await ctx.close();
});
