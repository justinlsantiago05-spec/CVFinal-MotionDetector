// Example 03 (worker side) — the project's opencv.js bootstrap in a CLASSIC worker:
//   A (self-hosted) → on failure B (CDN), readiness with timeout, `Module.then` trap removed,
//   frames arrive as transferred ArrayBuffers, one reply per message (always reply).
// In the real app A = '/vendor/opencv-4.13.0/opencv.js' and B = the pinned jsDelivr URL.
// Here the page passes them as ?a=…&b=… so the test can simulate a missing/HTML-rewritten A.
const params = new URLSearchParams(self.location.search);
const OPENCV_SELF = params.get('a') || '/vendor/opencv-4.13.0/opencv.js';
const OPENCV_CDN = params.get('b') || 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js';

let source = 'self', loadError = null;
try { importScripts(OPENCV_SELF); }                 // 404 or non-JS MIME (e.g. text/html from an SPA rewrite) → NetworkError; JS-typed garbage → SyntaxError
catch (e) { loadError = `${e.name}: ${e.message}`; source = 'cdn'; importScripts(OPENCV_CDN); }

function cvReady(ms = 30000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('OpenCV.js init timeout')), ms);
    const done = (c) => {
      clearTimeout(t);
      if (typeof c.then === 'function') delete c.then;  // legacy Module.then would make resolve() loop forever
      self.cv = c; resolve(c);
    };
    const c = self.cv;
    if (!c) return reject(new Error('cv global missing'));
    if (c instanceof Promise) return c.then(done, reject);
    if (c.Mat) return done(c);
    c.onRuntimeInitialized = () => done(c);
  });
}

let W = 0, H = 0, src = null, gray = null;
cvReady()
  .then(() => postMessage({ type: 'ready', source, loadError }))
  .catch(err => postMessage({ type: 'error', fatal: true, stage: 'load', source, message: String(err) }));

onmessage = ({ data }) => {
  try {
    if (data.type === 'init') {
      W = data.w; H = data.h;
      src?.delete(); gray?.delete();
      src = new cv.Mat(H, W, cv.CV_8UC4); gray = new cv.Mat();         // allocate once
      postMessage({ type: 'inited' });
    } else if (data.type === 'frame') {
      src.data.set(new Uint8ClampedArray(data.buffer));                // copy the transferred pixels into the Wasm heap
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
      postMessage({ type: 'result', nonZero: cv.countNonZero(gray), received: data.buffer.byteLength });
    } else if (data.type === 'stop') {
      src?.delete(); gray?.delete(); src = gray = null;
      postMessage({ type: 'stopped', deleted: true });
    }
  } catch (err) {
    postMessage({ type: 'error', fatal: false, stage: data.type, message: String(err) });   // ALWAYS reply
  }
};
