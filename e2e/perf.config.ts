/**
 * The performance harness (e2e/perf/perf.spec.ts): one phone-sized Chromium, one worker, no retries, a private
 * server. It measures the build in PERF_DIST (default dist/) and is kept out of the ordinary e2e run.
 *   npm run build && npm run perf        (also perf:full and perf:soak, see perf.spec.ts)
 */
import { defineConfig, devices } from '@playwright/test';
import base from '../playwright.config';

const PORT = Number(process.env.PERF_PORT ?? 4425);
const DIST = process.env.PERF_DIST ?? 'dist';

export default defineConfig({
  ...base,
  testDir: './perf',
  globalSetup: './perf/start.ts',
  testIgnore: [],
  retries: 0,
  timeout: 600_000,
  reporter: [['list']],
  use: { ...base.use, baseURL: `http://localhost:${PORT}`, trace: 'off', screenshot: 'off' },
  projects: [{ name: 'perf', use: { ...devices['Pixel 7'] } }],
  webServer: {
    command: `node ../scripts/serve-dist.mjs --port ${PORT} --dir ${DIST}`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 60_000
  }
});
