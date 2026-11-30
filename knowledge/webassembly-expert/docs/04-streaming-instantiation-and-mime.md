# Streaming instantiation and the application/wasm MIME type

**Source(s):**
- https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- https://docs.netlify.com/manage/routing/headers/

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `instantiateStreaming()` / `compileStreaming()` compile while bytes download. MDN calls this "the most efficient, optimized way to load Wasm code".
- "For this to work, .wasm files should be returned with an `application/wasm` MIME type by the server." With an incorrect type, "the promise rejects with a TypeError".
- Good loaders (including Emscripten glue) fall back to `arrayBuffer()` + `instantiate()`. That works, but it is slower.
- The **prebuilt opencv.js is single-file**: the Wasm is embedded as base64, so no `.wasm` file is requested. Only a `--disable_single_file` build needs the `/*.wasm → application/wasm` header on Netlify.
- Our `_headers` still sets `/*.wasm Content-Type: application/wasm` defensively.

**Verified here (`examples/02-streaming-mime.html`):**
- With the correct MIME, the streaming path is used and the result is 42.
- When the server sends `application/octet-stream`, `instantiateStreaming` throws `TypeError`, and the ArrayBuffer fallback works.
