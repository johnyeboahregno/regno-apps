import { defineConfig, devices } from '@playwright/test';
import { APP_ENV, ISSUER, ISSUER_PORT, ORIGIN } from './tests/e2e/env.ts';

// Runs against the production build (`npm run build` first), with a fake auth.regno.ai (tests/e2e/fake-issuer.mjs).
// On a server without the browser's system libraries: eval "$(bash scripts/e2e-browser-libs.sh)" && npm run test:e2e
export default defineConfig({
  testDir: 'tests/e2e',
  // One fake issuer with one "deny the next sign-in" switch: run the tests one at a time.
  workers: 1,
  use: { baseURL: ORIGIN },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } }
  ],
  webServer: [
    {
      command: 'node tests/e2e/fake-issuer.mjs',
      url: `${ISSUER}/healthz`,
      env: { ISSUER_PORT: String(ISSUER_PORT), APP_ORIGIN: ORIGIN },
      reuseExistingServer: false
    },
    { command: 'node build', url: `${ORIGIN}/healthz`, env: APP_ENV, reuseExistingServer: false }
  ]
});
