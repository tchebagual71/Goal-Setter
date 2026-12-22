import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { closePanels, dismissCelebrations, freshGame, openMenuPanel, readStore, taskRow, waitForTask } from './helpers';

/** Set E2E_SHOTS to a folder to keep screenshots of every new surface for a visual check. */
const SHOTS = process.env.E2E_SHOTS;
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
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
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  status: string;
  goalId: string | null;
  until: string | null;
}
const bits = (page: Page, id: string) =>
  readStore<TaskBits>(
    page,
    'quests',
    `(({ title, dueDate, dueTime, status, goalId, recurrence }) => ({ title, dueDate, dueTime: dueTime ?? null, status, goalId, until: recurrence?.until ?? null }))(s.tasks.find((t) => t.id === ${JSON.stringify(id)}))`
  );

/** Add through the store (setup only; the flows under test go through the UI). */
function storeAdd(page: Page, draft: Record<string, unknown>): Promise<string> {
  return page.evaluate((d) => (window.__tidy as Record<string, { getState: () => { addTask: (x: unknown) => { id: string } } }>).quests.getState().addTask(d).id, draft);
}

const titles = (page: Page) => page.getByTestId('questlog-panel').getByTestId('task-row').locator('.ql-row__title').evaluateAll((els) => els.map((e) => (e.textContent ?? '').replace(/^Edit: /, '')));

/** Every interactive control inside `scope` is at least 44 px in one direction and 24 px in the other, and nothing spills sideways. */
async function expectTouchFriendly(page: Page, scope: Locator, selectors: string[]): Promise<void> {
  for (const sel of selectors) {
    const els = scope.locator(sel);
    const n = await els.count();
    expect(n, `${sel} exists`).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      // Panels scale in: measure once the box has settled, not halfway through the animation.
      const smallest = async () => {
        const box = await els.nth(i).boundingBox();
        return box ? Math.round(Math.min(box.width, box.height)) : 44;
      };
      await expect.poll(smallest, { message: `${sel} is at least 44 px`, timeout: 3000 }).toBeGreaterThanOrEqual(44);
    }
  }
  const overflow = await scope.evaluate((el) => {
    const body = el.querySelector('.ti-panel__body') ?? el;
    return body.scrollWidth - body.clientWidth;
  });
  expect(overflow, 'no sideways scrolling').toBeLessThanOrEqual(1);
}

test('typed dates: quick-add shows a removable chip; kept → clean title + date + time, removed → words stay', async ({ page }) => {
  await freshGame(page, { fast: true });
  const tomorrow = await dayKey(page, 1);

  await page.getByTestId('fab-add').click(); // tap 1
  const input = page.getByTestId('quickadd-input');
  await input.fill('Call dentist tomorrow 3pm');
  const chip = page.getByTestId('quickadd-typed-due');
  await expect(chip).toContainText('Tomorrow · 3:00 pm');
  await shot(page, 'typed-1-quickadd-chip');
  await expectTouchFriendly(page, page.getByTestId('quickadd-sheet'), ['[data-testid="quickadd-typed-due"]']);
  await page.getByTestId('quickadd-submit').click(); // tap 2
  const kept = await waitForTask(page, 'Call dentist');
  expect(await bits(page, kept)).toMatchObject({ title: 'Call dentist', dueDate: tomorrow, dueTime: '15:00' });

  // Part-of-day words get a gentle time, shown before anything is saved; so does "Standup 10:30". No category = "Other".
  await expect(page.getByTestId('quickadd-cat-other')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('quickadd-cat-other')).toBeInViewport();
  await input.fill('Stretch tomorrow evening');
  await expect(chip).toContainText('Tomorrow · 6:00 pm');
  await shot(page, 'typed-1b-evening-chip');
  await page.getByTestId('quickadd-submit').click();
  const evening = await waitForTask(page, 'Stretch');
  expect(await bits(page, evening)).toMatchObject({ dueDate: tomorrow, dueTime: '18:00' });
  expect(await readStore<string>(page, 'quests', `s.tasks.find((t) => t.id === ${JSON.stringify(evening)}).category`)).toBe('other');
  await input.fill('Standup 10:30');
  await expect(chip).toContainText('10:30 am');
  await input.fill('Read Luke 10:30');
  await expect(chip).toHaveCount(0);

  // Remove the chip with the keyboard: the words stay in the title and no date is set.
  await input.fill('Email Sam friday');
  await expect(chip).toBeVisible();
  await chip.focus();
  await page.keyboard.press('Enter');
  await expect(chip).toHaveCount(0);
  await expect(input).toBeFocused();
  await page.keyboard.press('Enter');
  const literal = await waitForTask(page, 'Email Sam friday');
  expect(await bits(page, literal)).toMatchObject({ dueDate: null, dueTime: null });

  // Titles that only look like dates are never touched.
  for (const title of ['Read Friday Night Lights', 'Buy May flowers']) {
    await input.fill(title);
    await expect(chip).toHaveCount(0);
    await page.keyboard.press('Enter');
    expect(await bits(page, await waitForTask(page, title))).toMatchObject({ title, dueDate: null });
  }
  await page.keyboard.press('Escape');

  // The row shows the time next to the day, in the HUD clock's format.
  await page.getByTestId('btn-questlog').click();
  await page.getByTestId('questlog-tab-upcoming').click();
  await expect(taskRow(page, kept).getByTestId('task-due')).toHaveText('Tomorrow · 3:00 pm');
  await shot(page, 'typed-2-row-time');
});

