---
name: indexeddb-transactions
description: "Write correct IndexedDB transactions: readwrite scope, auto-commit (never await non-IDB work inside), oncomplete/onerror/onabort, QuotaExceededError. Use whenever reading or writing IndexedDB or seeing TransactionInactiveError."
---

# IndexedDB transactions

**Roster group:** 3.3 Browser platform · **★ Lead:** `indexeddb-expert` · **Shared with:** `qa-test-engineer`, `camera-media-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Rules (MDN Using IndexedDB)
- A transaction auto-commits when it has no pending requests and control returns to the event loop.
- **Never `await` `toBlob`, `fetch`, timers or worker messages inside a transaction.** Verified in Chromium: the next request throws `InvalidStateError` ("transaction has finished") because it auto-committed, or `TransactionInactiveError` if it is still alive but inactive. Either way the write is lost (`knowledge/indexeddb-expert/examples/02`). Prepare everything first (camera-media-expert hands `db.js` `makeBlobs()` (resolves `{original, result, thumb}`) that `db.js` awaits **before** opening the tx).
- Treat data as saved only on `tx.oncomplete`. Handle `onerror` and `onabort` (`tx.error?.name === 'QuotaExceededError'`).
- Scope transactions to the stores you touch and keep them short.

```js
const txDone = tx => new Promise((res, rej) => {
  tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error ?? new Error('aborted'));
});
```
- Wrap requests in small promise helpers, but issue all requests of a transaction synchronously in one tick (or from request callbacks).
