import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { villagersOnIsland } from '../src/content';
import type { IslandId } from '../src/core/types';
import { coins, dismissCelebrations, freezeAtNoon, freshGame, readStore, taskRow, taskStatus } from './helpers';

interface Quest {
  id: string;
  villagerId: string;
  kind: string;
  status: string;
  title: string;
  target: number;
  progress: number;
  params: { category?: string; size?: 'S' | 'M' | 'L'; hour?: number };
}

const quests = (page: Page) => readStore<Quest[]>(page, 'villagers', 's.quests');

/** Walk (tap-to-walk) toward villager homes until the action button offers a chat, then tap it. */
async function walkUpAndTalk(page: Page): Promise<string> {
  const { island, spots } = await page.evaluate(() => {
    const t = window.__tidy as { islandLayout: (id: string) => { villagerSpots: { x: number; z: number }[] }; world: { getState: () => { currentIsland: string } } };
    const id = t.world.getState().currentIsland;
    return { island: id, spots: t.islandLayout(id).villagerSpots };
  });
  // Villagers wander around home spots: the i-th villager (sorted by id) of the island lives at spot i.
  const claimed = await readStore<string[]>(page, 'progress', 's.claimedUnlocks');
  const residents = villagersOnIsland(island as IslandId).map((v) => v.id).sort();
  const order = residents
    .map((id, i) => ({ id, spot: spots[i % spots.length] }))
    .filter((r) => claimed.includes(`villager:${r.id}`))
    .map((r) => r.spot);
  // Villagers wander: aim at where the claimed ones are standing right now, then fall back to home spots.
  const live = await page.evaluate(() => (window.__tidy as { villagerPositions: () => { id: string; x: number; z: number }[] }).villagerPositions());
  const liveSpots = live.filter((v) => claimed.includes(`villager:${v.id}`)).map((v) => ({ x: v.x, z: v.z }));
  for (const spot of [...liveSpots, ...order, ...spots]) {
    await page.evaluate(([x, z]) => (window.__tidy as { walkTo: (x: number, z: number) => void }).walkTo(x, z), [spot.x, spot.z] as const);
    const near = await page
      .waitForFunction(
        () => {
          const n = (window.__tidy as { world: { getState: () => { nearby: { kind: string; id?: string } | null } } }).world.getState().nearby;
          return n?.kind === 'villager' ? n.id : null;
        },
        null,
        // Generous: on a busy machine the world runs in slow motion.
        { timeout: 20_000 }
      )
      .catch(() => null);
    if (!near) continue;
    // The villager may stroll off just before the tap: then walk up to the next one.
    const tapped = await page.getByTestId('action-btn').click({ timeout: 8000 }).then(() => true, () => false);
    if (!tapped) continue;
    await expect(page.getByTestId('dialogue-box')).toBeVisible();
    // Neighbours stand together for a chat now and then, so the nearest one can change between the check above and
    // the tap: whoever the dialogue is with is the one we met.
    return (await readStore<string | null>(page, 'villagers', 's.talkingTo')) ?? ((await near.jsonValue()) as string);
  }
  throw new Error('No villager reachable');
}

