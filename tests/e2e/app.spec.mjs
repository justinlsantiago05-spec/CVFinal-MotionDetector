// FULL-APP E2E against the real public/index.html: real worker, real opencv.js, real db.js, Chromium's fake camera playing
// tests/fixtures/motion.y4m (12 fps; 4 s still, 4 s person walks across, 4 s still, looping).
// The `egress` fixture (helpers/test.mjs) fails any test that touches a host other than localhost; only the fallback-B
// test opts in to the single pinned jsDelivr URL, which is answered from the local vendored file.
//
// NOT covered here (listed in the HANDOFF): hidden-tab pause, Slow-3G load, incognito notice, real HTTPS/_headers checks (post-deploy).
import { test, expect, CDN } from '../helpers/test.mjs';
import { newAppContext, openApp, waitState, pillState, states, announcements, rawDb, eventCount, seedEvents, openLibrary,
         startCamera, dbgSend, dbgStats, axeRun, seriousOrCritical, mountQa } from '../helpers/app.mjs';

const SAVED = 'Motion detected. Event saved.';
const DENIED_TITLE = 'Camera access is off';
const blank = { 'blank.html': '<!doctype html><meta charset="utf-8"><title>holder</title>' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const activeTag = (page) => page.evaluate(() => document.activeElement?.tagName);

test.describe('loading', () => {
  test('Ready via A: health panel shows OpenCV 4.12.0 from "this site"; only same-origin requests; no CDN', async ({ browser, baseURL, egress }) => {
    const { ctx, seen } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await page.click('#health-btn');
    await expect(page.locator('#h-opencv')).toHaveText(/^4\.12\.0.*this site/);
    expect(seen.vendor.length).toBe(1);
    expect(egress.log.cdn).toBe(0);
    expect(new Set(seen.requests.filter((u) => /^https?:/.test(u)).map((u) => new URL(u).hostname))).toEqual(new Set(['localhost']));
    expect(page.errors).toEqual([]);
    await ctx.close();
  });

  test('fallback B: A answers 404, jsDelivr is routed to the local file -> Ready with source "jsDelivr backup"; the only external URL is the pinned one', async ({ browser, baseURL, egress }) => {
    const { ctx, seen } = await newAppContext(browser, egress, { allowCdn: true, vendor404: true });
    const page = await openApp(ctx, baseURL, { wait: null });
    await waitState(page, 'ready', 60_000);
    await page.click('#health-btn');
    await expect(page.locator('#h-opencv')).toHaveText(/^4\.12\.0.*jsDelivr backup/);
    expect(egress.log.cdn).toBe(1);
    expect(seen.vendor.length).toBeGreaterThanOrEqual(1);          // A was tried first
    await ctx.close();
  });

  // BUG (owner: frontend-engineer / Milo; the worker falls back to B by itself and only reports `ready{source:'cdn'}`, so the
  // "Using a backup source" status detail, which main.js shows from onFallback, never appears for the common A-404 case).
  test('fallback B: the user is told on the page (status detail or banner, no need to open the health sheet) that a backup source is used', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress, { allowCdn: true, vendor404: true });
    await ctx.addInitScript(() => {
      window.__sawBackup = false;
      new MutationObserver(() => { if (/backup source/i.test(document.getElementById('banners')?.textContent || '')) window.__sawBackup = true; })
        .observe(document, { subtree: true, childList: true, characterData: true });
    });
    const page = await openApp(ctx, baseURL, { wait: null });
    await waitState(page, 'ready', 60_000);
    await sleep(1000);
    expect(await page.evaluate(() => window.__sawBackup), 'a visible "backup source" notice appeared at some point').toBe(true);
    await ctx.close();
  });
});

