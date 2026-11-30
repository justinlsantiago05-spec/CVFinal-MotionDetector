# HIG Motion

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/motion

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- "Add motion purposefully, supporting the experience without overshadowing it."
- "Aim for brevity and precision in feedback animations."
- "Make motion optional." Honor Reduce Motion (`prefers-reduced-motion`).
- "Strive for realistic feedback motion that follows people's gestures and expectations."
- "Don't add motion for the sake of adding motion. Gratuitous or excessive animation can distract people and may make them feel disconnected or physically uncomfortable."

**Applied here:**
- The motion pulse lasts 600 ms and becomes color-only under reduced motion.
- Box changes use a 120 ms fade.
- Nothing flashes faster than 3 Hz.
- Animate only `transform` and `opacity`.
