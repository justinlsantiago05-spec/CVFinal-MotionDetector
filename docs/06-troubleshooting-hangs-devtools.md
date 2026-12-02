# 06 — Why the App Can Hang, How to Prevent It, and How a User Fixes It in Chrome DevTools

> Topic owner: **QA / reliability agent**. Cross-references: [02](02-webassembly-memory-and-workers.md), [04](04-indexeddb-storage.md), [05](05-netlify-deployment.md).

## 1. Failure modes (symptom → cause → prevention in code)

| # | Symptom | Root cause | Prevention (build into the app) |
|---|---|---|---|
| 1 | Stuck on **"Loading OpenCV…"** forever | opencv.js 404 / wrong path / SPA rewrite returned HTML (in a worker, `importScripts` rejects a `text/html` response with a `NetworkError` because of its strict MIME check, verified in Chromium); `onRuntimeInitialized` attached *after* init so it never fires; huge download on slow network | Readiness helper that checks `cv.Mat` first and **times out** (doc 01 §7). Worker posts `{type:'error'}` on failure. Show progress text and a "Retry" button |
| 2 | Video plays but **boxes freeze**; fps readout stops | **Stuck worker**: an exception in the worker's handler meant no reply, so the main thread's `busy` flag never cleared; or the Wasm instance **aborted** (OOM) and every later call throws | `try/catch` around every handler that **always replies**; **watchdog** (no reply in 5 s → `worker.terminate()` + new Worker + re-init); `worker.onerror` → restart |
| 3 | Gets slower and slower, then the tab crashes ("Aw, Snap!") or the worker aborts after minutes | **Memory leak: undeleted `cv.Mat`s** in the per-frame loop (incl. `contours.get(i)`), MOG2 recreated without `.delete()`, un-revoked object URLs in the event gallery, queued frames | Persistent Mats + `try/finally` deletes (doc 02 §2); one frame in flight; `bitmap.close()`; `URL.revokeObjectURL` |
| 4 | App hangs at **"Opening database…"**; or after an update nothing saves | **Blocked DB upgrade**: another tab has an older-version connection and doesn't close on `versionchange` → `open()` fires `blocked`, never `success` | Every connection sets `db.onversionchange = () => db.close()`; handle `onblocked` with a "close other tabs" banner; open with a **timeout** (doc 04 §3) |
| 5 | Saving throws `TransactionInactiveError` | Awaited `toBlob`/worker/fetch inside a transaction → it auto-committed | Build Blob + record *before* opening the transaction (doc 04 §4) |
| 6 | Saving fails silently / library stops growing | `QuotaExceededError` (tx aborts), or private browsing (in-memory only) | Handle `tx.onabort`; `navigator.storage.estimate()` in UI; keep the 50 cap |
| 7 | Black video / "Camera busy" | `NotReadableError`: another app/tab holds the camera; or permission denied (`NotAllowedError`), or page opened over `http://` | Error-specific messages (doc 03 §2); Stop button stops tracks |
| 8 | Constant "motion" right after start or after changing MOG2 sensitivity | Auto-exposure settling / MOG2 relearning (MOG2 setters aren't exposed, so it must be recreated) | Warm-up period (ignore first ~30 frames); debounce slider |
| 9 | Works on reload but old JS/opencv keeps coming back | Stale cache / service worker; immutable path overwritten | Versioned `/vendor/opencv-X.Y.Z/` path (doc 05 §4); DevTools "Clear site data" |
| 10 | Detection pauses when the tab is in the background | Timer/rAF throttling in hidden tabs | `visibilitychange` → pause + show status (doc 02) |

### The in-app status sheet (implemented; QA-verified against the real app)
Open it with the **i** button ("Detector status") next to Library. Rows: OpenCV version and **source** ("this site" = decision A, "jsDelivr backup" = fallback B) · frames per second · ms per frame (average and p95) · seconds since the last worker reply · **restart count with the last reason** (`1 (last reason: watchdog)`, `fatal`, `manual`, ...) · camera size · DB status (`open` / `blocked` / `closed`) · `N of 50` events · storage used (`navigator.storage.estimate()`). Buttons: **Restart detector** (recreates the worker) and **Reset app data** (confirm dialog, then close DB, `indexedDB.deleteDatabase`, reload). The sheet also lists "If something is stuck" (reload, close other tabs, Restart detector, Reset app data) and the privacy text. Most hangs are fixable without DevTools.

Banners the user can meet (exact titles): "The detector couldn't load" (Try again) · "Camera access is off" / "Your camera is busy" / "No camera found" / "The camera can't start" (Try again) · "Close other Motion Detector tabs" (Reload; the event library is off until reload) · "Close other tabs to finish resetting" (the delete is queued and completes by itself when the other tabs close; the page then reloads and says "All events and settings were deleted.") · "The detector restarted" (info) · "Storage is full".

## 2. How a user fixes it in Chrome DevTools

Open DevTools: **F12** or **Ctrl+Shift+I** (Windows/Linux), **Cmd+Option+I** (macOS), or right-click → Inspect.

### A. Inspect / delete IndexedDB data (Application panel)
From Chrome's "View and change IndexedDB data" guide:
1. Click the **Application** tab.
2. In the sidebar under **Storage**, expand **IndexedDB**, then the database `motion-detector`. Clicking it shows its **origin and version** (useful to confirm the upgrade happened).
3. Click an object store (`events`, `settings`, `history`) to see key/value pairs. Click a **Value** cell to expand it (Blobs show as Blob objects). Click an **index** (`timestamp`) to view sorted by it. The footer shows **Total entries** and, for autoIncrement stores, the **Key generator value** (next id).
4. **Data does not update live.** Click **Refresh** (object store) or **Refresh database** to see new events.
5. **Delete one entry:** select the row → press **Delete** or click **Delete selected**.
6. **Clear an object store:** click **Clear object store**. For example, clear `settings` to reset sliders without losing events.
7. **Delete the whole database:** select the database → **Delete database**. Close other tabs of the app first, or the deletion is blocked. Then reload the page; `onupgradeneeded` recreates an empty v1 schema.

### B. Nuke everything for this site: Clear site data
1. **Application** → **Storage** (top of the sidebar; Chrome's docs call it the "Clear storage" pane).
2. Make sure **IndexedDB** is checked. Also check **Cache storage** and **Unregister service workers** if the app ever used one.
3. Click **Clear site data**, then reload. This pane also shows **usage by storage type** for the origin.

Alternative without DevTools: site-info icon left of the URL → **Site settings** → **Delete data**.

### C. A blocked database upgrade
- Symptom: the app's banner says "Close other Motion Detector tabs" (or, after Reset app data, "Close other tabs to finish resetting"), or the status sheet shows DB `blocked`.
- Fix: close every other tab/window on the same origin (including other windows and PWAs), then reload. If it's still stuck, delete the database (A.7) or Clear site data (B).

### D. A stuck or crashed worker
- **Console**: look for the worker's errors (red). The console context dropdown (top-left, "top") lets you select the **worker** context and inspect `cv`.
- **Sources** panel → **Threads** pane lists the worker. You can pause it to see where it's stuck, e.g. an infinite wait.
- Quick fix: reload the page, which terminates all workers, or open the status sheet and click **Restart detector**. A worker that stops answering is restarted automatically after 5 s (the status sheet then shows `restarts 1 (last reason: watchdog)`); a Wasm abort restarts it at once (`last reason: fatal`), at most 3 times in 60 s, after which the detector shows "The detector couldn't load" with Try again.
- Where the worker's own console is: DevTools Console context dropdown -> `cv-worker.js`. The worker's dev-only commands (`debug-stats`, `debug-hang`, `debug-throw`, `debug-abort`) work only when the worker URL has `?debug=1`; the app never uses it, QA's tests serve a rewritten copy to reach them.

### E. Memory leak confirmation
- **Chrome Task Manager** (Shift+Esc on Windows/Linux; ⋮ menu → More tools → Task manager on macOS): watch the tab's and the **dedicated worker's** "Memory footprint". It should be **flat** while detecting. A steady climb means undeleted Mats.
- **Memory** panel → heap snapshot (select the worker as target). A large and growing `ArrayBuffer` / Wasm memory shows the leak is in Wasm (OpenCV), not JS.
- **Performance monitor** (⋮ → More tools) shows JS heap size, DOM nodes, and CPU in real time.

### F. Camera permission problems
- Site-info icon → **Camera** → **Allow** (or **Reset permission**) → reload.
- Global settings: `chrome://settings/content/camera` (also pick the default camera here).
- `NotReadableError`: quit other apps using the webcam (Zoom/Teams/OBS) or close other tabs using it.

### G. Stale files after a deploy
- With DevTools open, right-click the reload button → **Empty cache and hard reload**. Or Network panel → **Disable cache** → reload.
- If a service worker exists: Application → **Service workers** → **Unregister** (or use Clear site data).

## 3. QA test script (automated in `tests/`, run `tests/node_modules/.bin/playwright test -c tests/playwright.config.mjs`)
Chromium with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-video-capture=tests/fixtures/motion.y4m` (12 s clip: 4 s still, 4 s person walking, 4 s still, looping). `tests/fixtures/make-fixtures.mjs` regenerates the clip and the two sample photos.

| # | Check | Automated in |
|---|---|---|
| 1 | Load -> Ready; status sheet shows OpenCV 4.12.0 from "this site"; only same-origin requests. Fallback B: A answers 404, jsDelivr routed to the local file -> source "jsDelivr backup", the only external URL is the pinned one | `e2e/app.spec.mjs` (loading), `worker/worker.spec.mjs` |
| 1b | Camera denied / not found / busy messages (Chromium cannot simulate a real denial, so `getUserMedia` is stubbed with `addInitScript`) | `e2e/app.spec.mjs` (camera errors) |
| 2 | 10-minute soak: worker `liveHandles` identical in every sample, Wasm heap and main JS heap (CDP `Performance.getMetrics` after GC) grow < 10 %, fps steady, no restart. Opt-in: `SOAK=1 ... e2e/soak` | `e2e/soak.spec.mjs` |
| 3 | More than 50 events: exactly 50 kept, newest, library shows 50 (through db.js and through the app) | `db/db.spec.mjs`, `e2e/app.spec.mjs` |
| 4 | Cooldown, also across two pages (the check runs inside the write transaction) | `db/db.spec.mjs`, `e2e/app.spec.mjs` |
| 5 | Refresh keeps events, slider values, cooldown (`lastEventAt`) | both |
| 6 | Upgrade in another tab: the running app closes its connection and shows "Close other Motion Detector tabs"; an ignoring tab makes `onBlocked` fire; Reset app data blocked -> queued -> completes | `db/db.spec.mjs`, `e2e/app.spec.mjs` |
| 7 | Worker exception / hang: `debug-abort` -> restart (`fatal`), `debug-hang` -> restart in ~5 s (`watchdog`), detection resumes | `e2e/app.spec.mjs` (resilience), `worker/worker.spec.mjs` |
| 8 | axe: 0 serious/critical on ready / watching / motion (light + dark), library, detail, delete dialog, status sheet, camera error; no `label-content-name-mismatch` on event cards (axe-core is vendored in `tests/vendor/axe-core`) | `e2e/app.spec.mjs` |
| 9 | Zero egress: every test fails on any request to a host other than localhost (the pinned jsDelivr URL only in the fallback test) | `helpers/test.mjs` fixture, `egress/egress.spec.mjs` |

Manual only (not automatable here): Slow-3G load and Retry, Incognito notice, Netlify headers with `curl -I` (doc 05 §7), real camera permission prompt, VoiceOver/NVDA pass, Safari/Firefox/mobile.

## Sources
- Chrome DevTools — View and change IndexedDB data: https://developer.chrome.com/docs/devtools/storage/indexeddb
- Chrome DevTools — Application panel overview: https://developer.chrome.com/docs/devtools/application
- Chrome DevTools — Memory problems: https://developer.chrome.com/docs/devtools/memory-problems
- MDN Using IndexedDB (blocked / versionchange): https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- MDN Storage quotas and eviction: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN getUserMedia exceptions: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- MDN Worker error event: https://developer.mozilla.org/en-US/docs/Web/API/Worker/error_event
- OpenCV "Using OpenCV.js" (delete Mats): https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
