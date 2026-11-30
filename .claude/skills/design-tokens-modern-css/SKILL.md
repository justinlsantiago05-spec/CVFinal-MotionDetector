---
name: design-tokens-modern-css
description: "Express the design as CSS custom properties and modern CSS: backdrop-filter glass, light/dark, prefers-reduced-transparency/motion, responsive layout. Use when writing tokens.css/app.css or implementing visual specs."
---

# Design tokens and modern CSS

**Roster group:** 3.4 Design (Apple style) · **★ Lead:** `ui-designer-apple-liquid-glass` · **Shared with:** `frontend-engineer`, `ux-designer-apple-hig`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## tokens.css (shape)
```css
:root {
  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif;
  --radius-sheet: 28px; --radius-card: 20px; --radius-pill: 999px;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-6: 24px;
  --glass-bg: rgb(255 255 255 / .82); --glass-border: rgb(255 255 255 / .6);   /* .55 failed contrast over bright/dark camera (verified) */
  --glass-blur: 24px; --glass-sat: 180%; --shadow-1: 0 8px 32px rgb(0 0 0 / .18);
  --text-1: rgb(0 0 0 / .88); --text-2: rgb(0 0 0 / .6);
  --accent: #0058B0; --on-accent: #FFFFFF; --alert: #d70015; --ok: #248a3d;
  --box-stroke: var(--alert); --box-width: 3px;
  --dur-fast: 150ms; --dur-med: 300ms; --ease: cubic-bezier(.2,.8,.2,1);
}
@media (prefers-color-scheme: dark) { :root { --glass-bg: rgb(28 28 30 / .82); --glass-border: rgb(255 255 255 / .12); --text-1: rgb(255 255 255 / .92); --text-2: rgb(255 255 255 / .75); --accent: #8CBEFF; --on-accent: #001A33; } }
.glass { background: var(--glass-bg); -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat));
         backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-sat)); border: 1px solid var(--glass-border); box-shadow: var(--shadow-1); }
@media (prefers-reduced-transparency: reduce) { .glass { background: rgb(242 242 247); backdrop-filter: none; } }
@supports not (backdrop-filter: blur(1px)) { .glass { background: rgb(242 242 247 / .95); } }
@media (prefers-reduced-motion: reduce) { * { animation-duration: 1ms !important; transition-duration: 1ms !important; } }
```
The canonical, contrast-verified tokens are in `knowledge/ui-designer-apple-liquid-glass/examples/02-tokens.css`. Re-run `01-contrast-on-glass.mjs` after any color change.

## Rules
- Components use tokens only (no raw hex in `app.css`).
- Layout: CSS grid/flex, mobile-first, `min()`/`clamp()` sizing, safe-area insets (`env(safe-area-inset-*)`).
- Touch targets ≥ 44×44 px (HIG). Visible `:focus-visible` rings.
