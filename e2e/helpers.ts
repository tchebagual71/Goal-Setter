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

/**
 * Read a slice of a store's state; `select` is an expression over the state `s`. Sent as source text, which the
 * browser runs for the test (building a function inside the page would be blocked by the Content-Security-Policy).
 */
export async function readStore<T>(page: Page, store: StoreName, select: string): Promise<T> {
  return page.evaluate<T>(`((s) => (${select}))(window.__tidy[${JSON.stringify(store)}].getState())`);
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

/**
 * Undo from the toast while the celebration is still up, as a player can: a tap on the toast goes through the overlay.
 * The toast is held for as long as a celebration shows, and leaves 4 s of real time after the last card closes; dismissing
 * the cards first turns the click into a race that a busy machine loses.
 */
export async function undoFromToast(page: Page, toasts: Page | Locator = page): Promise<void> {
  await expect(page.getByTestId('celebration')).toBeVisible();
  const undo = toasts.getByTestId('toast-undo').first();
  await expect(undo).toBeVisible();
  const box = await undo.boundingBox();
  if (!box) throw new Error('The undo toast has no box');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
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

type Area = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Where the player is: out on an island or inside their home. */
export const worldLocation = (page: Page) => readStore<'island' | 'home'>(page, 'world', 's.location');

/** Step into the finished home (test hook: no walking to the door) and wait for the door fade to finish. */
export async function goHome(page: Page): Promise<void> {
  expect(await page.evaluate(() => (window.__tidy as { enterHome: () => boolean }).enterHome())).toBe(true);
  await expect.poll(() => readStore<boolean>(page, 'world', "s.location === 'home' && !s.traveling")).toBe(true);
}

/** Stand the player right in front of the home plot's door (Sprout Cove). */
export async function standAtHomeDoor(page: Page): Promise<void> {
  await page.evaluate(() => {
    const t = window.__tidy as {
      islandLayout: (id: string) => { home?: { x: number; z: number } };
      homeDoorFront: (h: { x: number; z: number }) => { x: number; z: number };
      player: { x: number; z: number };
    };
    const home = t.islandLayout('sprout-cove').home;
    if (!home) throw new Error('Sprout Cove has no home plot');
    const d = t.homeDoorFront(home);
    t.player.x = d.x;
    t.player.z = d.z;
  });
}

/**
 * With the decorate toolbar open, move the ghost (world:groundTap, as tapping the ground does) over the
 * cells of `area`, nearest the middle first, until the Place button enables.
 */
export async function findPlaceableCell(page: Page, area: Area): Promise<void> {
  const place = page.getByTestId('decorate-place');
  if (await place.isEnabled()) return;
  const cx = Math.round((area.minX + area.maxX) / 2);
  const cz = Math.round((area.minZ + area.maxZ) / 2);
  const cells: [number, number][] = [];
  for (let x = area.minX; x <= area.maxX; x++) for (let z = area.minZ; z <= area.maxZ; z++) cells.push([x, z]);
  cells.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz));
  for (const [x, z] of cells) {
    await page.evaluate(([gx, gz]) => (window.__tidy as { bus: { emit: (e: string, p: unknown) => void } }).bus.emit('world:groundTap', { x: gx, z: gz }), [x, z] as const);
    if (await place.isEnabled()) return;
  }
  await expect(place).toBeEnabled();
}

/** The 6×6 starter room (cells), matching progression's homeRoomArea(0). */
export const HOME_ROOM_0: Area = { minX: -3, maxX: 2, minZ: -5, maxZ: 0 };
