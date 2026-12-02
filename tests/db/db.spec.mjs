// Real public/js/db.js (imported by a QA page served from the same origin) in real Chromium IndexedDB.
// Covered: keep-50, cooldown (single page and across two pages), refresh persistence, blocked upgrade,
// resetAllData blocked -> deleted, missing-Blob TypeError restores the cooldown.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, mountQa } from '../helpers/test.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DB_SRC = fs.readFileSync(path.join(ROOT, 'public/js/db.js'), 'utf8');
if (!/export const DB_VERSION = 1;/.test(DB_SRC)) throw new Error('db.js DB_VERSION is no longer 1: update the QA upgrade scenario (tests/db/db.spec.mjs) and the version expectations');
const DB_V2_SRC = DB_SRC.replace('export const DB_VERSION = 1;', 'export const DB_VERSION = 2;');

const DB_HTML = `<!doctype html><meta charset="utf-8"><title>qa db</title><canvas id="c" width="64" height="48"></canvas>
<script type="module">
import * as D from '/js/db.js';
window.D = D;
// small distinct JPEG blobs (the real camera.js is not involved in these tests)
window.blobs = (i = 0) => async () => {
  const c = document.getElementById('c'), x = c.getContext('2d');
  x.fillStyle = 'hsl(' + ((i * 7) % 360) + ' 60% 50%)'; x.fillRect(0, 0, 64, 48);
  const t = () => new Promise((r) => c.toBlob(r, 'image/jpeg', 0.7));
  return { original: await t(), result: await t(), thumb: await t() };
};
window.ev = (i) => ({ motionPercent: 2.5 + i, motionAreaPx: 1000 + i, boxCount: 1, boxes: [{ x: 1, y: 2, width: 3, height: 4 }],
  frameSize: { w: 320, h: 240 }, settings: { sensitivity: 50, minSizePct: 1, mode: 'running-average' }, evil: 'must-not-be-stored' });
window.open1 = (opts) => D.openDB(opts);
window.ready = true;
</script>`;

