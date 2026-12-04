import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests. Uses the locally installed Microsoft Edge (`channel: 'msedge'`), so no browser
 * download is needed. Run with `npm run e2e`.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5180',
    channel: 'msedge',
    viewport: { width: 1600, height: 1000 },
  },
  webServer: {
    command: 'npm run dev -- --port 5180 --strictPort',
    url: 'http://localhost:5180',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
