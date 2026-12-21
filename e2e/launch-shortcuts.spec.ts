import { type CDPSession, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { freshGame, freezeAtNoon, openMenuPanel, readStore, waitForTask } from './helpers';

const SHOTS = process.env.E2E_SHOTS;

/** Open the game at a launch URL (app-icon shortcut, share target) and wait until it has booted. */
async function launch(page: Page, query: string): Promise<void> {
  await page.goto(`/?e2e&${query}`);
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean(document.querySelector('.ui-root')));
  await freezeAtNoon(page);
}

const save = (page: Page) => page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());

test('launch: app-icon shortcuts and the share target open quick-add / the quest log and clean the URL', async ({ page }) => {
  await freshGame(page, { fast: true });
  await save(page);

  await launch(page, 'add=1');
  await expect(page.getByTestId('quickadd-input')).toBeFocused();
  expect(new URL(page.url()).search).toBe('?e2e');
  // One more tap adds: the shortcut counts as the first.
  await page.getByTestId('quickadd-input').fill('From the shortcut');
  await page.getByTestId('quickadd-submit').click();
  await waitForTask(page, 'From the shortcut');
  await save(page);

  await launch(page, 'quests=1');
  await expect(page.getByTestId('questlog-panel')).toBeVisible();
  await expect(page.getByTestId('quickadd-input')).toHaveCount(0);
  expect(new URL(page.url()).search).toBe('?e2e');

  // Share target (GET): the shared text becomes a prefilled quick-add.
  await launch(page, `title=${encodeURIComponent('Some page')}&text=${encodeURIComponent('Buy oat milk\non the way home')}&url=`);
  const input = page.getByTestId('quickadd-input');
  await expect(input).toHaveValue('Buy oat milk on the way home');
  expect(new URL(page.url()).search).toBe('?e2e');
  await page.getByTestId('quickadd-submit').click();
  await waitForTask(page, 'Buy oat milk on the way home');

  // A reload does not repeat the intent.
  await save(page);
  await page.reload();
  await page.waitForFunction(() => Boolean(document.querySelector('.ui-root')));
  await expect(page.getByTestId('fab-add')).toBeVisible();
  await expect(page.getByTestId('quickadd-input')).toHaveCount(0);
});

test('launch: a shortcut during onboarding does not interrupt it', async ({ page }) => {
  await launch(page, 'add=1');
  await expect(page.getByTestId('onboarding')).toBeVisible();
  await expect(page.getByTestId('quickadd-sheet')).toHaveCount(0);
  expect(new URL(page.url()).search).toBe('?e2e');
});

test('pwa: manifest has id, shortcuts, share target and categories; iOS meta tags are present', async ({ page, request }) => {
  await page.goto('/?e2e');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(new URL(href!, page.url()).href);
  expect(res.ok()).toBe(true);
  const m = (await res.json()) as {
    id: string;
    name: string;
    short_name: string;
    categories: string[];
    icons: { src: string }[];
    shortcuts: { name: string; url: string }[];
    share_target: { action: string; method: string; params: Record<string, string> };
  };
  expect(m.id).toBe('./');
  expect(m.name).toBe('Tidy Isles');
  expect(m.short_name).toBe('Tidy Isles');
  expect(m.icons.map((i) => i.src)).toEqual(['icon-192.png', 'icon-512.png', 'icon-512.png', 'icon.svg']);
  expect(m.categories).toContain('productivity');
  expect(m.shortcuts.map((s) => [s.name, s.url])).toEqual([
    ['Add a task', './?add=1'],
    ['Quest log', './?quests=1']
  ]);
  expect(m.share_target).toEqual({ action: './', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } });
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'default');
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Tidy Isles');
  // The notification-tap handler ships with the service worker.
  expect((await request.get(new URL('./sw-notify.js', page.url()).href)).ok()).toBe(true);
  expect(await (await request.get(new URL('./sw.js', page.url()).href)).text()).toContain('sw-notify.js');
});

