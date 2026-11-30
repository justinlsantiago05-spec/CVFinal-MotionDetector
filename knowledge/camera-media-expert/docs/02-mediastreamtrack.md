# MediaStreamTrack

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Properties:
  - `kind` (`'video'`/`'audio'`), `label`, `enabled`, `muted` ("unable to provide media data due to a technical issue").
  - `readyState`: `'live'` or `'ended'`.
- Methods:
  - `stop()`: "Stops playing the source associated to the track… The track state is set to `ended`." This releases the camera and turns its indicator off.
  - `getSettings()` returns the current values (actual width, height, frameRate).
  - `getCapabilities()`, `getConstraints()`, `applyConstraints()`, `clone()`.
- Events: `ended` (not fired when you call `stop()` yourself), `mute` and `unmute`.
- **Project rule:** read the real size from `getSettings()` or `video.videoWidth` after `loadedmetadata`. Stop all tracks on Stop and on `pagehide`.
