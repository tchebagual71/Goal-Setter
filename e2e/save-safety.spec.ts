/**
 * The to-do list survives the ways a page really ends: closed right after a tap, killed, open twice, or in a browser
 * that will not run the save worker. The rules themselves are unit-tested (src/core/save.*.test.ts).
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { freshGame, openGame } from './helpers';

interface Hooks {
  quests: { getState: () => { addTask: (d: { title: string }) => unknown; tasks: { title: string }[] } };
  saveNow: () => Promise<void>;
  saveStats: { writes: number; viaWorker: number };
}

const add = (page: Page, title: string, save = true) =>
  page.evaluate(
    async ({ t, s }) => {
      const h = window.__tidy as unknown as Hooks;
      h.quests.getState().addTask({ title: t });
      if (s) await h.saveNow();
    },
    { t: title, s: save }
  );
const titles = (page: Page) => page.evaluate(() => (window.__tidy as unknown as Hooks).quests.getState().tasks.map((t) => t.title));
const stats = (page: Page) => page.evaluate(() => ({ ...(window.__tidy as unknown as Hooks).saveStats }));

test('saves go through the worker under the production policy, and survive a reload', async ({ page }) => {
  await freshGame(page, { fast: true });
  const before = await stats(page);
  await add(page, 'Water the plants');
  await add(page, 'Post the letter');
  const after = await stats(page);
  // In test mode every patch is also proven against a whole snapshot; a mismatch is a console error and fails here.
  expect(after.viaWorker - before.viaWorker).toBeGreaterThanOrEqual(2);
  await openGame(page, { fast: true });
  expect(await titles(page)).toEqual(expect.arrayContaining(['Water the plants', 'Post the letter']));
});

test('a task added right before the page goes away is there next time', async ({ page, context }) => {
  await freshGame(page, { fast: true });
  await add(page, 'Saved the normal way');
  // No save asked for: only what happens when the page is left can keep it.
  await add(page, 'Added at the last moment', false);
  await page.goto('about:blank');
  await openGame(page, { fast: true });
  expect(await titles(page)).toEqual(expect.arrayContaining(['Saved the normal way', 'Added at the last moment']));

  // Killed without any warning: what was saved is whole and readable.
  await add(page, 'Saved just before the crash');
  const other = await context.newPage();
  await page.close({ runBeforeUnload: false });
  await openGame(other, { fast: true });
  expect(await titles(other)).toEqual(expect.arrayContaining(['Saved the normal way', 'Added at the last moment', 'Saved just before the crash']));
});

for (const [name, block] of [
  ['the worker file cannot be loaded', (page: Page) => page.route(/save-worker-.*\.js$/, (r) => r.abort())],
  ['the browser has no workers', (page: Page) => page.addInitScript(() => void Reflect.deleteProperty(window, 'Worker'))]
] as const) {
  test.describe(name, () => {
    // Otherwise the service worker answers for the blocked file.
    test.use({ serviceWorkers: 'block' });
    test(`the game saves all the same when ${name}`, async ({ page }) => {
      await block(page);
      await openGame(page, { fast: true });
      await page.getByTestId('onboarding-skip').click();
      await add(page, 'Buy stamps');
      await add(page, 'Call the dentist');
      expect((await stats(page)).viaWorker).toBe(0);
      await openGame(page, { fast: true });
      expect(await titles(page)).toEqual(expect.arrayContaining(['Buy stamps', 'Call the dentist']));
    });
  });
}

test('two tabs: the one behind catches up, and nothing either of them saved is lost', async ({ page, context }) => {
  await freshGame(page, { fast: true });
  await add(page, 'From the first tab');
  const second = await context.newPage();
  await openGame(second, { fast: true });
  expect(await titles(second)).toContain('From the first tab');
  await add(second, 'From the second tab');
  await expect.poll(() => titles(page)).toContain('From the second tab');
  await add(page, 'From the first tab again');
  await expect.poll(() => titles(second)).toContain('From the first tab again');
  await openGame(second, { fast: true });
  expect(await titles(second)).toEqual(expect.arrayContaining(['From the first tab', 'From the second tab', 'From the first tab again']));
});
