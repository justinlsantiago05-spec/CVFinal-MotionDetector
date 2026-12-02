---
name: opencv-js-pipeline
description: "Implement the per-frame OpenCV.js pipeline: cvtColor, GaussianBlur, absdiff/addWeighted, threshold, erode/dilate/morphologyEx, getStructuringElement. Use when writing or debugging the motion pipeline inside the worker."
---

# OpenCV.js image-processing pipeline

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `opencv-js-expert` · **Shared with:** `webassembly-expert`, `qa-test-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Pipeline (docs/01 §1)
`RGBA → cv.cvtColor(COLOR_RGBA2GRAY) → cv.GaussianBlur(21×21) → background model → cv.threshold(THRESH_BINARY) → cv.erode ×1 → cv.dilate ×2 → findContours`

## Signatures (OpenCV.js tutorials, read at 4.13.0; shipped build is 4.12.0)
- `cv.cvtColor(src, dst, cv.COLOR_RGBA2GRAY)`. Canvas pixels are **RGBA**, not BGR.
- `cv.GaussianBlur(src, dst, new cv.Size(k, k), 0)`. `k` must be **odd**.
- `cv.absdiff(a, b, dst)`: same size and type (`CV_8UC1`).
- `cv.threshold(src, dst, T, 255, cv.THRESH_BINARY)`.
- `cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3))` returns a Mat. **Create it once and delete it on stop.**
- `cv.erode(src, dst, kernel, new cv.Point(-1, -1), iterations)` / `cv.dilate(...)` / `cv.morphologyEx(src, dst, cv.MORPH_OPEN, kernel)`.

## Rules
- Write into **pre-allocated persistent Mats** (see `cv-mat-lifecycle-wasm-memory`). In-place (`src === dst`) is fine for blur, threshold and morphology.
- Processing size is 320×240 at 10–15 fps. Never process the full camera resolution.
- Do not call `cv.imshow`, `cv.imread` or `cv.VideoCapture` in the worker (they need the DOM).
- Expose a pure function `processFrame(srcRGBA, settings) → { boxes, motionPct, motionAreaPx }` so QA can test it with synthetic frames.

## Done when
- [ ] A synthetic test (black frame, then a frame with a white 70×90 rectangle) yields one box roughly matching the rectangle.
- [ ] Per-frame time is under 15 ms at 320×240 on a mid laptop.
