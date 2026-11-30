---
name: planning-task-decomposition
description: "Break the webcam motion detector into ordered, parallelizable tasks with owners, dependencies and acceptance criteria. Use when starting the project, starting a playbook phase, or re-planning after a blocker."
---

# Planning and task decomposition

**Roster group:** 3.1 Team operations · **★ Lead:** `orchestrator` · **Shared with:** `meta-agent`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## What you must know
- The playbook has 7 phases: **Define → Design → Core (parallel) → Integrate → Verify → Ship → Improve** (see `CLAUDE.md`).
- Work that can run in parallel must be split along **file-ownership boundaries** (see the ownership table in `CLAUDE.md`). Two agents never edit the same file in the same wave.
- Parallel work is only safe once the **interface contracts** are fixed: the worker message protocol, the `db.js` exports and the `camera.js` exports (`CLAUDE.md` → Contracts).

## How to apply
1. Restate the goal and the locked decisions (browser-only, static Netlify, OpenCV.js in a Worker, IndexedDB, opencv.js A = self-host / B = CDN fallback).
2. List deliverables per phase. For each task record: **owner agent**, files touched, inputs needed (from whom), output, acceptance criteria and the test that proves it.
3. Draw dependencies. Group tasks with no shared files and no unmet inputs into a **wave**, then launch each wave's agents in parallel.
4. Keep each task small enough for one agent run (roughly one module or one spec).
5. Track status (todo / in progress / blocked / review / done). Re-plan when a hand-off reports `BLOCKED`.

## Done when
- [ ] Every roster deliverable has exactly one owner and acceptance criteria.
- [ ] Waves are defined and each wave's tasks are file-disjoint.
- [ ] Contracts are written down before Phase 3 starts.
