# Chromium fake camera flags (WebRTC testing)

**Source(s):**
- https://webrtc.github.io/webrtc-org/testing/

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `--use-fake-ui-for-media-stream` "avoids the need to grant camera/microphone permissions".
- `--use-fake-device-for-media-stream` "feeds a test pattern to `getUserMedia()` instead of live camera input".
- `--use-file-for-fake-video-capture=path/to/file.y4m` "feeds a Y4M test file to `getUserMedia()`".
- Use a `.y4m` fixture for deterministic motion scenes (static, then a person walking in). Generate it with ffmpeg and keep it small.
