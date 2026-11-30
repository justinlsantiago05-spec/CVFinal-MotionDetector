# Wasm MIME type, HTTPS and secure contexts

**Source(s):**
- https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `.wasm` needs `Content-Type: application/wasm`, or `instantiateStreaming` rejects with `TypeError` (verified in webassembly-expert example 02).
- The single-file opencv.js has no `.wasm` file. The `/*.wasm` rule is defensive, for a future `--disable_single_file` build.
- `getUserMedia` requires a secure context. Netlify serves production and deploy previews over HTTPS automatically.
- Each deploy preview is a separate origin: a new camera prompt and an empty IndexedDB.
