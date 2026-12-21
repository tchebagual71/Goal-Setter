import { expect, test } from './fixtures';
import { getItem } from '../src/content';
import { dismissCelebrations, freshGame, openMenuPanel, readStore, storeCompleteTasks } from './helpers';

const SLOT_TAB: Record<string, string> = { hat: 'Hats', top: 'Tops', bottom: 'Bottoms', shoes: 'Shoes', accessory: 'Accessories' };

test('decorate: place a starter item inside the decor area', async ({ page }) => {
  await freshGame(page, { fast: true });

  await openMenuPanel(page, 'decorate');
  await expect(page.getByTestId('inventory-panel')).toBeVisible();
  const pick = page.locator('[data-testid^="inventory-item-"]').first();
  const itemId = ((await pick.getAttribute('data-testid')) ?? '').replace('inventory-item-', '');
  const countBefore = await readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(itemId)}] ?? 0`);
  await pick.click();
  await expect(page.getByTestId('decorate-toolbar')).toBeVisible();

  // Find a valid cell: tap the ground (world:groundTap, as the 3D ground does) across the decor area.
  const place = page.getByTestId('decorate-place');
  if (await place.isDisabled()) {
    const area = await page.evaluate(() => {
      const t = window.__tidy as { islandLayout: (id: string) => { decorArea: { minX: number; maxX: number; minZ: number; maxZ: number } }; world: { getState: () => { currentIsland: string } } };
      return t.islandLayout(t.world.getState().currentIsland).decorArea;
    });
    const cx = Math.round((area.minX + area.maxX) / 2);
    const cz = Math.round((area.minZ + area.maxZ) / 2);
    const cells: [number, number][] = [];
    for (let x = area.minX; x <= area.maxX; x++) for (let z = area.minZ; z <= area.maxZ; z++) cells.push([x, z]);
    cells.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz));
    for (const [x, z] of cells) {
      await page.evaluate(([gx, gz]) => (window.__tidy as { bus: { emit: (e: string, p: unknown) => void } }).bus.emit('world:groundTap', { x: gx, z: gz }), [x, z] as const);
      if (await place.isEnabled()) break;
    }
  }
  await expect(place).toBeEnabled();
  await page.getByTestId('decorate-rotate').click();
  await place.click();

  await expect.poll(() => readStore<number>(page, 'progress', `s.placed.filter((p) => p.itemId === ${JSON.stringify(itemId)}).length`)).toBe(1);
  const placed = await readStore<{ islandId: string; x: number; z: number; rot: number }>(page, 'progress', 's.placed[0]');
  expect(placed.islandId).toBe('sprout-cove');
  expect(placed.rot).not.toBe(0);
  const area = await page.evaluate(() => (window.__tidy as { islandLayout: (id: string) => { decorArea: { minX: number; maxX: number; minZ: number; maxZ: number } } }).islandLayout('sprout-cove').decorArea);
  expect(placed.x).toBeGreaterThanOrEqual(area.minX);
  expect(placed.x).toBeLessThanOrEqual(area.maxX);
  expect(placed.z).toBeGreaterThanOrEqual(area.minZ);
  expect(placed.z).toBeLessThanOrEqual(area.maxZ);
  expect(await readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(itemId)}] ?? 0`)).toBe(countBefore - 1);

  await page.getByTestId('decorate-done').click();
  await expect(page.getByTestId('decorate-toolbar')).toHaveCount(0);
  await expect(page.getByTestId('hud-coins')).toBeVisible();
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
