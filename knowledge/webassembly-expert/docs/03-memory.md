# WebAssembly.Memory: pages, buffer, grow() and detaching

**Source(s):**
- https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory
- https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Using_the_JavaScript_API
- https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `WebAssembly.Memory` is "a resizable ArrayBuffer or SharedArrayBuffer that holds raw bytes of memory accessed by a WebAssembly.Instance".
- Descriptor: `{ initial, maximum, shared }`, measured in **pages of 64 KiB**.
- `memory.buffer` is the current ArrayBuffer. `memory.grow(n)` adds pages and "detaches the previous buffer".
- Growing past `maximum` throws a `RangeError`.
- Because `byteLength` is immutable, every grow creates a **new** ArrayBuffer, so re-read `memory.buffer` and recreate typed views.
- OpenCV.js link flags (4.13.0 CMakeLists): `TOTAL_MEMORY=128MB`, `ALLOW_MEMORY_GROWTH=1`, `WASM_MEM_MAX=1GB`.
  - Leaked Mats grow the heap up to 1 GB, then Emscripten aborts.
  - Typed views such as `mat.data` can be invalidated by a grow, so don't cache them across allocations.

**Verified here (`examples/01-module-memory.mjs`):**
- 1 page = 65,536 bytes.
- After `grow(1)` the old buffer's `byteLength` is 0, the new one is 131,072, and data survives.
- Growing past the max throws `RangeError`.
