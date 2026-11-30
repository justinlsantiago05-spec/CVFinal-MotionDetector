# CSP script-src, 'wasm-unsafe-eval' and 'unsafe-eval'

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `script-src` defines "valid sources for JavaScript", including inline handlers. If it is absent, `default-src` applies.
- Sources: `'none'`, host sources, `'self'`, `'unsafe-eval'`, **`'wasm-unsafe-eval'`**, `'unsafe-inline'`, nonces, hashes and `'strict-dynamic'`.
- `'wasm-unsafe-eval'` allows "WebAssembly execution (compilation and instantiation) without allowing JS eval".

## Verified here (`examples/01-csp-wasm/`, Chromium, prebuilt single-file opencv.js)
| Policy | Plain Wasm | opencv.js |
|---|---|---|
| `script-src 'self'` | ❌ CompileError | ❌ (glue fails) |
| `+ 'wasm-unsafe-eval'` | ✅ | ❌ **EvalError**: Embind evaluates strings |
| `+ 'wasm-unsafe-eval' 'unsafe-eval'` | ✅ | ✅ but logs 1 violation (`connect-src` blocks its `data:` Wasm fetch; it falls back) |
| project policy (+ `connect-src 'self' data: https://cdn.jsdelivr.net`) | ✅ | ✅ with **0 violations** |

⇒ The shipped CSP needs `script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' https://cdn.jsdelivr.net` and `connect-src 'self' data: https://cdn.jsdelivr.net`. Roll it out as Report-Only first.
