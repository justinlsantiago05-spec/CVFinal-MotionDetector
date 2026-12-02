---
name: custom-emscripten-build
description: "Contingency plan: produce a slim opencv.js with emsdk + build_js.py and a trimmed whitelist. Not the chosen path (decision A = self-host the full prebuilt file, B = CDN fallback); use only if the orchestrator re-opens the decision, e.g. Netlify rejects the >10 MB file."
---

# Custom Emscripten build

**Roster group:** 3.2 Computer vision and WebAssembly · **★ Lead:** `webassembly-expert` · **Shared with:** `opencv-js-expert`, `netlify-deploy-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Status
**Not planned.** Decision **A** ships the full prebuilt `opencv.js`, with **B** (CDN) as runtime backup. Keep this skill ready in case Netlify's >10 MB guidance makes deploys fail and the orchestrator and user approve switching.

## Recipe (OpenCV 4.13.0)
1. Install and activate `emsdk` (the version OpenCV's docs recommend for 4.13).
2. Copy `platforms/js/opencv_js.config.py` and trim it to the functions in `opencv-js-build-knowledge` (core + imgproc subset + `BackgroundSubtractorMOG2`).
3. `python ./platforms/js/build_js.py build_js --build_wasm --config my_config.py [--disable_single_file] [--simd]`
   - `SINGLE_FILE=1` is the default (Wasm embedded as base64 in the .js). `--disable_single_file` emits `opencv_js.wasm`, which must be served as `application/wasm`.
   - Do **not** use `--threads`: it needs SharedArrayBuffer and COOP/COEP headers.
4. Output goes to a **new versioned folder** `public/vendor/opencv-4.12.0-slim/`. Update both URLs in the worker bootstrap.
5. QA reruns the full suite. `netlify-deploy-expert` re-verifies size, MIME and caching.
