# Expert Roster — Agent Team for the Browser-Only Webcam Motion Detector

**Locked decision:** the whole app runs **in the browser**. It is deployed to **Netlify as a static site**, with **no servers and no API keys**.
- **OpenCV.js** does the computer vision.
- **WebAssembly** makes it fast, and it runs inside a **Web Worker**.
- **IndexedDB** keeps the event library (the "scan library") of motion snapshots.

Everything below is scoped to that decision. The research behind each role is in this `docs/` folder (see [README](README.md)).

---

## 1. The team (12 agents)

| # | Agent ID | Persona | Type | One-line job |
|---|---|---|---|---|
| 1 | `orchestrator` | — | **Required** · lead | Runs the team: turns the goal into a plan and tasks, assigns them to the right expert, sequences the work, enforces the locked decisions, and gates every merge to `main`. |
| 2 | `meta-agent` | — | Required (by request) | Designs and maintains the team itself: writes and tunes each agent's definition, skills and prompts, keeps this roster current, and fixes gaps or overlaps in hand-offs. |
| 3 | `opencv-js-expert` | — | **Required** · core | Owns the computer-vision pipeline (gray → blur → background model → threshold → erode/dilate → contours → boxes → motion %) and tunes it so sensitivity and min-size behave predictably. |
| 4 | `webassembly-expert` | — | **Required** · core | Owns the Wasm runtime: loading `opencv.js` in a classic Web Worker, readiness and timeouts, `cv.Mat` memory discipline, worker messaging, backpressure and watchdog, and an optional slim custom build. |
| 5 | `indexeddb-expert` | — | **Required** · core | Owns persistence: the versioned schema (`events`, `settings`, `history`), safe transactions, Blob snapshots, cooldown, "keep newest 50" pruning, quotas, and reset/recovery. |
| 6 | `ui-designer-apple-liquid-glass` | **Sable** | Required (by request) | Designs the visual layer in Apple's Liquid Glass style: translucent materials, depth, typography, color and motion tokens, the camera view with box overlay, and the event-library grid. |
| 7 | `ux-designer-apple-hig` | **Wren** | Required (by request) | Designs flows and behavior to Apple's Human Interface Guidelines: onboarding, camera-permission priming, system states, slider semantics, alerts, error and empty states, and accessibility. |
| 8 | `camera-media-expert` | — | Browser-only support | Owns `getUserMedia`: camera constraints, permission and error handling, the main-thread frame pump (`createImageBitmap`, transfer to the worker), the overlay canvas, and JPEG snapshot capture. |
| 9 | `frontend-engineer` | — | Browser-only support | Builds the static app shell in vanilla HTML/CSS/ES modules, implements Sable's and Wren's designs, and wires the UI to the camera, worker and database modules. |
| 10 | `qa-test-engineer` | — | Browser-only support | Proves it works: Playwright tests with a fake camera, memory-leak soak tests, IndexedDB retention and upgrade tests, and the DevTools troubleshooting runbook. |
| 11 | `netlify-deploy-expert` | — | Browser-only support | Ships it: `netlify.toml` and `_headers`, the opencv.js size strategy (Netlify's 10 MB guidance), MIME types, immutable caching, HTTPS, deploy previews and post-deploy checks. |
| 12 | `privacy-security-reviewer` | — | Browser-only support | Guarantees "private Ring camera": no network egress of video or images, Permissions-Policy, CSP (`wasm-unsafe-eval`), safe data deletion, and honest privacy messaging. |

### Roles deliberately **not** included (they don't apply to a static, browser-only app)
These are left out because there is nothing for them to do:
- **No servers:** backend/API engineer, server DBA, cloud/DevOps/Kubernetes engineer, SRE/on-call.
- **No accounts:** auth/identity engineer.
- **No API keys:** API-key or secrets manager.
- **No model training:** ML training or data engineer. OpenCV here is classical CV, with no trained models.
- **Not a native app:** native iOS/Android engineer.

Covered by the roster instead:
- **Accessibility:** Wren leads it; Sable, `frontend-engineer` and `qa-test-engineer` share it.
- **Performance:** `webassembly-expert` leads it; `opencv-js-expert` and `qa-test-engineer` share it.
- **Documentation:** each owner keeps their own `docs/` file current; `meta-agent` keeps the roster current.

---

## 2. Ownership map (who owns which files)

| Area / file (proposed layout, see [README](README.md)) | Owner | Reviewers |
|---|---|---|
| Plan, task board, merge gate | `orchestrator` | — |
| `.claude/agents/*.md`, `docs/expert-roster.md` | `meta-agent` | `orchestrator` |
| `public/js/cv-worker.js` — pipeline functions | `opencv-js-expert` | `webassembly-expert`, `qa-test-engineer` |
| `public/js/cv-worker.js` — load/ready, Mat lifecycle, messaging; `public/vendor/opencv-X.Y.Z/` | `webassembly-expert` | `opencv-js-expert`, `netlify-deploy-expert` |
| `public/js/db.js` | `indexeddb-expert` | `qa-test-engineer`, `privacy-security-reviewer` |
| `public/js/camera.js` (stream, frame pump, overlay, snapshot) | `camera-media-expert` | `webassembly-expert`, `ux-designer-apple-hig` |
| `public/index.html`, `public/js/main.js`, `public/js/ui/*` | `frontend-engineer` | Sable, Wren |
| `public/css/tokens.css`, `public/css/app.css`, visual specs | `ui-designer-apple-liquid-glass` (Sable) | Wren, `frontend-engineer` |
| Flows, states, copy, a11y spec (`docs/ux-*.md`) | `ux-designer-apple-hig` (Wren) | Sable, `privacy-security-reviewer` |
| `tests/` (Playwright, soak, IDB) and the DevTools runbook | `qa-test-engineer` | all owners |
| `README.md` | `frontend-engineer` (body); deploy section by `netlify-deploy-expert` | `orchestrator`, `netlify-deploy-expert` |
| `public/how-it-works.html`, `public/resources.html` (copy from Wren in `docs/ux-how-it-works.md`) | `frontend-engineer` | Wren, Sable |
| `tests/fixtures/` | `qa-test-engineer` | all owners |
| `netlify.toml`, `public/_headers` | `netlify-deploy-expert` | `privacy-security-reviewer`, `webassembly-expert` |
| Privacy/security review sign-off | `privacy-security-reviewer` | `orchestrator` |

---

## 3. Skills, and which agents share each skill

**Legend:** ★ marks the **lead** (owner of that skill). The other agents listed also need that skill to do their own work or to review the lead's work.

### 3.1 Team operations
| Skill | What it covers | ★ Lead | Shared with |
|---|---|---|---|
| Planning and task decomposition | Breaking the app into tasks, dependency order, milestones (design → core → integration → test → deploy) | `orchestrator` | `meta-agent` |
| Agent design and prompt engineering | Writing agent definitions, skill files, tool permissions, hand-off contracts; tuning agents that miss | `meta-agent` | `orchestrator` |
| Architecture guardrails | Enforcing the locked decision: browser-only, static Netlify, no servers or keys; OpenCV.js in a worker; IndexedDB | `orchestrator` | `meta-agent`, `privacy-security-reviewer`, `netlify-deploy-expert` |
| Code review and merge gating | Reviewing diffs against docs and acceptance criteria; only green, reviewed work reaches `main` | `orchestrator` | `frontend-engineer`, `qa-test-engineer`, `privacy-security-reviewer` |
| Git/GitHub workflow | Branches, small commits, pushing to `main` when approved | `orchestrator` | **all builder agents** (3–5, 8–12) |
| Project research-docs literacy | Using `docs/01–06` as the source of truth and updating them when decisions change | `meta-agent` | **all agents** |

### 3.2 Computer vision and WebAssembly
| Skill | What it covers | ★ Lead | Shared with |
|---|---|---|---|
| OpenCV.js image-processing pipeline | `cvtColor`, `GaussianBlur`, `absdiff`, `addWeighted`, `threshold`, `erode`/`dilate`/`morphologyEx`, `getStructuringElement` | `opencv-js-expert` | `webassembly-expert`, `qa-test-engineer` |
| Background modeling | Running average (`convertTo` + `addWeighted`, since `accumulateWeighted` isn't in the build) vs `BackgroundSubtractorMOG2` (constructor and `apply` only); warm-up | `opencv-js-expert` | `qa-test-engineer` |
| Contour analysis and motion metrics | `findContours` (RETR_EXTERNAL), `contourArea` filtering, `boundingRect`, `countNonZero` → motion %, N-frame debounce | `opencv-js-expert` | `camera-media-expert` (box scaling), `ux-designer-apple-hig` (what counts as "motion") |
| Slider-to-parameter mapping | Sensitivity → threshold / varThreshold; min-size % → minArea; defaults that feel right | `opencv-js-expert` | `ux-designer-apple-hig`, `frontend-engineer` |
| OpenCV.js build knowledge | Which functions are in the standard build (whitelist), DOM-only helpers (`imshow`/`imread`/`VideoCapture`), `clone()` vs `copyTo` | `opencv-js-expert` | `webassembly-expert` |
| `cv.Mat` lifecycle and Wasm heap memory | Allocate once and reuse; `delete()` every Mat, MatVector, `contours.get(i)`, kernel and MOG2; 1 GB heap cap; leak math | `webassembly-expert` | `opencv-js-expert`, `qa-test-engineer` |
| OpenCV.js loading and readiness | Classic worker plus `importScripts`; Promise-style `cv`; `cv.Mat` check before `onRuntimeInitialized`; load timeout | `webassembly-expert` | `opencv-js-expert`, `netlify-deploy-expert` |
| Custom Emscripten build | `emsdk`, `build_js.py --build_wasm`, trimmed whitelist, `SINGLE_FILE` vs separate `.wasm`, `--simd`; avoid `--threads` | `webassembly-expert` | `opencv-js-expert`, `netlify-deploy-expert` |
| Web Worker architecture and messaging | Message protocol (`init`/`frame`/`settings`/`stop` ↔ `ready`/`result`/`error`), transferables, one frame in flight, always-reply, watchdog restart | `webassembly-expert` | `camera-media-expert`, `frontend-engineer`, `qa-test-engineer` |
| Runtime performance profiling | Per-frame ms budget, FPS targets, background-tab throttling, Chrome Task Manager, Memory and Performance panels | `webassembly-expert` | `opencv-js-expert`, `qa-test-engineer` |

### 3.3 Browser platform
| Skill | What it covers | ★ Lead | Shared with |
|---|---|---|---|
| Media capture (`getUserMedia`) | Constraints, secure context (HTTPS/localhost), every error type (`NotAllowedError`, `NotReadableError`, …), stopping tracks, Permissions-Policy | `camera-media-expert` | `privacy-security-reviewer`, `qa-test-engineer`, `ux-designer-apple-hig` |
| Canvas, ImageBitmap and OffscreenCanvas pixels | `createImageBitmap` resize, `OffscreenCanvas` + `getImageData` in the worker, overlay drawing, `toBlob` JPEG snapshots | `camera-media-expert` | `webassembly-expert`, `opencv-js-expert`, `frontend-engineer` |
| IndexedDB schema and versioning | `open(name, version)`, `onupgradeneeded` migrations, `onblocked`, `onversionchange` close, open timeout | `indexeddb-expert` | `qa-test-engineer` |
| IndexedDB transactions | readwrite scope, auto-commit (no awaiting non-IDB work inside), `oncomplete`/`onabort`, `QuotaExceededError` | `indexeddb-expert` | `qa-test-engineer`, `camera-media-expert` (snapshot before transaction) |
| Retention and storage policy | Cooldown (persisted `lastEventAt`), add-and-prune-to-50 in one transaction, `storage.estimate()`/`persist()`, reset data | `indexeddb-expert` | `ux-designer-apple-hig`, `privacy-security-reviewer` |
| Blob and object-URL handling | Storing JPEG Blobs and thumbnails, `createObjectURL`/`revokeObjectURL` to avoid gallery leaks, download/export | `indexeddb-expert` | `frontend-engineer`, `camera-media-expert` |
| Modern vanilla JavaScript | ES modules, async/await, small dependency-free modules (no framework or bundler needed) | `frontend-engineer` | `opencv-js-expert`, `webassembly-expert`, `indexeddb-expert`, `camera-media-expert`, `qa-test-engineer` |
| Cross-browser and mobile quirks | iOS Safari `playsinline`/`muted`, `requestVideoFrameCallback` fallback, Safari/Firefox differences, incognito storage | `frontend-engineer` | `camera-media-expert`, `qa-test-engineer`, `ui-designer-apple-liquid-glass` |

### 3.4 Design (Apple style)
| Skill | What it covers | ★ Lead | Shared with |
|---|---|---|---|
| Apple Liquid Glass visual design | Translucent layered materials, depth and blur, rounded geometry, vibrant tint over the live camera feed, SF-style system font stack | `ui-designer-apple-liquid-glass` (Sable) | `frontend-engineer` |
| Design tokens and modern CSS | CSS custom properties, `backdrop-filter`, light/dark, `prefers-reduced-transparency`, `prefers-reduced-motion`, responsive layout | `ui-designer-apple-liquid-glass` (Sable) | `frontend-engineer`, `ux-designer-apple-hig` |
| Motion and feedback design | Motion-detected pulse, box styling, event-saved confirmation, cooldown indicator, all with reduced-motion variants | `ui-designer-apple-liquid-glass` (Sable) | `ux-designer-apple-hig`, `frontend-engineer` |
| Apple HIG interaction and flow design | Onboarding, permission priming before the browser prompt, the state machine (Loading OpenCV → Ready → Watching → Motion → Paused/Stopped), the library flow | `ux-designer-apple-hig` (Wren) | `ui-designer-apple-liquid-glass`, `frontend-engineer`, `camera-media-expert` |
| Accessibility (WCAG 2.2 + HIG) | Keyboard and focus, ARIA live region for motion alerts, labeled sliders with value text, contrast on glass, alt text for snapshots | `ux-designer-apple-hig` (Wren) | `ui-designer-apple-liquid-glass`, `frontend-engineer`, `qa-test-engineer` |
| Microcopy and error states | Plain-language messages for camera errors, blocked DB, quota, worker restarts, the incognito caveat; empty library state | `ux-designer-apple-hig` (Wren) | `camera-media-expert`, `indexeddb-expert`, `privacy-security-reviewer` |
| Health panel and recovery UX | Visible fps/ms, "Restart detector" and "Reset app data" with confirmation, storage-used readout | `ux-designer-apple-hig` (Wren) | `webassembly-expert`, `indexeddb-expert`, `frontend-engineer` |

### 3.5 Quality, deployment and trust
| Skill | What it covers | ★ Lead | Shared with |
|---|---|---|---|
| Automated browser testing | Playwright with Chromium flags `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream` (plus a `.y4m` test video), assertions on boxes and events | `qa-test-engineer` | `camera-media-expert`, `frontend-engineer` |
| Soak and leak testing | 10-minute runs with flat memory, worker-crash injection, watchdog recovery | `qa-test-engineer` | `webassembly-expert`, `opencv-js-expert` |
| Storage test scenarios | More than 60 events → exactly 50 kept; cooldown counts; refresh persistence; two-tab version upgrade | `qa-test-engineer` | `indexeddb-expert` |
| DevTools troubleshooting runbook | Application → IndexedDB (refresh, delete entry, clear store, delete database), Storage → Clear site data, Threads, Task Manager | `qa-test-engineer` | `indexeddb-expert`, `webassembly-expert`, `ux-designer-apple-hig` |
| Netlify static hosting | `netlify.toml` (publish `public`, no build), `_headers`, deploy previews, automatic HTTPS, avoiding SPA rewrites | `netlify-deploy-expert` | `webassembly-expert`, `privacy-security-reviewer` |
| Asset delivery: size, MIME and caching | The opencv.js delivery decision (**A** = self-host the full file, **B** = pinned CDN backup; ≈10.4 MB vs Netlify's 10 MB guidance), `application/wasm`, `immutable` on versioned `/vendor/opencv-X.Y.Z/`, default revalidation for app files | `netlify-deploy-expert` | `webassembly-expert` |
| Web security headers and CSP | `Permissions-Policy: camera=(self)`, `nosniff`, `Referrer-Policy`, CSP with `wasm-unsafe-eval` **and `unsafe-eval`** plus `connect-src data:` (both verified as required by opencv.js; report-only first), no COOP/COEP needed | `privacy-security-reviewer` | `netlify-deploy-expert`, `webassembly-expert` |
| Privacy by design | Prove zero network egress of frames or snapshots, local-only data, clear deletion, honest on-screen privacy notice, third-party CDN trade-off | `privacy-security-reviewer` | `ux-designer-apple-hig`, `indexeddb-expert`, `netlify-deploy-expert` |

---

## 4. Skill matrix (at a glance)

Columns: **ORC** orchestrator · **META** meta-agent · **CV** opencv-js-expert · **WASM** webassembly-expert · **IDB** indexeddb-expert · **UI** Sable · **UX** Wren · **CAM** camera-media-expert · **FE** frontend-engineer · **QA** qa-test-engineer · **NET** netlify-deploy-expert · **SEC** privacy-security-reviewer.
★ = lead, ● = shared.

| Skill | ORC | META | CV | WASM | IDB | UI | UX | CAM | FE | QA | NET | SEC |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Planning and task decomposition | ★ | ● | | | | | | | | | | |
| Agent design and prompt engineering | ● | ★ | | | | | | | | | | |
| Architecture guardrails | ★ | ● | | | | | | | | | ● | ● |
| Code review and merge gating | ★ | | | | | | | | ● | ● | | ● |
| Git/GitHub workflow | ★ | | ● | ● | ● | | | ● | ● | ● | ● | ● |
| Research-docs literacy | ● | ★ | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |
| OpenCV.js pipeline | | | ★ | ● | | | | | | ● | | |
| Background modeling | | | ★ | | | | | | | ● | | |
| Contours and motion metrics | | | ★ | | | | ● | ● | | | | |
| Slider-to-parameter mapping | | | ★ | | | | ● | | ● | | | |
| OpenCV.js build knowledge | | | ★ | ● | | | | | | | | |
| `cv.Mat` lifecycle and Wasm memory | | | ● | ★ | | | | | | ● | | |
| OpenCV.js loading and readiness | | | ● | ★ | | | | | | | ● | |
| Custom Emscripten build | | | ● | ★ | | | | | | | ● | |
| Web Worker architecture | | | | ★ | | | | ● | ● | ● | | |
| Runtime performance profiling | | | ● | ★ | | | | | | ● | | |
| Media capture (`getUserMedia`) | | | | | | | ● | ★ | | ● | | ● |
| Canvas, ImageBitmap, OffscreenCanvas | | | ● | ● | | | | ★ | ● | | | |
| IndexedDB schema and versioning | | | | | ★ | | | | | ● | | |
| IndexedDB transactions | | | | | ★ | | | ● | | ● | | |
| Retention and storage policy | | | | | ★ | | ● | | | | | ● |
| Blob and object-URL handling | | | | | ★ | | | ● | ● | | | |
| Modern vanilla JavaScript | | | ● | ● | ● | | | ● | ★ | ● | | |
| Cross-browser and mobile quirks | | | | | | ● | | ● | ★ | ● | | |
| Liquid Glass visual design | | | | | | ★ | | | ● | | | |
| Design tokens and modern CSS | | | | | | ★ | ● | | ● | | | |
| Motion and feedback design | | | | | | ★ | ● | | ● | | | |
| HIG interaction and flow design | | | | | | ● | ★ | ● | ● | | | |
| Accessibility (WCAG 2.2 + HIG) | | | | | | ● | ★ | | ● | ● | | |
| Microcopy and error states | | | | | ● | | ★ | ● | | | | ● |
| Health panel and recovery UX | | | | ● | ● | | ★ | | ● | | | |
| Automated browser testing | | | | | | | | ● | ● | ★ | | |
| Soak and leak testing | | | ● | ● | | | | | | ★ | | |
| Storage test scenarios | | | | | ● | | | | | ★ | | |
| DevTools troubleshooting runbook | | | | ● | ● | | ● | | | ★ | | |
| Netlify static hosting | | | | ● | | | | | | | ★ | ● |
| Asset size, MIME and caching | | | | ● | | | | | | | ★ | |
| Security headers and CSP | | | | ● | | | | | | | ● | ★ |
| Privacy by design | | | | | ● | | ● | | | | ● | ★ |

---

## 5. How the team works together (orchestrator's playbook)

> Implemented as Claude Code project subagents in `.claude/agents/` and skills in `.claude/skills/`; team rules and contracts in `/CLAUDE.md`.

1. **Define:** `meta-agent` creates the agent definitions from this roster. `orchestrator` publishes the plan and acceptance criteria.
2. **Design:** Wren (flows, states, accessibility, copy) works with Sable (Liquid Glass visuals, tokens). `frontend-engineer` builds the static shell.
3. **Core, in parallel:**
   - `webassembly-expert`: worker, loading, memory, protocol.
   - `opencv-js-expert`: pipeline inside that worker.
   - `camera-media-expert`: stream, frame pump, overlay, snapshot.
   - `indexeddb-expert`: `db.js`.
4. **Integrate:** `frontend-engineer` wires the modules to the UI. Sable and Wren review against their specs.
5. **Verify:** `qa-test-engineer` runs the fake-camera end-to-end, soak/leak and storage tests. `privacy-security-reviewer` signs off on zero egress, headers and deletion.
6. **Ship:** `netlify-deploy-expert` deploys and verifies headers, caching and HTTPS. `orchestrator` merges to `main` only after QA and security are green.
7. **Improve:** `meta-agent` reviews hand-off failures and updates agent definitions and this roster.
