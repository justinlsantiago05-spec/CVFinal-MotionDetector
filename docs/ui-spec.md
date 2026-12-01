# UI spec: Motion Detector (Liquid Glass)

Owner: Sable. Implementers: `frontend-engineer` (Milo). Reviewers: Wren, `frontend-engineer`.
Files: `public/css/tokens.css` (tokens), `public/css/app.css` (components). The markup is `public/index.html`, `how-it-works.html`, `resources.html`. This spec is written against that markup. Copy and flows come from Wren (`docs/ux-flows.md`, not yet present when this was written: copy below is the shell's placeholder copy; swap in Wren's text without CSS changes).
HIG sources: materials, color, typography, layout, motion, accessibility (notes in `knowledge/ui-designer-apple-liquid-glass/docs/`).

## 1. Principles
1. The camera is the hero. Only the controls layer is glass: status pill, control bar, banners, toasts, sheets, site nav. Snapshots, cards, fields and prose are opaque content. No glass on glass (children of glass never set their own backdrop-filter).
2. Color is sparing. Accent blue is for primary actions, links and the badge. Red is only for motion and destructive actions and is always paired with text and a shape (triangle, outlined pill).
3. Every state has a label word and a glyph shape. Color is never the only signal.
4. System fonts, original CSS shapes only. No SF files, no Apple logos.

## 2. Tokens (`tokens.css`)
### 2.1 Groups
- Type: `--font-sans`, `--text-body 17px`, `--text-callout 15px`, `--text-footnote 13px` (smallest used), `--text-title 28px`, `--text-large-title 34px`, weights 400/600/700 only.
- Shape/space: `--radius-sheet 28`, `--radius-card 20`, `--radius-inner 12`, `--radius-control 999`; `--space-1..8` = 4, 8, 12, 16, 20, 24, (32 is `--space-8`); `--target-min 44px`; `--nav-h 60px`.
- Glass: `--glass-fill`, `--glass-stroke`, `--glass-filter` (`blur(24px) saturate(180%)`), `--glass-shadow`, `--scrim` (35 % black).
- Text: `--text-1`, `--text-2`. Roles: `--accent/--on-accent`, `--alert`, `--destructive/--on-destructive`, `--ok`, `--warn`, `--box-stroke/-width/-radius`.
- Surfaces: `--page-bg`, `--stage-bg`, `--surface`, `--field-bg`, `--field-border`, `--fill-subtle`, `--segment-selected`, `--hairline(-strong)`, `--focus`.
- Motion: `--dur-fast 150ms`, `--dur-med 300ms`, `--dur-pulse 600ms`, `--dur-box 120ms`, `--ease-out`.
- Camera.js may read `--box-stroke`, `--box-width`, `--box-radius` with `getComputedStyle(document.documentElement)`.

### 2.2 Modes
| Mode | What changes |
|---|---|
| Dark (`prefers-color-scheme`) | All color tokens swap (dark glass, lighter accent with dark `--on-accent`, lighter red/green/amber). |
| `prefers-reduced-transparency` | `--glass-fill: Canvas`, `--glass-filter: none`. Everything glass becomes solid. |
| `prefers-contrast: more` | Solid glass, `CanvasText` for text and strokes, borders on buttons and cards. |
| No `backdrop-filter` (`@supports not`) | Same as reduced transparency. |
| `prefers-reduced-motion` | Durations 1 ms, no pulse, spinner and shimmer collapse to static glyphs. State is still readable (shape + text). |
| `forced-colors` | Buttons/cards get system borders; selected segment gets a Highlight outline. |

