# HTMLVideoElement.requestVideoFrameCallback()

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `video.requestVideoFrameCallback(cb)` runs "when a new video frame is sent to the compositor".
- `cb(now, metadata)`. `metadata` contains `presentationTime`, `expectedDisplayTime`, `width`, `height`, `mediaTime`, `presentedFrames` (detects missed frames) and `processingDuration`.
- It is one-shot: **re-register inside the callback**. Cancel with `cancelVideoFrameCallback(id)`.
- Baseline 2024: Chrome/Edge 83, Firefox 132, Safari 15.4 / iOS 15.4. Keep a `setTimeout` fallback for older browsers.
- **Project use:** drive the frame pump, throttled to 10–15 fps, and only send when the worker is not busy.

**Verified here (`examples/02`):** with the fake 30 fps camera and a 120 ms worker, 17 frames were sent, 17 replies came back, 32 frames were dropped, and at most 1 was in flight.
