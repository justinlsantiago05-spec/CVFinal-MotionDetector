# Accessibility for flows: announcements, focus, targets

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/accessibility
- https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- HIG:
  - "Describe your app's interface and content for VoiceOver."
  - "Let people use the keyboard alone to navigate and interact with your app."
  - "Convey information with more than color alone."
  - "Be cautious with fast-moving and blinking animations."
- Live regions:
  - Use `role="status"` with `aria-live="polite"` for state changes. It must exist in the initial markup.
  - Use `assertive` "sparingly".
  - Verified in frontend example 02: announcing only on state change produced 2 announcements for 31 frames.
- Targets: WCAG 2.5.8 requires ≥ 24×24 CSS px; our standard is the HIG 44 px.
- Focus: move focus to the recovery action after an error, and trap focus in modal sheets and alerts.