### 2.3 Contrast evidence
`node knowledge/ui-designer-apple-liquid-glass/examples/01-contrast-on-glass.mjs`: PASS (text-1, text-2, accent >= 4.5:1 over black, white and gray camera, light and dark; `--on-accent` 6.95 light / 9.14 dark). Glass fill, text and accent tokens are unchanged from that example.
Supplementary checks (scratch script, same formula, new roles):
- Filled destructive: white on `#C4001A` 6.25; `#2A0004` on `#FF6961` 6.77.
- Card text: `--text-1` on `#FFF` 16.56, on `#2C2C2E` 12.03; `--text-2` on `#2C2C2E` 8.53; on page `#000` 11.45.
- Segmented: dark `--text-1` on selected `#4A4A4C` 7.80; unselected `--text-2` on the track over a white camera 4.89 (dark) / 5.38 (light, black camera).
- Field border `#767676` on white 4.54; `#8E8E93` on `#2C2C2E` 4.27 (>= 3 for UI boundaries).
- Accent on page `#F2F2F7` 6.23, on dark page 8.85.
- Status dots on glass (non-text, text always present, target 3:1): light ok `#1B7A32` 3.55, warn `#A35500` 3.57, alert 3.53; dark ok 4.74, warn 5.38, alert 3.40.
- Red text appears only on opaque surfaces (never on glass); on glass red is a shape or a filled button.
- A finding: the first dark hover fill for secondary buttons (white 12 %) dropped accent text to 3.5:1 over a white camera. So secondary buttons have no fill, only a stronger border on hover.

## 3. Layout (detector page, `index.html`)
Structure: `header > .site-nav` (in flow, `--nav-h` plus top safe area), then `main.app` fills the rest of the viewport (`100dvh - nav`). Inside `.app`: `.stage` (absolute, fills), `.control-bar` (absolute, bottom), `.toast-region` (absolute, above the bar).
- `.stage`: black, `#video` and `#overlay` stacked, both `object-fit: contain` (letterboxed). Keep the overlay canvas at the same 4:3 aspect as the video so boxes line up. `#overlay` has `pointer-events: none`. No mirroring.
- `.status-pill`: top center, 12 px from the top of the stage, min-height 44, 17 px semibold, capsule. Inside `.stage`.
- `.banner-region`: below the pill (top 68 px), width min(560 px, 100% - 24 px). Inside `.stage`.
- `.control-bar`: bottom center, 12 px from the edges (plus `env(safe-area-inset-bottom)`), width min(960 px, 100% - 24 px), radius 28, padding 12 x 16.
- `.toast-region`: bottom = bar height (`--bar-h`, default 236 px narrow / 120 px wide) + 16 px. The frontend may set `--bar-h` on `.app` from a ResizeObserver.
- Order (DOM, visual and focus order all match, per Wren): Start/Stop, Library, Status "i", Detection mode, Sensitivity, Minimum size.
- Phone (below 1100 px), 6-column grid: row 1 Start/Stop (cols 1-3), Library (4-5), "i" (6, 44 x 44); row 2 the segmented mode toggle, full width; row 3 Sensitivity and Minimum size side by side. Height about 220 px. Each slider shows label, then its value, then the track.
- Wide (1100 px and up): one row in the same order; bar max width 1080 px.
- Slider hints (`<small>`) are visually hidden in the bar (they stay in the DOM for `aria-describedby`). While a slider has focus (keyboard or touch) the hint shows as an opaque card (`--surface`, not glass) just above the bar. Decision for Wren and Milo: the "Lower/Higher" end labels do not fit in the bar; put them in that hint text or drop them.
- Toasts live inside the topmost open dialog (the shell moves `#toasts` there, because a modal makes the rest of the page inert and Undo must be clickable). In a dialog the region is `position: sticky; bottom: 16px`, centered, and the toast is opaque (`--surface`). Outside dialogs: `.toast-region` is `position: fixed` with z-index 60, so it stays above sheets. It sits above the bar normally, and moves to the top of the screen while a sheet is open (otherwise the scrim would cover an Undo toast).

