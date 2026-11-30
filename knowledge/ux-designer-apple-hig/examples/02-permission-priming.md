# Example 02: Camera permission priming (when to show it, and when not to)

> What good looks like:
> - Ask for the camera **in context**, when the person taps **Start camera**. Don't ask at page load.
> - Explain **why** and **what happens to the video** in one sentence.
> - Handle "denied" and "ignored" gracefully, without nagging.
>
> HIG basis:
> - Privacy: "Request permission only when your app clearly needs access to the data or resource… wait to request permission until people actually use an app feature that requires access."
> - Privacy: "If it's essential to provide additional details, you can display a custom screen or window before the system alert appears."
> - Privacy: "Be transparent about how your app collects and uses people's data." and "Process data on the device where possible."
> - Onboarding: "Present a permission request when people first access the specific function that relies on private data or resources."

## Decision
| Situation | Show priming screen? | Why |
|---|---|---|
| First visit, user taps **Start camera** | **No.** Go straight to the browser prompt. The Ready card already carries the privacy line | The request is in context and the purpose is obvious; an extra screen adds friction |
| User previously **denied** (`navigator.permissions.query({name:'camera'})` → `denied`, where supported) | **Yes**, as an inline card with steps to re-enable | The browser won't prompt again; only the user can change it |
| Prompt **ignored** for 10 s (still `RequestingCamera`) | Inline hint under the status: "Choose Allow in your browser's prompt." | The promise may never settle; keep the app usable |
| Camera **busy** (`NotReadableError`) | Inline banner with **Try again** | Not a permission problem |

## Ready card (first run)
```
┌──────────────────────────────────────────────┐
│  Ready when you are                          │   title (sentence case)
│  Video stays on this device and is never     │   transparency, plainly stated
│  uploaded.                                   │
│                                              │
│            [ Start camera ]                  │   verb-first label; the only primary action
└──────────────────────────────────────────────┘
```

## Re-enable card (after a denial)
```
┌──────────────────────────────────────────────┐
│  Camera access is off                        │
│  Turn it on from the camera icon in the      │   says exactly where to fix it
│  address bar, then try again.                │
│                                              │
│   [ Try again ]          How do I do this? › │   secondary disclosure with browser-specific steps
└──────────────────────────────────────────────┘
```
- Never show a modal alert for this. Nothing is at risk, and HIG says to "avoid using an alert merely to provide information."
- The CDN backup disclosure lives in the About/health sheet: "If the detector can't load from this site, it is downloaded from the jsDelivr CDN. Your video is never sent anywhere." It's not part of this flow.

## Accessibility
- The card is a `role="status"` region, so the title and message are announced once.
- Focus moves to the **Try again** button after a denial.
- The button is ≥ 44×44 px and has visible focus.
- The copy is identical to `03-copy-deck.json` (`states.Ready`, `states.CameraDenied`, `states.RequestingCamera`).
