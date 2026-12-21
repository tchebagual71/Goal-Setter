import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { FRIENDSHIP_TIERS, SOCIAL, friendshipKeepsake, getItem, getVillager } from '../src/content';
import { dismissCelebrations, expectCelebration, freshGame, openMenuPanel, readStore, storeCompleteTasks } from './helpers';

/** Set E2E_SHOTS to a directory to keep screenshots of the friendship and birthday moments. */
const SHOTS = process.env.E2E_SHOTS;
async function shot(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
}

interface Dialogue {
  lines: string[];
  index: number;
  choices?: { action: string; questId?: string }[];
}
const dialogue = (page: Page) => readStore<Dialogue | null>(page, 'villagers', 's.dialogue');
const inventory = (page: Page) => readStore<Record<string, number>>(page, 'progress', 's.inventory');

async function startTalk(page: Page, id: string): Promise<void> {
  await page.evaluate((v) => (window.__tidy as { villagers: { getState: () => { startTalk: (id: string) => void } } }).villagers.getState().startTalk(v), id);
  await expect(page.getByTestId('dialogue-box')).toBeVisible();
}

/** Tap through the conversation until it closes or offers a choice. Returns every line that was shown. */
async function listen(page: Page): Promise<string[]> {
  const heard: string[] = [];
  for (let i = 0; i < 40; i++) {
    const d = await dialogue(page);
    if (!d) break;
    const line = d.lines[d.index];
    if (heard[heard.length - 1] !== line) heard.push(line);
    if (d.index >= d.lines.length - 1 && d.choices?.length) break;
    await page.getByTestId('dialogue-advance').click();
    await page.waitForTimeout(60);
  }
  return heard;
}

async function instantText(page: Page): Promise<void> {
  await page.evaluate(() => (window.__tidy as { settings: { getState: () => { update: (p: Record<string, unknown>) => void } } }).settings.getState().update({ textSpeed: 'instant' }));
}

/** Freeze the clock at a local date and let the game notice the new day, as the day watcher does. */
async function goToDay(page: Page, year: number, month: number, day: number, hour = 9): Promise<string> {
  return page.evaluate(
    ([y, m, d, h]) => {
      const t = window.__tidy as { setFrozenTime: (ms: number) => void; bus: { emit: (e: string, p: unknown) => void } };
      t.setFrozenTime(new Date(y, m - 1, d, h, 0, 0, 0).getTime());
      const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      t.bus.emit('day:changed', { dayKey: key });
      return key;
    },
    [year, month, day, hour] as const
  );
}

/** Does a spoken line come from this template (tokens such as {player} filled with anything)? */
function saidFrom(templates: string[], line: string): boolean {
  return templates.some((t) => {
    const pattern = t.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
    return new RegExp(`^${pattern}$`).test(line);
  });
}

const setVillagers = (page: Page, patch: Record<string, unknown>) =>
  page.evaluate((p) => (window.__tidy as { villagers: { setState: (p: unknown) => void } }).villagers.setState(p), patch);

const PEMMI = getVillager('v_pemmi')!;
const RUFFLO = getVillager('v_rufflo')!;

