# HIG Color

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/color

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- "Judicious use of color can enhance communication… communicate status and feedback."
- "Avoid relying solely on color to differentiate between objects, indicate interactivity, or communicate essential information."
- "Using system colors is a convenient way to make your experience feel at home on the device."
- "Apply color sparingly to the Liquid Glass material, and to symbols or text on the material."
- "Make sure all your app's colors work well in light, dark, and increased contrast contexts."
- Color meaning is cultural: "red communicates danger in some cultures, but has positive connotations in other cultures". So pair red with text or an icon.

**Applied here:**
- The accent appears only on primary actions; red only on motion and destructive actions.
- The motion state is always shown as a red dot plus the word "Motion".
- Verified by `examples/01-contrast-on-glass.mjs`: the first accent choices failed (2.8:1 over a black or white camera), the fixed tokens pass, and dark-mode filled buttons need their own `--on-accent` color.
