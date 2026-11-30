# The WebAssembly JavaScript API: Module, Instance, imports/exports

**Source(s):**
- https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Using_the_JavaScript_API
- https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Module

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `WebAssembly.instantiateStreaming(fetch('simple.wasm'), importObject)` resolves to `{ module, instance }`. Call exports via `instance.exports.fn()`.
- The non-streaming path is `fetch(url).then(r => r.arrayBuffer()).then(bytes => WebAssembly.instantiate(bytes, importObject))`.
- `importObject` provides nested namespaces, e.g. `{ my_namespace: { imported_func } }`.
- **Module** "contains stateless WebAssembly code that has already been compiled by the browser — this can be efficiently shared with Workers, and instantiated multiple times."
- Ways to compile: `new WebAssembly.Module(bytes)` (synchronous), `WebAssembly.compile()` and `WebAssembly.compileStreaming()`.
- Static methods: `WebAssembly.Module.exports(mod)`, `.imports(mod)` and `.customSections(mod, name)`.
- MDN example: `WebAssembly.compileStreaming(fetch('simple.wasm')).then(mod => worker.postMessage(mod))`.
- `WebAssembly.Global({ value: 'i32', mutable: true }, 0)` and `WebAssembly.Table` (`get`, `set`, `grow`).

**Verified here:**
- `examples/01-module-memory.mjs` compiles a hand-assembled module, and `Module.exports()` lists `add` and `memory`.
- `examples/02-streaming-mime.html` sends a compiled Module to a worker, which instantiates it and computes 42.
