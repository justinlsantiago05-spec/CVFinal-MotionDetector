# Example 03: A merge-gate record (what to write before pushing to main)

> What good looks like: the gate checks are explicit and evidence-based. Every claim points at a test run or review. A red check blocks the merge, with no exceptions.
> Skills: `code-review-merge-gating`, `architecture-guardrails`, `git-github-workflow`.

## Merge gate: Phase 3 + 4 integration (example)
| # | Check | Evidence | Result |
|---|---|---|---|
| 1 | Owner hand-offs `DONE` | P3-W1, P3-W2, P3-V1, P3-C1, P3-I1, P4-F1 hand-offs | ✅ |
| 2 | Reviews done per ownership table | WASM reviewed camera.js; CV + QA reviewed the pipeline; QA + SEC reviewed db.js; Sable + Wren reviewed the UI | ✅ |
| 3 | Contracts unchanged or approved | One additive change (`stats().restarts`), recorded in CLAUDE.md | ✅ |
| 4 | Guardrails | No server code, no Functions, no new third-party origin. Only the pinned jsDelivr fallback | ✅ |
| 5 | Memory | 10-min soak: worker footprint 61 MB → 63 MB (+3 %); Mat counter flat | ✅ |
| 6 | Storage | 65 saves → 50 kept; cooldown 30 s / 10 s → 3 events; two-tab upgrade OK | ✅ |
| 7 | Egress | Runtime audit: 0 violations; static scan: 0 findings outside the allowlist | ✅ |
| 8 | Accessibility | axe: 0 serious/critical; keyboard pass done; contrast script PASS | ✅ |
| 9 | CSP (Report-Only) | 0 violations on both the A path and the forced-B path, with `'unsafe-eval'` + `connect-src data:` (knowledge/privacy-security-reviewer/examples/01) | ✅ |
| 10 | Docs updated | docs/04 (upgrade gates), docs/05 (CSP) | ✅ |
| 11 | Confidence | Every HANDOFF ≥ 85 % (lowest: Kai 88 %, watchdog timing). Anything below 85 % would go to the user, not be merged | ✅ |

Decision: **merge to main**. Commit message: `app: integrate worker, camera, db and UI (phase 3-4)`.
If any row were ❌, the orchestrator would route the failure to its owner with a new brief and **not** merge. Tests are never skipped or loosened to get green.
