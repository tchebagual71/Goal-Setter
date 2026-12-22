import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';
import { getItem } from '../src/content';
import type { WearSlot } from '../src/core/types';
import { wearSlotOf } from '../src/avatar/wear';
import { setPieces } from '../src/content/items/furnish';
import { dismissCelebrations, findPlaceableCell, freshGame, goHome, HOME_ROOM_0, openMenuPanel, readStore, storeCompleteTasks } from './helpers';

const SLOT_TAB: Record<WearSlot, string> = {
  hat: 'Hats', top: 'Tops', dress: 'One-pieces', bottom: 'Bottoms', shoes: 'Shoes',
  glasses: 'Accessories', neck: 'Accessories', back: 'Accessories', held: 'Accessories', accessory: 'Accessories'
};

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

/** A finished level-2 home with these pieces in the bag, and the player inside it. */
async function furnishedHome(page: Page, bag: Record<string, number>, extra: Record<string, unknown> = {}): Promise<void> {
  await page.evaluate(
    ({ bag, extra }) => {
      const t = window.__tidy as { progress: { getState: () => { claimedUnlocks: string[] }; setState: (s: object) => void }; enterHome: () => boolean };
      t.progress.setState({ home: { tasksBest: 10, wall: 0, floor: 0 }, claimedUnlocks: [...t.progress.getState().claimedUnlocks, 'home:room-2', 'home:room-3'], placed: [], inventory: bag, ...extra });
      t.enterHome();
    },
    { bag, extra }
  );
  await expect.poll(() => readStore<string>(page, 'world', 's.location')).toBe('home');
  await expect.poll(() => readStore<boolean>(page, 'world', 's.traveling')).toBe(false);
}
type Placed = { itemId: string; x: number; z: number; rot: number; row?: number };
const placedList = (page: Page) => readStore<Placed[]>(page, 'progress', 's.placed.map((p) => ({ itemId: p.itemId, x: p.x, z: p.z, rot: p.rot, row: p.row }))');

test('decorate: a picture hangs on the wall, with undo, redo and store everything', async ({ page }) => {
  await freshGame(page, { fast: true });
  await furnishedHome(page, { wall_pressed_flower_frame: 1, decor_clover_patch_rug: 1 });

  await openMenuPanel(page, 'decorate');
  await page.getByTestId('inventory-item-wall_pressed_flower_frame').click();
  const place = page.getByTestId('decorate-place');
  await expect(place).toHaveText('Hang');
  await expect(place).toBeEnabled();
  // Every control is a comfortable target.
  for (const id of ['decorate-rotate', 'decorate-row', 'decorate-place', 'decorate-done', 'decorate-quests', 'decorate-add-task']) {
    const box = await page.getByTestId(id).boundingBox();
    expect(Math.round(box?.height ?? 0), id).toBeGreaterThanOrEqual(44);
    expect(Math.round(box?.width ?? 0), id).toBeGreaterThanOrEqual(44);
  }
  // The back wall's left corner has a built-in lamp in the upper row, so the ghost is refused there and fits lower down.
  await page.evaluate(() => (window.__tidy as { bus: { emit: (e: string, p: object) => void } }).bus.emit('world:groundTap', { x: -3, z: -9 }));
  await expect(place).toBeDisabled();
  await expect(page.getByTestId('decorate-toolbar')).toContainText('window or lamp');
  await page.getByTestId('decorate-rotate').click();
  await expect(place).toBeEnabled();
  await place.click();
  const hung = (await placedList(page))[0];
  expect([1, 3]).toContain(hung.rot);
  expect([-5, 4]).toContain(hung.x);

  await page.getByTestId('decorate-undo').click();
  expect(await placedList(page)).toEqual([]);
  expect(await readStore<number>(page, 'progress', 's.inventory.wall_pressed_flower_frame ?? 0')).toBe(1);
  await page.getByTestId('decorate-redo').click();
  expect(await placedList(page)).toEqual([hung]);

  await page.getByTestId('decorate-store-all').click();
  await expect(page.getByTestId('store-all-confirm')).toBeVisible();
  expect(await placedList(page)).toEqual([hung]);
  await page.getByTestId('store-all-yes').click();
  expect(await placedList(page)).toEqual([]);
  await page.getByTestId('decorate-undo').click();
  expect(await placedList(page)).toEqual([hung]);

  // Adding a task stays one tap away while decorating.
  await page.getByTestId('decorate-add-task').click();
  await expect(page.getByTestId('quickadd-input')).toBeVisible();
});

