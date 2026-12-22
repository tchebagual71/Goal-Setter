/** The production shell: security headers, offline start, and test hooks that cannot reach a real island. */
import { expect, test } from './fixtures';
import { freshGame, storeCompleteTasks } from './helpers';

test('the page runs under the strict policy of vercel.json, with every asset cached the right way', async ({ page, request }) => {
  const broken: string[] = [];
  await page.exposeFunction('reportViolation', (v: string) => void broken.push(v));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      void (window as unknown as { reportViolation: (v: string) => void }).reportViolation(`${e.violatedDirective}: ${e.blockedURI}`);
    });
  });
  await freshGame(page, { fast: true });
  await storeCompleteTasks(page, ['S']);
  await expect(page.getByTestId('celebration')).toBeVisible();
  expect(broken).toEqual([]);

  const html = await request.get('/');
  const csp = html.headers()['content-security-policy']!;
  expect(csp).toContain("default-src 'none'");
  expect(csp).not.toMatch(/unsafe|https?:|\*/);
  for (const path of ['/', '/index.html', '/sw.js', '/sw-notify.js', '/manifest.webmanifest']) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(res.headers()['cache-control'], path).toBe('no-cache');
  }
  const asset = /assets\/[^"]+\.js/.exec(await html.text())![0];
  expect((await request.get(`/${asset}`)).headers()['cache-control']).toContain('immutable');
});

test('after the first visit the game starts offline, panels included', async ({ page, context }) => {
  await freshGame(page, { fast: true });
  // Active means installed, and installing means that everything has been precached.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.ui-root')).toBeVisible();
  await page.getByTestId('menu-btn').click();
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('settings-panel')).toBeVisible();
  await context.setOffline(false);
});

test('test hooks exist only with ?e2e, and what happens there stays out of the real save', async ({ page }) => {
  await freshGame(page, { fast: true });
  await page.evaluate(async () => {
    const t = window.__tidy as { quests: { getState: () => { addTask: (d: { title: string }) => unknown } }; saveNow: () => Promise<void> };
    t.quests.getState().addTask({ title: 'Only in the test island' });
    await t.saveNow();
  });

  await page.goto('/');
  // The real save is untouched: a new player is greeted, and there is nothing to hook into.
  await expect(page.getByTestId('onboarding')).toBeVisible();
  expect(await page.evaluate(() => typeof window.__tidy)).toBe('undefined');
  const names = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).sort());
  expect(names).toEqual(['tidy-isles', 'tidy-isles--e2e']);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /e2e/.test(k) && !k.endsWith('-journal--e2e')))).toEqual([]);

  await page.goto('/?e2e');
  await page.waitForFunction(() => Boolean(window.__tidy));
  await expect.poll(() => page.evaluate(() => (window.__tidy as { exportSaveJson: () => string }).exportSaveJson())).toContain('Only in the test island');
});
