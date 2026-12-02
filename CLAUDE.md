# CLAUDE.md — Webcam Motion Detector (CV Final Project)

A private, browser-only "Ring camera":
1. The user turns on their webcam.
2. **OpenCV.js** (OpenCV compiled to **WebAssembly**, running in a **Web Worker**) compares each frame to the background, cleans up noise, and draws boxes around moving objects using contours.
3. When motion is big enough, it saves a **motion event** (original + boxed-result JPEGs, thumbnail, timestamp, motion size) to an **IndexedDB** event library that survives refreshes.
4. Sliders: **Sensitivity** and **Minimum size**.
5. A **cooldown** limits how often events are saved, and only the **newest 50** are kept.

## Locked decisions (do not change without the user)
1. **100 % in the browser.** It is deployed to **Netlify as a static site**, with **no servers, no serverless functions, and no API keys**. Video and snapshots never leave the device.
2. **OpenCV.js does the computer vision** in a **classic Web Worker** (`importScripts`). The camera is opened on the main page and frames are transferred to the worker.
3. **IndexedDB** (`motion-detector` v1: `events`, `settings`, `history`) is the event library. It keeps the newest 50 events, with a cooldown between saves.
4. **opencv.js delivery:**
   - **A (primary):** self-host OpenCV.js **4.12.0** (`@techstark/opencv-js@4.12.0-release.1`, 10,872,779 bytes, SHA-256 `bd0c3e6448043de04f6a64a12cb7b759f78c3ab8f7c35c9f2e0f71c88bb17103`) at `public/vendor/opencv-4.12.0/opencv.js`.
   - **B (backup):** if A fails to load, the worker loads the same version from the pinned CDN `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js`.
   - Why 4.12.0 and not 4.13.0: the user instructed "if the official 4.13.0 file can't be downloaded, self-host the tested 4.12 build instead and pin the CDN backup to the same version." docs.opencv.org downloads are blocked, so this is the approved fallback.
   - Known risk: the file is about 10–11 MB, and Netlify says files over 10 MB may fail to upload. If the deploy fails, stop and ask the user.
5. Plain HTML, CSS and ES modules from `public/`. No framework, no bundler, no build step.

Research and rationale: `docs/README.md` (index) and `docs/01`–`06`. Team definition: `docs/expert-roster.md`.

---

## The agent team (`.claude/agents/`)

| Agent | Name · model | One-line job |
|---|---|---|
| `orchestrator` | **Theo** · `opus` | Runs the team: plans, assigns, sequences, **runs experts in parallel**, routes all hand-offs, enforces decisions, gates merges to `main`. |
| `meta-agent` | **Ada** · `sonnet` | Designs and maintains the team itself: agent definitions, skills, prompts, this file's team sections, and the roster. |
| `opencv-js-expert` | **Iris** · `opus` | CV pipeline: gray → blur → background model → threshold → erode/dilate → contours → boxes → motion %; slider tuning. |
| `webassembly-expert` | **Kai** · `opus` | Wasm runtime: opencv.js loading (A/B) in the worker, readiness, `cv.Mat` memory, messaging, backpressure, watchdog. |
| `indexeddb-expert` | **Dex** · `sonnet` | Persistence: schema and versions, transactions, Blob snapshots, cooldown, keep-newest-50, quota, reset. |
| `ui-designer-apple-liquid-glass` | **Sable** · `sonnet` | Liquid Glass visual design: materials, depth, typography, tokens, camera view, event grid. |
| `ux-designer-apple-hig` | **Wren** · `sonnet` | HIG flows and behavior: onboarding, permission priming, states, sliders, alerts, errors, accessibility. |
| `camera-media-expert` | **Lena** · `sonnet` | `getUserMedia`, frame pump to the worker, overlay canvas, JPEG snapshots. |
| `frontend-engineer` | **Milo** · `sonnet` | Static app shell in vanilla HTML/CSS/JS. Implements the designs and wires up the modules. |
| `qa-test-engineer` | **Quinn** · `sonnet` | Playwright with a fake camera, soak and leak tests, IndexedDB tests, DevTools runbook. |
| `netlify-deploy-expert` | **Nash** · `haiku` | `netlify.toml`/`_headers`, opencv.js delivery (A + B), MIME, caching, HTTPS, post-deploy checks. |
| `privacy-security-reviewer` | **Vera** · `sonnet` | Zero egress, Permissions-Policy, CSP (`wasm-unsafe-eval`), real deletion, honest privacy copy. |

