---
name: blob-object-url-handling
description: "Store JPEG snapshots and thumbnails as Blobs in IndexedDB and display/export them with object URLs without leaking memory. Use when rendering the event library, exporting a snapshot, or storing images."
---

# Blob and object-URL handling

**Roster group:** 3.3 Browser platform · **★ Lead:** `indexeddb-expert` · **Shared with:** `frontend-engineer`, `camera-media-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Rules
- Store `Blob`s directly in IndexedDB (structured clone supports them). Don't use base64 data URLs: they're 33 % bigger and slower.
- Display: `const url = URL.createObjectURL(evt.thumb); img.src = url;`. **Track every URL and `URL.revokeObjectURL(url)`** when a card is removed, the list re-renders, or the event is deleted.
- Pattern: a `Map<id, url>` cache in the gallery module; on re-render, revoke URLs for ids no longer shown.
- Lazy-load the full `original`/`result` images (open on click); the grid uses thumbnails.
- Export: `<a download="motion-2026-11-30T14-03-22.jpg" href={objectURL}>`, then revoke after the click.
- `alt` text for each image: "Motion snapshot, 30 Nov 2026 14:03:22, 4.7 % of frame" (Wren).
