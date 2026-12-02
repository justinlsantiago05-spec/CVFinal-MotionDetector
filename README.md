# CVFinal-MotionDetector

A private, browser-only motion detector, like a home camera that never talks to a server. Turn on your webcam, and the page watches for movement, draws boxes around what moved, and saves a snapshot when the movement is big enough. **Nothing leaves your device**: no server, no account, no analytics, no API keys. It is a static site (plain HTML, CSS and ES modules, no framework, no build step).

## What it does

- **Detection:** OpenCV.js (OpenCV compiled to WebAssembly) runs in a Web Worker. It compares each frame with a background model, cleans up noise, finds contours and draws boxes. The default mode is a running average ("Standard"); "Adaptive" uses a MOG2 background model and copes better with changing light.
- **Sliders:** Sensitivity and Minimum size, applied live and remembered between visits.
- **Events:** when motion is big enough, the app saves an event with the original JPEG, a JPEG with the boxes drawn, a thumbnail, the time and the motion size. A 10 second cooldown limits how often events are saved, and only the newest 50 are kept.
- **Event library:** newest first, with rename, download, delete and an Undo toast (8 s). The library is stored in your browser's IndexedDB and survives refreshes.
- **Detector status panel:** OpenCV version and source, speed, restarts, camera size, database state and storage used. It has **Restart detector** and **Reset app data**.
- **Pages:** "How it works" explains the pipeline in plain words; "Resources" lists the docs behind the app.

## Run it locally

Serve the `public/` folder. `localhost` counts as a secure context, so the browser allows the camera.

```bash
node knowledge/_tools/serve.mjs 8080 --root public
# or
python3 -m http.server -d public 8080
```

Then open http://localhost:8080. Use a Chromium-based browser first (see Known limits).

## Tests

The tests use the Playwright and Chromium that are already installed here (do not run `playwright install`). They run against a fake camera that plays `tests/fixtures/motion.y4m`.

```bash
cd tests
npx playwright test -c playwright.config.mjs            # everything except the soak (about 2 minutes)
npx playwright test -c playwright.config.mjs worker db  # only the worker and database tests
npx playwright test -c playwright.config.mjs e2e        # only the end-to-end tests
SOAK=1 npx playwright test -c playwright.config.mjs e2e/soak   # 10-minute memory and fps soak (SOAK_MS=120000 shortens it)
node fixtures/make-fixtures.mjs                         # regenerate the fixtures (the y4m is not committed; the tests create it when it is missing)
```

The test server uses port 4173 (`QA_PORT` changes it). If a stale server is already on that port, stop it first.

## Project layout

| Folder | What is in it |
|---|---|
| `public/` | The site that is deployed: `index.html`, the two prose pages, `css/`, `js/` (`main.js`, `camera.js`, `db.js`, `cv-worker.js`, `ui/`), `vendor/opencv-4.12.0/`, `_headers` |
| `tests/` | Playwright tests (worker, database, end-to-end, egress, soak) and fixtures. Nothing here is deployed |
| `docs/` | Research notes `01` to `06` (start at `docs/README.md`), the UX and UI specs, `privacy-review.md`, and the team roster |
| `knowledge/` | Each agent's reference notes and verified examples, plus the small dev server in `knowledge/_tools/` |
| `.claude/` | Agent and skill definitions for the AI-assisted team |
| `scripts/` | `verify-deploy.sh`, the post-deploy header checks |
| `tools/` | `gen-copy.py`, which regenerates `public/js/ui/copy.js` from the copy deck in `docs/ux-flows.md` |

All visible UI text comes from `public/js/ui/copy.js`. To change wording, edit the copy deck in `docs/ux-flows.md` and run `python3 tools/gen-copy.py`.

## About OpenCV.js 4.12.0