test('due time: set in the editor, ordered within the day, never scolded once the time has passed', async ({ page }) => {
  await freshGame(page, { fast: true });
  const today = await dayKey(page);
  const late = await storeAdd(page, { title: 'Evening walk', dueDate: today, dueTime: '18:30' });
  const untimed = await storeAdd(page, { title: 'Sometime today', dueDate: today });
  const early = await storeAdd(page, { title: 'Morning call', dueDate: today, dueTime: '09:00' });

  await page.getByTestId('btn-questlog').click();
  const log = page.getByTestId('questlog-panel');
  expect(await titles(page)).toEqual(['Morning call', 'Evening walk', 'Sometime today']);
  // It is noon: 9:00 am has passed. The row is not flagged and keeps its plain label.
  await expect(taskRow(page, early).getByTestId('task-due')).toHaveText('Today · 9:00 am');
  await expect(taskRow(page, early)).not.toHaveClass(/overdue/);
  await expect(log.getByText(/overdue|late|missed/i)).toHaveCount(0);
  await shot(page, 'time-1-today-order');

  // Give the untimed one a time in the editor, by keyboard.
  await taskRow(page, untimed).locator('.ql-row__body').click();
  const editor = page.getByTestId('task-editor');
  await expect(editor).toBeVisible();
  await page.getByTestId('task-editor-time').fill('07:15');
  await shot(page, 'time-2-editor');
  await expectTouchFriendly(page, editor, ['[data-testid="task-editor-time"]', '[data-testid="task-editor-date"]', '[data-testid="task-editor-time-clear"]']);
  await page.getByTestId('task-editor-save').click();
  await expect(editor).toHaveCount(0);
  expect(await bits(page, untimed)).toMatchObject({ dueDate: today, dueTime: '07:15' });
  expect(await titles(page)).toEqual(['Sometime today', 'Morning call', 'Evening walk']);

  // Typed date in the editor's name field: chip, fields follow, phrase stripped on save.
  await taskRow(page, late).locator('.ql-row__body').click();
  await page.getByTestId('task-editor-title').fill('Evening walk tomorrow 7pm');
  await expect(page.getByTestId('task-editor-typed-due')).toContainText('Tomorrow · 7:00 pm');
  await expect(page.getByTestId('task-editor-time')).toHaveValue('19:00');
  await shot(page, 'time-3-editor-typed');
  await page.getByTestId('task-editor-save').click();
  expect(await bits(page, late)).toMatchObject({ title: 'Evening walk', dueDate: await dayKey(page, 1), dueTime: '19:00' });
});

