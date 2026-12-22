import { type Locator, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { dismissCelebrations, freshGame, taskRow, taskStatus, waitForTask } from './helpers';

/** Counts taps so each flow can assert the two-tap rule. */
function tapper() {
  let n = 0;
  return {
    tap: async (l: Locator) => {
      n++;
      await l.click();
    },
    get count() {
      return n;
    },
    reset() {
      n = 0;
    }
  };
}

async function addInTwoTaps(page: Page, openAdd: Locator, title: string): Promise<string> {
  const t = tapper();
  await t.tap(openAdd);
  await page.getByTestId('quickadd-input').fill(title); // typing, not a tap
  await t.tap(page.getByTestId('quickadd-submit'));
  expect(t.count).toBeLessThanOrEqual(2);
  return waitForTask(page, title);
}

async function completeInTwoTaps(page: Page, openLog: Locator | null, id: string): Promise<void> {
  const t = tapper();
  if (openLog) await t.tap(openLog);
  await expect(page.getByTestId('questlog-panel')).toBeVisible();
  await t.tap(taskRow(page, id).getByTestId('task-check'));
  expect(t.count).toBeLessThanOrEqual(2);
  await expect.poll(() => taskStatus(page, id)).toBe('done');
  await dismissCelebrations(page);
}

test('two-tap rule: add and complete from world, a panel and the quest log', async ({ page }) => {
  await freshGame(page);

  // From the world: + then Add.
  const worldTask = await addInTwoTaps(page, page.getByTestId('fab-add'), 'World task');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('quickadd-input')).toHaveCount(0);
  // From the world: Quests then the checkbox.
  await completeInTwoTaps(page, page.getByTestId('btn-questlog'), worldTask);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('questlog-panel')).toHaveCount(0);

  // From inside a panel (shop): header shortcuts.
  await page.getByTestId('menu-btn').click();
  await page.getByTestId('menu-shop').click();
  await expect(page.getByTestId('shop-panel')).toBeVisible();
  const shopTask = await addInTwoTaps(page, page.getByTestId('panel-add-task'), 'Shop task');
  await page.keyboard.press('Escape'); // closes the quick-add sheet, shop stays
  await expect(page.getByTestId('shop-panel')).toBeVisible();
  await completeInTwoTaps(page, page.getByTestId('panel-questlog'), shopTask);

  // From the quest log itself: add with the header shortcut, complete with one tap.
  await expect(page.getByTestId('questlog-panel')).toBeVisible();
  const logTask = await addInTwoTaps(page, page.getByTestId('questlog-panel').getByLabel('Add a task'), 'Log task');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('questlog-panel')).toBeVisible();
  await completeInTwoTaps(page, null, logTask);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // Next-up chip completes in a single tap.
  const nextTask = await addInTwoTaps(page, page.getByTestId('fab-add'), 'Next-up task');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('next-up-check')).toBeVisible();
  await page.getByTestId('next-up-check').click();
  await expect.poll(() => taskStatus(page, nextTask)).toBe('done');
  await dismissCelebrations(page);
});

test('two-tap rule holds with stacked toasts: panel header shortcuts stay tappable', async ({ page }) => {
  await freshGame(page, { fast: true });
  // The stack itself is what matters here. Toasts from real completions leave on their own clock (6 s, or 4 s after
  // the celebration), which a slow machine can use up before the first tap: these stay until the test is over.
  await page.evaluate(() => {
    const ui = (window.__tidy as Record<string, { getState: () => { toast: (t: unknown) => void } }>).ui.getState();
    const action = { label: 'Undo', run: () => undefined };
    for (const text of ['Nice! +60 coins, +4 stars', 'Nice! +72 coins, +4 stars', 'New unlock ready in the Star Tree: Blossom Key!']) {
      ui.toast({ text, tone: 'reward', ttlMs: 10 * 60_000, action });
    }
  });
  await expect(page.locator('.ui-toast')).toHaveCount(3);
  for (const entry of ['travel', 'shop', 'starTree']) {
    await page.getByTestId('menu-btn').click();
    await page.getByTestId(`menu-${entry}`).click();
    // `trial` runs the full actionability check, including "nothing else would receive the tap".
    for (const id of ['panel-add-task', 'panel-questlog']) await page.getByTestId(id).click({ trial: true, timeout: 2000 });
    await page.getByRole('button', { name: 'Close' }).last().click({ timeout: 2000 });
    await expect(page.locator('.ti-panel')).toHaveCount(0);
  }
});
