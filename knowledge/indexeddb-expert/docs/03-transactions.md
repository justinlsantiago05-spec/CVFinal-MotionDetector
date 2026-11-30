# Transactions: modes, auto-commit, events, failure causes

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Modes:
  - `readonly` (the default).
  - `readwrite`.
  - `versionchange`: can create and delete stores and indexes, and "cannot run concurrently with other transactions".
- **Auto-commit:**
  - "If no new requests are placed when the transaction is active, and there are no other outstanding requests, the transaction will automatically commit."
  - Using IndexedDB: "If you make a transaction and return to the event loop without using it then the transaction will become inactive."
- `commit()` is optional. `abort()` "rolls back all the changes".
- Events: `complete`, `error` (a request error that bubbles), and `abort` (also bubbles to the DB).
- `tx.error` is a `DOMException` after failure.
- Failure causes (all except a crash fire `abort`):
  - bad requests (duplicate `add` key, unique index violation)
  - explicit `abort()`
  - an uncaught exception in a request handler
  - I/O errors
  - **quota exceeded**
  - a user-agent crash

## Verified here (`examples/02-save-event-blob-cooldown-keep-50.html`)
- Awaiting non-IDB work (`setTimeout`, `toBlob`) inside a transaction makes the next request throw **`InvalidStateError`** ("transaction has finished") in Chrome, because it already auto-committed.
- If the transaction is still alive but inactive, you get `TransactionInactiveError` instead.
- Either way, the write is lost.
- **Rule:** produce Blobs before opening the transaction, then issue all requests synchronously or from request callbacks.