## 4. Components
| Component | Class / selector | Spec |
|---|---|---|
| Glass material | `.glass` (also built into pill, bar, sheet, banner, toast, nav) | `--glass-fill`, `--glass-filter`, 1 px `--glass-stroke`, `--glass-shadow` |
| Buttons | `.btn` + `.btn-primary` (accent fill) / `.btn-secondary` (transparent, accent text, hairline border) / `.btn-destructive` (filled red, text) | min 44 x 44, padding 0 20, capsule, 17 px semibold, press scale .97, disabled opacity .5. `#health-btn` is a 44 px circle with an italic "i". |
| Slider | `.slider` = label (13 semibold, text-2), output (13, tabular, text-1, below the label), input range full width, min-height 44, `accent-color: --accent` | Output shows the live value. |
| Segmented | `fieldset.segmented`, inputs visually hidden but focusable, `input + label` | Track `--fill-subtle`; selected label gets `--segment-selected` fill + `--text-1`. Focus ring on the label. Legend hidden visually. |
| Badge | `.badge` | 22 px capsule, accent fill, 13 px semibold. `.is-bumped` plays a 300 ms scale pop (+1). |
| Cooldown ring | `.cooldown-ring[data-state]` | Absolute ring 4 px outside the Library button, 3 px thick, accent. `data-state="idle"` (or `ready`): invisible. Any other value (for example `cooling`): visible, and JS sets `--cooldown-progress` (1 to 0) on the element to draw the remaining arc. Text equivalent is its `aria-label` ("Next save in 7 s") and the status line; no motion is required to read it. |
| Banner | `.banner[data-kind="error|info"]` with `.banner-text` and optional `.banner-action` (a `.btn-secondary`) | Glass, radius 20. Info: blue circle glyph. Error: red triangle glyph + 4 px red inside edge + red border. Copy must say what happened and the fix. |
| Toast | `.toast` (child of `.toast-region`) | Glass capsule, 17 px, optional `.btn-secondary` for Undo. Slides up 8 px and fades in (300 ms). One at a time. |
| Sheet | `.sheet.glass` (hidden by the `hidden` attribute), `.sheet-header`, `.sheet-note`, `.sheet-actions`, `#sheet-backdrop.sheet-backdrop` | Phone: bottom sheet, radius 28 on top, max-height 88 dvh, scrolls, bottom safe area padded. 720 px and up: centered card, width min(640 px, 100% - 48 px), max-height 80 dvh. Backdrop is the 35 % scrim. Opens with 24 px rise + fade (300 ms). Title 28 px semibold. |
| Event grid/card | `ul.event-grid` (auto-fill, min 150 px, 12 px gap), `.event-card` containing `img`, `.name`, `.meta` | Opaque `--surface` card, radius 20, hairline border; image 4:3 cover; name 15 semibold single line with ellipsis; meta 13 text-2 (date, motion %). The card may be an `li` that contains a `button` (reset to fill the card) or a `button` itself; the focus ring shows on the card via `:focus-within`. Min 44 high. |
| Empty state | `.empty-state` | Centered 17 px text-2, 32 px padding. Hide it (`hidden`) when the grid has items. |
| Stats | `dl.stats` | Two columns, hairline rows, 17 px; value right aligned, semibold, tabular. |
| Text field | `.sheet input[type=text]` | 44 high, `--field-bg`, 1 px `--field-border`, radius 12, 17 px (prevents iOS zoom). |
| Site nav | `.site-nav` (links) | Glass capsule, 60 px high, links 15 px semibold, 44 px targets. `aria-current="page"` gets a `--fill-subtle` fill, an inset hairline and `--text-1` (not color alone). |
| Prose | `.page` | Max 68ch, 17 px / 1.55, h1 34 bold, h2 28 semibold, h3 20, links accent, `code` chip. Opaque page background (`--page-bg`), no glass. |
| Visually hidden | `.visually-hidden` | Standard clip pattern. Used by the `#status` live region and the h1. |
| Hidden | `[hidden]{display:none !important}` | Nothing may override it. |

