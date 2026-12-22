import { expect, test } from './fixtures';
import { dismissCelebrations, freshGame, quickAdd, readStore, taskRow, taskStatus } from './helpers';

interface T {
  id: string;
  title: string;
  status: string;
  dueDate: string | null;
  recurrence: { kind: string } | null;
  subtasks: { title: string; done: boolean }[];
  size: string;
}

test('task editor: detailed recurring task with subtasks; completing spawns the next one; undo removes it', async ({ page }) => {
  await freshGame(page, { fast: true });

  // Quick-add → "More details" opens the full editor with the typed title.
  await page.getByTestId('fab-add').click();
  await page.getByTestId('quickadd-input').fill('Water the plants');
  await page.getByTestId('quickadd-more').click();
  const editor = page.getByTestId('task-editor');
  await expect(editor).toBeVisible();
  await expect(page.getByTestId('task-editor-title')).toHaveValue('Water the plants');
  await editor.getByLabel('Notes').fill('The fern is thirsty');
  await editor.getByRole('radiogroup', { name: 'Size' }).getByRole('radio', { name: /M/ }).click();
  await editor.getByRole('radiogroup', { name: 'Repeat' }).getByRole('radio', { name: 'Daily' }).click();
  for (const step of ['Fern', 'Basil']) {
    await editor.getByLabel('New step').fill(step);
    await editor.getByLabel('New step').press('Enter');
  }
  await page.getByTestId('task-editor-save').click();
  await expect(editor).toHaveCount(0);

  const tasks = () => readStore<T[]>(page, 'quests', 's.tasks');
  await expect.poll(async () => (await tasks()).length).toBe(1);
  const [task] = await tasks();
  expect(task).toMatchObject({ title: 'Water the plants', size: 'M', recurrence: { kind: 'daily' } });
  expect(task.subtasks.map((s) => s.title)).toEqual(['Fern', 'Basil']);

  // Complete from the quest log → next daily instance appears.
  await page.getByTestId('btn-questlog').click();
  await taskRow(page, task.id).getByTestId('task-check').click();
  await expect.poll(() => taskStatus(page, task.id)).toBe('done');
  await dismissCelebrations(page, 300);
  await expect.poll(async () => (await tasks()).filter((t) => t.status === 'open' && t.title === 'Water the plants').length).toBe(1);
  const next = (await tasks()).find((t) => t.status === 'open')!;
  expect(next.dueDate).not.toBeNull();
  expect(next.subtasks.every((s) => !s.done)).toBe(true);

  // Undo from the Done tab: the task reopens and the spawned instance disappears.
  await page.getByTestId('questlog-tab-done').click();
  await taskRow(page, task.id).getByTestId('task-undo').click();
  await expect.poll(() => taskStatus(page, task.id)).toBe('open');
  await expect.poll(async () => (await tasks()).length).toBe(1);
  expect(await readStore<number>(page, 'progress', 's.coins')).toBe(0);
});

test('task editor: "Do it today" pins an undated quest to Today for this day, and takes it off again', async ({ page }) => {
  await freshGame(page, { fast: true });
  await quickAdd(page, 'Oil the squeaky door');
  const badge = page.getByTestId('btn-questlog').locator('.ui-badge');
  await expect(badge).toHaveCount(0);
  const toggle = async (expected: 'true' | 'false') => {
    await page.locator('.hud-nextup__title').click();
    const pin = page.getByTestId('task-editor-pin-today');
    await pin.click();
    await expect(pin).toHaveAttribute('aria-checked', expected);
    expect((await pin.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (process.env.E2E_SHOTS) {
      await pin.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.E2E_SHOTS}/editor-pin-${test.info().project.name}-${expected}.png` });
    }
    await page.getByTestId('task-editor-save').click();
  };
  await toggle('true');
  await expect(badge).toContainText('1');
  await expect(badge).toContainText('for today');
  expect((await readStore<T[]>(page, 'quests', 's.tasks'))[0]!.dueDate).toBeNull();
  await toggle('false');
  await expect(badge).toHaveCount(0);
});

test('keyboard: N adds, Q opens the quest log, Escape dismisses the celebration', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'hardware keyboard shortcuts are a desktop feature');
  await freshGame(page, { fast: true });
  await page.locator('body').click({ position: { x: 5, y: 300 } }).catch(() => undefined);
  await page.keyboard.press('n');
  await expect(page.getByTestId('quickadd-input')).toBeFocused();
  await page.keyboard.type('Answer one email');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await readStore<T[]>(page, 'quests', 's.tasks')).length).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('quickadd-input')).toHaveCount(0);
  await page.keyboard.press('q');
  await expect(page.getByTestId('questlog-panel')).toBeVisible();
  const id = (await readStore<T[]>(page, 'quests', 's.tasks'))[0].id;
  await taskRow(page, id).getByTestId('task-check').focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('celebration')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('celebration')).toHaveCount(0);
  await expect.poll(() => taskStatus(page, id)).toBe('done');
});
