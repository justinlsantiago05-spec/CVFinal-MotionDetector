// Shared fixtures for all specs.
//  * `egress`: every request to a non-localhost host is intercepted. Only the pinned jsDelivr opencv URL may be
//    answered (from the local vendored file) and only when a test opts in with `allowCdn`. Any other external
//    request is aborted and FAILS the test at the end (zero-egress guard).
//  * `qaPages`: serves harness pages under /__qa/* from memory so no file is added to public/.
import { test as base, expect } from 'playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
export const FIX = path.join(ROOT, 'tests/fixtures');
export const CDN = 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js';
export const VENDOR_PATH = path.join(ROOT, 'public/vendor/opencv-4.12.0/opencv.js');
export const VENDOR_URL_GLOB = '**/vendor/opencv-4.12.0/opencv.js';

export const test = base.extend({
  /** Install on a context with `egress.install(ctx, {allowCdn})`; violations are asserted after the test body. */
  egress: async ({}, use) => {
    const log = { cdn: 0, violations: [], allowCdn: false };
    const api = {
      log,
      /** @param {import('playwright').BrowserContext} ctx */
      async install(ctx, { allowCdn = false } = {}) {
        log.allowCdn = allowCdn;
        await ctx.route((u) => !['localhost', '127.0.0.1'].includes(u.hostname) && /^https?:|^wss?:/.test(u.protocol), async (route) => {
          const url = route.request().url();
          if (allowCdn && url === CDN) { log.cdn++; return route.fulfill({ path: VENDOR_PATH, contentType: 'text/javascript' }); }
          log.violations.push(url);
          return route.abort();
        });
      },
    };
    await use(api);
    expect(log.violations, 'network egress: requests to hosts other than localhost (only the routed jsDelivr URL is allowed, and only when the test opts in)').toEqual([]);
  },
});
export { expect };

/** Serve QA-only pages and fixture files from /__qa/ (no files are added to public/). */
export async function mountQa(ctx, pages) {
  await ctx.route('**/__qa/**', (route) => {
    const name = new URL(route.request().url()).pathname.replace('/__qa/', '');
    if (name in pages) {
      const p = pages[name];
      return route.fulfill({ contentType: name.endsWith('.html') ? 'text/html' : 'text/javascript', body: typeof p === 'function' ? p() : p });
    }
    if (['scene.mjs', 'room-empty.jpg', 'room-person.jpg'].includes(name)) {
      return route.fulfill({ path: path.join(FIX, name), contentType: name.endsWith('.jpg') ? 'image/jpeg' : 'text/javascript' });
    }
    return route.fulfill({ status: 404, body: 'no such qa page' });
  });
}
