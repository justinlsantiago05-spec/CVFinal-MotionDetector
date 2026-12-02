---
name: indexeddb-schema-versioning
description: "Define and migrate the IndexedDB schema (motion-detector v1: events, settings, history), open with version, handle onupgradeneeded, onblocked, onversionchange and open timeouts. Use when creating or changing stores/indexes or debugging a DB that never opens."
---

# IndexedDB schema and versioning

**Roster group:** 3.3 Browser platform · **★ Lead:** `indexeddb-expert` · **Shared with:** `qa-test-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Schema v1 (docs/04 §2)
- `events`: keyPath `id`, autoIncrement; index `timestamp`. Record: `{id, timestamp, motionPercent, motionAreaPx, boxCount, boxes, frameSize:{w,h}, settings:{sensitivity,minSizePct,mode}, name, original:Blob, result:Blob, thumb:Blob}` (`original` = JPEG frame, `result` = frame with boxes, `name` default "Motion at HH:MM:SS", editable via `renameEvent`)
- `settings`: keyPath `key`. `{key:'sensitivity'|'minSizePct'|'cooldownMs'|'mode'|'lastEventAt', value}`
- `history`: keyPath `id`, autoIncrement; index `startedAt`. `{id, startedAt, endedAt, eventCount, avgFps}`, keep the last 200.

## Open correctly
- `indexedDB.open('motion-detector', 1)`. Stores and indexes are created **only** in `onupgradeneeded`, gated by `const step = n => e.oldVersion < n && n <= e.newVersion`. Use `if (step(1)) {…}` now and `if (step(2))` for future changes. Gating on `oldVersion` alone breaks when an intermediate version is opened (verified: `ConstraintError` → upgrade aborted, `knowledge/indexeddb-expert/examples/01`). Never edit shipped steps or lower the version.
- `onblocked` → banner "Close other tabs of this app".
- On success: `db.onversionchange = () => { db.close(); banner('Updated in another tab — reload') }` and `db.onclose = …`.
- **8 s open timeout** → reject with `DBOpenTimeout` (the health panel shows "DB blocked"). `openDB({onBlocked, onVersionChange, onClose, timeoutMs})` takes these hooks as options; the defaults above apply when omitted.
- **Reset/delete:** `resetAllData(db, {onComplete})` returns `'deleted'` or `'blocked'` (blocked = NOT yet deleted; the delete is queued and `onComplete('deleted'|'error')` fires when it finishes). Never tell the user data is gone while it is `'blocked'`. Deletes are immediate (`deleteEvent`, `deleteEvents(db, ids)`, `clearEvents`); Undo re-adds the in-memory record with `restoreEvent(db, record)`. There is no `snapshot` field and no pagehide flush.
- Same-origin only: each deploy preview has its own empty DB. In private browsing the data is in-memory only.
