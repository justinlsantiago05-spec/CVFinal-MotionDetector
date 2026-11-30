# Chrome DevTools: finding memory problems

**Source(s):**
- https://developer.chrome.com/docs/devtools/memory-problems

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- **Task Manager** (`Shift+Esc`, or menu → More tools → Task manager):
  - **Memory footprint** is OS memory.
  - Enable **JavaScript memory**: its live number shows reachable JS objects.
  - Check the **dedicated worker** row: Wasm heap growth shows up there.
- **Performance panel** → enable **Memory** → record. A rising floor after GCs means a leak.
- **Memory panel** → heap snapshot (filter "Detached" for DOM leaks), or **Allocations on timeline** (blue bars are new allocations).
- Signs of a leak: "performance gets progressively worse over time", or the heap ends higher than it began after a forced GC.
- **Project use:** run the detector for 10 minutes. The worker's footprint must stay flat (±10 %). A climb means undeleted Mats.
