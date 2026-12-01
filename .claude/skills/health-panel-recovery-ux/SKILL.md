---
name: health-panel-recovery-ux
description: "Design and wire the in-app health panel (fps, processing ms, last reply, restarts, OpenCV source, DB status, storage used) and the recovery actions Restart detector and Reset app data. Use when building diagnostics or recovery features."
---

# Health panel and recovery UX

**Roster group:** 3.4 Design (Apple style) · **★ Lead:** `ux-designer-apple-hig` · **Shared with:** `webassembly-expert`, `indexeddb-expert`, `frontend-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Panel contents (a glass sheet from a small "i" button)
| Field | Source |
|---|---|
| OpenCV version and source (self-hosted / CDN backup) | `ready{version, source}` (WASM) |
| Detector fps, processing ms (avg / p95) | `result.ms`, pump timing (WASM/FE) |
| Seconds since last worker reply, restart count | watchdog (WASM) |
| Camera resolution | `video.videoWidth×videoHeight` (CAM) |
| Database status (open / blocked / closed) | `db.js` events (IDB) |
| Events stored / 50, storage used | `listEvents().length`, `navigator.storage.estimate()` (IDB) |

## Recovery actions
- **Restart detector:** terminate and recreate the worker, re-init, keep the camera running.
- **Reset app data:** destructive confirm → `resetAllData(db, {onComplete})`. If it returns `'deleted'`, reload. If it returns `'blocked'` (NOT yet deleted), show `states.ResetBlocked` ("Close other tabs of this app") and wait for `onComplete('deleted')`; reload only then (`'error'` shows the error state). "Try again" must not call `deleteDatabase` again while the first delete is still queued; it only re-shows the waiting state.
- Link to "Troubleshooting" help text that mirrors docs/06 (DevTools steps) in user language.

## Rules
The panel must keep working when the detector is broken (it is plain DOM and never depends on the worker). Values update at most 2×/s.
