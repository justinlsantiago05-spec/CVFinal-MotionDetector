---
name: slider-parameter-mapping
description: "Map the Sensitivity (1–100) and Minimum size (% of frame) sliders to OpenCV parameters, with defaults that feel right. Use when wiring or tuning the sliders or explaining what they do."
---

# Slider-to-parameter mapping

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `opencv-js-expert` · **Shared with:** `ux-designer-apple-hig`, `frontend-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Mappings (docs/01 §5)
| Slider | Range / default | Mode A (running avg) | Mode B (MOG2) |
|---|---|---|---|
| Sensitivity `s` | 1–100, **50** | `T = round(60 - 0.5·s)` → 60…10 (50 → 35) | `varThreshold = round(64 - 0.56·s)` → ~64…8 (recreate MOG2 on release) |
| Minimum size | 0.1 %–10 % of frame, **1 %** | `minAreaPx = pct/100 · W · H` | same |

- Sensitivity is an **integer** (the worker rounds it, so 50.4 never rebuilds MOG2). MOG2 mask threshold is 200 (shadows = 127 are dropped).
- Motion state: `motionPct ≥ 1 %` for **3 consecutive frames** (`TRIGGER_PCT`, `DEBOUNCE_FRAMES`).
- Higher sensitivity → lower threshold → more pixels count as change.
- Store **percent**, not pixels, so the setting is resolution-independent.
- Send settings to the worker as `{type:'settings', settings:{sensitivity, minSizePct, mode}}` (contract in `CLAUDE.md`).
- Persist to IndexedDB debounced ~300 ms, not on every `input` event. **Merge pending changes** (`Object.assign(pending, partial)`): a debounce that keeps only the last call lost the other slider's value (verified, `knowledge/frontend-engineer/examples/02`).

## UX copy (Wren)
- Sensitivity: "Higher catches subtle movement but may react to lighting changes."
- Minimum size: "Ignore movement smaller than this part of the picture."
- Show the live value (e.g. "1.0 % of frame") and expose it via `aria-valuetext`.
