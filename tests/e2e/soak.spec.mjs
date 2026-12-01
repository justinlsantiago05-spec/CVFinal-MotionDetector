// 10-minute soak (opt-in: SOAK=1, see testIgnore in playwright.config.mjs).
//   SOAK=1 tests/node_modules/.bin/playwright test -c tests/playwright.config.mjs e2e/soak
// The real app runs on the fake camera looping tests/fixtures/motion.y4m (12 s clip) with the default 10 s cooldown, so it
// detects, saves and prunes events the whole time. Every 30 s we sample:
//   * worker: debug-stats {liveHandles, heapBytes (Wasm memory)}  (worker started with debug behaviour, see helpers/app.mjs)
//   * main thread: CDP Performance.getMetrics JSHeapUsedSize after HeapProfiler.collectGarbage
//   * results received (fps) in the last window, restarts (new Worker count), stored events
// PASS: liveHandles identical in every sample; Wasm heap and main JS heap grow < 10 % from the baseline taken after 60 s of
// warm-up; no restart; fps never drops below 70 % of the median; no page error.
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '../helpers/test.mjs';
import { newAppContext, openApp, waitState, startCamera, dbgStats, eventCount } from '../helpers/app.mjs';

const DURATION_MS = Number(process.env.SOAK_MS || 10 * 60_000), EVERY_MS = 30_000, WARM_MS = 60_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('10-minute soak on the looping clip: flat handles, flat memory, steady fps, no restarts', async ({ browser, baseURL, egress }) => {
  test.setTimeout(DURATION_MS + 120_000);
  const { ctx } = await newAppContext(browser, egress, { debug: true });
  const page = await openApp(ctx, baseURL);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const mainHeap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    return metrics.find((m) => m.name === 'JSHeapUsedSize').value;
  };
  await startCamera(page);
  await waitState(page, 'watching', 30_000);
  const t0 = Date.now();
  const samples = []; let lastResults = await page.evaluate(() => window.__results);
  while (Date.now() - t0 < DURATION_MS) {
    await sleep(EVERY_MS);
    const st = await dbgStats(page);
    const results = await page.evaluate(() => window.__results);
    const s = { tSec: Math.round((Date.now() - t0) / 1000), liveHandles: st.liveHandles, wasmHeapBytes: st.heapBytes, mainHeapBytes: await mainHeap(),
                resultsPer30s: results - lastResults, workers: await page.evaluate(() => window.__workers.length), events: await eventCount(page) };
    lastResults = results; samples.push(s);
    console.log(JSON.stringify(s));
  }
  fs.mkdirSync(path.join(process.cwd(), 'tests/test-results'), { recursive: true });
  fs.writeFileSync(path.join(process.cwd(), 'tests/test-results/soak-samples.json'), JSON.stringify(samples, null, 1));

  const base = samples.find((s) => s.tSec >= WARM_MS / 1000), after = samples.filter((s) => s.tSec >= WARM_MS / 1000);
  expect(samples.length).toBeGreaterThanOrEqual(Math.floor(DURATION_MS / EVERY_MS) - 1);
  expect(new Set(samples.map((s) => s.liveHandles)), 'liveHandles identical in every sample').toEqual(new Set([10]));
  expect(Math.max(...after.map((s) => s.wasmHeapBytes)) / base.wasmHeapBytes, 'Wasm heap growth vs baseline').toBeLessThan(1.1);
  expect(Math.max(...after.map((s) => s.mainHeapBytes)) / base.mainHeapBytes, 'main-thread JS heap growth vs baseline (after GC)').toBeLessThan(1.1);
  expect(new Set(samples.map((s) => s.workers)), 'the worker was never restarted').toEqual(new Set([1]));
  const med = [...samples.map((s) => s.resultsPer30s)].sort((a, b) => a - b)[Math.floor(samples.length / 2)];
  expect(Math.min(...after.map((s) => s.resultsPer30s)) / med, `fps stays steady (median ${med} results per 30 s)`).toBeGreaterThan(0.7);
  expect(Math.max(...samples.map((s) => s.events))).toBeLessThanOrEqual(50);
  expect(page.errors).toEqual([]);
  await ctx.close();
});
