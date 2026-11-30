# Apple HIG: Privacy (principles we adopt)

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/privacy

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- "Request permission only when your app clearly needs access to the data or resource." Ideally wait "until people actually use an app feature that requires access."
- "Write copy that clearly describes how your app uses the ability, data, or resource you're requesting."
- "Be transparent about how your app collects and uses people's data."
- "Process data on the device where possible." All CV runs locally in Wasm.
- **Disclosure we require:** the Ready card says "Video stays on this device and is never uploaded". The About/health sheet discloses the jsDelivr fallback (IP and user agent only, never video).
