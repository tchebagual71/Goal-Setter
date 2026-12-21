import { expect, test } from './fixtures';
import { dismissCelebrations, expectCelebration, freezeAtNoon, freshGame, readStore, stars, storeCompleteTasks } from './helpers';

const ISLANDS = [
  ['sprout-cove', 'Sprout Cove'],
  ['blossom-key', 'Blossom Key'],
  ['pebble-shoals', 'Pebble Shoals'],
  ['mossy-hollow', 'Mossy Hollow'],
  ['lantern-bay', 'Lantern Bay'],
  ['frostberry-isle', 'Frostberry Isle'],
  ['ember-mesa', 'Ember Mesa'],
  ['starfall-atoll', 'Starfall Atoll']
] as const;

test('all islands: 190+ stars over many days → claim and visit all 8 islands → build a landmark', async ({ page }) => {
  test.setTimeout(240_000);
  await freshGame(page, { fast: true });

  // Several real-task days in a row (mixed sizes), advancing the clock a day at a time to exercise streaks.
  const day: ('S' | 'M' | 'L')[] = ['L', 'L', 'M', 'L', 'S', 'L', 'L', 'M', 'L', 'L'];
  let d = 0;
  while ((await stars(page)) < 190) {
    await freezeAtNoon(page, d);
    await storeCompleteTasks(page, day, `Day ${d + 1} task`);
    d++;
    expect(d).toBeLessThan(40);
  }
  await dismissCelebrations(page, 300);
  // Skip one day: the grace day keeps the streak alive.
  const streakBefore = await readStore<number>(page, 'quests', 's.streak.current');
  expect(streakBefore).toBe(d);
  await freezeAtNoon(page, d + 1);
  await storeCompleteTasks(page, ['S'], 'After a rest day');
  await dismissCelebrations(page, 300);
  await expect.poll(() => readStore<number>(page, 'quests', 's.streak.current')).toBeGreaterThan(streakBefore);
  await expect(page.getByTestId('hud-stars')).toHaveAttribute('data-value', String(await stars(page)));

  // Claim every island in the Star Tree UI.
  await page.getByTestId('menu-btn').click();
  await page.getByTestId('menu-starTree').click();
  await expect(page.getByTestId('startree-panel')).toBeVisible();
  for (const [id] of ISLANDS.slice(1)) {
    const btn = page.getByTestId(`startree-claim-island:${id}`);
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    await expectCelebration(page, 'unlock');
    await dismissCelebrations(page, 0);
    await expect.poll(() => readStore<string[]>(page, 'progress', 's.claimedUnlocks')).toContain(`island:${id}`);
  }
  await page.keyboard.press('Escape');

  // Sail to each island through the travel map; end back home.
  for (const [id, name] of [...ISLANDS.slice(1), ISLANDS[0]]) {
    await page.getByTestId('menu-btn').click();
    await page.getByTestId('menu-travel').click();
    const dest = page.getByTestId(`travel-island-${id}`);
    await expect(dest).toHaveAttribute('data-status', 'open');
    await dest.click();
    await expect(page.getByTestId('travel-overlay')).toContainText(name);
    await expect.poll(() => readStore<string>(page, 'world', 's.currentIsland')).toBe(id);
    await expect.poll(() => readStore<boolean>(page, 'world', 's.traveling'), { timeout: 15_000 }).toBe(false);
    await dismissCelebrations(page, 0);
  }

  // A big goal made of real tasks, through the Goals UI → landmark built.
  await page.getByTestId('menu-btn').click();
  await page.getByTestId('menu-goals').click();
  const goals = page.getByTestId('goals-panel');
  await goals.getByRole('button', { name: 'New goal' }).click();
  await goals.getByLabel('Goal name').fill('Plant a herb garden');
  await goals.getByRole('button', { name: /Next: add steps/ }).click();
  for (const step of ['Buy seeds', 'Fill the planters', 'Sow the basil']) {
    await goals.getByLabel('New step').fill(step);
    await goals.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(goals.locator('.gl-steps')).toContainText(step);
  }
  await goals.getByRole('button', { name: 'Done' }).click();
  const card = goals.locator('.gl-card', { hasText: 'Plant a herb garden' });
  await expect(card).toBeVisible();
  if ((await card.locator('.gl-card__head').getAttribute('aria-expanded')) !== 'true') await card.locator('.gl-card__head').click();
  for (let i = 0; i < 3; i++) {
    await card.getByTestId('task-check').first().click();
    await expect.poll(() => readStore<number>(page, 'quests', `s.tasks.filter((t) => t.goalId && t.status === 'done').length`)).toBe(i + 1);
    await dismissCelebrations(page, 300);
  }
  // Every step is done: the goal is ready, but nothing is built until the player says so.
  await expect(card).toHaveAttribute('data-state', 'ready');
  expect(await readStore<number>(page, 'progress', 's.landmarks.length')).toBe(0);
  expect(await readStore<string>(page, 'quests', `s.goals[0].status`)).toBe('active');
  await card.getByTestId('goal-build').click();
  await expect.poll(() => readStore<number>(page, 'progress', 's.landmarks.length')).toBe(1);
  await expect.poll(() => readStore<string>(page, 'quests', `s.goals[0].status`)).toBe('complete');
  const kinds = await dismissCelebrations(page);
  expect(kinds).toContain('goal');
});
