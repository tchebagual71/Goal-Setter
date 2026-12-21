import { type CDPSession, type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { freshGame, openGame, readStore } from './helpers';

type Pt = { x: number; y: number; id: number };

const zoomLevel = (page: Page) => readStore<number>(page, 'world', 's.zoomLevel');
const playerPos = (page: Page) =>
  page.evaluate(() => {
    const p = (window.__tidy as { player: { x: number; z: number } }).player;
    return { x: p.x, z: p.z };
  });
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const pageScale = (page: Page) => page.evaluate(() => window.visualViewport?.scale ?? 1);

function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Pt[]): Promise<unknown> {
  return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id })) });
}

/** Two-finger pinch on the world around (cx, cy): `from` → `to` finger distance in px. `held` stays down throughout. */
async function pinch(page: Page, cdp: CDPSession, cx: number, cy: number, from: number, to: number, held: Pt[] = []): Promise<void> {
  const at = (d: number): Pt[] => [
    { x: cx - d / 2, y: cy - d / 4, id: 5 },
    { x: cx + d / 2, y: cy + d / 4, id: 6 }
  ];
  await touch(cdp, 'touchStart', [...held, at(from)[0]]);
  await touch(cdp, 'touchStart', [...held, ...at(from)]);
  for (let i = 1; i <= 10; i++) {
    await touch(cdp, 'touchMove', [...held, ...at(from + ((to - from) * i) / 10)]);
    await page.waitForTimeout(20);
  }
  await touch(cdp, 'touchEnd', [...held, at(to)[1]]);
  await touch(cdp, 'touchEnd', held);
}

async function stickCenter(page: Page): Promise<{ x: number; y: number }> {
  const b = await page.locator('.ctl-stick').boundingBox();
  if (!b) throw new Error('joystick not visible');
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Drag the joystick up-right with one finger and report how far the player walked. */
async function joystickWalk(page: Page, cdp: CDPSession): Promise<number> {
  const c = await stickCenter(page);
  const before = await playerPos(page);
  await touch(cdp, 'touchStart', [{ ...c, id: 1 }]);
  for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [{ x: c.x + i * 4, y: c.y - i * 6, id: 1 }]);
  await expect.poll(async () => dist(await playerPos(page), before), { timeout: 8000 }).toBeGreaterThan(0.8);
  await touch(cdp, 'touchEnd', []);
  return dist(await playerPos(page), before);
}

