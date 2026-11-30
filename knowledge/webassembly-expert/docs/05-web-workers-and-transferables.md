# Web Workers, importScripts and transferable objects

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

## Workers (MDN "Using Web Workers")
- `new Worker('worker.js')` creates a dedicated worker. Worker scripts must be same-origin.
- `importScripts()` "synchronously" loads scripts in order. It is **not available in module workers** (`{type:'module'}`), and opencv.js needs it, so use a **classic** worker.
- Errors fire `worker.onerror` with an `ErrorEvent` (`message`, `filename`, `lineno`). Also listen to `onmessageerror`.
- `worker.terminate()` kills the worker immediately. That is the recovery path for an aborted or stuck Wasm instance.
- Workers have no DOM. They do have `fetch`, `IndexedDB`, `OffscreenCanvas`, `setTimeout` and `Navigator`.

## Transferables (MDN)
- "Following a transfer, the original object is no longer usable." Example: `worker.postMessage(u8, [u8.buffer])`, after which `u8.byteLength === 0`.
- Transferable types include `ArrayBuffer`, `ImageBitmap`, `OffscreenCanvas`, `VideoFrame`, `MessagePort`, `ReadableStream`, `MediaStreamTrack` and others.
- `structuredClone(obj, { transfer: [buf] })` works the same way.

## Verified here (`examples/03-worker-opencv-a-b-fallback/`)
- The classic worker loads opencv via `importScripts`, and the A → B fallback works.
- A 404, **or a `text/html` response** (what an SPA rewrite returns), makes `importScripts` throw **`NetworkError`** because of its strict MIME check. A JS-typed garbage response throws `SyntaxError`.
- A transferred 320×240 RGBA buffer leaves the sender with `byteLength 0`, and the worker's `countNonZero` sees 76,800 px.
- A wrong-size frame produces an `error` reply (always reply).
