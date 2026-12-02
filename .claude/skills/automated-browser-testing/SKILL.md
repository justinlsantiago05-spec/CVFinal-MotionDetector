---
name: automated-browser-testing
description: "Write Playwright end-to-end tests that run the real app with a fake camera (Chromium --use-fake-ui-for-media-stream, --use-fake-device-for-media-stream, --use-file-for-fake-video-capture=*.y4m) and assert boxes, events and states. Use when adding or running automated tests."
---

# Automated browser testing

**Roster group:** 3.5 Quality, deployment and trust · **★ Lead:** `qa-test-engineer` · **Shared with:** `camera-media-expert`, `frontend-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Setup
- `tests/` with `@playwright/test`. Serve `public/` with a static server on `localhost` (secure context).
- Chromium launch args:
  ```js
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
         '--use-file-for-fake-video-capture=tests/fixtures/motion.y4m']
  ```
  The default fake device shows a moving pattern. A `.y4m` fixture gives deterministic scenes (static, then a person walking in). Generate fixtures with ffmpeg; keep them small.
- Run with `--trace off` by default.

## Core E2E tests
1. Loads → `Ready` within 30 s; health panel shows OpenCV version and source `self`.
2. **Fallback:** route `/vendor/opencv-4.12.0/opencv.js` → 404 (`page.route`) → app reaches `Ready` with source `cdn`.
3. Start camera → `Watching`; motion fixture → at least one box drawn and the `Motion` state.
4. Events saved respect the cooldown. The library renders newest first.
5. Sliders change behavior (sensitivity 1 → no event on the subtle fixture; 100 → event).
6. Permission denied → `CameraDenied` copy. Verified: headless Chromium without the fake-ui flag gives `NotSupportedError`, and `grantPermissions`, CDP deny and `--deny-permission-prompts` don't produce a denial. **Stub it** with `page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x','NotAllowedError')) })` (`knowledge/qa-test-engineer/examples/01`).
7. axe scan of each state (see `accessibility-wcag-hig`).

## Unit tests
Pure functions (slider mapping, debounce, prune count) run in Node or in-page.
