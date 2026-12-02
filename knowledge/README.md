# knowledge/: each agent's own reference library

Every agent in `.claude/agents/` has a folder here. Its "Before you answer" section tells it to **read every file in its folder first and prefer it over memory**.

| Folder | What's inside |
|---|---|
| `<agent>/docs/` | Reference notes taken from the **official documentation**. Each note starts with its source link(s) and the retrieval date. Short quotes are in quotation marks; anything verified in this repo is marked "Verified here". |
| `<agent>/examples/` | 2–3 small, **correct worked examples** that show what good looks like. Code examples are self-checking: they print `PASS`/`FAIL`, or set `window.__result` in the browser. |
| `_tools/` | The local static server (`serve.mjs`: correct MIME types, optional CSP and `_headers` support), the Chromium runner (`run-browser-examples.mjs`: fake-camera flags), and `run-all-examples.sh`. |

## Agents and their sources
| Agent | Official sources in `docs/` | Examples |
|---|---|---|
| `opencv-js-expert` | docs.opencv.org 4.13.0: Using OpenCV.js, basic ops / `cv.Mat` + `delete()`, data structures, smoothing, thresholding, morphology, **contours** + features, **Video Analysis** (background subtraction, optical flow, meanshift), video loop; the OpenCV source whitelist | Mat lifecycle + motion pipeline; **running average + absdiff → boxes** on a synthetic moving square; **MOG2** on the same frames (trail, warm-up and re-learning measured) |
| `webassembly-expert` | webassembly.org; MDN WebAssembly concepts, JS API, **Module**, **Memory**, **instantiateStreaming + application/wasm**, Web Workers, transferables; OpenCV/Emscripten build flags | Hand-assembled module + `memory.grow` detaching; streaming vs wrong MIME + Module → worker; **real opencv.js worker with A/B fallback** |
| `indexeddb-expert` | MDN IndexedDB terminology, **open/versions**, **onupgradeneeded**, **onblocked**, versionchange, **transactions**, **object stores**, **indexes**, cursors, **Blobs**, **storage quotas**, `estimate()`; **Chrome DevTools IndexedDB** | Upgrades + versionchange + blocked; Blob event save with cooldown + keep-50 in one transaction; newest-first cursor + estimate + reset |
| `camera-media-expert` | MDN getUserMedia, MediaStreamTrack, createImageBitmap, requestVideoFrameCallback, toBlob | Start/stop + error mapping; frame pump with one frame in flight; snapshot with scaled boxes |
| `frontend-engineer` | MDN JS modules, ARIA live regions, object URLs; HIG sliders; MDN workers | UI state machine (Node); accessible sliders + live region; gallery without object-URL leaks |
| `qa-test-engineer` | Playwright network, launch/permissions/addInitScript, accessibility (axe); WebRTC fake-media flags; Chrome DevTools memory + IndexedDB | Fake-camera E2E + denied path; opencv A/B fallback via `route`; network egress audit with a negative control |
| `netlify-deploy-expert` | Netlify netlify.toml, custom headers, rewrites/shadowing/SPA, large files, caching; MDN Wasm MIME, secure contexts | `netlify.toml` + `_headers`; header-rule checker; curl verification script |
| `privacy-security-reviewer` | MDN CSP `script-src` / `worker-src`, Permissions-Policy, getUserMedia security, storage privacy; Apple HIG Privacy | **CSP vs Wasm/opencv.js** probe; static egress scanner; privacy review record |
| `ui-designer-apple-liquid-glass` (Sable) | **Apple HIG**: Materials (Liquid Glass), Color, Typography, Layout, Motion, Accessibility; WCAG 1.4.3 / 2.5.8 | Contrast-on-glass calculator; tokens.css; glass control bar (self-checking) |
| `ux-designer-apple-hig` (Wren) | **Apple HIG**: Onboarding, Privacy, Alerts, Feedback, Writing, Sliders, Accessibility; MDN live regions; WCAG 2.5.8 | State machine + flows; permission priming; copy deck + HIG copy linter |
| `orchestrator` | Claude Code docs: subagents (delegation, fresh context, parallel runs, resume), CLAUDE.md memory, skills preloading | Phase 3 parallel wave; routing a HANDOFF; merge-gate record |
| `meta-agent` | Claude Code docs: subagent frontmatter, skill frontmatter, CLAUDE.md/rules, subagent context | Anatomy of a good agent; anatomy of a good skill; **team validator** |

## Run the examples
```bash
OPENCV_JS=/path/to/opencv.js bash knowledge/_tools/run-all-examples.sh
```
- **Uses the pre-installed Chromium** through Playwright. Camera examples use `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`.
- **OpenCV examples need an `opencv.js`.** Set `OPENCV_JS`, or commit the decision-A file at `public/vendor/opencv-4.12.0/opencv.js`. They were verified with the prebuilt 4.12.0 build from npm (`@techstark/opencv-js`), the same build as CDN fallback B; docs.opencv.org downloads were blocked in the research environment.
- **The Netlify header checks run against a local server** that applies the same `_headers` file. Point `03-verify-headers.sh` at a real deploy with `BASE=https://…`.

## Corrections the examples forced (now fixed in skills and docs)
1. **opencv.js `Module.then` trap:** returning, awaiting or resolving `cv` loops forever and hangs the tab. Delete `cv.then` first.
2. **`importScripts` error type:** a 404 *or a `text/html` response* throws `NetworkError` (strict MIME check). Only JS-typed garbage throws `SyntaxError`.
3. **CSP for opencv.js:** it needs `'unsafe-eval'` (Embind) as well as `'wasm-unsafe-eval'`, plus `connect-src data:` (single-file build).
4. **IndexedDB upgrade gates:** gate each step on `oldVersion < n <= newVersion`. Awaiting inside a transaction gives `InvalidStateError` in Chrome.
5. **Debounced settings save:** merge pending changes, or the other slider's value is lost. `window.status` shadows `id="status"`.
6. **Headless Chromium camera:** without the fake-UI flag the error is `NotSupportedError`, and permission APIs don't simulate denial. Stub with `addInitScript`.
7. **Background model trade-off (measured):** with a 5×5 blur and no erode, the running average left a ghost trail of up to 38 px; with the shipped 21×21 blur plus erode it is 1–3 px. MOG2's boxes are tight (2–4 px). A new or recreated MOG2 marks the first frame as shadow (127, or 255 for an all-black frame), which the threshold at 200 removes; it still needs a warm-up (30 frames) after start and every sensitivity change, for auto-exposure and a young model.
8. **Contrast on glass:** 0.72-opacity glass with the system-blue accent failed over a bright or dark camera (2.8:1). Dark-mode filled buttons need their own `--on-accent` color.
