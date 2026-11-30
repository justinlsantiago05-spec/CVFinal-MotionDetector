# Accessibility for visual design: contrast and target sizes

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/accessibility
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- HIG:
  - "Strive to meet color contrast minimum standards."
  - "Offer sufficiently sized controls" (44×44 pt on touch).
  - "Convey information with more than color alone."
  - "Be cautious with fast-moving and blinking animations."
  - "Support larger text sizes."
- **WCAG 1.4.3:** text needs "a contrast ratio of at least 4.5:1". Large text ("at least 18 point or 14 point bold") needs 3:1.
  - Ratio = `(L1 + 0.05) / (L2 + 0.05)`.
  - Relative luminance `L = 0.2126 R + 0.7152 G + 0.0722 B`, with sRGB channels linearized: `c ≤ 0.04045 ? c/12.92 : ((c+0.055)/1.055)^2.4`.
- **WCAG 2.5.8 (AA):** targets must be "at least 24 by 24 CSS pixels", with spacing, equivalent, inline, user-agent and essential exceptions. We use the stricter HIG 44 px.
- **Glass-specific method** (`examples/01`): composite the camera worst cases (black, white, gray), then the glass, then the text, and compute the ratio. Every text role must pass in both color schemes.
