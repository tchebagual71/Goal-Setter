import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { coins, dismissCelebrations, freshGame, openMenuPanel, quickAdd, readStore, taskRow, taskStatus, undoFromToast, waitForTask } from './helpers';

/** Set E2E_SHOTS to a folder to keep screenshots of the quest log states for a visual check. */
const SHOTS = process.env.E2E_SHOTS;
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
}

/** The same moment at each phone width (as it is on desktop); nothing may stick out sideways. */
async function shotWidths(page: Page, name: string): Promise<void> {
  const vp = page.viewportSize()!;
  for (const width of test.info().project.name === 'mobile' ? [360, 390] : [vp.width]) {
    await page.setViewportSize({ width, height: vp.height });
    const over = await page.locator('.ti-panel__body').last().evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over, `${name} fits ${width}px`).toBeLessThanOrEqual(1);
    await shot(page, `${name}-${width}`);
  }
  await page.setViewportSize(vp);
}

/** The game's (frozen) local day key, shifted by `offset` days. */
function dayKey(page: Page, offset = 0): Promise<string> {
  return page.evaluate((o) => {
    const d = new Date((window.__tidy as { now: () => number }).now());
    d.setDate(d.getDate() + o);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, offset);
}

interface TaskBits {
  dueDate: string | null;
  pinned: boolean;
  pinnedDay?: string | null;
}
const taskBits = (page: Page, id: string) => readStore<TaskBits>(page, 'quests', `(({ dueDate, pinned, pinnedDay }) => ({ dueDate, pinned, pinnedDay: pinnedDay ?? null }))(s.tasks.find((t) => t.id === ${JSON.stringify(id)}))`);

const ids = (page: Page, list: string) => page.getByRole('list', { name: list }).getByTestId('task-row').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-task-id')));

test('Today vs Anytime: pick up to 3 for today, then pin and snooze from the row menu', async ({ page }) => {
  await freshGame(page, { fast: true });
  const today = await dayKey(page);
  const tomorrow = await dayKey(page, 1);
  const alpha = await quickAdd(page, 'Alpha');
  const beta = await quickAdd(page, 'Beta');
  const gamma = await quickAdd(page, 'Gamma');
  const delta = await quickAdd(page, 'Delta');

  // Undated tasks are not "today": no badge, and the log offers the gentle pick card above the Anytime rows.
  await expect(page.getByTestId('btn-questlog').locator('.ui-badge')).toHaveCount(0);
  await page.getByTestId('btn-questlog').click();
  const log = page.getByTestId('questlog-panel');
  const card = page.getByTestId('pick-today-card');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('questlog-tab-today')).toHaveText('Today');
  expect(await ids(page, 'Anytime tasks')).toEqual([delta, gamma, beta, alpha]);
  await expect(taskRow(page, alpha).getByTestId('task-check')).toBeVisible();
  // Today's auto-tracked bonus quests (if the villagers set any) sit under the player's own tasks, inside the Today tab.
  const tracked = await readStore<number>(page, 'villagers', `s.quests.filter((q) => q.status === 'complete' || q.status === 'active').length`);
  const summary = page.getByTestId('vquest-summary');
  await expect(summary).toHaveCount(tracked > 0 ? 1 : 0);
  if (tracked > 0) {
    await expect(summary.getByTestId('vquest-summary-item')).toHaveCount(tracked);
    expect((await summary.boundingBox())?.y ?? 0).toBeGreaterThan((await card.boundingBox())?.y ?? 0);
    const sb = await summary.boundingBox();
    const lb = await log.boundingBox();
    expect((sb?.x ?? 0) + (sb?.width ?? 0)).toBeLessThanOrEqual((lb?.x ?? 0) + (lb?.width ?? 0));
  }
  await shot(page, '1-pick-offer');

  await page.getByTestId('pick-today-start').click();
  const option = (id: string) => card.locator(`[data-testid="pick-today-option"][data-task-id="${id}"]`);
  await expect(card.getByTestId('pick-today-option')).toHaveCount(4);
  await expect(page.getByTestId('pick-today-confirm')).toBeDisabled();
  for (const id of [alpha, beta, gamma]) await option(id).click();
  await expect(option(delta)).toBeDisabled(); // three is the gentle limit
  await option(gamma).click();
  await shot(page, '2-pick-choosing');
  await page.getByTestId('pick-today-confirm').click();
  await expect(card).toHaveCount(0);
  expect(await ids(page, 'Today tasks')).toEqual([beta, alpha]);
  expect(await ids(page, 'Anytime tasks')).toEqual([delta, gamma]);
  expect((await taskBits(page, alpha)).pinnedDay).toBe(today);
  await expect(page.getByTestId('questlog-tab-today')).toHaveText('Today2');
  await shot(page, '3-today-and-anytime');

  // The Anytime tab lists every undated task.
  await page.getByTestId('questlog-tab-anytime').click();
  expect(await ids(page, 'Anytime tasks')).toEqual([delta, gamma]);
  await shot(page, '4-anytime-tab');
  await page.getByTestId('questlog-tab-today').click();

  // Row menu: a 44px "more" control; Escape closes only the menu.
  const more = (id: string) => taskRow(page, id).getByTestId('task-more');
  const box = await more(beta).boundingBox();
  expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await more(beta).click();
  const menu = taskRow(page, beta).getByRole('menu');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem')).toHaveText(['Not today', 'Tomorrow', 'Next week', 'Clear date', 'Edit']);
  for (const item of await menu.getByRole('menuitem').all()) expect((await item.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await shot(page, '5-row-menu');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(log).toBeVisible();
  await expect(more(beta)).toBeFocused();

  // Tomorrow: rescheduled without the editor; "Put back" restores it exactly.
  await more(beta).click();
  await menu.getByTestId('task-menu-tomorrow').click();
  await expect(page.getByTestId('task-editor')).toHaveCount(0);
  expect(await taskBits(page, beta)).toEqual({ dueDate: tomorrow, pinned: false, pinnedDay: null });
  expect(await ids(page, 'Today tasks')).toEqual([alpha]);
  await page.getByTestId('toast-action').click();
  expect(await taskBits(page, beta)).toEqual({ dueDate: null, pinned: false, pinnedDay: today });
  expect(await ids(page, 'Today tasks')).toEqual([beta, alpha]);

  // Today (pin) from Anytime, and "Not today" to unpin.
  await more(gamma).click();
  await taskRow(page, gamma).getByTestId('task-menu-today').click();
  expect(await ids(page, 'Today tasks')).toEqual([gamma, beta, alpha]);
  await more(alpha).click();
  await expect(taskRow(page, alpha).getByTestId('task-menu-today')).toHaveText('Not today');
  await taskRow(page, alpha).getByTestId('task-menu-today').click();
  expect(await ids(page, 'Today tasks')).toEqual([gamma, beta]);
  expect(await ids(page, 'Anytime tasks')).toEqual([delta, alpha]);

  // Keyboard only: open with Enter, arrow to "Next week", Enter.
  await more(delta).focus();
  await page.keyboard.press('Enter');
  await expect(taskRow(page, delta).getByTestId('task-menu-today')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(taskRow(page, delta).getByTestId('task-menu-nextweek')).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await taskBits(page, delta)).dueDate).toBe(await dayKey(page, 7));
  await page.getByTestId('questlog-tab-upcoming').click();
  expect(await ids(page, 'Upcoming tasks')).toEqual([delta]);

  // Clear date sends it back to Anytime.
  await more(delta).click();
  await taskRow(page, delta).getByTestId('task-menu-clear').click();
  expect(await taskBits(page, delta)).toEqual({ dueDate: null, pinned: false, pinnedDay: null });
  await page.getByTestId('questlog-tab-today').click();
  expect(await ids(page, 'Anytime tasks')).toEqual([delta, alpha]);

  // Touch-and-hold on a row opens the same menu instead of the editor.
  const body = taskRow(page, alpha).locator('.ql-row__body');
  const bb = await body.boundingBox();
  const at = { clientX: (bb?.x ?? 0) + 20, clientY: (bb?.y ?? 0) + 20, pointerType: 'touch', bubbles: true };
  await body.dispatchEvent('pointerdown', at);
  await expect(taskRow(page, alpha).getByRole('menu')).toBeVisible();
  await body.dispatchEvent('pointerup', at);
  await body.dispatchEvent('click');
  await expect(page.getByTestId('task-editor')).toHaveCount(0);
  await taskRow(page, alpha).getByTestId('task-menu-edit').click();
  await expect(page.getByTestId('task-editor')).toBeVisible();
  await expect(page.getByTestId('task-editor-title')).toHaveValue('Alpha');
  await page.keyboard.press('Escape');

  // Completing a pinned task: still two taps, and undo brings it back to Today, pin intact.
  await expect(log).toBeVisible();
  await taskRow(page, gamma).getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, gamma)).toBe('done');
  await undoFromToast(page);
  await expect.poll(() => taskStatus(page, gamma)).toBe('open');
  await dismissCelebrations(page, 300);
  expect((await taskBits(page, gamma)).pinnedDay).toBe(today);
  expect(await ids(page, 'Today tasks')).toEqual([gamma, beta]);
});

