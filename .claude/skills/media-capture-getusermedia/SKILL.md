---
name: media-capture-getusermedia
description: "Open, configure and stop the webcam with navigator.mediaDevices.getUserMedia; handle secure-context, permission and every DOMException. Use when writing camera code, permission UX, or debugging a black or denied camera."
---

# Media capture (getUserMedia)

**Roster group:** 3.3 Browser platform · **★ Lead:** `camera-media-expert` · **Shared with:** `privacy-security-reviewer`, `qa-test-engineer`, `ux-designer-apple-hig`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Essentials (docs/03, MDN)
```js
if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('needs HTTPS or localhost');
const stream = await navigator.mediaDevices.getUserMedia({ audio: false,
  video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 30 }, facingMode: 'user' } });
video.srcObject = stream; video.muted = true; video.playsInline = true; await video.play();
// stop: stream.getTracks().forEach(t => t.stop());
```
- Call it from a **user gesture** (the Start button). Read the real size from `video.videoWidth/Height` after `loadedmetadata`.
- **Window-only API.** It never runs in the worker.
- The prompt may never be answered. Show "Waiting for permission…" and keep the rest of the UI usable.

## Shipped `startCamera(video, constraints?, {signal, onEnded})`
- Aborting `signal` rejects **promptly** with `AbortError`, even while the permission prompt is still open.
- `onEnded` fires if the video track ends mid-session (CameraLost, e.g. the device is unplugged).
- `OverconstrainedError` gets **exactly one silent retry** with `{video:true}`; a second failure is surfaced.
- A `video.play()` rejection (or no video metadata in time) is wrapped as `AbortError`. It is **not** reported as `NotAllowedError`, so the UI never shows a false "permission denied".

## Errors → messages (copy owned by Wren)
`NotAllowedError` (denied / http / policy) · `NotSupportedError` (seen in headless Chromium; not in MDN's list, so always map unknown names to a generic error) · `NotFoundError` (no camera) · `NotReadableError` (**camera busy in another app**) · `OverconstrainedError` (retry with `{video:true}`) · `SecurityError` · `AbortError` · `TypeError` (insecure context).

## Privacy
- `audio: false` always. Stop tracks on Stop and on `pagehide`. Explain the browser's camera indicator to the user.
- Permissions-Policy header `camera=(self)` (owned by `netlify-deploy-expert`, reviewed by `privacy-security-reviewer`).
