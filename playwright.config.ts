/**
 * Runs against a production build in dist/, served with the headers of vercel.json (scripts/serve-dist.mjs).
 * On CI a failed test is retried once and an HTML report is written; locally a flaky test should hurt.
 */
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  // The performance harness has its own config (e2e/perf.config.ts, `npm run perf`).
  testIgnore: ['perf/**'],
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    screenshot: CI ? 'only-on-failure' : 'off',
    launchOptions: {
      ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    }
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } }
  ],
  webServer: {
    command: `node scripts/serve-dist.mjs --port ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 60_000
  }
});