## 5. States (every state has a visual)
`.status-pill[data-state]` (the shell sets `loading|ready|warming|watching|motion|paused|stopped|error`; `warming-up` (worker contract name) and `waiting` (Wren's RequestingCamera) are also styled). The pill text is Wren's copy. Glyph is a `::before`.

| State | Glyph | Pill | Stage | Other |
|---|---|---|---|---|
| `loading` (OpenCV loading, requesting camera) | Spinner ring (1 s turn; static ring under reduced motion) | Glass | Black stage, no video | Start disabled (opacity .5) |
| `ready` | Hollow accent ring | Glass | Black | Start enabled |
| `warming` | Amber dot, slow fade (1.4 s, under 1 Hz) | Glass, "Learning the scene..." | Live video, no boxes | |
| `watching` | Green dot | Glass | Live video | Boxes only on motion |
| `motion` | Red dot | Red 2 px outline + red border, one 600 ms scale pulse 1 to 1.04 (never repeating; color/outline only under reduced motion) | Red boxes (`--box-stroke`, 3 px, 6 px radius, 120 ms fade) | |
| event saved | (no pill state) | | | Toast "Saved event . time" (with Undo only where Wren's flow says), Library badge +1 with `.is-bumped`, cooldown ring starts (`data-state` not `idle`) |
| `paused` (tab hidden) | Two amber bars | Glass | Video dimmed and desaturated (`:has()` rule) | |
| `stopped` | Gray rounded square | Glass | Video dimmed, overlay hidden | Start button says "Start camera" |
| `error` (camera denied/busy/none, OpenCV failed) | Red triangle | Glass | Video dimmed, overlay hidden | Plus a `.banner[data-kind="error"]` next to the pill with a recovery button (`.banner-action`); Start becomes "Try again" |
| Detector restarted | Pill stays as is | | | `.banner[data-kind="info"]` (amber is only used on the pill dot; info uses the blue circle) |
| Library empty | | | | `.empty-state` visible, grid empty |
| Delete | | | | `.btn-destructive` in the detail sheet; undo is a toast |
| Reset app data | | | | `.btn-destructive` in the health sheet. Wren's confirm dialog should reuse `.sheet` and `.sheet-actions` with a destructive primary. |

Focus: 3 px `--focus` outline, 2 px offset, on every control. Touch targets: all controls 44 px or larger (slider rows 44, segmented 44, cards 44+).

## 6. Prose pages (`how-it-works.html`, `resources.html`)
`header > .site-nav`, then `main > article.page`. Opaque page background (`#F2F2F7` / black), text-1 on it >= 16:1 light and 17.5:1 dark; links accent. Safe-area padding left/right. Nothing is glass except the nav.

## 7. Extra classes (beyond the contract and the shell)
Styled and ready for Milo: `.status-detail` (message line under the pill, put it first inside `.banner-region` so it stacks with banners), `.stage-card` (the "Ready when you are" glass card on the stage; hide the bar's Start button while it shows so there is one primary action), `.link-btn` (Privacy details), `.skip-link`, `.banner-title` + `.banner-text` + `.banner-action` + `details` in a banner, `.field-hint` / `.field-error`, `.sheet.is-alert` (small centered confirm for delete and reset; actions stack, Delete on top), `dialog.sheet` with `::backdrop` (works with `showModal()`; `[hidden]` still wins for non-dialog sheets), `.link-list` (Resources links, 44 px tall), `.badge.is-bumped`, `--cooldown-progress`, `--bar-h`.

`#overlay.is-warming` dims the boxes to 45 % opacity during warm-up. `.sheet-header` may hold Back (left, hidden by default), the title (fills the middle) and Done (right).

## 8. Verification (Phase 2 render pass)
Rendered with Playwright (Chromium) at 360 x 740 and 1280 x 800, light and dark, for `/`, `/how-it-works.html`, `/resources.html`, with the library and health sheets open and injected motion/error/toast states. Screenshots in `.scratch/sable/` (git-ignored). Fixed after looking: `header` rule leaked onto `.sheet-header` (light band), slider value overlapping its label, segmented labels 36 px tall. Checked: no horizontal scroll at 320, 360, 390, 1280; every visible control 44 px or larger except the visually hidden radio inputs and static slider labels; weights 400/600 only; backdrop-filter `blur(24px) saturate(1.8)` computed.
Not verified: Safari and Firefox, a real camera image behind the glass, VoiceOver.

## 9. Phase 4 review (R4-S) changes
Rendered the wired app (fake camera with `tests/fixtures/motion.y4m`, Chromium, 360 and 1280 px, light and dark): loading, ready, warming, watching, motion with live boxes, library with real events, detail (Result/Original), delete then Undo in the dialog, health sheet, camera-denied banner. Fixes: the status pill is `width: max-content` (it was wrapping at half the stage width); event-card names may take two lines (they were cut to "Motion at 21:15:..."); while the Ready card hides the bar's Start button the Library button spans the left of the bar; `.sheet .segmented` has vertical margin; on phones `.sheet-actions` buttons share the row width.
