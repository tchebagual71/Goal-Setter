/**
 * The interface itself: accessibility of every surface (axe), touch targets, the quest log's touch gestures,
 * long lists, and the hooks reward effects rely on (GDD "UI design system").
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { type CDPSession, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { closePanels, dismissCelebrations, freshGame, quickAdd, readStore, taskRow, taskStatus } from './helpers';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

interface Finding {
  id: string;
  impact: string | null;
  nodes: string[];
}

/** Run axe on the interface (WCAG 2.1 A + AA). The page's policy forbids injected script tags; evaluated source is fine. */
async function axe(page: Page, where: string): Promise<string[]> {
  if (!(await page.evaluate('typeof window.axe === "object"'))) await page.evaluate(AXE);
  const found = await page.evaluate<Finding[]>(`
    axe.run(document.querySelector('.ui-root'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      .then((r) => r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\\n').slice(1, 3).join(' | ')) })))
  `);
  return found.flatMap((v) => v.nodes.map((n) => `${where}: ${v.id} (${v.impact}) ${n}`));
}

/** Controls smaller than 44 px inside `scope` (a control may be drawn smaller as long as its hit area is not). */
async function smallTargets(page: Page, scope: string): Promise<string[]> {
  return page.evaluate<string[]>(`
    [...document.querySelectorAll(${JSON.stringify(scope)} + ' button, ' + ${JSON.stringify(scope)} + ' [role="tab"], ' + ${JSON.stringify(scope)} + ' select, ' + ${JSON.stringify(scope)} + ' input')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        const after = getComputedStyle(el, '::after');
        const out = (v) => Math.max(0, -parseFloat(v) || 0);
        const grows = after.content !== 'none' && after.position === 'absolute';
        const w = r.width + (grows ? out(after.left) + out(after.right) : 0);
        const h = r.height + (grows ? out(after.top) + out(after.bottom) : 0);
        return w < 43.5 || h < 43.5;
      })
      .map((el) => (el.getAttribute('data-testid') || el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40))
  `);
}

async function seed(page: Page): Promise<void> {
  await page.evaluate(`(() => {
    const q = window.__tidy.quests.getState();
    const day = (n) => { const d = new Date(Date.now()); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    q.addTask({ title: 'Return library books', category: 'errands', dueDate: day(-1) });
    q.addTask({ title: 'Call the dentist', category: 'health', dueDate: day(0), dueTime: '15:00' });
    q.addTask({ title: 'Finish the quarterly report draft', size: 'L', category: 'work', dueDate: day(0), notes: 'Numbers from Sam', subtasks: [{ id: 's1', title: 'Outline', done: true }, { id: 's2', title: 'Charts', done: false }] });
    q.addTask({ title: 'Sketch the harbour', category: 'creative' });
    q.addTask({ title: 'Plan the picnic', category: 'social', dueDate: day(3) });
    const done = q.addTask({ title: 'Water the herbs', category: 'home', dueDate: day(0) });
    q.completeTask(done.id);
    q.addGoal({ title: 'Read 12 books', emoji: '📚' });
  })()`);
  await dismissCelebrations(page);
}