test('friendship: a milestone gives a keepsake once, shows progress, survives undo and reload, and old saves catch up quietly', async ({ page }) => {
  await freshGame(page, { fast: true });
  await instantText(page);
  const first = friendshipKeepsake(PEMMI, 0)!;
  const firstName = getItem(first)!.name;

  // Half a heart short of the first milestone: the chat shows how far it is, and saying hello tips it over.
  await setVillagers(page, { friendship: { v_pemmi: 25 } });
  await startTalk(page, 'v_pemmi');
  const bond = page.getByTestId('dialogue-bond');
  await expect(bond).toHaveText(`${FRIENDSHIP_TIERS[0].name} · 3 hearts to ${FRIENDSHIP_TIERS[1].name}`);
  await expect(bond).toHaveAttribute('data-tier', '1');
  expect(await readStore<number>(page, 'villagers', 's.friendship.v_pemmi')).toBe(30);
  expect(await readStore<number>(page, 'villagers', 's.milestones.v_pemmi')).toBe(1);
  // The keepsake is in the bag from this moment on.
  expect((await inventory(page))[first]).toBe(1);

  const heard = await listen(page);
  const giftLine = SOCIAL.friendship.v_pemmi!.gifts[0].replace('{item}', firstName).replace('{catchphrase}', PEMMI.catchphrase);
  expect(heard).toContain(giftLine);
  expect(heard).toContain(`You and Pemmi are now ${FRIENDSHIP_TIERS[0].name}! ${firstName} is in your bag.`);
  await expect(page.getByTestId('dialogue-box')).toHaveCount(0);

  // After the chat the milestone gets its moment: one card, from Pemmi, with their own words.
  await expectCelebration(page, 'gift');
  const card = page.getByTestId('celebration');
  await expect(card).toContainText('A gift from Pemmi');
  await expect(card).toContainText(firstName);
  await shot(page, 'milestone-card');
  expect((await dismissCelebrations(page)).filter((k) => k === 'gift')).toHaveLength(1);

  // A friend has new things to say, and the next milestone is shown in the chat and in the Friends tab.
  let friendLine = false;
  for (let i = 0; i < 12 && !friendLine; i++) {
    await startTalk(page, 'v_pemmi');
    if (i === 0) await shot(page, 'dialogue-progress');
    const lines = await listen(page);
    friendLine = lines.some((l) => saidFrom(SOCIAL.friendship.v_pemmi!.friend, l));
    await expect(page.getByTestId('dialogue-box')).toHaveCount(0);
  }
  expect(friendLine, 'a friend-only line is heard within a dozen chats').toBe(true);
  expect(await dismissCelebrations(page, 300)).toEqual([]);
  expect((await inventory(page))[first]).toBe(1);

  await openMenuPanel(page, 'villagerQuests');
  await page.getByRole('tab', { name: 'Friends' }).click();
  const row = page.locator('[data-testid="vfriend-row"][data-villager-id="v_pemmi"]');
  await expect(row.getByTestId('vfriend-next')).toHaveText(`${FRIENDSHIP_TIERS[0].name} · 3 hearts to ${FRIENDSHIP_TIERS[1].name}`);
  await expect(row.getByTestId('vfriend-keepsakes')).toHaveText('1 of 3 keepsakes');
  await expect(page.locator('[data-testid="vfriend-row"][data-villager-id="v_rufflo"]').getByTestId('vfriend-next')).toHaveText(/hearts? to Friends$/);
  await expect(page.getByTestId('vbirthday-row').first()).toBeVisible();
  await shot(page, 'friends-tab');
  await page.keyboard.press('Escape');

  // Undoing tasks never takes a milestone or its keepsake back.
  await storeCompleteTasks(page, ['S', 'S']);
  await dismissCelebrations(page);
  await page.evaluate(() => {
    const q = (window.__tidy as { quests: { getState: () => { tasks: { id: string; status: string }[]; uncompleteTask: (id: string) => unknown } } }).quests.getState();
    for (const t of q.tasks.filter((x) => x.status === 'done')) q.uncompleteTask(t.id);
  });
  expect(await readStore<number>(page, 'villagers', 's.milestones.v_pemmi')).toBe(1);
  expect(await readStore<number>(page, 'villagers', 's.friendship.v_pemmi')).toBe(30);
  expect((await inventory(page))[first]).toBe(1);

  // An old save: Rufflo already has every heart, but no milestone was ever recorded for anyone.
  await setVillagers(page, { friendship: { v_pemmi: 30, v_rufflo: 100 }, milestones: { v_pemmi: 1 } });
  await page.evaluate(() => {
    const t = window.__tidy as { villagers: { setState: (p: unknown) => void }; saveNow: () => Promise<unknown> };
    return t.saveNow();
  });
  // Strip the milestones from the stored save the way a save from before this feature looks.
  const json = await page.evaluate(() => (window.__tidy as { exportSaveJson: () => string }).exportSaveJson());
  const save = JSON.parse(json) as { slices?: Record<string, { data?: Record<string, unknown> }> } & Record<string, unknown>;
  const slice = (save.slices?.villagers?.data ?? (save.villagers as { data?: Record<string, unknown> } | undefined)?.data ?? (save.villagers as Record<string, unknown>)) as Record<string, unknown>;
  expect(slice, 'villagers slice found in the exported save').toBeTruthy();
  delete slice.milestones;
  delete slice.birthdayQuestDay;
  await page.evaluate((j) => (window.__tidy as { importSaveJson: (s: string) => Promise<unknown> | unknown }).importSaveJson(j), JSON.stringify(save));

  // Pemmi's first milestone is owed again by this old save (no record of it), plus all three of Rufflo's:
  // they arrive together, announced once, with no cards.
  await expect.poll(() => readStore<Record<string, number>>(page, 'villagers', 's.milestones')).toEqual({ v_pemmi: 1, v_rufflo: 3 });
  const toast = page.locator('.ui-toast', { hasText: 'keepsakes for you' });
  await expect(toast).toHaveCount(1);
  await expect(toast).toContainText('2 friends saved 4 keepsakes for you');
  await shot(page, 'catch-up-toast');
  expect(await dismissCelebrations(page, 500)).toEqual([]);
  const bag = await inventory(page);
  for (let tier = 0; tier < 3; tier++) expect(bag[friendshipKeepsake(RUFFLO, tier)!], `Rufflo tier ${tier + 1}`).toBeGreaterThanOrEqual(1);

  // It persists: after a reload nothing is granted again.
  await page.evaluate(() => (window.__tidy as { saveNow: () => Promise<unknown> }).saveNow());
  const before = await inventory(page);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean(document.querySelector('.ui-root')));
  expect(await readStore<Record<string, number>>(page, 'villagers', 's.milestones')).toEqual({ v_pemmi: 1, v_rufflo: 3 });
  expect(await inventory(page)).toEqual(before);
  await expect(page.locator('.ui-toast', { hasText: 'keepsake' })).toHaveCount(0);

  // A best friend's bonus quests say so.
  await instantText(page);
  await startTalk(page, 'v_rufflo');
  await expect(page.getByTestId('dialogue-bond')).toHaveText(`${FRIENDSHIP_TIERS[2].name} · Every milestone reached`);
  const best = SOCIAL.friendship.v_rufflo!;
  const lines = await listen(page);
  expect(lines.some((l) => saidFrom([...best.friend, ...best.close, ...best.best], l)), `a best friend always has a line of their own: ${lines.join(' | ')}`).toBe(true);
});

