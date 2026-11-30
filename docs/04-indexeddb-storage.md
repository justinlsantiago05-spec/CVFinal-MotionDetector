# 04 — IndexedDB: Motion Events, Settings, History, Cooldown, and "Keep Newest 50"

> Topic owner: **storage agent**. Read with [06 (hangs & DevTools)](06-troubleshooting-hangs-devtools.md).

## 1. Why IndexedDB (not localStorage)

- It stores structured data **including `Blob`s** (JPEG snapshots) via the structured clone algorithm. localStorage is strings only, synchronous, and about 5 MB.
- It's asynchronous, transactional, indexed, and available in **both the page and Web Workers**.
- It's **same-origin**: data is tied to the exact origin (`https://your-site.netlify.app`). A deploy-preview URL or custom domain is a *different* origin with a separate, empty database.
- Private/incognito windows: "IndexedDB storage in browsers' privacy modes only lasts in-memory until the incognito session is closed." Tell users the library won't persist there.

## 2. Schema (version 1)

```
DB name: "motion-detector"   version: 1
┌──────────────┬─────────────────────────────────┬──────────────────────────────────────────────┐
│ object store │ key                             │ indexes                                      │
├──────────────┼─────────────────────────────────┼──────────────────────────────────────────────┤
│ events       │ keyPath "id", autoIncrement     │ "timestamp" (non-unique)                     │
│ settings     │ keyPath "key"                   │ —                                            │
│ history      │ keyPath "id", autoIncrement     │ "startedAt" (non-unique)                     │
└──────────────┴─────────────────────────────────┴──────────────────────────────────────────────┘
```

**events** record:
```js
{
  id: 17,                         // auto
  timestamp: 1764547200123,       // Date.now()  (ms since epoch; display with toLocaleString)
  motionPercent: 4.7,             // % of frame changed (countNonZero/(w·h)·100, or Σarea/(w·h)·100)
  motionAreaPx: 3610,             // Σ contour areas at processing resolution
  boxCount: 2,
  boxes: [{x, y, width, height}], // processing coords
  frameSize: { w: 320, h: 240 },  // to rescale boxes
  settings: { sensitivity: 50, minSizePct: 1 },   // what the sliders were at the time
  snapshot: Blob,                 // image/jpeg, ~640px wide, quality 0.7  (~30–80 KB)
  thumb: Blob                     // optional ~160px JPEG for the grid
}
```
**settings** records: `{ key: 'sensitivity', value: 50 }`, `{ key: 'minSizePct', value: 1 }`, `{ key: 'cooldownMs', value: 10000 }`, `{ key: 'lastEventAt', value: 1764547200123 }` (persists the cooldown across a refresh).

**history** records (one per camera session): `{ id, startedAt, endedAt, eventCount, avgFps }`. Prune these too, e.g. keep the last 200.

## 3. Opening with versions, upgrades, and blocked upgrades

From MDN "Using IndexedDB":
- `indexedDB.open(name, version)`: "The version of the database determines the database schema".
- `onupgradeneeded` fires when the DB is new or the requested version is higher. It "is the only place where you can alter the structure of the database": create and delete stores and indexes there.
- If another tab holds an older-version connection, "an `onblocked` event is fired until they are closed or reloaded".
- Every connection must handle `versionchange`: "We must close the database … If you don't do this then the upgrade won't happen until the user closes the tab."

```js
const DB_NAME = 'motion-detector', DB_VERSION = 1;

export function openDB({ timeoutMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    const timer = setTimeout(() => reject(new Error('IndexedDB open timed out (blocked by another tab?)')), timeoutMs);

    req.onupgradeneeded = (e) => {
      const db = req.result;
      const old = e.oldVersion;                        // 0 for a brand-new DB
      // Gate each step on BOTH ends (verified: oldVersion-only gates break when an intermediate version is opened)
      const step = (n) => old < n && n <= e.newVersion;
      if (step(1)) {
        const ev = db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
        ev.createIndex('timestamp', 'timestamp', { unique: false });
        db.createObjectStore('settings', { keyPath: 'key' });
        const h = db.createObjectStore('history', { keyPath: 'id', autoIncrement: true });
        h.createIndex('startedAt', 'startedAt', { unique: false });
      }
      // if (step(2)) { … future migrations, use req.transaction.objectStore(...) … }
    };
    req.onblocked = () => showBanner('Close other tabs of this app so the database can upgrade.');
    req.onerror = () => { clearTimeout(timer); reject(req.error); };
    req.onsuccess = () => {
      clearTimeout(timer);
      const db = req.result;
      db.onversionchange = () => { db.close(); showBanner('App updated in another tab — please reload.'); };
      db.onclose = () => showBanner('Database connection closed unexpectedly — reload.');  // e.g. cleared via DevTools
      resolve(db);
    };
  });
}
```
Migration rules: **never lower the version**, never edit a shipped `step(n)` block, and add `if (step(2))` blocks instead. Verified in `knowledge/indexeddb-expert/examples/01`.

## 4. Transactions — the rules that bite

- Modes: `readonly`, `readwrite`, and `versionchange` (upgrade only).
- A transaction **auto-commits** once it has no pending requests and control returns to the event loop. "If you make a transaction and return to the event loop without using it then the transaction will become inactive."
- ⇒ **Never `await` non-IndexedDB work** (`toBlob`, `fetch`, `setTimeout`, worker messages) in the middle of a transaction. Verified in Chromium: you get `InvalidStateError` ("transaction has finished") or `TransactionInactiveError`, and the write is lost. Prepare the Blob and record **first**, then open the transaction and issue all requests synchronously.
- Listen to `tx.oncomplete` (data is durable), `tx.onerror`, and `tx.onabort` (e.g. `QuotaExceededError`). Don't treat `request.onsuccess` as "saved". Wait for `complete`.
- Keep transactions short and scoped to the stores you touch.

