# Sliders: Apple HIG + native range input

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/sliders
- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/range

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- HIG:
  - A slider is "a horizontal track… that represents a finite range of values". It can be continuous or have discrete steps.
  - "In many cases, labeling only the minimum and maximum values is sufficient."
  - "Consider giving live feedback as the value of a slider changes."
  - "Customize a slider's appearance if it adds value."
- Native `<input type="range" min max step value>`:
  - The `input` event fires while dragging and `change` fires on release. Read the value with `valueAsNumber`.
  - Pair it with a `<label>`.
- **Project pattern (verified in `examples/02`):**
  - Update the visible `<output>` and `aria-valuetext` ("Sensitivity 60 of 100") on `input`.
  - Post `settings` to the worker immediately.
  - Persist with a debounce of about 300 ms, **merging pending changes**. A debounce that keeps only the last argument lost `sensitivity` when `minSize` changed.
