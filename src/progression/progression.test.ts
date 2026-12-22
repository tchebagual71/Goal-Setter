import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../world', () => import('./test-fixtures').then((m) => m.worldMock));
vi.mock('../avatar', () => import('./test-fixtures').then((m) => m.avatarMock));
vi.mock('../villagers', () => import('./test-fixtures').then((m) => m.villagersMock));
vi.mock('../content', () => import('./test-fixtures').then((m) => m.contentMockWithFurnishings()));

import { bus, type GameEvents } from '../core/events';
import { setFrozenTime } from '../core/time';
import type { CompletionRecord, Goal, RewardBundle } from '../core/types';
import { setProgressionContent } from './content-source';
import { levelForXp, totalXpForLevel } from './levels';
import { __resetProgressionListeners, initProgression } from './listeners';
import { footprintCells, placementProblem, rotatedFootprint } from './placement';
import { computeShopStock, sellableItems } from './shop-logic';
import {
  availableUnlocks,
  buildLandmark,
  getUnlockTree,
  grant,
  handleTaskCompleted,
  hasTool,
  hydrateProgress,
  isIslandUnlocked,
  isVillagerUnlocked,
  homeStage,
  isHomeBuilt,
  landmarkPosition,
  noteLifetimeTasks,
  packIndoorDecor,
  placementProblemFor,
  resetProgress,
  revertCompletion,
  serializeProgress,
  setProgressionRng,
  setupFreshSave,
  shopStock,
  useProgress
} from './store';
import { FIXTURE_CONTENT, FIXTURE_ITEMS, mockState, seq } from './test-fixtures';
import { useDecor } from './decor-store';

const ZERO: RewardBundle = { coins: 0, stars: 0, xp: 0, items: [] };

function record(id: string, r: Partial<RewardBundle> = {}): CompletionRecord {
  const reward = { ...ZERO, ...r };
  return {
    id,
    taskId: `t_${id}`,
    taskTitle: 'Water plants',
    category: 'home',
    size: 'M',
    goalId: null,
    wasOverdue: false,
    at: 0,
    dayKey: '2026-12-21',
    reward: {
      ...reward,
      base: { coins: reward.coins, stars: reward.stars, xp: reward.xp },
      bonuses: [],
      comboMultiplier: 1,
      tasksToday: 1,
      streakDays: 1,
      drop: null
    },
    spawnedTaskId: null
  };
}

function goal(id: string, islandId: Goal['islandId'] = 'sprout-cove'): Goal {
  return { id, title: `Goal ${id}`, notes: '', landmarkId: 'lm_fountain', islandId, status: 'complete', createdAt: 0, completedAt: 0, rewardClaimed: true };
}

type Captured = { [K in keyof GameEvents]?: GameEvents[K][] };
let events: Captured = {};
const offs: (() => void)[] = [];
function capture<K extends keyof GameEvents>(...keys: K[]) {
  for (const k of keys) {
    offs.push(
      bus.on(k, (p) => {
        (events[k] ??= [] as never[]).push(p as never);
      })
    );
  }
}

beforeEach(() => {
  setProgressionContent(FIXTURE_CONTENT);
  resetProgress();
  setProgressionRng(seq(0.99));
  mockState.equipped.clear();
  mockState.blocked.clear();
  mockState.obstacles.clear();
  events = {};
  capture('home:stageChanged', 'wallet:changed', 'level:up', 'unlock:available', 'unlock:claimed', 'item:acquired', 'gift:received', 'landmark:built', 'shop:purchased', 'item:placed');
  setFrozenTime(new Date(2026, 11, 21, 12).getTime()); // winter (north)
});

afterEach(() => {
  offs.splice(0).forEach((o) => o());
  __resetProgressionListeners();
  setFrozenTime(null);
  useDecor.setState({ mode: null, itemId: null, uid: null });
});