test('axe: no WCAG A/AA violations on any surface', async ({ page }) => {
  test.slow();
  await freshGame(page, { fast: true });
  await seed(page);
  const problems: string[] = [];
  const sweep = async (name: string) => {
    // Let the sheet finish its entrance: a half-faded sheet reads as low contrast.
    await page.waitForTimeout(350);
    problems.push(...(await axe(page, name)));
  };

  await sweep('world + HUD');

  await page.getByTestId('fab-add').click();
  await page.getByTestId('quickadd-input').fill('Buy oat milk tomorrow 9am');
  await sweep('quick add');
  await page.getByTestId('quickadd-more').click();
  await sweep('task editor');
  await closePanels(page);

  await page.getByTestId('btn-questlog').click();
  for (const tab of ['today', 'anytime', 'upcoming', 'all', 'goals', 'done']) {
    await page.getByTestId(`questlog-tab-${tab}`).click();
    await sweep(`quest log / ${tab}`);
  }
  await page.getByTestId('questlog-tab-today').click();
  await page.getByTestId('questlog-filter-toggle').click();
  await page.getByTestId('task-more').first().click();
  await sweep('quest log / filters + row menu');
  await closePanels(page);

  await page.getByTestId('menu-btn').click();
  await sweep('island menu');
  const entries = await page.locator('.mn-tile').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid') as string));
  expect(entries.length).toBe(12);
  await closePanels(page);
  for (const entry of entries) {
    if (entry === 'menu-decorate') continue; // leaves the HUD for decorate mode; covered by its own spec
    await page.getByTestId('menu-btn').click();
    await page.getByTestId(entry).click();
    await sweep(entry);
    await closePanels(page);
    await expect(page.locator('.ti-backdrop'), `${entry} closes`).toHaveCount(0);
  }
  expect(problems).toEqual([]);
});

test('touch targets: the quest log, quick add and the menu are all at least 44 px', async ({ page }) => {
  await freshGame(page, { fast: true });
  await seed(page);
  await page.getByTestId('fab-add').click();
  expect(await smallTargets(page, '[data-testid="panel-add-task"]'), 'quick add').toEqual([]);
  await closePanels(page);
  await page.getByTestId('btn-questlog').click();
  await page.getByTestId('questlog-filter-toggle').click();
  expect(await smallTargets(page, '[data-testid="questlog-panel"]'), 'quest log').toEqual([]);
  await page.getByTestId('questlog-tab-done').click();
  expect(await smallTargets(page, '[data-testid="questlog-panel"]'), 'quest log / done').toEqual([]);
  await closePanels(page);
  await page.getByTestId('menu-btn').click();
  expect(await smallTargets(page, '.mn-panel'), 'menu').toEqual([]);
});

test('hooks for reward effects: counters and check-off controls carry stable attributes', async ({ page }) => {
  await freshGame(page, { fast: true });
  const id = await quickAdd(page, 'Hooked task');
  for (const kind of ['coins', 'stars', 'level', 'streak']) {
    const el = page.locator(`[data-fx="${kind}"]`);
    await expect(el, kind).toHaveCount(1);
    await expect(el).toHaveAttribute('data-testid', `hud-${kind}`);
    await expect(el).toHaveAttribute('data-value', /^\d+$/);
    await expect(el.locator('[data-fx-icon]'), `${kind} icon`).toHaveCount(1);
    await expect(el.locator('[data-fx-number]'), `${kind} number`).toHaveCount(1);
  }
  // Next up and the quest-log row both expose the same task's check-off control.
  await expect(page.locator(`[data-fx="next-up"] [data-fx="task-check"][data-task-id="${id}"]`)).toHaveCount(1);
  await page.getByTestId('btn-questlog').click();
  await expect(taskRow(page, id).locator(`[data-fx="task-check"][data-task-id="${id}"]`)).toHaveCount(1);
  // The wallet shows the true value as text once nothing is in the air.
  const coins = await readStore<number>(page, 'progress', 's.coins');
  await expect(page.locator('[data-fx="coins"] [data-fx-number]')).toHaveText(String(coins));
});

test('the paper follows the island light: phase on <html>, theme colour in step', async ({ page }) => {
  await freshGame(page, { fast: true });
  await expect(page.locator('html')).toHaveAttribute('data-phase', 'day');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#8fd3c7');
});