test.describe('detect -> save -> library', () => {
  test('Start -> warming -> watching -> motion; one event with original + result + thumb Blobs; session in history; zero egress', async ({ browser, baseURL, egress }) => {
    const { ctx, seen } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await startCamera(page);
    await waitState(page, 'motion', 30_000);
    await expect.poll(() => eventCount(page), { timeout: 20_000 }).toBe(1);
    const s = await states(page);
    const idx = (n) => s.indexOf(n);
    expect(idx('ready'), s.join()).toBeGreaterThanOrEqual(0);
    expect(idx('warming')).toBeGreaterThan(idx('ready'));
    expect(idx('watching')).toBeGreaterThan(idx('warming'));
    expect(idx('motion')).toBeGreaterThan(idx('watching'));
    const db = await rawDb(page);
    const e = db.events[0];
    expect(e.original.type).toBe('image/jpeg'); expect(e.original.size).toBeGreaterThan(1000);
    expect(e.result.type).toBe('image/jpeg'); expect(e.result.size).toBeGreaterThan(1000);
    expect(e.thumb.type).toBe('image/jpeg');
    expect(e.boxCount).toBeGreaterThanOrEqual(1);
    expect(e.motionPercent).toBeGreaterThan(0.5);
    expect(e.name).toMatch(/^Motion at \d\d:\d\d:\d\d$/);
    await expect(page.locator('#library-badge')).toHaveText('1');
    await expect(page.locator('#toasts')).toContainText('Event saved');
    expect(db.settings.lastEventAt).toBeGreaterThan(0);
    await page.click('#start-stop');                                   // Stop
    await waitState(page, 'stopped');
    await expect.poll(async () => (await rawDb(page)).history, { timeout: 5000 }).toBe(1);
    expect(new Set(seen.requests.filter((u) => /^https?:/.test(u)).map((u) => new URL(u).hostname))).toEqual(new Set(['localhost']));
    expect(page.errors).toEqual([]);
    await ctx.close();
  });

  test('reload persistence: events, thumbnails and slider values survive a reload', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 3);
    await page.locator('#sensitivity').fill('70'); await page.locator('#minSize').fill('2.5');
    await sleep(700);                                                  // debounced save (300 ms)
    await page.reload(); await waitState(page, 'ready');
    await expect(page.locator('#library-badge')).toHaveText('3');
    await expect(page.locator('#sensitivity')).toHaveValue('70');
    await expect(page.locator('#minSize')).toHaveValue('2.5');
    await expect(page.locator('#sensitivity')).toHaveAttribute('aria-valuetext', 'Sensitivity 70 of 100');
    await openLibrary(page);
    await expect(page.locator('#event-grid li')).toHaveCount(3);
    expect(await page.$$eval('#event-grid img', (imgs) => imgs.every((i) => i.complete && i.naturalWidth > 0))).toBe(true);
    await ctx.close();
  });

  test('rename: persists in IndexedDB and after reload', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 2);
    await page.reload(); await waitState(page, 'ready');
    await openLibrary(page);
    await page.locator('#event-grid button').first().click();
    await page.click('#rename-btn');
    await page.fill('#rename-input', 'Front door');
    await page.getByRole('button', { name: 'Save name' }).click();
    await expect(page.locator('#toasts')).toContainText('Renamed to Front door');
    expect((await rawDb(page)).events.map((e) => e.name)).toContain('Front door');
    await page.reload(); await waitState(page, 'ready');
    await openLibrary(page);
    await expect(page.locator('#event-grid button').first()).toHaveAttribute('aria-label', /^Front door,/);
    await ctx.close();
  });

  test('delete is immediate; Undo (mouse click inside the library dialog) puts the same event back; a delete without Undo stays deleted', async ({ browser, baseURL, egress }) => {
    test.setTimeout(60_000);
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 2);
    await page.reload(); await waitState(page, 'ready');
    await openLibrary(page);
    const before = (await rawDb(page)).events;
    const newest = before.reduce((m, e) => (e.id > m.id ? e : m));
    await page.locator('#event-grid button').first().click();
    await page.click('#detail-delete');
    await expect(page.locator('#alert')).toBeVisible();
    await page.click('#alert-confirm');
    await expect(page.locator('#event-grid li')).toHaveCount(1);
    expect((await rawDb(page)).events.length, 'deletes are immediate: nothing waits for the Undo window').toBe(1);
    const undo = page.locator('#toasts button', { hasText: 'Undo' });
    await expect(undo).toBeVisible();
    expect(await undo.evaluate((el) => !!el.closest('dialog#library')), 'toast lives inside the open dialog, so it is clickable').toBe(true);
    await undo.click();                                                // real mouse click (Playwright checks it is not covered or inert)
    await expect(page.locator('#event-grid li')).toHaveCount(2);
    await expect(page.locator('#toasts')).toContainText('Event restored');
    const restored = (await rawDb(page)).events;
    expect(restored.length).toBe(2);
    expect(restored.find((e) => e.id === newest.id), 'restored under the same id with its Blobs').toEqual(newest);
    // delete again, no Undo: gone at once and stays gone
    await page.locator('#event-grid button').first().click();
    await page.click('#detail-delete'); await page.click('#alert-confirm');
    await expect(page.locator('#event-grid li')).toHaveCount(1);
    expect((await rawDb(page)).events.length).toBe(1);
    await ctx.close();
  });

  test('leaving within the Undo window cannot bring a deleted event back (privacy finding V1): close the tab, reopen, it is gone', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    let page = await openApp(ctx, baseURL);
    await seedEvents(page, 2);
    await page.reload(); await waitState(page, 'ready');
    await openLibrary(page);
    await page.locator('#event-grid button').first().click();
    await page.click('#detail-delete'); await page.click('#alert-confirm');
    await expect(page.locator('#event-grid li')).toHaveCount(1);
    await expect(page.locator('#toasts button', { hasText: 'Undo' })).toBeVisible();   // still inside the 8 s window
    await page.close({ runBeforeUnload: true });
    page = await openApp(ctx, baseURL);
    await expect(page.locator('#library-badge')).toHaveText('1');
    expect((await rawDb(page)).events.length).toBe(1);
    // same again by plain navigation (no pagehide handler may resurrect or finish anything)
    await openLibrary(page);
    await page.locator('#event-grid button').first().click();
    await page.click('#detail-delete'); await page.click('#alert-confirm');
    await expect(page.locator('#event-grid li')).toHaveCount(0);          // deleted and shown as deleted; the Undo toast is still up
    await expect(page.locator('#toasts button', { hasText: 'Undo' })).toBeVisible();
    await page.goto(baseURL + '/how-it-works.html');
    await page.goto(baseURL + '/'); await waitState(page, 'ready');
    expect((await rawDb(page)).events.length).toBe(0);
    await expect(page.locator('#library-badge')).toHaveText('0');
    await ctx.close();
  });

  test('CSP: with the shipped public/_headers applied (enforced or report-only) a full session raises zero securitypolicyviolation events and no CSP console errors', async ({ browser, egress }) => {
    test.setTimeout(90_000);
    const { startServer, REPO_ROOT } = await import('../../knowledge/_tools/serve.mjs');
    const nodePath = await import('node:path');
    const server = await startServer({ root: nodePath.join(REPO_ROOT, 'public'), headersFile: nodePath.join(REPO_ROOT, 'public/_headers') });
    try {
      const head = await (await fetch(server.url + '/')).headers;
      const csp = head.get('content-security-policy') ?? head.get('content-security-policy-report-only');
      expect(csp, 'the app is served with a CSP header (enforced or Report-Only)').toBeTruthy();
      const { ctx } = await newAppContext(browser, egress, { allowCdn: true, vendor404: true });   // fallback B too: the CDN host must be allowed
      await ctx.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)); });
      const consoleErr = [];
      const page = await ctx.newPage(); page.on('console', (m) => { if (/content security policy/i.test(m.text())) consoleErr.push(m.text()); });
      await page.goto(server.url + '/'); await waitState(page, 'ready', 60_000);
      await startCamera(page); await waitState(page, 'motion', 40_000);
      await expect.poll(() => eventCount(page), { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
      await openLibrary(page);
      expect(await page.$$eval('#event-grid img', (i) => i.every((x) => x.complete && x.naturalWidth > 0)), 'blob: thumbnails render under the CSP').toBe(true);
      expect(await page.evaluate(() => window.__csp)).toEqual([]);
      expect(consoleErr).toEqual([]);
      expect(egress.log.cdn, 'the backup source loaded under the CSP').toBe(1);
      await ctx.close();
    } finally { await server.close(); }
  });

  test('keep exactly 50 through the app: seed 55, the app saves more from the camera, count stays 50 and the newest are kept', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    const ids = await seedEvents(page, 55, 0);
    expect(ids.length).toBe(55);
    await page.reload(); await waitState(page, 'ready');
    await expect(page.locator('#library-badge')).toHaveText('50');
    await startCamera(page);
    await expect.poll(async () => Math.max(...(await rawDb(page)).events.map((e) => e.id)), { timeout: 30_000 }).toBeGreaterThan(55);
    const evs = (await rawDb(page)).events.map((e) => e.id).sort((a, b) => a - b);
    expect(evs.length).toBe(50);
    expect(evs.at(-1) - evs[0], 'the 50 newest ids are contiguous').toBe(49);
    await openLibrary(page);
    await expect(page.locator('#event-grid li')).toHaveCount(50);
    await ctx.close();
  });

  test('cooldown across two pages: with a 60 s cooldown the first page saves once, a second page seeing motion saves nothing, a second motion episode saves nothing', async ({ browser, baseURL, egress }) => {
    test.setTimeout(120_000);
    const { ctx } = await newAppContext(browser, egress);
    const p1 = await openApp(ctx, baseURL);
    await seedEvents(p1, 0, 60_000);
    await p1.reload(); await waitState(p1, 'ready');
    await startCamera(p1);
    await expect.poll(() => eventCount(p1), { timeout: 30_000 }).toBe(1);
    await waitState(p1, 'watching', 15_000);                           // episode over
    const p2 = await openApp(ctx, baseURL);
    await startCamera(p2);
    await waitState(p2, 'motion', 30_000);                             // p2 sees the person too
    await waitState(p1, 'motion', 30_000);                             // p1's second episode (clip loops)
    await sleep(1500);
    expect(await eventCount(p1), 'cooldown holds across pages and episodes').toBe(1);
    await ctx.close();
  });
});

