# Example 01: Launching Phase 3 (Core) as a parallel wave

> What good looks like:
> - Tasks in a wave are **file-disjoint** and depend only on **frozen contracts**.
> - Every independent Agent call goes out **in one message**, so the experts run in parallel.
> - The one shared file (`cv-worker.js`) is sequenced *inside* the wave.
> - Each brief is self-contained. Subagents start with a fresh context: their own prompt, CLAUDE.md, preloaded skills, and the task message. They do **not** see this conversation.
>
> Source: https://code.claude.com/docs/en/sub-agents. "Each subagent starts with a fresh, isolated context window… You can run multiple subagents in parallel for independent investigations."

## Pre-flight checklist (all must be true before sending)
- [ ] Contracts in `CLAUDE.md` are frozen: worker messages, `db.js` exports, `camera.js` exports.
- [ ] Ownership check: WASM + CV → `public/js/cv-worker.js` (sequenced), CAM → `public/js/camera.js`, IDB → `public/js/db.js`. No overlap.
- [ ] Phase 2 outputs exist: `docs/ux-flows.md`, `docs/ui-spec.md`, `public/css/tokens.css`, the shell `public/index.html`.

## The wave (one message, three Agent calls in parallel)

**Call 1 → `webassembly-expert`** (then CV fills the pipeline section)
```
Task P3-W1: Build public/js/cv-worker.js (classic worker) — load/ready, Mat lifecycle, messaging.
Owns: public/js/cv-worker.js (except the section "// === PIPELINE (opencv-js-expert) ===", which you create as a stub
      exporting allocatePipeline(w,h), processFrame(src, settings) → {boxes:[], motionPct:0, motionAreaPx:0, state:'watching'},
      disposePipeline()).
Contract: CLAUDE.md "Worker messages" (init/frame/settings/reset/stop ↔ ready/result/error). Do not change it.
Must: A = /vendor/opencv-4.12.0/opencv.js, B = pinned jsDelivr; cvReady() strips cv.then before resolving;
      always reply; support ?opencv=cdn. Read knowledge/webassembly-expert/ first.
Acceptance: knowledge/webassembly-expert/examples/03-worker-opencv-a-b-fallback passes against your worker
      (point the page at /js/cv-worker.js); QA route test (knowledge/qa-test-engineer/examples/02) passes.
End with a HANDOFF block.
```

**Call 2 → `camera-media-expert`**
```
Task P3-C1: Build public/js/camera.js per CLAUDE.md "camera.js exports".
Owns: public/js/camera.js only. Consumes the worker ONLY through the message contract (use a stub worker that echoes
      result{boxes:[],…} until P3-W1 lands).
Must: one frame in flight, 5 s watchdog → recreate worker, 45 s load timeout → recreate with ?opencv=cdn,
      createImageBitmap 320×240 + transfer, pause on hidden tab, snapshot 640 px JPEG q0.7 + 160 px thumb.
Acceptance: knowledge/camera-media-expert/examples/0*.html patterns hold; fake-camera E2E (QA example 01) reaches Watching.
Reviewers after DONE: webassembly-expert, ux-designer-apple-hig. End with a HANDOFF block.
```

**Call 3 → `indexeddb-expert`**
```
Task P3-I1: Build public/js/db.js per CLAUDE.md "db.js exports".
Owns: public/js/db.js only.
Must: DB motion-detector v1 (events/settings/history), step(N) upgrade gates on old AND new version, onblocked +
      onversionchange + 8 s open timeout, saveMotionEvent = cooldown → blob (outside tx) → one tx add+lastEventAt+prune to 50.
Acceptance: knowledge/indexeddb-expert/examples/0*.html patterns hold; QA storage scenarios (skill storage-test-scenarios).
Reviewers after DONE: qa-test-engineer, privacy-security-reviewer. End with a HANDOFF block.
```

**After Call 1 returns DONE → Call 4 → `opencv-js-expert`** (same file, so it runs in sequence)
```
Task P3-V1: Fill ONLY the "// === PIPELINE (opencv-js-expert) ===" section of public/js/cv-worker.js.
Must: running average + absdiff default, MOG2 optional; persistent Mats; delete contours.get(i); copyTo not clone;
      slider mapping per skill. Acceptance: knowledge/opencv-js-expert/examples/run-examples.html passes with your
      processFrame substituted; per-frame p95 < 15 ms at 320×240. Reviewers: webassembly-expert, qa-test-engineer.
```

## Exit criteria for Phase 3
- All four hand-offs are `DONE` with tests listed. Reviews are requested by the orchestrator, never directly between experts.