test('camera: pinch steps the zoom levels and movement still works afterwards', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'multi-touch gestures need a touch device profile');
  await freshGame(page, { fast: true });
  const cdp = await page.context().newCDPSession(page);
  const vp = page.viewportSize();
  if (!vp) throw new Error('no viewport');
  const cx = vp.width / 2;
  const cy = vp.height * 0.42;

  expect(await zoomLevel(page)).toBe(0);
  expect(await joystickWalk(page, cdp)).toBeGreaterThan(0.8);
  await page.waitForTimeout(400);

  // Pinch in (fingers together) → one level farther per gesture, however far the fingers travel.
  let before = await playerPos(page);
  await pinch(page, cdp, cx, cy, 260, 40);
  expect(await zoomLevel(page)).toBe(1);
  await pinch(page, cdp, cx, cy, 240, 60);
  expect(await zoomLevel(page)).toBe(2);
  await pinch(page, cdp, cx, cy, 240, 60);
  expect(await zoomLevel(page)).toBe(2);
  // Pinch out (fingers apart) → closer.
  await pinch(page, cdp, cx, cy, 60, 280);
  expect(await zoomLevel(page)).toBe(1);
  // A small wobble is not a zoom.
  await pinch(page, cdp, cx, cy, 120, 132);
  expect(await zoomLevel(page)).toBe(1);

  // The browser never page-zooms, and the two fingers never count as walk-here taps.
  expect(await pageScale(page)).toBe(1);
  await page.waitForTimeout(500);
  expect(dist(await playerPos(page), before)).toBeLessThan(0.05);

  // Everything works after the pinches: joystick…
  expect(await joystickWalk(page, cdp)).toBeGreaterThan(0.8);
  await page.waitForTimeout(600);
  // …tap-to-walk (tap the ground a little above the character)…
  before = await playerPos(page);
  await touch(cdp, 'touchStart', [{ x: cx, y: vp.height * 0.5 - 70, id: 2 }]);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(async () => dist(await playerPos(page), before), { timeout: 8000 }).toBeGreaterThan(0.3);
  // …and the HUD buttons.
  await page.getByTestId('zoom-btn').tap();
  expect(await zoomLevel(page)).toBe(2);

  // Holding the joystick with one finger while pinching with two more: both keep working.
  await page.waitForTimeout(600);
  const c = await stickCenter(page);
  const held: Pt[] = [{ x: c.x + 30, y: c.y - 30, id: 1 }];
  before = await playerPos(page);
  await touch(cdp, 'touchStart', [{ ...c, id: 1 }]);
  await touch(cdp, 'touchMove', held);
  await pinch(page, cdp, cx, cy, 60, 280, held);
  expect(await zoomLevel(page)).toBe(1);
  await expect.poll(async () => dist(await playerPos(page), before), { timeout: 8000 }).toBeGreaterThan(0.8);
  await touch(cdp, 'touchEnd', []);

  // A cancelled gesture (system takes the touches away) leaves nothing stuck.
  await touch(cdp, 'touchStart', [{ x: cx - 60, y: cy, id: 5 }]);
  await touch(cdp, 'touchStart', [
    { x: cx - 60, y: cy, id: 5 },
    { x: cx + 60, y: cy, id: 6 }
  ]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await page.waitForTimeout(600);
  expect(await joystickWalk(page, cdp)).toBeGreaterThan(0.8);
  expect(await pageScale(page)).toBe(1);
});

test('camera: the zoom button cycles three levels and the choice survives a reload', async ({ page, hasTouch }) => {
  await freshGame(page, { fast: true });
  const btn = page.getByTestId('zoom-btn');
  await expect(btn).toBeVisible();
  await expect(btn).toHaveAttribute('data-zoom', '0');
  await expect(btn).toHaveAccessibleName('Zoom: close. Tap to change');
  const box = await btn.boundingBox();
  expect(box && box.width >= 44 && box.height >= 44).toBe(true);

  await btn.click();
  await expect(btn).toHaveAttribute('data-zoom', '1');
  await expect(btn).toHaveAccessibleName('Zoom: medium. Tap to change');
  await btn.click();
  await expect(btn).toHaveAttribute('data-zoom', '2');
  await expect(btn).toHaveAccessibleName('Zoom: far. Tap to change');
  await btn.click();
  await expect(btn).toHaveAttribute('data-zoom', '0');

  if (!hasTouch) {
    // Keyboard: Z cycles; the mouse wheel steps one level per notch and stops at the ends.
    await page.locator('body').press('z');
    expect(await zoomLevel(page)).toBe(1);
    const vp = page.viewportSize();
    if (!vp) throw new Error('no viewport');
    await page.mouse.move(vp.width / 2, vp.height / 2);
    await page.mouse.wheel(0, 100);
    await expect.poll(() => zoomLevel(page)).toBe(2);
    await page.waitForTimeout(350);
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(350);
    expect(await zoomLevel(page)).toBe(2);
    await page.mouse.wheel(0, -100);
    await expect.poll(() => zoomLevel(page)).toBe(1);
    // Z is typing, not zooming, while a text field has focus.
    await page.getByTestId('fab-add').click();
    await page.getByTestId('quickadd-input').pressSequentially('zz');
    await page.keyboard.press('Escape');
    expect(await zoomLevel(page)).toBe(1);
  } else {
    await btn.tap();
    await expect(btn).toHaveAttribute('data-zoom', '1');
  }

  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<void> }).saveNow());
  await page.reload();
  await openGame(page);
  await expect(page.getByTestId('zoom-btn')).toHaveAttribute('data-zoom', '1');
  expect(await zoomLevel(page)).toBe(1);
});
