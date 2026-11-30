---
name: architecture-guardrails
description: "Enforce the locked architecture of the motion detector: browser-only, static Netlify site, no servers or API keys, OpenCV.js in a Web Worker, IndexedDB storage, opencv.js self-hosted with CDN fallback. Use when reviewing any plan, dependency, diff or proposal that could change the architecture."
---

# Architecture guardrails

**Roster group:** 3.1 Team operations · **★ Lead:** `orchestrator` · **Shared with:** `meta-agent`, `netlify-deploy-expert`, `privacy-security-reviewer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Locked decisions (reject anything that breaks them)
1. **100 % in the browser.** No backend, no serverless functions, no Netlify Functions or Edge Functions, no database server.
2. **No API keys, no accounts, no analytics** that send camera data. Video frames and snapshots **never leave the device**.
3. **Static Netlify site**: `public/` is the publish dir, with no build step required (plain HTML/CSS/ES modules).
4. **OpenCV.js does all CV**, compiled to **WebAssembly**, running in a **classic Web Worker** (`importScripts`). The camera stays on the main thread.
5. **IndexedDB** stores the event (scan) library, settings and history. Keep the **newest 50** events, with a **cooldown** between saves.
6. **opencv.js delivery: A = self-host** the full prebuilt file at `public/vendor/opencv-4.13.0/opencv.js` (primary). **B = pinned jsDelivr CDN** (`@techstark/opencv-js@4.12.0-release.1`) as the **runtime fallback** only.
7. No framework or bundler unless the orchestrator approves it. Never add one just for convenience.

## Red flags
- `fetch()`/`XMLHttpRequest`/`navigator.sendBeacon`/WebSocket to any origin other than self or the pinned CDN.
- Any new third-party `<script>`.
- `type: 'module'` worker for OpenCV, or `cv.imshow` inside the worker.
- `--threads` OpenCV build (it needs COOP/COEP).

## Done when
- [ ] The change is consistent with all 7 decisions, or the orchestrator has recorded an explicit, user-approved exception.