/** Add tasks (store) that satisfy the quest, then check them off through the quest log UI. Returns the checked ids. */
async function satisfy(page: Page, q: Quest): Promise<string[]> {
  const ids = await page.evaluate((quest) => {
    const t = window.__tidy as Record<string, { getState: () => Record<string, (...a: unknown[]) => { id: string }> }>;
    const qs = t.quests.getState();
    const d = new Date((t.now as unknown as () => number)());
    d.setDate(d.getDate() - 1);
    const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    let goalId: string | undefined;
    if (quest.kind === 'goalStep') goalId = qs.addGoal({ title: 'Bonus goal', landmarkId: 'lm_lighthouse', islandId: 'sprout-cove' }).id;
    const out: string[] = [];
    const n = Math.max(1, quest.target - quest.progress);
    for (let i = 0; i < n + (goalId ? 1 : 0); i++) {
      out.push(
        qs.addTask({
          title: `For ${quest.id.slice(-8)} ${i + 1}`,
          size: quest.params.size ?? 'S',
          ...(quest.params.category ? { category: quest.params.category } : {}),
          ...(quest.kind === 'clearOverdue' ? { dueDate: yesterday } : {}),
          ...(quest.kind === 'completeWithSubtasks' ? { subtasks: [{ title: 'One part' }] } : {}),
          ...(goalId ? { goalId } : {})
        }).id
      );
    }
    return out;
  }, q);
  await page.getByTestId('btn-questlog').click();
  await page.getByTestId('questlog-tab-all').click();
  const checked: string[] = [];
  for (const id of ids) {
    const done = await readStore<string>(page, 'villagers', `(s.quests.find((x) => x.id === ${JSON.stringify(q.id)}) || {}).status`);
    if (done === 'complete') break;
    await taskRow(page, id).getByTestId('task-check').click();
    await expect.poll(() => taskStatus(page, id)).toBe('done');
    checked.push(id);
    await dismissCelebrations(page, 300);
  }
  await page.keyboard.press('Escape');
  return checked;
}

const questById = async (page: Page, id: string) => (await quests(page)).find((q) => q.id === id);

