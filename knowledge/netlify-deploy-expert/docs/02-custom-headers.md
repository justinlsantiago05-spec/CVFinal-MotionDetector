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

**Verified here:** `examples/02-check-headers.mjs` resolves the rules for each key path, and `examples/03-verify-headers.sh` checks them with curl against a server that applies the same file.
