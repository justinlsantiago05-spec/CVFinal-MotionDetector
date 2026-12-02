#!/usr/bin/env bash
# Header checks for the REAL public/ tree (owner: netlify-deploy-expert). Adapted from
# knowledge/netlify-deploy-expert/examples/03-verify-headers.sh.
#
#   BASE=https://<site>.netlify.app bash scripts/verify-deploy.sh   # live site or a deploy preview
#   bash scripts/verify-deploy.sh                                   # no BASE: starts knowledge/_tools/serve.mjs
#                                                                   # on public/ with public/_headers, checks it, stops it
#
# Checks only what public/_headers and the platform control. Netlify adds its own ETag, so only the
# controlled headers are asserted. The single-file opencv.js build ships no .wasm, so there is no wasm check
# here (the /*.wasm rule is exercised by the knowledge example). Exit 0 = all pass, 1 = any FAIL.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SERVER_PID=""
if [[ -z "${BASE:-}" ]]; then
  PORT="${PORT:-8799}"
  node "$ROOT/knowledge/_tools/serve.mjs" "$PORT" --root "$ROOT/public" --headers "$ROOT/public/_headers" >/dev/null 2>&1 &
  SERVER_PID=$!
  trap '[[ -n "$SERVER_PID" ]] && kill "$SERVER_PID" 2>/dev/null' EXIT
  BASE="http://127.0.0.1:$PORT"
  for _ in $(seq 1 50); do curl -sf -o /dev/null "$BASE/" && break; sleep 0.2; done
  echo "local mode: serving $ROOT/public at $BASE"
fi
BASE="${BASE%/}"
fail=0
hdr() { curl -sSI --max-time 20 "$BASE$1" | tr -d '\r'; }
check() {      # check <path> <header-regex> <description>
  local h; h="$(hdr "$1")"
  if grep -qiE "$2" <<<"$h"; then echo "ok    $1  $3"; else echo "FAIL  $1  $3"; sed 's/^/      /' <<<"$h"; fail=1; fi
}
check_not() {  # check_not <path> <header-regex> <description>
  local h; h="$(hdr "$1")"
  if grep -qiE "$2" <<<"$h"; then echo "FAIL  $1  $3"; sed 's/^/      /' <<<"$h"; fail=1; else echo "ok    $1  $3"; fi
}

# App shell: revalidated, never immutable
check     /                                  '^HTTP/[0-9.]+ 200'                                        'index served'
check     /                                  '^content-type: text/html'                                  'index is HTML'
check     /                                  '^cache-control: public, max-age=0, must-revalidate'        'index revalidates'
check_not /                                  'immutable'                                                 'index NOT immutable'
check     /js/cv-worker.js                   '^content-type: (text|application)/javascript'             'worker is JavaScript'
check     /js/cv-worker.js                   '^cache-control: public, max-age=0, must-revalidate'        'worker revalidates'
check_not /js/cv-worker.js                   'immutable'                                                 'worker NOT immutable'
check     /js/main.js                        '^cache-control: public, max-age=0, must-revalidate'        'main.js revalidates'
check     /css/app.css                       '^cache-control: public, max-age=0, must-revalidate'        'app.css revalidates'

# Baseline security headers on every response
check     /                                  '^x-content-type-options: nosniff'                          'nosniff'
check     /                                  '^permissions-policy: camera=\(self\), microphone=\(\), geolocation=\(\)' 'Permissions-Policy'
check     /                                  '^referrer-policy: no-referrer'                             'Referrer-Policy'
check     /                                  '^x-frame-options: DENY'                                    'X-Frame-Options'
check     /js/cv-worker.js                   '^x-content-type-options: nosniff'                          'nosniff on worker'
check     /vendor/opencv-4.12.0/opencv.js    '^x-content-type-options: nosniff'                          'nosniff on opencv'

# CSP: ENFORCED (P5-N2). Report-Only must be gone, or it would silently replace enforcement.
check     /                                  '^content-security-policy: '                               'CSP is enforced'
check_not /                                  '^content-security-policy-report-only: '                    'no Report-Only CSP left'
check     /                                  "^content-security-policy: .*script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.jsdelivr.net" 'script-src (unsafe-eval + wasm-unsafe-eval + CDN)'
check     /                                  "connect-src 'self' data: https://cdn.jsdelivr.net"        'connect-src (data: for single-file opencv)'
check     /                                  "worker-src 'self'"                                         'worker-src self'
check     /                                  "object-src 'none'"                                         'object-src none'
check     /                                  "base-uri 'none'"                                           'base-uri none'
check     /                                  "form-action 'none'"                                        'form-action none'
check     /                                  "frame-ancestors 'none'"                                    'frame-ancestors none'

# Vendored opencv.js: self-hosted, JS MIME, immutable
check     /vendor/opencv-4.12.0/opencv.js    '^HTTP/[0-9.]+ 200'                                         'opencv served (200, not a rewrite)'
check     /vendor/opencv-4.12.0/opencv.js    '^content-type: (text|application)/javascript'              'opencv is JavaScript'
check     /vendor/opencv-4.12.0/opencv.js    '^cache-control: public, max-age=31536000, immutable'       'opencv immutable'

# Missing files must be real 404s (no SPA catch-all, no redirect)
check     /vendor/opencv-4.13.0/opencv.js    '^HTTP/[0-9.]+ 404'                                         'missing versioned file 404s'
check     /no-such-file.js                   '^HTTP/[0-9.]+ 404'                                         'missing file 404s'
check_not /no-such-file.js                   '^location:'                                                'missing file is not redirected'

if [[ $fail -eq 0 ]]; then echo "PASS verify-deploy"; else echo "FAIL verify-deploy"; exit 1; fi