test.describe('reset, upgrade, blocked', () => {
  async function holder(ctx, baseURL) {
    await mountQa(ctx, blank);
    const b = await ctx.newPage(); await b.goto(baseURL + '/__qa/blank.html');
    await b.evaluate(() => new Promise((res, rej) => { const q = indexedDB.open('motion-detector', 1); q.onsuccess = () => { window.held = q.result; window.held.onversionchange = () => {}; res(); }; q.onerror = () => rej(q.error); }));
    return b;
  }

  test('Reset app data (not blocked): data and settings are deleted, the app reloads empty and says so', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 2);
    await page.locator('#sensitivity').fill('80'); await sleep(700);
    await page.reload(); await waitState(page, 'ready');
    await expect(page.locator('#library-badge')).toHaveText('2');
    await page.click('#health-btn'); await page.click('#reset-data');
    await expect(page.locator('#alert-title')).toHaveText('Delete all events and settings?');
    await page.click('#alert-confirm');
    await expect(page.locator('#toasts')).toContainText('All events and settings were deleted.', { timeout: 15_000 });
    await expect(page.locator('#library-badge')).toHaveText('0');
    await expect(page.locator('#sensitivity')).toHaveValue('50');
    expect((await rawDb(page)).events).toEqual([]);
    await ctx.close();
  });

  test('Reset app data (blocked by a second page): says "close other tabs", data NOT deleted yet; when the other page closes the delete completes and the app reloads empty', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 2);
    await page.reload(); await waitState(page, 'ready');
    const other = await holder(ctx, baseURL);
    await page.click('#health-btn'); await page.click('#reset-data'); await page.click('#alert-confirm');
    await expect(page.locator('.banner[data-kind="error"] .banner-title')).toHaveText('Close other tabs to finish resetting');
    expect(await other.evaluate(() => new Promise((res) => { const q = window.held.transaction('events').objectStore('events').count(); q.onsuccess = () => res(q.result); })), 'not deleted while blocked').toBe(2);
    await expect(page.locator('#toasts')).not.toContainText('were deleted');
    await other.evaluate(() => window.held.close());
    await expect(page.locator('#toasts')).toContainText('All events and settings were deleted.', { timeout: 15_000 });
    await expect(page.locator('#library-badge')).toHaveText('0');
    await ctx.close();
  });

  test('upgrade in another tab: the running app closes its connection, shows "Close other Motion Detector tabs" and stops saving; the upgrade is not blocked', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await mountQa(ctx, blank);
    const b = await ctx.newPage(); await b.goto(baseURL + '/__qa/blank.html');
    const r = await b.evaluate(() => new Promise((res, rej) => { let blocked = 0; const q = indexedDB.open('motion-detector', 2); q.onblocked = () => blocked++; q.onsuccess = () => res({ version: q.result.version, blocked }); q.onerror = () => rej(q.error); }));
    expect(r.version).toBe(2);
    await expect(page.locator('.banner[data-kind="error"] .banner-title')).toHaveText('Close other Motion Detector tabs');
    await page.click('#health-btn');
    await expect(page.locator('#h-db')).toHaveText(/blocked|closed/);
    await ctx.close();
  });

  test('blocked at load: a database already at a newer version shows the banner promptly, no endless spinner', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    await mountQa(ctx, blank);
    const b = await ctx.newPage(); await b.goto(baseURL + '/__qa/blank.html');
    await b.evaluate(() => new Promise((res, rej) => { const q = indexedDB.open('motion-detector', 2); q.onsuccess = () => { q.result.close(); res(); }; q.onerror = () => rej(q.error); }));
    const page = await openApp(ctx, baseURL);
    await expect(page.locator('.banner[data-kind="error"] .banner-title')).toHaveText('Close other Motion Detector tabs', { timeout: 12_000 });
    await ctx.close();
  });
});

