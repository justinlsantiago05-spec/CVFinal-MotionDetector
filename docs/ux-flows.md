# UX flows: states, flows, copy deck and accessibility

> Owner: Wren (`ux-designer-apple-hig`). Reviewers: Sable (`ui-designer-apple-liquid-glass`), `privacy-security-reviewer`.
> Implementers: `frontend-engineer` (renders it), `camera-media-expert` and `webassembly-expert` (emit the events).
> Basis: Apple HIG (onboarding, privacy, alerts, feedback, writing, sliders, accessibility) and `knowledge/ux-designer-apple-hig/`. Visual styling lives in `docs/ui-spec.md` (Sable); this file defines behavior, words and accessibility.

## 0. Principles for this app

- **Trust first.** People point a camera at their home. Say plainly that video stays on the device, and say honestly when the engine file comes from a backup source.
- **Ask in context.** The camera prompt appears only after **Start camera** is pressed, never at page load.
- **One term.** The thing we save is an **event**. The list is the **Event library** (one exception: the narrow control-bar button is labelled "Library", with the full name in its `aria-label`). The UI never says scan, capture, recording or clip.
- **No jargon** outside the Detector status sheet (no "OpenCV", "Wasm", "IndexedDB", "MOG2" elsewhere). Enforced by the copy linter.
- **Every error has a fix and an action.** Errors are inline banners, not alerts.
- **Only two alerts exist:** delete one event, and reset app data. Everything else is inline status or a toast.
- **Defaults work.** Sensitivity 50, Minimum size 1 %, mode Standard, cooldown 10 s, keep newest 50. No tutorial.

Shared UI vocabulary used below: `.app`, `.stage`, `#video`, `#overlay`, `.status-pill[data-state]`, `.control-bar`, `.btn .btn-primary .btn-secondary .btn-destructive`, `.slider`, `.segmented`, `.sheet`, `.event-grid`, `.event-card`, `.banner[data-kind=error|info]`, `.toast`, `.site-nav`, `.page`, `#status` (the live region).

## 1. State machine

```mermaid
stateDiagram-v2
  [*] --> LoadingOpenCV
  LoadingOpenCV --> Ready: OPENCV_READY
  LoadingOpenCV --> OpenCVFailed: OPENCV_FAILED
  OpenCVFailed --> LoadingOpenCV: RETRY
  Ready --> RequestingCamera: START (user presses Start camera)
  RequestingCamera --> WarmingUp: CAMERA_OK
  RequestingCamera --> CameraDenied: CAMERA_DENIED
  RequestingCamera --> CameraBusy: CAMERA_BUSY
  RequestingCamera --> NoCamera: NO_CAMERA
  RequestingCamera --> CameraUnavailable: CAMERA_UNAVAILABLE
  RequestingCamera --> Ready: CANCEL (quiet, no banner)
  Ready --> InsecureContext: INSECURE (checked before starting)
  CameraUnavailable --> RequestingCamera: RETRY
  CameraDenied --> RequestingCamera: RETRY
  CameraBusy --> RequestingCamera: RETRY
  NoCamera --> RequestingCamera: RETRY
  WarmingUp --> Watching: WARM (about 30 frames)
  Watching --> Motion: MOTION (3 motion frames in a row)
  Motion --> Watching: CALM
  Watching --> WarmingUp: RELEARN (Adaptive: sensitivity released, or mode changed)
  Motion --> WarmingUp: RELEARN
  WarmingUp --> Paused: HIDDEN
  Watching --> Paused: HIDDEN
  Motion --> Paused: HIDDEN
  Paused --> WarmingUp: VISIBLE
  WarmingUp --> Stopped: STOP
  Watching --> Stopped: STOP
  Motion --> Stopped: STOP
  Paused --> Stopped: STOP
  Stopped --> RequestingCamera: START
```

**Global events** (valid in any state, as in `knowledge/frontend-engineer/examples/01-ui-state-machine.mjs`):
- `CAMERA_LOST` (the camera track ended mid-session): go to `Stopped` and show the error banner `states.CameraLost` with **Try again** (sends `START`). Announce title and message.
- `DETECTOR_RESTARTED`: stay in the same state; show the info banner `states.DetectorRestarted` for 3 s. After a restart the detector must relearn, so also send `RELEARN` when the state is Watching or Motion.
- `RESET_DATA`: go to `LoadingOpenCV` (the page reloads).

**Not machine states (sub-messages and overlays):**
- `OpenCVFallback` is a sub-message of `LoadingOpenCV`, shown while backup source B loads. It is not an error.
- `Relearning` is a sub-message of `WarmingUp`, used when the warm-up comes from `RELEARN` instead of a fresh start.
- `DBBlocked`, `StorageFull` and `Incognito` are **overlays**: banners that sit on top of whatever camera state is active. They never stop the camera. `DBBlocked` disables saving and the library until the user reloads. `StorageFull` is shown once per prune.

**Delta for the frontend example:** add `RELEARN` to `Watching` and `Motion` (target `WarmingUp`), and `STOP` from `Paused` already exists. Everything else matches.

### 1.1 What each state shows

Copy keys are in the deck (section 5). "Announce" is the single polite message sent to `#status` when the state is entered. Nothing is announced per frame.

