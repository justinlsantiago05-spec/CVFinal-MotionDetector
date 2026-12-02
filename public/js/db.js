// db.js - IndexedDB persistence for Motion Detector (owner: indexeddb-expert).
// DB "motion-detector" v1: events, settings, history. See docs/04-indexeddb-storage.md.
// Rules: schema only in onupgradeneeded (gated by step(n)); never await non-IDB work inside a
// transaction (makeBlobs() is awaited BEFORE the tx); data is saved only on tx.oncomplete.

export const DB_NAME = 'motion-detector';
export const DB_VERSION = 1;
export const MAX_EVENTS = 50;
export const QUOTA_PRUNE_TO = 20;
export const MAX_HISTORY = 200;
export const MAX_NAME_LENGTH = 60;
export const OPEN_TIMEOUT_MS = 8000;

export const DEFAULT_SETTINGS = Object.freeze({
  sensitivity: 50, minSizePct: 1, mode: 'running-average', cooldownMs: 10000,
});

/** Typed errors so the UI can branch on `err.name`. */
export class DBOpenTimeout extends Error {
  constructor(msg = 'IndexedDB open timed out (blocked by another tab?)') { super(msg); this.name = 'DBOpenTimeout'; }
}
/** Thrown when a save still hits the quota after pruning to QUOTA_PRUNE_TO. */
export class StorageFullError extends Error {
  constructor(msg = 'Storage is full', cause) { super(msg); this.name = 'StorageFullError'; this.cause = cause; }
}

// ---------- small promise helpers ----------
const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const txDone = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error ?? new Error('Transaction aborted'));
});
const isQuota = (e) => e?.name === 'QuotaExceededError';

// ---------- open ----------
/**
 * Open (and create/upgrade) the database.
 * @param {{onBlocked?:Function, onVersionChange?:Function, onClose?:Function, timeoutMs?:number}} [opts]
 * @returns {Promise<IDBDatabase>}
 */
export function openDB({ onBlocked, onVersionChange, onClose, timeoutMs = OPEN_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new DBOpenTimeout());
    }, timeoutMs);

    req.onupgradeneeded = (e) => {
      const db = req.result;
      const step = (n) => e.oldVersion < n && n <= e.newVersion;   // gate BOTH ends (verified)
      if (step(1)) {
        const ev = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
        ev.createIndex('timestamp', 'timestamp', { unique: false });
        db.createObjectStore('settings', { keyPath: 'key' });
        const h = db.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
        h.createIndex('startedAt', 'startedAt', { unique: false });
      }
      // if (step(2)) { ... use req.transaction.objectStore(...) ... }  (never edit shipped steps)
    };
    req.onblocked = (e) => { try { onBlocked?.(e); } catch { /* UI callback must not break open */ } };
    req.onerror = () => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      reject(req.error);
    };
    req.onsuccess = () => {
      clearTimeout(timer);
      const db = req.result;
      if (settled) { db.close(); return; }          // timed out earlier: don't leak the connection
      settled = true;
      db.onversionchange = () => {                   // another tab wants to upgrade/delete: let it
        db.close();
        stateByDb.delete(db);
        try { onVersionChange?.(); } catch { /* ignore */ }
      };
      db.onclose = () => { stateByDb.delete(db); try { onClose?.(); } catch { /* ignore */ } };
      resolve(db);
    };
  });
}

// ---------- settings ----------
const SETTING_VALIDATORS = {
  sensitivity: (v) => { const n = Number(v); return Number.isFinite(n) && n >= 1 && n <= 100 ? n : undefined; },
  minSizePct: (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0.1 && n <= 10 ? n : undefined; },
  mode: (v) => (v === 'running-average' || v === 'mog2' ? v : undefined),
  cooldownMs: (v) => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined; },
};
/** Coerce a settings value; returns undefined when the key is unknown or the value is invalid. */
function cleanSetting(key, value) {
  return Object.hasOwn(DEFAULT_SETTINGS, key) ? SETTING_VALIDATORS[key](value) : undefined;
}

/**
 * Defaults merged with stored values (invalid stored values are ignored).
 * @returns {Promise<{sensitivity:number,minSizePct:number,mode:string,cooldownMs:number}>}
 */
export async function getSettings(db) {
  const rows = await reqP(db.transaction('settings', 'readonly').objectStore('settings').getAll());
  const out = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    const v = cleanSetting(key, value);
    if (v !== undefined) out[key] = v;
  }
  return out;
}