test.describe('camera errors', () => {
  for (const [stub, title] of [['denied', DENIED_TITLE], ['notfound', 'No camera found'], ['busy', 'Your camera is busy']]) {
    test(`getUserMedia ${stub} -> error banner "${title}" with a recovery action`, async ({ browser, baseURL, egress }) => {
      const { ctx } = await newAppContext(browser, egress, { stubGum: stub });
      const page = await openApp(ctx, baseURL);
      await startCamera(page);
      await waitState(page, 'error');
      await expect(page.locator('.banner[data-kind="error"] .banner-title')).toHaveText(title);
      await expect(page.locator('.banner[data-kind="error"] .banner-action')).toHaveText('Try again');
      await ctx.close();
    });
  }
});

test.describe('detector resilience', () => {
  test('fatal recovery: debug-abort -> detector restarts (onRestart banner, restart count 1 "fatal") and results resume', async ({ browser, baseURL, egress }) => {
    test.setTimeout(90_000);
    const { ctx } = await newAppContext(browser, egress, { debug: true });
    const page = await openApp(ctx, baseURL);
    await startCamera(page); await waitState(page, 'watching', 30_000);
    expect((await dbgStats(page)).liveHandles).toBe(10);
    const before = await page.evaluate(() => window.__results);
    await dbgSend(page, { type: 'debug-abort' });
    await expect(page.locator('.banner[data-kind="info"] .banner-title')).toHaveText('The detector restarted', { timeout: 15_000 });
    await waitState(page, 'watching', 30_000);                         // learned the scene again
    await expect.poll(() => page.evaluate(() => window.__results), { timeout: 10_000 }).toBeGreaterThan(before + 10);
    await page.click('#health-btn');
    await expect(page.locator('#h-restarts')).toHaveText(/^1 \(last reason: fatal\)/);
    expect((await dbgStats(page)).liveHandles, 'the new worker is flat too').toBe(10);
    await ctx.close();
  });

  test('watchdog: debug-hang -> the detector restarts within about 5 s and detection resumes', async ({ browser, baseURL, egress }) => {
    test.setTimeout(90_000);
    const { ctx } = await newAppContext(browser, egress, { debug: true });
    const page = await openApp(ctx, baseURL);
    await startCamera(page); await waitState(page, 'watching', 30_000);
    const t0 = Date.now();
    await dbgSend(page, { type: 'debug-hang' });
    await expect(page.locator('.banner[data-kind="info"] .banner-title')).toHaveText('The detector restarted', { timeout: 15_000 });
    const took = Date.now() - t0;
    expect(took, `restart took ${took} ms`).toBeGreaterThanOrEqual(4000);
    expect(took, `restart took ${took} ms`).toBeLessThan(9000);
    await waitState(page, 'watching', 30_000);
    await page.click('#health-btn');
    await expect(page.locator('#h-restarts')).toHaveText(/^1 \(last reason: watchdog\)/);
    await ctx.close();
  });

  test('no alerts or saves during warm-up after an Adaptive sensitivity change', async ({ browser, baseURL, egress }) => {
    test.setTimeout(120_000);
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 0, 0);                                      // cooldown 0: any motion outside warm-up would save at once
    await page.reload(); await waitState(page, 'ready');
    await page.locator('label[for="mode-adaptive"]').click();
    await startCamera(page);
    await waitState(page, 'motion', 40_000);
    await expect.poll(() => eventCount(page), { timeout: 15_000 }).toBeGreaterThanOrEqual(1);   // control: saving works outside warm-up
    await page.locator('#sensitivity').fill('70');                     // Adaptive: applies on release -> MOG2 recreated -> warm-up
    await waitState(page, 'warming', 5000);
    await sleep(300);
    const c0 = await eventCount(page), a0 = (await announcements(page)).length, s0 = (await states(page)).length;
    let polls = 0, counts = new Set([c0]);
    while ((await pillState(page)) === 'warming' && polls < 100) { counts.add(await eventCount(page)); polls++; await sleep(60); }
    const after = (await announcements(page)).slice(a0), st = (await states(page)).slice(s0 - 1);
    expect(polls, 'the warm-up window was observed for a meaningful time').toBeGreaterThanOrEqual(5);
    expect([...counts], 'no event saved while warming up').toEqual([c0]);
    expect(st.slice(0, st.indexOf('warming') < 0 ? 1 : st.length).filter((x) => x === 'motion'), 'never in the motion state while warming').toEqual([]);
    expect(after.filter((t) => /^Motion detected/.test(t)), 'no motion announcement while warming').toEqual([]);
    await ctx.close();
  });
});

