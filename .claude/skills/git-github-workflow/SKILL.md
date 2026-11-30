---
name: git-github-workflow
description: "Branch, commit and push conventions for this repo. Use whenever committing, pushing, or preparing changes for main."
---

# Git/GitHub workflow

**Roster group:** 3.1 Team operations · **★ Lead:** `orchestrator` · **Shared with:** `opencv-js-expert`, `webassembly-expert`, `indexeddb-expert`, `camera-media-expert`, `frontend-engineer`, `qa-test-engineer`, `netlify-deploy-expert`, `privacy-security-reviewer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Rules
- Small, focused commits with one logical change each. Message format: `<area>: <imperative summary>`, e.g. `worker: delete contour Mats every frame`.
- Experts **commit on their working branch and report the commit SHAs in their HANDOFF**. Only `orchestrator` merges or pushes to `main`, after the merge gate.
- Never commit secrets (there are none by design: no API keys), large generated junk, `node_modules/` or test artifacts.
- **Exception:** `public/vendor/opencv-4.13.0/opencv.js` (~10–11 MB, decision A) **is committed** on purpose. Don't modify a file under a versioned vendor path; add a new versioned folder instead.
- Don't rewrite published history. Use `git push -u origin <branch>` and retry network errors with backoff.
- Before pushing, run `git status` and `git diff --stat` and check that only intended files changed.
