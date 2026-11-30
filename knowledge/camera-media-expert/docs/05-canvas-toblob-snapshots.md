# Snapshots: canvas.toBlob()

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
- https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas/convertToBlob

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Syntax: `canvas.toBlob(callback[, type[, quality]])`.
  - The default type is `image/png`, which is also used when the requested type isn't supported.
  - `quality` (0–1) applies to lossy types (`image/jpeg`, `image/webp`).
  - The callback may receive `null` "if the image cannot be created for any reason".
  - A tainted canvas (cross-origin pixels) throws `SecurityError`.
- In a worker, use `offscreenCanvas.convertToBlob({ type: 'image/jpeg', quality })`.
- OpenCV.js can't encode JPEG (no `imencode` in the build), so the browser encodes.

**Verified here (`examples/03`):** from a 1280×720 fake frame, the 640×360 JPEG at q 0.7 is about 5 KB and the 160×90 thumbnail about 1.5 KB. The box edge pixel is red (255, 59, 48) at the scaled position.
