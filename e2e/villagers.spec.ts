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
  for (const spot of [...order, ...spots]) {
    await page.evaluate(([x, z]) => (window.__tidy as { walkTo: (x: number, z: number) => void }).walkTo(x, z), [spot.x, spot.z] as const);
    const near = await page
      .waitForFunction(
        () => {
          const n = (window.__tidy as { world: { getState: () => { nearby: { kind: string; id?: string } | null } } }).world.getState().nearby;
          return n?.kind === 'villager' ? n.id : null;
        },
        null,
        { timeout: 8000 }
      )
      .catch(() => null);
    if (!near) continue;
    const id = (await near.jsonValue()) as string;
    await page.getByTestId('action-btn').click();
    await expect(page.getByTestId('dialogue-box')).toBeVisible();
    return id;
  }
  throw new Error('No villager reachable');
}

/** Add tasks (store) that satisfy the quest, then check them off through the quest log UI. */
async function satisfy(page: Page, q: Quest): Promise<void> {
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
          title: `For the bonus quest ${i + 1}`,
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
  for (const id of ids) {
    const done = await readStore<string>(page, 'villagers', `(s.quests.find((x) => x.id === ${JSON.stringify(q.id)}) || {}).status`);
    if (done === 'complete') break;
    await taskRow(page, id).getByTestId('task-check').click();
    await expect.poll(() => taskStatus(page, id)).toBe('done');
    await dismissCelebrations(page, 300);
  }
  await page.keyboard.press('Escape');
}

test('villagers: talk, accept a bonus quest, finish it with real tasks, claim the reward', async ({ page }) => {
  await freshGame(page, { fast: true });
  await freezeAtNoon(page, 0, 9); // morning, so "before noon" quests can be met too

  const villagerId = await walkUpAndTalk(page);
  const box = page.getByTestId('dialogue-box');

  // Advance through the lines until choices appear or the chat ends.
  let accepted: string | null = null;
  for (let i = 0; i < 20; i++) {
    if ((await box.count()) === 0) break;
    const choices = await readStore<{ action: string; questId?: string }[] | null>(page, 'villagers', 's.dialogue && s.dialogue.index === s.dialogue.lines.length - 1 ? (s.dialogue.choices ?? null) : null');
    if (choices && choices.length && (await page.getByTestId('dialogue-choice-0').count()) === 0) {
      // Last line still typing: one tap shows the whole line (and the replies).
      await page.getByTestId('dialogue-advance').click();
      await expect(page.getByTestId('dialogue-choice-0')).toBeVisible();
    }
    if (choices && choices.length) {
      const idx = choices.findIndex((c) => c.action === 'acceptQuest');
      if (idx >= 0) {
        accepted = choices[idx].questId ?? null;
        await page.getByTestId(`dialogue-choice-${idx}`).click();
      } else {
        await page.getByTestId('dialogue-choice-0').click();
      }
      continue;
    }
    await page.getByTestId('dialogue-advance').click();
  }
  await expect(box).toHaveCount(0, { timeout: 15_000 }).catch(async () => {
    while ((await box.count()) > 0) await page.getByTestId('dialogue-advance').click();
  });
  expect(await readStore<number>(page, 'villagers', `s.friendship[${JSON.stringify(villagerId)}] ?? 0`)).toBeGreaterThan(0);

  // No offer in the chat? Accept one from the Bonus Quests panel instead.
  if (!accepted) {
    await page.getByTestId('menu-btn').click();
    await page.getByTestId('menu-villagerQuests').click();
    await expect(page.getByTestId('vquests-panel')).toBeVisible();
    const accept = page.locator('[data-testid^="vquest-accept-"]:not([disabled])').first();
    await expect(accept).toBeVisible();
    accepted = ((await accept.getAttribute('data-testid')) ?? '').replace('vquest-accept-', '');
    await accept.click();
    await page.keyboard.press('Escape');
  }
  await expect.poll(async () => (await quests(page)).find((q) => q.id === accepted)?.status).toBe('active');
  const quest = (await quests(page)).find((q) => q.id === accepted)!;

  await satisfy(page, quest);
  await expect.poll(async () => (await quests(page)).find((q) => q.id === accepted)?.status).toBe('complete');

  // Claim from the Bonus Quests panel.
  await page.getByTestId('menu-btn').click();
  await page.getByTestId('menu-villagerQuests').click();
  const before = await coins(page);
  await page.getByTestId(`vquest-claim-${accepted}`).click();
  await expect.poll(async () => (await quests(page)).find((q) => q.id === accepted)?.status).toBe('claimed');
  await expect.poll(() => coins(page)).toBeGreaterThan(before);
  const kinds = await dismissCelebrations(page);
  expect(kinds).toContain('questClaim');
});
