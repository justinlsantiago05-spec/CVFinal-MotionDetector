# Opening, versions, onupgradeneeded, blocked and versionchange

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event
- https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `indexedDB.open(name)` and `indexedDB.open(name, version)` return an `IDBOpenDBRequest`. A `TypeError` is thrown "if the value of version is not a number greater than zero".
- `upgradeneeded` fires when the DB is new or the version is higher. It "is the only place where you can alter the structure of the database": `createObjectStore`, `deleteObjectStore`, `createIndex`, `deleteIndex`.
- `blocked`: "executed when an open connection to a database is blocking a versionchange transaction on the same database". The event is an `IDBVersionChangeEvent` with `oldVersion` and `newVersion`.
- `versionchange` (on `IDBDatabase`) "is fired when a database structure change … was requested elsewhere (most probably in another window/tab)".
- Using IndexedDB: "We must close the database. This allows the other page to upgrade the database. If you don't do this then the upgrade won't happen until the user closes the tab."

## Verified here (`examples/01-open-upgrade-versionchange-blocked.html`)
- A well-behaved connection closes on `versionchange`, so v1 → v2 upgrades without `blocked`.
- A connection that ignores it causes `blocked v2→v3`. After it closes, the upgrade runs.
- **Gate migration steps on both ends** with `step(n) = oldVersion < n && n <= newVersion`.
  - Gating on `oldVersion` alone created the v2/v3 stores during a v1 open.
  - The next upgrade then threw `ConstraintError` and aborted.