Promise helper:
```js
const txDone = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error ?? new Error('Transaction aborted'));
});
```

## 5. Saving an event with cooldown + "keep newest 50" in ONE transaction

```js
const MAX_EVENTS = 50;

export async function saveMotionEvent(db, eventWithoutBlob, makeSnapshotBlob) {
  // 1) Cooldown check (in-memory fast path; persisted lastEventAt survives refresh)
  const now = Date.now();
  if (now - lastEventAt < cooldownMs) return null;
  lastEventAt = now;                                  // set BEFORE the async work → no double-save race

  // 2) Do all async non-IDB work FIRST
  const snapshot = await makeSnapshotBlob();          // canvas.toBlob(..., 'image/jpeg', 0.7)

  // 3) One readwrite transaction: add + persist cooldown + prune
  const tx = db.transaction(['events', 'settings'], 'readwrite');
  const events = tx.objectStore('events');
  const addReq = events.add({ ...eventWithoutBlob, timestamp: now, snapshot });
  tx.objectStore('settings').put({ key: 'lastEventAt', value: now });

  const countReq = events.count();
  countReq.onsuccess = () => {
    let excess = countReq.result - MAX_EVENTS;
    if (excess <= 0) return;
    // oldest first: ascending primary key (autoIncrement ids are monotonic → oldest = smallest id)
    events.openCursor().onsuccess = (e) => {
      const cur = e.target.result;
      if (cur && excess-- > 0) { cur.delete(); cur.continue(); }
    };
  };
  await txDone(tx);
  return addReq.result;                               // new id
}
```
Notes:
- Pruning by **primary key** (`openCursor()` on the store, ascending) is robust against clock changes. Pruning by the `timestamp` index works too: `events.index('timestamp').openCursor()`.
- With exactly one add per transaction, `excess` is usually 1. The loop also cleans up if older versions left more than 50.
- Doing add + prune in one transaction means a crash can never leave 51+ snapshots, and a failure rolls back both.
- **Cooldown** sits *before* encoding the JPEG, so motion during cooldown costs nothing. Typical value is 5–30 s, exposed in settings. Also require motion to persist for N frames (doc 01 §5) so one flicker doesn't spend the cooldown.
- **Storage math:** 50 × ~60 KB ≈ 3 MB (plus thumbnails ≈ 0.5 MB). This is tiny compared to quotas.

## 6. Reading the library (newest first) and displaying Blobs

```js
export async function listEvents(db) {
  const tx = db.transaction('events', 'readonly');
  const all = await new Promise((res, rej) => {
    const r = tx.objectStore('events').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return all.reverse();                                // ids ascending → newest first
}
// For only N newest without loading all: store.openCursor(null, 'prev') and stop after N.
```
Display with `img.src = URL.createObjectURL(event.thumb ?? event.snapshot)`. **Call `URL.revokeObjectURL(url)`** when the card is removed or the list re-renders. Otherwise every re-render leaks the image memory.

Delete one: `db.transaction('events','readwrite').objectStore('events').delete(id)`. Clear all: `.clear()`.
Export (optional): offer a download of the JPEG via an `<a download>` link to the object URL.

## 7. Settings

- Load on startup (`getAll` on `settings` → map). Fall back to defaults. Apply to sliders, then send to the worker.
- Save on slider **change/release** (debounced ~300 ms), not on every `input` event, to avoid hundreds of transactions.

## 8. Storage limits & eviction (MDN "Storage quotas and eviction criteria")

| Browser | Per-origin quota |
|---|---|
| Chrome / Chromium | up to **60 % of total disk** (best-effort and persistent) |
| Firefox | best-effort: min(10 % of disk, 10 GiB per site group); persistent: up to 50 % of disk (cap 8 TiB) |
| Safari 17+ / iOS 17+ (browser) | ~60 % of disk (≈15 % for WKWebView apps); older Safari: 1 GiB then prompts |

- Default is **best-effort**: under storage pressure the browser evicts whole origins, **least-recently-used first**. The 50-event cap keeps us tiny, so eviction is unlikely but possible.
- `navigator.storage.persist()` requests persistent storage. Firefox prompts; Chrome and Safari decide silently based on engagement. Persisted origins are skipped by eviction. Optional: call it after the first saved event.
- `navigator.storage.estimate()` returns `{ usage, quota }`. Show "Storage used: 3.1 MB" in the UI.
- Over quota, writes fail with **`QuotaExceededError`**, which surfaces as `tx.onabort` / `tx.error`. On that, prune harder (e.g. keep 20) and inform the user.

## 9. App-level "Reset data" button

```js
async function resetAllData(db) {
  db.close();                                          // our own open connection would block the delete!
  await new Promise((res, rej) => {
    const r = indexedDB.deleteDatabase('motion-detector');
    r.onsuccess = res; r.onerror = () => rej(r.error);
    r.onblocked = () => showBanner('Close other tabs of this app to finish resetting.');
  });
  location.reload();
}
```

## Sources
- MDN IndexedDB API: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- MDN Using IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- MDN IDBDatabase versionchange event: https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event
- MDN IDBOpenDBRequest blocked event: https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event
- MDN IDBObjectStore.openCursor / count / getAll: https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore
- MDN Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN StorageManager.persist / estimate: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager
- MDN URL.createObjectURL / revokeObjectURL: https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static
