import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { dismissCelebrations, freshGame, openGame, readStore, waitForTask } from './helpers';

const SHOTS = process.env.E2E_SHOTS;

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;

/** Let the Seasons module think that a festival is on (Snowglow Week): its chip and card row appear. */
const festivalOn = (page: Page) =>
  page.evaluate(() => (window.__tidy as Record<string, { setState: (p: unknown) => void }>).seasons.setState({ day: '2026-12-28' }));

async function box(page: Page, selector: string): Promise<Box> {
  const b = await page.locator(selector).first().boundingBox();
  if (!b) throw new Error(`${selector} is not on screen`);
  return b;
}

/**
 * Play "yesterday": move the game clock a day back, let the game notice (as its day watcher would), add tasks
 * and finish one, then save. The next real launch is then the first open of a new day.
 */
async function playYesterday(page: Page): Promise<void> {
  await page.evaluate(() => {
    const t = window.__tidy as {
      setFrozenTime: (ms: number) => void;
      bus: { emit: (e: string, p: unknown) => void };
      quests: { getState: () => { addTask: (d: unknown) => { id: string }; completeTask: (id: string) => unknown } };
      now: () => number;
    };
    const d = new Date();
    d.setDate(d.getDate() - 1);
    d.setHours(12, 0, 0, 0);
    t.setFrozenTime(d.getTime());
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    t.bus.emit('day:changed', { dayKey: key });
    const q = t.quests.getState();
    const done = q.addTask({ title: 'Water the ferns', size: 'S' });
    q.completeTask(done.id);
    for (const title of ['Call the dentist', 'Stretch for 5 minutes', 'Reply to Sam', 'Tidy one shelf']) q.addTask({ title, size: 'S', dueDate: key });
    q.addTask({ title: 'Someday: learn the ukulele', size: 'M' });
  });
  await dismissCelebrations(page);
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
}

