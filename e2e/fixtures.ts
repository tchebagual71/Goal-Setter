/** Test fixture: every spec fails on uncaught page errors or console errors. */
import { test as base, expect } from '@playwright/test';

/** Console noise from the headless software-GL environment, not from the game. */
const IGNORED = [/GPU stall due to ReadPixels/i, /WebGL.*(performance|warning)/i, /AudioContext was not allowed to start/i];

export const test = base.extend<{ errorWatch: void }>({
  errorWatch: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() !== 'error') return;
        const text = m.text();
        if (!IGNORED.some((r) => r.test(text))) errors.push(`console.error: ${text}`);
      });
      await use();
      expect(errors, 'page errors / console errors').toEqual([]);
    },
    { auto: true }
  ]
});

export { expect };