The detector uses OpenCV.js **4.12.0** (`@techstark/opencv-js@4.12.0-release.1`, 10,872,779 bytes). It is self-hosted at `public/vendor/opencv-4.12.0/opencv.js`. If that file fails to load, the worker loads the same version from a pinned jsDelivr URL as a backup. Why not 4.13.0: the official 4.13.0 file could not be downloaded here (docs.opencv.org is blocked), so, as the project owner instructed, the tested 4.12.0 build is self-hosted and the CDN backup is pinned to the same version.

## Privacy

Video and snapshots stay on your device. The camera opens only after you press **Start camera**, and there is no microphone access. Events live in your browser's IndexedDB and **Reset app data** deletes them for real. The only network calls are to the same site and, only if the self-hosted engine file fails to load, one download of the pinned OpenCV.js file from jsDelivr (which can see your IP address and browser type, as with any download; your video is never sent). See `docs/privacy-review.md` for the full review.

## The agent team

This project was built by a team of AI agents with defined roles, contracts and file ownership. See `CLAUDE.md` for the rules and contracts and `docs/expert-roster.md` for the team.

## Known limits

- Tested in Chromium only. Firefox, Safari and mobile browsers are untested.
- The self-hosted OpenCV.js file is over 10 MB, which Netlify warns may fail to upload (see the deploy section below).
- The CDN backup path is verified only with a local route that blocks the self-hosted file in tests, not against a real outage.
- Detection settings were tuned on synthetic fixtures and the fake camera. Real webcam scenes (lighting, noise, auto-exposure) may need different Sensitivity and Minimum size values.

## Deploy to Netlify

The site is pure static: `netlify.toml` publishes `public/` with no build command. There are no Functions and no redirects.

1. **Deploy.** Either connect the repo in the Netlify UI (build command empty, publish directory `public`, and `netlify.toml` already sets both), or use netlify-cli:
   ```bash
   netlify deploy --dir=public        # draft deploy: gives a preview URL
   netlify deploy --dir=public --prod # production
   ```
   Deploy previews are separate origins, so each one asks for camera permission again and starts with an empty IndexedDB.

2. **Post-deploy checks.** Run the header checks against the live URL or a preview URL:
   ```bash
   BASE=https://<your-site>.netlify.app bash scripts/verify-deploy.sh
   ```
   With no `BASE`, the script starts a local server on `public/` with `public/_headers`, checks it, and stops it: `bash scripts/verify-deploy.sh`.
   Expected: `/` and `/js/*` return `cache-control: public, max-age=0, must-revalidate`. `/vendor/opencv-4.12.0/opencv.js` returns a JavaScript `content-type` and `cache-control: public, max-age=31536000, immutable`. Missing files, such as the `4.13.0` path, return `404`. Then open the site, start the camera, and confirm the health panel shows the opencv source as **self**.

3. **The 10 MB caveat.** Netlify warns that files over 10 MB "may fail to upload … causing your entire deploy to fail". The self-hosted `public/vendor/opencv-4.12.0/opencv.js` is 10,872,779 bytes, so the first deploy is the real test. If the deploy fails because of that file, **stop and ask the project owner** before changing anything. The options (from `public/vendor/opencv-4.12.0/README.md`) are:
   - Make the CDN copy (fallback B) the primary and remove the vendored folder. This needs the owner's approval because it changes decision A.
   - Build a slim opencv.js (custom Emscripten build) into a new versioned folder, then point the worker at it.

4. **CSP is enforced.** `public/_headers` sends `Content-Security-Policy` (not Report-Only). If a deploy preview shows CSP errors in the browser console and the app breaks, revert with one line: in `public/_headers`, rename `Content-Security-Policy:` to `Content-Security-Policy-Report-Only:`, then redeploy.

5. **Deploy previews and the CSP.** Netlify deploy previews may inject their own collaboration-drawer script into the page. An enforced CSP can block that script and log an error in the console. That is harmless to the app, and production does not inject it. Check the console on production, not only on a preview.

6. **Post-deploy hardening option (not done yet).** Tighten `script-src` from the jsDelivr host to the exact file URL, `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js`. This was deferred because it cannot be tested against the real CDN before the first deploy. Test fallback B on a preview before changing it.
