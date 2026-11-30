# JavaScript modules (ES modules)

**Source(s):**
- https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Load with `<script type="module" src="/js/main.js">`. Use named exports, `export default`, renaming (`as`), namespace imports (`import * as M`) and dynamic `import()`. Top-level `await` is allowed.
- Modules "are automatically in strict mode", "executed in their own scope, not in the global scope".
- The server must send a JavaScript MIME type such as `text/javascript`; otherwise "The server responded with a non-JavaScript MIME type" and the script doesn't run. Serve over HTTP(S) with a local server, not `file://`.
- **Project rule:** the app is ES modules. **Only `cv-worker.js` is a classic script**, because `importScripts` is unavailable in module workers.
