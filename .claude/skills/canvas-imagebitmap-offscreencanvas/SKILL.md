---
name: canvas-imagebitmap-offscreencanvas
description: "Move pixels efficiently: createImageBitmap resize + transfer, OffscreenCanvas getImageData in the worker, overlay box drawing, JPEG snapshots with toBlob. Use when handling frames, drawing boxes, or capturing snapshots."
---

# Canvas, ImageBitmap and OffscreenCanvas pixels

**Roster group:** 3.3 Browser platform · **★ Lead:** `camera-media-expert` · **Shared with:** `webassembly-expert`, `opencv-js-expert`, `frontend-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Frame pump (main thread)
```js
const bmp = await createImageBitmap(video, { resizeWidth: 320, resizeHeight: 240 });
worker.postMessage({ type: 'frame', bmp, t: performance.now() }, [bmp]);   // transfer, zero-copy
```
Fallback: draw to a hidden canvas (`getContext('2d', { willReadFrequently: true })`), call `getImageData`, and transfer `imageData.data.buffer`.

## Worker read
Draw the bitmap to an `OffscreenCanvas(W,H)`, then `bmp.close()`, `getImageData`, and `src.data.set(...)`.

## Overlay (main thread)
- A transparent `<canvas>` absolutely positioned over `<video>`, sized to `videoWidth × videoHeight` (CSS-scaled with the video).
- Each result: `clearRect`, then `strokeRect(x*sx, y*sy, w*sx, h*sy)`. Styling (color, radius, line width) comes from Sable's tokens.
- Remember `object-fit` and mirroring: if the preview is mirrored (`transform: scaleX(-1)`), mirror the overlay identically.

## Snapshot (for an event)
```js
snap.width = 640; snap.height = Math.round(640 * video.videoHeight / video.videoWidth);
ctx.drawImage(video, 0, 0, snap.width, snap.height); /* draw boxes scaled */
const blob = await new Promise(r => snap.toBlob(r, 'image/jpeg', 0.7));   // ~30–80 KB
```
Optionally also a ~160 px thumbnail. OpenCV can't encode JPEG (`imencode` isn't in the build). Create the Blob **before** calling `db.js`.
