# 03 — Reading the Webcam with getUserMedia (Permissions, HTTPS, and Feeding the Worker)

> Topic owner: **camera / UI agent**. Read with [02](02-webassembly-memory-and-workers.md).

## 1. Opening the camera

```js
async function startCamera(videoEl) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera needs HTTPS (or localhost). navigator.mediaDevices is undefined on http://');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 30 }, facingMode: 'user' },
  });
  videoEl.srcObject = stream;
  videoEl.muted = true; videoEl.playsInline = true;        // iOS Safari requires playsinline to not go fullscreen
  await new Promise(r => (videoEl.onloadedmetadata = r));
  await videoEl.play();
  return stream;   // keep it so you can stop it
}
function stopCamera(stream) { stream?.getTracks().forEach(t => t.stop()); }   // turns the camera light off
```

- `ideal` constraints are preferences: the browser picks the closest available mode. Read the real size from `video.videoWidth/videoHeight` (or `track.getSettings()`) **after** `loadedmetadata`. Never assume 640×480.
- `frameRate: { ideal: 10, max: 15 }` is a valid way to reduce load.
- Call `getUserMedia` **from a user gesture** (a "Start camera" button). It's clearer for the user, and some browsers are stricter about prompts and autoplay without one.
- Stop the tracks when the user clicks Stop, and on `pagehide`. That releases the device and turns off the camera indicator.

## 2. Errors you must handle (MDN)

| Error | Meaning | UI message |
|---|---|---|
| `NotAllowedError` | User/browser denied, **insecure context (http)**, or Permissions-Policy blocks it | "Camera permission denied. Click the camera icon in the address bar → Allow, then retry." |
| `NotFoundError` | No camera matching the constraints | "No camera found." |
| `NotReadableError` | Permission OK but hardware/OS error. **Most often another app (Zoom, Teams, another tab) is using the camera** | "Camera is busy or unavailable. Close other apps using it." |
| `OverconstrainedError` | No device satisfies a constraint (`err.constraint` names it). Happens with `exact`/`min` | Retry with `{ video: true }` |
| `SecurityError` | User media disabled on this document | — |
| `AbortError` | Other unexpected device problem | Retry |
| `InvalidStateError` | Document not fully active | — |
| `TypeError` | Empty constraints, or called in an insecure context | Developer bug / http |

The promise may also **never settle**: the user can ignore the prompt. Show a "Waiting for camera permission…" state and don't block the rest of the UI on it. For example, still let the user browse the event library.

## 3. Permissions and HTTPS rules

- `getUserMedia` is available **only in secure contexts**: HTTPS, `localhost` / `127.0.0.1`, or `file://`. On plain `http://` (e.g. `http://192.168.x.x:8080` when testing from a phone), `navigator.mediaDevices` is **`undefined`**. **Netlify serves every site and deploy preview over HTTPS automatically**, so production is fine. For local dev use `npx serve`, `python -m http.server`, or `netlify dev` on `localhost`.
- The browser **always asks the first time** per origin. The user may grant persistently. Chrome remembers per origin, so the Netlify production URL and each deploy-preview URL are different origins and each asks separately.
- **Permissions Policy**: directives `camera` / `microphone`. Only the top-level document can request by default. If the app is ever embedded in an `<iframe>`, the parent must add `allow="camera"`. On Netlify you can set `Permissions-Policy: camera=(self), microphone=()` (doc 05) to allow the camera for your own origin and explicitly disable the microphone, which we never use.
- Browsers must show an in-use indicator (tab or address-bar icon). Tell the user that this is expected.
- You can check the state without prompting: `navigator.permissions.query({ name: 'camera' })` returns `granted`, `denied` or `prompt`. Support varies by browser, so treat this as a hint only.
- How the user resets a denied permission in Chrome: site-info icon left of the URL → Camera → Allow (or "Reset permission"), then reload. Or `chrome://settings/content/camera`.

## 4. Why the camera must be opened on the main page, not in the worker

- `navigator.mediaDevices` / `getUserMedia` are **Window-only** APIs. They don't exist in a Worker's global scope, and the permission prompt is tied to the top-level document.
- The `<video>` element, which decodes the stream into displayable frames, is DOM, and workers have no DOM.
- The pattern is to **capture on the page and process in the worker**:
  1. `getUserMedia` → `video.srcObject = stream` (main).
  2. Each tick (if the worker isn't busy), call `createImageBitmap(video, { resizeWidth: 320, resizeHeight: 240 })` (main). This downsizes the frame on the way out.
  3. `worker.postMessage({ type: 'frame', bmp }, [bmp])` sends it by **transfer, not copy**.
  4. The worker draws the bitmap to an `OffscreenCanvas`, calls `getImageData` and `src.data.set(...)`, runs OpenCV, and replies with boxes.

  Alternative for step 2: draw to a small hidden `<canvas>` (`getContext('2d', { willReadFrequently: true })`), call `getImageData`, then transfer `imageData.data.buffer`. This is simpler and universally supported, at the cost of the readback happening on the main thread.
- Advanced and Chromium-only: `MediaStreamTrackProcessor` can produce `VideoFrame`s directly in a worker. It's not cross-browser, so don't depend on it for this project.

## 5. Drawing results and taking snapshots (main thread)

- Put a transparent `<canvas id="overlay">` absolutely positioned over the `<video>`, sized to `videoWidth × videoHeight`. For each result: `clearRect`, then `strokeRect` for each box scaled by `sx = videoWidth / 320`, `sy = videoHeight / 240`.
- **Snapshots for an event (implemented in `public/js/camera.js`).** Three JPEGs, all taken from **one** frame (drawn synchronously to a canvas, so they match):

  | Blob | Function | Content | Size |
  |---|---|---|---|
  | `original` | `captureSnapshot(video, boxes, srcW, srcH, {width:640, quality:0.7})` | the **original** frame, **no boxes** (evidence; unmirrored) | 640 px wide, ~10-60 KB |
  | `result` | `captureResult(...)` | the same frame **with the boxes** stroked (scaled from the 320x240 processing size) | 640 px wide |
  | `thumb` | `captureThumbnail(video, {width:160})` | original, no boxes, for the event grid | 160 px wide, ~2 KB |

  `makeEventBlobs(video, boxes, srcW, srcH)` resolves `{original, result, thumb}` from a single frame. Pass it to `db.saveMotionEvent` as `makeBlobs`; `db.js` awaits it **before** opening its transaction (doc 04), so nothing async happens inside the transaction. Verified in Chromium: all three are `image/jpeg`, 640x480 / 640x480 / 160x120, each well under the 100 KB limit, and only `result` has box-colored pixels at the scaled position. OpenCV.js can't encode JPEG (`imencode` isn't in the build).
