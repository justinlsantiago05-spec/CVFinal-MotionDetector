---
name: accessibility-wcag-hig
description: "Make the app usable by everyone: keyboard and focus, ARIA live region for motion alerts, labeled sliders with value text, contrast on glass, alt text, reduced motion/transparency. Use when designing, implementing or testing any UI."
---

# Accessibility (WCAG 2.2 + HIG)

**Roster group:** 3.4 Design (Apple style) · **★ Lead:** `ux-designer-apple-hig` · **Shared with:** `ui-designer-apple-liquid-glass`, `frontend-engineer`, `qa-test-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Requirements (WCAG 2.2 AA + HIG)
- **Keyboard:** everything reachable in a logical tab order. Space/Enter activate. Esc closes sheets. Focus is trapped in modal sheets and returned on close. `:focus-visible` rings ≥ 2 px.
- **Sliders:** native `<input type="range">` with `<label>`, plus `aria-valuetext` ("Sensitivity 50 of 100", "Minimum size 1.0 percent of frame").
- **Live announcements:** `<div role="status" aria-live="polite">` present in the initial markup, for state changes ("Watching", "Motion detected, event saved"). Never announce every frame; announce on state change only. Never set two messages in the same tick (they are coalesced; verified).
- **Contrast:** text ≥ 4.5:1, UI glyphs ≥ 3:1, measured against worst-case camera backgrounds. Add tint or solid fallback.
- **Images:** each snapshot has descriptive `alt`. Decorative icons get `aria-hidden="true"`.
- **Motion & transparency:** honor `prefers-reduced-motion` and `prefers-reduced-transparency`. No flashing > 3 Hz.
- **Targets:** ≥ 44×44 px. Status is never conveyed by color alone (always label text or an icon).
- **Errors:** in text, adjacent to the control, with a recovery action.

## QA
Automated: `@axe-core/playwright` scan of each state (0 serious/critical). Manual: keyboard-only pass and a VoiceOver/NVDA smoke test.
