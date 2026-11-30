# HIG Privacy: requesting permission

**Source(s):**
- https://developer.apple.com/design/human-interface-guidelines/privacy

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- "Request permission only when your app clearly needs access to the data or resource… wait to request permission until people actually use an app feature that requires access."
- "If it's essential to provide additional details, you can display a custom screen or window before the system alert appears."
- "Write copy that clearly describes how your app uses the ability, data, or resource you're requesting." This is the purpose string.
- "Be transparent about how your app collects and uses people's data."
- "Process data on the device where possible."
- The page gives no specific guidance on denial handling. Our rule: an inline card that explains how to re-enable, with **Try again**, and no nagging modal.
- See `examples/02-permission-priming.md`.
