---
name: privacy-by-design
description: "Guarantee and prove the 'private Ring camera' promise: zero network egress of frames or snapshots, local-only data, real deletion, honest privacy notice, CDN-fallback trade-off disclosed. Use when reviewing any change touching camera, storage, network, headers or third parties, and before ship."
---

# Privacy by design

**Roster group:** 3.5 Quality, deployment and trust · **★ Lead:** `privacy-security-reviewer` · **Shared with:** `ux-designer-apple-hig`, `indexeddb-expert`, `netlify-deploy-expert`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Guarantees
1. Frames and snapshots never leave the device: no `fetch`/XHR/beacon/WebSocket/WebRTC sends; no analytics or third-party scripts.
2. Data at rest is only in this origin's IndexedDB. "Reset app data" really deletes it. The incognito caveat is disclosed.
3. The camera is used only after an explicit user action; `audio: false`; tracks are stopped on Stop and on page exit.
4. Third parties: **only** the pinned jsDelivr URL, used **only** as the opencv.js fallback (B). It receives the visitor's IP and user agent, but never video. Disclose this in the privacy notice ("If the detector can't load from this site, it is downloaded from the jsDelivr CDN").

## How to prove it (review + test)
- Static review: grep for `fetch(`, `XMLHttpRequest`, `sendBeacon`, `WebSocket`, `RTCPeerConnection`, `<script src=http`, `navigator.sendBeacon`.
- E2E: Playwright `page.on('request')` across a full session. Allowed requests are same-origin plus (only in the forced-B test) the jsDelivr URL. Fail on anything else.
- Headers: `connect-src`/`script-src` limited as in `security-headers-csp`.
- Privacy notice reviewed with Wren (plain language, shown on first run and in the health/about sheet).

## Sign-off
Record a short review in `docs/privacy-review.md` (date, commit, checks, result) before every ship.
