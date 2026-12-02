# Privacy and security review

Owner: `privacy-security-reviewer` (Vera). Reviewer: `orchestrator`.
Format: one record per ship candidate, newest first. Re-review whenever a change touches the network, headers, storage, the camera or third parties.

---

## Review P5-V2: re-review after fixes (2026-12-01)

- **Commit reviewed:** `2119c2c` (HEAD, clean tree). Fixes landed in `976d1e2` and `e5a7fe7`.
- **Method:** same real-Chromium harness as P5-V1 (`.scratch/vera/audit.mjs`, `flush.mjs`, `db2.mjs`, new `undo.mjs`), run against the current `public/` and the current `public/_headers`.
- **Verdict: SIGN-OFF for the local build.** V1, V2 and V3 are fixed and verified. One condition remains that cannot be checked here (see "Post-deploy conditions"). It does not block the local sign-off.

### Re-check results

| Item | Check | Evidence | Result |
|---|---|---|---|
| V1 | `flush.mjs`: delete an event, wait 200 ms, then leave by real navigation (6 runs) and by real tab close (6 runs). | **0 of 12 revivals** (before the fix: 6 of 6 on navigation, 1 of 6 on close). Delete is now immediate (`getEvent`, then `deleteEvent`), and the "Event deleted" toast only appears after the delete finished. Leaving in the same instant as the confirm click (0 ms) can still stop the delete from starting, but then the user was never told "Event deleted". | PASS |
| V1 | `undo.mjs`: delete, check the DB, press Undo; then delete and let the 8 s toast expire. | After delete the DB already shows 1 of 2 events. Undo restores the same id with identical Blob sizes and the same allowlisted keys. After the toast expires the record is gone. The `pagehide` flush path is removed from `library.js`. | PASS |
| V1 | `restoreEvent` in `db.js`. | Writes only allowlisted fields through the same `buildRecord`, requires Blob `result` and `thumb`, prunes to 50 in the same transaction, does not touch the cooldown. Residual: the removed record (with its Blobs) stays in JavaScript memory until the toast ends, then is dropped. Memory only, never persisted. | PASS |
| V2 | Status sheet privacy block (read from the running page). | `#privacy-private` is always visible: "In a private window, events are kept only while it is open." The conditional notice remains as an extra. | PASS |
| V3 | `db2.mjs`: 2 real events, a second tab holds a stubborn connection, Reset confirmed, library opened. | **0 cards visible** (was 2). The DB is still listed (not yet deleted), the UI still says "Close other tabs to finish resetting", and when the other tab released, the reset completed. | PASS |
| Egress, A, enforced | Full cycle: load, Start, motion, 2 events, library, delete, Stop, reset, blocked reset. | 71 requests, all same-origin. 0 external, 0 to jsDelivr. "4.12.0, this site". | PASS |
| Egress, forced B, enforced | Same cycle, `?opencv=cdn`, jsDelivr routed to the vendored file. | Only the pinned URL left the origin (4 fetches, one per page load). "4.12.0, jsDelivr backup". | PASS |
| CSP enforced | The served header on both runs. | `Content-Security-Policy` (no Report-Only header) with `script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' https://cdn.jsdelivr.net; worker-src 'self'; connect-src 'self' data: https://cdn.jsdelivr.net; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; style-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. **0 violations** on both paths, whole cycle works enforced. `X-Frame-Options: DENY` kept. | PASS |
| Other headers | Served values. | `permissions-policy: camera=(self), microphone=(), geolocation=()`, `referrer-policy: no-referrer`, `x-content-type-options: nosniff`. | PASS |
| Static scan | `02-static-egress-scan.mjs public`. | Same as before: 96 outbound `<a href>` links in `resources.html` (user clicks only) plus the literal text "https://" in `copy.js:62`. No new finding. | PASS (documented) |

### Finding status

| ID | Status |
|---|---|
| V1 deleted event can reappear | **Fixed and verified.** |
| V2 incognito disclosure not guaranteed | **Fixed and verified.** |
| V3 stale library during a blocked reset | **Fixed and verified.** |
| V4 narrow jsDelivr in `script-src` and `connect-src` | **Deferred to post-deploy by the orchestrator.** It cannot be tested against the real CDN from here. Recommended, not required. |
| V5 repository link on `resources.html` | **Closed.** The user asked for the GitHub repository to be linked. The scan tool should still ignore `<a href>` (owner `meta-agent`, low priority). |
| V6 hidden tab keeps the camera on | Accepted (disclosed). |

### Post-deploy conditions (user-run, not blocking the local sign-off)

1. After the first Netlify deploy, run `curl -I https://<site>/` and confirm the same headers as above, including the single enforcing `Content-Security-Policy` and `Permissions-Policy: camera=(self), microphone=(), geolocation=()`.
2. Open the live URL in Chrome, press Start, wait for one saved event, and confirm the DevTools Console shows **0** CSP violations and the status sheet says "this site". On a Netlify deploy preview, extra violations from Netlify's own injected script can appear; judge on the production URL.
3. If the detector fails to load or the console shows a CSP block in any browser, revert by renaming the header to `Content-Security-Policy-Report-Only` in `public/_headers` (the file notes how). Firefox and Safari were not tested.
4. Optional hardening V4 afterwards: exact CDN file URL in `script-src`, jsDelivr removed from `connect-src`, then run the forced-B path against the real CDN.