test('the pick card can be skipped and stays away; a pin from an earlier day lapses quietly', async ({ page }) => {
  await freshGame(page, { fast: true });
  const loose = await quickAdd(page, 'Loose end');
  await page.getByTestId('btn-questlog').click();
  await expect(page.getByTestId('pick-today-card')).toBeVisible();
  await page.getByTestId('pick-today-skip').click();
  await expect(page.getByTestId('pick-today-card')).toHaveCount(0);
  await expect(page.getByTestId('today-clear')).toContainText('Nothing set for today');
  await shot(page, '6-today-clear');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('questlog-panel')).toHaveCount(0);

  // Reopening the same day: no card. Survives a reload too (the answer is saved).
  await page.getByTestId('btn-questlog').click();
  await expect(taskRow(page, loose)).toBeVisible();
  await expect(page.getByTestId('pick-today-card')).toHaveCount(0);
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean(document.querySelector('.ui-root')));
  await page.getByTestId('btn-questlog').click();
  await expect(taskRow(page, loose)).toBeVisible();
  await expect(page.getByTestId('pick-today-card')).toHaveCount(0);

  // A pin left over from yesterday: no "missed" wording anywhere, the task is simply in Anytime.
  const yesterday = await dayKey(page, -1);
  await page.evaluate(
    ([id, day]) => (window.__tidy as { quests: { getState: () => { updateTask: (id: string, p: unknown) => void } } }).quests.getState().updateTask(id, { pinnedDay: day }),
    [loose, yesterday] as const
  );
  await expect(page.getByRole('list', { name: 'Today tasks' })).toHaveCount(0);
  expect(await ids(page, 'Anytime tasks')).toEqual([loose]);
  await expect(taskRow(page, loose).locator('.ql-row__pin')).toHaveCount(0);
  await expect(page.getByTestId('questlog-panel')).not.toContainText(/missed|overdue|late/i);

  // Two taps to complete from the world still holds for an Anytime task.
  await page.keyboard.press('Escape');
  await page.getByTestId('btn-questlog').click();
  await taskRow(page, loose).getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, loose)).toBe('done');
  await dismissCelebrations(page, 300);
});

