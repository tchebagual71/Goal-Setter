/**
 * Isolated Playwright config for iterating while other tooling uses the default preview server:
 * serves a private build (E2E_DIST) on its own port. `npx playwright test` uses ../playwright.config.ts.
 *   npx vite build --outDir /tmp/dist-e2e && E2E_DIST=/tmp/dist-e2e npx playwright test -c e2e/local.config.ts
 */
import { defineConfig } from '@playwright/test';
import base from '../playwright.config';

const PORT = Number(process.env.E2E_PORT ?? 4199);
const DIST = process.env.E2E_DIST ?? 'dist';

export default defineConfig({
  ...base,
  testDir: '.',
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort --outDir ${DIST}`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 60_000
  }
});
