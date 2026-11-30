# Playwright: launch args, permissions, init scripts

**Source(s):**
- https://playwright.dev/docs/api/class-browsertype
- https://playwright.dev/docs/api/class-browsercontext
- https://playwright.dev/docs/api/class-page#page-add-init-script

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- `chromium.launch({ args: [...] })` takes "Additional arguments to pass to the browser instance" (the Chromium switches list). `headless` defaults to true. `executablePath` is at your own risk.
- `context.grantPermissions(['camera'], { origin })` and `clearPermissions()`. The supported names include `camera`, `microphone`, `clipboard-read`, `storage-access`, …
- `page.addInitScript(fn)` runs before any page script. Use it to stub APIs.

## Verified here (`examples/01`)
- With `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`, `getUserMedia` succeeds at 640×480.
- **Without** the fake-ui flag, headless Chromium rejects with `NotSupportedError`. `grantPermissions(['camera'])`, CDP `Browser.setPermission(camera: denied)` and `--deny-permission-prompts` do **not** change that.
- The dependable way to test the **denied** UX is `addInitScript` overriding `navigator.mediaDevices.getUserMedia` to reject with `new DOMException('…', 'NotAllowedError')`.
