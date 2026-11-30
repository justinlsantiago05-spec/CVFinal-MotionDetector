# IndexedDB concepts and terminology

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- **Database:**
  - It has a name, unique within an origin, and an integer **version** (1 when first created).
  - "The only way to change the version is by opening it with a greater version than the current one."
- **Object store:** "persistently holds records, which are key-value pairs. Records … are sorted according to the keys in an ascending order."
- **Key path:**
  - "Defines where the browser should extract the key from." With a key path the store uses **in-line keys**; without one, **out-of-line keys**.
  - A **key generator** (`autoIncrement`) produces ordered keys. Generators are not shared between stores.
- **Index:**
  - "a specialized object store for looking up records in another object store".
  - It is updated automatically when records change.
- **Cursor:** iterates over a **key range** in increasing or decreasing key order.
- **Transaction:** "any reading or changing of data in the database must happen in a transaction".
- **Scope:** read-only scopes can overlap; read-write scopes cannot.
- **Value:** any structured-cloneable value. "Blobs and files can be stored."
- **Durability:** `complete` fires "after the OS has been told to write the data but potentially before that data has actually been flushed to disk". This relaxed durability is the default in all browsers.
- **Origin:** "IndexedDB uses the same-origin principle". In private browsing it "only lasts in-memory until the incognito session is closed" (Using IndexedDB).
