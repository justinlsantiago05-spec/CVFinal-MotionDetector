---
name: security-headers-csp
description: "Specify and verify security headers for the static site: Permissions-Policy camera=(self), nosniff, Referrer-Policy, CSP that allows WebAssembly (wasm-unsafe-eval) and the pinned CDN fallback; no COOP/COEP needed. Use when editing _headers/netlify.toml or adding any script source."
---

# Web security headers and CSP

**Roster group:** 3.5 Quality, deployment and trust · **★ Lead:** `privacy-security-reviewer` · **Shared with:** `netlify-deploy-expert`, `webassembly-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Baseline headers (all paths)
```
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(self), microphone=(), geolocation=()
X-Frame-Options: DENY
```
## CSP (verified in Chromium; shipped as ENFORCED `Content-Security-Policy` in `public/_headers`, after a clean Report-Only run: 0 violations on opencv source A and forced B)
```
Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval' https://cdn.jsdelivr.net;
  worker-src 'self'; connect-src 'self' data: https://cdn.jsdelivr.net; img-src 'self' blob: data:;
  media-src 'self' blob: mediastream:; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```
To revert to observe-only, rename the header to `Content-Security-Policy-Report-Only`. `X-Frame-Options: DENY` stays alongside `frame-ancestors` for older browsers.
Verified with `knowledge/privacy-security-reviewer/examples/01-csp-wasm/`:
- `'wasm-unsafe-eval'` alone lets plain Wasm compile, but **opencv.js fails** (`EvalError`: Embind glue evaluates strings). **`'unsafe-eval'` is required.** This is an accepted, documented risk.
- The single-file build `fetch()`es its own `data:application/octet-stream;base64,…` Wasm. Without **`connect-src data:`** it still works through a fallback, but logs a CSP violation.
- `https://cdn.jsdelivr.net` is needed **only** for fallback B (`importScripts` in the worker is governed by `script-src`).
- **No COOP/COEP:** the standard opencv.js build is single-threaded (`USE_PTHREADS=0`).

## Verify
`scripts/verify-deploy.sh` checks the deployed headers and files. `curl -I` shows every header. The DevTools Console shows zero CSP violations in a full E2E run (A path and forced-B path).
