# Camera privacy: secure contexts, prompts, indicators

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `getUserMedia` works only in secure contexts. On http, `navigator.mediaDevices` is `undefined`.
- Browsers must ask permission at least once per origin, and must show indicators while the camera is in use and while permission is granted.
- Only top-level documents can prompt, unless delegated with `allow="camera"`.
- **Review checklist:**
  - `getUserMedia` is only called from the Start handler, with `audio: false`.
  - Tracks are stopped on Stop and on `pagehide`.
  - There is no code path that sends frames anywhere (static scan and runtime audit).
