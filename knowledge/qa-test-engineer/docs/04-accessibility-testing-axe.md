# Playwright accessibility testing with axe

**Source(s):**
- https://playwright.dev/docs/accessibility-testing

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Install with `npm i -D @axe-core/playwright`, then `const results = await new AxeBuilder({ page }).analyze();`.
- Scope with `.withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa'])`, `.include(selector)` and `.exclude(selector)`. Assert `expect(results.violations).toEqual([])`.
- "Automated accessibility tests can detect some common accessibility problems… But many accessibility problems can only be discovered through manual testing." Combine axe with keyboard-only and screen-reader passes.
