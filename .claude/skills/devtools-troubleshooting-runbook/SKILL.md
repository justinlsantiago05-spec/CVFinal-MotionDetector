---
name: devtools-troubleshooting-runbook
description: "Maintain and use the Chrome DevTools runbook for hangs and bad data: Application → IndexedDB (refresh, delete entry, clear store, delete database), Storage → Clear site data, Threads, Task Manager, camera permission reset. Use when diagnosing a stuck app or writing user help."
---

# DevTools troubleshooting runbook

**Roster group:** 3.5 Quality, deployment and trust · **★ Lead:** `qa-test-engineer` · **Shared with:** `indexeddb-expert`, `webassembly-expert`, `ux-designer-apple-hig`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Runbook (docs/06 §2, from Chrome's IndexedDB docs)
- Open DevTools: F12 / Ctrl+Shift+I / Cmd+Option+I.
- **Application → Storage → IndexedDB → motion-detector**: shows origin and version. Click a store to see entries (data does **not** auto-refresh, so click **Refresh** / **Refresh database**). Select a row → **Delete selected**. **Clear object store**. **Delete database** (close other tabs first).
- **Application → Storage → Clear site data** (IndexedDB checked; also Cache storage and Unregister service workers if any).
- **Console** context dropdown → select the worker to inspect `cv`. **Sources → Threads** to pause the worker.
- **Task Manager** (Shift+Esc): worker memory footprint (leak check).
- Camera: site-info icon → Camera → Allow / Reset permission; `chrome://settings/content/camera`.
- Stale files: right-click reload → **Empty cache and hard reload**.

## Symptom → first action
"Loading…" forever → Network tab: is opencv.js 200 with a JavaScript content-type? Then Console. · Boxes frozen → Console (worker) + health panel restart count. · "Close other tabs" → close tabs, else Delete database. · Slow / crash → Task Manager memory.

Wren turns this into user-facing help text; QA keeps it accurate after every release.
