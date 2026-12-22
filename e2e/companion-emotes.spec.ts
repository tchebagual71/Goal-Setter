import { expect, test } from './fixtures';
import { dismissCelebrations, freshGame, openGame, openMenuPanel, readStore, storeCompleteTasks } from './helpers';

test('companion: five real tasks bring a little friend, who stays after a reload and can rest at home', async ({ page }) => {
  await freshGame(page, { fast: true });
  await openMenuPanel(page, 'villagerQuests');
  await page.getByRole('tab', { name: /friends/i }).click();
  const sprig = page.locator('[data-testid="companion-row"][data-companion="sprig"]');
  await expect(sprig).toHaveAttribute('data-earned', 'false');
  await page.keyboard.press('Escape');

  await storeCompleteTasks(page, ['S', 'S', 'S', 'S', 'S'], 'Little step');
  await dismissCelebrations(page);
  await openMenuPanel(page, 'villagerQuests');
  await page.getByRole('tab', { name: /friends/i }).click();
  await expect(sprig).toHaveAttribute('data-active', 'true');

  await sprig.getByRole('button', { name: /rest at home/i }).click();
  await expect(sprig).toHaveAttribute('data-active', 'false');
  await expect(sprig).toHaveAttribute('data-earned', 'true');
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
  await openGame(page, { fast: true });
  expect(await readStore<boolean>(page, 'progress', 's.companion.resting')).toBe(true);
});

test('emotes: the wheel opens with F, plays a gesture, and steps aside for everything else', async ({ page }) => {
  await freshGame(page, { fast: true });
  const wheel = page.getByTestId('emote-wheel');
  await page.keyboard.press('f');
  await expect(wheel.getByRole('button')).toHaveCount(6);
  for (const box of await Promise.all((await wheel.getByRole('button').all()).map((b) => b.boundingBox()))) {
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await wheel.getByRole('button', { name: 'Dance' }).click();
  await expect(wheel).toHaveCount(0);

  await page.keyboard.press('f');
  await expect(wheel.getByRole('button', { name: 'Wave' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(wheel).toHaveCount(0);

  // A panel closes it, and it does not open over one.
  await page.keyboard.press('f');
  await expect(wheel.getByRole('button', { name: 'Wave' })).toBeVisible();
  await page.evaluate(() => (window.__tidy as { ui: { getState: () => { openPanel: (p: string) => void } } }).ui.getState().openPanel('questLog'));
  await expect(wheel).toHaveCount(0);
  await page.keyboard.press('f');
  await expect(wheel).toHaveCount(0);
});
