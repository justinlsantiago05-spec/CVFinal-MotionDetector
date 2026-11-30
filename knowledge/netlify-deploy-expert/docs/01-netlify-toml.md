# netlify.toml (file-based configuration)

**Source(s):**
- https://docs.netlify.com/build/configure-builds/file-based-configuration/

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- It normally lives in the repo root. Settings in the file override UI settings for the same property.
- `[build]` keys: `base`, `publish`, `command`, `environment`, `processing`.
- `[[headers]]` with `for` and `[headers.values]`. Multi-value headers use multi-line strings.
- `[[redirects]]` with `from`, `to`, `status`, `force`, `query` and `conditions`.
- Deploy contexts: `[context.production]`, `[context.deploy-preview]`.
- Headers and redirects in `netlify.toml` are global. Per-deploy rules belong in `_headers` / `_redirects` in the publish dir.
- **Project:** `publish = "public"`, no `command`, no redirects (see 03), and headers in `public/_headers`.
