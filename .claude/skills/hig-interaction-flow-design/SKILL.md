---
name: hig-interaction-flow-design
description: "Design the user flows and state machine per Apple's Human Interface Guidelines: onboarding, permission priming before the browser prompt, Loading → Ready → Watching → Motion → Paused/Stopped, and the library flow. Use when designing or reviewing any flow, state or interaction."
---

# Apple HIG interaction and flow design

**Roster group:** 3.4 Design (Apple style) · **★ Lead:** `ux-designer-apple-hig` · **Shared with:** `ui-designer-apple-liquid-glass`, `frontend-engineer`, `camera-media-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## App state machine (implement exactly; FE renders it, CAM/WASM emit the events)
`LoadingOpenCV → Ready → RequestingCamera → WarmingUp → Watching ⇄ Motion → (Paused when tab hidden) → Stopped`
Error states: `OpenCVFailed (retry / CDN fallback in progress)`, `CameraDenied`, `CameraBusy`, `NoCamera`, `DBBlocked`, `StorageFull`, `DetectorRestarted`.

## Flows
1. **First run:** a short value prop ("Private motion detection — video never leaves this device"), then a **permission priming card** explaining why the camera is needed, then the user taps "Start camera", then the browser prompt.
2. **Watching:** sliders always reachable. Changes apply immediately (MOG2 mode: on release, with a "re-learning" hint).
3. **Motion event:** debounced alert, saved event toast, cooldown visible.
4. **Library:** newest first. Tap → detail. Delete with confirm and undo toast. "Keeps the latest 50 events".
5. **Settings / health:** fps, processing ms, storage used, Restart detector, Reset app data (destructive confirm).

## HIG principles applied
Clarity (one primary action per screen) · Deference (controls yield to the camera) · Depth (sheets for the library and detail) · Feedback for every action · Forgiveness (undo, confirm destructive actions) · Consistency of terms ("event", never also "scan" or "capture" in the UI).

## Deliverables
`docs/ux-flows.md` (state machine, flows, screens per state, copy deck), reviewed by Sable and `privacy-security-reviewer`.
