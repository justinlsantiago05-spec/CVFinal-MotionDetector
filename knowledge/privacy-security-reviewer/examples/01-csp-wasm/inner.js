// Loaded by inner.html under the CSP given in its URL (?csp=…). Reports back to the parent page.
// mode=wasm   → compile a tiny hand-written module (add) — tests 'wasm-unsafe-eval'
// mode=opencv → load opencv.js and run a real cv call — tests whether Embind glue needs 'unsafe-eval'
const mode = new URLSearchParams(location.search).get('mode');
const report = (r) => parent.postMessage({ mode, label: new URLSearchParams(location.search).get('label'), ...r }, '*');
const violations = [];
document.addEventListener('securitypolicyviolation', (e) => violations.push(`${e.violatedDirective} ${e.blockedURI}`));

if (mode === 'wasm') {
  const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 7, 1, 96, 2, 127, 127, 1, 127, 3, 2, 1, 0, 7, 7, 1, 3, 97, 100, 100, 0, 0,
                                10, 9, 1, 7, 0, 32, 0, 32, 1, 106, 11]);
  WebAssembly.instantiate(bytes, {})
    .then(({ instance }) => report({ ok: true, result: instance.exports.add(2, 3), violations }))
    .catch((e) => setTimeout(() => report({ ok: false, error: `${e.name}: ${e.message.slice(0, 90)}`, violations }), 50));
} else if (mode === 'opencv') {
  const s = document.createElement('script');
  s.src = '/__opencv.js';
  s.onload = () => {
    const timer = setTimeout(() => report({ ok: false, error: 'opencv init timeout (blocked?)', violations }), 15000);
    const go = (c) => {
      clearTimeout(timer);
      try { const m = new c.Mat(4, 4, c.CV_8UC1, new c.Scalar(7)); const n = c.countNonZero(m); m.delete(); report({ ok: true, result: n, violations }); }
      catch (e) { report({ ok: false, error: String(e).slice(0, 120), violations }); }
    };
    try {
      const c = window.cv;                       // undefined if the glue threw (e.g. EvalError under CSP)
      if (!c) throw new Error('cv undefined (glue failed to evaluate)');
      if (c.Mat) go(c); else c.onRuntimeInitialized = () => go(c);
    } catch (e) { clearTimeout(timer); setTimeout(() => report({ ok: false, error: String(e).slice(0, 120), violations }), 50); }
  };
  s.onerror = () => report({ ok: false, error: 'script blocked/failed', violations });
  document.head.append(s);
}
