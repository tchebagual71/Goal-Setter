/** Festivals and the weekly gazette (src/seasons): one festival flow with real tasks, then the recap of that week. */
import { expect, test, type Page } from '@playwright/test';
import { closePanels, dismissCelebrations, freshGame, openGame, openMenuPanel, quickAdd, storeCompleteTasks } from './helpers';

interface SeasonsSnapshot {
  tokens: number;
  day: string;
  issues: { number: number; from: string; to: string; total: number }[];
  readIssue: number;
  visits: { day: string }[];
}

const seasons = (page: Page): Promise<SeasonsSnapshot> =>
  page.evaluate(() => {
    const s = (window.__tidy as Record<string, { getState: () => SeasonsSnapshot }>).seasons.getState();
    return JSON.parse(JSON.stringify({ tokens: s.tokens, day: s.day, issues: s.issues, readIssue: s.readIssue, visits: s.visits })) as SeasonsSnapshot;
  });

/** Freeze the clock on a day (local) and let the game know that the day changed. */
async function goToDay(page: Page, year: number, month: number, day: number): Promise<void> {
  await page.evaluate(
    ([y, m, d]) => {
      const t = window.__tidy as { setFrozenTime: (ms: number) => void; bus: { emit: (e: string, p: unknown) => void } };
      t.setFrozenTime(new Date(y, m - 1, d, 12).getTime());
      t.bus.emit('day:changed', { dayKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
    },
    [year, month, day] as const
  );
}

/** A new island that began on 18 Dec 2026, now on the second day of Snowglow Week (27 Dec to 2 Jan). */
async function festivalIsland(page: Page): Promise<void> {
  await freshGame(page, { fast: true });
  await page.evaluate(() => (window.__tidy as Record<string, { setState: (p: unknown) => void }>).seasons.setState({ since: null, seed: 4711, issues: [], visits: [], lines: {} }));
  await goToDay(page, 2026, 12, 18);
  await goToDay(page, 2026, 12, 28);
}

const step = (page: Page, id: string) => page.locator(`[data-testid="festival-step"][data-step="${id}"]`);

test('festival: real tasks finish steps, undo reopens them, tokens buy a festival item', async ({ page }) => {
  await festivalIsland(page);
  await openMenuPanel(page, 'seasons');
  await page.getByRole('tab', { name: 'Festival' }).click();
  await expect(page.getByTestId('festival-banner')).toHaveAttribute('data-festival', 'snowglow-week');
  await expect(step(page, 'first')).toHaveAttribute('data-state', 'open');
  await expect(page.getByTestId('festival-returns').first()).toContainText('comes back every year');
  await expect(page.getByTestId('festival-exchange').first()).toBeDisabled();
  await closePanels(page);

  // One real task, added and finished; then undone; then finished again.
  const id = await quickAdd(page, 'Light the stove');
  const quests = (action: 'completeTask' | 'uncompleteTask') =>
    page.evaluate(([a, t]) => (window.__tidy as Record<string, { getState: () => Record<string, (id: string) => unknown> }>).quests.getState()[a](t), [action, id] as const);
  await quests('completeTask');
  await dismissCelebrations(page);
  await expect(page.getByTestId('hud-seasons')).toHaveAttribute('data-kind', 'collect');
  await page.getByTestId('hud-seasons').click();
  await expect(step(page, 'first')).toHaveAttribute('data-state', 'done');
  await quests('uncompleteTask');
  await expect(step(page, 'first')).toHaveAttribute('data-state', 'open');
  await quests('completeTask');
  await expect(step(page, 'first')).toHaveAttribute('data-state', 'done');
  await dismissCelebrations(page);
  await step(page, 'first').getByTestId('festival-collect').click();
  await expect(step(page, 'first')).toHaveAttribute('data-state', 'claimed');
  expect((await seasons(page)).tokens).toBe(2);

  // Undoing the task now takes nothing back that was collected.
  await quests('uncompleteTask');
  await expect(step(page, 'first')).toHaveAttribute('data-state', 'claimed');
  expect((await seasons(page)).tokens).toBe(2);

  // A big task is a goal step too: 6 more tokens, enough for the Snow Friend.
  await storeCompleteTasks(page, ['L'], 'Big snow');
  await dismissCelebrations(page);
  await step(page, 'goal').getByTestId('festival-collect').click();
  await expect(page.getByTestId('festival-tokens').first()).toHaveAttribute('data-tokens', '8');
  const snow = page.locator('[data-testid="festival-item"][data-item="decor_festival_snow_friend"]').first();
  await snow.getByTestId('festival-exchange').click();
  await expect(snow).toContainText('1 in your bag');
  await expect(page.getByTestId('festival-tokens').first()).toHaveAttribute('data-tokens', '5');

  // After the festival the stall is closed, the tokens stay and the next festival is announced.
  await closePanels(page);
  await goToDay(page, 2027, 1, 3);
  await openMenuPanel(page, 'seasons');
  await page.getByRole('tab', { name: 'Festival' }).click();
  await expect(page.getByTestId('festival-banner')).toHaveAttribute('data-festival', 'starwish-nights');
  await expect(page.getByTestId('festival-exchange')).toHaveCount(0);
  await expect(page.getByTestId('festival-tokens').first()).toHaveAttribute('data-tokens', '5');
});

test('gazette: a week of tasks becomes an issue, past issues stay, the calendar shows what is on', async ({ page }) => {
  await festivalIsland(page);
  await storeCompleteTasks(page, ['S', 'S', 'L'], 'Snow job');
  await dismissCelebrations(page);
  const before = (await seasons(page)).issues.length;
  expect(before).toBe(1);
  await page.evaluate(() => {
    const q = (window.__tidy as Record<string, { getState: () => { addTask: (d: unknown) => unknown } }>).quests.getState();
    q.addTask({ title: 'Return the sled', size: 'S', category: 'errands', dueDate: '2027-01-06' });
  });

  // Monday: a new issue about 28 Dec to 3 Jan.
  await goToDay(page, 2027, 1, 4);
  const now = await seasons(page);
  expect(now.issues.at(-1)).toMatchObject({ number: 2, from: '2026-12-28', to: '2027-01-03', total: 3 });
  await expect(page.getByTestId('hud-seasons')).toHaveAttribute('data-kind', 'gazette');
  await page.getByTestId('hud-seasons').click();
  const issue = page.getByTestId('gazette-issue');
  await expect(issue).toHaveAttribute('data-issue', '2');
  await expect(issue).toContainText('3 things done');
  await expect(page.getByTestId('gazette-moment')).toHaveAttribute('data-kind', 'bigTask');
  await expect(page.getByTestId('gazette-ahead')).toContainText('Return the sled');
  await expect(page.getByTestId('gazette-ahead')).toContainText('Starwish Nights');
  expect((await seasons(page)).readIssue).toBe(2);

  await page.getByTestId('gazette-older').click();
  await expect(issue).toHaveAttribute('data-issue', '1');

  await page.getByRole('tab', { name: 'Calendar' }).click();
  await page.locator('[data-testid="calendar-day"][data-day="2027-01-06"]').click();
  await expect(page.getByTestId('calendar-details')).toContainText('Return the sled');
  await page.locator('[data-testid="calendar-day"][data-day="2027-01-01"]').click();
  await expect(page.getByTestId('calendar-details')).toContainText('Snowglow Week');

  // Everything is in the save.
  const saved = await seasons(page);
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
  await openGame(page, { freezeNoon: false });
  const back = await seasons(page);
  expect(back.issues).toEqual(saved.issues);
  expect(back.readIssue).toBe(2);
});
