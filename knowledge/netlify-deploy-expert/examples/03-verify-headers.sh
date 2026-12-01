#!/usr/bin/env bash
# Example 03 — post-deploy verification with curl. Point BASE at the live site or a deploy preview:
#   BASE=https://<site>.netlify.app bash knowledge/netlify-deploy-expert/examples/03-verify-headers.sh
# With no BASE it starts the local test server that applies example-site/public/_headers, so the script
# itself is proven to work (a live Netlify deploy is not available from the research environment).
# Netlify also adds its own headers (ETag, default Cache-Control) that the local server does not; the checks
# below only assert what our _headers file controls. The real project tree is checked by scripts/verify-deploy.sh.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SITE="$HERE/example-site"
if [[ -z "${BASE:-}" ]]; then
  node "$HERE/../../_tools/serve.mjs" 8799 --root "$SITE/public" --headers "$SITE/public/_headers" >/dev/null &
  SERVER=$!; trap 'kill $SERVER' EXIT; sleep 1; BASE=http://localhost:8799
fi
fail=0
check() {  # check <path> <header-regex> <description>
  local hdrs; hdrs="$(curl -sSI "$BASE$1")"
  if grep -qiE "$2" <<<"$hdrs"; then echo "ok    $1  $3"; else echo "FAIL  $1  $3"; echo "$hdrs" | sed 's/^/      /'; fail=1; fi
}
check_not() {
  local hdrs; hdrs="$(curl -sSI "$BASE$1")"
  if grep -qiE "$2" <<<"$hdrs"; then echo "FAIL  $1  $3"; fail=1; else echo "ok    $1  $3"; fi
}
check /                                       '^HTTP/[0-9.]+ 200'                                   'index served'
check /                                       '^permissions-policy: camera=\(self\)'                'camera limited to self'
check /                                       '^x-content-type-options: nosniff'                    'nosniff'
check /                                       '^referrer-policy: no-referrer'                       'Referrer-Policy'
check /                                       '^x-frame-options: DENY'                              'X-Frame-Options'
check /                                       '^content-security-policy: '                          'CSP is enforced'
check_not /                                   '^content-security-policy-report-only: '              'no Report-Only CSP left'
check /                                       '^cache-control: public, max-age=0, must-revalidate'  'index revalidates'
check_not /                                   'immutable'                                           'index NOT immutable'
check_not /js/cv-worker.js                    'immutable'                                           'app files are NOT immutable'
check /js/cv-worker.js                        '^cache-control: public, max-age=0, must-revalidate'  'worker revalidates'
check /js/cv-worker.js                        '^content-type: (text|application)/javascript'        'worker is JavaScript'
check /vendor/opencv-4.12.0/opencv.js         '^cache-control: public, max-age=31536000, immutable' 'opencv immutable'
check /vendor/opencv-4.12.0/opencv.js         '^content-type: (text|application)/javascript'        'opencv is JavaScript'
check /vendor/opencv-4.12.0/opencv_js.wasm    '^content-type: application/wasm'                     'wasm MIME (example-site ships this file)'
check /vendor/opencv-4.13.0/opencv.js         '^HTTP/[0-9.]+ 404'                                   'missing files 404 (no SPA catch-all)'
exit $fail
