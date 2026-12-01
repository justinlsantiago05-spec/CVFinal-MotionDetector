---
name: liquid-glass-visual-design
description: "Design the motion detector's look in Apple's Liquid Glass style: translucent layered materials over the live camera, depth, rounded geometry, vibrant tint, SF-style system typography. Use when designing or reviewing any visual element: camera view, controls, alerts, event library."
---

# Apple Liquid Glass visual design

**Roster group:** 3.4 Design (Apple style) · **★ Lead:** `ui-designer-apple-liquid-glass` · **Shared with:** `frontend-engineer`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## Principles (Apple Liquid Glass)
- **Content first:** the live camera feed is the hero. Controls float above it on translucent glass that lets the image show through.
- **Layered materials:** glass panels use blur and saturation, a subtle inner highlight (specular edge) and a soft shadow for depth. Use at most 2–3 elevation levels.
- **Rounded, concentric geometry:** large continuous corner radii (sheet ~28 px, cards ~20 px, controls capsule-shaped). Inner radius = outer radius − padding.
- **Vibrancy:** text and icons on glass stay legible (contrast ≥ 4.5:1 against the *worst-case* background). Add a tint layer if needed.
- **Typography:** system stack `-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", Roboto, sans-serif`. Large title for the status ("Watching", "Motion"), body 17 px.
- **Color:** neutral glass, one accent (system blue) for primary actions, **system red** reserved for motion and recording states.

## Screens to spec
1. Camera view: video, box overlay, floating status pill ("Watching · 12 fps"), and a bottom glass control bar (Start/Stop, Sensitivity, Min size).
2. Event library: glass sheet with a thumbnail grid, timestamp, motion % chip, and an empty state.
3. Event detail: original and result (boxes) images, rename, metadata, Download/Delete.
4. Onboarding/permission card, error banners, health panel (from Wren's flows).

## Deliverables
- `docs/ui-spec.md` (screens, components, states, measurements).
- `public/css/tokens.css`. Hand off to `frontend-engineer`.
- No copyrighted Apple assets, logos or SF font files. System fonts and original icons (inline SVG) only.
