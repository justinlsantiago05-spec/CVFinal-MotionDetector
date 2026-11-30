---
name: modern-vanilla-javascript
description: "Write the app as small, dependency-free ES modules with async/await and no framework or bundler. Use when writing or reviewing any JavaScript in public/js/."
---

# Modern vanilla JavaScript

**Roster group:** 3.3 Browser platform · **★ Lead:** `frontend-engineer` · **Shared with:** `opencv-js-expert`, `webassembly-expert`, `indexeddb-expert`, `camera-media-expert`, `qa-test-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Conventions
- `<script type="module" src="/js/main.js">`. Modules: `main.js` (wiring), `camera.js`, `db.js`, `ui/*.js`. **`cv-worker.js` is a classic script** (because of `importScripts`).
- No build step: the files are served as-is from `public/`. Use only syntax supported by current Chrome, Edge, Firefox and Safari.
- `async/await` with `try/catch` at boundaries. Every promise chain is handled (no unhandled rejections).
- Pure functions where possible (pipeline math, slider mapping, pruning count) so QA can unit-test them.
- Constants live in one place (`/js/ui/config.js`, owned by `frontend-engineer`): processing size, fps, defaults, cooldown, `MAX_EVENTS = 50`, opencv URLs (A/B).
- Prefer `addEventListener` and `AbortController` for teardown. Clean up timers, listeners, streams, workers and object URLs on stop.
- JSDoc type comments on exported functions (contracts in `CLAUDE.md`).
- No `eval` / `new Function` in app code.
- Look elements up with `document.getElementById`. Never rely on id-named globals: `window.status` is a built-in string, so `<div id="status">` is not `status` (verified).
