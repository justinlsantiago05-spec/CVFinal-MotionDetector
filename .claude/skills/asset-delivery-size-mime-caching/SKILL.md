---
name: asset-delivery-size-mime-caching
description: "Ship opencv.js per decision A (self-host the full prebuilt file) with B (pinned jsDelivr CDN) as backup: versioned path, size risk vs Netlify's 10 MB guidance, MIME types, immutable caching. Use when adding or upgrading opencv.js or changing cache headers."
---

# Asset delivery: size, MIME and caching

**Roster group:** 3.5 Quality, deployment and trust · **★ Lead:** `netlify-deploy-expert` · **Shared with:** `webassembly-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Decision
- **A (primary):** self-host the full prebuilt `opencv.js` (official 4.13.0, single file with Wasm embedded as base64, roughly 10–11 MB raw and ~3.5 MB compressed) at **`public/vendor/opencv-4.13.0/opencv.js`**. Download it from `https://docs.opencv.org/4.13.0/opencv.js` (or the 4.13.0 release docs zip), record its size and SHA-256 in `public/vendor/opencv-4.13.0/README.md`, and commit it.
- **B (backup):** `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js`, loaded by the worker only if A fails (see `opencv-js-loading-readiness`).

## Size risk (must check on the first deploy)
- Netlify docs: "Files over 10 MB … may fail to upload … causing your entire deploy to fail."
- If the deploy fails because of this file: report `BLOCKED` to the orchestrator. Contingency options: switch to B as primary (remove the vendored file), or the `custom-emscripten-build` skill. **The user must approve** before changing decision A.

## Headers
```
/vendor/*
  Cache-Control: public, max-age=31536000, immutable
/*.wasm
  Content-Type: application/wasm
```
- `index.html`, `/js/*` and `/css/*` keep Netlify's default `public, max-age=0, must-revalidate` + ETag.
- Never overwrite a file under `/vendor/opencv-X.Y.Z/`; upgrade by adding a new versioned folder and changing the URL.
- Expected `content-type` for `.js`: `application/javascript` or `text/javascript`. `nosniff` makes a wrong type fatal, which is intended.

## Verify
`curl -sI https://<site>/vendor/opencv-4.13.0/opencv.js` → 200, JS content-type, `cache-control: public, max-age=31536000, immutable`. On a second page load, DevTools Network shows "(disk cache)".
