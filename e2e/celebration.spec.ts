/**
 * The reward ladder (GDD §11.1): a celebration answers the tap, never gets between the player and their
 * next task, pays out into the HUD exactly, and is taken back exactly by undo.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { coins, dismissCelebrations, freshGame, quickAdd, stars, taskRow, taskStatus } from './helpers';

interface JuiceHooks {
  setIntensity: (v: string) => void;
  intensity: () => string;
  particles: () => number;
  stageRunning: () => boolean;
  activePayouts: () => number;
  counterShown: (kind: 'coins' | 'stars') => number | null;
}
const juice = <T>(page: Page, fn: (j: JuiceHooks) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__tidyJuice)`) as Promise<T>;
/** Undo from the toast, whether or not a card is showing (a task card lets taps through). */
const undo = async (page: Page) => {
  const btn = page.getByTestId('toast-undo').first();
  await expect(btn).toBeVisible();
  const box = await btn.boundingBox();
  if (!box) throw new Error('The undo toast has no box');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const closeQuickAdd = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('quickadd-input')).toHaveCount(0);
};

test('a task celebration never blocks the next add or the next check-off', async ({ page }) => {
  await freshGame(page);
  const a = await quickAdd(page, 'Water the plants');
  const b = await quickAdd(page, 'Reply to Sam', 'M');
  const c = await quickAdd(page, 'Finish the report', 'L');
  await closeQuickAdd(page);
  await page.getByTestId('btn-questlog').click();
  await expect(page.getByTestId('questlog-panel')).toBeVisible();

  await taskRow(page, a).getByTestId('task-check').click();
  const card = page.getByTestId('celebration');
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute('data-modal', 'false');
  // the card is up and the very next tap still checks the next task off: no dismissal in between
  await taskRow(page, b).getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, b)).toBe('done');
  await expect(card).toContainText('Reply to Sam');
  // the day's tune: one dot per task finished today
  await expect(card.locator('.cel-tune i')).toHaveCount(2);

  // Escape puts the card away and leaves the panel alone
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('questlog-panel')).toBeVisible();
  // a big task: a bigger card, and the next tap still opens the add sheet while it is showing
  await taskRow(page, c).getByTestId('task-check').click();
  await expect(card).toHaveAttribute('data-kind', 'bigTask');
  // (exactly one tap: the first level-up may follow the task card, and its card passes the tap on)
  const add = await page.getByTestId('questlog-panel').getByRole('button', { name: 'Add a task' }).first().boundingBox();
  if (!add) throw new Error('The quest log has no add button');
  await page.mouse.click(add.x + add.width / 2, add.y + add.height / 2);
  await expect(page.getByTestId('quickadd-input')).toBeVisible();
  // whatever big card follows, the words being typed stay in the field
  await page.getByTestId('quickadd-input').pressSequentially('Buy milk', { delay: 60 });
  await page.evaluate(() => (window.__tidy as { bus: { emit: (e: string, p: unknown) => void } }).bus.emit('level:up', { level: 9, reward: { coins: 0, stars: 0, xp: 0, items: [] } }));
  await expect(page.locator('[data-testid="celebration"][data-modal="true"]')).toBeVisible();
  await page.keyboard.type(' and eggs', { delay: 60 });
  await expect(page.getByTestId('quickadd-input')).toHaveValue('Buy milk and eggs');
  await dismissCelebrations(page);
});

test('the payout lands in the HUD exactly, and undo takes it back exactly', async ({ page }) => {
  await freshGame(page);
  const id = await quickAdd(page, 'Call the dentist', 'M');
  await closeQuickAdd(page);
  const hud = page.getByTestId('hud-coins');
  await expect(hud).toHaveAttribute('data-value', '0');

  await page.getByTestId('next-up-check').click();
  await expect.poll(() => taskStatus(page, id)).toBe('done');
  const earned = await coins(page);
  const earnedStars = await stars(page);
  expect(earned).toBeGreaterThan(0);
  // every piece lands: the shown number ends on the real one, and the effects go idle
  await expect.poll(() => juice(page, (j) => j.counterShown('coins'))).toBe(earned);
  await expect.poll(() => juice(page, (j) => j.counterShown('stars'))).toBe(earnedStars);
  await expect.poll(() => juice(page, (j) => j.activePayouts())).toBe(0);
  await expect(hud).toContainText(String(earned));

  // undo once everything has landed: the counter drops straight back
  await undo(page);
  await expect.poll(() => taskStatus(page, id)).toBe('open');
  expect(await coins(page)).toBe(0);
  await expect.poll(() => juice(page, (j) => j.counterShown('coins'))).toBe(0);
  await expect(page.getByTestId('celebration')).toHaveCount(0);

  // complete again and undo while the celebration is still playing
  await page.getByTestId('next-up-check').click();
  await expect.poll(() => taskStatus(page, id)).toBe('done');
  // while the card is up it settles clear of the Undo toast, however many toasts are stacked with it
  const undoShown = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const until = performance.now() + 10_000;
        let seen = false;
        const look = () => {
          const btn = document.querySelector('[data-testid="toast-undo"]')?.getBoundingClientRect();
          const card = document.querySelector('.cel-card')?.getBoundingClientRect();
          if (card) seen = true;
          if (btn && card && (card.top >= btn.bottom || card.bottom <= btn.top)) return resolve('clear');
          if ((seen && !card) || performance.now() > until) return resolve('covered');
          requestAnimationFrame(look);
        };
        look();
      })
  );
  expect(undoShown).toBe('clear');
  await undo(page);
  await expect.poll(() => taskStatus(page, id)).toBe('open');
  expect(await coins(page)).toBe(0);
  expect(await stars(page)).toBe(0);
  await expect(page.getByTestId('celebration')).toHaveCount(0);
  await expect.poll(() => juice(page, (j) => j.activePayouts())).toBe(0);
  await expect.poll(() => juice(page, (j) => j.counterShown('coins'))).toBe(0);
  await expect.poll(() => juice(page, (j) => j.counterShown('stars'))).toBe(0);
  await expect(hud).toHaveAttribute('data-value', '0');
  // nothing lands late, and the effects go idle: zero work when nothing is on screen
  await expect.poll(() => juice(page, (j) => j.particles()), { timeout: 15_000 }).toBe(0);
  await expect.poll(() => juice(page, (j) => j.stageRunning())).toBe(false);
  expect(await juice(page, (j) => j.counterShown('coins'))).toBe(0);
});

