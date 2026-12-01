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
/** @returns {Promise<{sensitivity:number,minSizePct:number,mode:string,cooldownMs:number}>} */
export async function getSettings(db) {
  const rows = await reqP(db.transaction('settings', 'readonly').objectStore('settings').getAll());
  const out = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) if (key in DEFAULT_SETTINGS) out[key] = value;
  return out;
}

/** Merge `partial` into stored settings (only known keys). Resolves with the merged settings. */
export async function saveSettings(db, partial = {}) {
  const tx = db.transaction('settings', 'readwrite');
  const store = tx.objectStore('settings');
  for (const [key, value] of Object.entries(partial)) {
    if (key in DEFAULT_SETTINGS && value !== undefined) store.put({ key, value });
  }
  await txDone(tx);
  const st = stateByDb.get(db);
  if (st && 'cooldownMs' in partial && Number.isFinite(partial.cooldownMs)) st.cooldownMs = partial.cooldownMs;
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

/** One readwrite tx: add + persist lastEventAt + prune. Resolves with the new id on oncomplete. */
async function writeEvent(db, record, now, keep) {
  const tx = db.transaction(['events', 'settings'], 'readwrite');
  const done = txDone(tx);
  let addReq;
  try {
    const events = tx.objectStore('events');
    addReq = events.add(record);
    tx.objectStore('settings').put({ key: 'lastEventAt', value: now });
    pruneInTx(events, keep);
  } catch (e) {                       // e.g. DataCloneError: roll back, never leave a partial write
    try { tx.abort(); } catch { /* already finished */ }
    done.catch(() => {});
    throw e;
  }
  await done;
  return addReq.result;
}

/**
 * Save a motion event. Returns the new id, or null when inside the cooldown.
 * @param {IDBDatabase} db
 * @param {object} event  {motionPercent, motionAreaPx, boxCount, boxes, frameSize, settings, name?, timestamp?}
 * @param {() => Promise<{original:Blob,result:Blob,thumb:Blob}>} makeBlobs  awaited BEFORE the tx
 * @param {{onQuotaPruned?:(info:{keep:number})=>void}} [opts]  called if quota forced a prune to 20
 * @returns {Promise<number|null>}
 */
export async function saveMotionEvent(db, event, makeBlobs, { onQuotaPruned } = {}) {
  const st = cooldownState(db);
  await st.ready;                                   // one-time load of persisted lastEventAt/cooldownMs
  const now = Date.now();
  if (now - st.lastEventAt < st.cooldownMs) return null;   // 1. cooldown FIRST
  const previous = st.lastEventAt;
  st.lastEventAt = now;                             // 2. set immediately: no double-save race
  try {
    const blobs = await makeBlobs();                // 3. async non-IDB work BEFORE the tx
    const b = blobs instanceof Blob ? { result: blobs } : (blobs ?? {});
    const ts = event?.timestamp ?? now;
    const record = {
      ...event,
      timestamp: ts,
      name: typeof event?.name === 'string' && event.name.trim() ? event.name.trim().slice(0, MAX_NAME_LENGTH) : defaultEventName(ts),
      original: b.original, result: b.result, thumb: b.thumb,
    };
    try {
      return await writeEvent(db, record, now, MAX_EVENTS);          // 4. one tx, resolve on complete
    } catch (e) {
      if (!isQuota(e)) throw e;
      // Quota: prune to 20 (own tx), tell the UI, retry once.
      const ptx = db.transaction('events', 'readwrite');
      pruneInTx(ptx.objectStore('events'), QUOTA_PRUNE_TO);
      await txDone(ptx);
      try { onQuotaPruned?.({ keep: QUOTA_PRUNE_TO }); } catch { /* ignore */ }
      try {
        return await writeEvent(db, record, now, MAX_EVENTS);
      } catch (e2) {
        if (isQuota(e2)) throw new StorageFullError('Storage is full even after removing older events', e2);
        throw e2;
      }
    }
  } catch (e) {
    st.lastEventAt = previous;                      // failed save must not spend the cooldown
    throw e;
  }
}

/** Newest first. `limit` null/undefined = all. */
export function listEvents(db, { limit = MAX_EVENTS } = {}) {
  return new Promise((resolve, reject) => {
    const out = [];
    const tx = db.transaction('events', 'readonly');
    // Primary key descending = newest insertion first (robust to clock changes).
    const r = tx.objectStore('events').openCursor(null, 'prev');
    r.onsuccess = () => {
      const cur = r.result;
      if (!cur || (limit != null && out.length >= limit)) return;
      out.push(cur.value);
      if (limit != null && out.length >= limit) return;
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

export async function deleteEvent(db, id) {
  const tx = db.transaction('events', 'readwrite');
  tx.objectStore('events').delete(id);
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

/** @param {{eventCount?:number, avgFps?:number}} [stats] */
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
 * Resolves 'deleted', or 'blocked' if another tab still holds a connection (the delete stays
 * queued and completes when that tab closes). Caller reloads the page after 'deleted'.
 * @returns {Promise<'deleted'|'blocked'>}
 */
export function resetAllData(db) {
  try { db?.close(); } catch { /* already closed */ }
  if (db) stateByDb.delete(db);
  return new Promise((resolve, reject) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = () => resolve('deleted');
    r.onerror = () => reject(r.error);
    r.onblocked = () => resolve('blocked');
  });
}
