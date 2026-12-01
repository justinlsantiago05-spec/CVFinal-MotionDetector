---
name: cv-mat-lifecycle-wasm-memory
description: "Prevent memory leaks in the per-frame loop: allocate Mats once, delete every Mat/MatVector/contours.get(i)/kernel/MOG2, respect the 1 GB Wasm heap. Use whenever code creates OpenCV objects or memory grows over time."
---

# cv.Mat lifecycle and Wasm heap memory

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `webassembly-expert` · **Shared with:** `opencv-js-expert`, `qa-test-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Why (docs/02 §2)
- Mat pixel data lives in the **Emscripten/Wasm linear memory**. JS GC **cannot** free it, so you must call `.delete()`.
- Link flags: `TOTAL_MEMORY=128MB`, `ALLOW_MEMORY_GROWTH=1`, `WASM_MEM_MAX=1GB`. One leaked 640×480 RGBA Mat per frame at 15 fps (18 MB/s) hits the cap in **~1 minute**. Emscripten then aborts and the worker must be recreated.

## Rules
1. Allocate persistent Mats in `allocate(w, h)`: `src, gray, gray32, bg32, bg8, diff, mask, kernel, contours, hierarchy`. Reuse them every frame.
2. Any temporary Mat inside the loop goes in `try { … } finally { m.delete(); }`.
3. Delete **every** `contours.get(i)` result.
4. `disposeAll()` deletes everything (guard with `m && !m.isDeleted()`). Call it on stop, resize, MOG2 swap and before `allocate`.
5. Never `new cv.Mat()` without a matching delete path. Review diffs for this specifically.
6. Main thread mirrors: `bitmap.close()` after drawing; `URL.revokeObjectURL` for gallery images.

## Verify
- With `?debug=1`, post `{type:'debug-stats'}`: `liveHandles` counts every live Embind object. Shipped steady state is **10 for running-average and 11 for MOG2** (the extra one is the MOG2 object). It must stay constant across frames and be 0 after `stop`. A frame error, a failed `init` and a MOG2 swap must not change it.
- Dev counter: wrap Mat creation and deletion and assert `live === persistentCount` after each frame.
- Chrome Task Manager: the worker's memory footprint is flat over 10 minutes (see `soak-leak-testing`).
