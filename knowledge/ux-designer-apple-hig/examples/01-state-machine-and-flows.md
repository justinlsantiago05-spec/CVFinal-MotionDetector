# Example 01: App state machine and core flows (what a good UX spec looks like)

> What good looks like:
> - Every state has a name, the user-visible copy (from `03-copy-deck.json`), the event that leaves it, and an accessibility announcement.
> - The machine is implementable as-is: `knowledge/frontend-engineer/examples/01-ui-state-machine.mjs` encodes this exact table and its self-test passes.
>
> HIG basis:
> - Onboarding: "Provide reasonable default settings so most people can immediately start."
> - Privacy: "Request permission only when your app clearly needs access."
> - Feedback: "Consider integrating status feedback into your interface."
> - Alerts: "Use alerts sparingly."

## State machine

```mermaid
stateDiagram-v2
  [*] --> LoadingOpenCV
  LoadingOpenCV --> Ready: OPENCV_READY
  LoadingOpenCV --> OpenCVFailed: OPENCV_FAILED
  OpenCVFailed --> LoadingOpenCV: RETRY
  Ready --> RequestingCamera: START (user taps "Start camera")
  RequestingCamera --> WarmingUp: CAMERA_OK
  RequestingCamera --> CameraDenied: CAMERA_DENIED
  RequestingCamera --> CameraBusy: CAMERA_BUSY
  RequestingCamera --> NoCamera: NO_CAMERA
  CameraDenied --> RequestingCamera: RETRY
  CameraBusy --> RequestingCamera: RETRY
  NoCamera --> RequestingCamera: RETRY
  WarmingUp --> Watching: WARM (≈30 frames)
  Watching --> Motion: MOTION (≥1 % for 3 frames)
  Motion --> Watching: CALM
  Watching --> Paused: HIDDEN
  Motion --> Paused: HIDDEN
  WarmingUp --> Paused: HIDDEN
  Paused --> WarmingUp: VISIBLE
  Watching --> Stopped: STOP
  Motion --> Stopped: STOP
  Stopped --> RequestingCamera: START
```
- **Global events:** `DETECTOR_RESTARTED` (stay in the same state and show a toast) and `RESET_DATA` (go back to `LoadingOpenCV`).
- **Fallback is not an error state.** `OpenCVFallback` is a sub-message of `LoadingOpenCV`, shown while backup B loads.

| State | Visible copy (title) | Primary action | Live-region announcement (polite) | Notes |
|---|---|---|---|---|
| LoadingOpenCV | Getting the detector ready | — | "Getting the detector ready" | Library is still browsable |
| Ready | Ready when you are | Start camera | — | Shows the privacy line |
| RequestingCamera | Waiting for camera access | — | "Waiting for camera access" | Never blocks the rest of the UI; the prompt may never be answered |
| CameraDenied / CameraBusy / NoCamera | (see deck) | Try again | Title + message | Inline banner, not a modal alert (no data at risk) |
| WarmingUp | Learning the scene | Stop | "Learning the scene" | Suppress motion alerts |
| Watching | Watching | Stop | "Watching for motion" (once) | Sliders live |
| Motion | Motion | Stop | "Motion detected. Event saved." (once per event) | Red dot + text (never color alone) |
| Paused | Paused | — | "Paused" | Tab hidden |
| Stopped | Stopped | Start camera | "Stopped" | Camera light off |

## Flows

1. **First run** (target: under 10 seconds to "Watching"):
   1. Ready card ("Video stays on this device and is never uploaded").
   2. The user taps **Start camera**.
   3. The browser prompt appears (no priming screen in between unless the user has denied before; see example 02).
   4. Warming up.
   5. Watching.
2. **Motion → event:**
   1. Motion after the debounce.
   2. The pill turns red and shows "Motion".
   3. The snapshot is saved, and the toast "Event saved" appears.
   4. The library badge increases by 1.
   5. During the cooldown the badge shows a ring and "Next save in 7 s" (with a text equivalent).
3. **Library:**
   1. Open the sheet; events are listed newest first.
   2. Tap an event to see its detail.
   3. To delete, tap **Delete**, which opens an alert (`alerts.deleteEvent`): Cancel is on the leading side, and Delete uses the destructive style.
   4. After deleting, an undo toast appears for 5 s.
4. **Recovery:**
   1. Open the health panel.
   2. **Restart detector** needs no confirmation (nothing is lost).
   3. **Reset app data** asks for confirmation through an alert (`alerts.resetData`), because it is destructive and can't be undone.

## Acceptance checks
- Every state in the table exists in `TRANSITIONS` (frontend example 01) and in `03-copy-deck.json`.
- `03-lint-copy.mjs` passes.
- Only two alerts exist in the app (delete event, reset data). Everything else is inline status. HIG: "Avoid using an alert merely to provide information."
