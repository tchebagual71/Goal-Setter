import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import fs from 'node:fs';
import { coins, dismissCelebrations, freezeAtNoon, freshGame, openMenuPanel, quickAdd, readStore, skipOnboarding, storeCompleteTasks, taskStatus } from './helpers';

interface Snapshot {
  tasks: string[];
  doneTasks: number;
  coins: number;
  stars: number;
  island: string;
  outfit: Record<string, string | null>;
  name: string;
  onboarded: boolean;
}

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const t = window.__tidy as Record<string, { getState: () => Record<string, unknown> }>;
    const q = t.quests.getState() as { tasks: { title: string; status: string }[] };
    const p = t.progress.getState() as { coins: number; stars: number };
    const w = t.world.getState() as { currentIsland: string };
    const a = t.avatar.getState() as { equipped: Record<string, string | null>; look: { name: string } };
    const s = t.settings.getState() as { settings: { onboarded: boolean } };
    return {
      tasks: q.tasks.map((x) => x.title).sort(),
      doneTasks: q.tasks.filter((x) => x.status === 'done').length,
      coins: p.coins,
      stars: p.stars,
      island: w.currentIsland,
      outfit: a.equipped,
      name: a.look.name,
      onboarded: s.settings.onboarded
    };
  });
}

test('persistence: progress survives reload, and export → reset → import restores it', async ({ page }) => {
  await freshGame(page, { fast: true });

  // Real progress through the UI…
  const open = await quickAdd(page, 'Call grandma', 'M');
  const done = await quickAdd(page, 'Fold the laundry', 'S');
  await page.getByTestId('btn-questlog').click();
  await page.locator(`[data-testid="task-row"][data-task-id="${done}"]`).getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, done)).toBe('done');
  await dismissCelebrations(page);
  await page.keyboard.press('Escape');
  // …plus enough stars to open a second island (store shortcut), then sail there and change outfit.
  await storeCompleteTasks(page, ['L', 'L', 'L'], 'Chore');
  await dismissCelebrations(page, 300);
  await page.evaluate(() => {
    const t = window.__tidy as Record<string, { getState: () => Record<string, (...a: unknown[]) => unknown> }>;
    t.progress.getState().claimUnlock('island:blossom-key');
  });
  await dismissCelebrations(page, 300);
  await openMenuPanel(page, 'travel');
  await page.getByTestId('travel-island-blossom-key').click();
  await expect.poll(() => readStore<string>(page, 'world', 's.currentIsland')).toBe('blossom-key');
  await expect.poll(() => readStore<boolean>(page, 'world', 's.traveling'), { timeout: 15_000 }).toBe(false);
  // Buy an outfit piece in the shop and wear it.
  await openMenuPanel(page, 'shop');
  await page.getByRole('tab', { name: 'Outfits' }).click();
  const buy = page.locator('[data-testid^="shop-buy-outfit_"]:not([disabled])').first();
  const outfitId = ((await buy.getAttribute('data-testid')) ?? '').replace('shop-buy-', '');
  await buy.click();
  await expect.poll(() => readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(outfitId)}] ?? 0`)).toBe(1);
  await dismissCelebrations(page, 300);
  await page.keyboard.press('Escape');
  const slot = await page.evaluate((id) => {
    const t = window.__tidy as Record<string, { getState: () => Record<string, unknown> }>;
    (t.avatar.getState().equip as (i: string) => void)(id);
    const eq = t.avatar.getState().equipped as Record<string, string | null>;
    return Object.keys(eq).find((k) => eq[k] === id) ?? null;
  }, outfitId);
  const hat = slot;
  expect(hat).not.toBeNull();

  const before = await snapshot(page);
  expect(before.island).toBe('blossom-key');
  expect(before.outfit[slot as string]).toBe(outfitId);
  expect(before.tasks).toContain('Call grandma');

  // Reload: autosave (debounced) must have written everything.
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean(document.querySelector('.ui-root')));
  await freezeAtNoon(page);
  await expect(page.getByTestId('onboarding')).toHaveCount(0);
  expect(await snapshot(page)).toEqual(before);
  await expect(page.getByTestId('hud-coins')).toHaveAttribute('data-value', String(before.coins));
  expect(await taskStatus(page, open)).toBe('open');

  // Export from Settings (real download).
  await openMenuPanel(page, 'settings');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('settings-export').click()]);
  expect(download.suggestedFilename()).toMatch(/^tidy-isles-save-\d{4}-\d{2}-\d{2}\.json$/);
  const file = await download.path();
  const json = JSON.parse(fs.readFileSync(file, 'utf8')) as { game: string; slices: Record<string, unknown> };
  expect(json.game).toBe('tidy-isles');
  expect(Object.keys(json.slices)).toEqual(expect.arrayContaining(['quests', 'progression', 'avatar', 'world', 'settings']));

  // Reset (three confirmations) → fresh game.
  await page.getByTestId('settings-reset').click();
  await page.getByTestId('settings-reset').click();
  await page.getByTestId('settings-reset').click();
  await expect(page.getByTestId('onboarding')).toBeVisible();
  await expect.poll(() => coins(page)).toBe(0);
  const fresh = await snapshot(page);
  expect(fresh.tasks).toEqual([]);
  expect(fresh.island).toBe('sprout-cove');

  // Import the exported file.
  await skipOnboarding(page);
  await openMenuPanel(page, 'settings');
  await page.getByTestId('settings-import-input').setInputFiles(file);
  await expect(page.getByTestId('settings-panel')).toHaveCount(0);
  await expect.poll(() => snapshot(page)).toEqual(before);
  await expect(page.getByTestId('hud-coins')).toHaveAttribute('data-value', String(before.coins));

  // And the imported state is itself persisted.
  await page.waitForTimeout(800);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean(document.querySelector('.ui-root')));
  expect(await snapshot(page)).toEqual(before);
});