describe('level curve', () => {
  it('needs 50 + 25·L xp from L to L+1', () => {
    expect(levelForXp(0)).toEqual({ level: 1, into: 0, needed: 75 });
    expect(levelForXp(74).level).toBe(1);
    expect(levelForXp(75)).toEqual({ level: 2, into: 0, needed: 100 });
    expect(levelForXp(175).level).toBe(3);
    expect(totalXpForLevel(5)).toBe(75 + 100 + 125 + 150);
    expect(levelForXp(totalXpForLevel(5) - 1).level).toBe(4);
    expect(levelForXp(-10).level).toBe(1);
  });
});

describe('grant & revert', () => {
  it('grants currency and items, emitting wallet/item events', () => {
    grant({ coins: 30, stars: 2, xp: 20, items: ['decor_lucky_shell'] }, 'task');
    const s = useProgress.getState();
    expect([s.coins, s.stars, s.xp, s.level]).toEqual([30, 2, 20, 1]);
    expect(s.inventory.decor_lucky_shell).toBe(1);
    expect(s.discovered).toContain('decor_lucky_shell');
    expect(events['item:acquired']).toEqual([{ itemId: 'decor_lucky_shell', source: 'drop', isNew: true }]);
    expect(events['wallet:changed']?.at(-1)).toMatchObject({ coins: 30, stars: 2, xp: 20, level: 1 });
  });

  it('levels up with +50 coins, item every 5th level, paid once', () => {
    grant({ coins: 0, stars: 0, xp: totalXpForLevel(5), items: [] }, 'task');
    const s = useProgress.getState();
    expect(s.level).toBe(5);
    expect(events['level:up']?.map((e) => e.level)).toEqual([2, 3, 4, 5]);
    expect(s.coins).toBe(200);
    expect(events['level:up']?.[3].reward.items).toEqual(['furniture_level_throne']);
    expect(s.inventory.furniture_level_throne).toBe(1);
    // drop a level via revert, regain it: no second payout
    revertCompletion(record('x', { xp: 10 }));
    expect(useProgress.getState().level).toBe(4);
    events = {};
    grant({ coins: 0, stars: 0, xp: 10, items: [] }, 'task');
    expect(useProgress.getState().level).toBe(5);
    expect(events['level:up']).toBeUndefined();
    expect(useProgress.getState().coins).toBe(200);
  });

  it('reverts a completion exactly, clamping coins at zero and never re-celebrating', () => {
    initProgression();
    const rec = record('r1', { coins: 40, stars: 3, xp: 80, items: ['decor_lucky_shell'] });
    bus.emit('task:completed', { task: {} as never, record: rec });
    let s = useProgress.getState();
    expect([s.coins, s.stars, s.xp, s.level]).toEqual([90, 3, 80, 2]);
    useProgress.setState({ coins: 20 }); // spent some
    events = {};
    bus.emit('task:uncompleted', { task: {} as never, record: rec });
    s = useProgress.getState();
    expect([s.coins, s.stars, s.xp, s.level]).toEqual([0, 0, 0, 1]);
    expect(s.inventory.decor_lucky_shell).toBeUndefined();
    expect(s.discovered).not.toContain('decor_lucky_shell');
    expect(events['level:up']).toBeUndefined();
    expect(s.ledger).toHaveLength(0);
  });

  it('keeps a drop that was placed or equipped', () => {
    const rec = record('r2', { items: ['decor_lucky_shell'] });
    handleTaskCompleted(rec);
    useProgress.setState({ home: { tasksBest: 10, wall: 0, floor: 0 } });
    const placed = useProgress.getState().placeItem('decor_lucky_shell', 'home', 0, -2, 0);
    expect(placed).not.toBeNull();
    revertCompletion(rec);
    expect(useProgress.getState().placed).toHaveLength(1);
    expect(useProgress.getState().discovered).toContain('decor_lucky_shell');

    const rec2 = record('r3', { items: ['outfit_hat_sun'] });
    handleTaskCompleted(rec2);
    mockState.equipped.add('outfit_hat_sun');
    revertCompletion(rec2);
    expect(useProgress.getState().inventory.outfit_hat_sun).toBe(1);
  });

  it('never unclaims unlocks on revert', () => {
    const rec = record('r4', { stars: 12 });
    handleTaskCompleted(rec);
    expect(useProgress.getState().claimUnlock('island:blossom-key')).toBe(true);
    revertCompletion(rec);
    expect(useProgress.getState().stars).toBe(0);
    expect(isIslandUnlocked('blossom-key')).toBe(true);
  });

  it('is idempotent per record id', () => {
    const rec = record('dup', { coins: 10 });
    handleTaskCompleted(rec);
    handleTaskCompleted(rec);
    expect(useProgress.getState().coins).toBe(10);
  });
});