| State | Pill (`data-state`) | Title / message | Primary action | Announce | Notes |
|---|---|---|---|---|---|
| LoadingOpenCV | `loading` | Getting the detector ready / This takes a few seconds the first time. | none | "Getting the detector ready" | Start camera is disabled with a visible reason. Library is browsable. |
| LoadingOpenCV + fallback | `loading` | Using a backup source / its file is loading from a backup source (jsDelivr). Your video is never sent. | Privacy details (link) | "Using a backup source" (once) | Replaces the message in place; no focus move. The Privacy details link opens the status sheet. |
| OpenCVFailed | `error` | The detector couldn't load / Check your connection and try again. | Try again | title and message together as one string | Error banner. Focus moves to Try again. |
| Ready | `ready` | Ready when you are / Video stays on this device and is never uploaded. | Start camera | "Ready. Start camera when you are." | The only primary action on screen. A **Privacy details** link opens the status sheet. |
| RequestingCamera | `loading` | Waiting for camera access / Choose Allow in your browser's prompt. | none | "Waiting for camera access" | A quiet **Cancel** action returns to Ready with no banner (camera.js rejects with `AbortError`, which the UI treats as a cancel, never as an error). Never blocks the rest of the UI. The prompt may never be answered. |
| CameraDenied | `error` | Camera access is off / Turn it on from the camera icon in the address bar, then try again. | Try again | title and message | Banner plus "How do I do this?" disclosure. Focus moves to Try again. No modal. |
| CameraBusy | `error` | Your camera is busy / Another app is using it. Close that app, then try again. | Try again | title and message | Same pattern. |
| NoCamera | `error` | No camera found / Connect a camera, then try again. | Try again | title and message | Same pattern. |
| CameraUnavailable | `error` | The camera can't start / Something stopped it. Close other apps that use the camera, then try again. | Try again | title and message | Generic fallback. Same pattern. |
| InsecureContext | `error` | This page isn't secure / The camera needs a secure connection (HTTPS). Open this site with https://, then reload. | Reload | title and message | Checked before `getUserMedia`; Start camera is not attempted. |
| CameraLost (banner over Stopped) | `stopped` | The camera disconnected / It stopped sending video. Check the connection, then try again. | Try again | title and message | Track ended mid-session. Focus moves to Try again. |
| WarmingUp | `warming` | Learning the scene / Hold still for a moment. Alerts and saves start when it's done. | Stop camera | "Learning the scene" | Boxes may show; alerts and saves are suppressed. |
| WarmingUp (Relearning) | `warming` | Learning the scene again / Your change needs a fresh look. Alerts and saves resume in a few seconds. | Stop camera | "Learning the scene again" | Entered on `RELEARN`. |
| Watching ("working") | `watching` | Watching | Stop camera | "Watching for motion" (once on entry) | Sliders live. |
| Motion → Event saved ("done") | `motion` | Motion | Stop camera | "Motion detected. Event saved." once per event, or "Motion detected." when the cooldown blocked the save | Pill is red with the word "Motion" and an icon (never color alone). Toast "Event saved". |
| Paused | `paused` | Paused / Detection pauses while this tab is in the background. Your camera stays on until you stop it. | none | "Paused" | Tab hidden. Camera tracks keep running (indicator stays on). On return the machine goes through WarmingUp. |
| Stopped | `stopped` | Stopped / The camera is off. | Start camera | "Stopped" | Camera light off. |

### 1.2 Overlays and banners

| Overlay | When | Copy | Action | Focus and announce |
|---|---|---|---|---|
| DBBlocked (error banner) | The database upgrade or reset is blocked by another tab | Close other Motion Detector tabs / Another tab is using an older version of your event library. | Reload | Focus moves to Reload. Announce title and message. Saving and the library are disabled until reload. |
| StorageFull (info banner) | Quota hit; the app pruned to 20 and kept running | Storage is full / Older events were removed to make room. | Review events (opens the library) | No focus move. Announce title and message. |
| DetectorRestarted (info banner) | Watchdog restarted the worker, or the user chose Restart detector | The detector restarted / Everything is running again. | none | No focus move. Announce the title. Auto-dismiss after 3 s. |
| Incognito (info banner) | A heuristic (storage-estimate or quota check) suggests a private window. It can be wrong, so the copy states no browser behaviour as fact | Looks like a private window / Events are kept only while this window is open. | none | Shown once per session, dismissible with Close. No announce (the banner is read in page order). |

Only one error banner at a time. Priority: DBBlocked, then camera errors, then OpenCVFailed, then info banners. Info banners queue; they never replace an error.

## 2. Flows

### 2.1 First run (target: under 10 seconds to Watching, no tutorial)

1. Page opens in `LoadingOpenCV`. The pill says "Getting the detector ready". If the primary file is slow, the same message switches to the backup-source text (`OpenCVFallback`).
2. `Ready`: a card on the `.stage` with the title, the privacy line, and **Start camera** (`.btn-primary`). The control bar's Start button is hidden while this card shows, so there is only one primary action. Under it, a quiet **Privacy details** link opens the Detector status sheet, which holds the honest backup-source disclosure (section 5, `health.privacy`).
3. The user presses **Start camera**. This is the user gesture; `getUserMedia` is called here. There is **no extra priming screen** on first visit: the Ready card already says why and what happens to the video. A priming card appears only when `navigator.permissions.query({name:'camera'})` already reports `denied` (see 2.5).
4. `RequestingCamera`: "Waiting for camera access". The rest of the page stays usable.
5. The browser prompt is answered with Allow: `WarmingUp`, then `Watching`.
6. After Allow, one quiet line under the pill (`hints.cameraIndicator`, not announced) explains that the browser's camera indicator is expected while the camera is on.

