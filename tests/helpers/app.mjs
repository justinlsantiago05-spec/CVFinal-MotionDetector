// Helpers for tests of the REAL app (public/index.html) with the fake camera playing tests/fixtures/motion.y4m.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mountQa, VENDOR_URL_GLOB } from './test.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const AXE_PATH = path.join(HERE, '../vendor/axe-core/axe.min.js');
const WORKER_SRC = fs.readFileSync(path.join(HERE, '../../public/js/cv-worker.js'), 'utf8');
const DEBUG_MARK = "PARAMS.get('debug') === '1'";
if (!WORKER_SRC.includes(DEBUG_MARK)) throw new Error('cv-worker.js no longer has the debug switch the QA helper rewrites');

// Runs before every page script of every page in the context.
const INIT = () => {
  // pill state history, announcements (live regions), and every Worker the app creates
  window.__states = []; window.__announce = []; window.__workers = []; window.__results = 0; window.__t0 = performance.now();
  const Orig = window.Worker;
  window.Worker = class extends Orig {
    constructor(u, o) {
      super(u, o); window.__workers.push(this);
      this.addEventListener('message', (e) => {
        if (e.data?.type === 'debug-stats') window.__stats = e.data;
        if (e.data?.type === 'result') window.__results++;
      });
    }
  };
  const pillObs = () => {
    const pill = document.querySelector('.status-pill'); if (!pill) return false;
    window.__states.push(pill.dataset.state);
    new MutationObserver(() => { if (window.__states.at(-1) !== pill.dataset.state) window.__states.push(pill.dataset.state); })
      .observe(pill, { attributes: true, attributeFilter: ['data-state'] });
    return true;
  };
  // Every live region exists in the initial markup. announce() clears then re-sets textContent, so each announcement is
  // one childList mutation that adds a text node: a repeat of identical text is recorded again.
  document.addEventListener('DOMContentLoaded', () => {
    pillObs();
    for (const r of document.querySelectorAll('[role="status"]')) {
      new MutationObserver((muts) => {
        const t = r.textContent.trim();
        if (t && muts.some((m) => m.addedNodes.length)) window.__announce.push({ t, at: performance.now() });
      }).observe(r, { childList: true });
    }
  });
};

/**
 * New browser context with the egress guard, the debug worker rewrite (optional) and the recorder.
 * opts: allowCdn, vendor404, debug (worker runs with ?debug=1 behaviour), stubGum ('denied'|'notfound'|'busy'|'pending'|'deny-then-ok')
 */
export async function newAppContext(browser, egress, { allowCdn = false, vendor404 = false, debug = false, stubGum = null, colorScheme } = {}) {
  const ctx = await browser.newContext({ permissions: ['camera'], colorScheme });
  const seen = { requests: [], vendor: [] };
  ctx.on('request', (r) => { seen.requests.push(r.url()); if (new URL(r.url()).pathname.startsWith('/vendor/')) seen.vendor.push(r.url()); });
  await egress.install(ctx, { allowCdn });
  if (vendor404) await ctx.route(VENDOR_URL_GLOB, (r) => r.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }));
  if (debug) await ctx.route('**/js/cv-worker.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: WORKER_SRC.replace(DEBUG_MARK, 'true') }));
  await ctx.addInitScript(INIT);
  if (stubGum) await ctx.addInitScript((mode) => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); let n = 0;
    navigator.mediaDevices.getUserMedia = (c) => {
      n++;
      if (mode === 'pending') return new Promise(() => {});
      if (mode === 'deny-then-ok' && n > 1) return real(c);
      const name = { denied: 'NotAllowedError', 'deny-then-ok': 'NotAllowedError', notfound: 'NotFoundError', busy: 'NotReadableError' }[mode];
      return Promise.reject(new DOMException('stub', name));
    };
  }, stubGum);
  return { ctx, seen };
}