test('welcome-back: first open of a new day shows one card that never blocks the + button', async ({ page }) => {
  await freshGame(page, { fast: true });
  // A brand-new save (and the day it was made) never shows the card, also after a reload.
  await expect(page.getByTestId('welcome-back')).toHaveCount(0);
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
  await openGame(page, { fast: true });
  await expect(page.getByTestId('welcome-back')).toHaveCount(0);

  await playYesterday(page);
  await expect(page.getByTestId('welcome-back')).toHaveCount(0);

  // Today.
  await openGame(page, { fast: true });
  const card = page.getByTestId('welcome-back');
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute('aria-modal', 'false');
  await expect(page.getByTestId('welcome-today')).toContainText('4 quests on Today');
  await expect(page.getByTestId('welcome-today')).toContainText('Tidy one shelf');
  await expect(page.getByTestId('welcome-today')).toContainText('and 1 more');
  await expect(page.getByTestId('welcome-streak')).toContainText('1-day streak');
  await expect(page.getByTestId('welcome-streak')).toContainText('grace day');
  await expect(page.getByTestId('welcome-streak')).not.toContainText(/lose|lost|miss|warning|hurry/i);
  // The world underneath is unchanged and nothing dims or blocks it.
  await expect(page.locator('.ti-backdrop')).toHaveCount(0);

  // The card stays clear of the HUD and of the bottom controls.
  const cardBox = await box(page, '[data-testid="welcome-back"]');
  const vp = page.viewportSize()!;
  expect(cardBox.x).toBeGreaterThanOrEqual(0);
  expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(vp.width);
  for (const sel of ['[data-testid="fab-add"]', '[data-testid="btn-questlog"]', '[data-testid="menu-btn"]', '[data-testid="hud-streak"]', '.hud-nextup']) {
    expect(overlaps(cardBox, await box(page, sel)), `card overlaps ${sel}`).toBe(false);
  }
  // Every button in it is a full-size target with a name.
  for (const b of await card.getByRole('button').all()) {
    const bb = (await b.boundingBox())!;
    expect(Math.round(bb.height)).toBeGreaterThanOrEqual(44);
    expect(Math.round(bb.width)).toBeGreaterThanOrEqual(44);
    expect((await b.getAttribute('aria-label')) ?? (await b.innerText())).not.toBe('');
  }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/welcome-${test.info().project.name}.png` });

  // Two taps to add, with the card showing: + (which also puts the card away), then Add.
  await page.getByTestId('fab-add').click();
  await expect(page.getByTestId('quickadd-input')).toBeFocused();
  await expect(card).toHaveCount(0);
  await page.getByTestId('quickadd-input').fill('Added past the card');
  await page.getByTestId('quickadd-submit').click();
  await waitForTask(page, 'Added past the card');
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);

  // Once per day, also across reloads.
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
  await openGame(page, { fast: true });
  await expect(page.getByTestId('fab-add')).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.getByTestId('welcome-back')).toHaveCount(0);
});

test('welcome-back: buttons go straight to the panels; Escape and the keyboard work', async ({ page }) => {
  await freshGame(page, { fast: true });
  await playYesterday(page);
  // Enough stars for the first island: something to claim in the Star Tree.
  await page.evaluate(() => (window.__tidy as { progress: { setState: (p: unknown) => void } }).progress.setState({ stars: 12 }));
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());

  await openGame(page, { fast: true });
  const card = page.getByTestId('welcome-back');
  await expect(card).toBeVisible();
  await expect(card).toBeFocused();
  await expect(page.getByTestId('welcome-claims')).toContainText('Star Tree');
  // Keyboard: Tab reaches the buttons, Enter opens the Star Tree.
  await page.getByTestId('welcome-open-startree').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('startree-panel')).toBeVisible();
  await expect(card).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
});

test('welcome-back: Escape puts the card away without opening anything', async ({ page }) => {
  await freshGame(page, { fast: true });
  await playYesterday(page);
  // Something to claim too: the card at its fullest, with all three buttons and the claim chip in the HUD.
  await page.evaluate(() => (window.__tidy as { progress: { setState: (p: unknown) => void } }).progress.setState({ stars: 12 }));
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
  await openGame(page, { fast: true });
  const card = page.getByTestId('welcome-back');
  await expect(card).toBeVisible();

  await festivalOn(page);
  await expect(page.getByTestId('welcome-seasons')).toContainText('Snowglow Week');

  // The card sits between the HUD and the bottom controls, clear of both, on small phones too.
  const project = test.info().project.name;
  const sizes = project === 'mobile' ? [[360, 640], [320, 568], [390, 640], [360, 760]] : [[1280, 800]];
  for (const [width, height] of sizes as [number, number][]) {
    await page.setViewportSize({ width, height });
    await expect(card).toBeVisible();
    const c = await box(page, '[data-testid="welcome-back"]');
    expect(c.x, `card inside the left edge at ${width}`).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width, `card inside the right edge at ${width}`).toBeLessThanOrEqual(width + 0.5);
    // Everything that can be touched stays free: the HUD, the dock, the joystick and the zoom button above it.
    for (const s of ['[data-testid="menu-btn"]', '[data-testid="hud-streak"]', '.hud-clock', '.hud-nextup', '[data-testid="fab-add"]', '[data-testid="btn-questlog"]', '[data-testid="zoom-btn"]', ...(project === 'mobile' ? ['[data-testid="joystick"]'] : [])])
      expect.soft(overlaps(c, await box(page, s)), `the card covers ${s} at ${width}x${height}`).toBe(false);
    // The title and the buttons are always in view; only the list in between scrolls, and it keeps a readable height.
    for (const s of ['.wb-head', '.wb-actions']) {
      const part = await box(page, s);
      expect.soft(part.y >= c.y - 0.5 && part.y + part.height <= c.y + c.height + 0.5, `${s} inside the card at ${width}x${height}`).toBe(true);
    }
    expect.soft((await box(page, '.wb-body')).height, `readable body at ${width}x${height}`).toBeGreaterThanOrEqual(48);
    for (const id of ['welcome-close', 'welcome-open-quests']) {
      const b = await box(page, `[data-testid="${id}"]`);
      expect(b.height, `${id} tap height at ${width}`).toBeGreaterThanOrEqual(44);
      expect(b.width, `${id} tap width at ${width}`).toBeGreaterThanOrEqual(44);
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/welcome-${width}x${height}.png` });
  }

  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  expect(await readStore<string | null>(page, 'ui', 's.panel')).toBeNull();
  // The quest log is still two taps from done.
  await page.getByTestId('btn-questlog').click();
  await expect(page.getByTestId('questlog-panel')).toBeVisible();
});

