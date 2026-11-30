# Object URLs for Blob images

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static
- https://developer.mozilla.org/en-US/docs/Web/API/URL/revokeObjectURL_static

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `URL.createObjectURL(blob)` returns a `blob:` URL string. "To release an object URL, call `revokeObjectURL()`."
- Available in workers, but not in service workers ("potential to create memory leaks").
- **Pattern:** keep a `Map<eventId, url>`. On re-render, revoke URLs for ids that are no longer visible. Reuse URLs for ids that stay.

**Verified here (`examples/03`):** after re-rendering without event 1, the revoked URL fails to load, the kept URLs still load, and exactly 4 live URLs remain.