test('quick-add: "Tomorrow" chip next to "Due today"; the add path is still two taps', async ({ page }) => {
  await freshGame(page, { fast: true });
  const tomorrow = await dayKey(page, 1);
  await page.getByTestId('fab-add').click(); // tap 1
  const dueToday = page.getByTestId('quickadd-due-today');
  const dueTomorrow = page.getByTestId('quickadd-due-tomorrow');
  await expect(dueToday).toHaveText('Due today');
  await expect(dueTomorrow).toHaveText('Tomorrow');
  // The sheet scales in: measure once the chips have settled, not halfway through the animation.
  for (const chip of [dueToday, dueTomorrow]) {
    await expect.poll(async () => (await chip.boundingBox())?.height ?? 0, { timeout: 3000 }).toBeGreaterThanOrEqual(44);
  }
  await shot(page, '7-quick-add');

  // No chip touched: type, Add (tap 2).
  await page.getByTestId('quickadd-input').fill('Plain task');
  await page.getByTestId('quickadd-submit').click();
  const plain = await waitForTask(page, 'Plain task');
  expect((await taskBits(page, plain)).dueDate).toBeNull();

  await dueTomorrow.click();
  await expect(dueTomorrow).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('quickadd-input').fill('Call the dentist');
  await page.getByTestId('quickadd-submit').click();
  const call = await waitForTask(page, 'Call the dentist');
  expect((await taskBits(page, call)).dueDate).toBe(tomorrow);

  // The chips are exclusive.
  await dueToday.click();
  await expect(dueTomorrow).toHaveAttribute('aria-checked', 'false');
  await dueToday.click();
  await page.keyboard.press('Escape');

  await page.getByTestId('btn-questlog').click();
  await page.getByTestId('questlog-tab-upcoming').click();
  expect(await ids(page, 'Upcoming tasks')).toEqual([call]);
  await expect(taskRow(page, call)).toContainText('Tomorrow');
});