test('birthdays: greeting, a birthday quest that wraps real tasks, a party and a keepsake; dates work across the year end', async ({ page }) => {
  await freshGame(page, { fast: true });
  await instantText(page);

  // New Year's Eve: the next birthdays are next year's.
  await goToDay(page, 2026, 12, 31);
  await openMenuPanel(page, 'villagerQuests');
  await page.getByRole('tab', { name: 'Friends' }).click();
  const rows = page.getByTestId('vbirthday-row');
  await expect(rows.first()).toHaveAttribute('data-villager-id', 'v_pemmi');
  await expect(rows.first()).toHaveAttribute('data-in-days', '102');
  await expect(rows.first()).toContainText('Apr 12');
  await expect(rows.nth(1)).toHaveAttribute('data-villager-id', 'v_rufflo');
  await expect(rows.nth(1)).toHaveAttribute('data-in-days', '307');
  await page.keyboard.press('Escape');
  expect(await readStore<number>(page, 'villagers', "s.quests.filter((q) => q.templateId === 'q_birthday').length")).toBe(0);

  // Pemmi's birthday: do a task first, then the day's quests are looked at.
  const day = await goToDay(page, 2027, 4, 12);
  const bq = () => readStore<{ id: string; status: string; progress: number; target: number; reward: { items: string[] } } | null>(page, 'villagers', "s.quests.find((q) => q.templateId === 'q_birthday') ?? null");
  const quest = (await bq())!;
  expect(quest, 'Pemmi has a birthday quest').toBeTruthy();
  expect(quest.id).toBe(`vq_v_pemmi_${day}_birthday`);
  expect(quest).toMatchObject({ status: 'active', progress: 0, target: 2 });
  expect(SOCIAL.birthdayKeepsakes).toContain(quest.reward.items[0]);
  // Pemmi's only quest today is the birthday one.
  expect(await readStore<number>(page, 'villagers', `s.quests.filter((q) => q.villagerId === 'v_pemmi' && q.offeredDay === ${JSON.stringify(day)}).length`)).toBe(1);

  // It is listed like every tracked quest, marked as a birthday; the Friends tab says it is today.
  await openMenuPanel(page, 'villagerQuests');
  const card = page.locator(`[data-testid="vquest-card"][data-quest-id="${quest.id}"]`);
  await expect(card).toContainText('Pemmi · Birthday');
  await expect(card).toContainText('+ keepsake');
  await expect(card.getByTestId('vquest-progress')).toHaveText('0/2');
  await shot(page, 'birthday-quest-card');
  await page.getByRole('tab', { name: 'Friends' }).click();
  await expect(page.getByTestId('vbirthday-row').first()).toHaveAttribute('data-in-days', '0');
  await expect(page.getByTestId('vbirthday-row').first()).toContainText('Today! Say hello');
  await shot(page, 'birthday-today-friends-tab');
  await page.keyboard.press('Escape');

  // The birthday greeting and the wish.
  await startTalk(page, 'v_pemmi');
  const greeting = SOCIAL.birthdays.v_pemmi!.greeting.replace('{catchphrase}', PEMMI.catchphrase).replace(/\{player\}/g, '');
  expect((await dialogue(page))!.lines[0].replace(/, [^,!]*!/, ', !')).toContain(greeting.slice(0, 20));
  await expect(page.getByTestId('dialogue-birthday')).toHaveText('Birthday!');
  await shot(page, 'birthday-greeting');
  const first = await listen(page);
  expect(first).toContain(SOCIAL.birthdays.v_pemmi!.wish);
  expect(first.some((l) => l.startsWith("Birthday quest: Pemmi's birthday wish: finish 2 tasks."))).toBe(true);
  await expect(page.getByTestId('dialogue-box')).toHaveCount(0);

  // Real tasks fill it, undo is exact.
  await storeCompleteTasks(page, ['S', 'S'], 'Birthday task');
  await dismissCelebrations(page);
  await expect.poll(async () => (await bq())?.status).toBe('complete');
  await page.evaluate(() => {
    const q = (window.__tidy as { quests: { getState: () => { tasks: { id: string; title: string }[]; uncompleteTask: (id: string) => unknown; completeTask: (id: string) => unknown } } }).quests.getState();
    const t = q.tasks.find((x) => x.title === 'Birthday task 2')!;
    q.uncompleteTask(t.id);
  });
  expect(await bq()).toMatchObject({ status: 'active', progress: 1 });
  await page.evaluate(() => {
    const q = (window.__tidy as { quests: { getState: () => { tasks: { id: string; title: string }[]; completeTask: (id: string) => unknown } } }).quests.getState();
    q.completeTask(q.tasks.find((x) => x.title === 'Birthday task 2')!.id);
  });
  await dismissCelebrations(page);
  await expect.poll(async () => (await bq())?.status).toBe('complete');

  // Claim it from Pemmi: the party starts and the keepsake is handed over.
  const keepsake = quest.reward.items[0];
  expect((await inventory(page))[keepsake] ?? 0).toBe(0);
  await startTalk(page, 'v_pemmi');
  await listen(page);
  await expect(page.getByTestId('dialogue-choice-0')).toHaveText('Claim reward');
  await page.getByTestId('dialogue-choice-0').click();
  await expect.poll(async () => (await bq())?.status).toBe('claimed');
  expect(await readStore<string | null>(page, 'villagers', 's.party && s.party.villagerId')).toBe('v_pemmi');
  expect((await inventory(page))[keepsake]).toBe(1);
  await expectCelebration(page, 'questClaim');
  await shot(page, 'birthday-claim-card');
  expect(await dismissCelebrations(page)).toContain('questClaim');
  const after = (await dialogue(page))!;
  expect(after.lines[0]).toBe(SOCIAL.birthdays.v_pemmi!.party);
  expect(after.lines[1]).toBe(SOCIAL.birthdays.v_pemmi!.keepsake.replace('{item}', getItem(keepsake)!.name));
  await shot(page, 'birthday-party-line');
  await listen(page);
  await expect(page.getByTestId('dialogue-box')).toHaveCount(0);

  // Once per birthday; the next day is an ordinary day again and the keepsake stays.
  await goToDay(page, 2027, 4, 13);
  expect(await readStore<number>(page, 'villagers', "s.quests.filter((q) => q.templateId === 'q_birthday' && q.status !== 'claimed').length")).toBe(0);
  expect((await inventory(page))[keepsake]).toBe(1);
  await startTalk(page, 'v_pemmi');
  expect((await dialogue(page))!.lines[0]).not.toContain('birthday');
});
