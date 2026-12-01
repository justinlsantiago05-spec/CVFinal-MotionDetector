// FULL-APP E2E: STUB, to be activated after Milo's Phase 4 hand-off (P5-Q1).
// Not matched by playwright.config.mjs (testMatch is *.spec.mjs) so it is neither run nor reported as skipped.
// To activate: `git mv tests/e2e/app.e2e.todo.mjs tests/e2e/app.spec.mjs`, fill in the selectors from the real
// public/index.html (prefer getByRole / getByLabel), and remove every `test.fixme` below.
//
// Environment (already configured in playwright.config.mjs):
//   * Chromium --use-fake-ui-for-media-stream --use-fake-device-for-media-stream
//     --use-file-for-fake-video-capture=tests/fixtures/motion.y4m  (12 fps, 4 s still / 4 s person walks / 4 s still, looping)
//   * `egress` fixture from ../helpers/test.mjs: fails any test that touches a non-localhost host
//     (only the B test opts in with { allowCdn: true }).
import { test, expect, CDN, VENDOR_URL_GLOB } from '../helpers/test.mjs';

test.describe('full app (camera -> event -> library)', () => {
  test.fixme('TODO load: reaches Ready within 30 s; health panel shows OpenCV 4.12.0 and source "self"; request log: only localhost', async () => {});
  test.fixme('TODO fallback B: route VENDOR_URL_GLOB -> 404, allowCdn:true -> Ready with source "cdn"; egress = same-origin + the one jsDelivr URL', async () => {});
  test.fixme('TODO both A and B fail: fatal load error shown with a Retry action; no spinner forever', async () => {});
  test.fixme('TODO motion -> boxes -> event: Start camera -> Watching -> person enters in the y4m -> Motion state, boxes drawn on the overlay canvas, one event appears newest-first in the library', async () => {});
  test.fixme('TODO warm-up: no event is saved while state is warming-up (MOG2 mode and after a sensitivity change)', async () => {});
  test.fixme('TODO cooldown: continuous motion over two y4m loops with cooldown 10 s -> at most the expected number of events; reload mid-cooldown -> no extra event', async () => {});
  test.fixme('TODO sliders: sensitivity/minimum size change behaviour; aria-valuetext "Sensitivity 50 of 100"; values persist across reload', async () => {});
  test.fixme('TODO exactly 50: seed 65 events through the real db.js with cooldown 0 -> library shows exactly 50, newest first', async () => {});
  test.fixme('TODO refresh persistence: events + settings survive reload; thumbnails render (object URLs revoked on close)', async () => {});
  test.fixme('TODO rename / delete / undo: rename persists; delete shows Undo; Undo restores; pagehide flushes deferred deletes via deleteEvents', async () => {});
  test.fixme('TODO two-tab upgrade/blocked: tab 2 with DB_VERSION=2 build -> tab 1 shows "Updated in another tab - reload"; ignoring tab -> "Close other tabs" banner within 8 s', async () => {});
  test.fixme('TODO reset all data: confirm dialog -> "deleted" -> app restarts empty; with a blocking tab -> message says NOT deleted yet, then completes after the other tab closes', async () => {});
  test.fixme('TODO permission denied: stub getUserMedia (addInitScript, NotAllowedError) -> CameraDenied copy with recovery action; also NotFound, NotReadable, CameraLost mid-session', async () => {});
  test.fixme('TODO watchdog: worker debug-hang -> restart within ~5 s, restart count +1, detection resumes; debug-abort -> recreated; no ready in 45 s -> ?opencv=cdn fallback', async () => {});
  test.fixme('TODO hidden tab: visibilitychange -> pump pauses, no backlog, reset() on return', async () => {});
  test.fixme('TODO axe: @axe-core/playwright on every state (empty, watching, motion, library, dialog, error, health): 0 serious/critical; keyboard-only pass; reduced-motion', async () => {});
  test.fixme('TODO privacy: no request leaves localhost during a full session; CSP/Permissions-Policy headers when served with _headers', async () => {});
});

// SOAK (separate, opt-in: SOAK=1): 10 minutes with the y4m at 12 fps.
//   * sample every 30 s: CDP Performance.getMetrics JSHeapUsedSize (main), worker debug-stats {liveHandles, heapBytes}
//   * PASS: liveHandles constant, heapBytes growth < 10 % after warm-up, fps stable, restart count 0
//   * extra: settings churn (MOG2 sensitivity x50) -> no growth; open/close library 50x -> blob URL count flat
test.describe('soak (SOAK=1)', () => {
  test.fixme('TODO 10-minute flat-memory soak', async () => {});
});
