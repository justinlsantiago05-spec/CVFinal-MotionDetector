---
name: code-review-merge-gating
description: "Review diffs against the research docs, contracts and acceptance criteria, and allow only green, reviewed work onto main. Use before merging or pushing any change, or when asked to review a diff."
---

# Code review and merge gating

**Roster group:** 3.1 Team operations · **★ Lead:** `orchestrator` · **Shared with:** `frontend-engineer`, `qa-test-engineer`, `privacy-security-reviewer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Review checklist
- **Correctness vs docs:** pipeline (docs/01), worker and memory rules (docs/02), camera (docs/03), IndexedDB (docs/04), Netlify (docs/05), hang prevention (docs/06).
- **Contracts:** message names and payloads, and `db.js`/`camera.js` exports, match `CLAUDE.md`. Contract changes require orchestrator sign-off and notifying every consumer.
- **Memory:** every `cv.Mat`/`MatVector`/`contours.get(i)`/kernel/MOG2 is deleted; every object URL is revoked; every `ImageBitmap` is `.close()`d.
- **Hang safety:** the worker always replies; load and DB-open timeouts exist; `onblocked`/`onversionchange` are handled.
- **Privacy:** no new network egress. Headers are unchanged or were reviewed by `privacy-security-reviewer`.
- **Ownership:** the diff only touches files owned by the authoring agent, or carries the owner's review.
- **Tests:** relevant QA tests were added or updated and pass.

## Merge gate
1. Owner hand-off says `DONE`, with tests listed.
2. The reviewers named in the ownership table have reviewed it.
3. `qa-test-engineer` is green. `privacy-security-reviewer` signs off for anything touching network, headers, storage or camera.
4. Then commit with a clear message and push (see `git-github-workflow`).
