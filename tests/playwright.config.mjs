// Playwright Test config (owner: qa-test-engineer). Uses the pre-installed Playwright + Chromium
// (never run `playwright install`). Serves public/ on http://localhost:4173 (a secure context).
// Run from the repo root:  tests/node_modules/.bin/playwright test -c tests/playwright.config.mjs
//   (or: cd tests && npx playwright test)
import { defineConfig } from 'playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PORT = Number(process.env.QA_PORT || 4173);

export default defineConfig({
  testDir: HERE,
  testMatch: /.*\.spec\.mjs/,
  testIgnore: process.env.SOAK ? [] : /soak\.spec/,   // the 10-minute soak only runs with SOAK=1
  outputDir: path.join(HERE, 'test-results'),
  globalSetup: path.join(HERE, 'helpers/global-setup.mjs'),
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: Number(process.env.QA_WORKERS || 2),
  retries: 0,                                   // a flaky test is a bug to fix, not to retry
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',                               // `--trace off` by default; turn on only when debugging
    video: 'off',
    screenshot: 'off',
    permissions: ['camera'],
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-video-capture=${path.join(HERE, 'fixtures/motion.y4m')}`,
      ],
    },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: `node knowledge/_tools/serve.mjs ${PORT} --root ${process.env.QA_ROOT || 'public'}`,
    cwd: ROOT,
    url: `http://localhost:${PORT}/index.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
});
