/** Shared helpers for the Tidy Isles end-to-end suite. */
import { expect, type Locator, type Page } from '@playwright/test';

type StoreName = 'quests' | 'progress' | 'villagers' | 'world' | 'avatar' | 'ui' | 'settings';

/** Open the game with the automation hooks installed and wait until it has booted. */
export async function openGame(page: Page, opts: { freezeNoon?: boolean; fast?: boolean } = {}): Promise<void> {
  await page.goto('/?e2e');
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean(document.querySelector('.ui-root')));
  if (opts.freezeNoon !== false) await freezeAtNoon(page);
  if (opts.fast) await fastMode(page);
}

/**
 * Low graphics + reduced motion: the same flows, with shorter animations so long specs stay quick
 * under software WebGL. (Specs that check the default experience don't use it.)
 */
export async function fastMode(page: Page): Promise<void> {
  await page.evaluate(() => {
    const st = (window.__tidy as Record<string, { getState: () => { update: (p: Record<string, unknown>) => void } }>).settings.getState();
    st.update({ quality: 'low', motionPreference: 'reduced' });
  });
}

/** Freeze the game clock at 12:00 local time of the (possibly offset) current day for determinism. */
export async function freezeAtNoon(page: Page, dayOffset = 0, hour = 12): Promise<void> {
  await page.evaluate(
    ([offset, h]) => {
      const t = window.__tidy as { setFrozenTime: (ms: number | null) => void };
      const d = new Date();
      d.setDate(d.getDate() + offset);
      d.setHours(h, 0, 0, 0);
      t.setFrozenTime(d.getTime());
    },
    [dayOffset, hour] as const
  );
}

/** Read a slice of a store's state (the selector is serialized and run in the page). */
export async function readStore<T>(page: Page, store: StoreName, select: string): Promise<T> {
  return page.evaluate(
    ([s, sel]) => {
      const st = (window.__tidy as Record<string, { getState: () => unknown }>)[s].getState();
      return new Function('s', `return (${sel});`)(st) as unknown;
    },
    [store, select] as const
  ) as Promise<T>;
}

export const coins = (page: Page) => readStore<number>(page, 'progress', 's.coins');
export const stars = (page: Page) => readStore<number>(page, 'progress', 's.stars');

/** Skip onboarding via its Skip button (used by specs that don't test onboarding). */
export async function skipOnboarding(page: Page): Promise<void> {
  const onb = page.getByTestId('onboarding');
  await expect(onb).toBeVisible();
  await page.getByTestId('onboarding-skip').click();
  await expect(onb).toHaveCount(0);
}

/** Fresh game, onboarding skipped, clock frozen at noon. */
export async function freshGame(page: Page, opts: { fast?: boolean } = {}): Promise<void> {
  await openGame(page, opts);
  await skipOnboarding(page);
}

/** Dismiss every queued celebration card. Returns the kinds that were shown. */
export async function dismissCelebrations(page: Page, settleMs = 700): Promise<string[]> {
  const kinds: string[] = [];
  const cel = page.getByTestId('celebration');
  // Celebrations are batched per tick; give the queue a moment to fill before deciding it's empty.
  let idle = 0;
  while (idle <= settleMs) {
    if ((await cel.count()) > 0) {
      const kind = await cel.getAttribute('data-kind').catch(() => null);
      if (kind) kinds.push(kind);
      await page.getByTestId('celebration-dismiss').click({ timeout: 5000 }).catch(() => undefined);
      await page.waitForTimeout(120);
      idle = 0;
    } else {
      await page.waitForTimeout(100);
      idle += 100;
    }
  }
  return kinds;
}

/** Wait until a celebration of the given kind is on screen. */
export async function expectCelebration(page: Page, kind: string | RegExp): Promise<void> {
  const cel = page.getByTestId('celebration');
  await expect(cel).toBeVisible();
  await expect(cel).toHaveAttribute('data-kind', kind);
}

/** Close whatever panel / sheet is open. */
export async function closePanels(page: Page): Promise<void> {
  await page.evaluate(() => {
    const ui = (window.__tidy as Record<string, { getState: () => { closeAll: () => void } }>).ui.getState();
    ui.closeAll();
  });
}

/** Open a panel through the Island Menu. */
export async function openMenuPanel(page: Page, entry: string): Promise<void> {
  await page.getByTestId('menu-btn').click();
  await page.getByTestId(`menu-${entry}`).click();
}

/** Add a task through the quick-add sheet (+ button). Returns the new task id. */
export async function quickAdd(page: Page, title: string, size: 'S' | 'M' | 'L' = 'S'): Promise<string> {
  await page.getByTestId('fab-add').click();
  return fillQuickAdd(page, title, size, true);
}

/** Fill the visible quick-add form and submit it; optionally close the sheet afterwards. */
export async function fillQuickAdd(page: Page, title: string, size: 'S' | 'M' | 'L' = 'S', close = false): Promise<string> {
  const input = page.getByTestId('quickadd-input');
  await input.fill(title);
  const sizeBtn = page.getByTestId(`quickadd-size-${size}`);
  if (await sizeBtn.count()) await sizeBtn.click();
  await page.getByTestId('quickadd-submit').click();
  const id = await waitForTask(page, title);
  if (close) await page.keyboard.press('Escape');
  return id;
}

/** Wait until a task with this title exists; returns its id. */
export async function waitForTask(page: Page, title: string): Promise<string> {
  const handle = await page.waitForFunction((t) => {
    const q = (window.__tidy as Record<string, { getState: () => { tasks: { id: string; title: string }[] } }>).quests.getState();
    return q.tasks.find((x) => x.title === t)?.id ?? null;
  }, title);
  return (await handle.jsonValue()) as string;
}

export function taskRow(page: Page, id: string): Locator {
  return page.locator(`[data-testid="task-row"][data-task-id="${id}"]`);
}

export async function taskStatus(page: Page, id: string): Promise<string | undefined> {
  return readStore<string | undefined>(page, 'quests', `s.tasks.find((t) => t.id === ${JSON.stringify(id)})?.status`);
}

/** Bulk: add and complete tasks through the store (only where the spec allows store shortcuts). */
export async function storeCompleteTasks(page: Page, sizes: ('S' | 'M' | 'L')[], prefix = 'Bulk task'): Promise<void> {
  await page.evaluate(
    ([list, p]) => {
      const q = (window.__tidy as Record<string, { getState: () => { addTask: (d: unknown) => { id: string }; completeTask: (id: string) => unknown } }>).quests;
      list.forEach((size, i) => {
        const t = q.getState().addTask({ title: `${p} ${i + 1}`, size });
        q.getState().completeTask(t.id);
      });
    },
    [sizes, prefix] as const
  );
}