test.describe('regressions from the UX review (Wren)', () => {
  test('(1) exactly one motion announcement per saved event, inside the cooldown (a re-entry into motion that is refused by the cooldown stays quiet)', async ({ browser, baseURL, egress }) => {
    test.setTimeout(90_000);
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 0, 60_000);
    await page.reload(); await waitState(page, 'ready');
    await startCamera(page);
    await expect.poll(() => eventCount(page), { timeout: 30_000 }).toBe(1);
    await waitState(page, 'watching', 15_000);                         // the first episode is over; the 60 s cooldown still runs
    await waitState(page, 'motion', 30_000);                           // the clip loops: a second episode, refused by the cooldown
    await sleep(1500);
    expect(await eventCount(page)).toBe(1);
    const motionTexts = (await announcements(page)).filter((t) => /^Motion detected/.test(t));
    expect(motionTexts, 'one saved event -> exactly one motion announcement').toEqual([SAVED]);
    await ctx.close();
  });

  test('(2) a retry that fails the same way is announced again', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress, { stubGum: 'denied' });
    const page = await openApp(ctx, baseURL);
    const n = async () => (await announcements(page)).filter((t) => t.startsWith(DENIED_TITLE)).length;
    await startCamera(page); await waitState(page, 'error');
    await expect.poll(n).toBe(1);
    await page.locator('.banner[data-kind="error"] .banner-action').click();
    await expect.poll(n, { message: 'the second identical error must be announced again', timeout: 4000 }).toBe(2);
    await ctx.close();
  });

  test('(3a) focus is not on <body> after Cancel of the permission wait', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress, { stubGum: 'pending' });
    const page = await openApp(ctx, baseURL);
    await startCamera(page); await waitState(page, 'loading');
    await page.locator('#status-detail .link-btn').click();              // Cancel
    await waitState(page, 'ready'); await sleep(300);
    expect(await activeTag(page), 'focus after Cancel').not.toBe('BODY');
    await ctx.close();
  });

  test('(3b) focus is not on <body> after a successful retry (the Try again button disappears)', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress, { stubGum: 'deny-then-ok' });
    const page = await openApp(ctx, baseURL);
    await startCamera(page); await waitState(page, 'error');
    await page.locator('.banner[data-kind="error"] .banner-action').click();
    await waitState(page, 'watching', 30_000); await sleep(300);
    expect(await activeTag(page), 'focus after a successful retry').not.toBe('BODY');
    await ctx.close();
  });

  test('(4) once Reset app data starts (even while blocked) the pill is not Watching/Motion and Start is disabled', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 1);
    await page.reload(); await waitState(page, 'ready');
    await mountQa(ctx, blank);
    const other = await ctx.newPage(); await other.goto(baseURL + '/__qa/blank.html');
    await other.evaluate(() => new Promise((res, rej) => { const q = indexedDB.open('motion-detector', 1); q.onsuccess = () => { window.held = q.result; window.held.onversionchange = () => {}; res(); }; q.onerror = () => rej(q.error); }));
    await startCamera(page); await waitState(page, 'watching', 30_000);
    await page.click('#health-btn'); await page.click('#reset-data'); await page.click('#alert-confirm');
    await expect(page.locator('.banner[data-kind="error"] .banner-title')).toHaveText('Close other tabs to finish resetting');
    await sleep(500);
    expect(['watching', 'motion', 'warming'], 'detector and camera are stopped: the pill must not claim to be watching').not.toContain(await pillState(page));
    expect(await page.locator('#start-stop').isDisabled() || await page.locator('#start-stop').isHidden(), 'Start must not be usable while the reset is pending').toBe(true);
    await ctx.close();
  });

  test('(5) axe: no label-content-name-mismatch on the event cards', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 3);
    await page.reload(); await waitState(page, 'ready');
    await openLibrary(page);
    await expect(page.locator('#event-grid li')).toHaveCount(3);
    const v = await axeRun(page, { context: '#library', rules: { 'label-content-name-mismatch': { enabled: true } }, runOnly: { type: 'rule', values: ['label-content-name-mismatch'] } });
    expect(v).toEqual([]);
    await ctx.close();
  });
});