test('recurring: time carries over, "Skip this time" gives no reward, an end date closes the series, a goal step keeps its goal', async ({ page }) => {
  await freshGame(page, { fast: true });
  const today = await dayKey(page);
  const tomorrow = await dayKey(page, 1);
  const goalId = await page.evaluate(
    () => (window.__tidy as Record<string, { getState: () => { addGoal: (g: unknown) => { id: string } } }>).quests.getState().addGoal({ title: 'Green thumb', landmarkId: 'lm_garden', islandId: 'sprout-cove' }).id
  );
  const water = await storeAdd(page, { title: 'Water plants', dueDate: today, dueTime: '08:00', recurrence: { kind: 'daily', interval: 1 }, goalId });

  await page.getByTestId('btn-questlog').click();
  const before = await readStore<{ coins: number; stars: number }>(page, 'progress', '({ coins: s.coins, stars: s.stars })');
  const streak = await readStore<number>(page, 'quests', 's.streak.current');

  // Skip from the row menu with the keyboard: same task, next day, same time, nothing recorded.
  await taskRow(page, water).getByTestId('task-more').focus();
  await page.keyboard.press('Enter');
  const skip = taskRow(page, water).getByTestId('task-menu-skip');
  await expect(skip).toBeVisible();
  await shot(page, 'recur-1-row-menu');
  await expectTouchFriendly(page, page.getByTestId('questlog-panel'), ['[data-testid="task-menu-skip"]']);
  await skip.focus();
  await page.keyboard.press('Enter');
  expect(await bits(page, water)).toMatchObject({ dueDate: tomorrow, dueTime: '08:00', status: 'open', goalId });
  expect(await readStore<number>(page, 'quests', 's.completions.length')).toBe(0);
  expect(await readStore<{ coins: number; stars: number }>(page, 'progress', '({ coins: s.coins, stars: s.stars })')).toEqual(before);
  expect(await readStore<number>(page, 'quests', 's.streak.current')).toBe(streak);
  const toast = page.locator('.ui-toast', { hasText: 'Skipped “Water plants” this time' });
  await expect(toast).toContainText('Next: Tomorrow · 8:00 am');
  await shot(page, 'recur-2-skipped-toast');
  // "Put back" restores it exactly.
  await toast.getByRole('button', { name: 'Put back' }).click();
  expect(await bits(page, water)).toMatchObject({ dueDate: today, dueTime: '08:00' });

  // Completing it spawns the next occurrence with the same time and still attached to the goal.
  await taskRow(page, water).getByTestId('task-check').click();
  await expect.poll(() => readStore<number>(page, 'quests', `s.tasks.filter((t) => t.status === 'open').length`)).toBe(1);
  const next = await readStore<{ id: string; dueDate: string; dueTime: string; goalId: string }>(page, 'quests', `s.tasks.find((t) => t.status === 'open')`);
  expect(next).toMatchObject({ dueDate: tomorrow, dueTime: '08:00', goalId });
  await dismissCelebrations(page);
  await closePanels(page);

  // An end date, set in the editor: after the last occurrence nothing more is created.
  await page.getByTestId('fab-add').click();
  await page.getByTestId('quickadd-input').fill('Evening class');
  await page.getByTestId('quickadd-due-today').click();
  await page.getByTestId('quickadd-more').click();
  const editor = page.getByTestId('task-editor');
  await editor.getByRole('radiogroup', { name: 'Repeat' }).getByRole('radio', { name: 'Daily' }).click();
  await page.getByTestId('task-editor-until').fill(tomorrow);
  await shot(page, 'recur-3-editor-until');
  await expectTouchFriendly(page, editor, ['[data-testid="task-editor-until"]']);
  await page.getByTestId('task-editor-save').click();
  const cls = await waitForTask(page, 'Evening class');
  expect(await bits(page, cls)).toMatchObject({ dueDate: today, until: tomorrow });
  await closePanels(page);
  const spawned = await page.evaluate((id) => {
    const qs = (window.__tidy as Record<string, { getState: () => { completeTask: (i: string) => { spawnedTaskId: string | null } | null } }>).quests.getState();
    const first = qs.completeTask(id)?.spawnedTaskId ?? null;
    return { first };
  }, cls);
  expect(spawned.first).not.toBeNull();
  expect(await bits(page, spawned.first as string)).toMatchObject({ dueDate: tomorrow, until: tomorrow });
  await dismissCelebrations(page);
  // The last occurrence offers no skip (there is nothing to skip to).
  await page.getByTestId('btn-questlog').click();
  await page.getByTestId('questlog-tab-upcoming').click();
  await taskRow(page, spawned.first as string).getByTestId('task-more').click();
  await expect(taskRow(page, spawned.first as string).getByTestId('task-menu')).toBeVisible();
  await expect(taskRow(page, spawned.first as string).getByTestId('task-menu-skip')).toHaveCount(0);
});