### 2.2 Motion to event

1. Three motion frames in a row (debounce) put the machine in `Motion`. A single flicker never alarms.
2. Pill turns red and says "Motion"; boxes are drawn on `#overlay`.
3. The event saves if the 10 s cooldown has passed (`saveMotionEvent` returns an id). Otherwise it returns `null`.
4. Saved: toast "Event saved" (visual), the library button badge goes up by 1 (cap display at "50"), and **one** announcement: "Motion detected. Event saved."
5. Not saved (cooldown): announce "Motion detected." The pill is still red.
6. Cooldown is visible: a thin ring on the library button and the text "Next save in 7 s", updated once a second. It is **not** in the live region.
7. `CALM`: back to `Watching`. No announcement on return (avoids chatter).

The two possible announcements are decided together after the save result arrives, so only one is sent per tick.

### 2.3 Event library

The library is a `.sheet` (modal dialog) opened from the library button (visible label "Library", `aria-label` "Event library, N events"; this is the one documented exception to the one-term rule, needed for width at 360 px; the sheet title stays "Event library"), with an `.event-grid` of `.event-card`s, **newest first**.

- Header: "Event library", the count "{n} of 50 events", and the limit line "Keeps the latest 50 events on this device. Saves at most one every 10 seconds."
- Empty: "No events yet / When motion is detected, a snapshot appears here." with **Start camera** (if the camera is off) so there is always a next step.
- **Card:** thumbnail (the result image), the event name (default "Motion at 14:03:22"), and the date. The whole card is one button that opens the event detail.
- **Detail** (a second level inside the sheet, with a Back control; Esc goes back one level, then closes):
  - Name with a **Rename** button.
  - A two-option switch **Result | Original** (a `.segmented` radio group). Result shows the frame with boxes. Original shows the frame as the camera saw it. Default is Result. A caption under the image says which one is showing.
  - Date and "Motion size 2.4 % of frame".
  - Buttons: **Download result**, **Download original**, **Delete** (`.btn-destructive`).
- **Rename:** pressing Rename swaps the name for a text field (label "Event name", max 60 characters, hint "Up to 60 characters.") with **Save name** and **Cancel**. Enter saves, Esc cancels. Empty input shows the inline error "Enter a name, or cancel to keep the old one." and does not save. On save: toast and announce "Renamed to {name}". Focus returns to the Rename button.
- **Delete (confirm, then undo):** (alerts are `dialog.sheet.is-alert`, destructive action on top, Cancel autofocused)
  1. Delete opens the alert `alerts.deleteEvent` (Cancel on the leading side, Delete in the destructive style). **Cancel is the initial focus**, so Enter never deletes by accident.
  2. On Delete, the card disappears and the detail closes (focus goes to the next card, or to the library heading if none).
  3. A toast "Event deleted" with **Undo** appears for **8 s**. The timer pauses while the toast is hovered or has focus. Announce: "Event deleted. Undo is available."
  4. Undo restores the same event in the same place; toast "Event restored".
  5. Implementation (changed): Delete removes the event from the database at once and keeps the record in memory. **Undo** puts the same record back (same id, same order) from that copy. There is no deferred delete and no `pagehide` flush: if the page closes during the 8 s window, the event stays deleted, which is what the person chose. Only the most recent deletion can be undone.
  6. The deck says 8 s, not the 5 s in the example, for WCAG 2.2.1 (timing): people using a screen reader or switch need longer.
- **Download:** saves a JPEG through a temporary object URL (revoked right after). File names: `motion-2026-12-01-14-03-22-result.jpg` and `...-original.jpg`. The name is built from the time, not the custom name, so it is always valid. Toast "Download started" (visual; no announce, the browser reports it).

The library works while the detector is loading or stopped.

### 2.4 Sliders and the mode toggle (warm-up)

Controls panel order: Detection mode, Sensitivity, Minimum size.

