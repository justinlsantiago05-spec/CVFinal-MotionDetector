---
name: microcopy-error-states
description: "Write plain-language UI text: status labels, camera errors, blocked DB, quota, worker restarts, CDN fallback, incognito caveat, empty library. Use when any user-visible string is added or changed."
---

# Microcopy and error states

**Roster group:** 3.4 Design (Apple style) · **★ Lead:** `ux-designer-apple-hig` · **Shared with:** `camera-media-expert`, `indexeddb-expert`, `privacy-security-reviewer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Voice
Short, calm, specific, and always with a next step. No jargon (no "Wasm", "IndexedDB", "Mat" in the UI). Sentence case.

## Copy deck (starter; keep the canonical version in docs/ux-flows.md)
| Situation | Text | Action |
|---|---|---|
| Loading | "Getting the detector ready…" | — |
| CDN fallback | "Loading the detector from a backup source…" | — |
| OpenCV failed | "The detector couldn't load. Check your connection and try again." | Retry |
| Priming | "Motion Detector uses your camera to spot movement. Video stays on this device and is never uploaded." | Start camera |
| Denied | "Camera access is off. Turn it on from the camera icon in the address bar, then try again." | Try again |
| Busy | "Your camera is being used by another app. Close it and try again." | Try again |
| No camera | "No camera found. Connect one and try again." | Try again |
| Warming up | "Learning the scene — hold still for a moment." | — |
| DB blocked | "Close other tabs of Motion Detector to continue." | Reload |
| Storage full | "Storage is full, so older events were removed." | Manage |
| Restarted | "The detector restarted." | — |
| Hidden tab | "Paused while this tab is in the background." | — |
| Incognito | "Private window: events will be deleted when you close it." | — |
| Empty library | "No events yet. Motion snapshots will appear here." | — |
| Reset confirm | "Delete all events and settings from this device? This can't be undone." | Delete / Cancel |