async function dbPage(ctx, baseURL) {
  await mountQa(ctx, { 'db.html': DB_HTML, 'db-v2.js': DB_V2_SRC });
  const page = await ctx.newPage();
  await page.goto(baseURL + '/__qa/db.html');
  await page.waitForFunction(() => window.ready === true);
  return page;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test.describe('db.js (real module)', () => {
  test('keep-50: 65 saves with cooldown 0 leave exactly 50, the newest, newest first; allowlist enforced', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    const r = await page.evaluate(async () => {
      const db = await D.openDB();
      await D.saveSettings(db, { cooldownMs: 0 });
      const ids = [];
      for (let i = 0; i < 65; i++) ids.push(await D.saveMotionEvent(db, ev(i), blobs(i)));
      const all = await D.listEvents(db, { limit: undefined });
      const count = await new Promise((res) => { const q = db.transaction('events').objectStore('events').count(); q.onsuccess = () => res(q.result); });
      const first = all[0];
      return { ids, listIds: all.map((e) => e.id), count, firstKeys: Object.keys(first).sort(), types: [first.result.type, first.thumb.type, first.original.type],
               default50: (await D.listEvents(db)).length, evil: 'evil' in first, motionPercent: first.motionPercent };
    });
    expect(r.ids.every((id) => Number.isInteger(id))).toBe(true);
    expect(r.count).toBe(50);
    expect(r.listIds).toEqual(Array.from({ length: 50 }, (_, k) => 65 - k));     // 65..16, newest first, the 15 oldest are gone
    expect(r.default50).toBe(50);
    expect(r.evil).toBe(false);
    expect(r.firstKeys).toEqual(['boxCount', 'boxes', 'frameSize', 'id', 'motionAreaPx', 'motionPercent', 'name', 'original', 'result', 'settings', 'thumb', 'timestamp']);
    expect(r.types).toEqual(['image/jpeg', 'image/jpeg', 'image/jpeg']);
    expect(r.motionPercent).toBe(2.5 + 64);
    await ctx.close();
  });

  test('keep-50 negative control: 50 saves leave 50, 51 leaves 50 (the oldest id 1 is the one dropped)', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    const r = await page.evaluate(async () => {
      const db = await D.openDB(); await D.saveSettings(db, { cooldownMs: 0 });
      for (let i = 0; i < 50; i++) await D.saveMotionEvent(db, ev(i), blobs(i));
      const at50 = (await D.listEvents(db, { limit: undefined })).map((e) => e.id);
      await D.saveMotionEvent(db, ev(50), blobs(50));
      const at51 = (await D.listEvents(db, { limit: undefined })).map((e) => e.id);
      return { first50: [at50.length, at50[at50.length - 1]], after51: [at51.length, at51[at51.length - 1], at51[0]] };
    });
    expect(r.first50).toEqual([50, 1]);
    expect(r.after51).toEqual([50, 2, 51]);
    await ctx.close();
  });

  test('cooldown (one page): second save inside the window returns null, after the window it saves; settings.lastEventAt persisted', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    const r = await page.evaluate(async () => {
      const db = await D.openDB();
      await D.saveSettings(db, { cooldownMs: 400 });
      const a = await D.saveMotionEvent(db, ev(0), blobs(0));
      const b = await D.saveMotionEvent(db, ev(1), blobs(1));
      await new Promise((r) => setTimeout(r, 450));
      const c = await D.saveMotionEvent(db, ev(2), blobs(2));
      const lastEventAt = await new Promise((res) => { const q = db.transaction('settings').objectStore('settings').get('lastEventAt'); q.onsuccess = () => res(q.result?.value); });
      return { a, b, c, count: (await D.listEvents(db, { limit: undefined })).length, lastEventAt, now: Date.now() };
    });
    expect(r.a).toBe(1);
    expect(r.b).toBeNull();
    expect(r.c).toBe(2);
    expect(r.count).toBe(2);
    expect(Math.abs(r.now - r.lastEventAt)).toBeLessThan(5000);
    await ctx.close();
  });

  test('cooldown across two pages of one context: page 2 is refused after page 1 saved (persisted lastEventAt)', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const p1 = await dbPage(ctx, baseURL), p2 = await dbPage(ctx, baseURL);
    await p1.evaluate(async () => { window.db = await D.openDB(); await D.saveSettings(db, { cooldownMs: 10000 }); });
    await p2.evaluate(async () => { window.db = await D.openDB(); });
    const a = await p1.evaluate(() => D.saveMotionEvent(db, ev(0), blobs(0)));
    const b = await p2.evaluate(() => D.saveMotionEvent(db, ev(1), blobs(1)));
    expect(a).toBe(1);
    expect(b).toBeNull();
    expect(await p2.evaluate(async () => (await D.listEvents(db, { limit: undefined })).length)).toBe(1);
    await ctx.close();
  });

  test('cooldown across two pages: stale local state cannot double-save (enforced inside the write transaction)', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const p1 = await dbPage(ctx, baseURL), p2 = await dbPage(ctx, baseURL);
    await p1.evaluate(async () => { window.db = await D.openDB(); await D.saveSettings(db, { cooldownMs: 1500 }); });
    await p2.evaluate(async () => { window.db = await D.openDB(); });
    // p2 saves first: p2's local lastEventAt = t0
    expect(await p2.evaluate(() => D.saveMotionEvent(db, ev(0), blobs(0)))).toBe(1);
    await sleep(1700);                                          // window elapsed for everybody
    expect(await p1.evaluate(() => D.saveMotionEvent(db, ev(1), blobs(1)))).toBe(2);   // p1 saves at t1
    // p2 still believes lastEventAt = t0 (> 1500 ms ago): its fast path passes, the in-tx check must refuse
    const b = await p2.evaluate(() => D.saveMotionEvent(db, ev(2), blobs(2)));
    expect(b, 'p2 must be refused by the persisted cooldown of p1').toBeNull();
    expect(await p1.evaluate(async () => (await D.listEvents(db, { limit: undefined })).map((e) => e.id))).toEqual([2, 1]);
    await ctx.close();
  });

  test('refresh persistence: events (Blobs intact), settings and history survive a reload', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    await page.evaluate(async () => {
      const db = await D.openDB();
      await D.saveSettings(db, { cooldownMs: 0, sensitivity: 77, minSizePct: 2.5, mode: 'mog2' });
      for (let i = 0; i < 3; i++) await D.saveMotionEvent(db, ev(i), blobs(i));
      await D.renameEvent(db, 2, 'Front door');
      const s = await D.startSession(db); await D.endSession(db, s, { eventCount: 3, avgFps: 11.5 });
      db.close();
    });
    await page.reload();
    await page.waitForFunction(() => window.ready === true);
    const r = await page.evaluate(async () => {
      const db = await D.openDB();
      const list = await D.listEvents(db, { limit: undefined });
      const ev1 = await D.getEvent(db, 1);
      const hist = await new Promise((res) => { const q = db.transaction('history').objectStore('history').getAll(); q.onsuccess = () => res(q.result); });
      return { ids: list.map((e) => e.id), names: list.map((e) => e.name), settings: await D.getSettings(db), blobSize: ev1.result.size, blobType: ev1.thumb.type,
               isBlob: ev1.original instanceof Blob, hist: hist.map((h) => ({ eventCount: h.eventCount, avgFps: h.avgFps, ended: typeof h.endedAt })) };
    });
    expect(r.ids).toEqual([3, 2, 1]);
    expect(r.names[1]).toBe('Front door');
    expect(r.names[0]).toMatch(/^Motion at \d\d:\d\d:\d\d$/);
    expect(r.settings).toMatchObject({ sensitivity: 77, minSizePct: 2.5, mode: 'mog2', cooldownMs: 0 });
    expect(r.blobSize).toBeGreaterThan(100);
    expect(r.blobType).toBe('image/jpeg');
    expect(r.isBlob).toBe(true);
    expect(r.hist).toEqual([{ eventCount: 3, avgFps: 11.5, ended: 'number' }]);
    await ctx.close();
  });

  test('cooldown survives a reload mid-window (persisted lastEventAt is respected)', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    await page.evaluate(async () => { const db = await D.openDB(); await D.saveSettings(db, { cooldownMs: 10000 }); await D.saveMotionEvent(db, ev(0), blobs(0)); db.close(); });
    await page.reload(); await page.waitForFunction(() => window.ready === true);
    const r = await page.evaluate(async () => { const db = await D.openDB(); return { again: await D.saveMotionEvent(db, ev(1), blobs(1)), count: (await D.listEvents(db)).length }; });
    expect(r).toEqual({ again: null, count: 1 });
    await ctx.close();
  });

  test('blocked upgrade: a second connection holds v1 and ignores versionchange -> onBlocked fires; open completes after it closes', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const holder = await dbPage(ctx, baseURL), upgrader = await dbPage(ctx, baseURL);
    // holder: raw v1 connection that never closes on versionchange (an old tab that ignores the event)
    await holder.evaluate(async () => {
      await (await D.openDB()).close();                            // creates the v1 schema through the real db.js
      window.held = await new Promise((res, rej) => { const q = indexedDB.open('motion-detector', 1); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      window.heldVersionChange = 0; window.held.onversionchange = () => { window.heldVersionChange++; };
    });
    // upgrader: the same db.js with DB_VERSION=2 (a future build)
    const outcome = upgrader.evaluate(async () => {
      const m = await import('/__qa/db-v2.js');
      let blocked = 0, opened = null;
      const p = m.openDB({ onBlocked: () => { blocked++; }, timeoutMs: 20000 }).then((db) => { opened = db.version; return db; });
      window.__blocked = () => blocked; window.__opened = () => opened; window.__p = p;
      return 'started';
    });
    expect(await outcome).toBe('started');
    await upgrader.waitForFunction(() => window.__blocked() >= 1, null, { timeout: 10_000 });
    expect(await upgrader.evaluate(() => window.__opened()), 'still blocked, not opened').toBeNull();
    expect(await holder.evaluate(() => window.heldVersionChange)).toBeGreaterThanOrEqual(1);
    await holder.evaluate(() => window.held.close());            // the old tab finally closes
    await upgrader.waitForFunction(() => window.__opened() === 2, null, { timeout: 10_000 });
    const stores = await upgrader.evaluate(async () => { const db = await window.__p; return [...db.objectStoreNames].sort(); });
    expect(stores).toEqual(['events', 'history', 'settings']);    // upgrade step 1 data model intact
    await ctx.close();
  });

  test('upgrade with a cooperative tab: real db.js v1 connection gets versionchange, closes itself and calls onVersionChange; no onBlocked', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const tab1 = await dbPage(ctx, baseURL), tab2 = await dbPage(ctx, baseURL);
    await tab1.evaluate(async () => { window.vc = 0; window.closed = 0; window.db = await D.openDB({ onVersionChange: () => { window.vc++; }, onClose: () => { window.closed++; } }); });
    const r = await tab2.evaluate(async () => {
      const m = await import('/__qa/db-v2.js');
      let blocked = 0; const db = await m.openDB({ onBlocked: () => { blocked++; }, timeoutMs: 15000 });
      return { version: db.version, blocked };
    });
    expect(r).toEqual({ version: 2, blocked: 0 });
    expect(await tab1.evaluate(() => window.vc)).toBe(1);
    // tab1's connection is closed: a transaction on it throws InvalidStateError
    expect(await tab1.evaluate(() => { try { db.transaction('events'); return 'no-throw'; } catch (e) { return e.name; } })).toBe('InvalidStateError');
    await ctx.close();
  });

  test('resetAllData: held connection in another tab -> "blocked" (NOT deleted yet); after that tab closes onComplete("deleted") fires and the DB is gone', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const a = await dbPage(ctx, baseURL), b = await dbPage(ctx, baseURL);
    await a.evaluate(async () => { window.db = await D.openDB(); await D.saveSettings(db, { cooldownMs: 0 }); await D.saveMotionEvent(db, ev(0), blobs(0)); });
    await b.evaluate(async () => {
      window.held = await new Promise((res, rej) => { const q = indexedDB.open('motion-detector', 1); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      window.held.onversionchange = () => {};                     // ignores the delete request
    });
    const outcome = await a.evaluate(async () => {
      window.completed = [];
      const res = await D.resetAllData(db, { onComplete: (r) => window.completed.push(r) });
      const still = (await indexedDB.databases()).some((d) => d.name === 'motion-detector');
      return { res, still, completed: [...window.completed] };
    });
    expect(outcome.res).toBe('blocked');
    expect(outcome.still, 'data must still exist while blocked').toBe(true);
    expect(outcome.completed).toEqual([]);
    await b.evaluate(() => window.held.close());
    await a.waitForFunction(() => window.completed.length === 1, null, { timeout: 10_000 });
    expect(await a.evaluate(() => window.completed)).toEqual(['deleted']);
    const after = await a.evaluate(async () => {
      const present = (await indexedDB.databases()).some((d) => d.name === 'motion-detector');
      const db = await D.openDB(); const n = (await D.listEvents(db, { limit: undefined })).length; db.close();
      return { present, n };
    });
    expect(after.n).toBe(0);                                      // re-created empty
    await ctx.close();
  });

  test('resetAllData with no other tab: resolves "deleted" at once and onComplete is not needed', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const a = await dbPage(ctx, baseURL);
    const r = await a.evaluate(async () => {
      const db = await D.openDB(); await D.saveSettings(db, { cooldownMs: 0 }); await D.saveMotionEvent(db, ev(0), blobs(0));
      const calls = []; const res = await D.resetAllData(db, { onComplete: (x) => calls.push(x) });
      await new Promise((r) => setTimeout(r, 200));
      return { res, calls, present: (await indexedDB.databases()).some((d) => d.name === 'motion-detector') };
    });
    expect(r).toEqual({ res: 'deleted', calls: [], present: false });
    await ctx.close();
  });

  test('missing Blob: makeBlobs without thumb / non-Blob result -> TypeError, nothing stored, cooldown restored (next valid save is not refused)', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    const r = await page.evaluate(async () => {
      const db = await D.openDB();                                 // default cooldown 10 s: a spent cooldown would make the 2nd save return null
      const errs = [];
      const bad = [async () => ({ result: (await blobs(0)()).result }),                 // no thumb
                   async () => ({ result: 'not a blob', thumb: (await blobs(0)()).thumb }),
                   async () => undefined];
      for (const mk of bad) { try { await D.saveMotionEvent(db, ev(0), mk); errs.push('no-throw'); } catch (e) { errs.push(e.name); } }
      const countAfterBad = (await D.listEvents(db, { limit: undefined })).length;
      const good = await D.saveMotionEvent(db, ev(1), blobs(1));
      const again = await D.saveMotionEvent(db, ev(2), blobs(2));  // control: the cooldown IS active after a real save
      return { errs, countAfterBad, good, again };
    });
    expect(r.errs).toEqual(['TypeError', 'TypeError', 'TypeError']);
    expect(r.countAfterBad).toBe(0);
    expect(r.good).toBe(1);
    expect(r.again).toBeNull();
    await ctx.close();
  });

  test('listEvents rejects an invalid limit with RangeError; limit 0 gives []', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    const r = await page.evaluate(async () => {
      const db = await D.openDB(); const out = {};
      for (const l of [-1, 1.5, 'x']) { try { await D.listEvents(db, { limit: l }); out[l] = 'no-throw'; } catch (e) { out[l] = e.name; } }
      out.zero = (await D.listEvents(db, { limit: 0 })).length; return out;
    });
    expect(r).toEqual({ '-1': 'RangeError', '1.5': 'RangeError', x: 'RangeError', zero: 0 });
    await ctx.close();
  });

  test('restoreEvent: same id and identical Blobs; unknown fields dropped; cooldown untouched; returns the id', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    const r = await page.evaluate(async () => {
      const db = await D.openDB(); await D.saveSettings(db, { cooldownMs: 0 });
      for (let i = 0; i < 3; i++) await D.saveMotionEvent(db, ev(i), blobs(i));
      const rec = await D.getEvent(db, 2);
      const bytes = async (b) => Array.from(new Uint8Array(await b.arrayBuffer())).join(',');
      const lastBefore = await new Promise((res) => { const q = db.transaction('settings').objectStore('settings').get('lastEventAt'); q.onsuccess = () => res(q.result?.value); });
      await D.deleteEvent(db, 2);
      const gone = (await D.listEvents(db, { limit: undefined })).map((e) => e.id);
      const out = await D.restoreEvent(db, { ...rec, evil: 'x', alsoEvil: { a: 1 } });
      const back = await D.getEvent(db, 2);
      const lastAfter = await new Promise((res) => { const q = db.transaction('settings').objectStore('settings').get('lastEventAt'); q.onsuccess = () => res(q.result?.value); });
      return { gone, out, ids: (await D.listEvents(db, { limit: undefined })).map((e) => e.id), keysSame: Object.keys(back).sort().join() === Object.keys(rec).sort().join(),
               evil: 'evil' in back || 'alsoEvil' in back,
               bytes: [await bytes(rec.result) === await bytes(back.result), await bytes(rec.thumb) === await bytes(back.thumb), await bytes(rec.original) === await bytes(back.original)],
               types: [back.result.type, back.thumb.type, back.original.type], name: [rec.name, back.name], ts: [rec.timestamp, back.timestamp], lastBefore, lastAfter };
    });
    expect(r.gone).toEqual([3, 1]);
    expect(r.out).toBe(2);
    expect(r.ids, 'restored under its own id, newest-first order by id').toEqual([3, 2, 1]);
    expect(r.keysSame).toBe(true);
    expect(r.evil, 'unknown fields are dropped').toBe(false);
    expect(r.bytes).toEqual([true, true, true]);
    expect(r.types).toEqual(['image/jpeg', 'image/jpeg', 'image/jpeg']);
    expect(r.name[1]).toBe(r.name[0]); expect(r.ts[1]).toBe(r.ts[0]);
    expect(r.lastAfter, 'restoring does not touch the cooldown').toBe(r.lastBefore);
    await ctx.close();
  });

  test('restoreEvent: restoring past 50 still leaves exactly 50 (the oldest ids are pruned, the restored one stays)', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    const r = await page.evaluate(async () => {
      const db = await D.openDB(); await D.saveSettings(db, { cooldownMs: 0 });
      for (let i = 0; i < 50; i++) await D.saveMotionEvent(db, ev(i), blobs(i));      // ids 1..50
      const rec = await D.getEvent(db, 50);
      await D.deleteEvent(db, 50);                                                    // 49 left
      await D.saveMotionEvent(db, ev(50), blobs(50));                                 // id 51 -> 50 left
      await D.restoreEvent(db, rec);                                                  // 51 records -> must prune to 50
      const ids = (await D.listEvents(db, { limit: undefined })).map((e) => e.id);
      const count = await new Promise((res) => { const q = db.transaction('events').objectStore('events').count(); q.onsuccess = () => res(q.result); });
      return { ids, count };
    });
    expect(r.count).toBe(50);
    expect(r.ids.length).toBe(50);
    expect(r.ids.slice(0, 2)).toEqual([51, 50]);
    expect(r.ids.at(-1), 'the oldest (id 1) was pruned').toBe(2);
    await ctx.close();
  });

  test('restoreEvent: a bad record gives TypeError and stores nothing (null, no Blobs, non-Blob result/thumb, no id)', async ({ browser, baseURL, egress }) => {
    const ctx = await browser.newContext(); await egress.install(ctx);
    const page = await dbPage(ctx, baseURL);
    const r = await page.evaluate(async () => {
      const db = await D.openDB(); await D.saveSettings(db, { cooldownMs: 0 });
      await D.saveMotionEvent(db, ev(0), blobs(0));
      const good = await D.getEvent(db, 1);
      await D.deleteEvent(db, 1);
      const control = await D.restoreEvent(db, good);                                   // control: a valid record IS accepted, so the TypeErrors below are not just 'not a function'
      const cases = { null: null, empty: {}, noBlobs: { id: 9, timestamp: 1 }, resultString: { ...good, id: 9, result: 'x' }, thumbString: { ...good, id: 9, thumb: 'x' },
                      noThumb: { ...good, id: 9, thumb: undefined }, noId: { ...good, id: undefined } };
      const out = {};
      for (const [k, v] of Object.entries(cases)) { try { await D.restoreEvent(db, v); out[k] = 'no-throw'; } catch (e) { out[k] = e.name; } }
      return { control, out, ids: (await D.listEvents(db, { limit: undefined })).map((e) => e.id) };
    });
    expect(r.control).toBe(1);
    expect(r.out).toEqual({ null: 'TypeError', empty: 'TypeError', noBlobs: 'TypeError', resultString: 'TypeError', thumbString: 'TypeError', noThumb: 'TypeError', noId: 'TypeError' });
    expect(r.ids).toEqual([1]);
    await ctx.close();
  });
});
