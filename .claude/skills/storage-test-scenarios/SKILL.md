---
name: storage-test-scenarios
description: "Test IndexedDB behavior: more than 60 events leaves exactly 50 newest, cooldown counts, refresh persistence, two-tab version upgrade, quota/abort handling, reset. Use when db.js changes or before release."
---

# Storage test scenarios

**Roster group:** 3.5 Quality, deployment and trust · **★ Lead:** `qa-test-engineer` · **Shared with:** `indexeddb-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Scenarios
1. **Keep-50:** with cooldown set to 0 (test hook), save 65 events → `count() === 50`, the ids are the newest 50, and the gallery shows 50.
2. **Cooldown:** cooldown 10 s, continuous motion for 30 s → at most 3 events. After a reload mid-cooldown, no extra event (the persisted `lastEventAt` is respected).
3. **Persistence:** reload → events, settings (slider positions) and history are still there.
4. **Upgrade with two tabs:** tab 1 opens v1. Load a build with `DB_VERSION=2` in tab 2 → tab 1 receives `versionchange`, closes and shows the banner; tab 2 upgrades without hanging.
5. **Blocked:** tab 1 that ignores `versionchange` (test build) → tab 2 shows the "close other tabs" banner within the timeout; no infinite spinner.
6. **Abort:** simulate a failing add (e.g. a non-cloneable value via a test hook) → the tx aborts, no partial prune, and the error is surfaced.
7. **Reset app data:** the DB is deleted and the app restarts empty.
8. **Object URLs:** open and close the library 50× → no growth in blob URL count (dev counter).
