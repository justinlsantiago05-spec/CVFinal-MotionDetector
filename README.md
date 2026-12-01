# CVFinal-MotionDetector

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
