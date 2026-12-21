import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { dismissCelebrations, expectCelebration, freezeAtNoon, freshGame, openMenuPanel, readStore, stars, storeCompleteTasks } from './helpers';

/** The Star Tree menu tile's badge count (0 when there is no badge). The menu must be open. */
async function starTreeBadge(page: Page): Promise<number> {
  const badge = page.getByTestId('menu-starTree').locator('.mn-tile__badge');
  if ((await badge.count()) === 0) return 0;
  return parseInt((await badge.textContent()) ?? '0', 10);
}

/** Test ids of the reward options on offer, in order. */
async function offeredOptions(page: Page): Promise<string[]> {
  return page.locator('[data-testid^="blossom-option-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid') ?? ''));
}

const picks = (page: Page) => readStore<{ index: number; reward: { kind: string; itemId?: string } }[]>(page, 'progress', 's.blossoms.picks');

test('star blossoms: 250★ → choose and claim two blossoms → undo keeps them → reload keeps them', async ({ page }) => {
  test.setTimeout(240_000);
  await freshGame(page, { fast: true });

  // Real tasks over many days, then single small ones to land just past 250★.
  const day: ('S' | 'M' | 'L')[] = ['L', 'L', 'M', 'L', 'S', 'L', 'L', 'M', 'L', 'L'];
  let d = 0;
  while ((await stars(page)) < 215) {
    await freezeAtNoon(page, d);
    await storeCompleteTasks(page, day, `Day ${d + 1} task`);
    d++;
    expect(d).toBeLessThan(40);
  }
  let n = 0;
  while ((await stars(page)) < 250) {
    if (n % 6 === 0) await freezeAtNoon(page, d++);
    await storeCompleteTasks(page, ['S'], `Little win ${++n}`);
    expect(n).toBeLessThan(80);
  }
  await dismissCelebrations(page, 300);
  const total = await stars(page);
  expect(total).toBeGreaterThanOrEqual(250);
  expect(total).toBeLessThan(275);

  // The same badge that signals claimable Star Tree nodes counts the two blossoms.
  await page.getByTestId('menu-btn').click();
  const badgeBefore = await starTreeBadge(page);
  expect(badgeBefore).toBeGreaterThanOrEqual(2);
  await page.getByTestId('menu-starTree').click();
  const tree = page.getByTestId('startree-panel');
  await expect(tree).toBeVisible();
  await expect(tree).not.toContainText('Everything unlocked');
  await expect(page.getByTestId('startree-blossom-progress')).toHaveText(`${275 - total}★ to your next Star Blossom`);
  await expect(page.getByTestId('startree-blossom-next')).toHaveAttribute('data-to-go', String(275 - total));

  // Blossom 1 offers three rewards, and the same three after closing and reopening.
  const first = page.getByTestId('startree-blossom-1');
  await expect(first).toBeInViewport();
  const offer1 = await offeredOptions(page);
  expect(offer1).toHaveLength(3);
  expect(new Set(offer1).size).toBe(3);
  await page.keyboard.press('Escape');
  await expect(tree).toHaveCount(0);
  await openMenuPanel(page, 'starTree');
  await expect(first).toBeVisible();
  expect(await offeredOptions(page)).toEqual(offer1);

  // Choose, then claim: a celebration reveals the keepsake.
  await expect(page.getByTestId('blossom-claim-1')).toBeDisabled();
  await page.getByTestId(offer1[1]).click();
  await expect(page.getByTestId(offer1[1])).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('blossom-claim-1').click();
  await expectCelebration(page, 'gift');
  await dismissCelebrations(page, 0);
  const item1 = offer1[1].replace('blossom-option-item:', '');
  await expect.poll(() => readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(item1)}] ?? 0`)).toBe(1);
  await expect(page.getByTestId('startree-blossom-claimed-1')).toContainText('Claimed');

  // Blossom 2 is next, with a fresh offer that no longer includes what was taken.
  const second = page.getByTestId('startree-blossom-2');
  await expect(second).toBeVisible();
  const offer2 = await offeredOptions(page);
  expect(offer2).toHaveLength(3);
  expect(offer2).not.toContain(offer1[1]);
  await page.getByTestId(offer2[0]).click();
  await page.getByTestId('blossom-claim-2').click();
  await expectCelebration(page, 'gift');
  await dismissCelebrations(page, 0);
  const item2 = offer2[0].replace('blossom-option-item:', '');
  await expect(page.getByTestId('startree-blossom-claimed-2')).toContainText('Claimed');
  await expect(page.locator('[data-testid^="blossom-option-"]')).toHaveCount(0);
  expect((await picks(page)).map((p) => [p.index, p.reward.itemId])).toEqual([[1, item1], [2, item2]]);
  await page.keyboard.press('Escape');
  await page.getByTestId('menu-btn').click();
  expect(await starTreeBadge(page)).toBe(badgeBefore - 2);
  await page.keyboard.press('Escape');

  // Undo the last completion: stars drop below 250, but nothing claimed is taken back and nothing can be claimed twice.
  expect(await page.evaluate(() => (window.__tidy as Record<string, { getState: () => { undoLastCompletion: () => boolean } }>).quests.getState().undoLastCompletion())).toBe(true);
  await expect.poll(() => stars(page)).toBeLessThan(total);
  expect(await picks(page)).toHaveLength(2);
  expect(await readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(item2)}] ?? 0`)).toBe(1);
  const reclaim = (index: number, key: string) =>
    page.evaluate(([i, k]) => (window.__tidy as Record<string, { getState: () => { claimBlossom: (i: number, k: string) => boolean } }>).progress.getState().claimBlossom(i, k), [index, key] as const);
  expect(await reclaim(2, `item:${item2}`)).toBe(false);
  expect(await reclaim(1, `item:${item1}`)).toBe(false);
  await dismissCelebrations(page, 300);

  // Reload: the autosave (debounced) wrote the claims.
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean(document.querySelector('.ui-root')));
  await freezeAtNoon(page, d);
  expect((await picks(page)).map((p) => [p.index, p.reward.itemId])).toEqual([[1, item1], [2, item2]]);
  expect(await readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(item1)}] ?? 0`)).toBe(1);
  expect(await readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(item2)}] ?? 0`)).toBe(1);
  expect(await readStore<string[]>(page, 'progress', "s.claimedUnlocks.filter((id) => id.startsWith('blossom:'))")).toEqual(['blossom:1', 'blossom:2']);
  await page.getByTestId('menu-btn').click();
  expect(await starTreeBadge(page)).toBe(badgeBefore - 2);
  await page.getByTestId('menu-starTree').click();
  await expect(page.getByTestId('startree-blossom-claimed-1')).toBeVisible();
  await expect(page.getByTestId('startree-blossom-claimed-2')).toBeVisible();
  await expect(page.locator('[data-testid^="blossom-option-"]')).toHaveCount(0);
  await expect(page.getByTestId('startree-blossom-progress')).toHaveText(`${275 - (await stars(page))}★ to your next Star Blossom`);
  expect(await reclaim(1, `item:${item1}`)).toBe(false);
});
