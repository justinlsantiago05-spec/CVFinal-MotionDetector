---
name: web-worker-architecture
description: "Design and implement the main↔worker protocol: classic worker, transferable ImageBitmaps, one frame in flight, always-reply, watchdog restart. Use when touching cv-worker.js messaging, the frame pump, or diagnosing a frozen detector."
---

# Web Worker architecture and messaging

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `webassembly-expert` · **Shared with:** `camera-media-expert`, `frontend-engineer`, `qa-test-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Contract (canonical copy in `CLAUDE.md`)
- main → worker: `init{w,h,settings}` · `frame{bmp,t}` (bmp **transferred**) · `settings{settings}` · `reset{}` · `stop{}`
- worker → main: `ready{version,source}` · `result{boxes,motionPct,motionAreaPx,state,ms,w,h,t}` · `error{message,fatal,stage}`

## Rules
1. **Classic worker**: `new Worker('/js/cv-worker.js')`. `importScripts` is unavailable in module workers.
2. **One frame in flight**: the main thread sets `busy = true` on send and clears it on `result`/`error`. Drop frames while busy. Never queue.
3. **Always reply**: wrap every `onmessage` branch in `try/catch` and post `error` on failure. A missing reply freezes the pump.
4. **Watchdog**: if `busy` for more than 5 s, call `worker.terminate()`, create a new Worker, re-`init`, and count the restart (shown in the health panel).
5. `worker.onerror` / `onmessageerror` → log, then restart.
6. Worker frame read: `octx.drawImage(bmp,0,0,W,H); bmp.close(); src.data.set(octx.getImageData(0,0,W,H).data)` on an `OffscreenCanvas` with `{ willReadFrequently: true }`.
7. OpenCV C++ exceptions can arrive as **numbers**. Convert them with `cv.exceptionFromPtr?.(e)?.msg ?? String(e)`.
8. Pause the pump on `document.hidden` (background tabs throttle timers).
