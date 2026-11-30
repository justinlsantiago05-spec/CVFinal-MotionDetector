# HIG Typography

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/typography

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- "Use font sizes that most people can read easily."
- Follow the default and minimum sizes. **iOS/iPadOS: default 17 pt, minimum 11 pt.**
- "In general, avoid light font weights."
- Dynamic Type lets people adjust text size. On the web, use relative units and don't block zoom.
- System family: **San Francisco** (SF Pro, SF Compact, SF Mono…).
  - On the web use the system stack `-apple-system, BlinkMacSystemFont, system-ui, …`.
  - Never ship SF font files (licensing).
- "Adjust font weight, size, and color as needed to emphasize important information and help people visualize hierarchy."

**Verified in `examples/03`:** body text is 17 px, the smallest text is 13 px (≥ 11), and the weights are 400 and 600 only.
