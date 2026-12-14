import { defineConfig, devices } from '@playwright/test';

// Runs against the production build (`npm run build` first). On a server without the browser's system libraries:
//   eval "$(bash scripts/e2e-browser-libs.sh)" && npm run test:e2e
const PORT = 4183;

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } }
  ],
  webServer: {
    command: 'node build',
    url: `http://127.0.0.1:${PORT}/`,
    env: { HOST: '127.0.0.1', PORT: String(PORT) },
    reuseExistingServer: false
  }
});
