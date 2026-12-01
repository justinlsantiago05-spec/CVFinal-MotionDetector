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
- Shipped additive error fields: `op` (the message type that failed, or `'messageerror'`), `source` (on load errors) and a **`t` echo on frame errors**.

## Rules
1. **Classic worker**: `new Worker('/js/cv-worker.js')`. `importScripts` is unavailable in module workers.
2. **One frame in flight**: the main thread sets `busy = true` on send. It clears `busy` **only** on a reply whose `t` matches the in-flight frame, or on `op:'messageerror'` (a frame that could not be deserialized, `t:null`). Errors for init/settings/reset/stop never clear it. Drop frames while busy. Never queue.
3. **Always reply**: wrap every `onmessage` branch in `try/catch` and post `error` on failure. A missing reply freezes the pump.
4. **Watchdog**: if `busy` for more than 5 s, call `worker.terminate()`, create a new Worker, re-`init`, and count the restart (shown in the health panel).
5. `worker.onerror` / `onmessageerror` → log, then restart.
5a. **Frames before `ready`** get a non-fatal `error{stage:'frame'}` and are dropped; the client must not send frames until `ready`. init/settings/reset/stop sent earlier are queued.
5b. **A failed `init`** (`error{stage:'init', op:'init'}`) disposes everything and leaves the worker **un-inited**: every later frame errors until a successful `init`.
5c. **Fatal errors**: `fatal` with `stage:'load'` → recreate with `?opencv=cdn`. `fatal` with any other stage → terminate and recreate, capped at **3 restarts in 60 s**, then stop and show the error.
5d. **Debug hooks** (only with `?debug=1`): `debug-stats` (returns `liveHandles`, `byType`, heap bytes), `debug-hang` (frames never answered, tests the watchdog), `debug-throw` (next frame throws an OpenCV error), `debug-abort` (next frame aborts the Wasm runtime, tests the fatal restart). Without `?debug=1` they are ignored.
6. Worker frame read: `octx.drawImage(bmp,0,0,W,H); bmp.close(); src.data.set(octx.getImageData(0,0,W,H).data)` on an `OffscreenCanvas` with `{ willReadFrequently: true }`.
7. OpenCV C++ exceptions can arrive as **numbers**. Convert them with `cv.exceptionFromPtr?.(e)?.msg ?? String(e)`.
8. Pause the pump on `document.hidden` (background tabs throttle timers).