/**
 * Merge `partial` into stored settings. Silent no-ops: unknown keys, undefined values and
 * invalid values (out of range, wrong type) are dropped, not thrown. Numeric strings are coerced.
 * Resolves with the merged settings.
 */
export async function saveSettings(db, partial = {}) {
  const tx = db.transaction('settings', 'readwrite');
  const store = tx.objectStore('settings');
  const accepted = {};
  for (const [key, value] of Object.entries(partial ?? {})) {
    const v = cleanSetting(key, value);
    if (v === undefined) continue;
    accepted[key] = v;
    store.put({ key, value: v });
  }
  await txDone(tx);
  const st = stateByDb.get(db);
  if (st && 'cooldownMs' in accepted) st.cooldownMs = accepted.cooldownMs;
  return getSettings(db);
}

// ---------- cooldown state (per connection; persisted as settings.lastEventAt) ----------
const stateByDb = new WeakMap();
function cooldownState(db) {
  let st = stateByDb.get(db);
  if (!st) {
    st = { lastEventAt: 0, cooldownMs: DEFAULT_SETTINGS.cooldownMs, ready: null };
    st.ready = (async () => {
      const tx = db.transaction('settings', 'readonly');
      const s = tx.objectStore('settings');
      const [last, cd] = await Promise.all([reqP(s.get('lastEventAt')), reqP(s.get('cooldownMs'))]);
      st.lastEventAt = Number(last?.value) || 0;
      if (Number.isFinite(cd?.value)) st.cooldownMs = cd.value;
    })();
    stateByDb.set(db, st);
  }
  return st;
}

