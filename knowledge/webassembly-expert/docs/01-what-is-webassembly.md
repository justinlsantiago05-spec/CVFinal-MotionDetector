# What WebAssembly is and why it is fast

**Source(s):**
- https://webassembly.org/
- https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- webassembly.org: "WebAssembly (abbreviated Wasm) is a binary instruction format for a stack-based virtual machine."
- **Efficient and fast:** encoded in a "size- and load-time-efficient binary format"; "aims to execute at native speed by taking advantage of common hardware capabilities".
- **Safe:** "a memory-safe, sandboxed execution environment … When embedded in the web, WebAssembly will enforce the same-origin and permissions security policies of the browser."
- **Open and debuggable:** it has a textual format for viewing and debugging.
- **Part of the web platform:** modules "call into and out of the JavaScript context and access browser functionality through the same Web APIs".
- MDN Concepts: Wasm is "designed to be an effective compilation target for source languages like C, C++, Rust" and runs "at near-native speed".
- Emscripten is "a full toolchain that emulates a collection of platform APIs", and it generates the JS glue. OpenCV.js is C++ OpenCV compiled this way.
- Core objects are **Module** (compiled, stateless, shareable), **Memory** (growable linear bytes), **Table** (references) and **Instance** (module + state).
- JS calls Wasm exports synchronously; Wasm calls imported JS functions synchronously.

**Why it matters here:** blur, morphology and contour tracing run as compiled machine code. Every call still crosses JS↔Wasm, and pixels are **copied** into the Wasm heap (`src.data.set(...)`). So keep frames small (320×240) and copy once per frame.
