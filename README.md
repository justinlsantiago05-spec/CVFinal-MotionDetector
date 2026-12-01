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
