# Chrome DevTools: view and change IndexedDB data

**Source(s):**
- https://developer.chrome.com/docs/devtools/storage/indexeddb

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

1. Open the **Application** panel, expand **IndexedDB**, and click a database to see its **origin and version**.
2. Click an object store to see its key-value pairs. Click a **Value** cell to expand it. Click an index to sort by it.
3. Data does **not** update in real time. Use **Refresh** (store) or **Refresh database**.
4. The footer shows **Total entries**, and the **Key generator value** (the next key) when a key generator is in use.
5. To delete one entry, select the row, then press `Delete` or click **Delete Selected**.
6. **Clear object store** empties a store. **Delete database** removes the whole DB (close other tabs first, or it blocks).
7. To clear everything: Application → **Storage** (Clear storage pane), make sure **IndexedDB** is checked, then **Clear site data**.

**For this project:** after a soak test, `events` must show **Total entries: 50** and the key generator equal to the next id.