test('celebration intensity and reduced motion scale the spectacle, and the choice is saved', async ({ page }) => {
  test.slow(); // four whole celebrations, each watched until its last particle is gone, and a reload
  await freshGame(page);
  // sampled inside the page, so a slow test runner cannot miss the peak
  await page.evaluate(() => {
    const w = window as unknown as { __peak: { particles: number; payouts: number }; __tidyJuice: { particles: () => number; activePayouts: () => number } };
    w.__peak = { particles: 0, payouts: 0 };
    setInterval(() => {
      w.__peak.particles = Math.max(w.__peak.particles, w.__tidyJuice.particles());
      w.__peak.payouts = Math.max(w.__peak.payouts, w.__tidyJuice.activePayouts());
    }, 16);
  });
  const burst = async (title: string): Promise<{ particles: number; payouts: number }> => {
    const id = await quickAdd(page, title, 'M');
    await closeQuickAdd(page);
    await page.evaluate(() => Object.assign((window as unknown as { __peak: object }).__peak, { particles: 0, payouts: 0 }));
    await page.getByTestId('next-up-check').click();
    await expect.poll(() => taskStatus(page, id)).toBe('done');
    await dismissCelebrations(page);
    await expect.poll(() => juice(page, (j) => j.particles()), { timeout: 15_000 }).toBe(0);
    return page.evaluate(() => ({ ...(window as unknown as { __peak: { particles: number; payouts: number } }).__peak }));
  };

  const standard = await burst('Standard one');
  expect(standard.payouts).toBe(1);
  expect(standard.particles).toBeGreaterThan(40);
  await juice(page, (j) => j.setIntensity('calm'));
  const calm = await burst('Calm one');
  await juice(page, (j) => j.setIntensity('party'));
  const party = await burst('Party one');
  expect(calm.particles).toBeGreaterThan(0);
  // (a lucky drop adds its own small burst, so the two neighbours are not compared with each other)
  expect(calm.particles).toBeLessThan(party.particles);
  expect(party.particles).toBeGreaterThan(100);
  // budget: the pool is fixed, whatever is asked of it
  expect(party.particles).toBeLessThanOrEqual(360);

  // reduced motion: still a celebration (card, glow, sparkles, the count), but nothing bursts or flies
  await page.evaluate(() => (window.__tidy as { settings: { getState: () => { update: (p: unknown) => void } } }).settings.getState().update({ motionPreference: 'reduced' }));
  const reduced = await burst('Reduced one');
  expect(reduced.payouts).toBe(0);
  expect(reduced.particles).toBeGreaterThan(0);
  expect(reduced.particles).toBeLessThan(40);

  // the choice survives a reload
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean((window as unknown as { __tidyJuice?: unknown }).__tidyJuice));
  await expect.poll(() => juice(page, (j) => j.intensity())).toBe('party');
});

test('a big card passes a tap on to the add button under it', async ({ page }, info) => {
  await freshGame(page);
  await page.evaluate(() => (window.__tidy as { bus: { emit: (e: string, p: unknown) => void } }).bus.emit('level:up', { level: 3, reward: { coins: 50, stars: 0, xp: 0, items: [] } }));
  const card = page.getByTestId('celebration');
  await expect(card).toHaveAttribute('data-kind', 'levelUp');
  await expect(card).toHaveAttribute('data-modal', 'true');
  // one tap where the + button is: the card continues and the add sheet opens
  const box = await page.getByTestId('fab-add').boundingBox();
  if (!box) throw new Error('fab');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (info.project.name === 'mobile') await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('quickadd-input')).toBeVisible();
});
