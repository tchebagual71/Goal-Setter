/**
 * Cross-module integration: real stores, real content, real bus listeners.
 * Verifies reward/undo symmetry and save round-trips across quests, progression, villagers, avatar and world.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bus, type GameEvents } from './events';
import { __resetSaveSystemForTests, applySaveFile, buildSaveFile, loadGame, resetGame } from './save';
import { dayKeyToMs, setFrozenTime, todayKey } from './time';
import { useSettings } from './settings';
import { useUI } from './ui-store';
import { initQuests, useQuests } from '../quests';
import { setDropTableSource, setQuestsRng } from '../quests/store';
import { initProgression, useProgress, getUnlockTree, isIslandUnlocked } from '../progression';
import * as progressionHome from '../progression';
import { setProgressionRng } from '../progression/store';
import { initAvatar, useAvatar } from '../avatar';
import { initVillagers, useVillagers } from '../villagers';
import { setVillagerEnv } from '../villagers/env';
import { initWorld, useWorld } from '../world';
import { initIntegration } from './integration';
import { dropTable, giftTable, STARTER_ITEM_IDS, STARTER_OUTFIT_IDS } from '../content';
import type { IslandId, VillagerQuest } from './types';

const DAY = '2026-03-04';
const setDay = (key: string, hour = 10) => setFrozenTime(dayKeyToMs(key) + hour * 3600_000);
const q = () => useQuests.getState();
const p = () => useProgress.getState();

/** RNG that returns the given values in order (then repeats the last one). */
function scripted(values: number[]): () => number {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

/** The parts of every store that a completion may touch (and an undo must restore). */
function snapshot() {
  const qs = q();
  const ps = p();
  return {
    tasks: qs.tasks.map((t) => ({ id: t.id, status: t.status, completedAt: t.completedAt })),
    taskCount: qs.tasks.length,
    goals: qs.goals.map((g) => ({ id: g.id, status: g.status })),
    completions: qs.completions.length,
    dailyCounts: { ...qs.dailyCounts },
    categoryCounts: { ...qs.categoryCounts },
    streak: { ...qs.streak },
    coins: ps.coins,
    stars: ps.stars,
    xp: ps.xp,
    level: ps.level,
    levelRewardedUpTo: ps.levelRewardedUpTo,
    inventory: { ...ps.inventory },
    discovered: [...ps.discovered].sort(),
    completionsSinceGift: ps.completionsSinceGift,
    ledger: ps.ledger.length,
    vquests: useVillagers.getState().quests.map((v) => ({ id: v.id, status: v.status, progress: v.progress, counted: [...v.countedCompletionIds] }))
  };
}

const events: { type: keyof GameEvents; payload: unknown }[] = [];
const WATCH: (keyof GameEvents)[] = ['level:up', 'unlock:available', 'gift:received', 'goal:completed', 'landmark:built', 'reward:grant', 'item:acquired'];
const offs: (() => void)[] = [];
const of = (t: keyof GameEvents) => events.filter((e) => e.type === t);

beforeAll(() => {
  initQuests();
  initProgression();
  initAvatar();
  initVillagers();
  initWorld();
  initIntegration();
});

beforeEach(async () => {
  setDay(DAY);
  __resetSaveSystemForTests();
  setQuestsRng(scripted([0.99])); // no drops unless a test scripts one
  setDropTableSource(null);
  setProgressionRng(scripted([0.99])); // no gifts unless guaranteed
  setVillagerEnv({ random: scripted([0.5]) });
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('tidy-isles');
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
  localStorage.clear();
  expect((await loadGame()).fresh).toBe(true);
  events.length = 0;
  for (const t of WATCH) offs.push(bus.on(t, (payload) => events.push({ type: t, payload })));
});

afterEach(() => {
  while (offs.length) offs.pop()?.();
  setFrozenTime(null);
  setQuestsRng(null);
  setProgressionRng(null);
  setVillagerEnv();
});

describe('fresh save', () => {
  it('grants starter items once and equips the starter outfit', async () => {
    for (const id of STARTER_ITEM_IDS) expect(p().inventory[id]).toBe(1);
    const eq = useAvatar.getState().equipped;
    for (const [slot, id] of Object.entries(STARTER_OUTFIT_IDS)) expect(eq[slot as keyof typeof eq]).toBe(id);
    // A second reset does not double the starter items.
    await resetGame();
    for (const id of STARTER_ITEM_IDS) expect(p().inventory[id]).toBe(1);
    expect(useSettings.getState().settings.onboarded).toBe(false);
  });

  it('the save written by a reset already contains the starter items (survives an immediate reload)', async () => {
    useProgress.setState({ coins: 999 });
    await resetGame();
    useProgress.setState({ inventory: {}, coins: 5 });
    __resetSaveSystemForTests();
    expect((await loadGame()).fresh).toBe(false);
    expect(p().coins).toBe(0);
    for (const id of STARTER_ITEM_IDS) expect(p().inventory[id]).toBe(1);
  });

  it('auto-claims every free unlock node', () => {
    const free = getUnlockTree().filter((n) => n.starCost <= 0);
    expect(free.length).toBeGreaterThan(0);
    for (const n of free) expect(p().claimedUnlocks).toContain(n.id);
  });
});

describe('complete → undo symmetry', () => {
  it('plain task: everything returns to the prior state', () => {
    const t = q().addTask({ title: 'Wash dishes', size: 'M' });
    const before = snapshot();
    expect(q().completeTask(t.id)).not.toBeNull();
    expect(p().coins).toBeGreaterThan(before.coins);
    expect(q().uncompleteTask(t.id)).toBe(true);
    expect(snapshot()).toEqual(before);
  });

  it('rare drop: item granted then taken back (and un-discovered)', () => {
    const table = dropTable();
    expect(table.length).toBeGreaterThan(0);
    setQuestsRng(scripted([0, 0, 0])); // hit, common rarity, first item
    const t = q().addTask({ title: 'Big tidy', size: 'L' });
    const before = snapshot();
    const rec = q().completeTask(t.id);
    const dropId = rec?.reward.drop?.itemId;
    expect(dropId).toBeTruthy();
    expect(p().inventory[dropId as string]).toBeGreaterThan(0);
    expect(p().discovered).toContain(dropId);
    q().uncompleteTask(t.id);
    expect(snapshot()).toEqual(before);
  });

  it('surprise gift: given then taken back, gift counter restored', () => {
    expect(giftTable().length).toBeGreaterThan(0);
    useProgress.setState({ completionsSinceGift: 3 });
    setProgressionRng(scripted([0, 0.9, 0])); // gift hit, from any pool, first villager
    const t = q().addTask({ title: 'Call mom' });
    const before = snapshot();
    q().completeTask(t.id);
    expect(of('gift:received')).toHaveLength(1);
    q().uncompleteTask(t.id);
    expect(snapshot()).toEqual(before);
  });

  it('level ups across several levels: reverted on undo, paid again (once) on redo', () => {
    useProgress.setState({ xp: 270, level: 3, levelRewardedUpTo: 3 }); // level 4 needs 75+100+125 = 300 xp
    const t = q().addTask({ title: 'Long run', size: 'L' });
    const before = snapshot();
    q().completeTask(t.id); // 50 base + 10 first-of-day xp => 330 → level 4
    expect(p().level).toBe(4);
    expect(of('level:up')).toHaveLength(1);
    q().uncompleteTask(t.id);
    expect(snapshot()).toEqual(before);
    q().completeTask(t.id);
    expect(p().level).toBe(4);
    expect(of('level:up')).toHaveLength(2);
    const coinsAfterRedo = p().coins;
    q().uncompleteTask(t.id);
    q().completeTask(t.id);
    expect(p().coins).toBe(coinsAfterRedo);
  });

  it('level-5 reward item is taken back on undo and given again on redo', () => {
    useProgress.setState({ xp: 430, level: 4, levelRewardedUpTo: 4 }); // level 5 at 450 xp
    const t = q().addTask({ title: 'Deep clean', size: 'M' });
    const before = snapshot();
    q().completeTask(t.id);
    expect(p().level).toBe(5);
    const lu = of('level:up')[0]?.payload as { reward: { items: string[] } };
    expect(lu.reward.items).toHaveLength(1);
    expect(p().inventory[lu.reward.items[0]]).toBe(1);
    q().uncompleteTask(t.id);
    expect(snapshot()).toEqual(before);
    q().completeTask(t.id);
    expect(p().inventory[lu.reward.items[0]]).toBe(1);
  });

  it('multi-level jump in one completion emits each level once', () => {
    useProgress.setState({ xp: 0, level: 1, levelRewardedUpTo: 1 });
    // Hand-craft xp so a single grant spans two levels.
    bus.emit('reward:grant', { source: 'onboarding', reward: { coins: 0, stars: 0, xp: 180, items: [] }, label: 'test' });
    expect(p().level).toBe(3);
    expect(of('level:up').map((e) => (e.payload as { level: number }).level)).toEqual([2, 3]);
  });

  it('catalog milestone crossed by a drop is granted once across undo/redo', async () => {
    const { CONTENT, CATALOG_MILESTONES } = await import('../content');
    const first = CATALOG_MILESTONES[0];
    const table = dropTable();
    setQuestsRng(scripted([0, 0, 0]));
    const t0 = q().addTask({ title: 'Probe', size: 'L' });
    const dropId = q().completeTask(t0.id)?.reward.drop?.itemId as string;
    q().uncompleteTask(t0.id);
    const filler = CONTENT.items.filter((i) => i.id !== dropId && i.id !== first.itemId && !table.some((d) => d.id === i.id)).slice(0, first.count - 1);
    useProgress.setState({ discovered: filler.map((i) => i.id), catalogMilestonesClaimed: [] });
    setQuestsRng(scripted([0, 0, 0]));
    const t = q().addTask({ title: 'Find treasure', size: 'L' });
    q().completeTask(t.id);
    expect(p().catalogMilestonesClaimed).toContain(first.count);
    expect(p().inventory[first.itemId]).toBe(1);
    q().uncompleteTask(t.id);
    setQuestsRng(scripted([0, 0, 0]));
    q().completeTask(t.id);
    expect(p().inventory[first.itemId]).toBe(1);
  });

  it('recurring task: spawn created then removed on undo', () => {
    const t = q().addTask({ title: 'Water plants', recurrence: { kind: 'daily', interval: 1 }, dueDate: DAY });
    const before = snapshot();
    const rec = q().completeTask(t.id);
    expect(rec?.spawnedTaskId).toBeTruthy();
    expect(q().tasks).toHaveLength(2);
    q().uncompleteTask(t.id);
    expect(snapshot()).toEqual(before);
  });

  it('goal: reward paid once even after reopen + recomplete; landmark built once', () => {
    useProgress.setState({ levelRewardedUpTo: 99 }); // keep level-up coins out of the arithmetic
    const g = q().addGoal({ title: 'Learn guitar', landmarkId: 'lm_any', islandId: 'sprout-cove' });
    const a = q().addTask({ title: 'Buy guitar', goalId: g.id });
    const b = q().addTask({ title: 'First lesson', goalId: g.id });
    q().completeTask(a.id);
    const coinsBefore = p().coins;
    const rec = q().completeTask(b.id);
    // Finishing the last step only makes the goal ready: nothing is paid or built until the player confirms.
    expect(of('goal:completed')).toHaveLength(0);
    expect(of('landmark:built')).toHaveLength(0);
    expect(p().coins - coinsBefore).toBe(rec?.reward.coins);
    expect(q().goals[0].status).toBe('active');
    expect(q().completeGoal(g.id)).toBe(true);
    expect(of('goal:completed')).toHaveLength(1);
    expect(of('landmark:built')).toHaveLength(1);
    const goalBonus = p().coins - coinsBefore - (rec?.reward.coins ?? 0);
    expect(goalBonus).toBe(100);
    // Quests must not also send the goal reward through reward:grant (that would pay twice).
    expect(of('reward:grant')).toHaveLength(0);
    q().uncompleteTask(b.id);
    expect(q().goals[0].status).toBe('active');
    const coinsMid = p().coins;
    const rec2 = q().completeTask(b.id);
    expect(q().goals[0].status).toBe('active');
    expect(q().completeGoal(g.id)).toBe(true);
    expect(q().goals[0].status).toBe('complete');
    expect(of('goal:completed')).toHaveLength(2);
    expect(p().coins - coinsMid).toBe(rec2?.reward.coins);
    expect(of('landmark:built')).toHaveLength(1);
    expect(p().landmarks).toHaveLength(1);
  });

  it('a one-step goal cannot be farmed for landmarks or rewards by completing and undoing its step', () => {
    useProgress.setState({ levelRewardedUpTo: 99 });
    const g = q().addGoal({ title: 'Tiny', landmarkId: 'lm_any', islandId: 'sprout-cove' });
    const t = q().addTask({ title: 'Only step', goalId: g.id });
    const before = snapshot();
    for (let i = 0; i < 3; i++) {
      q().completeTask(t.id);
      q().uncompleteTask(t.id);
    }
    expect(of('goal:completed')).toHaveLength(0);
    expect(p().landmarks).toHaveLength(0);
    expect(snapshot()).toEqual(before);
  });

  it('villager quest: completes, undo reopens and blocks the claim', () => {
    const vq: VillagerQuest = {
      id: 'vq_test',
      templateId: 'q_test',
      villagerId: useVillagers.getState().quests[0]?.villagerId ?? 'v_test',
      kind: 'completeCount',
      title: 'Finish 1 task',
      description: '',
      target: 1,
      progress: 0,
      params: {},
      reward: { coins: 40, stars: 1, xp: 0, items: [] },
      offeredDay: DAY,
      expiresDay: DAY,
      status: 'active',
      countedCompletionIds: []
    };
    useVillagers.setState({ quests: [vq] });
    const t = q().addTask({ title: 'Sweep porch' });
    const before = snapshot();
    q().completeTask(t.id);
    expect(useVillagers.getState().quests[0].status).toBe('complete');
    q().uncompleteTask(t.id);
    expect(snapshot()).toEqual(before);
    const coins = p().coins;
    useVillagers.getState().claimQuest('vq_test');
    expect(p().coins).toBe(coins);
    expect(useVillagers.getState().quests[0].status).toBe('active');
  });

  it('claiming an unlock twice only claims once', () => {
    const node = getUnlockTree().find((n) => n.kind === 'island' && n.starCost > 0);
    expect(node).toBeTruthy();
    if (!node) return;
    useProgress.setState({ stars: node.starCost });
    const claimed: unknown[] = [];
    const off = bus.on('unlock:claimed', (x) => claimed.push(x));
    expect(p().claimUnlock(node.id)).toBe(true);
    expect(p().claimUnlock(node.id)).toBe(false);
    off();
    expect(claimed).toHaveLength(1);
    expect(isIslandUnlocked(node.targetId as IslandId)).toBe(true);
  });

  it('unlock:available fires once per node when stars cross its cost', () => {
    const node = getUnlockTree().find((n) => n.starCost > 0);
    if (!node) throw new Error('no paid nodes');
    useProgress.setState({ stars: node.starCost - 1 });
    const t = q().addTask({ title: 'Stretch' });
    q().completeTask(t.id);
    const avail = of('unlock:available').filter((e) => (e.payload as { node: { id: string } }).node.id === node.id);
    expect(avail).toHaveLength(1);
  });
});

describe('save round-trip', () => {
  it('every slice survives buildSaveFile → applySaveFile', () => {
    const g = q().addGoal({ title: 'Garden', landmarkId: 'lm_any', islandId: 'sprout-cove' });
    const t = q().addTask({ title: 'Plant 🌱 seeds', goalId: g.id, size: 'L', subtasks: [{ title: 'dig' }] });
    q().completeTask(t.id);
    useAvatar.getState().setLook({ name: 'Pip' });
    const file = JSON.parse(JSON.stringify(buildSaveFile()));
    const before = { ...snapshot(), look: useAvatar.getState().look, equipped: useAvatar.getState().equipped, island: useWorld.getState().currentIsland, landmarks: p().landmarks, villagers: useVillagers.getState().friendship };
    // Scramble then restore.
    applySaveFile({ ...file, slices: {} });
    expect(q().tasks).toHaveLength(0);
    applySaveFile(file);
    const after = { ...snapshot(), look: useAvatar.getState().look, equipped: useAvatar.getState().equipped, island: useWorld.getState().currentIsland, landmarks: p().landmarks, villagers: useVillagers.getState().friendship };
    expect(after).toEqual(before);
  });

  it('a partial old save (missing slices and fields) loads without throwing', () => {
    applySaveFile({ game: 'tidy-isles', version: 1, savedAt: 0, slices: { quests: { version: 1, data: { tasks: [{ id: 'x', title: 'Old' }] } }, progression: { version: 1, data: { coins: 12 } } } });
    expect(q().tasks.map((t) => t.title)).toEqual(['Old']);
    expect(p().coins).toBe(12);
    expect(todayKey()).toBe(DAY);
  });
});

describe('home', () => {
  it('real tasks build the home; undo never takes a stage back', () => {
    const { homeStage, isHomeBuilt } = progressionHome;
    const stages: number[] = [];
    const off = bus.on('home:stageChanged', (e) => stages.push(e.stage));
    expect(homeStage()).toBe(0);
    const ids = Array.from({ length: 10 }, (_, i) => q().addTask({ title: `Chore ${i}`, size: 'S' }).id);
    q().completeTask(ids[0]);
    q().completeTask(ids[1]);
    expect(homeStage()).toBe(1);
    expect(q().uncompleteTask(ids[1])).toBe(true);
    expect(q().uncompleteTask(ids[0])).toBe(true);
    expect(homeStage()).toBe(1);
    for (const id of ids) q().completeTask(id);
    expect(isHomeBuilt()).toBe(true);
    expect(stages).toEqual([1, 2, 3]);
    off();
  });

  it('a finished home, its furniture and being indoors survive a save round-trip', () => {
    for (let i = 0; i < 10; i++) q().completeTask(q().addTask({ title: `Chore ${i}`, size: 'S' }).id);
    const chair = STARTER_ITEM_IDS.find((id) => p().placeItem(id, 'home', 1, -3, 0) !== null);
    expect(chair).toBeTruthy();
    useWorld.setState({ location: 'home' });
    const file = JSON.parse(JSON.stringify(buildSaveFile()));
    applySaveFile({ ...file, slices: {} });
    expect(useWorld.getState().location).toBe('island');
    expect(progressionHome.homeStage()).toBe(0);
    applySaveFile(file);
    expect(useWorld.getState().location).toBe('home');
    expect(progressionHome.isHomeBuilt()).toBe(true);
    expect(p().placed).toEqual([expect.objectContaining({ itemId: chair, islandId: 'home', x: 1, z: -3 })]);
    useWorld.setState({ location: 'island' });
  });

  it('a save that says "indoors" without a finished home wakes up outside', () => {
    applySaveFile({ game: 'tidy-isles', version: 1, savedAt: 0, slices: { world: { version: 1, data: { currentIsland: 'sprout-cove', location: 'home' } } } });
    bus.emit('save:imported', {});
    expect(useWorld.getState().location).toBe('island');
  });
});

describe('ui seams', () => {
  it('opening a panel ends a conversation', () => {
    const vid = getUnlockTree().find((n) => n.kind === 'villager' && n.starCost === 0)?.targetId;
    expect(vid).toBeTruthy();
    useVillagers.getState().startTalk(vid as string);
    expect(useVillagers.getState().talkingTo).toBe(vid);
    useUI.getState().openPanel('shop');
    expect(useVillagers.getState().talkingTo).toBeNull();
    useUI.getState().closeAll();
  });

  it('reset leaves decorate mode (regression: toolbar stuck after a reset)', async () => {
    useUI.getState().setDecorating(true);
    await resetGame();
    expect(useUI.getState().decorating).toBe(false);
  });
});

describe('world seams', () => {
  it('a landmark built past the layout slots is still interactable where it is drawn (regression)', async () => {
    const { landmarkPosition } = await import('../progression');
    const { updateNearby, playerRuntime } = await import('../world/store');
    const { getIslandLayout } = await import('../world');
    const slots = getIslandLayout('sprout-cove').landmarkSlots.length;
    const lm = { goalId: 'g_overflow', landmarkId: 'lm_x', islandId: 'sprout-cove' as const, slot: slots + 2, goalTitle: 'Overflow', builtAt: 0 };
    useProgress.setState({ landmarks: [lm] });
    useWorld.setState({ currentIsland: 'sprout-cove', spots: {} });
    const pos = landmarkPosition(lm);
    playerRuntime.x = pos.x + 0.5;
    playerRuntime.z = pos.z;
    expect(updateNearby()).toEqual({ kind: 'landmark', goalId: 'g_overflow' });
  });
});
