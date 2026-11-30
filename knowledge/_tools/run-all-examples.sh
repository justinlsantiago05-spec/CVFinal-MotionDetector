#!/usr/bin/env bash
# Runs every runnable example in knowledge/ and prints PASS/FAIL per example.
# Needs: Node 18+, Playwright with Chromium, Python 3 + PyYAML. OpenCV-dependent examples need an opencv.js:
#   OPENCV_JS=/path/to/opencv.js bash knowledge/_tools/run-all-examples.sh
# (defaults to public/vendor/opencv-4.13.0/opencv.js once decision A's file is committed)
set -uo pipefail
cd "$(dirname "$0")/../.."
K=knowledge; fails=0; skipped=()
run() { echo "── $*"; "$@" 2>&1 | grep -E '^(PASS|FAIL|ok |      \{)' | cut -c1-240 || true; [[ ${PIPESTATUS[0]} -eq 0 ]] || fails=$((fails+1)); }
have_cv() { [[ -n "${OPENCV_JS:-}" && -f "$OPENCV_JS" ]] || [[ -f public/vendor/opencv-4.13.0/opencv.js ]]; }

run node $K/webassembly-expert/examples/01-module-memory.mjs
run node $K/frontend-engineer/examples/01-ui-state-machine.mjs
run node $K/ui-designer-apple-liquid-glass/examples/01-contrast-on-glass.mjs
run node $K/ux-designer-apple-hig/examples/03-lint-copy.mjs
run node $K/privacy-security-reviewer/examples/02-static-egress-scan.mjs
run node $K/netlify-deploy-expert/examples/02-check-headers.mjs
run bash $K/netlify-deploy-expert/examples/03-verify-headers.sh
run python3 $K/meta-agent/examples/03-validate-team.py
run node $K/_tools/run-browser-examples.mjs \
  $K/webassembly-expert/examples/02-streaming-mime.html \
  $K/indexeddb-expert/examples/*.html \
  $K/camera-media-expert/examples/*.html \
  $K/frontend-engineer/examples/0[23]-*.html \
  $K/ui-designer-apple-liquid-glass/examples/03-glass-control-bar.html
run node $K/qa-test-engineer/examples/01-fake-camera-e2e.mjs
run node $K/qa-test-engineer/examples/03-network-egress-audit.mjs
if have_cv; then
  run node $K/_tools/run-browser-examples.mjs \
    $K/opencv-js-expert/examples/run-examples.html \
    $K/webassembly-expert/examples/03-worker-opencv-a-b-fallback/index.html \
    $K/privacy-security-reviewer/examples/01-csp-wasm/index.html
  run node $K/qa-test-engineer/examples/02-opencv-fallback-route.mjs
else
  skipped+=("OpenCV-dependent examples (set OPENCV_JS)")
fi
echo "────────"
[[ ${#skipped[@]} -gt 0 ]] && echo "SKIPPED: ${skipped[*]}"
if [[ $fails -eq 0 ]]; then echo "ALL EXAMPLES PASSED"; else echo "$fails example group(s) FAILED"; fi
exit $fails