// ---------- events ----------
const pad2 = (n) => String(n).padStart(2, '0');
/** "Motion at HH:MM:SS" in local time. */
export function defaultEventName(ts = Date.now()) {
  const d = new Date(ts);
  return `Motion at ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/** Delete oldest events (ascending primary key) until at most `keep` remain. Runs inside `tx`. */
function pruneInTx(events, keep) {
  events.count().onsuccess = (e) => {
    let excess = e.target.result - keep;
    if (excess <= 0) return;
    events.openCursor().onsuccess = (ev) => {
      const cur = ev.target.result;
      if (cur && excess-- > 0) { cur.delete(); cur.continue(); }
    };
  };
}

/**
 * One readwrite tx. The cross-tab cooldown is enforced HERE, inside the tx: read the persisted
 * lastEventAt/cooldownMs first, then (in the callback, no awaits) add + put + prune, or skip.
 * Resolves {id} when written, {skippedAt} when another tab saved within the cooldown. Only
 * resolves after tx.oncomplete.
 */
function writeEvent(db, record, now, keep, fallbackCooldownMs) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['events', 'settings'], 'readwrite');
    const events = tx.objectStore('events');
    const settings = tx.objectStore('settings');
    let last, cd, pending = 2, outcome, failure;
    const decide = () => {
      if (--pending) return;
      try {
        const lastAt = Number(last?.value) || 0;
        const cooldownMs = Number.isFinite(cd?.value) ? cd.value : fallbackCooldownMs;
        if (now - lastAt < cooldownMs) { outcome = { skippedAt: lastAt, cooldownMs }; return; }
        const addReq = events.add(record);
        addReq.onsuccess = () => { outcome = { id: addReq.result }; };
        settings.put({ key: 'lastEventAt', value: now });
        pruneInTx(events, keep);
      } catch (e) {                 // e.g. DataCloneError: roll back everything, surface the error
        failure = e;
        try { tx.abort(); } catch { /* already finished */ }
      }
    };
    const g1 = settings.get('lastEventAt'); g1.onsuccess = () => { last = g1.result; decide(); };
    const g2 = settings.get('cooldownMs'); g2.onsuccess = () => { cd = g2.result; decide(); };
    tx.oncomplete = () => resolve(outcome);
    tx.onerror = (e) => { failure ??= e.target?.error ?? tx.error; };
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Transaction aborted'));
  });
}

/** Build the stored record from an allowlist (nothing else from the caller is stored). */
function buildRecord(event, blobs, ts) {
  const name = typeof event?.name === 'string' && event.name.trim()
    ? event.name.trim().slice(0, MAX_NAME_LENGTH) : defaultEventName(ts);
  return {
    timestamp: ts, name,
    motionPercent: event?.motionPercent, motionAreaPx: event?.motionAreaPx, boxCount: event?.boxCount,
    boxes: event?.boxes, frameSize: event?.frameSize, settings: event?.settings,
    original: blobs.original instanceof Blob ? blobs.original : undefined, result: blobs.result, thumb: blobs.thumb,
  };
}

/**
 * Save a motion event. Returns the new id, or null when inside the cooldown (this tab's or,
 * checked again inside the write tx, another tab's).
 * Stored fields are an allowlist: timestamp, name, motionPercent, motionAreaPx, boxCount, boxes,
 * frameSize, settings, original, result, thumb. Anything else on `event` is ignored.
 * @param {IDBDatabase} db
 * @param {object} event
 * @param {() => Promise<{original?:Blob,result:Blob,thumb:Blob}>} makeBlobs  awaited BEFORE the tx.
 *   Must give Blobs for `result` and `thumb`, otherwise TypeError (cooldown restored).
 * @param {{onQuotaPruned?:(info:{keep:number})=>void}} [opts]  called if quota forced a prune to 20
 * @returns {Promise<number|null>}
 */
export async function saveMotionEvent(db, event, makeBlobs, { onQuotaPruned } = {}) {
  const st = cooldownState(db);
  await st.ready;                                   // one-time load of persisted lastEventAt/cooldownMs
  const now = Date.now();
  if (now - st.lastEventAt < st.cooldownMs) return null;   // 1. cooldown FIRST (fast path)
  const previous = st.lastEventAt;
  st.lastEventAt = now;                             // 2. set immediately: no double-save race
  try {
    const b = (await makeBlobs()) ?? {};            // 3. async non-IDB work BEFORE the tx
    if (!(b.result instanceof Blob) || !(b.thumb instanceof Blob)) {
      throw new TypeError('makeBlobs must resolve {original, result, thumb} with Blob result and thumb');
    }
    const record = buildRecord(event, b, event?.timestamp ?? now);
    let out;
    try {
      out = await writeEvent(db, record, now, MAX_EVENTS, st.cooldownMs);     // 4. one tx
    } catch (e) {
      if (!isQuota(e)) throw e;
      // Quota: prune to 20 (own tx), tell the UI, retry once.
      const ptx = db.transaction('events', 'readwrite');
      pruneInTx(ptx.objectStore('events'), QUOTA_PRUNE_TO);
      await txDone(ptx);
      try { onQuotaPruned?.({ keep: QUOTA_PRUNE_TO }); } catch { /* ignore */ }
      try {
        out = await writeEvent(db, record, now, MAX_EVENTS, st.cooldownMs);
      } catch (e2) {
        if (isQuota(e2)) throw new StorageFullError('Storage is full even after removing older events', e2);
        throw e2;
      }
    }
    if (out.skippedAt !== undefined) {              // another tab saved inside the cooldown
      st.lastEventAt = out.skippedAt;
      st.cooldownMs = out.cooldownMs;
      return null;
    }
    return out.id;
  } catch (e) {
    st.lastEventAt = previous;                      // failed save must not spend the cooldown
    throw e;
  }
}

/**
 * Undo a delete: put the full record back with its ORIGINAL id (allowlisted fields only), prune to 50 in
 * the same tx. Does not touch the cooldown or lastEventAt. `result` and `thumb` must be Blobs and
 * `id` a positive integer, otherwise TypeError. Resolves with the id on tx.oncomplete.
 * Note: if 50 newer events exist, the restored (oldest) record is pruned straight away.
 * @param {IDBDatabase} db
 * @param {object} record  a record previously returned by getEvent/listEvents
 * @returns {Promise<number>}
 */
export async function restoreEvent(db, record) {
  if (!record || typeof record !== 'object') throw new TypeError('restoreEvent needs a record object');
  if (!Number.isInteger(record.id) || record.id < 1) throw new TypeError('record.id must be a positive integer');
  if (!(record.result instanceof Blob) || !(record.thumb instanceof Blob)) {
    throw new TypeError('record.result and record.thumb must be Blobs');
  }
  const ts = Number.isFinite(record.timestamp) ? record.timestamp : Date.now();
  const rec = { id: record.id, ...buildRecord(record, record, ts) };
  const tx = db.transaction('events', 'readwrite');
  const events = tx.objectStore('events');
  events.put(rec);
  pruneInTx(events, MAX_EVENTS);
  await txDone(tx);
  return rec.id;
}

/**
 * Newest first. `limit`: non-negative integer, or omit (undefined) for all events.
 * Default (no options) is MAX_EVENTS. Invalid limits throw RangeError; limit 0 gives [].
 */
export function listEvents(db, { limit = MAX_EVENTS } = {}) {
  return new Promise((resolve, reject) => {
    if (limit === null) limit = undefined;
    if (limit !== undefined && !(Number.isInteger(limit) && limit >= 0)) {
      return reject(new RangeError('limit must be a non-negative integer or undefined'));
    }
    if (limit === 0) return resolve([]);
    const out = [];
    const tx = db.transaction('events', 'readonly');
    // Primary key descending = newest insertion first (robust to clock changes).
    const r = tx.objectStore('events').openCursor(null, 'prev');
    r.onsuccess = () => {
      const cur = r.result;
      if (!cur) return;
      out.push(cur.value);
      if (limit !== undefined && out.length >= limit) return;
      cur.continue();
    };
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('aborted'));
  });
}

/** @returns {Promise<object|undefined>} */
export function getEvent(db, id) {
  return reqP(db.transaction('events', 'readonly').objectStore('events').get(id));
}

/** Delete one event. Silent no-op if the id doesn't exist. */
export async function deleteEvent(db, id) {
  const tx = db.transaction('events', 'readwrite');
  tx.objectStore('events').delete(id);
  await txDone(tx);
}

/** Delete many events in ONE readwrite transaction (e.g. flushing deferred Undo deletes). Missing ids are ignored. */
export async function deleteEvents(db, ids) {
  const list = [...(ids ?? [])];
  if (!list.length) return;
  const tx = db.transaction('events', 'readwrite');
  const store = tx.objectStore('events');
  for (const id of list) store.delete(id);
  await txDone(tx);
}

export async function clearEvents(db) {
  const tx = db.transaction('events', 'readwrite');
  tx.objectStore('events').clear();
  await txDone(tx);
}

/** Rename: trim, non-empty, max 60 chars. Returns the updated record. */
export async function renameEvent(db, id, name) {
  const clean = typeof name === 'string' ? name.trim().slice(0, MAX_NAME_LENGTH).trim() : '';
  if (!clean) throw new RangeError('Event name must not be empty');
  const tx = db.transaction('events', 'readwrite');
  const store = tx.objectStore('events');
  let updated = null;
  store.get(id).onsuccess = (e) => {
    const rec = e.target.result;
    if (!rec) { tx.abort(); return; }
    rec.name = clean;
    updated = rec;
    store.put(rec);
  };
  try { await txDone(tx); } catch (e) {
    if (!updated) throw new Error(`Event ${id} not found`);
    throw e;
  }
  return updated;
}

// ---------- history (one row per camera session) ----------
/** @returns {Promise<number>} new session id */
export async function startSession(db) {
  const tx = db.transaction('history', 'readwrite');
  const store = tx.objectStore('history');
  const addReq = store.add({ startedAt: Date.now(), endedAt: null, eventCount: 0, avgFps: 0 });
  pruneInTx(store, MAX_HISTORY);
  await txDone(tx);
  return addReq.result;
}

/** Merge stats and set endedAt. Silent no-op if the session id doesn't exist.
 * @param {{eventCount?:number, avgFps?:number}} [stats] */
export async function endSession(db, id, stats = {}) {
  const tx = db.transaction('history', 'readwrite');
  const store = tx.objectStore('history');
  store.get(id).onsuccess = (e) => {
    const rec = e.target.result;
    if (!rec) return;
    store.put({ ...rec, ...stats, endedAt: Date.now() });
  };
  await txDone(tx);
}

// ---------- storage / reset ----------
/** @returns {Promise<{usage:number, quota:number}|null>} */
export async function estimateStorage() {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return { usage, quota };
  } catch { return null; }
}

/**
 * Close our connection, then delete the database.
 * Resolves 'deleted', or 'blocked' if another tab still holds a connection. 'blocked' means NOT YET
 * DELETED: the delete stays queued and completes when that tab closes. In that case `onComplete`
 * is called once with 'deleted' or 'error' when the queued delete finishes. The caller reloads
 * only after 'deleted' (or onComplete('deleted')).
 * @param {IDBDatabase} db
 * @param {{onComplete?:(r:'deleted'|'error')=>void}} [opts]
 * @returns {Promise<'deleted'|'blocked'>}
 */
export function resetAllData(db, { onComplete } = {}) {
  try { db?.close(); } catch { /* already closed */ }
  if (db) stateByDb.delete(db);
  return new Promise((resolve, reject) => {
    let blocked = false;
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = () => { if (blocked) { try { onComplete?.('deleted'); } catch { /* ignore */ } } else resolve('deleted'); };
    r.onerror = () => { if (blocked) { try { onComplete?.('error'); } catch { /* ignore */ } } else reject(r.error); };
    r.onblocked = () => { blocked = true; resolve('blocked'); };
  });
}
