# CSP worker-src

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/worker-src

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Governs "valid sources for Worker, SharedWorker, or ServiceWorker scripts".
- Fallback order: `child-src`, then `script-src`, then `default-src`.
- **Project:** use `worker-src 'self'`. The worker is `/js/cv-worker.js`. Scripts it imports with `importScripts` (opencv A or B) are governed by the **worker's** own CSP: a same-origin worker inherits the page policy.