test('search across tabs, sort choices, and a history of thousands that pages by day', async ({ page }) => {
  await freshGame(page, { fast: true });
  const today = await dayKey(page);
  await storeAdd(page, { title: 'Big report', size: 'L', dueDate: await dayKey(page, 4) });
  await storeAdd(page, { title: 'Tiny chore', size: 'S' });
  await storeAdd(page, { title: 'Medium errand', size: 'M', dueDate: await dayKey(page, 1), notes: 'take the report along' });
  await storeAdd(page, { title: 'Pack bag', size: 'S', subtasks: [{ title: 'Report folder' }] });
  await storeAdd(page, { title: 'Stretch', size: 'S', dueDate: today });

  // 3,000 finished quests over 600 days, straight into the log (setup only).
  await page.evaluate((todayKey) => {
    const store = (window.__tidy as Record<string, { getState: () => { completions: unknown[] }; setState: (p: unknown) => void }>).quests;
    const [y, m, d] = todayKey.split('-').map(Number);
    const key = (off: number) => {
      const dt = new Date(y, m - 1, d - off, 12);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    };
    const completions = [];
    const dailyCounts: Record<string, number> = {};
    for (let i = 0; i < 3000; i++) {
      const off = 600 - Math.floor(i / 5);
      const dayKey = key(off);
      dailyCounts[dayKey] = (dailyCounts[dayKey] ?? 0) + 1;
      completions.push({
        id: `seed${i}`,
        taskId: `gone${i}`,
        taskTitle: i % 250 === 0 ? `Quarterly report ${i}` : `Finished thing ${i}`,
        category: 'home',
        size: 'S',
        goalId: null,
        wasOverdue: false,
        at: new Date(y, m - 1, d - off, 9, i % 60).getTime(),
        dayKey,
        reward: { coins: 10, stars: 1, xp: 10, items: [], base: { coins: 10, stars: 1, xp: 10 }, bonuses: [], comboMultiplier: 1, tasksToday: 1, streakDays: 1, drop: null },
        spawnedTaskId: null
      });
    }
    store.setState({ completions, dailyCounts });
  }, today);

  await page.getByTestId('btn-questlog').click();
  const log = page.getByTestId('questlog-panel');
  await page.getByTestId('questlog-tab-all').click();

  // Sort: smart (manual order, newest on top) → due → size → newest.
  const sort = page.getByTestId('questlog-sort');
  expect(await titles(page)).toEqual(['Stretch', 'Pack bag', 'Medium errand', 'Tiny chore', 'Big report']);
  await sort.selectOption('due');
  expect(await titles(page)).toEqual(['Stretch', 'Medium errand', 'Big report', 'Pack bag', 'Tiny chore']);
  await sort.selectOption('size');
  expect(await titles(page)).toEqual(['Stretch', 'Pack bag', 'Tiny chore', 'Medium errand', 'Big report']);
  await shot(page, 'search-1-sorted-by-size');
  await sort.selectOption('newest');
  expect(await titles(page)).toEqual(['Stretch', 'Pack bag', 'Medium errand', 'Tiny chore', 'Big report']);
  await sort.selectOption('smart');
  await expectTouchFriendly(page, log, ['[data-testid="questlog-search"]', '[data-testid="questlog-sort"]']);

  // Search: title, notes and subtasks; typed with the keyboard; each tab shows its matches.
  const search = page.getByTestId('questlog-search');
  await search.focus();
  await page.keyboard.type('report');
  await expect.poll(() => titles(page)).toEqual(['Pack bag', 'Medium errand', 'Big report']);
  await expect(page.getByTestId('questlog-match-all')).toContainText('3');
  await expect(page.getByTestId('questlog-match-upcoming')).toContainText('2');
  await expect(page.getByTestId('questlog-match-anytime')).toContainText('1');
  // Today lists Anytime matches under today's own, so it counts them too.
  await expect(page.getByTestId('questlog-match-today')).toContainText('1');
  await expect(page.getByTestId('questlog-match-done')).toContainText('12');
  await shot(page, 'search-2-results');
  await expectTouchFriendly(page, log, ['[data-testid="questlog-search-clear"]']);

  // It keeps filtering on other tabs, including the history.
  await page.getByTestId('questlog-tab-upcoming').click();
  await expect(search).toHaveValue('report');
  expect(await titles(page)).toEqual(['Medium errand', 'Big report']);
  await page.getByTestId('questlog-tab-done').click();
  await expect(page.getByTestId('questlog-history')).toHaveAttribute('data-total', '12');
  await expect(log.getByTestId('task-row')).toHaveCount(12);
  // A word that only the history knows: the open tabs say so and point to where it is.
  await search.fill('quarterly');
  await page.getByTestId('questlog-tab-today').click();
  await expect(page.getByTestId('questlog-nomatch')).toContainText('Nothing here matches “quarterly”');
  await expect(page.getByTestId('questlog-match-today')).toContainText('0');
  await shot(page, 'search-3-no-match-here');
  await page.getByTestId('questlog-nomatch-done').click();
  await expect(log.getByTestId('task-row')).toHaveCount(12);
  // Escape clears the search first and leaves the panel open.
  await search.focus();
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');
  await expect(log).toBeVisible();

  // History: all 3,000 are reachable, grouped by day, one page in the DOM at a time.
  const history = page.getByTestId('questlog-history');
  await expect(history).toHaveAttribute('data-total', '3000');
  await expect(log.getByTestId('task-row')).toHaveCount(60);
  const days = log.getByTestId('history-day');
  await expect(days.first().getByRole('heading')).toHaveText('Yesterday · 5 done');
  await expect(days).toHaveCount(12);
  await expect(log.getByText('Showing 60 of 3,000')).toBeVisible();
  await shot(page, 'history-1-by-day');
  const more = page.getByTestId('history-more');
  await more.scrollIntoViewIfNeeded();
  await shot(page, 'history-2-show-more');
  await expectTouchFriendly(page, log, ['[data-testid="history-more"]']);
  const t0 = Date.now();
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(log.getByTestId('task-row')).toHaveCount(120);
  expect(Date.now() - t0, 'a page of history renders quickly').toBeLessThan(3000);
  await expect(log.getByText('Showing 120 of 3,000')).toBeVisible();

  // Finishing something real lands on top, under Today, with its undo.
  await page.getByTestId('questlog-tab-today').click();
  await log.getByTestId('task-row').first().getByTestId('task-check').click();
  await dismissCelebrations(page);
  await page.getByTestId('questlog-tab-done').click();
  await expect(days.first().getByRole('heading')).toHaveText('Today · 1 done');
  await expect(days.first().getByTestId('task-undo')).toHaveCount(1);
});

