# Netlify custom headers (_headers)

**Source(s):**
- https://docs.netlify.com/manage/routing/headers/

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `_headers` is "a plain text file… in the publish directory".
  - A path line is followed by indented `Name: value` lines. `#` starts a comment. Names are case-insensitive.
- Paths:
  - The `*` wildcard can appear anywhere in a segment. `:placeholder` only at the start of a segment.
  - The two can't share a segment.
- Headers apply **only to files served from Netlify's store**, not to proxied, Function or Edge Function responses. They are global for all deploy contexts.
- Ignored headers include `Accept-Ranges`, `Age`, `Allow`, `Alt-Svc`, `Connection`, **`Content-Encoding`**, **`Content-Length`**, `Content-Range`, `Date`, `Location`, `Server`, `Set-Cookie` (may be overridden), `Trailer`, `Transfer-Encoding`, `Upgrade`.

**Verified here:** `examples/02-check-headers.mjs` resolves the rules for each key path, and `examples/03-verify-headers.sh` checks them with curl against a server that applies the same file. The real project tree is checked by `scripts/verify-deploy.sh`.

**Project practice (verified with the local server):**
- Put comments on their own lines at **column 0**, outside any path block. Do not indent a `#` line inside a block; the header parser may read it as a header name. Keep each value on one line.
- Explicit `Cache-Control: public, max-age=0, must-revalidate` on app files matches Netlify's default. It is set explicitly so it cannot drift, and the `/vendor/*` immutable rule never overlaps it.
- Project policy adds `X-Frame-Options: DENY` next to `frame-ancestors 'none'`, because older browsers ignore `frame-ancestors` in a Report-Only CSP.