test('goals: a finished goal waits for "build it"; undo and re-confirm never pay or build twice', async ({ page }) => {
  await freshGame(page, { fast: true });
  await openMenuPanel(page, 'goals');
  const goals = page.getByTestId('goals-panel');
  await goals.getByRole('button', { name: 'New goal' }).click();
  await goals.getByLabel('Goal name').fill('Tiny goal');
  await goals.getByRole('button', { name: /Next: add steps/ }).click();
  await goals.getByLabel('New step').fill('Only step');
  await goals.getByRole('button', { name: 'Add', exact: true }).click();
  await goals.getByRole('button', { name: 'Done' }).click();
  const card = goals.getByTestId('goal-card');
  await expect(card).toHaveAttribute('data-state', 'active');
  await card.locator('.gl-card__head').click();
  const step = await waitForTask(page, 'Only step');

  // One step done: ready, celebrated as a task, but no landmark and no goal reward yet.
  await card.getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, step)).toBe('done');
  const kinds = await dismissCelebrations(page, 400);
  expect(kinds).not.toContain('goal');
  await expect(card).toHaveAttribute('data-state', 'ready');
  expect(await readStore<number>(page, 'progress', 's.landmarks.length')).toBe(0);
  expect(await readStore<string>(page, 'quests', 's.goals[0].status')).toBe('active');
  const build = card.getByTestId('goal-build');
  await expect(build).toHaveText('That’s everything — build it!');
  await shot(page, '8-goal-ready');

  // "Add more steps" keeps it open-ended instead.
  await card.getByTestId('goal-add-more').click();
  await expect(card.getByLabel('New step')).toBeFocused();
  await card.getByLabel('New step').fill('One more');
  await card.getByLabel('New step').press('Enter');
  await expect(card).toHaveAttribute('data-state', 'active');
  await expect(build).toHaveCount(0);
  const more = await waitForTask(page, 'One more');
  await taskRow(page, more).getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, more)).toBe('done');
  await dismissCelebrations(page, 400);
  await expect(card).toHaveAttribute('data-state', 'ready');

  // The explicit confirmation builds the landmark and pays the goal reward once.
  const before = await coins(page);
  await build.click();
  await expect.poll(() => readStore<string>(page, 'quests', 's.goals[0].status')).toBe('complete');
  await expect.poll(() => readStore<number>(page, 'progress', 's.landmarks.length')).toBe(1);
  expect(await dismissCelebrations(page)).toContain('goal');
  const paid = (await coins(page)) - before;
  expect(paid).toBeGreaterThanOrEqual(100);
  await expect(card).toHaveAttribute('data-state', 'complete');

  // Undo a step afterwards: the goal reopens, the landmark stays; re-confirming pays nothing more.
  await page.keyboard.press('Escape');
  await page.getByTestId('btn-questlog').click();
  await page.getByTestId('questlog-tab-done').click();
  await taskRow(page, more).getByTestId('task-undo').click();
  await expect.poll(() => readStore<string>(page, 'quests', 's.goals[0].status')).toBe('active');
  expect(await readStore<number>(page, 'progress', 's.landmarks.length')).toBe(1);
  await page.getByTestId('questlog-tab-goals').click();
  const logCard = page.getByTestId('questlog-panel').getByTestId('goal-card');
  await expect(logCard).toHaveAttribute('data-state', 'active');
  await logCard.locator('.gl-card__head').click();
  await taskRow(page, more).getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, more)).toBe('done');
  await dismissCelebrations(page, 400);
  await expect(page.getByTestId('questlog-goals-ready')).toBeVisible();
  const coinsMid = await coins(page);
  await logCard.getByTestId('goal-build').click();
  await expect.poll(() => readStore<string>(page, 'quests', 's.goals[0].status')).toBe('complete');
  await dismissCelebrations(page, 400);
  expect(await coins(page)).toBe(coinsMid);
  expect(await readStore<number>(page, 'progress', 's.landmarks.length')).toBe(1);
});

