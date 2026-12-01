# How it works: final page copy and Resources outline

> Owner: Wren. For `frontend-engineer`: render the "How it works" block as `public/how-it-works.html` inside `.page` (one `<h1>`, `<h2>` per section, no jargon in headings). Reviewers: `privacy-security-reviewer` (the Privacy section), Sable (layout).
> Page title: "How it works · Motion Detector". Use the exact text between the markers.

<!-- PAGE COPY START -->

# How it works

Motion Detector watches your webcam and saves a snapshot when something moves. It all happens inside this browser tab. Here is what is going on, in plain words.

## Spotting movement

Computer vision means teaching a computer to make sense of pictures. This app uses OpenCV, a well-known computer vision toolkit, to look at your camera about twelve times a second.

First, it learns what your scene normally looks like. That is the "learning the scene" moment when you start. Then, for every new picture, it compares what it sees with what it has learned. Anything that changed is marked as movement.

Real rooms are messy, so the app cleans up the result. It ignores tiny speckles from camera noise and fills small gaps. What is left is grouped into shapes, and each shape gets a box drawn around it. The **Minimum size** slider decides how big a shape must be to count. The **Sensitivity** slider decides how much a pixel must change before it counts as movement.

When the boxes cover enough of the picture for a few frames in a row, the app calls it motion and saves an event. A short pause of 10 seconds between saves keeps one long movement from filling your library.

## Fast, and never frozen

OpenCV was originally written for desktop programs. Your browser can run it thanks to WebAssembly, a format that lets heavy code run at close to native speed. Without it, checking every picture would be too slow.

The work also happens in a background worker, a separate helper that runs next to the page. The page only shows the video and handles your clicks, so sliders and buttons stay smooth while the detector thinks.

## Where your events live

Each event holds three images: the original snapshot, a copy with boxes drawn on it, and a small thumbnail. It also has a time and a name you can change. They are stored in your browser's own database, called IndexedDB. It lives on this device, and it survives refreshing the page and closing the tab, unless your browser clears site data to free space.

The app keeps the newest 50 events. When number 51 arrives, the oldest one is removed. You can delete any event yourself, and "Reset app data" in the Detector status sheet wipes every event and setting from this browser at once. Files you downloaded are not affected.

## Your privacy

Your video never leaves your device. The snapshots saved with each event stay in this browser too. There is no server that receives it, no account, and no analytics. The camera runs only after you press **Start camera**, and it has no microphone access. Your browser shows a camera indicator while it is on. The indicator stays on while this tab is in the background, and turns off when you press **Stop camera** or leave the page.

One honest detail: the detector's engine file is large. It is normally served from this same site. If that fails, the page downloads a copy of the same engine version from jsDelivr, a public file host, as a backup. That download tells jsDelivr your IP address and browser type, as any web download does. Your video, pictures and events are never sent.

Private windows are different: your browser keeps events only while the window is open.

<!-- PAGE COPY END -->

---

## Word count check
Page copy is about 520 words (target 400 to 600). Reading level: plain, short sentences. Terms used on purpose: OpenCV, WebAssembly, IndexedDB and "worker" are allowed on this page because it exists to explain them. The detector page itself stays jargon-free.

## Resources page outline (`public/resources.html`)

Headings only; `frontend-engineer` fills in the URLs. Each entry is a link with a one-line plain description, in a `ul.link-list`. Page title "Resources". Intro line: "Where to learn more about the pieces behind this app."

1. **Official docs**
   - **OpenCV.js**: OpenCV.js tutorials (docs.opencv.org 4.13.0); the opencv.js build used here
   - **WebAssembly**: MDN WebAssembly guide
   - **Web Workers**: MDN Web Workers API
   - **IndexedDB**: MDN IndexedDB API
   - **Camera**: MDN getUserMedia and Media Capture
   - **Apple HIG**: Human Interface Guidelines (Onboarding, Privacy, Alerts, Sliders, Accessibility)
   - **Netlify**: Netlify docs (static hosting, headers)
   - **Testing**: Playwright docs and Chrome DevTools (Application panel, IndexedDB)
2. **Project**
   - **GitHub repo**: source code
   - **Research guide**: `docs/README.md` and `docs/01` to `docs/06` in the repo
3. **Privacy** (one line, no link needed): "Video never leaves this device. See How it works."

Link rules: external links open in the same tab unless the page is the app itself; show the host name in the link text or after it; each link has a descriptive name (not "click here"); targets are at least 44 px tall. Add `rel="noopener"` if any link opens a new tab.