test('villagers: bonus quests track by themselves, credit tasks done before the first chat, and are claimed from the villager', async ({ page }) => {
  test.slow();
  await freshGame(page, { fast: true });
  await freezeAtNoon(page, 0, 9); // morning, so "before noon" quests can be met too

  // Today's quests exist and are tracked from the start of the day: nobody was talked to, nothing was accepted.
  const tracked = await quests(page);
  expect(tracked.length).toBeGreaterThan(0);
  expect(tracked.every((q) => q.status === 'active' && q.progress === 0)).toBe(true);
  expect(await readStore<number>(page, 'villagers', 'Object.keys(s.lastTalkDay).length')).toBe(0);
  for (const q of tracked) {
    expect(q.title).not.toMatch(/\b1 (?:[\w-]+ )?tasks\b|\b[2-9] (?:[\w-]+ )?task\b(?!s)|noon:00|[{}]/);
  }

  // They are listed, with progress, without walking anywhere: Menu > Bonus Quests. There is no Accept.
  await page.getByTestId('menu-btn').click();
  await page.getByTestId('menu-villagerQuests').click();
  await expect(page.getByTestId('vquests-panel')).toBeVisible();
  await expect(page.getByTestId('vquest-card')).toHaveCount(tracked.length);
  await expect(page.locator('[data-testid^="vquest-accept-"]')).toHaveCount(0);
  const firstCard = page.locator(`[data-testid="vquest-card"][data-quest-id="${tracked[0].id}"]`);
  await expect(firstCard.getByTestId('vquest-progress')).toHaveText(`0/${tracked[0].target}`);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('vquests-panel')).toHaveCount(0);

  // Do the real tasks FIRST. Every quest fills up on its own.
  let lastChecked: { quest: Quest; taskId: string } | null = null;
  for (const q of tracked) {
    const now = (await questById(page, q.id))!;
    if (now.status === 'complete') continue;
    const checked = await satisfy(page, now);
    await expect.poll(async () => (await questById(page, q.id))?.status).toBe('complete');
    if (checked.length) lastChecked = { quest: q, taskId: checked[checked.length - 1] };
  }
  expect(lastChecked).not.toBeNull();

  // Undo takes the credit back and reopens the quest; doing the task again completes it again.
  const { quest: undoQuest, taskId } = lastChecked!;
  const completeBefore = (await questById(page, undoQuest.id))!;
  await page.evaluate((id) => (window.__tidy as { quests: { getState: () => { uncompleteTask: (i: string) => boolean } } }).quests.getState().uncompleteTask(id), taskId);
  await expect.poll(async () => (await questById(page, undoQuest.id))?.status).toBe('active');
  expect((await questById(page, undoQuest.id))!.progress).toBe(completeBefore.target - 1);
  await page.evaluate((id) => (window.__tidy as { quests: { getState: () => { completeTask: (i: string) => unknown } } }).quests.getState().completeTask(id), taskId);
  await expect.poll(async () => (await questById(page, undoQuest.id))?.status).toBe('complete');
  await dismissCelebrations(page);

  // Nothing has been paid out yet: the reward waits for the claim.
  expect((await quests(page)).some((q) => q.status === 'claimed')).toBe(false);

  // Now meet a villager for the first time: they already know, and hand over the reward.
  const villagerId = await walkUpAndTalk(page);
  const mine = (await quests(page)).find((q) => q.villagerId === villagerId && q.status === 'complete');
  expect(mine, 'the villager we met has a finished quest').toBeTruthy();
  const box = page.getByTestId('dialogue-box');
  const before = await coins(page);
  let claimedInChat = false;
  for (let i = 0; i < 20 && !claimedInChat; i++) {
    if ((await box.count()) === 0) break;
    const choices = await readStore<{ action: string; questId?: string }[] | null>(page, 'villagers', 's.dialogue && s.dialogue.index === s.dialogue.lines.length - 1 ? (s.dialogue.choices ?? null) : null');
    if (choices && choices.length) {
      if ((await page.getByTestId('dialogue-choice-0').count()) === 0) {
        // Last line still typing: one tap shows the whole line (and the replies).
        await page.getByTestId('dialogue-advance').click();
      }
      await expect(page.getByTestId('dialogue-choice-0')).toBeVisible();
      expect(choices.map((c) => c.action)).toEqual(['claimQuest', 'close']);
      expect(choices[0].questId).toBe(mine!.id);
      await expect(page.getByTestId('dialogue-choice-0')).toHaveText('Claim reward');
      await page.getByTestId('dialogue-choice-0').click();
      claimedInChat = true;
      break;
    }
    await page.getByTestId('dialogue-advance').click();
  }
  expect(claimedInChat).toBe(true);
  await expect.poll(async () => (await questById(page, mine!.id))?.status).toBe('claimed');
  await expect.poll(() => coins(page)).toBeGreaterThan(before);
  expect(await dismissCelebrations(page)).toContain('questClaim');
  for (let i = 0; i < 6 && (await box.count()) > 0; i++) await page.getByTestId('dialogue-advance').click().catch(() => undefined);
  await expect(box).toHaveCount(0);
  expect(await readStore<number>(page, 'villagers', `s.friendship[${JSON.stringify(villagerId)}] ?? 0`)).toBeGreaterThan(0);

  // A reward that was claimed stays claimed when a task behind it is undone.
  const coinsClaimed = await coins(page);
  const countedTask = await page.evaluate((qid) => {
    const t = window.__tidy as { villagers: { getState: () => { quests: { id: string; countedCompletionIds: string[] }[] } }; quests: { getState: () => { completions: { id: string; taskId: string; reward: { coins: number } }[]; uncompleteTask: (i: string) => boolean } } };
    const counted = t.villagers.getState().quests.find((x) => x.id === qid)?.countedCompletionIds ?? [];
    const rec = t.quests.getState().completions.find((c) => counted.includes(c.id));
    if (!rec) return null;
    t.quests.getState().uncompleteTask(rec.taskId);
    return { coins: rec.reward.coins };
  }, mine!.id);
  expect(countedTask).not.toBeNull();
  expect((await questById(page, mine!.id))?.status).toBe('claimed');
  // Only that task's own reward went back, never the quest reward.
  await expect.poll(() => coins(page)).toBe(Math.max(0, coinsClaimed - countedTask!.coins));

  // Any other finished quest can be claimed from the Bonus Quests panel (the villager's portrait card).
  const other = (await quests(page)).find((q) => q.status === 'complete');
  if (other) {
    await page.getByTestId('menu-btn').click();
    await page.getByTestId('menu-villagerQuests').click();
    const beforeOther = await coins(page);
    await page.getByTestId(`vquest-claim-${other.id}`).click();
    await expect.poll(async () => (await questById(page, other.id))?.status).toBe('claimed');
    await expect.poll(() => coins(page)).toBeGreaterThan(beforeOther);
    expect(await dismissCelebrations(page)).toContain('questClaim');
  }
});
