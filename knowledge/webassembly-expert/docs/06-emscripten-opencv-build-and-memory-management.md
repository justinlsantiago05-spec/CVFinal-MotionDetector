# Emscripten build flags of OpenCV.js and Embind memory management

**Source(s):**
- https://github.com/opencv/opencv/blob/4.13.0/platforms/js/build_js.py
- https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt
- https://github.com/opencv/opencv/blob/4.13.0/modules/js/src/make_umd.py
- https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `build_js.py` options:
  - `--build_wasm` produces `-s WASM=1`.
  - **Single file is the default** (`-s SINGLE_FILE=1` unless `--disable_single_file`).
  - `--simd` adds `-msimd128`.
  - `--threads` adds `USE_PTHREADS=1`, which needs SharedArrayBuffer and COOP/COEP. Avoid it.
- CMake link flags: `TOTAL_MEMORY=128MB`, `WASM_MEM_MAX=1GB`, `ALLOW_MEMORY_GROWTH=1`, `MODULARIZE=1`, `EXPORT_NAME='cv'`, plus `--bind` (Embind) and the `helpers.js` post-js.
- `make_umd.py` wraps the output: it sets `root.cv = factory()` for window, Web Worker (`importScripts`) and Node, and the factory returns `cv(Module)`.
- Embind: C++ objects exposed to JS must be freed with `.delete()`. JS GC does not free them.
- **Verified CSP facts** (privacy reviewer example 01):
  - Embind glue evaluates strings, so the page needs `'unsafe-eval'` as well as `'wasm-unsafe-eval'`.
  - The single-file build `fetch()`es its own `data:` URL, so `connect-src` needs `data:`.
