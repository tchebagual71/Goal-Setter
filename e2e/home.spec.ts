import { expect, test } from './fixtures';
import { dismissCelebrations, findPlaceableCell, freshGame, HOME_ROOM_0, openGame, openMenuPanel, readStore, standAtHomeDoor, storeCompleteTasks, worldLocation } from './helpers';

const homeTasks = (page: import('@playwright/test').Page) => readStore<number>(page, 'progress', 's.home.tasksBest');

test('home: real tasks build it stage by stage, then it can be entered, decorated and persists', async ({ page }) => {
  test.setTimeout(120_000);
  await freshGame(page, { fast: true });

  // Fresh save: a staked plot. The HUD hint counts down and the plot explains itself.
  const hint = page.getByTestId('home-hint');
  await expect(hint).toBeVisible();
  await expect(hint).toHaveAttribute('data-remaining', '10');
  await expect(hint).toHaveAttribute('aria-label', /Home: 10 more tasks/);
  expect(await homeTasks(page)).toBe(0);
  await standAtHomeDoor(page);
  const action = page.getByTestId('action-btn');
  await expect(action).toHaveText(/Home plot/);
  await action.click();
  await expect(page.getByText('Home: 0 of 2 tasks to the next stage').first()).toBeVisible();
  expect(await worldLocation(page)).toBe('island');

  // Stage 1 (foundation) at 2 tasks, stage 2 (frame) at 5, finished at 10 — each with its own celebration.
  const stages: number[] = [];
  await page.exposeFunction('__homeStage', (n: number) => void stages.push(n));
  await page.evaluate(() => {
    const t = window.__tidy as { bus: { on: (e: string, f: (p: { stage: number }) => void) => void } };
    t.bus.on('home:stageChanged', (e) => (window as unknown as { __homeStage: (n: number) => void }).__homeStage(e.stage));
  });
  // Cards also move on by themselves, so count the ones the game shows instead of the ones the test managed to tap away.
  const cards: string[] = [];
  await page.exposeFunction('__card', (kind: string) => void cards.push(kind));
  await page.evaluate(() => {
    const t = window.__tidy as { bus: { on: (e: string, f: (p: { kind: string }) => void) => void } };
    t.bus.on('celebration:start', (e) => (window as unknown as { __card: (k: string) => void }).__card(e.kind));
  });
  const homeCards = () => cards.filter((k) => k === 'home').length;
  for (const [count, stage, remaining] of [
    [2, 1, '8'],
    [3, 2, '5']
  ] as const) {
    await storeCompleteTasks(page, Array.from({ length: count }, () => 'S' as const), `Stage ${stage} chore`);
    await dismissCelebrations(page, 300);
    await expect.poll(homeCards).toBe(stage);
    await expect(hint).toHaveAttribute('data-remaining', remaining);
    expect(stages.at(-1)).toBe(stage);
  }
  // Not finished yet: the door does not open.
  expect(await page.evaluate(() => (window.__tidy as { enterHome: () => boolean }).enterHome())).toBe(false);

  await storeCompleteTasks(page, ['S', 'S', 'S', 'S', 'S'], 'Last chore');
  await dismissCelebrations(page, 300);
  await expect.poll(homeCards).toBe(3);
  expect(stages).toEqual([1, 2, 3]);
  await expect(hint).toHaveCount(0);

  // Undoing a task never un-builds the home.
  await page.evaluate(() => {
    const q = (window.__tidy as { quests: { getState: () => { tasks: { id: string; status: string }[]; uncompleteTask: (id: string) => boolean } } }).quests.getState();
    const done = q.tasks.find((t) => t.status === 'done');
    if (done) q.uncompleteTask(done.id);
  });
  expect(await homeTasks(page)).toBe(10);

  // Enter through the door with the action button.
  await standAtHomeDoor(page);
  await expect(action).toHaveText(/Go home/);
  await action.click();
  await expect.poll(() => worldLocation(page)).toBe('home');
  await expect.poll(() => readStore<boolean>(page, 'world', 's.traveling')).toBe(false);
  await expect(action).toHaveText(/Go outside/);

  // Decorate inside: furniture goes down in the room; the Home style control repaints the walls.
  await openMenuPanel(page, 'decorate');
  const indoor = page.locator('[data-testid^="inventory-item-"][data-place="indoor"]').first();
  const itemId = ((await indoor.getAttribute('data-testid')) ?? '').replace('inventory-item-', '');
  await indoor.click();
  await expect(page.getByTestId('decorate-toolbar')).toBeVisible();
  await findPlaceableCell(page, HOME_ROOM_0);
  await page.getByTestId('decorate-place').click();
  await expect.poll(() => readStore<number>(page, 'progress', 's.placed.length')).toBe(1);
  expect(await readStore<string>(page, 'progress', 's.placed[0].islandId')).toBe('home');

  await page.getByTestId('home-style-btn').click();
  await expect(page.getByTestId('home-style-panel')).toBeVisible();
  await page.getByTestId('home-wall-mint').click();
  await expect(page.getByTestId('home-wall-mint')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('home-floor-checker').click();
  expect(await readStore<{ wall: number; floor: number }>(page, 'progress', '({ wall: s.home.wall, floor: s.home.floor })')).toEqual({ wall: 1, floor: 1 });
  await page.getByTestId('decorate-done').click();
  await expect(page.getByTestId('decorate-toolbar')).toHaveCount(0);

  // Garden pieces are refused indoors with a nudge, not an error.
  expect(await page.evaluate(() => (window.__tidy as { progress: { getState: () => { placeItem: (...a: unknown[]) => unknown } } }).progress.getState().placeItem('__nope__', 'home', 1, -2, 0))).toBeNull();

  // Out through the door, and back in.
  await page.evaluate(() => {
    const t = window.__tidy as { player: { x: number; z: number } };
    t.player.x = -0.5;
    t.player.z = -0.3;
  });
  await expect(action).toHaveText(/Go outside/);
  await action.click();
  await expect.poll(() => worldLocation(page)).toBe('island');
  await expect.poll(() => readStore<boolean>(page, 'world', 's.traveling')).toBe(false);
  await expect(action).toHaveText(/Go home/);
  await action.click();
  await expect.poll(() => worldLocation(page)).toBe('home');
  await expect.poll(() => readStore<boolean>(page, 'world', 's.traveling')).toBe(false);

  // Saved while indoors: a reload wakes up at home with everything in place.
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
  await openGame(page, { fast: true });
  expect(await worldLocation(page)).toBe('home');
  expect(await homeTasks(page)).toBe(10);
  expect(await readStore<{ itemId: string; islandId: string }[]>(page, 'progress', 's.placed.map((p) => ({ itemId: p.itemId, islandId: p.islandId }))')).toEqual([{ itemId, islandId: 'home' }]);
  expect(await readStore<number>(page, 'progress', 's.home.wall')).toBe(1);
  await expect(page.getByTestId('action-btn')).toHaveText(/Go outside/);
  await expect(page.getByTestId('home-hint')).toHaveCount(0);

  // Travel from inside steps outside first.
  await openMenuPanel(page, 'travel');
  expect(await worldLocation(page)).toBe('island');
});

test('home: an old save with furniture out on the island gets it packed for the new home', async ({ page }) => {
  await freshGame(page, { fast: true });
  const json = await page.evaluate(() => (window.__tidy as { exportSaveJson: () => string }).exportSaveJson());
  const save = JSON.parse(json) as { slices: { progression: { data: { placed: unknown[]; inventory: Record<string, number>; home?: unknown } } } };
  const data = save.slices.progression.data;
  const chair = Object.keys(data.inventory).find((id) => id.startsWith('furniture_'));
  const plant = Object.keys(data.inventory).find((id) => id.startsWith('plant_'));
  expect(chair && plant).toBeTruthy();
  delete data.inventory[chair!];
  delete data.inventory[plant!];
  delete data.home;
  data.placed = [
    { uid: 'old-1', itemId: chair, islandId: 'sprout-cove', x: 0, z: 0, rot: 0 },
    { uid: 'old-2', itemId: plant, islandId: 'sprout-cove', x: 1, z: 1, rot: 0 }
  ];
  await page.evaluate((text) => (window.__tidy as { importSaveJson: (t: string) => unknown }).importSaveJson(text), JSON.stringify(save));
  await expect(page.getByText('Your furniture is packed and waiting for your new home.').first()).toBeVisible();
  expect(await readStore<string[]>(page, 'progress', 's.placed.map((p) => p.uid)')).toEqual(['old-2']);
  expect(await readStore<number>(page, 'progress', `s.inventory[${JSON.stringify(chair)}] ?? 0`)).toBe(1);
});

test('home: wall pieces that used to stand on the floor are hung up on load', async ({ page }) => {
  await freshGame(page, { fast: true });
  const json = await page.evaluate(() => (window.__tidy as { exportSaveJson: () => string }).exportSaveJson());
  const save = JSON.parse(json) as { slices: { progression: { data: Record<string, unknown> } } };
  const data = save.slices.progression.data;
  data.home = { tasksBest: 10, wall: 0, floor: 0 };
  data.placed = [
    { uid: 'w1', itemId: 'wall_star_tapestry', islandId: 'home', x: 1, z: -3, rot: 0 },
    { uid: 'w2', itemId: 'wall_harbor_map', islandId: 'home', x: -2, z: -2, rot: 2 },
    { uid: 'f1', itemId: 'furniture_sprout_table', islandId: 'home', x: 2, z: -1, rot: 0 }
  ];
  await page.evaluate((text) => (window.__tidy as { importSaveJson: (t: string) => unknown }).importSaveJson(text), JSON.stringify(save));
  await expect(page.getByText('Your wall pieces now hang on the walls.').first()).toBeVisible();
  const placed = await readStore<{ uid: string; x: number; z: number; rot: number }[]>(page, 'progress', 's.placed');
  expect(placed.map((p) => p.uid)).toEqual(['w1', 'w2', 'f1']);
  expect(placed[2]).toMatchObject({ x: 2, z: -1 });
  for (const p of placed.slice(0, 2)) {
    const against = p.rot === 0 ? p.z === HOME_ROOM_0.minZ : p.rot === 1 ? p.x === HOME_ROOM_0.minX : p.x === HOME_ROOM_0.maxX;
    expect(against, JSON.stringify(p)).toBe(true);
  }
});