describe('surprise gifts', () => {
  it('guarantees a gift on the 7th completion since the last one and resets the counter', () => {
    setupFreshSave();
    for (let i = 0; i < 6; i++) handleTaskCompleted(record(`g${i}`));
    expect(events['gift:received']).toBeUndefined();
    expect(useProgress.getState().completionsSinceGift).toBe(6);
    handleTaskCompleted(record('g6'));
    expect(events['gift:received']).toHaveLength(1);
    const gift = events['gift:received']![0];
    expect(['decor_gift_bear', 'decor_gift_cake']).toContain(gift.itemId);
    expect(gift.fromVillagerId).toBe('v_guide');
    expect(gift.message).toContain('Mabel');
    expect(useProgress.getState().completionsSinceGift).toBe(0);
  });

  it('rolls a 12% chance', () => {
    setProgressionRng(seq(0.05, 0.1, 0.1, 0.1));
    handleTaskCompleted(record('lucky'));
    expect(events['gift:received']).toHaveLength(1);
  });

  it('revokes an unused gift on undo but keeps a placed one', () => {
    setupFreshSave();
    setProgressionRng(seq(0.01, 0.9, 0.5, 0.0));
    const rec = record('gift1', { coins: 5 });
    handleTaskCompleted(rec);
    const giftId = events['gift:received']![0].itemId;
    expect(useProgress.getState().inventory[giftId]).toBe(1);
    revertCompletion(rec);
    expect(useProgress.getState().inventory[giftId]).toBeUndefined();

    const rec2 = record('gift2');
    setProgressionRng(seq(0.01, 0.9, 0.5, 0.0));
    handleTaskCompleted(rec2);
    const gift2 = events['gift:received']![1].itemId;
    useProgress.setState({ home: { tasksBest: 10, wall: 0, floor: 0 } });
    useProgress.getState().placeItem(gift2, 'home', 1, -2, 0);
    revertCompletion(rec2);
    expect(useProgress.getState().placed.some((p) => p.itemId === gift2)).toBe(true);
  });

  it('decrements the gift counter on undo when no gift was given', () => {
    handleTaskCompleted(record('c1'));
    handleTaskCompleted(record('c2'));
    revertCompletion(record('c2'));
    expect(useProgress.getState().completionsSinceGift).toBe(1);
  });
});

