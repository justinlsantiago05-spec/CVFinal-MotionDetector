---
name: soak-leak-testing
description: "Prove the detector runs for long periods without memory growth or hangs: 10-minute soak, Mat-leak detection, worker-crash injection and watchdog recovery. Use before every release and after any change to the worker or pipeline."
---

# Soak and leak testing

**Roster group:** 3.5 Quality, deployment and trust · **★ Lead:** `qa-test-engineer` · **Shared with:** `webassembly-expert`, `opencv-js-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Tests
1. **10-minute soak** with the motion fixture at the target fps. Sample memory every 30 s via `performance.measureUserAgentSpecificMemory()` (needs cross-origin isolation, often unavailable), CDP `Performance.getMetrics`, or a dev-only worker message reporting `cv` heap size (`wasmMemory.buffer.byteLength` if exposed). **Pass:** growth < 10 % after warm-up, and fps stable.
2. **Mat counter** (dev build): the worker reports live Mat count every N frames and it must equal the persistent count.
3. **Crash injection:** a dev message `{type:'debug-throw'}`, or a forced abort → the watchdog restarts within about 5 s, the restart count increments, and detection resumes.
4. **Stuck reply:** a dev flag makes the worker skip a reply → the watchdog restarts the worker. The UI never freezes.
5. **Hidden tab:** emulate `visibilitychange` → the pump pauses, no backlog, and it resumes cleanly.
6. **Settings churn:** toggle MOG2 sensitivity 50× → no growth (MOG2 deleted each time).
