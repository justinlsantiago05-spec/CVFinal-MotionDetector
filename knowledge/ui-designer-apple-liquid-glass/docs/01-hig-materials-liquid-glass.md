# HIG Materials: Liquid Glass

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/materials

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- "Liquid Glass is a dynamic material that unifies the design language across Apple platforms, allowing you to present controls and navigation without obscuring underlying content."
- **Layers:**
  - It "forms a distinct functional layer for controls and navigation elements… that floats above the content layer".
  - "Don't use Liquid Glass in the content layer." The exception is transient controls in content, like sliders and toggles.
  - Standard materials differentiate *within* content.
- **Variants:**
  - `regular` "blurs and adjusts the luminosity of background content to maintain legibility".
  - `clear` "is highly translucent", for visually rich backgrounds.
  - Over **bright** content under clear glass, "consider adding a dark dimming layer of 35% opacity". Dark content doesn't need one.
- "Use Liquid Glass effects sparingly." Overuse in many custom controls distracts from content.
- Use vibrant colors on top of materials for legibility.
- Appearance changes with system settings, including **reduce transparency** and **increase contrast**.

**Applied here:**
- The camera feed is the content layer. One glass control bar and one status pill sit above it; snapshots are never on glass; no glass is stacked on glass.
- On the web this becomes `backdrop-filter: blur() saturate()` plus a fill. Fall back to a solid fill under `prefers-reduced-transparency`, `prefers-contrast: more`, or when `backdrop-filter` is unsupported.
- Verified in `examples/03`: the computed backdrop is `blur(24px) saturate(1.8)`.
