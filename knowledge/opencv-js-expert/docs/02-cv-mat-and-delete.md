# cv.Mat basics, data structures and delete()

**Source(s):**
- https://docs.opencv.org/4.13.0/de/d06/tutorial_js_basic_ops.html
- https://docs.opencv.org/4.13.0/d5/df1/tutorial_js_some_data_structures.html
- https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

## Creating Mats (basic ops tutorial)
- Constructors: `new cv.Mat()`, `new cv.Mat(size, type)`, `new cv.Mat(rows, cols, type)`, `new cv.Mat(rows, cols, type, new cv.Scalar())`.
- Static constructors: `cv.Mat.zeros(r,c,type)`, `cv.Mat.ones(…)`, `cv.Mat.eye(…)`, `cv.matFromArray(rows, cols, type, array)`, `cv.matFromImageData(imgData)`.
- Properties: `rows`, `cols`, `size()`, `type()`, `channels()`, `depth()`, `isContinuous()`.
- Typed views: `data`, `data8S`, `data16U`, `data16S`, `data32S`, `data32F`, `data64F`.
- Pixel index formula: `row * cols * channels + col * channels`.
- Pixel access: `mat.ucharPtr(row, col)` (also `charPtr`, `ushortPtr`, `shortPtr`, `intPtr`, `floatPtr`, `doublePtr`), and `mat.ucharAt(row, col*channels)`.
- Copying: `src.clone()`, `src.copyTo(dst, mask)`, `src.convertTo(dst, rtype)`.
- ROI: `mat.roi(rect)` returns a Mat view, which must also be deleted.
- `cv.split(src, matVector)` / `cv.merge(matVector, dst)`. `cv.copyMakeBorder(src, dst, top, bottom, left, right, borderType, value)`.

## Deleting (quotes from the tutorial)
- "Don't forget to delete cv.Mat when you don't want to use it any more."
- "Don't forget to delete cv.Mat, cv.MatVector and cnt (the Mat you get from MatVector) when you don't want to use them any more."
  That means a Mat returned by `matVec.get(i)` is a separate object to delete.
- Embind docs: JS GC cannot free C++ heap objects. Call `.delete()` explicitly.

## Data structures (plain JS, no delete)
- `new cv.Point(x, y)` or `{x, y}`.
- `new cv.Scalar(R, G, B, A)` or `[R, G, B, A]`.
- `new cv.Size(w, h)` or `{width, height}`.
- `new cv.Rect(x, y, w, h)` or `{x, y, width, height}`.
- `cv.Circle(center, radius)` and `cv.RotatedRect(center, size, angle)`.

## Project rules (verified in `examples/01-mat-lifecycle-motion-pipeline.js`)
- Allocate per-frame Mats once and reuse them; 330 frames ran through the same Mats.
- Delete every `contours.get(i)` in a `finally` block.
- After cleanup, `isDeleted()` is true for all of them.
- Prefer `copyTo` over `clone()`. Emscripten ≥ 3.1.71 made `clone()` shallow; 4.13 patches it, but 4.12 (our fallback) may not.