describe('unlock tree', () => {
  it('builds ids and sorts by cost', () => {
    const tree = getUnlockTree();
    const ids = tree.map((n) => n.id);
    expect(ids).toContain('island:blossom-key');
    expect(ids).not.toContain('island:sprout-cove');
    expect(ids).toContain('villager:v_otto');
    expect(ids).toContain('landmark:lm_tower');
    expect(ids).toContain('tool:net');
    expect(ids).toContain('shopTier:4');
    const costs = tree.map((n) => n.starCost);
    expect([...costs].sort((a, b) => a - b)).toEqual(costs);
    expect(tree.find((n) => n.id === 'tool:umbrella')?.starCost).toBe(80);
    expect(tree.find((n) => n.id === 'shopTier:2')?.starCost).toBe(40);
  });

  it('auto-claims cost-0 nodes on a fresh save, silently, with starter items', () => {
    setupFreshSave();
    const s = useProgress.getState();
    expect(isVillagerUnlocked('v_guide')).toBe(true);
    expect(s.claimedUnlocks).toContain('landmark:lm_fountain');
    expect(s.claimedUnlocks).toContain('shopTier:0');
    expect(events['unlock:claimed']).toBeUndefined();
    expect(s.inventory.furniture_chair).toBe(1);
    expect(events['item:acquired']?.every((e) => e.source === 'starter' && e.isNew)).toBe(true);
    expect(events['level:up']).toBeUndefined();
  });

  it('emits unlock:available once per crossed node and claims with enough stars', () => {
    setupFreshSave();
    grant({ ...ZERO, stars: 5 }, 'task');
    expect(events['unlock:available']?.map((e) => e.node.id)).toEqual(['tool:net']);
    grant({ ...ZERO, stars: 7 }, 'task');
    expect(events['unlock:available']?.map((e) => e.node.id).sort()).toEqual(['island:blossom-key', 'tool:net', 'tool:watering-can', 'villager:v_otto'].sort());
    expect(availableUnlocks().map((n) => n.id).sort()).toEqual(['island:blossom-key', 'tool:net', 'tool:watering-can', 'villager:v_otto'].sort());
    expect(useProgress.getState().claimUnlock('island:pebble-shoals')).toBe(false);
    expect(useProgress.getState().claimUnlock('island:blossom-key')).toBe(true);
    expect(useProgress.getState().claimUnlock('island:blossom-key')).toBe(false);
    expect(events['unlock:claimed']).toHaveLength(1);
    expect(isIslandUnlocked('blossom-key')).toBe(true);
    expect(isIslandUnlocked('pebble-shoals')).toBe(false);
    expect(isIslandUnlocked('sprout-cove')).toBe(true);
  });
});

describe('shop', () => {
  it('daily stock is deterministic, filtered and 8 picks', () => {
    useProgress.setState({ stars: 0 });
    const a = shopStock('2026-12-21').map((i) => i.id);
    const b = shopStock('2026-12-21').map((i) => i.id);
    expect(a).toEqual(b);
    expect(a).toHaveLength(8);
    expect(a).not.toContain('furniture_table'); // needs 15 stars
    expect(a).not.toContain('lighting_sun_lamp'); // summer only
    expect(a).not.toContain('tool_net');
    expect(a).not.toContain('decor_lucky_shell');
    const other = computeShopStock(FIXTURE_ITEMS, '2026-12-22', 0, 'winter').map((i) => i.id);
    expect(other).toHaveLength(8);
    expect(sellableItems(FIXTURE_ITEMS, 0, 'winter').length).toBe(9);
  });

  it('buy rules: price, unlocks, once for outfits/tools, many for furniture', () => {
    useProgress.setState({ coins: 1000, stars: 0 });
    const st = useProgress.getState();
    expect(st.buy('furniture_table')).toBe(false); // locked by stars
    expect(st.buy('decor_lucky_shell')).toBe(false); // not sold
    expect(st.buy('lighting_sun_lamp')).toBe(false); // out of season
    expect(st.buy('furniture_chair')).toBe(true);
    expect(st.buy('furniture_chair')).toBe(true);
    expect(useProgress.getState().inventory.furniture_chair).toBe(2);
    expect(st.buy('outfit_hat_sun')).toBe(true);
    expect(st.buy('outfit_hat_sun')).toBe(false);
    expect(st.buy('tool_net')).toBe(false); // tool node not claimed
    useProgress.setState({ stars: 3 });
    expect(st.claimUnlock('tool:net')).toBe(true);
    expect(hasTool('net')).toBe(false);
    expect(st.buy('tool_net')).toBe(true);
    expect(hasTool('net')).toBe(true);
    expect(st.buy('tool_net')).toBe(false);
    expect(useProgress.getState().coins).toBe(1000 - 50 - 50 - 80 - 100);
    expect(events['shop:purchased']).toHaveLength(4);
    useProgress.setState({ coins: 10 });
    expect(st.buy('plant_fern')).toBe(false);
  });
});

