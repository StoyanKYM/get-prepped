import { defineConfig, devices } from '@playwright/test';

/**
 * E2E smoke tests: every question type with mouse, keyboard and touch (spec sections 2 and 6).
 *
 * - desktop / mobile: run against `astro dev`, which includes draft questions, so the tests have
 *   content even before any question is published.
 * - pwa: runs against a production build (`astro preview`), because the service worker only
 *   exists there.
 */
const DEV_PORT = 4322;
const PREVIEW_PORT = 4324;
const DEV = `http://localhost:${DEV_PORT}/get-prepped/`;
const PREVIEW = `http://localhost:${PREVIEW_PORT}/get-prepped/`;

export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', testDir: 'tests/e2e', use: { ...devices['Desktop Chrome'], baseURL: DEV } },
    { name: 'mobile', testDir: 'tests/e2e', use: { ...devices['Pixel 7'], baseURL: DEV } },
    { name: 'pwa', testDir: 'tests/e2e-pwa', use: { ...devices['Desktop Chrome'], baseURL: PREVIEW } },
  ],
  webServer: [
    {
      command: `npx astro dev --port ${DEV_PORT}`,
      env: { E2E: '1' },
      url: DEV,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `npx astro build && npx astro preview --port ${PREVIEW_PORT}`,
      url: PREVIEW,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
