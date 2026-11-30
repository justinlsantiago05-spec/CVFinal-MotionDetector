---
name: research-docs-literacy
description: "Know where the project's research and decisions live (docs/ folder) and keep them current. Use at the start of every task and whenever a decision changes."
---

# Project research-docs literacy

**Roster group:** 3.1 Team operations · **★ Lead:** `meta-agent` · **Shared with:** `orchestrator`, `opencv-js-expert`, `webassembly-expert`, `indexeddb-expert`, `ui-designer-apple-liquid-glass`, `ux-designer-apple-hig`, `camera-media-expert`, `frontend-engineer`, `qa-test-engineer`, `netlify-deploy-expert`, `privacy-security-reviewer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## The source of truth
| File | Use it for |
|---|---|
| `docs/README.md` | Index, architecture diagram, key findings, defaults |
| `docs/01-opencv-js-functions-and-loading.md` | Pipeline, function signatures, what's in the build, readiness |
| `docs/02-webassembly-memory-and-workers.md` | Wasm, `cv.Mat` deletion, worker architecture, backpressure, watchdog |
| `docs/03-webcam-getusermedia.md` | Camera, permissions, HTTPS, frame transfer, snapshots |
| `docs/04-indexeddb-storage.md` | Schema, transactions, cooldown, keep-50, quotas |
| `docs/05-netlify-deployment.md` | Hosting, opencv.js delivery (A self-host + B CDN fallback), headers, caching |
| `docs/06-troubleshooting-hangs-devtools.md` | Failure modes, DevTools fixes, QA script |
| `docs/expert-roster.md` | Team, ownership, skills matrix, playbook |
| `CLAUDE.md` | How the team runs, plus the interface contracts |

## Rules
- Read the relevant doc **before** writing code. Cite it (`docs/0N §x`) in your HANDOFF when you follow or deviate from it.
- If you discover the docs are wrong or a decision changed, say so in your HANDOFF under `Doc updates`. The doc's topic owner (or the orchestrator) updates it.