- **Overlay.** `drawBoxes(overlay, boxes, srcW, srcH)` sizes the canvas to the video size, clears it, and strokes scaled boxes. Color and width come from the CSS variables `--box-stroke` / `--box-width` (fallback `#ff3b30` / 3). If the video is mirrored by CSS (for example `.mirrored { transform: scaleX(-1) }`), the overlay copies the video's computed transform so boxes stay on the person. The default UI has no mirroring (docs/ui-spec.md). Snapshots are never mirrored.
- **Tab hidden: tracks stay running.** Decision: when `document.hidden`, the detector stops pumping frames (timers and `requestVideoFrameCallback` are throttled or stop in background tabs), but the camera tracks are **not** released, so coming back is instant and the permission is not asked again. Tracks are released only on Stop (`stopCamera`) and on `pagehide`. The browser's camera indicator stays on while paused; the UI copy should say so.
- **Detector pump rules** (`createDetector`, verified against the stub worker and the real `cv-worker.js`):
  - One frame in flight. Frames that come due while busy are dropped, never queued. The throttle is a due-time accumulator, so `fps:12` really gives about 12 fps even though `requestVideoFrameCallback` fires at the camera's rate. If rVFC stalls, a 1 s `setTimeout` safety net keeps the pump alive. Nothing is posted before `ready`.
  - `busy` is cleared only by the reply to the frame in flight: a `result` or `error` whose `t` matches the pending frame's `t`, or an error with `op:'messageerror'` (`t:null`). Errors for `init`, `settings`, `reset` or `load` never free a frame. Sensitivity is rounded to an integer before it is sent. A failed `init` is re-sent once (pump held 300 ms); a second failure replaces the worker.
  - Restarts: 5 s without a reply (watchdog), `worker.onerror` after `ready`, and fatal non-load worker errors (Wasm abort, OOM) terminate and recreate the worker, re-init and call `onRestart(count, reason)`. **At most 3 automatic restarts in 60 s**; past that the pump stops and a fatal `onError` is sent (UI: "Restart detector" calls `restart()`, which is manual and clears the guard).
  - Load: no `ready` within 45 s, a fatal `stage:'load'` error from a self worker, or a script that fails to load recreates the worker with `?opencv=cdn` once (`onFallback`). A second failure surfaces a fatal `onError`; `retryLoad()` then retries with the primary source first (not counted as a restart).
  - Hidden tab: the pump pauses, tracks stay live; on becoming visible again the detector posts `{type:'reset'}` (stale background). `reset()` does the same on demand.
  - `stop()` terminates the worker and removes the `visibilitychange`/`pagehide` listeners; `start()` may be called again. `destroy()` is the same as `stop()`. `pagehide` does a full `stop()` and `stopCamera` for streams from `startCamera`.
  - Every `ImageBitmap` is transferred to the worker or closed.
- **`startCamera` details.** `{signal}`: aborting rejects at once with `AbortError` even while the permission prompt is open; a stream granted later is stopped immediately. `{onEnded}`: fires if the video track ends mid-session (camera unplugged or taken by another app: CameraLost); not fired by `stopCamera`. `OverconstrainedError` is retried once, silently, with `{video:true}`; a second failure is thrown as is. A `play()` rejection is wrapped as `AbortError` ("The camera video could not start playing", original in `err.cause`) so it is never mistaken for `NotAllowedError` (permission denied); tracks are stopped first.

## 6. UX states to implement
`Loading OpenCV…` → `Ready – click Start camera` → `Waiting for permission…` → `Warming up (learning background)…` → `Watching` / `MOTION!` → `Stopped`. Also show error banners from §2, plus a small "processing ms / fps" readout. That readout makes a stuck worker obvious.

## Sources
- MDN getUserMedia: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- MDN Media Capture and Streams API: https://developer.mozilla.org/en-US/docs/Web/API/Media_Capture_and_Streams_API
- MDN Secure contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts
- MDN createImageBitmap: https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap
- MDN HTMLVideoElement.requestVideoFrameCallback: https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback
- MDN HTMLCanvasElement.toBlob: https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
- OpenCV.js "Getting Started with Videos" (getUserMedia + frame loop): https://docs.opencv.org/4.13.0/dd/d00/tutorial_js_video_display.html