test.describe('axe (0 serious/critical) on every state', () => {
  for (const scheme of ['light', 'dark']) {
    test(`ready + running + motion (${scheme})`, async ({ browser, baseURL, egress }) => {
      test.setTimeout(90_000);
      const { ctx } = await newAppContext(browser, egress, { colorScheme: scheme });
      const page = await openApp(ctx, baseURL);
      expect(seriousOrCritical(await axeRun(page)), 'ready').toEqual([]);
      await startCamera(page); await waitState(page, 'watching', 30_000);
      expect(seriousOrCritical(await axeRun(page)), 'watching').toEqual([]);
      await waitState(page, 'motion', 30_000);
      expect(seriousOrCritical(await axeRun(page)), 'motion').toEqual([]);
      await ctx.close();
    });
  }

  test('library list, event detail, health, delete confirmation, camera error', async ({ browser, baseURL, egress }) => {
    const { ctx } = await newAppContext(browser, egress);
    const page = await openApp(ctx, baseURL);
    await seedEvents(page, 3);
    await page.reload(); await waitState(page, 'ready');
    await openLibrary(page);
    expect(seriousOrCritical(await axeRun(page)), 'library').toEqual([]);
    await page.locator('#event-grid button').first().click();
    expect(seriousOrCritical(await axeRun(page)), 'detail').toEqual([]);
    await page.click('#detail-delete');
    expect(seriousOrCritical(await axeRun(page)), 'alert').toEqual([]);
    await page.click('#alert-cancel');
    await page.keyboard.press('Escape');                               // detail -> list
    await page.keyboard.press('Escape');                               // closes the library
    await expect(page.locator('#library')).not.toBeVisible();
    await page.click('#health-btn');
    expect(seriousOrCritical(await axeRun(page)), 'health').toEqual([]);
    await ctx.close();
    const d = await newAppContext(browser, egress, { stubGum: 'denied' });
    const p2 = await openApp(d.ctx, baseURL);
    await startCamera(p2); await waitState(p2, 'error');
    expect(seriousOrCritical(await axeRun(p2)), 'camera denied').toEqual([]);
    await d.ctx.close();
  });
});