test('decorate: a set pays its thank-you once, when the last piece is bought', async ({ page }) => {
  await freshGame(page, { fast: true });
  const tea = setPieces('tea');
  const last = tea[tea.length - 1];
  await page.evaluate(({ tea }) => (window.__tidy as { progress: { setState: (s: object) => void } }).progress.setState({ coins: 1000, stars: 60, discovered: tea.slice(0, -1) }), { tea: [...tea] });
  await openMenuPanel(page, 'shop');
  await page.getByRole('tab', { name: 'Sets' }).click();
  const set = page.getByTestId('set-tea');
  await expect(set).toContainText(`${tea.length - 1}/${tea.length}`);
  await set.getByRole('button').first().click();
  await page.getByTestId(`shop-buy-${last}`).click();
  await expect.poll(() => readStore<string[]>(page, 'progress', 's.setsClaimed ?? []')).toEqual(['tea']);
  const price = getItem(last)?.price ?? 0;
  const reward = (await readStore<number>(page, 'progress', 's.coins')) - (1000 - price);
  expect(reward).toBeGreaterThanOrEqual(50);
  expect(reward).toBeLessThanOrEqual(300);
  await expect(set).toContainText(`${tea.length}/${tea.length}`);
  // A second copy earns nothing extra.
  await page.getByTestId(`shop-buy-${last}`).click();
  expect(await readStore<number>(page, 'progress', 's.coins')).toBe(1000 - 2 * price + reward);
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

  const slot = wearSlotOf(getItem(itemId));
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

test('wardrobe: try on, dye, save an outfit, change the look and undo', async ({ page }) => {
  await freshGame(page, { fast: true });
  await openMenuPanel(page, 'wardrobe');
  const panel = page.getByTestId('wardrobe-panel');
  const top = await readStore<string>(page, 'avatar', 's.equipped.top');

  // Trying on something locked shows how to get it and changes nothing.
  await panel.getByRole('tab', { name: 'Hats' }).click();
  await panel.locator('[data-testid^="wardrobe-locked-"]').first().click();
  await expect(page.getByTestId('wardrobe-trying')).toBeVisible();
  expect(await readStore<string | null>(page, 'avatar', 's.equipped.hat')).toBeNull();

  await panel.getByRole('tab', { name: 'Tops' }).click();
  await expect(page.getByTestId('wardrobe-trying')).toHaveCount(0);
  await panel.getByRole('radio', { name: 'Navy' }).click();
  const dyes = () => readStore<Record<string, object>>(page, 'avatar', 's.dyes');
  expect(await dyes()).toEqual({ [top]: { main: '#3d5a8c' } });

  await panel.getByRole('tab', { name: 'Outfits' }).click();
  await page.getByTestId('outfit-save').click();
  await expect(page.getByTestId('outfit-card')).toHaveCount(1);
  await page.getByTestId('avatar-undo').click();
  expect(await dyes()).toEqual({});
  await page.getByTestId('outfit-wear').click();
  expect(await dyes()).toEqual({ [top]: { main: '#3d5a8c' } });

  await panel.getByRole('tab', { name: 'Look', exact: true }).click();
  await panel.getByRole('tab', { name: 'Hair' }).click();
  await page.getByTestId('creator-hair-afro').click();
  expect(await readStore<string>(page, 'avatar', 's.look.hairStyle')).toBe('afro');
  await page.getByTestId('avatar-undo').click();
  expect(await readStore<string>(page, 'avatar', 's.look.hairStyle')).not.toBe('afro');
  await page.getByTestId('creator-hair-afro').click();

  // The controls are comfortable targets and nothing spills sideways.
  const small = await panel.evaluate((el) =>
    [...el.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.width < 43.5 || r.height < 43.5); }).map((b) => b.getAttribute('aria-label') ?? b.textContent)
  );
  expect(small).toEqual([]);

  // It all survives a reload.
  await page.evaluate(() => (window.__tidy as { save?: { flush?: () => unknown } }).save?.flush?.());
  await page.waitForTimeout(1500);
  await page.reload();
  await expect.poll(() => readStore<string>(page, 'avatar', 's.look.hairStyle').catch(() => '')).toBe('afro');
  expect(await dyes()).toEqual({ [top]: { main: '#3d5a8c' } });
  expect(await readStore<number>(page, 'avatar', 's.outfits.length')).toBe(1);
});