Each agent's model (`model:` field), first name and personality are listed in `docs/agent-brains.md` and written into the **"Who you are"** section of its file. Each agent preloads its skills from `.claude/skills/` through the `skills:` frontmatter field. There are 39 skills, one per row of `docs/expert-roster.md` §3. Each SKILL.md names its ★ lead and the agents that share it, matching the §4 matrix.

## Each agent's knowledge (`knowledge/<agent>/`)
- Every agent has `knowledge/<agent>/docs/` (notes from the official docs, each with its source link) and `knowledge/<agent>/examples/` (verified worked examples).
- Every agent file has a **"Before you answer"** section: read every file in your knowledge folder first, prefer it over memory, and end every answer with a **confidence score (0–100 %)**. Anything **below 85 %** is flagged `NEEDS REVIEW (<85%)` for the user instead of guessed.
- Run all examples with `OPENCV_JS=/path/to/opencv.js bash knowledge/_tools/run-all-examples.sh`. Validate the team wiring with `python3 knowledge/meta-agent/examples/03-validate-team.py`.
- See `knowledge/README.md` for the corrections these examples forced (opencv `Module.then` trap, CSP needs `'unsafe-eval'` + `connect-src data:`, IndexedDB upgrade gates).

## How the team works

### The orchestrator runs experts in parallel
- For any multi-step work, **delegate to `orchestrator`**. You can also run it as the main agent with `claude --agent orchestrator`.
- The orchestrator splits work into **waves**. Every task in a wave is **file-disjoint** (see the ownership table) and depends only on **frozen contracts** (below).
- It launches all of a wave's experts **at the same time**: several Agent tool calls in one message. It waits for their hand-offs, then starts the next wave.

### Agents hand work to each other through the orchestrator (hub-and-spoke)
- **Only `orchestrator` can launch agents.** Every other agent has `disallowedTools: Agent`, so experts never call or message each other directly.
- Every expert finishes with a **`HANDOFF` block**:
  ```
  HANDOFF
  agent: … | task: … | status: DONE | PARTIAL | BLOCKED
  summary: … | files_changed: … | commits: … | tests: …
  contract_changes: … | needs_from: <agent: what> | review_requested_from: …
  risks: … | confidence: NN% (evidence) | doc_updates: …
  ```
- The orchestrator reads the block. It routes `needs_from` and review requests to the right agents, approves or rejects `contract_changes`, and re-plans on `BLOCKED`. The routing path is always *expert → orchestrator → next expert*.
- Agents edit **only the files they own**. Changes needed in someone else's file go into `needs_from`.
- Only the orchestrator merges or pushes to `main`. It does so after the merge gate: owner `DONE`, reviewers done, QA green, privacy sign-off where relevant, and every HANDOFF at `confidence` ≥ 85 % (anything lower goes to the user).

## File ownership (from `docs/expert-roster.md` §2)

| Area / file | Owner | Reviewers |
|---|---|---|
| Plan, task board, merge gate | `orchestrator` | — |
| `.claude/agents/*.md`, `docs/expert-roster.md` | `meta-agent` | `orchestrator` |
| `public/js/cv-worker.js`: pipeline functions (section `// === PIPELINE (opencv-js-expert) ===`) | `opencv-js-expert` | `webassembly-expert`, `qa-test-engineer` |
| `public/js/cv-worker.js`: load/ready, Mat lifecycle, messaging; `public/vendor/opencv-X.Y.Z/` | `webassembly-expert` | `opencv-js-expert`, `netlify-deploy-expert` |
| `public/js/db.js` | `indexeddb-expert` | `qa-test-engineer`, `privacy-security-reviewer` |
| `public/js/camera.js` (stream, frame pump, overlay, snapshot) | `camera-media-expert` | `webassembly-expert`, `ux-designer-apple-hig` |
| `public/index.html`, `public/js/main.js`, `public/js/ui/*` | `frontend-engineer` | Sable, Wren |
| `public/css/tokens.css`, `public/css/app.css`, visual specs (`docs/ui-spec.md`) | `ui-designer-apple-liquid-glass` (Sable) | Wren, `frontend-engineer` |
| Flows, states, copy, a11y spec (`docs/ux-*.md`) | `ux-designer-apple-hig` (Wren) | Sable, `privacy-security-reviewer` |
| `tests/` (Playwright, soak, IDB) and the DevTools runbook | `qa-test-engineer` | all owners |
| `README.md` | `frontend-engineer` (body); deploy section by `netlify-deploy-expert` | `orchestrator`, `netlify-deploy-expert` |
| `public/how-it-works.html`, `public/resources.html` (copy from Wren: `docs/ux-how-it-works.md`) | `frontend-engineer` | Wren, Sable |
| `tests/fixtures/` | `qa-test-engineer` | all owners |
| `netlify.toml`, `public/_headers` | `netlify-deploy-expert` | `privacy-security-reviewer`, `webassembly-expert` |
| Privacy/security review sign-off (`docs/privacy-review.md`) | `privacy-security-reviewer` | `orchestrator` |