test('settings: reminders are opt-in and honest, install help shows, left-handed mirrors the controls and persists', async ({ page }) => {
  await freshGame(page, { fast: true });
  const vp = page.viewportSize()!;
  const centerX = async (testId: string) => {
    const b = (await page.getByTestId(testId).boundingBox())!;
    return b.x + b.width / 2;
  };
  expect(await centerX('fab-add')).toBeGreaterThan(vp.width / 2);
  expect(await centerX('zoom-btn')).toBeLessThan(vp.width / 2);

  await openMenuPanel(page, 'settings');
  const panel = page.getByTestId('settings-panel');
  await expect(panel).toBeVisible();

  // Reminders: off until asked for, and the limit is spelled out.
  const notif = page.getByTestId('settings-notifications');
  await expect(notif).toHaveAttribute('aria-checked', 'false');
  await expect(notif).toHaveAccessibleName('Gentle notifications');
  await expect(page.getByTestId('settings-notifications-note')).toContainText('Once it is fully closed, nothing can be sent');
  // Install help: this browser is not installed (headless Chromium offers no prompt, so the manual hint shows).
  await expect(panel.getByRole('heading', { name: 'Install' })).toBeVisible();
  await expect(page.getByTestId('settings-last-export')).toContainText('No backup exported');

  // Every switch is a full-size, keyboard-operable target.
  for (const id of ['settings-haptics', 'settings-left-handed', 'settings-notifications']) {
    const b = (await page.getByTestId(id).boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.width).toBeGreaterThanOrEqual(44);
  }
  const lefty = page.getByTestId('settings-left-handed');
  await lefty.scrollIntoViewIfNeeded();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/settings-${test.info().project.name}.png` });
  await lefty.focus();
  await page.keyboard.press('Space');
  await expect(lefty).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);

  // Mirrored: + / quests on the left, zoom (and the joystick on touch) on the right.
  expect(await centerX('fab-add')).toBeLessThan(vp.width / 2);
  expect(await centerX('btn-questlog')).toBeLessThan(vp.width / 2);
  expect(await centerX('fab-add')).toBeLessThan(await centerX('btn-questlog'));
  expect(await centerX('zoom-btn')).toBeGreaterThan(vp.width / 2);
  if ((await page.getByTestId('joystick').count()) > 0) expect(await centerX('joystick')).toBeGreaterThan(vp.width / 2);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/lefty-${test.info().project.name}.png` });

  await save(page);
  await page.goto('/?e2e');
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean(document.querySelector('.ui-root')));
  await expect(page.getByTestId('fab-add')).toBeVisible();
  expect(await centerX('fab-add')).toBeLessThan(vp.width / 2);
  expect(await page.evaluate(() => document.documentElement.dataset.hand)).toBe('left');
});

type Pt = { x: number; y: number; id: number };
function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Pt[]): Promise<unknown> {
  return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id })) });
}
const playerPos = (page: Page) =>
  page.evaluate(() => {
    const p = (window.__tidy as { player: { x: number; z: number } }).player;
    return { x: p.x, z: p.z };
  });
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test('touch: the joystick floats to where the thumb lands; taps there still walk; pinch still zooms', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'needs a touch device profile');
  await freshGame(page, { fast: true });
  const cdp = await page.context().newCDPSession(page);
  const vp = page.viewportSize()!;
  const stick = page.getByTestId('joystick');
  await expect(stick).toBeVisible(); // the resting hint
  const rest = (await stick.boundingBox())!;

  // Thumb lands on the open world, lower-left but well away from the hint, and slides.
  const start = { x: vp.width * 0.42, y: vp.height * 0.6 };
  let before = await playerPos(page);
  await touch(cdp, 'touchStart', [{ ...start, id: 1 }]);
  for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [{ x: start.x + i * 6, y: start.y - i * 5, id: 1 }]);
  await expect(stick).toHaveClass(/is-floating/);
  const floated = (await stick.boundingBox())!;
  expect(Math.abs(floated.x + floated.width / 2 - start.x)).toBeLessThan(3);
  expect(Math.abs(floated.y + floated.height / 2 - start.y)).toBeLessThan(3);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/stick-floating.png` });
  await expect.poll(async () => dist(await playerPos(page), before), { timeout: 8000 }).toBeGreaterThan(0.8);

  // While it is held, a pinch with two other fingers still zooms.
  const zoom0 = await readStore<number>(page, 'world', 's.zoomLevel');
  const held: Pt[] = [{ x: start.x + 36, y: start.y - 30, id: 1 }];
  const cx = vp.width / 2;
  const cy = vp.height * 0.3;
  const at = (d: number): Pt[] => [
    { x: cx - d / 2, y: cy, id: 5 },
    { x: cx + d / 2, y: cy, id: 6 }
  ];
  await touch(cdp, 'touchStart', [...held, at(240)[0]!]);
  await touch(cdp, 'touchStart', [...held, ...at(240)]);
  for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [...held, ...at(240 - i * 18)]);
  await touch(cdp, 'touchEnd', held);
  expect(await readStore<number>(page, 'world', 's.zoomLevel')).toBe(zoom0 + 1);

  // Let go: the stick returns to its corner and the player stops.
  await touch(cdp, 'touchEnd', []);
  await expect(stick).not.toHaveClass(/is-floating|is-active/);
  const back = (await stick.boundingBox())!;
  expect(Math.abs(back.x - rest.x) + Math.abs(back.y - rest.y)).toBeLessThan(2);
  await page.waitForTimeout(700);
  before = await playerPos(page);
  await page.waitForTimeout(400);
  expect(dist(await playerPos(page), before)).toBeLessThan(0.05);

  // A plain tap in the same region is still tap-to-walk.
  await touch(cdp, 'touchStart', [{ x: vp.width * 0.4, y: vp.height * 0.5, id: 2 }]);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(async () => dist(await playerPos(page), before), { timeout: 8000 }).toBeGreaterThan(0.3);
  await expect(stick).not.toHaveClass(/is-active/);

  // A resting thumb (inside the dead zone) does not move the character.
  await page.waitForTimeout(1500);
  const c = { x: rest.x + rest.width / 2, y: rest.y + rest.height / 2 };
  before = await playerPos(page);
  await touch(cdp, 'touchStart', [{ ...c, id: 3 }]);
  await touch(cdp, 'touchMove', [{ x: c.x + 3, y: c.y - 2, id: 3 }]);
  await page.waitForTimeout(500);
  expect(dist(await playerPos(page), before)).toBeLessThan(0.05);
  await touch(cdp, 'touchEnd', []);
});