test('1,000 tasks: the log opens with a first page, loads more on scroll, and checking off still works', async ({ page }) => {
  test.slow();
  await freshGame(page, { fast: true });
  await page.evaluate(`(() => {
    const q = window.__tidy.quests.getState();
    for (let i = 0; i < 1000; i++) q.addTask({ title: 'Task number ' + (i + 1) });
  })()`);
  await page.getByTestId('btn-questlog').click();
  await page.getByTestId('questlog-tab-all').click();
  const rows = page.getByTestId('task-row');
  await expect(rows.first()).toBeVisible();
  const first = await rows.count();
  expect(first).toBeGreaterThan(0);
  expect(first).toBeLessThanOrEqual(120);
  // Scrolling to the end of what is there brings the next page, and so on to the last task.
  const body = page.locator('[data-testid="questlog-panel"] .ti-panel__body');
  await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect.poll(() => rows.count()).toBeGreaterThan(first);
  for (let i = 0; i < 40 && (await rows.count()) < 1000; i++) {
    await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await page.waitForTimeout(60);
  }
  expect(await rows.count()).toBe(1000);
  await body.evaluate((el) => el.scrollTo(0, 0));
  const id = (await rows.first().getAttribute('data-task-id')) as string;
  await rows.first().getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, id)).toBe('done');
  await expect(taskRow(page, id)).toHaveCount(0);
});

/* ---- touch gestures (phones) ---- */

async function drag(cdp: CDPSession, from: { x: number; y: number }, to: { x: number; y: number }, steps = 8): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }] });
    await new Promise((r) => setTimeout(r, 16));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function centre(page: Page, selector: string): Promise<{ x: number; y: number; w: number }> {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`${selector} has no box`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width };
}

test('swipe a quest right to finish it, left to move it to tomorrow (with a way back)', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'touch gesture');
  await freshGame(page);
  const a = await quickAdd(page, 'Swipe me done');
  const b = await quickAdd(page, 'Swipe me later');
  const cdp = await page.context().newCDPSession(page);
  await page.getByTestId('btn-questlog').click();
  await page.getByTestId('questlog-tab-all').click();
  // First visit on a touch device: one line says the gesture exists.
  await expect(page.getByTestId('swipe-hint')).toBeVisible();

  // A vertical drag over a row scrolls; it never acts on the row.
  let p = await centre(page, `[data-task-id="${a}"] .ql-row__body`);
  await drag(cdp, p, { x: p.x + 10, y: p.y - 120 });
  expect(await taskStatus(page, a)).toBe('open');

  p = await centre(page, `[data-task-id="${b}"] .ql-row__body`);
  await drag(cdp, p, { x: p.x - 220, y: p.y + 4 });
  await expect.poll(() => readStore<string | null>(page, 'quests', `s.tasks.find((t) => t.id === ${JSON.stringify(b)}).dueDate`)).not.toBeNull();
  await expect(page.getByTestId('swipe-hint')).toHaveCount(0);
  await page.getByTestId('toast-action').click();
  await expect.poll(() => readStore<string | null>(page, 'quests', `s.tasks.find((t) => t.id === ${JSON.stringify(b)}).dueDate`)).toBeNull();

  p = await centre(page, `[data-task-id="${a}"] .ql-row__body`);
  await drag(cdp, p, { x: p.x + 220, y: p.y + 4 });
  await expect.poll(() => taskStatus(page, a)).toBe('done');
  await expect(taskRow(page, a)).toHaveCount(0);
  // Exact undo brings it back.
  await page.getByTestId('toast-undo').first().click();
  await expect.poll(() => taskStatus(page, a)).toBe('open');
  await expect(taskRow(page, a)).toHaveCount(1);
  await dismissCelebrations(page);
});

test('a sheet can be pulled down by its header to close; a short pull springs back', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'touch gesture');
  await freshGame(page);
  const cdp = await page.context().newCDPSession(page);
  await page.getByTestId('btn-questlog').click();
  const panel = page.getByTestId('questlog-panel');
  await expect(panel).toBeVisible();
  await page.waitForTimeout(350);
  const grab = await centre(page, '[data-testid="questlog-panel"] .ti-panel__title');
  await drag(cdp, grab, { x: grab.x, y: grab.y + 40 });
  await page.waitForTimeout(400);
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((el) => (el as HTMLElement).style.transform)).toBe('');
  await drag(cdp, grab, { x: grab.x, y: grab.y + 260 });
  await expect(panel).toHaveCount(0);
});
