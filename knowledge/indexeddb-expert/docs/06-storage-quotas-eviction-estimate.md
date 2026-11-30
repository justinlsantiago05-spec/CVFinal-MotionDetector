# Storage quotas, eviction, persist() and estimate()

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Per-origin quotas:
  - **Chrome:** up to **60 % of total disk**.
  - **Firefox:** best-effort is min(10 % of disk, 10 GiB per group); persistent is up to 50 % (8 TiB cap).
  - **Safari 17+ / iOS 17+:** about 60 % (about 15 % for other WKWebView apps).
  - **Older Safari:** 1 GiB, then a prompt.
- **Best-effort vs persistent:**
  - Best-effort is the default.
  - `navigator.storage.persist()` opts in to persistence. Firefox prompts; Chrome and Safari decide based on engagement.
- **Eviction:** under storage pressure, the "Least Recently Used (LRU) policy" evicts whole best-effort origins. Persisted origins are skipped.
- Writing over quota fails with **`QuotaExceededError`**, which shows up as `tx.onabort`.
- `navigator.storage.estimate()` resolves to `{ quota, usage }` in bytes.
  - Values are "imprecise" because of compression, deduplication and obfuscation.
  - It needs a secure context and is available in workers.

**Verified here (`examples/03-…html`):** headless Chromium reports a quota of about 10 GB and usage of about 80 KB after 7 small records.
