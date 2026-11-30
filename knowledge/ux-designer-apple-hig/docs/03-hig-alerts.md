# HIG Alerts

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/alerts

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- "An alert gives people critical information they need right away." "Use alerts sparingly."
- "Avoid using an alert merely to provide information."
- "Write a title that clearly and succinctly describes the situation." "Include informative text only if it adds value."
- "Create succinct, logical button titles." "Prefer verbs and verb phrases that relate directly to the alert text… avoiding 'Yes' and 'No.'"
- "Use the destructive style to identify a button that performs a destructive action people didn't deliberately choose."
- "Cancel buttons are typically on the leading side of a row or at the bottom of a stack."
- For an "uncommon destructive action that they can't undo, it's important to display an alert in case they initiated the action accidentally."
- **Applied here:** only two alerts exist, **Delete this event?** and **Delete all events and settings?**. Every other message is inline status. This is enforced by `examples/03-lint-copy.mjs` (R1, R6).
