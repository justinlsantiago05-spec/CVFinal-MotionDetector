# Rewrites, shadowing and the SPA catch-all

**Source(s):**
- https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Status `200` turns a redirect into a **rewrite** (the URL stays the same).
- **Shadowing:** "By default, you can't shadow a URL that actually exists within the site." `/*  /index.html  200` still serves real files. Add `!` to force (`200!`).
- SPA rule: `/*  /index.html  200` "will effectively serve the `index.html` instead of giving a `404` no matter what URL the browser requests."
- **Why we don't use it:**
  - If `/vendor/opencv-4.13.0/opencv.js` is missing, the catch-all returns `index.html` as `text/html`.
  - The worker's `importScripts` then throws `NetworkError` (strict MIME check, verified) and silently falls back to the CDN (B). A broken self-hosted deploy would look healthy.
  - Real 404s keep failures honest.