describe('placement', () => {
  it('rotates footprints and computes cells', () => {
    expect(rotatedFootprint([2, 1], 0)).toEqual([2, 1]);
    expect(rotatedFootprint([2, 1], 1)).toEqual([1, 2]);
    expect(footprintCells([3, 1], 0, 0, 0).map((c) => `${c.x},${c.z}`)).toEqual(['-1,0', '0,0', '1,0']);
    expect(footprintCells([3, 1], 0, 0, 1).map((c) => `${c.x},${c.z}`)).toEqual(['0,-1', '0,0', '0,1']);
    expect(footprintCells([2, 2], 0, 0, 0)).toHaveLength(4);
  });

  it('checks bounds, overlap, rotation and walkability', () => {
    const base = { decorArea: { minX: -3, maxX: 3, minZ: -3, maxZ: 3 }, occupied: new Set<string>(), walkable: () => true };
    expect(placementProblem({ ...base, footprint: [3, 1], x: 3, z: 0, rot: 0 })).toBe('outside');
    expect(placementProblem({ ...base, footprint: [3, 1], x: 3, z: 0, rot: 1 })).toBeNull();
    expect(placementProblem({ ...base, footprint: [1, 1], x: 0, z: 0, rot: 0, occupied: new Set(['0,0']) })).toBe('overlap');
    expect(placementProblem({ ...base, footprint: [1, 1], x: 0, z: 0, rot: 0, walkable: () => false })).toBe('blocked');
  });

  it('places, moves and stores items through the store with obstacles', () => {
    useProgress.setState({ inventory: { outdoor_bench: 1, outdoor_mailbox: 2 } });
    const st = useProgress.getState();
    const bench = st.placeItem('outdoor_bench', 'sprout-cove', 0, 0, 0)!;
    expect(bench).not.toBeNull();
    expect(useProgress.getState().inventory.outdoor_bench).toBeUndefined();
    expect([...mockState.obstacles.keys()].filter((k) => k.startsWith(bench.uid))).toHaveLength(3);
    expect(placementProblemFor('outdoor_mailbox', 'sprout-cove', 1, 0, 0)).toBe('overlap');
    expect(st.placeItem('outdoor_mailbox', 'sprout-cove', 1, 0, 0)).toBeNull();
    expect(st.placeItem('outdoor_mailbox', 'sprout-cove', 1, 1, 0)).not.toBeNull();
    // other islands don't collide
    expect(placementProblemFor('outdoor_mailbox', 'blossom-key', 0, 0, 0)).toBeNull();
    // the bench can rotate in place despite its own obstacle cells
    mockState.blocked.add('0,0');
    expect(st.moveItem(bench.uid, 0, 0, 1)).toBe(true);
    mockState.blocked.clear();
    expect(st.moveItem(bench.uid, 0, -2, 0)).toBe(true);
    expect(useProgress.getState().placed.find((p) => p.uid === bench.uid)).toMatchObject({ x: 0, z: -2 });
    st.storeItem(bench.uid);
    expect(useProgress.getState().inventory.outdoor_bench).toBe(1);
    expect([...mockState.obstacles.keys()].some((k) => k.startsWith(bench.uid))).toBe(false);
    expect(st.placeItem('outfit_hat_sun', 'sprout-cove', 0, 0, 0)).toBeNull();
  });

  it('decor session: ghost validity follows taps, rotate, place', () => {
    useProgress.setState({ inventory: { outdoor_bench: 1 } });
    const d = useDecor.getState();
    d.startPlacing('outdoor_bench');
    useDecor.getState().setCursor(3.2, 0.1);
    expect(useDecor.getState().valid).toBe(false);
    expect(useDecor.getState().problem).toBe('outside');
    useDecor.getState().rotate();
    expect(useDecor.getState().valid).toBe(true);
    expect(useDecor.getState().confirm()).toBe(true);
    expect(useProgress.getState().placed[0]).toMatchObject({ x: 3, z: 0, rot: 1 });
    expect(useDecor.getState().mode).toBeNull();
  });
});