test('stats: a 12-week calendar heat-map with a labelled, numbered cell for every day', async ({ page }) => {
  await freshGame(page, { fast: true });
  const today = await dayKey(page);
  const yesterday = await dayKey(page, -1);
  await page.evaluate(
    ([t, y]) => {
      const store = (window.__tidy as Record<string, { setState: (p: unknown) => void }>).quests;
      const counts: Record<string, number> = { [t]: 2, [y]: 7 };
      const [yy, mm, dd] = t.split('-').map(Number);
      for (let i = 3; i < 80; i += 3) {
        const dt = new Date(yy, mm - 1, dd - i, 12);
        counts[`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`] = (i % 5) + 1;
      }
      store.setState((q: { categoryCounts: object }) => ({ dailyCounts: counts, categoryCounts: { ...q.categoryCounts, home: 4, other: 3 } }));
    },
    [today, yesterday] as const
  );
  await openMenuPanel(page, 'stats');
  const other = page.locator('.sx-cat', { hasText: 'Other' });
  await other.scrollIntoViewIfNeeded();
  await expect(other).toContainText('3');
  await shot(page, 'stats-0-other');
  const map = page.getByTestId('stats-heatmap');
  await map.scrollIntoViewIfNeeded();
  await expect(map.getByTestId('heat-cell')).toHaveCount(84);
  const cell = (day: string) => map.locator(`[data-testid="heat-cell"][data-day="${day}"]`);
  await expect(cell(today)).toHaveAttribute('data-count', '2');
  await expect(cell(today)).toHaveClass(/is-today/);
  // The count is written in the cell (colour is not the only signal) and spelled out for screen readers.
  await expect(cell(today).locator('[aria-hidden="true"]')).toHaveText('2');
  await expect(cell(today).locator('.sr-only')).toHaveText(/^\w+, \w+ \d+: 2 tasks done \(today\)$/);
  await expect(cell(yesterday).locator('.sr-only')).toHaveText(/: 7 tasks done$/);
  await expect(cell(yesterday)).toHaveAttribute('data-level', '4');
  await expect(map.getByRole('rowheader')).toHaveCount(12);
  await expect(map.getByRole('columnheader', { name: 'Monday' })).toHaveCount(1);
  // It fits the panel: no sideways scrolling, and the numbers stay readable.
  const fit = await map.evaluate((el) => {
    const table = el.querySelector('table') as HTMLElement;
    const body = el.closest('.ti-panel__body') as HTMLElement;
    const c = el.querySelector('[data-testid="heat-cell"]') as HTMLElement;
    return { spill: body.scrollWidth - body.clientWidth, tableW: table.getBoundingClientRect().width, bodyW: body.clientWidth, font: parseFloat(getComputedStyle(c).fontSize), cellW: c.getBoundingClientRect().width };
  });
  expect(fit.spill).toBeLessThanOrEqual(1);
  expect(fit.tableW).toBeLessThanOrEqual(fit.bodyW);
  expect(fit.font).toBeGreaterThanOrEqual(14);
  expect(fit.cellW).toBeGreaterThanOrEqual(28);
  await shot(page, 'stats-1-heatmap');
});

