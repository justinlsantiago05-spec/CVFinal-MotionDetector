# Web Workers (what the UI side must know)

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- The worker runs off the main thread, so the UI stays responsive. It has no DOM access.
- Messages are structured clones or transfers. Handle `worker.onerror` and `onmessageerror`.
- `worker.terminate()` stops it immediately. The app's "Restart detector" button calls `camera.js`'s `restart()`, which terminates and recreates the worker.
- The UI never talks to the worker directly. It goes through `camera.js`'s `createDetector()` (CLAUDE.md contracts).
