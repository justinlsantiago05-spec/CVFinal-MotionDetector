---
name: runtime-performance-profiling
description: "Measure and budget per-frame cost, FPS, memory and background-tab behavior with Chrome Task Manager and the DevTools Performance/Memory panels. Use when the detector is slow, janky, or memory grows."
---

# Runtime performance profiling

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `webassembly-expert` · **Shared with:** `opencv-js-expert`, `qa-test-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Budgets
- Processing 320×240 at a target of 10–15 fps. Worker `ms` per frame under **15 ms** (p95 under 30 ms) on a mid laptop.
- Main thread: no long tasks (>50 ms) during detection. The UI must stay responsive while dragging a slider.
- Memory: the worker's footprint stays flat (±10 %) over 10 minutes.

## Tools
- Report `ms` in every `result`. The health panel shows fps and the p95.
- **Chrome Task Manager** (Shift+Esc; macOS: ⋮ → More tools → Task manager): tab and **dedicated worker** memory footprint.
- **Performance panel**: record 10 s and look for long tasks on the main thread and the worker track.
- **Memory panel**: heap snapshot with the worker selected. A growing ArrayBuffer/Wasm memory means a Mat leak.
- Background tabs: timers are throttled and `requestVideoFrameCallback` may stop. Pause and show a status.

## Levers (in order)
Lower processing resolution → lower fps → smaller blur kernel → fewer morphology iterations → MOG2 `detectShadows=false`.
