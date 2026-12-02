---
name: retention-storage-policy
description: "Enforce the cooldown between saved events, keep only the newest 50 events (add + prune in one transaction), report storage with navigator.storage.estimate/persist, and support reset. Use when saving events, changing limits, or handling quota."
---

# Retention and storage policy

**Roster group:** 3.3 Browser platform · **★ Lead:** `indexeddb-expert` · **Shared with:** `ux-designer-apple-hig`, `privacy-security-reviewer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Save algorithm (docs/04 §5)
1. Cooldown check **first**: `if (now - lastEventAt < cooldownMs) return null`. Set `lastEventAt = now` immediately (no double-save race). Default cooldown **10 s**.
2. `await makeBlobs()` (resolves `{original, result, thumb}`), outside any transaction.
3. One `readwrite` tx over `['events','settings']`: `events.add(record)`; `settings.put({key:'lastEventAt', value:now})`; `events.count()`; if `count > 50`, open a cursor ascending on the primary key and `cursor.delete()` the excess.
4. `await txDone(tx)` and return the new id.

- `lastEventAt` persists, so the cooldown survives a refresh.
- Storage math: 50 × ~60 KB ≈ 3 MB. Show `navigator.storage.estimate()` in the health panel. Optionally call `navigator.storage.persist()` after the first save.
- Quota error → prune to 20, report it through the optional 4th argument `saveMotionEvent(db, event, makeBlobs, {onQuotaPruned})`, keep running. If it still cannot save, throw `StorageFullError`.
- `history`: one row per camera session; prune to 200.
- **Reset all data**: `resetAllData(db, {onComplete})` closes the DB and deletes `motion-detector`. It returns `'deleted'` or `'blocked'`; `'blocked'` means NOT yet deleted, so wait for `onComplete('deleted'|'error')` before reloading or claiming data is gone.
- **Deletes are immediate**: `deleteEvent(db, id)` / `deleteEvents(db, ids)` (batch, one transaction, missing ids ignored) / `clearEvents(db)` remove data at once. There is **no deferred delete and no pagehide flush**.
- **Undo**: the UI keeps the deleted record (with its `original`, `result`, `thumb` Blobs) in memory and calls `restoreEvent(db, record)` (re-`put` by id plus prune to 50 in one transaction; the record needs a positive integer `id` and Blob `result` and `thumb`, else `TypeError`). If 50 newer events exist, the restored oldest record is pruned straight away. It does not touch the cooldown.
- UX (Wren): show "Keeps the latest 50 events" and the cooldown in plain words. Privacy (SEC): data never leaves the device, and deletion is real.
