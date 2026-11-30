# Permissions-Policy (camera, microphone)

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Syntax: `Permissions-Policy: <directive>=<allowlist>`. Allowlists are `*`, `self`, `src`, `()` (none) and quoted origins.
- `camera`: "Controls whether the current document is allowed to use video input devices". `microphone` does the same for audio input. Both default to `self`.
- The header allowlist is the superset; an `<iframe allow="camera">` can only grant within it.
- **Project header:** `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. The app never uses audio or location.
