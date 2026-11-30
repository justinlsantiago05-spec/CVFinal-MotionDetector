# Playwright: network routing and request monitoring

**Source(s):**
- https://playwright.dev/docs/network
- https://playwright.dev/docs/api/class-browsercontext

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `page.route(glob, handler)` / `context.route(...)`. Handlers call `route.fulfill({ status, body | path, contentType })`, `route.abort()` or `route.continue({...})`.
- "Once route is enabled, every request matching the url pattern will stall unless it's continued, fulfilled or aborted."
- Globs:
  - `**/*.js` matches any depth.
  - `https://example.com/*.js` matches one level only.
  - `**/*.{png,jpg}` matches several extensions.
  - A predicate function `url => …` also works.
- Monitoring:
  - `page.on('request')` and `page.on('response')`.
  - `context.on('request')` covers all pages in the context, including their **dedicated workers' requests** (verified: the worker's `importScripts` to jsDelivr was observed and fulfilled).
  - `page.waitForResponse(glob)`.

**Verified here:**
- `examples/02` routes `/vendor/…opencv.js` to 404 and serves the jsDelivr URL from a local file. The fallback reports `source: 'cdn'`, and no real network was used.
- `examples/03` flags a leaky page's POST to a third party.
