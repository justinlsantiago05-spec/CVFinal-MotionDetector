# Example 02: Routing a HANDOFF (hub-and-spoke)

> What good looks like:
> - The orchestrator reads every field of the expert's `HANDOFF`.
> - It turns `needs_from`, `review_requested_from` and `contract_changes` into **new, self-contained briefs**.
> - Experts never talk to each other directly (they have `disallowedTools: Agent`).
> - Prefer **resuming** an expert (keeping its context) when sending follow-up work on the same task.
>
> Source: https://code.claude.com/docs/en/sub-agents. "To continue an existing subagent's work, ask Claude to resume it… Claude uses the SendMessage tool with the agent's ID or name."

## Incoming
```
HANDOFF
agent: camera-media-expert
task: P3-C1 camera.js
status: PARTIAL
summary: startCamera/stopCamera, frame pump, overlay and snapshots done. Watchdog done. Worker restart path untested
         because cv-worker.js only answered `ready` with the stub, never `error{fatal}`.
files_changed: public/js/camera.js
commits: 3f2c1aa camera: frame pump with one frame in flight; 9b7e002 camera: snapshot + thumbnail
tests: fake-camera E2E reaches Watching (PASS); snapshot ≤100 KB (PASS); watchdog restart (NOT RUN)
contract_changes: add `stats()` field `restarts` (number) to createDetector() return value
needs_from: webassembly-expert: a debug message {type:'debug-hang'} in cv-worker.js that stops replying, to test the watchdog
review_requested_from: webassembly-expert, ux-designer-apple-hig
risks: Safari lacks createImageBitmap resize options → fallback path implemented but untested
doc_updates: none
```

## Orchestrator decisions
| Field | Decision | Action |
|---|---|---|
| `contract_changes` | **Approve.** It is additive and backward compatible | Edit CLAUDE.md `createDetector() → {…, stats()}` to document `restarts`; notify `frontend-engineer` (consumer) in its next brief |
| `needs_from` webassembly-expert | **Approve, dev-only** | Resume `webassembly-expert` with brief P3-W2 (below) |
| `review_requested_from` | Queue after P3-W2 lands | Briefs to `webassembly-expert` (pump/watchdog review) and Wren (error-state copy and announcements) |
| `risks` Safari | Track | Add to the QA cross-browser list (`cross-browser-mobile-quirks`) |
| `status: PARTIAL` | Not mergeable | The merge gate stays closed for camera.js until the watchdog test passes |

## Outgoing brief (resume webassembly-expert)
```
Task P3-W2 (follow-up to P3-W1): add a DEV-ONLY message {type:'debug-hang'} to public/js/cv-worker.js that makes the
worker stop replying to subsequent 'frame' messages (to let camera.js prove its 5 s watchdog). Guard it so it is
ignored unless self.location.search contains debug=1. No other contract changes.
Acceptance: with ?debug=1, after debug-hang, camera.js stats().restarts increments within ~5 s (QA soak skill step 4).
End with a HANDOFF block.
```

## Anti-patterns this avoids
- Letting camera-media-expert edit `cv-worker.js` itself (an ownership violation).
- Approving a contract change without updating CLAUDE.md, which leaves the consumers broken.
- Merging a `PARTIAL` hand-off because "most of it works".
