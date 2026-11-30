# ARIA live regions (status announcements)

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Live regions expose dynamic changes to assistive technology.
- `aria-live` values:
  - `off`
  - `polite`: announced when the user is idle; "the setting normally used".
  - `assertive`: interrupts; use it "sparingly".
- "Establish the live region before updating its content… The most reliable way… is to include them in the initial markup."
- `role="status"` is a status area; add a redundant `aria-live="polite"` for compatibility. `role="alert"` is for important, time-sensitive errors.
- `aria-atomic` (default false) and `aria-relevant` (default `additions text`).

## Verified here (`examples/02`)
- Two text changes in the **same tick** reach a MutationObserver as one batch, and screen readers may coalesce them too. Put announcements in separate ticks, and only announce **state changes**, never every frame.
- Don't use id-named globals: `window.status` is a built-in string, so `status` was not the `<div id="status">` (verified).