**Sliders** (see section 6 for aria):
- Sensitivity 1 to 100, default 50. Help: "Higher catches subtle movement but may react to lighting changes." The end labels ("Lower" and "Higher") live in the focus hint, not beside the track.
- Minimum size 0.1 to 10 % of the frame, default 1.0. Help: "Ignore movement smaller than this part of the picture." Output shows "1.0 % of frame". The end labels ("Smaller" and "Larger") live in the focus hint.
- **Standard mode:** changes apply live on `input` (boxes react at once). Nothing re-learns.
- **Adaptive mode:** Minimum size still applies live. **Sensitivity applies when you let go** (`change`), because that rebuilds the detector's background model. On release the state goes `Watching or Motion → WarmingUp (Relearning)`. While Sensitivity is held, the hint line is replaced by "In Adaptive mode, changes apply when you let go. The detector then learns the scene again." Keyboard users trigger `change` on each key press, so debounce the release by 300 ms before sending.
- Persist both values to the database debounced about 300 ms, merging pending changes (do not drop the other slider's value).

**Mode toggle** (`.segmented`, label "Detection mode"):
- **Standard** (default): "Settles fast. Best for a steady room."
- **Adaptive**: "Takes a few seconds to learn the scene. Copes better with changing light and swaying plants."
- Changing mode sends `RELEARN` and shows the Relearning message. The detector must learn again, whichever way you switch.
- Plain-words explanation of the warm-up, used in the help text of both the page and the status sheet: the detector first studies a few seconds of the scene so it knows what "normal" looks like. Until it has, it would mistake everything for movement, so alerts and saves wait.

**Warm-up rules** (apply at start, after `RELEARN`, after returning from a hidden tab, after a restart). Returning from a hidden tab triggers a background reset, so no alerts or saves happen until the worker's `state` stops being `warming-up`:
- Duration about 30 frames, roughly 2 to 3 seconds. Show a shimmer on the pill (static text with reduced motion).
- Alerts, announcements for motion and saves are suppressed. Boxes may still draw, but dimmed.
- Sliders stay usable. Moving Sensitivity during Relearning restarts the count once.
- Announce only on entering ("Learning the scene" or "Learning the scene again") and on leaving ("Watching for motion"). Those are two separate ticks, seconds apart.

### 2.5 Camera permission paths

| Situation | UI |
|---|---|
| First visit, user presses Start camera | Straight to the browser prompt (no priming screen). |
| Permission already `denied` (where `permissions.query` works) | When the user presses Start camera, skip the call and show the CameraDenied banner with "How do I do this?" right away. The steps are in `help.cameraDenied`. |
| Prompt ignored | Stay in RequestingCamera with the hint text. After 10 s, nothing else changes. No nagging. |
| Page is not a secure context (`!isSecureContext`, checked before starting) | InsecureContext banner with **Reload**. `getUserMedia` is not called. |
| `NotAllowedError` | CameraDenied banner. |
| `NotFoundError` | NoCamera banner. |
| `NotReadableError` | CameraBusy banner. |
| `SecurityError`, `NotSupportedError`, or any other name | CameraUnavailable banner with **Try again**. |
| `OverconstrainedError` | camera.js retries silently once with `{video:true}`; no UI unless that also fails (then it maps by the new error's name). |
| `play()` rejection | camera.js wraps it; it never reaches the UI as `NotAllowedError`. |
| User presses **Cancel** while waiting | camera.js rejects promptly with `AbortError`. UI goes to Ready, no banner. |
| Track ends mid-session | `CAMERA_LOST`: Stopped plus the CameraLost banner. |

Errors land inline next to the Start button, never in an alert. Focus moves to **Try again**.

### 2.6 Recovery

Everything lives in the **Detector status** sheet (the small "i" button on the control bar). It is plain DOM and works even when the detector is broken. Values refresh at most twice a second and are not a live region.

1. **Restart detector** (`.btn-secondary`): no confirmation, nothing is lost. The camera keeps running. Result: the DetectorRestarted banner and a `RELEARN`.
2. **Reset app data** (`.btn-destructive`): opens `alerts.resetData` (Cancel leading and focused first; "Delete all" destructive). On confirm: close the database, delete it, clear stored settings, reload, and land in `LoadingOpenCV` then `Ready`. If the database is blocked by another tab, `resetAllData` returns `'blocked'`: nothing is deleted yet. Show `states.ResetBlocked` (banner with **Try again**) and announce it. Never say "deleted" until the reset completes; the data goes as soon as the other tabs close. After a completed reset and reload a toast says "All events and settings were deleted." and the same text is announced.
3. **Blocked upgrade or blocked reset:** the DBBlocked banner asks to close other tabs and offers **Reload**. If it persists, "If something is stuck" in the status sheet lists the steps in order: reload, close other Motion Detector tabs, restart the detector, and only then reset app data.
4. **Detector restarted by the watchdog:** the DetectorRestarted banner for 3 s, a relearn, and the restart count goes up in the status sheet.
5. **OpenCV failed:** both sources failed. Banner with **Try again**, which calls `detector.retryLoad()` (primary first, then backup). No "detector restarted" banner is shown for this.

### 2.7 Detector status sheet (health and About)

Opened by the "i" button. Title "Detector status". Rows (technical names allowed here):

- OpenCV version and source (value: `4.12.0, this site` or `4.12.0, jsDelivr backup`)
- Frames per second
- Processing time (average and 95th percentile)
- Last reply (seconds ago)
- Restarts
- Camera size (`640 × 480`)
- Library status (open, blocked, closed)
- Event library (`12 of 50`)
- Storage used (from the storage estimate)

Then the **Your privacy** block (message and backup line), the always-visible private-window line (`health.privacy.privateWindow`), **Restart detector**, **Reset app data**, and the "If something is stuck" steps. The privacy block is also reachable from the Ready card ("Privacy details").

### 2.8 Pages and navigation

- `.site-nav` appears on every page: **Detector**, **How it works**, **Resources**. The current page has `aria-current="page"`. Same order and position on every page.
- **How it works** and **Resources** are prose pages (`.page`): one `<h1>`, `<h2>` sections, no controls. Copy is in `docs/ux-how-it-works.md`.
- Opening How it works or Resources leaves the detector page, so the camera tracks stop on `pagehide` (privacy rule). Coming back starts at Ready.
- A "Skip to the camera" link is the first focusable element on the detector page.

## 3. Screens per state (wireframes)

```
Ready                                  Watching / Motion
+--------------------------------+     +--------------------------------+
| Detector  How it works  Resources    | Detector  How it works  Resources
+--------------------------------+     +--------------------------------+
|  .stage                        |     |  .stage   (#video + #overlay)  |
|  Ready when you are            |     |  [Watching]  <- .status-pill   |
|  Video stays on this device    |     |                                |
|  and is never uploaded.        |     +--------------------------------+
|  [ Start camera ]              |     | [Stop camera] [Library 3] [i]  |  .control-bar
|  Privacy details               |     +--------------------------------+
+--------------------------------+     | Detection mode (Standard|Adaptive)
| (control bar: library, i)      |     | Sensitivity   ----o----   50   |
| mode and sliders (usable)      |     | Minimum size  --o------ 1.0 %  |
|                                |     +--------------------------------+
+--------------------------------+
```

Sliders and mode toggle are usable before the camera starts (they only set values), so people can set up first. Visual details are Sable's.

## 4. Behavior details for implementers

- **Error banner action:** the banner's action button (Try again, Reload) sends `RETRY` (or reloads). The main Start/Stop button is never relabelled to do this job.
- **Live regions with dialogs:** a modal `<dialog>` makes everything outside it inert, so the page's `#status` is not heard while a sheet or alert is open. Each `<dialog>` therefore holds its own `role="status"` live region (present in its markup), and `announce()` routes to the topmost open dialog's region, or to `#status` when none is open. The one-message-per-tick rule applies per region.
- **State messages** (the message line of each state in 1.1) render in one `.status-detail` line under the pill, the first child of `.banner-region`. Banners hold actions and errors.
- **Announcing errors:** join title and message into one string without adding a second full stop. When the user presses Try again and the same error returns, announce it again (`repeat: true`); otherwise the press gives no feedback.
- **Focus after a banner or link disappears:** Cancel (RequestingCamera) moves focus to **Start camera** on the Ready card. A successful Try again (or Start after CameraLost) moves focus to **Stop camera** if the focused element was removed. Focus must never fall back to `<body>`.
- **Motion re-entry:** the pill may leave Motion only after the detector has been calm for about 1 second. A one-frame gap must not produce a second "Motion detected." inside the same cooldown.
- **Incognito banner is a hint only.** The browser quota guess is unreliable and may never fire, so the always-visible `health.privacy.privateWindow` line carries the promise. If the hint banner does show, it needs a **Close** button and must not block the queue of other info banners such as DetectorRestarted.
- **Reset app data** sends `STOP` (state Stopped) as soon as the camera is torn down, and keeps Start disabled until the page reloads. The pill must never say Watching or Motion while the camera is off.
- **Event card accessible name** must contain all the visible text (WCAG 2.5.3): include the motion size, for example "{name}, {date}, {pct} % of frame", or show less visible text.
- **Plural:** use `controls.library.ariaOne` when n is 1.
- **One status source of truth.** The `.status-pill` mirrors the machine state. `#status` receives text only through one function `announce(text)` that skips identical consecutive text and never sets two messages in the same tick.
- **Toasts are visual** and not live regions. Anything a toast says that matters is also sent through `announce` (once).
- **Banners** are not `role="alert"`. Their text is sent through `announce` when they appear. This avoids double reads.
- **Order of messages in one tick:** if two events land together (for example `DETECTOR_RESTARTED` and `RELEARN`), announce only the later, more specific one ("Learning the scene again").
- **Paused (decided):** the frame pump stops while the tab is hidden, but the camera tracks keep running, so the browser's camera indicator stays on. Tracks are released only on Stop or when the page is left (`pagehide`). The Paused copy says so. On return the machine goes through WarmingUp.
- **Rename and the default name** are stored text, not recomputed: the default "Motion at HH:mm:ss" uses the local 24-hour time at save, and is saved into the event as `name`.

## 5. Copy deck (canonical)

The linter passes on this exact JSON (`node knowledge/ux-designer-apple-hig/examples/03-lint-copy.mjs <file>`). `{braces}` are filled in by code. Do not edit strings in code without updating this block.

```json
{
  "_about": "Canonical UI strings for the motion detector (Wren owns this; docs/ux-flows.md is the source). Linted by knowledge/ux-designer-apple-hig/examples/03-lint-copy.mjs. Only the 'health' section may name OpenCV or other technical terms. {braces} are placeholders filled in by code.",
  "app": {
    "name": "Motion Detector",
    "tagline": "Private motion detection. Video never leaves this device."
  },
  "nav": {
    "label": "Main",
    "detector": "Detector",
    "howItWorks": "How it works",
    "resources": "Resources",
    "skip": "Skip to the camera"
  },
  "states": {
    "LoadingOpenCV":    { "title": "Getting the detector ready",  "message": "This takes a few seconds the first time." },
    "OpenCVFallback":   { "title": "Using a backup source",        "message": "The detector couldn't load from this site, so its file is loading from a backup source (jsDelivr). Your video is never sent." },
    "OpenCVFailed":     { "title": "The detector couldn't load",   "message": "Check your connection and try again.", "action": "Try again" },
    "Ready":            { "title": "Ready when you are",           "message": "Video stays on this device and is never uploaded.", "action": "Start camera" },
    "RequestingCamera": { "title": "Waiting for camera access",    "message": "Choose Allow in your browser's prompt.", "action": "Cancel" },
    "CameraDenied":     { "title": "Camera access is off",         "message": "Turn it on from the camera icon in the address bar, then try again.", "action": "Try again" },
    "CameraBusy":       { "title": "Your camera is busy",          "message": "Another app is using it. Close that app, then try again.", "action": "Try again" },
    "NoCamera":         { "title": "No camera found",              "message": "Connect a camera, then try again.", "action": "Try again" },
    "CameraUnavailable":{ "title": "The camera can't start",         "message": "Something stopped it. Close other apps that use the camera, then try again.", "action": "Try again" },
    "InsecureContext":  { "title": "This page isn't secure",         "message": "The camera needs a secure connection (HTTPS). Open this site with https://, then reload.", "action": "Reload" },
    "CameraLost":       { "title": "The camera disconnected",       "message": "It stopped sending video. Check the connection, then try again.", "action": "Try again" },
    "WarmingUp":        { "title": "Learning the scene",           "message": "Hold still for a moment. Alerts and saves start when it's done." },
    "Relearning":       { "title": "Learning the scene again",     "message": "Your change needs a fresh look. Alerts and saves resume in a few seconds." },
    "Watching":         { "title": "Watching" },
    "Motion":           { "title": "Motion" },
    "Paused":           { "title": "Paused",                       "message": "Detection pauses while this tab is in the background. Your camera stays on until you stop it." },
    "Stopped":          { "title": "Stopped",                      "message": "The camera is off.", "action": "Start camera" },
    "DBBlocked":        { "title": "Close other Motion Detector tabs", "message": "Another tab is using an older version of your event library.", "action": "Reload" },
    "StorageFull":      { "title": "Storage is full",              "message": "Older events were removed to make room.", "action": "Review events" },
    "ResetBlocked":     { "title": "Close other tabs to finish resetting", "message": "Your data is deleted as soon as the other Motion Detector tabs close.", "action": "Try again" },
    "DetectorRestarted":{ "title": "The detector restarted",       "message": "Everything is running again." },
    "Incognito":        { "title": "Looks like a private window",  "message": "Events are kept only while this window is open." }
  },
  "controls": {
    "start":   { "label": "Start camera" },
    "stop":    { "label": "Stop camera" },
    "library": { "label": "Library", "aria": "Event library, {n} events", "ariaOne": "Event library, 1 event" },
    "details": { "label": "Detector status" },
    "privacy": { "label": "Privacy details" },
    "close":   { "label": "Close" },
    "back":    { "label": "Back" }
  },
  "mode": {
    "label": "Detection mode",
    "standard": { "label": "Standard", "help": "Settles fast. Best for a steady room." },
    "adaptive": { "label": "Adaptive", "help": "Takes a few seconds to learn the scene. Copes better with changing light and swaying plants." },
    "changed":  { "message": "Switching mode. The detector needs a few seconds to learn the scene again." }
  },
  "sliders": {
    "sensitivity": { "label": "Sensitivity",  "help": "Higher catches subtle movement but may react to lighting changes.", "min": "Lower", "max": "Higher", "valuetext": "Sensitivity {v} of 100" },
    "minSize":     { "label": "Minimum size", "help": "Ignore movement smaller than this part of the picture.", "min": "Smaller", "max": "Larger", "output": "{v} % of frame", "valuetext": "Minimum size {v} percent of frame" },
    "relearnHint": { "message": "In Adaptive mode, changes apply when you let go. The detector then learns the scene again." }
  },
  "library": {
    "title": "Event library",
    "empty": { "title": "No events yet", "message": "When motion is detected, a snapshot appears here.", "action": "Start camera" },
    "count": { "message": "{n} of 50 events" },
    "limit": { "message": "Keeps the latest 50 events on this device. Saves at most one every 10 seconds." },
    "saved": { "message": "Event saved" },
    "cooldown": { "message": "Next save in {s} s" },
    "defaultName": "Motion at {time}",
    "cardLabel": "{name}, {date}"
  },
  "event": {
    "rename": {
      "label": "Rename",
      "fieldLabel": "Event name",
      "save": "Save name",
      "cancel": "Cancel",
      "hint": "Up to 60 characters.",
      "emptyError": "Enter a name, or cancel to keep the old one.",
      "done": "Renamed to {name}"
    },
    "view": {
      "label": "View",
      "result": "Result",
      "original": "Original",
      "resultCaption": "Result, with boxes around what moved.",
      "originalCaption": "Original, exactly as the camera saw it.",
      "resultAlt": "{name}: frame with boxes around the movement",
      "originalAlt": "{name}: original frame",
      "thumbAlt": "{name}: preview"
    },
    "meta": { "motionSize": "Motion size {pct} % of frame" },
    "download": { "result": "Download result", "original": "Download original", "done": "Download started" },
    "delete": { "label": "Delete", "done": "Event deleted", "undo": "Undo", "undone": "Event restored" }
  },
  "alerts": {
    "deleteEvent": { "title": "Delete this event?",              "message": "Its original and result images are removed from this browser.", "actions": ["Cancel", "Delete"], "destructive": "Delete" },
    "resetData":   { "title": "Delete all events and settings?", "message": "This removes every event and your settings from this browser. Files you downloaded are not affected. This can't be undone.", "actions": ["Cancel", "Delete all"], "destructive": "Delete all" }
  },
  "help": {
    "cameraDenied": {
      "link": "How do I do this?",
      "title": "How to turn the camera back on",
      "steps": ["Select the camera icon in the address bar.", "Choose Allow.", "Select Try again."]
    },
    "stuck": {
      "title": "If something is stuck",
      "steps": ["Reload this page.", "Close other Motion Detector tabs.", "Choose Restart detector.", "As a last step, choose Reset app data."]
    }
  },
  "hints": { "cameraIndicator": "Your browser shows a camera indicator while the camera is on. That's expected." },
  "resetDone": { "message": "All events and settings were deleted." },
  "pages": {
    "howItWorks": { "title": "How it works" },
    "resources":  { "title": "Resources" }
  },
  "announce": {
    "ResetBlocked": "Close other tabs to finish resetting",
    "LoadingOpenCV": "Getting the detector ready",
    "OpenCVFallback": "Using a backup source",
    "Ready": "Ready. Start camera when you are.",
    "RequestingCamera": "Waiting for camera access",
    "WarmingUp": "Learning the scene",
    "Relearning": "Learning the scene again",
    "Watching": "Watching for motion",
    "MotionSaved": "Motion detected. Event saved.",
    "MotionNotSaved": "Motion detected.",
    "Paused": "Paused",
    "Stopped": "Stopped",
    "EventDeleted": "Event deleted. Undo is available.",
    "ResetDone": "All events and settings were deleted."
  },
  "health": {
    "title": "Detector status",
    "rows": ["OpenCV version and source", "Frames per second", "Processing time", "Last reply", "Restarts", "Camera size", "Library status", "Event library", "Storage used"],
    "sourceValues": { "self": "this site", "cdn": "jsDelivr backup" },
    "actions": ["Restart detector", "Reset app data"],
    "privacy": {
      "title": "Your privacy",
      "message": "Video and snapshots never leave this device.",
      "privateWindow": "In a private window, events are kept only while it is open.",
      "stored": "Each event saves the original snapshot, a copy with boxes, and a small thumbnail, only in this browser.",
      "backup": "If the detector can't load from this site, its file is downloaded from the jsDelivr CDN. jsDelivr can see your IP address and browser type, as with any download. Your video is never sent."
    },
    "incognito": "This looks like a private window: events are kept only while it is open.",
    "values": {
      "notLoaded": "Not loaded",
      "none": "-",
      "dbOpen": "open",
      "dbBlocked": "blocked",
      "dbClosed": "closed",
      "dbOpening": "opening",
      "ms": "{avg} ms (95th percentile {p95} ms)",
      "last": "{s} s ago",
      "restarts": "{n}",
      "restartsWithReason": "{n} (last reason: {reason})",
      "events": "{n} of 50",
      "storage": "{used} of {quota}",
      "size": "{w} x {h}",
      "version": "{v}, {source}"
    }
  }
}
```

Notes on the deck:
- Button labels start with a verb. The linter's verb list does not include Rename, Save, Stop, Undo or Close, so those live under keys it does not scan (`controls.*.label`, `event.*`). Each was checked by hand. Suggest extending the linter's `VERBS` (see HANDOFF `doc_updates`).
- `mode.*` and `sliders.*` words like "Adaptive" and "Standard" are plain English. The technical names (running average, MOG2) appear nowhere in the UI.
- `health` is the only section where "OpenCV" and "CDN" are allowed.

## 6. Accessibility spec (WCAG 2.2 AA, HIG)

### 6.1 Landmarks and structure
- `<header>` containing `<nav class="site-nav" aria-label="Main">`, one `<main>`, and the sheets as `<dialog>`s.
- Detector page `<h1>` is "Motion Detector". Pages use `<h1>` then `<h2>`; sheets use `<h2>` as their title.
- `lang` is set on `<html>`. The page `<title>` changes per page ("How it works · Motion Detector", with a middle dot; the detector page is just "Motion Detector").

### 6.2 Focus order (matches visual and DOM order)
1. Skip link ("Skip to the camera")
2. `.site-nav` links: Detector, How it works, Resources
3. Camera area: the banner action (Try again, Reload, Start camera, or Stop camera) first, then Privacy details when present
4. `.control-bar`: Start/Stop camera, Event library (with count), Detector status
5. Detection mode (two radios, one tab stop; arrow keys move between them)
6. Sensitivity, then Minimum size
- `#video` and `#overlay` are not focusable. `#overlay` is `aria-hidden="true"`. `#video` has `aria-label="Live camera view"` and is muted with no audio track.
- **Focus is moved only when** the user's own action caused the change (error after Start, closing a sheet) or the app is blocked (DBBlocked). Info banners and toasts never take focus.
- Sheets and alerts: opened with `showModal()` (native focus trap and Esc). Focus returns to the control that opened them. Alerts focus **Cancel** first.
- `scroll-padding` and layout keep focused elements from being hidden behind the sticky control bar (WCAG 2.4.11).

### 6.3 Live regions
- `<div id="status" role="status" aria-live="polite" aria-atomic="true">` exists in the initial HTML, visually hidden, empty at load.
- Announce **on state change only**; never per frame, never for the fps readout, the motion %, or the cooldown countdown.
- Never set two messages in the same tick; they get coalesced. Decide one message first (see 2.2 and section 4).
- No `aria-live="assertive"`. Nothing here is urgent enough.
- Full list in the deck under `announce`.

### 6.4 Sliders
- Native `<input type="range">` with a visible `<label>`, a linked help `<p>` through `aria-describedby`, and an `<output>` for the live value.
- Sensitivity: `min=1 max=100 step=1`. `aria-valuetext` = "Sensitivity {v} of 100".
- Minimum size: `min=0.1 max=10 step=0.1`. `aria-valuetext` = "Minimum size {v} percent of frame" (for example "Minimum size 1.0 percent of frame"). The visible output is "1.0 % of frame".
- Keyboard: arrows change by one step; Home and End jump to the ends; Page Up and Page Down use the browser's larger step. Pointer: drag or click the track (a single click is a non-drag alternative, WCAG 2.5.7).
- Update `aria-valuetext` on every `input`. This is the slider's own announcement, not the live region.
- Track and thumb contrast at least 3:1 against glass over a bright or dark camera image.

### 6.5 Mode toggle
- `<fieldset>` with `<legend>` "Detection mode" and two native radio inputs styled as a `.segmented` control. Each radio has its label text; the help text is linked with `aria-describedby`.
- Changing mode sends one announcement ("Learning the scene again"), not a second one for the radio.

### 6.6 Event library
- Sheet title "Event library", `aria-labelledby`. The grid is a list: `<ul>` of `<li>`s, each card a `<button>`.
- Card accessible name = the event name plus the date (`library.cardLabel`). The thumbnail `<img>` has `alt` from `event.view.thumbAlt`, so the card's text is not read twice.
- Detail images have meaningful alt: `event.view.resultAlt` and `event.view.originalAlt`. The caption under the image repeats which one is shown.
- The Result/Original switch is a radio group; changing it swaps the image in place and does not move focus.
- Rename field: visible label, `aria-describedby` for the hint and error, error text is adjacent and not color-only.
- Delete alert: `role="alertdialog"` with `aria-labelledby` (title) and `aria-describedby` (message). Undo toast: the **Undo** button is reachable by Tab (it is last in DOM order inside the toast region and the toast is placed right after the control bar). Timer pauses on hover and focus.

### 6.7 Targets, color, motion, text
- All interactive targets are at least **44 x 44 CSS px** (HIG; stricter than WCAG 2.5.8's 24 px), including the slider thumb hit area, the "i" button, banner actions and toast buttons.
- Status is never color alone: every pill state has a word and an icon. Motion = red plus the word "Motion". Errors = icon plus text.
- Text contrast at least 4.5:1, icons and boundaries at least 3:1, measured on glass over bright and dark camera frames (Sable owns tokens).
- `:focus-visible` ring at least 2 px, 3:1 against its neighbors.
- `prefers-reduced-motion`: no pulse, no shimmer, no fade; use color change and static text.
- `prefers-reduced-transparency`: solid sheet backgrounds.
- No flashing faster than 3 Hz. Motion boxes are static outlines.
- Content reflows at 320 CSS px wide without sideways scrolling (WCAG 1.4.10) and works at 200 % text size.
- Consistent help (WCAG 3.2.6): "Detector status" and "Privacy details" are in the same place on every state.
- Timing (WCAG 2.2.1): the only timed items are toasts and the DetectorRestarted banner. Toasts pause on hover and focus; their content is also available elsewhere (the library, the status sheet).

### 6.8 Test checklist (for `qa-test-engineer`)
- `@axe-core/playwright` on each state: Ready, Requesting, each error banner, Watching, Motion, library (empty, filled, detail), alerts, status sheet, both prose pages. Target 0 serious or critical.
- Keyboard-only run through first run, motion event (fake camera), rename, delete with undo, download, mode change, reset.
- Assert `#status` receives exactly one message per state change and none during steady Watching (frame counts of 30 or more).
- Assert aria-valuetext strings on both sliders after `input`.
- VoiceOver and NVDA smoke on Ready, an error banner, and the delete alert.
- Check the copy deck is the only source of UI strings (no hard-coded duplicates).

## 7. Contract and ownership notes (resolved)

These three requests were approved and are now in CLAUDE.md (original, result and thumb Blobs, `captureResult`, `renameEvent`). `RELEARN` is approved as UI-internal. Pill names follow the shell: `loading|ready|warming|watching|motion|paused|stopped|error`; the worker's `warming-up` maps to `warming`. The text below is kept for rationale.

1. **Two images per event.** `saveMotionEvent(db, event, makeSnapshotBlob)` takes one blob. We need the **original** frame and the **result** (with boxes), plus a small thumbnail. Proposed: the event record holds `originalBlob`, `resultBlob`, `thumbBlob`, `name`, `motionPct`, `t`; `makeSnapshotBlob` becomes `makeSnapshots() -> {original, result, thumb}`. `camera.js` `captureSnapshot(video, boxes, srcW, srcH, opts)` needs a way to return the box-less original too (for example `captureSnapshots(...)` or a `{boxes:false}` option). Storage math: three images about 60 to 100 KB, 50 events, under 6 MB.
2. **Rename.** `db.js` needs `renameEvent(db, id, name)` (or `updateEvent`). The `name` is stored at save time as "Motion at HH:mm:ss".
3. **Warm-up signal.** The UI needs a `RELEARN` event after the user releases Sensitivity in Adaptive mode or changes mode, and the worker should tell the UI when warm-up ends (today the UI counts about 30 frames; a worker message `state:'warming-up'` in `result` already exists in the contract, so the UI should use it).

## 8. Acceptance checks
- Every state in section 1.1 exists in the frontend state table, plus `RELEARN`, and in the deck.
- Linter passes on the deck.
- Exactly two alerts exist (delete event, reset app data). Delete shows a confirmation and then an Undo toast.
- No UI string says scan, capture, recording or clip. The library is always "Event library".
- Reviewed by Sable (visual feasibility) and `privacy-security-reviewer` (privacy copy: `health.privacy`, `states.OpenCVFallback`, Ready line, Incognito note).