`.claude/skills/*` and the team sections of this file are maintained by `meta-agent`.

`cv-worker.js` has two owners. `webassembly-expert` creates the skeleton and the marked pipeline section first. Then `opencv-js-expert` fills in only that section. These two tasks run one after the other; the rest of the wave runs in parallel.

## Playbook (from `docs/expert-roster.md` §5)

| Phase | Agents (‖ = run in parallel) | Exit criteria |
|---|---|---|
| 1 Define | `meta-agent` ‖ `orchestrator` (plan, acceptance criteria, freeze contracts) | Agents/skills current; contracts below frozen |
| 2 Design | Wren ‖ Sable ‖ `frontend-engineer` (static shell) | `docs/ux-flows.md`, `docs/ui-spec.md`, `tokens.css`, shell renders |
| 3 Core | `webassembly-expert` → `opencv-js-expert` (same file, in sequence) ‖ `camera-media-expert` ‖ `indexeddb-expert` | Each module passes its own tests against the contracts |
| 4 Integrate | `frontend-engineer` wires the modules → Sable ‖ Wren review | End-to-end works on `localhost` |
| 5 Verify | `qa-test-engineer` ‖ `privacy-security-reviewer` | QA green and privacy sign-off |
| 6 Ship | `netlify-deploy-expert` → `orchestrator` merges to `main` | Live HTTPS URL verified; opencv source = self |
| 7 Improve | `meta-agent` | Hand-off failures fixed in agents/skills/roster |

## Contracts (frozen before Phase 3; change only via the orchestrator)

**Worker messages** (`camera.js` ⇄ `cv-worker.js`; classic worker, `new Worker('/js/cv-worker.js')`, or `'/js/cv-worker.js?opencv=cdn'` to force B)
- main → worker:
  - `{type:'init', w, h, settings}`
  - `{type:'frame', bmp, t}`, where `bmp` is an `ImageBitmap` **transferred** to the worker
  - `{type:'settings', settings}`
  - `{type:'reset'}`
  - `{type:'stop'}`
- worker → main:
  - `{type:'ready', version, source:'self'|'cdn'}`
  - `{type:'result', boxes:[{x,y,width,height}], motionPct, motionAreaPx, state:'warming-up'|'watching'|'motion', ms, w, h, t}`
  - `{type:'error', message, fatal, stage:'load'|'init'|'frame'}`
    - Additive (approved): `op` (the failing message type, or `'messageerror'`), `source:'self'|'cdn'` on load errors, and `t` echoed on frame errors (`null` for messageerror). Settings/reset/stop failures use `stage:'init'`; frames after a load failure get `stage:'load'`. Under `?debug=1` only: `debug-stats`, `debug-hang`, `debug-throw`, `debug-abort` (main ignores unknown types).
- `settings = {sensitivity: 1–100, minSizePct: 0.1–10, mode: 'running-average'|'mog2'}`. Default `mode` is `'running-average'`; MOG2 is optional.
- `state:'warming-up'` is reported during MOG2 warm-up after start **and after every sensitivity change** (MOG2 is recreated). **No alerts and no event saves while `state === 'warming-up'`.**
- Rules:
  - **One frame in flight.** The worker **always replies** to every frame, even on error.
  - The main thread restarts the worker if it gets no reply for 5 s.
  - If there is no `ready` within 45 s, the main thread recreates the worker with `?opencv=cdn`.