describe('own obstacle while moving', () => {
  it('ignores the moved item’s own cells for walkability', () => {
    useProgress.setState({ inventory: { outdoor_mailbox: 1 } });
    const p = useProgress.getState().placeItem('outdoor_mailbox', 'sprout-cove', 0, 0, 0)!;
    mockState.blocked.add('0,0'); // world reports its own obstacle
    expect(useProgress.getState().moveItem(p.uid, 0, 0, 2)).toBe(true);
  });
});

describe('catalog milestones', () => {
  it('grants the milestone item once when discoveries reach the count', () => {
    grant({ ...ZERO, items: ['furniture_chair', 'plant_fern', 'decor_vase', 'decor_rug'] }, 'shop');
    expect(useProgress.getState().catalogMilestonesClaimed).toEqual([]);
    grant({ ...ZERO, items: ['wall_clock'] }, 'shop');
    const s = useProgress.getState();
    expect(s.catalogMilestonesClaimed).toEqual([5]);
    expect(s.inventory.furniture_catalog_trophy).toBe(1);
    grant({ ...ZERO, items: ['outdoor_mailbox'] }, 'shop');
    expect(useProgress.getState().inventory.furniture_catalog_trophy).toBe(1);
  });
});

describe('landmarks', () => {
  it('assigns the next free slot per island, once per goal', () => {
    initProgression();
    bus.emit('goal:completed', { goal: goal('g1'), reward: { coins: 100, stars: 5, xp: 100, items: [] } });
    bus.emit('goal:completed', { goal: goal('g1'), reward: ZERO });
    bus.emit('goal:completed', { goal: goal('g2'), reward: ZERO });
    bus.emit('goal:completed', { goal: goal('g3', 'blossom-key'), reward: ZERO });
    const lms = useProgress.getState().landmarks;
    expect(lms.map((l) => [l.goalId, l.islandId, l.slot])).toEqual([
      ['g1', 'sprout-cove', 0],
      ['g2', 'sprout-cove', 1],
      ['g3', 'blossom-key', 0]
    ]);
    expect(events['landmark:built']).toHaveLength(3);
    expect(useProgress.getState().coins).toBe(100 + 50); // goal reward + level up
    expect(mockState.obstacles.has('lm:g1')).toBe(true);
    expect(landmarkPosition(lms[0])).toEqual({ x: 8, z: 8 });
    // a third landmark on the same island falls back to a ring around the plaza
    const third = buildLandmark(goal('g4'))!;
    const pos = landmarkPosition(third);
    expect(Number.isFinite(pos.x) && Number.isFinite(pos.z)).toBe(true);
  });
});

describe('spots', () => {
  it('grants a matching collectible, preferring undiscovered ones', () => {
    initProgression();
    setProgressionRng(seq(0.0));
    bus.emit('world:spotUsed', { spotId: 's1', kind: 'bug', islandId: 'sprout-cove' });
    bus.emit('world:spotUsed', { spotId: 's2', kind: 'bug', islandId: 'sprout-cove' });
    const s = useProgress.getState();
    expect(s.discovered).toContain('collectible_glow_beetle');
    expect(s.discovered).toContain('collectible_moth');
    expect(s.coins).toBe(0);
  });
});

describe('persistence', () => {
  it('hydrates tolerantly and round-trips', () => {
    expect(hydrateProgress(null).level).toBe(1);
    const h = hydrateProgress({
      coins: '12',
      stars: 4,
      xp: 80,
      inventory: { a: 2, b: -1, c: 'x' },
      discovered: ['a', 3, 'a'],
      placed: [{ uid: 'u', itemId: 'a', islandId: 'sprout-cove', x: 1.2, z: 2, rot: 7 }, { uid: 'bad', islandId: 'nowhere' }],
      landmarks: [{ goalId: 'g', landmarkId: 'lm', islandId: 'blossom-key' }],
      ledger: 'nope'
    });
    expect(h.coins).toBe(0);
    expect(h.stars).toBe(4);
    expect(h.level).toBe(2);
    expect(h.inventory).toEqual({ a: 2 });
    expect(h.discovered).toEqual(['a']);
    expect(h.placed).toEqual([{ uid: 'u', itemId: 'a', islandId: 'sprout-cove', x: 1, z: 2, rot: 0 }]);
    expect(h.landmarks[0]).toMatchObject({ slot: 0, goalTitle: 'A big goal' });
    expect(h.ledger).toEqual([]);
    grant({ coins: 5, stars: 1, xp: 3, items: ['plant_fern'] }, 'shop');
    const snap = JSON.parse(JSON.stringify(serializeProgress()));
    expect(hydrateProgress(snap)).toEqual(serializeProgress());
  });
});

