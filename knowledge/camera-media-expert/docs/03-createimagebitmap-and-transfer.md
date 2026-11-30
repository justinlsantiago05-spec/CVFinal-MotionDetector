# createImageBitmap and transferring frames to the worker

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Signatures: `createImageBitmap(image[, options])` and `createImageBitmap(image, sx, sy, sw, sh[, options])`. Returns a Promise of an `ImageBitmap`.
- Sources: `HTMLImageElement`, `SVGImageElement`, **`HTMLVideoElement`**, `HTMLCanvasElement`, `Blob`, `ImageData`, `ImageBitmap`, `OffscreenCanvas`, `VideoFrame`.
- Options: `imageOrientation`, `premultiplyAlpha`, `colorSpaceConversion`, **`resizeWidth`**, **`resizeHeight`**, `resizeQuality`.
- `ImageBitmap` is **transferable**: `worker.postMessage({bmp}, [bmp])`. In the worker, draw it to an `OffscreenCanvas`, then call `bmp.close()`.

**Verified here (`examples/02`):** resizing 640×480 to 320×240 works, and the worker sees 320×240 (307,200 RGBA bytes).
