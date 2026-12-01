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

**events** record (implemented in `public/js/db.js`):
```js
{
  id: 17,                         // auto
  timestamp: 1764547200123,       // Date.now()  (ms since epoch; display with toLocaleString)
  name: "Motion at 14:03:22",     // default is local time HH:MM:SS; user-renamable (renameEvent: trimmed, 1-60 chars)
  motionPercent: 4.7,             // % of frame changed
  motionAreaPx: 3610,             // sum of contour areas at processing resolution
  boxCount: 2,
  boxes: [{x, y, width, height}], // processing coords
  frameSize: { w: 320, h: 240 },  // to rescale boxes
  settings: { sensitivity: 50, minSizePct: 1 },   // what the sliders were at the time
  original: Blob,                 // image/jpeg, the frame without boxes
  result: Blob,                   // image/jpeg, ~640px wide, quality 0.7, with boxes drawn
  thumb: Blob                     // image/jpeg, ~160px, used by the grid
}
```
(There is no `snapshot` field any more: `result` is the annotated snapshot. All fields beyond `id`, `timestamp`, `name` and the three Blobs are whatever the caller passes in `event`.)

**settings** records: `{ key: 'sensitivity', value: 50 }`, `{ key: 'minSizePct', value: 1 }`, `{ key: 'cooldownMs', value: 10000 }`, `{ key: 'lastEventAt', value: 1764547200123 }` (persists the cooldown across a refresh). `getSettings` merges stored rows over the defaults `{sensitivity:50, minSizePct:1, mode:'running-average', cooldownMs:10000}`; `saveSettings(db, partial)` merges.

**history** records (one per camera session): `{ id, startedAt, endedAt, eventCount, avgFps }`. Prune these too, e.g. keep the last 200.

## 3. Opening with versions, upgrades, and blocked upgrades

From MDN "Using IndexedDB":
- `indexedDB.open(name, version)`: "The version of the database determines the database schema".
- `onupgradeneeded` fires when the DB is new or the requested version is higher. It "is the only place where you can alter the structure of the database": create and delete stores and indexes there.
- If another tab holds an older-version connection, "an `onblocked` event is fired until they are closed or reloaded".
- Every connection must handle `versionchange`: "We must close the database … If you don't do this then the upgrade won't happen until the user closes the tab."

`openDB({ onBlocked, onVersionChange, onClose, timeoutMs = 8000 } = {})` (implemented in `db.js`):
- All callbacks are optional, so the UI can show "Close other tabs".
- `onupgradeneeded` creates the three stores, gated by `step(n) = old < n && n <= new`.
- `onBlocked` is the open request's `blocked` event.
- On `versionchange` the connection is closed, then `onVersionChange()` is called.
- `onClose` is wired to `db.onclose` (for example, the DB was cleared in DevTools).
- An 8 s timeout rejects with `DBOpenTimeout` (`err.name`). If the open succeeds late, that connection is closed so it can't leak and block later upgrades.
- Verified in Chromium: a two-tab upgrade fires `versionchange` and the old connection closes, with no `blocked`. A stubborn connection fires `blocked`, and the open ends in `DBOpenTimeout`.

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

`saveMotionEvent(db, event, makeBlobs, {onQuotaPruned}?) -> id | null`:
1. **Cooldown first.** `lastEventAt` and `cooldownMs` (default 10 000) are loaded once per connection from `settings`, then kept in memory. If `now - lastEventAt < cooldownMs`, return `null`.
2. **Set `lastEventAt = now` immediately**, so two concurrent calls can't both save.
3. `await makeBlobs()` gives `{original, result, thumb}`. This happens **before** any transaction. If it throws, or the write fails, `lastEventAt` is restored so the next motion can save.
4. **One readwrite tx** over `['events','settings']`: `events.add(record)`, `settings.put({key:'lastEventAt'})`, `events.count()`, then delete the oldest by ascending primary key down to **50**.
5. Resolve on `tx.oncomplete` with the new id. If `add` throws synchronously (for example `DataCloneError`), the tx is aborted and the error is rethrown. Nothing is written or pruned.
6. **`QuotaExceededError`:** prune to **20** in its own tx, call `onQuotaPruned({keep:20})` so the UI can say "Storage is full, so older events were removed", then retry once. If it fails again the error is `StorageFullError`.

Notes:
- Pruning (and `listEvents`) by **primary key** (`openCursor()` on the store, ascending) is robust against clock changes. Pruning by the `timestamp` index works too: `events.index('timestamp').openCursor()`.
- With exactly one add per transaction, `excess` is usually 1. The loop also cleans up if older versions left more than 50.
- Doing add + prune in one transaction means a crash can never leave 51+ snapshots, and a failure rolls back both.
- **Cooldown** sits *before* encoding the JPEG, so motion during cooldown costs nothing. Typical value is 5–30 s, exposed in settings. Also require motion to persist for N frames (doc 01 §5) so one flicker doesn't spend the cooldown.
- **Storage math:** each event holds `original` (about 60 KB at 640 px, q 0.7) + `result` (about 60 KB) + `thumb` (about 8 KB), so about 130 KB. 50 events ≈ 6.5 MB, and 20 events ≈ 2.6 MB after a quota prune. That is tiny compared to quotas.

## 6. Reading the library (newest first) and displaying Blobs

`listEvents(db, {limit = 50})` opens a `'prev'` cursor on the primary key and stops after `limit`, so it is newest first and never loads everything. `getEvent`, `deleteEvent` and `clearEvents` are single-store transactions.

`renameEvent(db, id, name)` trims the name, rejects an empty one with `RangeError`, caps it at 60 characters, and returns the updated record. It rejects if the id doesn't exist.

`startSession(db) -> id` adds `{startedAt, endedAt:null, eventCount:0, avgFps:0}` and keeps the last 200 rows. `endSession(db, id, {eventCount, avgFps})` merges the stats and sets `endedAt`.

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
- Over quota, writes fail with **`QuotaExceededError`**, which surfaces as `tx.onabort` / `tx.error`. `saveMotionEvent` then prunes to 20, retries once, and calls `onQuotaPruned` (see §5). `estimateStorage()` returns `{usage, quota}` or `null` if unsupported.

## 9. App-level "Reset data" button

`resetAllData(db)` closes our connection, then calls `deleteDatabase`. It resolves `'deleted'`, or `'blocked'` if another tab still holds a connection. In that case the delete stays queued and completes when the other tab closes. Show "Close other tabs to finish resetting." The caller reloads the page after `'deleted'`. Verified: `indexedDB.databases()` no longer lists `motion-detector`.

## Sources
- MDN IndexedDB API: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- MDN Using IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- MDN IDBDatabase versionchange event: https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event
- MDN IDBOpenDBRequest blocked event: https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event
- MDN IDBObjectStore.openCursor / count / getAll: https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore
- MDN Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN StorageManager.persist / estimate: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager
- MDN URL.createObjectURL / revokeObjectURL: https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static
