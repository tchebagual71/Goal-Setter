import { expect, test } from './fixtures';
import { getItem } from '../src/content';
import { dismissCelebrations, findPlaceableCell, freshGame, goHome, HOME_ROOM_0, openMenuPanel, readStore, storeCompleteTasks } from './helpers';

const SLOT_TAB: Record<string, string> = { hat: 'Hats', top: 'Tops', bottom: 'Bottoms', shoes: 'Shoes', accessory: 'Accessories' };

test('decorate: starter furniture waits for the home, then goes inside it', async ({ page }) => {
  await freshGame(page, { fast: true });

  // Before the home is built: the bag explains it, and indoor pieces answer with a friendly nudge.
  await openMenuPanel(page, 'decorate');
  await expect(page.getByTestId('inventory-panel')).toBeVisible();
  await expect(page.getByTestId('inventory-home-note')).toBeVisible();
  const indoor = page.locator('[data-testid^="inventory-item-"][data-place="indoor"]').first();
  const itemId = ((await indoor.getAttribute('data-testid')) ?? '').replace('inventory-item-', '');
  expect(getItem(itemId)?.category).toBe('furniture');
  await indoor.click();
  await expect(page.getByTestId('decorate-toolbar')).toHaveCount(0);
  await expect(page.locator('.ui-toast, [data-testid="toast"]').filter({ hasText: 'belongs indoors' }).first()).toBeVisible();
  await page.keyboard.press('Escape');

  // Ten real tasks finish the cottage.
  await storeCompleteTasks(page, ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'], 'Chore');
  expect(await dismissCelebrations(page, 300)).toContain('home');
  await goHome(page);

  await openMenuPanel(page, 'decorate');
  await expect(page.getByTestId('inventory-home-note')).toHaveCount(0);
  const countBefore = await readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(itemId)}] ?? 0`);
  await page.getByTestId(`inventory-item-${itemId}`).click();
  await expect(page.getByTestId('decorate-toolbar')).toBeVisible();
  await findPlaceableCell(page, HOME_ROOM_0);
  await page.getByTestId('decorate-rotate').click();
  await page.getByTestId('decorate-place').click();

  await expect.poll(() => readStore<number>(page, 'progress', `s.placed.filter((p) => p.itemId === ${JSON.stringify(itemId)}).length`)).toBe(1);
  const placed = await readStore<{ islandId: string; x: number; z: number; rot: number }>(page, 'progress', 's.placed[0]');
  expect(placed.islandId).toBe('home');
  expect(placed.rot).not.toBe(0);
  expect(placed.x).toBeGreaterThanOrEqual(HOME_ROOM_0.minX);
  expect(placed.x).toBeLessThanOrEqual(HOME_ROOM_0.maxX);
  expect(placed.z).toBeGreaterThanOrEqual(HOME_ROOM_0.minZ);
  expect(placed.z).toBeLessThanOrEqual(HOME_ROOM_0.maxZ);
  expect(await readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(itemId)}] ?? 0`)).toBe(countBefore - 1);

  await page.getByTestId('decorate-done').click();
  await expect(page.getByTestId('decorate-toolbar')).toHaveCount(0);
  await expect(page.getByTestId('hud-coins')).toBeVisible();
});

test('decorate: a garden piece is placed out on the island', async ({ page }) => {
  await freshGame(page, { fast: true });

  await openMenuPanel(page, 'decorate');
  const pick = page.locator('[data-testid^="inventory-item-"]:not([data-place="indoor"])').first();
  const itemId = ((await pick.getAttribute('data-testid')) ?? '').replace('inventory-item-', '');
  expect(['plant', 'outdoor', 'wall']).toContain(getItem(itemId)?.category);
  await pick.click();
  await expect(page.getByTestId('decorate-toolbar')).toBeVisible();
  await expect(page.getByTestId('home-style-btn')).toHaveCount(0);

  const area = await page.evaluate(() => (window.__tidy as { islandLayout: (id: string) => { decorArea: { minX: number; maxX: number; minZ: number; maxZ: number } } }).islandLayout('sprout-cove').decorArea);
  await findPlaceableCell(page, area);
  await page.getByTestId('decorate-place').click();

  await expect.poll(() => readStore<number>(page, 'progress', 's.placed.length')).toBe(1);
  const placed = await readStore<{ itemId: string; islandId: string; x: number; z: number }>(page, 'progress', 's.placed[0]');
  expect(placed.itemId).toBe(itemId);
  expect(placed.islandId).toBe('sprout-cove');
  expect(placed.x).toBeGreaterThanOrEqual(area.minX);
  expect(placed.x).toBeLessThanOrEqual(area.maxX);
  expect(placed.z).toBeGreaterThanOrEqual(area.minZ);
  expect(placed.z).toBeLessThanOrEqual(area.maxZ);
  await page.getByTestId('decorate-done').click();
  await expect(page.getByTestId('decorate-toolbar')).toHaveCount(0);
});

test('wardrobe: buy an outfit piece and wear it', async ({ page }) => {
  await freshGame(page, { fast: true });
  await storeCompleteTasks(page, ['L', 'L', 'M'], 'Errand');
  await dismissCelebrations(page, 300);

  await openMenuPanel(page, 'shop');
  await page.getByRole('tab', { name: 'Outfits' }).click();
  const buy = page.locator('[data-testid^="shop-buy-outfit_"]:not([disabled])').first();
  const itemId = ((await buy.getAttribute('data-testid')) ?? '').replace('shop-buy-', '');
  await buy.click();
  await expect.poll(() => readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(itemId)}] ?? 0`)).toBe(1);
  await dismissCelebrations(page, 300);
  await page.keyboard.press('Escape');

  const slot = getItem(itemId)?.outfit?.slot;
  expect(slot).toBeTruthy();
  await openMenuPanel(page, 'wardrobe');
  await expect(page.getByTestId('wardrobe-panel')).toBeVisible();
  await page.getByRole('tab', { name: SLOT_TAB[slot!] }).click();
  const tile = page.getByTestId(`wardrobe-item-${itemId}`);
  await expect(tile).toHaveAttribute('aria-pressed', 'false');
  await tile.click();
  await expect(tile).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => readStore<string | null>(page, 'avatar', `s.equipped[${JSON.stringify(slot)}]`)).toBe(itemId);
});
