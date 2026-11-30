// Example 02 — static egress scan: find every place code could send data off the device.
// Flags network APIs (fetch, XMLHttpRequest, sendBeacon, WebSocket, EventSource, RTCPeerConnection),
// and any absolute http(s)/ws(s) URL that is not on the allowlist (only the pinned opencv CDN fallback).
// Comments are stripped first. This complements the runtime audit (qa-test-engineer example 03):
// static scan = what the code COULD do; runtime audit = what it DID in a session.
// Run: node knowledge/privacy-security-reviewer/examples/02-static-egress-scan.mjs [dir]   (default: public/)
// With no public/ yet, it self-tests on fixtures/clean (must pass) and fixtures/leaky (must fail).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const ALLOWED_URLS = ['https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js'];
const API_PATTERNS = [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bsendBeacon\s*\(/, /\bnew\s+WebSocket\b/, /\bnew\s+EventSource\b/, /\bRTCPeerConnection\b/];
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/<!--[\s\S]*?-->/g, '');

export function scan(dir) {
  const findings = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return e.name === 'vendor' ? null : walk(p);          // vendored opencv.js is third-party, reviewed separately
    if (!/\.(m?js|html)$/.test(e.name)) return;
    stripComments(fs.readFileSync(p, 'utf8')).split('\n').forEach((line, i) => {
      for (const re of API_PATTERNS) if (re.test(line)) findings.push(`${p}:${i + 1}  network API ${re.source}`);
      for (const url of line.match(/\b(?:https?|wss?):\/\/[^\s'"`)]+/g) ?? [])
        if (!ALLOWED_URLS.includes(url)) findings.push(`${p}:${i + 1}  external URL ${url}`);
    });
  });
  walk(dir);
  return findings;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] ?? (fs.existsSync('public') ? 'public' : null);
if (target) {
  const f = scan(target);
  f.forEach(x => console.log(x));
  console.log(f.length ? `FAIL: ${f.length} finding(s) — each needs a privacy review` : 'PASS: no egress paths found');
  process.exit(f.length ? 1 : 0);
} else {
  const clean = scan(path.join(here, 'fixtures/clean'));
  const leaky = scan(path.join(here, 'fixtures/leaky'));
  assert.deepEqual(clean, [], 'clean fixture must have no findings');
  assert.ok(leaky.length >= 6, 'every leak in the leaky fixture must be found');
  for (const kind of ['sendBeacon', 'fetch', 'WebSocket', 'RTCPeerConnection', 'cdn.example.com']) assert.ok(leaky.some(l => l.includes(kind)), kind);
  leaky.forEach(x => console.log('  found:', path.relative(here, x.split('  ')[0]), x.split('  ')[1]));
  console.log(`PASS 02-static-egress-scan (clean: 0 findings, leaky: ${leaky.length} findings)`);
}