### Sign-off

**SIGN-OFF (local build, commit `2119c2c`).** Zero egress, enforced CSP with 0 violations on both opencv paths, Permissions-Policy, real deletion (single, batch, clear, reset, blocked reset, Undo), allowlisted storage and honest copy are all verified in a real browser. Re-review if anything touches the network, headers, storage, the camera or third parties. The post-deploy conditions above are the user's to run.

confidence: 90%. Every guarantee has a real-browser measurement, and the V1 result is 0 of 12 (it was 7 of 12 before). The remaining 10% is browsers other than Chromium and the live Netlify headers, which I could not test.

---

## Review P5-V1: Phase 5 verify (2026-12-01, superseded by P5-V2 above; kept as the record of the findings)

- **Commit reviewed:** `7b8f968` (HEAD). The tree had only `tests/` changes uncommitted, nothing under `public/`. The first runs were made at `291c557` plus a one-line `library.js` change. The `public/` diff to `7b8f968` is UI wording and a11y only: no storage, camera or network code changed.
- **Method:** a real Chromium run (Playwright with the repo's `tests/fixtures/motion.y4m` as the fake camera), `public/` served on `localhost` with the headers parsed from the real `public/_headers`. Harness: `.scratch/vera/audit.mjs`, `db2.mjs`, `flush.mjs`, `inc.mjs`, `wrun.mjs` (git-ignored scratch, not shipped).
- **Verdict: CHANGES REQUIRED.** Everything below passes except **V1** (deleted events can come back when the tab is closed or navigated within the 8 s Undo window). V1 must be fixed and re-tested before the privacy sign-off is given. V2 to V5 are recommended before ship and are not blocking.

### Checks and evidence

| # | Guarantee | Check | Evidence | Result |
|---|---|---|---|---|
| 1a | Zero egress (static) | `node knowledge/privacy-security-reviewer/examples/02-static-egress-scan.mjs public` | Exit 1, 97 findings. 96 are `<a href="https://...">` links in `resources.html` and 1 is the text "https://" in `copy.js:62` (the "open this site with https://" message). Re-checked: no `<script>`, `<link>`, `<img>`, `<iframe>`, `<form action>`, `@import` or `url(http...)` loads anything external. No `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket`, `EventSource` or `RTCPeerConnection` in `public/js`. `public/js` alone: 1 finding, the `copy.js:62` string. | PASS (documented false positives, see V6) |
| 1b | Zero egress (runtime), A path | Full cycle on `localhost`: load, Start, motion, 2 events saved, library, delete, Stop, reset (including a blocked reset). Every request recorded via `context.on('request')`; every non-localhost request routed and aborted. | 71 requests, all same-origin (`/index.html`, `/css`, `/js`, `/vendor/opencv-4.12.0/opencv.js`, `/how-it-works.html`). 0 external. 0 requests to jsDelivr. Health panel: "4.12.0, this site". | PASS |
| 1c | Zero egress (runtime), forced B | Same cycle with the `Worker` URL rewritten to `/js/cv-worker.js?opencv=cdn` and the jsDelivr URL routed to the local file. | 0 external requests other than the pinned URL `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js` (4 fetches, one per page load). Health panel: "4.12.0, jsDelivr backup". Nothing else left the page. | PASS |
| 2a | CSP Report-Only, A path | Same cycle; console, CDP `Log`, and `securitypolicyviolation` listened to for page and worker. | **0 violations.** Negative control: with `connect-src data:` removed, the harness reports the worker violation ("Connecting to 'data:application/octet-stream;base64,...'"), so the harness can see worker violations. | PASS |
| 2b | CSP Report-Only, forced B | Same. | **0 violations.** | PASS |
| 2c | CSP enforced (same policy, header renamed) | A and B full cycles. | Both pass the whole cycle with **0 violations** and zero blocked loads. | PASS |
| 2d | `'unsafe-eval'` still required | Enforced run with `'unsafe-eval'` removed; also a standalone worker under the same policy. | The app never gets past loading (no Ready card). In the standalone worker `eval` and `new Function` throw `EvalError` and `importScripts` of opencv.js fails with `EvalError`. With it present: `cv.Mat`, `countNonZero` and `BackgroundSubtractorMOG2` work. Matches the knowledge note. | PASS (risk accepted, see below) |
| 2e | `connect-src data:` still required | Control run without it. | Worker CSP violation logged (Wasm still loads through a fallback). Present in `_headers`. | PASS |
| 2f | Stricter policy still works | Enforced A run with `base-uri 'none'; form-action 'none'`. Enforced B run with `script-src` limited to the exact pinned jsDelivr file path, `connect-src` without jsDelivr, plus the same `base-uri`/`form-action`. | Both: full cycle, 0 violations. (B used the routed local file. Path matching on the real CDN was not tested, see V4.) | PASS |
| 3 | Permissions-Policy | Header served for `/index.html`. | `permissions-policy: camera=(self), microphone=(), geolocation=()`. `getUserMedia` works under it. Also served: `x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `x-frame-options: DENY`. No COOP/COEP (not needed). | PASS (live Netlify check still needed after deploy) |
| 4a | Camera only after a user action, no audio | `getUserMedia` calls counted before any click; constraints logged. | 0 calls before the Start click. Constraint `{"audio":false,"video":{...}}`. | PASS |
| 4b | Tracks stop on Stop and on `pagehide` | `track.readyState` read from the streams the app opened. | After Stop: `["video:ended"]`. After a dispatched `pagehide` on a live camera: `live` to `ended`. No audio track ever created. | PASS |
| 4c | Object URLs revoked | `URL.createObjectURL` and `revokeObjectURL` wrapped; live set compared with the thumbnails on screen. | Library open: 2 live URLs for 2 cards. After a delete: the detail URLs and the deleted card's URL are revoked (1 live URL for 1 card). Detail view: all URLs revoked on back or close. Downloads revoke on the next tick. `camera.js` creates none. | PASS |
| 4d | `deleteEvent`, `deleteEvents`, `clearEvents` | Direct calls against `db.js` with 6 seeded events (~900 KB each of Blobs). | Record gone (`getEvent` is `undefined`). Batch delete ignores a missing id. `clearEvents` leaves 0. IndexedDB usage (CDP `Storage.getUsageAndQuota`) fell from 5.48 MB to 73 KB. | PASS |
| 4e | `resetAllData` | UI path: Health sheet, Reset, Delete all. | `deleteDatabase` fired and succeeded, then the page reloaded and showed "All events and settings were deleted.". After reload: `events` 0, `history` 0, `settings` has only the freshly written `cooldownMs`. No localStorage, cookies, CacheStorage, service worker or OPFS data. `sessionStorage` was cleaned (the only key left was my own test hook). The app recreates an empty `motion-detector` DB on load, so "gone" is "gone and re-created empty". | PASS |
| 4f | Blocked reset is honest | A second tab held a connection that ignores `versionchange`; Reset pressed in tab 1. | UI says "Close other tabs to finish resetting / Your data is deleted as soon as the other Motion Detector tabs close." and never "deleted". The database was still listed. "Try again" issued **no** second `deleteDatabase`. When the other tab released the connection, the page reloaded and showed the deleted toast. | PASS (see V3) |
| 4g | Pending delete survives leaving the page | Delete, then leave inside the 8 s Undo window. | A dispatched `pagehide` on a live page: flushed. Real `page.goto` to another page: the deleted event was **still in the DB in 6 of 6 runs**. Real tab close: still there in 1 of 6 runs. The same assertion in the full-cycle harness passed in 3 early runs and failed in the last 4, so the flush is a race, not a guarantee. | **FAIL (V1)** |
| 5 | Honest copy | Read the status-sheet privacy block, the jsDelivr disclosure, the incognito notice, `how-it-works.html` and `resources.html` against the behaviour above. | See "Claims audit" below. | PASS with V2 |
| 6 | `db.js` stores only allowlisted fields | Read every event record after a real motion run, and after seeding with extra caller fields (`evil`, `nested`). | Keys exactly: `boxCount, boxes, frameSize, id, motionAreaPx, motionPercent, name, original, result, settings, thumb, timestamp`. Unknown fields dropped. Blobs are `image/jpeg`. Settings rows are only `cooldownMs` and `lastEventAt`. No logging of Blobs or names (`console` calls print only error names and messages). | PASS |

### Claims audit (what the user is told)

| Claim (source) | True? | Basis |
|---|---|---|
| "Video and snapshots never leave this device." (`health.privacy.message`, tagline, priming) | Yes | Checks 1a to 1c. |
| "Each event saves the original snapshot, a copy with boxes, and a small thumbnail, only in this browser." (`health.privacy.stored`) | Yes | Check 6: exactly the three JPEG Blobs, same origin IndexedDB. |
| "If the detector can't load from this site, its file is downloaded from the jsDelivr CDN. jsDelivr can see your IP address and browser type, as with any download. Your video is never sent." (`health.privacy.backup`, how-it-works, fallback banner) | Yes | Check 1c; the request carries no video and, with `Referrer-Policy: no-referrer`, no page URL. |
| "No account, no analytics", "no server that receives it" (how-it-works) | Yes | No such code; scan clean. |
| Camera "runs only after you press Start camera", "no microphone access", "indicator stays on while this tab is in the background, and turns off when you press Stop camera or leave the page" (how-it-works) | Yes | Checks 4a and 4b. Background behaviour matches the code (only the pump pauses). Honest. |
| "Keeps the latest 50 events", "at most one every 10 seconds" | Yes | `MAX_EVENTS = 50`; default cooldown 10 s. |
| "unless your browser clears site data to free space", "Files you downloaded are not affected" | Yes | Matches eviction behaviour and the download flow. |
| "Delete all events and settings ... removed from this browser" (reset confirmation) and "Event deleted" | Yes for reset. **Not always for a single event** (V1). | Checks 4e and 4g. |
| "This looks like a private window: events are kept only while it is open." (health note) | True when shown, but **the detection often does not fire** (V2). | In an ephemeral Chromium context the quota is 10.7 GB, so the `< 150 MB` heuristic does not trigger and the note stays hidden. `how-it-works.html` does carry the plain statement. |
| `resources.html` | Yes | Only outbound links the user clicks. No resource loads. `Referrer-Policy: no-referrer` means a click sends no referrer. |

### Decisions

1. **Enforce the CSP in v1 (change `Content-Security-Policy-Report-Only` to `Content-Security-Policy`).** Report-Only has no reporting endpoint, so in production nobody would see a violation, and it blocks nothing. The enforced policy passed the whole cycle on both paths here with 0 violations. The protection (no script can send data anywhere but same origin or jsDelivr) is the point of the policy in a privacy product. Conditions: `netlify-deploy-expert` runs the deploy-preview smoke test with the enforcing header (curl -I plus the camera cycle with 0 console violations, A path), and keeps a one-line revert. Chromium only was tested: Firefox and Safari are unverified, so a fast rollback matters. A deploy preview may inject Netlify's own script and cause violations that do not occur in production; check the production URL as well.
2. **`base-uri`: use `'none'`, and add `form-action 'none'`.** The app has no `<base>` element, uses only root-relative URLs, and the only `<form>` (rename) is handled in JavaScript with `preventDefault`. Both are stricter at no cost and passed the enforced run (2f). These two directives are not covered by `default-src`.
3. **`X-Frame-Options: DENY`: keep it.** Nash is right: `frame-ancestors` is ignored in a Report-Only policy and by older browsers, so DENY is the only protection against framing while the policy is Report-Only, and defence in depth once it is enforced. Nothing in the app is meant to be framed.
4. **`'unsafe-eval'` stays**, re-verified. opencv.js's Embind glue evaluates strings; without it the detector never loads. Accepted and documented risk: no user-controlled string is ever evaluated; every script is same-origin or the pinned jsDelivr file.

### Findings

| ID | Severity | Finding | Owner | Status |
|---|---|---|---|---|
| V1 | **Medium, required before sign-off** | **A deleted event can reappear.** `library.js` hides the event, shows "Event deleted" and only deletes after the 8 s Undo toast, or on `pagehide` / `visibilitychange`. A transaction started in `pagehide` is not reliable: the browser aborts the transactions of a document that is unloading. Measured: leaving through a normal navigation or reload kept the event 6 of 6 times; closing the tab kept it 1 of 6. The user was told it was deleted. This breaks "deletion is real". `db.js` itself is not at fault: `deleteEvents` is a single transaction and works on a live page. | `indexeddb-expert` (new export) + `frontend-engineer` (`library.js`) | Open |
| V2 | Low to Medium | The incognito disclosure depends on a storage-quota guess (`< 150 MB`) that does not fire in at least one ephemeral Chromium context. The note is then silently missing in the status sheet. | `ux-designer-apple-hig` (copy), `frontend-engineer` | Open |
| V3 | Low | While a reset is **blocked** (another tab holds the DB), the library still shows the old events and thumbnails (2 of 2 cards visible) although "Reset" was confirmed, and their object URLs stay live until reload. The data is in memory only, but the UI no longer matches what the user asked for. | `frontend-engineer` | Open |
| V4 | Low (hardening) | `script-src` allows the whole `https://cdn.jsdelivr.net` host. jsDelivr serves arbitrary npm and GitHub files, so any script an attacker could inject could be loaded from it. `connect-src` jsDelivr also looks unnecessary (B works without it, see 2f). | `netlify-deploy-expert` | Open (optional for v1) |
| V5 | Info | The egress scan exits non-zero because of 96 outbound `<a href>` links in `resources.html` and one literal "https://" string. These are not requests. The scan tool should ignore `<a href>` and plain strings so a future real finding is not buried. `resources.html` also links to the project's public repository, which shows the repository owner's account name; the user should confirm that is intended. | `meta-agent` (scan example), orchestrator (ask the user) | Open |
| V6 | Info | A hidden tab keeps the camera on (only detection pauses). This is disclosed in `how-it-works.html` and the pause copy, so it is honest. Noted for the user's awareness. | none | Accepted |

### Requested changes (the exact "what unblocks")

**V1.** Pick one of these two:
1. (Preferred) Delete the record at once, keep the removed record (with its Blobs) in memory, and make Undo put it back. This needs one new `db.js` export, for example `restoreEvent(db, record)` (a `put` with the original `id`, then prune to 50), added through the orchestrator's contract process. Then closing the tab inside the window cannot bring the event back; the worst case is that Undo is lost.
2. Keep deferral but write a durable marker when the user confirms, for example a `pendingDeleteIds` row in `settings` that `openDB`/init purges on the next load.

   After the fix, `qa-test-engineer` adds a test: delete, navigate away within 8 s, reopen, expect the event gone (or restored only by Undo).

**V2.** Add one always-visible sentence to the status sheet privacy block: "In a private window, events are kept only while it is open." Keep the detection as an extra, louder notice.

**V3.** In `startReset`, after `db = null`, call `library.refresh()` (it returns `[]` with no database) so the grid empties and the thumbnail URLs are revoked.

**V4.** Optional for v1. Use the exact file URL as the jsDelivr source in `script-src` (`https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js`) and drop jsDelivr from `connect-src`. Re-test the forced-B path against the real CDN on the deploy preview, because I only tested the routed local file (path matching is ignored after a redirect, and jsDelivr is not expected to redirect this URL).

### What is not covered

- Firefox and Safari were not tested. CSP, Permissions-Policy and IndexedDB behaviour were checked in Chromium only.
- The live Netlify response headers cannot be checked until a deploy exists. `_headers` is parsed here by the repo's own server helper, not by Netlify.
- The real jsDelivr download was not exercised (the request was routed to the vendored copy), so the live CDN path and its headers are unverified.
- Real-world incognito quota was not measured; only the ephemeral Playwright context.

### Sign-off

**Not yet signed.** Conditional: once V1 is fixed and re-tested, and the enforcing CSP passes the deploy-preview smoke test, I will record **SIGN-OFF** here. V2 to V4 are recommended and do not block.

confidence: 88%. Real-browser evidence for checks 1 to 6 and the harness has a negative control, so the PASS rows are solid. The V1 flush result comes from 6 runs per method in headless Chromium; the exact rate may differ by browser, but the spec says documents being unloaded abort their transactions, so the risk is real. Not covered: other browsers and the live Netlify headers.