**`db.js` exports** (ES module)
- `openDB({onBlocked, onVersionChange, onClose, timeoutMs}?)` (all optional; rejects with `DBOpenTimeout`)
- `saveMotionEvent(db, event, makeBlobs) → id | null` (null = within cooldown). `makeBlobs()` is awaited **before** the transaction and must provide Blob `result` and Blob `thumb` (`original` optional), else `TypeError` and the cooldown is restored. Only allowlisted fields are stored. The cooldown is enforced inside the write transaction (holds across tabs). Optional 4th arg `{onQuotaPruned}`; throws `StorageFullError` if quota still fails.
- Event record: `{id, timestamp, name, motionPercent, motionAreaPx, boxCount, boxes, frameSize:{w,h}, settings:{sensitivity,minSizePct,mode}, original: Blob (JPEG frame), result: Blob (JPEG frame with boxes drawn), thumb: Blob}`. Default `name` is like "Motion at 14:03:22"; the user can rename it.
- `renameEvent(db, id, name)`
- `listEvents(db, {limit}) → newest first` (`limit`: non-negative integer, or omit for all; else `RangeError`)
- `getEvent(db, id)`
- `deleteEvent(db, id)`
- `deleteEvents(db, ids)` (batch delete in one transaction; missing ids ignored)
- `restoreEvent(db, record) → id` (Undo: `put` the full record a delete returned, same id and allowlisted fields only; does not touch the cooldown; prunes to 50 in the same transaction). Deletes are immediate; Undo keeps the record in memory and calls this, so nothing depends on a pagehide flush (privacy finding V1).
- `clearEvents(db)`
- `getSettings(db)`
- `saveSettings(db, partial)` (validates and coerces; silently drops invalid values: sensitivity 1–100, minSizePct 0.1–10, mode `running-average|mog2`, cooldownMs ≥ 0)
- `startSession(db) → id`
- `endSession(db, id, stats)`
- `estimateStorage()`
- `resetAllData(db, {onComplete} = {}) → 'deleted' | 'blocked'` (`'blocked'` = NOT yet deleted; `onComplete('deleted'|'error')` fires once the queued delete finishes)

**`camera.js` exports** (ES module)
- `startCamera(videoEl, constraints?, {signal, onEnded}?) → stream` (aborting `signal` rejects promptly with `AbortError`, even while the permission prompt is open; `onEnded` fires if the video track ends mid-session (CameraLost); exactly one silent retry with `{video:true}` on `OverconstrainedError`; a `play()` rejection is not surfaced as `NotAllowedError`)
- `stopCamera(stream)`
- `createDetector({video, overlay, width:320, height:240, fps:12, settings, onReady, onResult, onError, onRestart(count, reason), onFallback, autoDraw (default true), workerUrl, timeouts (test-only)}) → {start(), stop(), updateSettings(s), restart(), reset(), retryLoad(), stats()}`. `reset()` posts `{type:'reset'}` and is also called automatically when a hidden tab becomes visible. `retryLoad()` retries loading with the primary source first and does not count as a restart. `stats()` also returns `paused`.
- `drawBoxes(overlay, boxes, srcW, srcH)`
- `captureSnapshot(video, boxes, srcW, srcH, {width:640, quality:0.7}) → Promise<Blob>` (the **original** frame, no boxes)
- `captureResult(video, boxes, srcW, srcH, {width:640, quality:0.7}) → Promise<Blob>` (frame with boxes drawn)
- `captureThumbnail(video, {width:160}) → Promise<Blob>`

## Working rules for every agent
- Read the relevant `docs/` file before coding. The research docs are the source of truth.
- Delete every `cv.Mat`, `MatVector`, `contours.get(i)` result, kernel and MOG2 object. Close every `ImageBitmap`. Revoke every object URL.
- Never await non-IndexedDB work inside an IndexedDB transaction.
- No network calls except the same origin and, only as fallback B, the pinned jsDelivr URL.
- Never skip or loosen a test to get green.
- End every answer and HANDOFF with `confidence: NN%`. Below 85 %: flag `NEEDS REVIEW (<85%)` for the user; the orchestrator never merges it.
- Commit messages are `<area>: <imperative summary>`.
