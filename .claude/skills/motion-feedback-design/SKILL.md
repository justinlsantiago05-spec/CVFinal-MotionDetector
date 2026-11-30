---
name: motion-feedback-design
description: "Design the app's animations and feedback: motion-detected pulse, box styling, event-saved confirmation, cooldown indicator, all with reduced-motion variants. Use when designing or implementing any animated or transient feedback."
---

# Motion and feedback design

**Roster group:** 3.4 Design (Apple style) · **★ Lead:** `ui-designer-apple-liquid-glass` · **Shared with:** `ux-designer-apple-hig`, `frontend-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Feedback set
| Moment | Visual | Reduced-motion variant |
|---|---|---|
| Motion detected (debounced) | Status pill turns red, "Motion", soft pulse (scale 1→1.04, 600 ms) | Color change only |
| Boxes | `--box-stroke` red, 3 px, 8 px radius corners, 120 ms fade between frames | No fade |
| Event saved | Thumbnail flies or fades into the library button with a badge count +1; toast "Saved event · 14:03:22" | Toast only |
| Cooldown | Thin circular progress ring on the library button counting down | Static text "Next save in 7 s" |
| Warming up | Shimmer on the status pill, "Learning the scene…" | Static text |
| Worker restart | Amber pill "Detector restarted" for 3 s | Same, no animation |

## Rules
- Durations 150–300 ms with a spring-like ease. Never flash faster than 3 Hz (seizure safety).
- Motion alerts must also be **non-visual**: an ARIA live announcement (Wren) and an optional sound toggle (off by default).
- Animations run on `transform`/`opacity` only, so they never compete with the frame pump.