describe('home', () => {
  it('builds from lifetime tasks and never loses a stage (undo-safe)', () => {
    expect(homeStage()).toBe(0);
    expect(noteLifetimeTasks(1)).toBe(0);
    expect(noteLifetimeTasks(2)).toBe(1);
    expect(events['home:stageChanged']).toEqual([{ stage: 1, previous: 0 }]);
    // Undo drops the lifetime count: the home keeps what was built.
    expect(noteLifetimeTasks(1)).toBe(1);
    expect(noteLifetimeTasks(0)).toBe(1);
    expect(useProgress.getState().home.tasksBest).toBe(2);
    expect(noteLifetimeTasks(2)).toBe(1);
    expect(events['home:stageChanged']).toHaveLength(1);
    // A jump over several stages announces the stage reached, once.
    expect(noteLifetimeTasks(11)).toBe(3);
    expect(events['home:stageChanged']?.[1]).toEqual({ stage: 3, previous: 1 });
    expect(isHomeBuilt()).toBe(true);
    noteLifetimeTasks(3);
    expect(isHomeBuilt()).toBe(true);
  });

  it('syncs silently when a save loads', () => {
    expect(noteLifetimeTasks(40, { silent: true })).toBe(3);
    expect(events['home:stageChanged']).toBeUndefined();
  });

  it('indoor pieces need the finished home; garden pieces stay outside', () => {
    expect(placementProblemFor('furniture_chair', 'sprout-cove', 0, 0, 0)).toBe('wrongPlace');
    expect(placementProblemFor('furniture_chair', 'home', 0, -2, 0)).toBe('wrongPlace'); // not built yet
    noteLifetimeTasks(10);
    expect(placementProblemFor('furniture_chair', 'home', 0, -2, 0)).toBeNull();
    expect(placementProblemFor('outdoor_mailbox', 'home', 0, -2, 0)).toBe('wrongPlace');
    expect(placementProblemFor('outdoor_mailbox', 'sprout-cove', 0, 0, 0)).toBeNull();
    expect(placementProblemFor('plant_fern', 'home', 0, -2, 0)).toBeNull();
    expect(placementProblemFor('plant_fern', 'sprout-cove', 0, 0, 0)).toBeNull();
    expect(placementProblemFor('wall_clock', 'home', 2, -5, 0)).toBeNull();
  });

  it('room bounds, doorway and upgrades', () => {
    noteLifetimeTasks(10);
    // 6×6 room: x −3..2, z −5..0; the two cells inside the door stay free.
    expect(placementProblemFor('furniture_chair', 'home', -3, -5, 0)).toBeNull();
    expect(placementProblemFor('furniture_chair', 'home', 2, 0, 0)).toBeNull();
    expect(placementProblemFor('furniture_chair', 'home', 3, -2, 0)).toBe('outside');
    expect(placementProblemFor('furniture_chair', 'home', 0, -6, 0)).toBe('outside');
    expect(placementProblemFor('furniture_chair', 'home', 0, 1, 0)).toBe('outside');
    expect(placementProblemFor('furniture_chair', 'home', 0, 0, 0)).toBe('doorway');
    expect(placementProblemFor('furniture_chair', 'home', -1, 0, 0)).toBe('doorway');
    expect(placementProblemFor('furniture_bench', 'home', 1, 0, 0)).toBe('doorway'); // 3 wide, covers (0,0)
    // Island walkability does not matter indoors.
    mockState.blocked.add('1,-2');
    expect(placementProblemFor('furniture_chair', 'home', 1, -2, 0)).toBeNull();
    mockState.blocked.clear();

    useProgress.setState({ inventory: { furniture_chair: 3, furniture_bench: 1 } });
    const st = useProgress.getState();
    const corner = st.placeItem('furniture_chair', 'home', -3, -5, 0)!;
    expect(corner.islandId).toBe('home');
    expect(events['item:placed']?.[0]).toMatchObject({ islandId: 'home' });
    expect(placementProblemFor('furniture_chair', 'home', -3, -5, 0)).toBe('overlap');
    // The same cell on an island is unrelated.
    expect(placementProblemFor('plant_fern', 'sprout-cove', -3, -3, 0)).toBeNull();

    useProgress.setState({ claimedUnlocks: [...useProgress.getState().claimedUnlocks, 'home:room-2'] });
    expect(placementProblemFor('furniture_chair', 'home', 3, -7, 0)).toBeNull();
    expect(placementProblemFor('furniture_chair', 'home', 4, -2, 0)).toBe('outside');
    useProgress.setState({ claimedUnlocks: [...useProgress.getState().claimedUnlocks, 'home:room-3'] });
    expect(placementProblemFor('furniture_chair', 'home', 4, -9, 0)).toBeNull();
    expect(placementProblemFor('furniture_chair', 'home', -5, -9, 0)).toBeNull();
    expect(placementProblemFor('furniture_chair', 'home', 5, -2, 0)).toBe('outside');
    // What was placed in the small room is still valid in the big one.
    expect(useProgress.getState().moveItem(corner.uid, corner.x, corner.z, 1)).toBe(true);
  });

  it('old saves: indoor pieces on islands go back to the bag once, garden pieces stay', () => {
    useProgress.setState({
      inventory: { furniture_chair: 1 },
      placed: [
        { uid: 'a', itemId: 'furniture_chair', islandId: 'sprout-cove', x: 0, z: 0, rot: 0 },
        { uid: 'b', itemId: 'outdoor_mailbox', islandId: 'sprout-cove', x: 1, z: 1, rot: 0 },
        { uid: 'c', itemId: 'plant_fern', islandId: 'blossom-key', x: 0, z: 0, rot: 0 },
        { uid: 'd', itemId: 'furniture_bench', islandId: 'blossom-key', x: 0, z: 2, rot: 0 }
      ]
    });
    expect(packIndoorDecor()).toBe(2);
    const s = useProgress.getState();
    expect(s.placed.map((p) => p.uid)).toEqual(['b', 'c']);
    expect(s.inventory).toMatchObject({ furniture_chair: 2, furniture_bench: 1 });
    expect(packIndoorDecor()).toBe(0);
  });

  it('home state and home placements round-trip through the save slice', () => {
    noteLifetimeTasks(12);
    useProgress.getState().setHomeStyle({ wall: 2, floor: 3 });
    useProgress.setState({ inventory: { furniture_chair: 1 } });
    useProgress.getState().placeItem('furniture_chair', 'home', 1, -3, 1);
    const snap = JSON.parse(JSON.stringify(serializeProgress()));
    expect(snap.home).toEqual({ tasksBest: 12, wall: 2, floor: 3 });
    const h = hydrateProgress(snap);
    expect(h.home).toEqual({ tasksBest: 12, wall: 2, floor: 3 });
    expect(h.placed).toEqual([expect.objectContaining({ itemId: 'furniture_chair', islandId: 'home', x: 1, z: -3, rot: 1 })]);
    // Saves from before the home existed, and junk, fall back to an empty plot with default style.
    expect(hydrateProgress({ coins: 3 }).home).toEqual({ tasksBest: 0, wall: 0, floor: 0 });
    expect(hydrateProgress({ home: { tasksBest: -4, wall: 99, floor: 'x' } }).home).toEqual({ tasksBest: 0, wall: 0, floor: 0 });
  });
});