for (const [w, h] of [
  [390, 844],
  [360, 740]
] as const) {
  test(`new quest surfaces fit a ${w} px wide phone`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'phone widths only');
    await page.setViewportSize({ width: w, height: h });
    await freshGame(page, { fast: true });
    const today = await dayKey(page);
    await storeAdd(page, { title: 'A fairly long quest name that wraps onto a second line', dueDate: today, dueTime: '18:30', recurrence: { kind: 'weekly', interval: 2, until: await dayKey(page, 60) } });
    await storeAdd(page, { title: 'Short quest', dueDate: await dayKey(page, 1), dueTime: '09:00' });

    await page.getByTestId('fab-add').click();
    await page.getByTestId('quickadd-input').fill('Pick up the parcel next Wednesday at 10:30am');
    await expect(page.getByTestId('quickadd-typed-due')).toBeVisible();
    await expectTouchFriendly(page, page.getByTestId('quickadd-sheet'), ['[data-testid="quickadd-typed-due"]', '[data-testid="quickadd-submit"]']);
    await shot(page, `w${w}-1-quickadd`);
    await page.getByTestId('quickadd-more').click();
    const editor = page.getByTestId('task-editor');
    await shot(page, `w${w}-2-editor-top`);
    await editor.getByRole('radiogroup', { name: 'Repeat' }).getByRole('radio', { name: 'Weekly' }).click();
    await page.getByTestId('task-editor-until').fill(await dayKey(page, 90));
    await page.getByTestId('task-editor-until').scrollIntoViewIfNeeded();
    await expectTouchFriendly(page, editor, [
      '[data-testid="task-editor-date"]',
      '[data-testid="task-editor-time"]',
      '[data-testid="task-editor-time-clear"]',
      '[data-testid="task-editor-until"]'
    ]);
    await shot(page, `w${w}-3-editor-repeat`);
    await page.getByTestId('task-editor-date').scrollIntoViewIfNeeded();
    await shot(page, `w${w}-4-editor-when`);
    await closePanels(page);

    await page.getByTestId('btn-questlog').click();
    const log = page.getByTestId('questlog-panel');
    await page.getByTestId('questlog-search').fill('quest');
    await expect(page.getByTestId('questlog-match-all')).toBeVisible();
    await expectTouchFriendly(page, log, ['[data-testid="questlog-search"]', '[data-testid="questlog-search-clear"]', '[data-testid="questlog-sort"]']);
    await shot(page, `w${w}-5-questlog-search`);
    await page.getByTestId('questlog-search-clear').click();
    await log.getByTestId('task-row').first().getByTestId('task-more').click();
    await expectTouchFriendly(page, log, ['[data-testid="task-menu-skip"]']);
    await shot(page, `w${w}-6-row-menu`);
    await closePanels(page);

    await openMenuPanel(page, 'stats');
    const map = page.getByTestId('stats-heatmap');
    await map.scrollIntoViewIfNeeded();
    await expectTouchFriendly(page, page.getByTestId('stats-panel'), []);
    await shot(page, `w${w}-7-heatmap`);
  });
}
