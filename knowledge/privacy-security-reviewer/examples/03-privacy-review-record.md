# Example 03: Privacy review record (template + filled example)

> What good looks like:
> - Every guarantee from the `privacy-by-design` skill gets a **check with evidence** (a command or test, plus its output) and an owner for each finding.
> - The CDN fallback trade-off is disclosed, not hidden.
> - The record lives in `docs/privacy-review.md` and is updated before every ship.

## Review: release candidate (example)
- **Commit:** `abc1234`. **Reviewer:** privacy-security-reviewer. **Date:** 2026-12-05

| Guarantee | Check | Evidence | Result |
|---|---|---|---|
| Frames/snapshots never leave the device | Static scan `node knowledge/privacy-security-reviewer/examples/02-static-egress-scan.mjs public` | `PASS: no egress paths found` (the vendored opencv.js is excluded and reviewed as third party) | ✅ |
| (same) | Runtime audit (QA example 03 pattern) across a full session: start, motion, save 3 events, open library, delete one | 0 non-localhost requests; in the forced-B test, only the pinned jsDelivr URL | ✅ |
| Camera only after a user action; no audio | Code review of camera.js: `getUserMedia` is only called from the Start click handler; `audio:false` | Line refs in the HANDOFF | ✅ |
| Tracks stopped on Stop and on page exit | E2E: after Stop, `track.readyState === 'ended'`; there is a `pagehide` handler | Test log | ✅ |
| Data only in this origin's IndexedDB; reset really deletes | QA storage scenario 7: after Reset, `indexedDB.databases()` no longer lists `motion-detector` | Test log | ✅ |
| Headers | `bash knowledge/netlify-deploy-expert/examples/03-verify-headers.sh` on the deploy preview | All ok | ✅ |
| CSP | Report-Only on the preview: 0 violations on the A path and the forced-B path | Console logs | ✅ |
| Honest disclosure | Privacy line on the Ready card; CDN sentence in the About/health sheet (copy deck) | Wren sign-off | ✅ |
| Incognito caveat | "Private window" notice shown when the quota heuristic triggers | Screenshot | ✅ |

## Findings
| Severity | Finding | Owner | Status |
|---|---|---|---|
| Medium | opencv.js requires `'unsafe-eval'` in `script-src` (Embind glue). Verified: without it, `cv` is undefined. Accepted risk: no user-controlled strings are ever evaluated; all scripts are same-origin or the pinned CDN | privacy-security-reviewer | Accepted, documented |
| Low | Single-file opencv.js fetches its own `data:` URL; `connect-src` must include `data:`, or a CSP violation is logged (it still works through a fallback) | netlify-deploy-expert | Fixed in `_headers` |

**Sign-off:** ✅ ship. Re-review if anything touches the network, headers, storage, the camera, or third parties.
