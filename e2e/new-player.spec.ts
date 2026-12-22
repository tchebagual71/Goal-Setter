import { expect, test } from './fixtures';
import { type Page } from '@playwright/test';
import { coins, dismissCelebrations, expectCelebration, openGame, openMenuPanel, readStore, stars, taskStatus, waitForTask } from './helpers';

const SHOTS = process.env.E2E_SHOTS;

/** With E2E_SHOTS set: the same moment at each phone width (and as it is on desktop). Always checks that nothing sticks out sideways. */
async function shotAt(page: Page, name: string): Promise<void> {
  const vp = page.viewportSize()!;
  const widths = test.info().project.name === 'mobile' ? [360, 390] : [vp.width];
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 700 ? 740 : vp.height });
    const over = await page.locator('.onb-card').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over, `${name} fits ${width}px`).toBeLessThanOrEqual(1);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}.png` });
  }
  await page.setViewportSize(vp);
}

test('new player: onboarding → brain-dump → celebration → undo → complete again → Star Tree', async ({ page }) => {
  await openGame(page);

  const onb = page.getByTestId('onboarding');
  await expect(onb).toBeVisible();
  await expect(onb).toHaveAttribute('data-step', '0');
  await page.getByTestId('onboarding-next').click();

  // Step 1: name the character.
  await expect(onb).toHaveAttribute('data-step', '1');
  const name = page.getByTestId('creator-name');
  await name.fill('Mossy');
  await name.blur();
  await page.getByTestId('creator-done').click();
  await expect.poll(() => readStore<string>(page, 'avatar', 's.look.name')).toBe('Mossy');

  // Step 2: meet the guide.
  await expect(onb).toHaveAttribute('data-step', '2');
  await expect(onb.locator('.onb-bubble')).toBeVisible();
  await page.getByTestId('onboarding-next').click();

  // Step 3: brain-dump. Up to three real things, typed dates included.
  await expect(onb).toHaveAttribute('data-step', '3');
  const jot = async (text: string) => {
    await onb.getByTestId('quickadd-input').fill(text);
    await onb.getByTestId('quickadd-submit').click();
  };
  await jot('Water the basil');
  const taskId = await waitForTask(page, 'Water the basil');
  await onb.getByTestId('quickadd-input').fill('Call mom tomorrow 3pm');
  await expect(onb.getByTestId('quickadd-typed-due')).toContainText('Tomorrow · 3:00 pm');
  await shotAt(page, 'onb-3-braindump');
  await onb.getByTestId('quickadd-submit').click();
  await waitForTask(page, 'Call mom');
  await expect(onb.getByTestId('onboarding-added')).toHaveCount(2);
  await expect(onb.getByTestId('onboarding-added').nth(1)).toContainText('Tomorrow · 3:00 pm');
  await jot('Read ten pages');
  await expect(onb.getByTestId('onboarding-added')).toHaveCount(3);
  await expect(onb.getByTestId('quickadd-input')).toHaveCount(0);
  await expect(page.getByTestId('onboarding-next')).toBeFocused();
  await shotAt(page, 'onb-3-three');
  await page.getByTestId('onboarding-next').click();

  // Step 4: check one off → the real celebration.
  await expect(onb).toHaveAttribute('data-step', '4');
  await expect(page.getByTestId('onboarding-check')).toHaveCount(3);
  await shotAt(page, 'onb-4-check');
  const coins0 = await coins(page);
  const stars0 = await stars(page);
  await page.getByTestId('onboarding-check').first().click();
  await expectCelebration(page, 'task');
  await expect.poll(() => taskStatus(page, taskId)).toBe('done');
  const kinds = await dismissCelebrations(page);
  expect(kinds[0]).toBe('task');

  // What it earned (S task 10 + first-of-day 20 coins; 1 + 1 stars), with an undo right there.
  await expect(onb.getByTestId('onboarding-done')).toContainText('Water the basil');
  await expect(onb.getByTestId('onboarding-done')).toContainText('30 coins and 2 stars');
  await shotAt(page, 'onb-4-done');
  expect(await coins(page)).toBeGreaterThanOrEqual(coins0 + 30);
  expect(await stars(page)).toBe(stars0 + 2);
  await page.getByTestId('onboarding-undo').click();
  await expect.poll(() => taskStatus(page, taskId)).toBe('open');
  await expect.poll(() => coins(page)).toBe(coins0);
  await expect.poll(() => stars(page)).toBe(stars0);
  await expect(onb).toContainText('All undone!');

  // Complete it again → the same rewards come back.
  await page.getByTestId('onboarding-check').first().click();
  await expectCelebration(page, 'task');
  await dismissCelebrations(page);
  await expect.poll(() => coins(page)).toBeGreaterThanOrEqual(coins0 + 30);
  await expect.poll(() => stars(page)).toBe(stars0 + 2);
  await page.getByTestId('onboarding-next').click();

  // Step 5: the Star Tree with the way to the first island, and the home plot.
  await expect(onb).toHaveAttribute('data-step', '5');
  await expect(page.getByTestId('onboarding-island')).toHaveAttribute('data-stars-left', String(10 - stars0 - 2));
  await expect(page.getByTestId('onboarding-island')).toContainText('to your first island');
  await expect(page.getByTestId('onboarding-home')).toContainText('home plot');
  await shotAt(page, 'onb-5-startree');
  await page.getByTestId('onboarding-next').click();
  await expect(onb).toHaveCount(0);
  await expect.poll(() => readStore<boolean>(page, 'settings', 's.settings.onboarded')).toBe(true);

  // The HUD shows the wallet, and the next quest is one tap away.
  const coins1 = await coins(page);
  await expect(page.getByTestId('hud-coins')).toHaveAttribute('data-value', String(coins1));
  await expect(page.getByTestId('hud-coins')).toContainText(coins1.toLocaleString('en-US'));
  await expect(page.getByTestId('hud-stars')).toHaveAttribute('data-value', String(stars0 + 2));
  await page.getByTestId('next-up-check').click();
  await expectCelebration(page, 'task');
  await dismissCelebrations(page);
  await expect.poll(() => readStore<number>(page, 'quests', `s.tasks.filter((t) => t.status === 'done').length`)).toBe(2);
});

test('new player: every step can be skipped, and the tutorial can be replayed from Settings', async ({ page }) => {
  await openGame(page);
  const onb = page.getByTestId('onboarding');
  const next = page.getByTestId('onboarding-next');
  // Nothing typed, nothing checked: straight through, with Skip on offer all the way.
  for (const step of ['0', '1', '2', '3']) {
    await expect(onb).toHaveAttribute('data-step', step);
    await expect(page.getByTestId('onboarding-skip')).toBeVisible();
    await next.click();
  }
  await expect(onb).toHaveAttribute('data-step', '5');
  await expect(page.getByTestId('onboarding-skip')).toBeVisible();
  await expect(page.getByTestId('onboarding-island')).toHaveAttribute('data-stars-left', '10');
  // The last step can lead straight into the real Star Tree.
  await page.getByTestId('onboarding-startree').click();
  await expect(onb).toHaveCount(0);
  await expect(page.getByTestId('startree-panel')).toBeVisible();
  await expect(page.locator('.ti-panel :focus')).toHaveCount(1); // the panel listens for Escape once it took the focus
  await page.keyboard.press('Escape');

  await openMenuPanel(page, 'settings');
  await page.getByTestId('settings-replay').click();
  await expect(onb).toHaveAttribute('data-step', '0');
  for (let i = 0; i < 3; i++) await next.click();
  await expect(onb).toHaveAttribute('data-step', '3');
  await expect(onb.getByTestId('onboarding-added')).toHaveCount(0);
  await onb.getByTestId('quickadd-input').fill('Stretch');
  await onb.getByTestId('quickadd-submit').click();
  await next.click();
  // "I'll do them later" is a fine answer too.
  await expect(onb).toHaveAttribute('data-step', '4');
  await next.click();
  await expect(onb).toHaveAttribute('data-step', '5');
  await page.getByTestId('onboarding-skip').click();
  await expect(onb).toHaveCount(0);
  expect(await stars(page)).toBe(0);
});
