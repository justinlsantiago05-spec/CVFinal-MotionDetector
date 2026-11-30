// Tiny static server used to run the knowledge/ examples locally (localhost = secure context).
// Features used by the examples:
//   - correct MIME types (.wasm → application/wasm, .js/.mjs → text/javascript)
//   - ?ct=<type>        override Content-Type (to demonstrate MIME errors)
//   - ?csp=<policy>     send a Content-Security-Policy header (URL-encoded)
//   - /__opencv.js      serves the opencv.js file given by OPENCV_JS (or the vendored copy)
//   - headersFile       apply Netlify-style `_headers` rules (path patterns with *)
// Usage (CLI): node knowledge/_tools/serve.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..', '..');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.y4m': 'video/x-yuv4mpeg', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain',
};

/** Parse a Netlify `_headers` file into [{pattern, headers:{}}]. */
export function parseHeadersFile(text) {
  const rules = []; let cur = null;
  for (const raw of text.split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) { cur = { pattern: raw.trim(), headers: {} }; rules.push(cur); continue; }
    const i = raw.indexOf(':'); if (!cur || i < 0) continue;
    cur.headers[raw.slice(0, i).trim()] = raw.slice(i + 1).trim();
  }
  return rules;
}
/** `*` matches any characters (Netlify splat semantics for this simple use). */
export function matchPattern(pattern, urlPath) {
  const re = new RegExp('^' + pattern.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  return re.test(urlPath);
}
export function headersFor(rules, urlPath) {
  const out = {};
  for (const r of rules) if (matchPattern(r.pattern, urlPath)) Object.assign(out, r.headers);
  return out;
}

export function startServer({ root = REPO_ROOT, port = 0, opencvPath = process.env.OPENCV_JS, headersFile } = {}) {
  const rules = headersFile ? parseHeadersFile(fs.readFileSync(headersFile, 'utf8')) : [];
  const vendored = path.join(REPO_ROOT, 'public/vendor/opencv-4.13.0/opencv.js');
  const cvPath = opencvPath || (fs.existsSync(vendored) ? vendored : null);
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    let file;
    if (u.pathname === '/__opencv.js') file = cvPath;
    else file = path.join(root, decodeURIComponent(u.pathname));
    if (file && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file || !file.startsWith(path.resolve(root)) && file !== cvPath || !fs.existsSync(file)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found');
    }
    const headers = { 'Content-Type': u.searchParams.get('ct') || MIME[path.extname(file)] || 'application/octet-stream',
                      'Cache-Control': 'no-store', ...headersFor(rules, u.pathname) };
    if (u.searchParams.get('csp')) headers['Content-Security-Policy'] = u.searchParams.get('csp');
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => {
    resolve({ url: `http://localhost:${server.address().port}`, close: () => new Promise(r => server.close(r)), cvPath });
  }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // node serve.mjs [port] [--root <dir>] [--headers <_headers file>]
  const a = process.argv.slice(2), opt = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : undefined);
  const s = await startServer({ port: Number(a[0] && !a[0].startsWith('--') ? a[0] : 8080),
                                root: opt('--root') ? path.resolve(opt('--root')) : REPO_ROOT, headersFile: opt('--headers') });
  console.log(`Serving ${opt('--root') ?? REPO_ROOT} at ${s.url}  (opencv: ${s.cvPath ?? 'not found — set OPENCV_JS'})`);
}
