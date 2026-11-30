---
name: netlify-static-hosting
description: "Configure and deploy the app as a pure static Netlify site: netlify.toml (publish public, no build), _headers, deploy previews, automatic HTTPS, no SPA rewrites. Use when setting up or changing deployment."
---

# Netlify static hosting

**Roster group:** 3.5 Quality, deployment and trust · **★ Lead:** `netlify-deploy-expert` · **Shared with:** `webassembly-expert`, `privacy-security-reviewer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## netlify.toml
```toml
[build]
  publish = "public"
# no build command: static files deployed as-is
```
- Put headers in **one** place (`public/_headers` or `[[headers]]` in `netlify.toml`). `_headers` must be inside the publish dir.
- **No** `/* /index.html 200` rewrite. It would serve HTML (`text/html`) for a missing `opencv.js`. In the worker, `importScripts` then throws a `NetworkError` (strict MIME check, verified), so B still loads, but the failure is masked as "CDN fallback". Let missing files 404 so failures are honest and visible.
- No Netlify Functions or Edge Functions (architecture guardrail).
- HTTPS is automatic on production and deploy previews (required for `getUserMedia`).
- Deploy previews are separate origins: separate camera permission and an empty IndexedDB. Mention this in PR test notes.
- Custom headers apply only to files served from Netlify's store, and `Content-Encoding`/`Content-Length` can't be set (Netlify compresses automatically).

## Post-deploy verification
`curl -I https://<site>/`, `/js/cv-worker.js` and `/vendor/opencv-4.13.0/opencv.js` (see `asset-delivery-size-mime-caching`), then open the site, start the camera, and confirm the health panel shows source **self**.
