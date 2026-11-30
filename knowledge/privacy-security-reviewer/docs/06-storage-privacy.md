# Storage privacy: origin isolation, incognito, eviction, deletion

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- https://developer.chrome.com/docs/devtools/storage/indexeddb

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- IndexedDB "uses the same-origin principle". Third-party iframes can't access it when third-party cookies are blocked.
- In private browsing, data "only lasts in-memory until the incognito session is closed". Disclose this.
- Best-effort storage can be evicted (LRU) under pressure, unless persisted.
- **Real deletion:**
  - In-app "Reset app data" closes the connection and calls `indexedDB.deleteDatabase()`. Verified in indexeddb-expert example 03: the DB is no longer listed.
  - Users can also clear it via DevTools → Application → Clear site data.
