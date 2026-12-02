# Vendored OpenCV.js 4.12.0 (decision A: self-hosted primary)

| Field | Value |
|---|---|
| File | `opencv.js` (single file: JS glue + Wasm embedded as base64; no `.wasm` request) |
| Version | OpenCV **4.12.0** |
| Source | npm package [`@techstark/opencv-js@4.12.0-release.1`](https://www.npmjs.com/package/@techstark/opencv-js/v/4.12.0-release.1), file `dist/opencv.js` |
| Same package version on jsDelivr (fallback B) | `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js` |
| Size | **10,872,779 bytes** (about 10.4 MiB raw) |
| SHA-256 | `bd0c3e6448043de04f6a64a12cb7b759f78c3ab8f7c35c9f2e0f71c88bb17103` |
| License | OpenCV is licensed under the **Apache License 2.0** (OpenCV 4.5.0 and later). The npm package also declares `Apache-2.0`. |

Check the file before committing or deploying:

```bash
stat -c %s public/vendor/opencv-4.12.0/opencv.js     # 10872779
sha256sum public/vendor/opencv-4.12.0/opencv.js      # bd0c3e64…bb17103
```

## Why 4.12.0 and not 4.13.0
The project's original decision was to self-host the official OpenCV.js 4.13.0 build. The official 4.13.0 file
could not be downloaded (docs.opencv.org downloads were blocked in the build environment). The user's instruction
was: if the official 4.13.0 file can't be downloaded, self-host the tested 4.12 build and pin the CDN backup to the
same version. So A (this file) and B (jsDelivr) are the same package version (`@techstark/opencv-js@4.12.0-release.1`,
`dist/opencv.js`). Byte identity of the jsDelivr copy was **not verified** from the build environment (the proxy
returns 403 for cdn.jsdelivr.net); the worker reports `version` in `ready` for both sources (`4.12.0` verified for A).

## Rules
- **Never overwrite or edit a file in this folder.** It is served with `Cache-Control: public, max-age=31536000, immutable`.
  To upgrade, add a **new versioned folder** (for example `public/vendor/opencv-4.13.0/`) and change the URL in
  `public/js/cv-worker.js` (and `public/js/ui/config.js`).
- Loaded only by the classic worker `public/js/cv-worker.js` with `importScripts`. If this file fails to load
  (404, non-JS MIME, syntax error) the worker falls back to B automatically. If it loads but fails to initialize,
  the main thread recreates the worker with `?opencv=cdn`.
- Known prebuilt-build trap: the global `cv` carries a legacy Emscripten `Module.then`. The worker deletes `cv.then`
  before resolving any Promise with `cv`, otherwise resolution loops forever.

## Netlify size caveat
Netlify's docs say files over 10 MB "may fail to upload", which can make the **entire deploy fail**. This file is
10.87 MB raw. Netlify's docs do not say whether the 10 MB limit applies to the raw or the compressed file, so treat
the **raw 10,872,779 bytes** as the risk. For reference only, the gzip size measured locally is 3,523,132 bytes (`gzip -9`;
3,531,595 at the default level). That measurement does not reduce the risk. If the deploy fails because of this file: stop, report `BLOCKED` to the orchestrator, and ask the user. The options are
(1) make B the primary and remove this folder, or (2) a slim custom Emscripten build in a new versioned folder.
Do not change decision A without the user's approval.
