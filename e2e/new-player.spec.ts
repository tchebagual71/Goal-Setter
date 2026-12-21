import { expect, test } from './fixtures';
import { coins, dismissCelebrations, expectCelebration, openGame, readStore, stars, taskStatus, waitForTask } from './helpers';

test('new player: onboarding → first task → celebration → undo → complete again', async ({ page }) => {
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

  // Step 3: add the first task through the embedded quick-add.
  await expect(onb).toHaveAttribute('data-step', '3');
  await onb.getByTestId('quickadd-input').fill('Water the basil');
  await onb.getByTestId('quickadd-submit').click();
  const taskId = await waitForTask(page, 'Water the basil');

  // Step 4: check it off.
  await expect(onb).toHaveAttribute('data-step', '4');
  const coins0 = await coins(page);
  const stars0 = await stars(page);
  await page.getByTestId('onboarding-check').click();

  await expectCelebration(page, 'task');
  await expect.poll(() => taskStatus(page, taskId)).toBe('done');
  const kinds = await dismissCelebrations(page);
  expect(kinds[0]).toBe('task');

  // Step 5: tips → start exploring.
  await expect(onb).toHaveAttribute('data-step', '5');
  await page.getByTestId('onboarding-next').click();
  await expect(onb).toHaveCount(0);
  await expect.poll(() => readStore<boolean>(page, 'settings', 's.settings.onboarded')).toBe(true);

  // HUD shows the reward (S task 10 + first-of-day 20 coins; 1 + 1 stars).
  const coins1 = await coins(page);
  const stars1 = await stars(page);
  expect(coins1).toBeGreaterThanOrEqual(coins0 + 30);
  expect(stars1).toBeGreaterThanOrEqual(stars0 + 2);
  await expect(page.getByTestId('hud-coins')).toHaveAttribute('data-value', String(coins1));
  await expect(page.getByTestId('hud-stars')).toHaveAttribute('data-value', String(stars1));
  await expect(page.getByTestId('hud-coins')).toContainText(coins1.toLocaleString('en-US'));

  // Undo from the toast reverts the wallet and reopens the task.
  await page.getByTestId('toast-undo').first().click();
  await expect.poll(() => taskStatus(page, taskId)).toBe('open');
  await expect.poll(() => coins(page)).toBe(coins0);
  await expect.poll(() => stars(page)).toBe(stars0);
  await expect(page.getByTestId('hud-coins')).toHaveAttribute('data-value', String(coins0));

  // Complete it again (one tap on the Next-up chip) → rewards come back.
  await page.getByTestId('next-up-check').click();
  await expectCelebration(page, 'task');
  await dismissCelebrations(page);
  await expect.poll(() => taskStatus(page, taskId)).toBe('done');
  await expect.poll(() => coins(page)).toBeGreaterThanOrEqual(coins0 + 30);
  await expect.poll(() => stars(page)).toBeGreaterThanOrEqual(stars0 + 2);
});