test('goals: ongoing habits are shown apart, do not block "build it", and the player decides what happens to them', async ({ page }) => {
  await freshGame(page, { fast: true });
  await page.evaluate(() => {
    const q = (window.__tidy as Record<string, { getState: () => { addGoal: (g: unknown) => { id: string }; addTask: (t: unknown) => unknown } }>).quests.getState();
    const g = q.addGoal({ title: 'Herb garden', landmarkId: 'lm_garden', islandId: 'sprout-cove' });
    q.addTask({ title: 'Water the herbs', goalId: g.id, recurrence: { kind: 'daily', interval: 1 } });
  });
  await openMenuPanel(page, 'goals');
  const card = page.getByTestId('goal-card');
  // Only a habit: the card says why there is nothing to finish, and offers the way on.
  await expect(card.getByTestId('goal-habits-only')).toContainText('no finish line');
  await shotWidths(page, '10-goal-habit-only');
  await card.getByRole('button', { name: 'Add a step' }).click();
  await expect(card.getByLabel('New step')).toBeFocused();
  await card.getByLabel('New step').fill('Buy seeds');
  await card.getByLabel('New step').press('Enter');
  const step = await waitForTask(page, 'Buy seeds');
  await expect(card.getByTestId('goal-count')).toHaveText('0/1 steps · 1 ongoing habit');
  await expect(card.getByTestId('goal-habits')).toContainText('don’t count toward finishing');

  await taskRow(page, step).getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, step)).toBe('done');
  await dismissCelebrations(page, 400);
  await expect(card).toHaveAttribute('data-state', 'ready');
  await expect(card.getByTestId('goal-habits-keep')).toHaveAttribute('aria-checked', 'true');
  await shotWidths(page, '11-goal-ready-habits');
  await card.getByTestId('goal-habits-end').click();
  await card.getByTestId('goal-build').click();
  expect(await dismissCelebrations(page)).toContain('goal');
  await expect(card).toHaveAttribute('data-state', 'complete');
  const open = () => readStore<string[]>(page, 'quests', `s.tasks.filter((t) => t.status === 'open').map((t) => t.title)`);
  expect(await open()).toEqual([]);
});

