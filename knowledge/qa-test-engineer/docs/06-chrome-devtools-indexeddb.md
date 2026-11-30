# Chrome DevTools: IndexedDB (for storage tests)

**Source(s):**
- https://developer.chrome.com/docs/devtools/storage/indexeddb

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Application → IndexedDB → database (origin and version) → store (entries).
- Data doesn't auto-refresh, so click **Refresh**. The footer shows **Total entries** and **Key generator value**.
- **Delete Selected**, **Clear object store** and **Delete database**. Application → Storage → **Clear site data** (with IndexedDB checked).
- **Storage test oracle:** after the 65-save scenario, Total entries = 50 and the key generator = 66.
