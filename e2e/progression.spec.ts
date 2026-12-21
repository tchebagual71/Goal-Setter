import { expect, test } from './fixtures';
import { coins, dismissCelebrations, expectCelebration, freshGame, quickAdd, readStore, stars, taskStatus } from './helpers';

test('progression: earn 10 stars → claim Blossom Key → shop → sail there', async ({ page }) => {
  await freshGame(page, { fast: true });
  expect(await stars(page)).toBe(0);

  // Three L tasks through the real UI: 3+1 (first today) + 3 + 3+1 (3rd-task combo star) = 11 stars.
  for (const title of ['Deep-clean the kitchen', 'Finish the tax form', 'Plan the garden beds']) {
    const id = await quickAdd(page, title, 'L');
    await expect(page.getByTestId('next-up-check')).toBeVisible();
    await page.getByTestId('next-up-check').click();
    await expect.poll(() => taskStatus(page, id)).toBe('done');
    await dismissCelebrations(page);
  }
  await expect.poll(() => stars(page)).toBeGreaterThanOrEqual(10);
  await expect(page.getByTestId('hud-stars')).toHaveAttribute('data-value', String(await stars(page)));

  // Star Tree: claim the island.
  await page.getByTestId('menu-btn').click();
  await page.getByTestId('menu-starTree').click();
  await expect(page.getByTestId('startree-panel')).toBeVisible();
  await page.getByTestId('startree-claim-island:blossom-key').click();
  await expectCelebration(page, 'unlock');
  await expect.poll(() => readStore<string[]>(page, 'progress', 's.claimedUnlocks')).toContain('island:blossom-key');
  await dismissCelebrations(page);

  // Shop: buy the cheapest affordable item and watch coins drop.
  await page.keyboard.press('Escape');
  await page.getByTestId('menu-btn').click();
  await page.getByTestId('menu-shop').click();
  await expect(page.getByTestId('shop-panel')).toBeVisible();
  const before = await coins(page);
  const buy = page.locator('[data-testid^="shop-buy-"]:not([disabled])').first();
  await expect(buy).toBeVisible();
  const itemId = ((await buy.getAttribute('data-testid')) ?? '').replace('shop-buy-', '');
  await buy.click();
  await expect.poll(() => coins(page)).toBeLessThan(before);
  await expect.poll(() => readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(itemId)}] ?? 0`)).toBeGreaterThan(0);
  await expect(page.getByTestId('hud-coins')).toHaveAttribute('data-value', String(await coins(page)));
  await dismissCelebrations(page);

  // Travel to the new island.
  await page.keyboard.press('Escape');
  await page.getByTestId('menu-btn').click();
  await page.getByTestId('menu-travel').click();
  const dest = page.getByTestId('travel-island-blossom-key');
  await expect(dest).toHaveAttribute('data-status', 'open');
  await dest.click();
  await expect(page.getByTestId('travel-overlay')).toContainText('Blossom Key');
  await expect.poll(() => readStore<string>(page, 'world', 's.currentIsland')).toBe('blossom-key');
  await expect.poll(() => readStore<boolean>(page, 'world', 's.traveling')).toBe(false);
});
