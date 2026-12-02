# 05 — Deploying on Netlify as a Static Site (opencv.js Size, MIME Types, Caching Headers)

> Topic owner: **deploy agent**. Hard requirement: the app ships as a **static site on Netlify**, with no server code.

## 1. The size problem (read this first)

- The prebuilt opencv.js is a **single file with the Wasm embedded as base64**. `build_js.py` enables `-s SINGLE_FILE=1` by default, so there is **no separate `.wasm` file** to serve.
- Measured: the npm-packaged prebuilt 4.12.0 `opencv.js` (`@techstark/opencv-js@4.12.0-release.1`) is **10,872,779 bytes (≈10.4 MiB)** raw and **≈3.5 MB gzipped**. The official 4.13.0 file could not be downloaded here, so the project ships this 4.12.0 build (user-approved). Verify size and SHA-256 after copying.
- **Netlify's guidance:** *"Files over 10 MB in size are not well-supported by our CDN … and may fail to upload to our system, causing your entire deploy to fail."* (Build troubleshooting tips → Large files.)
- Transfer size is fine. Netlify compresses text assets automatically (you cannot set `Content-Encoding` yourself; it's on Netlify's ignored-headers list). The risk is the **upload/storage of a >10 MB file**.

### ✅ Decision (locked by the project lead)
- **A, primary:** self-host the **full prebuilt** `opencv.js` 4.12.0 (`@techstark/opencv-js@4.12.0-release.1`, user-approved substitute for 4.13.0, which could not be downloaded) at `public/vendor/opencv-4.12.0/opencv.js`.
- **B, backup:** if A fails to load at runtime, the worker loads the pinned CDN copy `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js`.
- The first deploy must confirm Netlify accepts the ~10–11 MB file. If it doesn't, the team stops and asks the user. The custom build in option 1 below is kept only as a contingency.

### Options considered

| # | Option | Pros | Cons |
|---|---|---|---|
| **1 (recommended)** | **Custom slim build**: `build_js.py --build_wasm` with a trimmed whitelist (only the functions in doc 01 §2: core + imgproc + `video` MOG2). Optionally `--disable_single_file` to emit `opencv.js` + `opencv_js.wasm` | Everything self-hosted on Netlify; far smaller than the full build; one-time build, commit the output to `public/vendor/` | Needs Emscripten (`emsdk`) once; must re-check whitelist names. Measure the output size |
| 2 | **Self-host the prebuilt file** at `public/vendor/opencv-4.12.0/opencv.js` | Zero build work | Over Netlify's 10 MB guidance → deploy may fail; if it does, use 1 or 3 |
| 3 | **Pinned CDN** in the worker: `importScripts('https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js')` | Site stays tiny; CDN-cached | Third-party dependency at runtime; pin an exact version; the CDN sees visitor IPs (never video — all CV stays local). Classic workers may `importScripts` cross-origin scripts |
| ✗ | Hotlink `https://docs.opencv.org/4.x/opencv.js` | — | Not a CDN, `4.x` moves under you; fine for a quick demo only |

Whichever you pick, **the page and its JS/CSS/worker are still a static Netlify site**, so the requirement is met.

## 2. Project layout & config

```
/ (repo root)
├── netlify.toml
├── public/                       ← publish directory
│   ├── index.html
│   ├── _headers                  ← must live IN the publish dir
│   ├── css/app.css
│   ├── js/main.js                (UI, camera, IndexedDB)
│   ├── js/db.js
│   ├── js/cv-worker.js           (classic worker; importScripts opencv)
│   └── vendor/opencv-4.12.0/     ← VERSIONED folder name (enables immutable caching)
│       ├── opencv.js
│       └── opencv_js.wasm        (only if built with --disable_single_file)
└── docs/
```

`netlify.toml` (no build step: pure static):
```toml
[build]
  publish = "public"
  # no command — files are deployed as-is

# Headers can live here OR in public/_headers (not both for the same path, to avoid confusion).
[[headers]]
  for = "/*"
  [headers.values]
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "no-referrer"
    Permissions-Policy = "camera=(self), microphone=(), geolocation=()"

[[headers]]
  for = "/vendor/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/*.wasm"
  [headers.values]
    Content-Type = "application/wasm"
```
Equivalent `public/_headers`:
```
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(self), microphone=(), geolocation=()

/vendor/*
  Cache-Control: public, max-age=31536000, immutable

/*.wasm
  Content-Type: application/wasm
```
Netlify header rules (official docs):
- `_headers` goes in the **publish directory**.
- Paths support `*` wildcards and `:placeholders`.
- Headers apply only to files served from Netlify's store, not to proxied or function responses.
- `Content-Encoding`, `Content-Length`, `Accept-Ranges`, etc. are ignored.
- Headers are global for all deploy contexts.

## 3. MIME types