test('gentle limits: a repeat on the same day pays nothing, stars rest after 15, and undo is exact', async ({ page }) => {
  await freshGame(page, { fast: true });
  const wallet = () => readStore<{ coins: number; stars: number; xp: number }>(page, 'progress', '({ coins: s.coins, stars: s.stars, xp: s.xp })');
  type Rec = { spawnedTaskId: string; reward: { coins: number; stars: number } };
  // Source text run by the browser for the test (the page's CSP blocks building functions inside it).
  const run = <T>(expr: string): Promise<T> => page.evaluate<T>(`((q) => (${expr}))(window.__tidy.quests.getState())`);
  const first = await run<Rec>(`q.completeTask(q.addTask({ title: 'Meditate', recurrence: { kind: 'daily', interval: 1 } }).id)`);
  await dismissCelebrations(page);
  const once = await wallet();
  await page.getByTestId('btn-questlog').click();
  await page.getByTestId('questlog-tab-upcoming').click();
  await taskRow(page, first.spawnedTaskId).getByTestId('task-check').click();
  await expect(page.locator('.ui-toast', { hasText: 'Repeating quests pay out once a day' })).toBeAttached();
  await dismissCelebrations(page);
  expect(await wallet()).toEqual(once);
  await page.keyboard.press('Escape');

  // Fourteen more real ones: fifteen in all still earn stars.
  await run(`Array.from({ length: 14 }, (_, i) => q.completeTask(q.addTask({ title: 'Chore ' + i }).id)).length`);
  await dismissCelebrations(page);
  await page.evaluate(`window.__tidy.ui.getState().toasts.forEach((t) => window.__tidy.ui.getState().dismissToast(t.id))`);
  const before = await wallet();
  await quickAdd(page, 'Number sixteen');
  await page.getByTestId('next-up-check').click();
  const note = page.locator('.ui-toast', { hasText: 'Stars rest after 15, coins keep coming' });
  await expect(note).toBeAttached();
  await expect(page.getByTestId('celebration')).toContainText('Stars are resting');
  await shot(page, '12-stars-rest-card');
  const after = await wallet();
  expect(after.stars).toBe(before.stars);
  expect(after.coins).toBeGreaterThanOrEqual(before.coins + 15);
  await undoFromToast(page, note);
  await expect.poll(wallet).toEqual(before);
});

test('a goal finished from the Today list points the player at "build it"; Stats coins are not below the wallet', async ({ page }) => {
  await freshGame(page, { fast: true });
  const stepId = await page.evaluate(() => {
    const q = (window.__tidy as { quests: { getState: () => { addGoal: (d: unknown) => { id: string }; addTask: (d: unknown) => { id: string } } } }).quests.getState();
    const g = q.addGoal({ title: 'Read a book', landmarkId: 'lm_lighthouse', islandId: 'sprout-cove' });
    return q.addTask({ title: 'Last chapter', goalId: g.id, size: 'L' }).id;
  });
  await page.getByTestId('btn-questlog').click();
  await taskRow(page, stepId).getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, stepId)).toBe('done');
  await dismissCelebrations(page, 400);
  const toast = page.locator('.ui-toast', { hasText: 'Every step of “Read a book” is done' });
  await expect(toast).toBeVisible();
  await toast.getByTestId('toast-action').click();
  await expect(page.getByTestId('goal-ready')).toBeVisible();
  await page.getByTestId('goal-build').click();
  await expect.poll(() => readStore<number>(page, 'progress', 's.landmarks.length')).toBe(1);
  await dismissCelebrations(page);

  // Stats: the goal reward (and any level-up coins) count as earned, so the tile matches or beats the wallet.
  await page.keyboard.press('Escape');
  await openMenuPanel(page, 'stats');
  const wallet = await coins(page);
  const fromTasks = await readStore<number>(page, 'quests', 's.completions.reduce((n, c) => n + c.reward.coins, 0)');
  expect(wallet).toBeGreaterThan(fromTasks);
  const tile = page.getByTestId('stat-coins-earned').locator('.sx-tile__value');
  expect(Number(await tile.textContent())).toBeGreaterThanOrEqual(wallet);
  await expect(page.getByTestId('stat-goals-built').locator('.sx-tile__value')).toHaveText('1');
});