export async function openApp(ctx, baseURL, { wait = 'ready' } = {}) {
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(baseURL + '/');
  if (wait) await waitState(page, wait, 45_000);
  page.errors = errors;
  return page;
}
export const waitState = (page, state, timeout = 30_000) =>
  page.waitForFunction((s) => document.querySelector('.status-pill')?.dataset.state === s, state, { timeout, polling: 50 });
export const pillState = (page) => page.evaluate(() => document.querySelector('.status-pill').dataset.state);
export const states = (page) => page.evaluate(() => window.__states);
export const announcements = (page) => page.evaluate(() => window.__announce.map((a) => a.t));

/** Read the app database through a raw IndexedDB connection (independent of db.js). */
export const rawDb = (page) => page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const q = indexedDB.open('motion-detector'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const all = (s) => new Promise((res) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => res(q.result); });
  const events = await all('events'), settings = await all('settings'), history = await all('history');
  db.close();
  const b = (x) => (x instanceof Blob ? { size: x.size, type: x.type } : null);
  return { events: events.map((e) => ({ id: e.id, name: e.name, boxCount: e.boxCount, motionPercent: e.motionPercent, original: b(e.original), result: b(e.result), thumb: b(e.thumb) })),
           settings: Object.fromEntries(settings.map((s) => [s.key, s.value])), history: history.length };
});
export const eventCount = async (page) => (await rawDb(page)).events.length;

/** Save n events through the real db.js (own connection), with the persisted cooldown set to `cooldownMs`. */
export const seedEvents = (page, n, cooldownMs = 0) => page.evaluate(async ([n, cooldownMs]) => {
  const D = await import('/js/db.js');
  const db = await D.openDB();
  await D.saveSettings(db, { cooldownMs });
  const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d');
  const jpg = () => new Promise((r) => c.toBlob(r, 'image/jpeg', 0.7));
  const ids = [];
  for (let i = 0; i < n; i++) {
    x.fillStyle = `hsl(${(i * 7) % 360} 60% 50%)`; x.fillRect(0, 0, 64, 48);
    ids.push(await D.saveMotionEvent(db, { motionPercent: 2 + (i % 5), motionAreaPx: 900, boxCount: 1, boxes: [{ x: 5, y: 5, width: 20, height: 30 }], frameSize: { w: 320, h: 240 },
      settings: { sensitivity: 50, minSizePct: 1, mode: 'running-average' } }, async () => ({ original: await jpg(), result: await jpg(), thumb: await jpg() })));
  }
  db.close(); return ids;
}, [n, cooldownMs]);

export async function openLibrary(page) { await page.click('#library-btn'); await page.locator('#library').waitFor({ state: 'visible' }); }
export async function closeDialogs(page) { for (const d of ['#alert', '#library', '#health']) if (await page.locator(`${d}[open]`).count()) await page.keyboard.press('Escape'); }
export async function startCamera(page) { await page.click('#ready-start'); }

// ---- debug (worker started with debug behaviour) ----
export const dbgSend = (page, msg) => page.evaluate((m) => window.__workers.at(-1).postMessage(m), msg);
export async function dbgStats(page) {
  await page.evaluate(() => { window.__stats = null; window.__workers.at(-1).postMessage({ type: 'debug-stats' }); });
  await page.waitForFunction(() => window.__stats, null, { timeout: 5000 });
  return page.evaluate(() => window.__stats);
}

// ---- axe ----
export async function axeRun(page, { context, rules, runOnly } = {}) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: AXE_PATH });
  return page.evaluate(async ([context, rules, runOnly]) => {
    const opts = { resultTypes: ['violations'] }; if (rules) opts.rules = rules; if (runOnly) opts.runOnly = runOnly;
    const r = await window.axe.run(context ? document.querySelector(context) : document, opts);
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 220)) }));
  }, [context ?? null, rules ?? null, runOnly ?? null]);
}
export const seriousOrCritical = (v) => v.filter((x) => x.impact === 'serious' || x.impact === 'critical');
export { mountQa };