- **`.wasm` must be served as `application/wasm`.** `WebAssembly.instantiateStreaming`/`compileStreaming` *reject with a `TypeError`* otherwise (MDN). Emscripten glue tries streaming first and may fall back to the slower `ArrayBuffer` path. The explicit header above guarantees streaming compile.
- With the default single-file build there's no `.wasm` request at all. The Wasm bytes are decoded from base64 in JS: about 33 % more bytes, and no streaming compile. That's another argument for option 1 with `--disable_single_file`.
- `.js` must be `text/javascript` (Netlify does this). With `X-Content-Type-Options: nosniff`, a wrong type is fatal, so it's a good early tripwire.

## 4. Caching strategy

- Netlify's default for static files is `Cache-Control: public, max-age=0, must-revalidate` plus an ETag. Browsers revalidate every load (cheap 304s), and Netlify invalidates its CDN on every deploy. That's correct for `index.html`, `main.js` and `cv-worker.js`. **Leave those on the default.**
- The 10 MB opencv file should **not** be re-validated or re-downloaded. Put it under a **versioned path** (`/vendor/opencv-4.12.0/`) and mark it `max-age=31536000, immutable`. To upgrade, change the folder name (`opencv-4.14.0`) and the `importScripts` URL. Never overwrite a file under an immutable path.
- Optional: a Service Worker can precache opencv.js for offline use. If you add one, Chrome DevTools' "Clear site data" (with "Unregister service workers") is the user's escape hatch (doc 06).

## 5. HTTPS, CSP, isolation

- Netlify gives every site and deploy preview **automatic HTTPS**, which satisfies `getUserMedia`'s secure-context rule (doc 03).
- **No COOP/COEP needed** for the standard build (`USE_PTHREADS=0`). Only a `--threads` build uses `SharedArrayBuffer` and requires cross-origin isolation (`Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`). Avoid threads for this project.
- **Content-Security-Policy (verified in Chromium, `knowledge/privacy-security-reviewer/examples/01-csp-wasm/`):**
  - Plain Wasm needs `'wasm-unsafe-eval'`.
  - **opencv.js also needs `'unsafe-eval'`.** Its Embind glue evaluates strings; without it `cv` is never defined (`EvalError`).
  - The single-file build `fetch()`es its embedded `data:` Wasm, so add **`connect-src data:`**. It works without, through a fallback, but logs a violation.
  - Workers need `worker-src 'self'`. The CDN host (fallback B) goes in `script-src` and `connect-src`.
  - The verified policy is in `knowledge/netlify-deploy-expert/examples/example-site/public/_headers`. The shipped `public/_headers` **enforces** it (`Content-Security-Policy`, plus `base-uri 'none'` and `form-action 'none'`): Report-Only has no reporting endpoint here, so it would protect nothing. Privacy review (docs/privacy-review.md) found 0 violations on paths A and B in Chromium. Revert = rename the header to `-Report-Only` (README).

## 6. Netlify-specific gotchas

- **SPA catch-all rewrites** (`/* /index.html 200`) are unnecessary for this single-page static app. If one is added and the opencv path is wrong, Netlify returns `index.html` for the missing file. In a worker, `importScripts` rejects that `text/html` response with a `NetworkError` (strict MIME check, verified in Chromium). The A→B fallback still triggers, but you silently lose self-hosting, and on a page `<script>` the HTML may even execute as broken JS. Prefer real 404s.
- **Git file size**: GitHub warns for files above 50 MB and blocks files above 100 MB; ~10 MB is fine in git.
- Each **deploy preview / branch URL is a different origin**: separate camera permission and an empty IndexedDB.
- Drag-and-drop deploys and Git-connected deploys both work. For Git: build command empty, publish dir `public`.

## 7. Pre-deploy checklist
- [ ] `opencv.js` (and `.wasm`) under a versioned `/vendor/opencv-X.Y.Z/` path; size noted; deploy succeeds.
- [ ] `curl -I https://<site>/vendor/opencv-…/opencv.js` shows `content-type: …javascript`, `cache-control: public, max-age=31536000, immutable`.
- [ ] `.wasm` (if any) shows `content-type: application/wasm`.
- [ ] `index.html` / `main.js` show `max-age=0, must-revalidate`.
- [ ] Camera prompt appears on the HTTPS URL; no mixed-content warnings.
- [ ] DevTools Network: the opencv file served from disk cache on reload.

## Sources
- Netlify custom headers: https://docs.netlify.com/manage/routing/headers/
- Netlify build troubleshooting (large files): https://docs.netlify.com/build/configure-builds/troubleshooting-tips/
- Netlify caching overview: https://docs.netlify.com/build/caching/caching-overview/
- Netlify default cache header discussion: https://answers.netlify.com/t/is-cache-control-public-max-age-0-must-revalidate-supposed-to-be-the-default/55403
- Netlify file-based configuration: https://docs.netlify.com/build/configure-builds/file-based-configuration/
- MDN WebAssembly.instantiateStreaming (application/wasm): https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- MDN CSP script-src ('wasm-unsafe-eval'): https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src
- OpenCV build_js.py (SINGLE_FILE default, --disable_single_file, --threads): https://github.com/opencv/opencv/blob/4.13.0/platforms/js/build_js.py
- OpenCV "Using OpenCV.js" (where to get opencv.js): https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
- npm @techstark/opencv-js (prebuilt packages): https://www.npmjs.com/package/@techstark/opencv-js
