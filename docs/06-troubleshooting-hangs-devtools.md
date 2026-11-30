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

### Minimal in-app health panel (strongly recommended)
Show: OpenCV status/version · worker fps and last processing ms · seconds since last worker reply · Wasm crash count · DB status (open/blocked/closed) · events stored / storage used (`navigator.storage.estimate()`). Add **"Restart detector"** (recreate worker) and **"Reset app data"** (close DB → `indexedDB.deleteDatabase` → reload) buttons. Then most hangs are fixable without DevTools.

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
- Symptom: the app's banner says "close other tabs", or the app is stuck opening the DB.
- Fix: close every other tab/window on the same origin (including other windows and PWAs), then reload. If it's still stuck, delete the database (A.7) or Clear site data (B).

### D. A stuck or crashed worker
- **Console**: look for the worker's errors (red). The console context dropdown (top-left, "top") lets you select the **worker** context and inspect `cv`.
- **Sources** panel → **Threads** pane lists the worker. You can pause it to see where it's stuck, e.g. an infinite wait.
- Quick fix: reload the page, which terminates all workers. With a health panel, click "Restart detector".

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

## 3. QA test script (for the testing agent)
1. Fresh profile: load site → OpenCV ready under 10 s on broadband; deny camera → correct message; allow → video + boxes.
2. Run 10 minutes with motion: Task Manager memory flat (±10 %); fps steady.
3. Trigger > 60 events (with cooldown lowered for testing): DevTools shows **exactly 50** entries in `events`; newest kept; gallery shows newest first.
4. Cooldown: continuous motion for 30 s with 10 s cooldown → 3 events max.
5. Refresh page: events, sliders, and cooldown (`lastEventAt`) persist.
6. Open app in 2 tabs, bump `DB_VERSION` in one build → other tab closes its connection (banner), upgrade succeeds, no hang.
7. Force a worker exception (dev flag) → watchdog restarts detector within ~5 s.
8. Throttle network to "Slow 3G" → loading UI + timeout/Retry works.
9. Incognito → app works; warn that the library won't persist.
10. Netlify: verify headers with `curl -I` (doc 05 §7).

## Sources
- Chrome DevTools — View and change IndexedDB data: https://developer.chrome.com/docs/devtools/storage/indexeddb
- Chrome DevTools — Application panel overview: https://developer.chrome.com/docs/devtools/application
- Chrome DevTools — Memory problems: https://developer.chrome.com/docs/devtools/memory-problems
- MDN Using IndexedDB (blocked / versionchange): https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- MDN Storage quotas and eviction: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN getUserMedia exceptions: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- MDN Worker error event: https://developer.mozilla.org/en-US/docs/Web/API/Worker/error_event
- OpenCV "Using OpenCV.js" (delete Mats): https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
