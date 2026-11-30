---
name: cross-browser-mobile-quirks
description: "Handle browser differences: iOS Safari playsinline/muted, requestVideoFrameCallback fallback, Safari/Firefox differences, backdrop-filter support, incognito storage. Use when testing or fixing behavior outside desktop Chrome."
---

# Cross-browser and mobile quirks

**Roster group:** 3.3 Browser platform · **★ Lead:** `frontend-engineer` · **Shared with:** `camera-media-expert`, `qa-test-engineer`, `ui-designer-apple-liquid-glass`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Known quirks
- **iOS Safari:** `<video playsinline muted autoplay>` is required or the video goes fullscreen or won't autoplay. Camera only over HTTPS. It is memory-constrained, so keep 320×240 processing.
- `video.requestVideoFrameCallback` may be missing, so fall back to `setTimeout(…, 1000/fps)`.
- `createImageBitmap(video, {resizeWidth,…})` support varies. Fall back to the canvas `getImageData` path.
- `OffscreenCanvas` 2D in workers is in current Chrome, Firefox and Safari 16.4+. Older browsers fall back to main-thread pixel reads plus a transferred buffer.
- `backdrop-filter` (Liquid Glass): use `-webkit-backdrop-filter` too, and provide a solid fallback via `@supports not (backdrop-filter: blur(1px))`.
- Respect `prefers-reduced-transparency` and `prefers-reduced-motion`.
- **Incognito / private:** IndexedDB is in-memory only. Detect this heuristically (e.g. a small `storage.estimate().quota`) and show a notice.
- Each Netlify deploy preview is a separate origin (new permission prompt, empty DB).

## Test matrix (QA)
Desktop: Chrome, Edge, Firefox, Safari. Mobile: iOS Safari and Android Chrome (manual check at least once before ship).
