# Object stores, indexes and cursors

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore
- https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/createIndex
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `createObjectStore(name, { keyPath, autoIncrement })`. Properties: `indexNames`, `keyPath`, `name`, `transaction`, `autoIncrement`.
- Methods:
  - `add`: creates; fails with `ConstraintError` if the key exists.
  - `put`: inserts or updates.
  - `get`, `getAll`, `getAllKeys`, `getKey`, `count`, `delete`, `clear`.
  - `openCursor`, `openKeyCursor`, `index`.
  - `createIndex` and `deleteIndex` (upgrade only).
- `createIndex(indexName, keyPath, { unique, multiEntry })`: "must be called only from a VersionChange transaction mode callback".
  - `ConstraintError` if the name exists ("Index names are case-sensitive").
  - `InvalidStateError` outside an upgrade.
  - `SyntaxError` for a bad key path.
- Cursors:
  - `openCursor()` iterates in ascending key order. `openCursor(null, 'prev')` walks in reverse.
  - Call `cursor.continue()` to advance and `cursor.delete()` to remove the current record.
  - "If you're trying to get an array of all the objects in an object store, though, use `getAll()`."

## Verified here
- `examples/03-…html`: `index('timestamp').openCursor(null,'prev')`, stopping after 3, returns timestamps `9,8,7` even though they were inserted out of order.
- `examples/02-…html`: an ascending primary-key cursor prunes the oldest records. 65 adds leave ids `16…65`, which is exactly 50.
