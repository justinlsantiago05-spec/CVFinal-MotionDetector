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
## CSP (roll out as Report-Only first, then enforce)
```
Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net;
  worker-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:;
  connect-src 'self' https://cdn.jsdelivr.net; style-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```
- `'wasm-unsafe-eval'` is needed to compile Wasm. Emscripten/Embind glue may also need `'unsafe-eval'`, so test both A and B in Report-Only and add it only if violations show it's required.
- `https://cdn.jsdelivr.net` is needed **only** for fallback B. Keep it as narrow as the CSP grammar allows.
- `importScripts` in the worker is governed by `script-src` (worker context). Verify fallback B works under the enforced CSP.
- **No COOP/COEP:** the standard opencv.js build is single-threaded (`USE_PTHREADS=0`).

## Verify
`curl -I` shows every header. The DevTools Console shows zero CSP violations in a full E2E run (A path and forced-B path).