test('seasons: the festival row on the card and the menu tile open the Seasons panel', async ({ page }) => {
  await freshGame(page, { fast: true });
  await playYesterday(page);
  await openGame(page, { fast: true });
  await festivalOn(page);
  await page.getByTestId('welcome-seasons').getByRole('button', { name: /Snowglow Week/ }).click();
  await expect(page.getByTestId('welcome-back')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Festival' })).toBeVisible();
  await expect(page.locator('.ti-panel :focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.getByTestId('menu-btn').click();
  await expect(page.getByTestId('menu-seasons')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/menu-${test.info().project.name}.png` });
  await page.getByTestId('menu-seasons').click();
  await expect(page.getByRole('tab', { name: 'Festival' })).toBeVisible();
});

test('hud: the ready-to-claim chip fits with every other chip (no overlaps) and opens the Star Tree', async ({ page }) => {
  const project = test.info().project.name;
  const widths = project === 'mobile' ? [360, 390] : [1280];
  await freshGame(page, { fast: true });
  await expect(page.getByTestId('hud-claim')).toHaveCount(0);
  // The second day of Snowglow Week: the Seasons chip joins the row.
  await page.evaluate(() => {
    const t = window.__tidy as { setFrozenTime: (ms: number) => void; bus: { emit: (e: string, p: unknown) => void } };
    t.setFrozenTime(new Date(2026, 11, 28, 12).getTime());
    t.bus.emit('day:changed', { dayKey: '2026-12-28' });
  });
  await expect(page.getByTestId('hud-seasons')).toBeVisible();
  // Combo chip (2 tasks today), home chip, streak chip, a big wallet, and an island to claim.
  await page.evaluate(() => {
    const t = window.__tidy as {
      quests: { getState: () => { addTask: (d: unknown) => { id: string }; completeTask: (id: string) => unknown } };
      progress: { setState: (p: unknown) => void };
    };
    for (const title of ['One', 'Two']) t.quests.getState().completeTask(t.quests.getState().addTask({ title, size: 'S' }).id);
    t.progress.setState({ coins: 123456, stars: 12 });
  });
  await dismissCelebrations(page);

  for (const width of widths) {
    await page.setViewportSize({ width, height: project === 'mobile' ? 760 : 800 });
    const chip = page.getByTestId('hud-claim');
    await expect(chip).toBeVisible();
    await expect(chip).toHaveAttribute('data-kind', 'island');
    await expect(chip).toHaveAccessibleName(/New island ready.*Open the Star Tree/);
    await expect(chip).toContainText(width <= 430 ? 'Island!' : 'New island ready!');
    await expect(page.getByTestId('hud-combo')).toBeVisible();

    if (SHOTS) await page.screenshot({ path: `${SHOTS}/hud-claim-${width}.png` });
    const sels = ['[data-testid="menu-btn"]', '[data-testid="hud-coins"]', '[data-testid="hud-stars"]', '[data-testid="hud-level"]', '.hud-clock', '.hud-claim__chip', '.sn-hud__chip', '[data-testid="hud-combo"]', '.hud-home__chip', '[data-testid="hud-streak"]', '.hud-nextup'];
    const boxes: [string, Box][] = [];
    for (const s of sels) boxes.push([s, await box(page, s)]);
    for (const [s, b] of boxes) {
      expect(b.x, `${s} inside the left edge at ${width}`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${s} inside the right edge at ${width}`).toBeLessThanOrEqual(width + 0.5);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i]![1], boxes[j]![1]), `${boxes[i]![0]} overlaps ${boxes[j]![0]} at ${width}px`).toBe(false);
    // All status chips share one row on a phone.
    const row = ['.hud-claim__chip', '.sn-hud__chip', '[data-testid="hud-combo"]', '.hud-home__chip', '[data-testid="hud-streak"]'].map((s) => boxes.find(([k]) => k === s)![1]);
    expect(Math.max(...row.map((b) => b.y)) - Math.min(...row.map((b) => b.y))).toBeLessThan(8);
    // The tap target is full size even though the chip is small.
    const target = await box(page, '[data-testid="hud-claim"]');
    expect(target.height).toBeGreaterThanOrEqual(44);
    expect(target.width).toBeGreaterThanOrEqual(44);
  }

  await page.getByTestId('hud-claim').click();
  await expect(page.getByTestId('startree-panel')).toBeVisible();
});
