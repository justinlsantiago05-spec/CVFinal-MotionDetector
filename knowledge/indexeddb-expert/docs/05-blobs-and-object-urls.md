# Storing Blobs and displaying them

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
- https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Values are structured clones. "Blobs and files can be stored." Store the JPEG `Blob` directly; avoid base64 data URLs (about 33 % larger).
- `canvas.toBlob(cb, 'image/jpeg', quality)` is async. The callback may receive `null`.
- Display: `URL.createObjectURL(blob)`. "To release an object URL, call `revokeObjectURL()`." It is available in workers but not service workers.

**Verified here:**
- A stored Blob reads back as `instanceof Blob`, type `image/jpeg`, about 3 KB for a flat 640×480 test frame.
- The frontend example 03 shows that revoking a URL makes it stop loading.
