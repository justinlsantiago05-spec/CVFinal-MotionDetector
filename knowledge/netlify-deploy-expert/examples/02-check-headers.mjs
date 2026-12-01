// Example 02 — pre-deploy check of the header rules and config, without deploying anything.
// Parses public/_headers (same format Netlify uses), resolves the headers each important path would get,
// and asserts the policy: immutable only on /vendor/*, application/wasm on .wasm, security headers everywhere,
// and NO catch-all rewrite in netlify.toml / _redirects.
// Run: node knowledge/netlify-deploy-expert/examples/02-check-headers.mjs [path/to/site]
// Source: https://docs.netlify.com/manage/routing/headers/  (syntax, wildcards, publish-dir location)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHeadersFile, headersFor } from '../../_tools/serve.mjs';

const site = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), 'example-site'));
const headersPath = path.join(site, 'public', '_headers');
assert.ok(fs.existsSync(headersPath), '_headers must be inside the publish directory (public/)');
const rules = parseHeadersFile(fs.readFileSync(headersPath, 'utf8'));

const h = (p) => Object.fromEntries(Object.entries(headersFor(rules, p)).map(([k, v]) => [k.toLowerCase(), v]));
const paths = ['/', '/index.html', '/js/main.js', '/js/cv-worker.js', '/vendor/opencv-4.12.0/opencv.js', '/vendor/opencv-4.12.0/opencv_js.wasm'];
const table = Object.fromEntries(paths.map(p => [p, h(p)]));

for (const p of paths) {
  assert.equal(table[p]['x-content-type-options'], 'nosniff', p);
  assert.match(table[p]['permissions-policy'], /camera=\(self\)/, p);
  assert.match(table[p]['permissions-policy'], /microphone=\(\)/, p);
  assert.equal(table[p]['referrer-policy'], 'no-referrer', p);
  assert.equal(table[p]['x-frame-options'], 'DENY', p);
}
assert.equal(table['/vendor/opencv-4.12.0/opencv.js']['cache-control'], 'public, max-age=31536000, immutable');
// The CSP is enforced (P5-N2). A Report-Only header would replace enforcement in practice, so it must be absent.
const csp = table['/']['content-security-policy'];
assert.ok(csp, 'an enforcing Content-Security-Policy is set');
assert.equal(table['/']['content-security-policy-report-only'], undefined, 'no Report-Only CSP alongside the enforcing one');
assert.match(csp, /base-uri 'none'/, 'base-uri none');
assert.match(csp, /form-action 'none'/, 'form-action none');
for (const needed of ["'wasm-unsafe-eval'", "'unsafe-eval'", 'https://cdn.jsdelivr.net']) assert.ok(csp.includes(needed), `script-src needs ${needed}`);
assert.match(csp, /connect-src[^;]*\bdata:/, 'single-file opencv.js fetches a data: URL');
// App files set an explicit revalidation policy (matches Netlify's default), and are never immutable.
for (const p of ['/', '/index.html', '/js/main.js', '/js/cv-worker.js']) {
  assert.equal(table[p]['cache-control'], 'public, max-age=0, must-revalidate', `${p} must revalidate`);
  assert.doesNotMatch(table[p]['cache-control'], /immutable/, `${p} must not be immutable`);
}
assert.equal(table['/vendor/opencv-4.12.0/opencv_js.wasm']['content-type'], 'application/wasm');

const toml = fs.readFileSync(path.join(site, 'netlify.toml'), 'utf8');
assert.match(toml, /^\s*publish\s*=\s*"public"/m);
assert.doesNotMatch(toml.replace(/#.*$/gm, ''), /\[\[redirects\]\]/, 'no redirects/rewrites needed');
const redirects = path.join(site, 'public', '_redirects');
assert.ok(!fs.existsSync(redirects) || !/^\/\*\s+\/index\.html\s+200/m.test(fs.readFileSync(redirects, 'utf8')), 'no SPA catch-all');
assert.doesNotMatch(toml.replace(/#.*$/gm, ''), /^\s*command\s*=/m, 'pure static: no build command');

console.log(JSON.stringify(table, null, 1));
console.log('PASS 02-check-headers');
