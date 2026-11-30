# MediaDevices.getUserMedia()

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- https://developer.mozilla.org/en-US/docs/Web/API/Media_Capture_and_Streams_API

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Syntax: `navigator.mediaDevices.getUserMedia(constraints)` returns a Promise of a `MediaStream`.
- Constraints:
  - `width`/`height` with `ideal` ("smallest fitness distance").
  - `frameRate: { ideal: 10, max: 15 }`.
  - `facingMode: 'user'` (prefer) or `{ exact: 'environment' }` (require).
- **Secure contexts only:** HTTPS, `localhost` and `file://`. "In insecure contexts, `navigator.mediaDevices` is `undefined`."
- Permission:
  - Browsers "must ask at least the first time".
  - Only the top-level document may request, unless an iframe has `allow="camera"` (Permissions-Policy `camera` / `microphone`).
  - The promise may "neither resolve nor reject" if the user ignores the prompt.
- Exceptions:
  - `NotAllowedError`: denied, insecure context, or blocked by policy.
  - `NotFoundError`: no matching device.
  - `NotReadableError`: hardware/OS error, typically the camera is in use elsewhere.
  - `OverconstrainedError`: has a `.constraint` property naming the impossible constraint.
  - `SecurityError`, `AbortError`, `InvalidStateError` (document not fully active).
  - `TypeError`: empty constraints, all false, or an insecure context.
- Stop tracks (`track.stop()`) before requesting a different configuration.
- Browsers must show in-use indicators.

## Verified here (Chromium fake device)
- `examples/01`: `ideal 640×480@15` gives settings 640×480 at 15 fps and no audio tracks. After `stop()`, `readyState` is `'ended'`. `{width:{exact:99999}}` produces `OverconstrainedError` with `constraint: 'width'`.
- QA example 01: in headless Chromium **without** `--use-fake-ui-for-media-stream`, the error is `NotSupportedError`, which MDN doesn't list. So map unknown error names to a generic "Camera error" state.
