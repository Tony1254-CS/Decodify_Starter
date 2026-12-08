import { defineConfig } from '@playwright/test';

/**
 * End-to-end smoke tests.
 *
 * Run once with `npx playwright install chromium`, then `npm run test:e2e`.
 * These tests are intentionally shallow: they prove the game boots, the
 * canvas is present, and a level can be started. Extend them as you go.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  fullyParallel: false,
  use: {
    baseURL: 'http://127.0.0.1:4317',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4317 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4317',
    timeout: 180_000,
    reuseExistingServer: false,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
