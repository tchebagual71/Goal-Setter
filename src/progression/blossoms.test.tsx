import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../world', () => import('./test-fixtures').then((m) => m.worldMock));
vi.mock('../avatar', () => import('./test-fixtures').then((m) => m.avatarMock));
vi.mock('../villagers', () => import('./test-fixtures').then((m) => m.villagersMock));
vi.mock('../content', () => import('./test-fixtures').then((m) => m.contentMock));

import { BLOSSOMS } from '../content/items/blossoms';
import { bus, type GameEvents } from '../core/events';
import type { CompletionRecord, ItemDef, RewardBundle, UnlockNode } from '../core/types';
import { useUI } from '../core/ui-store';
import {
  BLOSSOM_COINS,
  BLOSSOM_STEP,
  blossomBase,
  blossomCost,
  blossomOffer,
  blossomPool,
  blossomProgressText,
  blossomsEarned,
  blossomStatus as statusFor,
  rewardKey,
  sanitizeBlossoms,
  takenItems,
  type BlossomPick,
  type BlossomReward
} from './blossoms';
import { sourceHint } from './CatalogPanel';
import { setProgressionContent } from './content-source';
import { StarTreePanel } from './StarTreePanel';
import {
  availableUnlocks,
  blossomStatus,
  blossomTrackBase,
  claimableBlossoms,
  currentBlossomOffer,
  getUnlockTree,
  grant,
  handleTaskCompleted,
  hydrateProgress,
  resetProgress,
  revertCompletion,
  serializeProgress,
  setProgressionRng,
  setupFreshSave,
  useProgress
} from './store';
import { FIXTURE_CONTENT, FIXTURE_ITEMS, FIXTURE_PACK, mockState, seq } from './test-fixtures';

const ZERO: RewardBundle = { coins: 0, stars: 0, xp: 0, items: [] };
const node = (id: string, starCost: number): UnlockNode => ({ id, kind: 'island', targetId: id, label: id, starCost });

function poolItem(id: string, category: ItemDef['category'], extra: Partial<ItemDef> = {}): ItemDef {
  return {
    id,
    name: id.replace(/_/g, ' '),
    category,
    rarity: 'rare',
    description: `Exclusive ${id}.`,
    price: 0,
    unlockStars: 200,
    sources: ['blossom'],
    iconColor: '#c3b1e1',
    model: { footprint: [1, 1], parts: [{ shape: 'sphere', size: [0.3], position: [0, 0.3, 0], color: '#c3b1e1' }] },
    ...extra
  };
}

/** Six exclusives over the four kinds the game offers. */
const POOL: ItemDef[] = [
  poolItem('furniture_star_seat', 'furniture'),
  poolItem('furniture_star_desk', 'furniture'),
  poolItem('decor_star_globe', 'decor'),
  poolItem('outdoor_star_arch', 'outdoor'),
  poolItem('plant_star_tree', 'plant'),
  poolItem('outfit_hat_star_crown', 'outfit', { model: undefined, outfit: { slot: 'hat', style: 'flowerCrown', color: '#c3b1e1', accent: '#ffcf3f', pattern: 'stars' } })
];

function record(id: string, stars: number): CompletionRecord {
  const reward = { ...ZERO, stars };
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
    reward: { ...reward, base: { coins: 0, stars, xp: 0 }, bonuses: [], comboMultiplier: 1, tasksToday: 1, streakDays: 1, drop: null },
    spawnedTaskId: null
  };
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
const p = () => useProgress.getState();
const giveStars = (stars: number) => grant({ ...ZERO, stars }, 'task');
const firstKey = () => rewardKey((currentBlossomOffer() as { options: BlossomReward[] }).options[0]);

beforeEach(() => {
  setProgressionContent({ ...FIXTURE_CONTENT, pack: { ...FIXTURE_PACK, items: [...FIXTURE_ITEMS, ...POOL] } });
  resetProgress();
  setProgressionRng(seq(0.5));
  mockState.equipped.clear();
  useUI.setState({ panel: null, params: {}, stack: [], toasts: [] });
  events = {};
  capture('unlock:available', 'unlock:claimed', 'gift:received', 'item:acquired', 'wallet:changed');
});
afterEach(() => {
  cleanup();
  offs.splice(0).forEach((o) => o());
  setProgressionRng(null);
  setProgressionContent(null);
});

describe('blossom math', () => {
  it('starts at the last fixed node, never below 200★', () => {
    expect(blossomBase([])).toBe(200);
    expect(blossomBase([node('a', 10), node('b', 190)])).toBe(200);
    expect(blossomBase([node('a', 10), node('b', 240)])).toBe(240);
    expect(blossomTrackBase()).toBe(200); // the fixture tree tops out at 25★
  });

  it('earns one blossom per 25★ past the base', () => {
    expect(BLOSSOM_STEP).toBe(25);
    const earned = (s: number) => blossomsEarned(s, 200);
    expect([0, 199, 200, 224].map(earned)).toEqual([0, 0, 0, 0]);
    expect([225, 249, 250, 274, 275, 1200].map(earned)).toEqual([1, 1, 2, 2, 3, 40]);
    expect(earned(Number.NaN)).toBe(0);
    expect([1, 2, 10].map((i) => blossomCost(i, 200))).toEqual([225, 250, 450]);
  });

  it('reports claimable blossoms and the distance to the next one', () => {
    const none = { starsBest: 0, picks: [] };
    expect(statusFor(150, none, 200)).toMatchObject({ started: false, earned: 0, claimable: 0, claimIndex: null, nextIndex: 1, nextCost: 225, toGo: 75, progress: 0 });
    expect(statusFor(200, none, 200)).toMatchObject({ started: true, toGo: 25, progress: 0 });
    const s = statusFor(238, none, 200);
    expect(s).toMatchObject({ earned: 1, claimed: 0, claimable: 1, claimIndex: 1, nextIndex: 2, nextCost: 250, toGo: 12 });
    expect(s.progress).toBeCloseTo(13 / 25);
    expect(blossomProgressText(s)).toBe('12★ to your next Star Blossom');
  });

  it('counts from the best stars ever seen, minus what was claimed', () => {
    const pick: BlossomPick = { index: 1, reward: { kind: 'coins', coins: 400 } };
    // 260★ once, undone back to 240★: both blossoms stay earned, the next is still the third.
    expect(statusFor(240, { starsBest: 260, picks: [] }, 200)).toMatchObject({ earned: 2, claimable: 2, claimIndex: 1, nextIndex: 3, nextCost: 275, toGo: 35, progress: 0 });
    expect(statusFor(240, { starsBest: 260, picks: [pick] }, 200)).toMatchObject({ earned: 2, claimed: 1, claimable: 1, claimIndex: 2 });
    // A claimed blossom is never taken back, even if the best reads lower than it needed.
    expect(statusFor(210, { starsBest: 210, picks: [pick] }, 200)).toMatchObject({ earned: 1, claimed: 1, claimable: 0, claimIndex: null, nextIndex: 2, toGo: 40 });
  });
});

describe('blossom offers', () => {
  const ids = (o: BlossomReward[]) => o.map(rewardKey);

  it('is the same every time for a blossom index and save seed', () => {
    for (const [index, seed] of [[1, 7], [2, 7], [9, 123456789], [3, 0]] as const) {
      expect(blossomOffer(index, seed, POOL, new Set())).toEqual(blossomOffer(index, seed, [...POOL].reverse(), new Set()));
    }
  });

  it('differs between blossoms and between saves', () => {
    const byIndex = new Set(Array.from({ length: 12 }, (_, i) => ids(blossomOffer(i + 1, 7, BLOSSOMS, new Set())).join('|')));
    const bySeed = new Set(Array.from({ length: 12 }, (_, i) => ids(blossomOffer(1, 1000 + i, BLOSSOMS, new Set())).join('|')));
    expect(byIndex.size).toBeGreaterThan(6);
    expect(bySeed.size).toBeGreaterThan(6);
  });

  it('offers three different exclusives, of three different kinds while the pool allows', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const offer = blossomOffer(1, seed, BLOSSOMS, new Set());
      expect(offer).toHaveLength(3);
      expect(offer.every((o) => o.kind === 'item')).toBe(true);
      const items = offer.map((o) => BLOSSOMS.find((i) => o.kind === 'item' && i.id === o.itemId) as ItemDef);
      expect(new Set(items.map((i) => i.id)).size).toBe(3);
      const kind = (i: ItemDef) => (i.category === 'plant' ? 'outdoor' : i.category === 'lighting' ? 'decor' : i.category);
      expect(new Set(items.map(kind)).size).toBe(3);
    }
  });

  it('never offers a reward that was already taken, and tops up with coins as the pool runs out', () => {
    const taken = new Set(POOL.slice(0, 4).map((i) => i.id));
    const two = blossomOffer(5, 3, POOL, taken);
    expect(ids(two).sort()).toEqual(['coins', `item:${POOL[4].id}`, `item:${POOL[5].id}`].sort());
    taken.add(POOL[4].id);
    expect(ids(blossomOffer(6, 3, POOL, taken)).sort()).toEqual(['coins', `item:${POOL[5].id}`]);
    taken.add(POOL[5].id);
    expect(blossomOffer(7, 3, POOL, taken)).toEqual([{ kind: 'coins', coins: BLOSSOM_COINS }]);
    expect(blossomOffer(5000, 3, POOL, taken)).toEqual([{ kind: 'coins', coins: BLOSSOM_COINS }]);
    expect(blossomOffer(1, 3, [], new Set())).toEqual([{ kind: 'coins', coins: BLOSSOM_COINS }]);
  });

  it('only draws from items marked as blossom exclusives', () => {
    expect(blossomPool([...FIXTURE_ITEMS, ...POOL]).map((i) => i.id)).toEqual(POOL.map((i) => i.id).sort());
    expect(takenItems([{ index: 1, reward: { kind: 'item', itemId: 'a' } }, { index: 2, reward: { kind: 'coins', coins: 1 } }])).toEqual(new Set(['a']));
  });
});

describe('the Starbloom set (real content)', () => {
  it('has 24 exclusives across furniture, decor, garden and outfits', () => {
    expect(BLOSSOMS).toHaveLength(24);
    expect(new Set(BLOSSOMS.map((i) => i.id)).size).toBe(24);
    const count = (...cats: ItemDef['category'][]) => BLOSSOMS.filter((i) => cats.includes(i.category)).length;
    expect([count('furniture'), count('decor', 'lighting'), count('outdoor', 'plant'), count('outfit')]).toEqual([6, 6, 6, 6]);
  });

  it('can only come from a Star Blossom', () => {
    for (const it of BLOSSOMS) {
      expect(it.sources, it.id).toEqual(['blossom']);
      expect(it.price, it.id).toBe(0);
      expect(it.id.startsWith(`${it.category}_`), it.id).toBe(true);
      expect(it.description.length, it.id).toBeLessThanOrEqual(100);
      expect(!!it.outfit, it.id).toBe(it.category === 'outfit');
      if (!it.outfit) {
        expect(it.model?.parts.length, it.id).toBeGreaterThanOrEqual(3);
        expect(it.model?.parts.length, it.id).toBeLessThanOrEqual(14);
      }
      expect(sourceHint(it)).toMatch(/Star Blossom/);
    }
  });

  it('lasts 24 blossoms without a repeat, then pays coins forever', () => {
    const picks: BlossomPick[] = [];
    for (let index = 1; index <= 30; index++) {
      const offer = blossomOffer(index, 99, BLOSSOMS, takenItems(picks));
      picks.push({ index, reward: offer[0] });
    }
    const items = picks.filter((x) => x.reward.kind === 'item');
    expect(items).toHaveLength(24);
    expect(takenItems(picks).size).toBe(24);
    expect(picks.slice(24).every((x) => x.reward.kind === 'coins')).toBe(true);
  });
});

describe('earning and claiming', () => {
  it('earns a blossom at 225★ and signals it like any other unlock', () => {
    setupFreshSave();
    giveStars(224);
    expect(claimableBlossoms()).toBe(0);
    expect(currentBlossomOffer()).toBeNull();
    events = {};
    giveStars(1);
    expect(claimableBlossoms()).toBe(1);
    expect((events['unlock:available'] ?? []).map((e) => e.node)).toEqual([{ id: 'blossom:1', kind: 'feature', targetId: '1', label: 'Star Blossom 1', starCost: 225 }]);
    // The menu badge counts availableUnlocks(): fixed nodes and blossoms together.
    const fixed = getUnlockTree().filter((n) => n.starCost > 0).length;
    expect(availableUnlocks().map((n) => n.id)).toContain('blossom:1');
    expect(availableUnlocks()).toHaveLength(fixed + 1);
    expect(p().blossoms.seed).not.toBe(0);
  });

  it('announces every blossom crossed by one big grant', () => {
    giveStars(280);
    expect((events['unlock:available'] ?? []).map((e) => e.node.id).filter((id) => id.startsWith('blossom:'))).toEqual(['blossom:1', 'blossom:2', 'blossom:3']);
    expect(blossomStatus()).toMatchObject({ earned: 3, claimable: 3, claimIndex: 1, toGo: 20 });
  });

  it('offers the same three rewards every time it is asked', () => {
    giveStars(230);
    const a = currentBlossomOffer();
    const b = currentBlossomOffer();
    expect(a).toEqual(b);
    expect(a?.index).toBe(1);
    expect(a?.options).toHaveLength(3);
    // …and after a save round-trip.
    useProgress.setState(hydrateProgress(JSON.parse(JSON.stringify(serializeProgress()))));
    expect(currentBlossomOffer()).toEqual(a);
  });

  it('claims the chosen reward with a celebration and never the same blossom twice', () => {
    giveStars(230);
    const offer = currentBlossomOffer() as { index: number; options: BlossomReward[] };
    const choice = offer.options[1] as { kind: 'item'; itemId: string };
    events = {};
    expect(p().claimBlossom(1, 'item:not_on_offer')).toBe(false);
    expect(p().claimBlossom(2, rewardKey(choice))).toBe(false);
    expect(p().blossoms.picks).toEqual([]);

    expect(p().claimBlossom(1, rewardKey(choice))).toBe(true);
    expect(p().inventory[choice.itemId]).toBe(1);
    expect(p().discovered).toContain(choice.itemId);
    expect(p().blossoms.picks).toEqual([{ index: 1, reward: choice }]);
    expect(p().claimedUnlocks).toContain('blossom:1');
    expect(events['gift:received']).toHaveLength(1);
    expect(events['gift:received']?.[0]).toMatchObject({ itemId: choice.itemId, fromVillagerId: null });
    expect(events['gift:received']?.[0].message).toContain('Star Blossom 1');
    expect(events['item:acquired']).toEqual([{ itemId: choice.itemId, source: 'gift', isNew: true }]);
    expect(claimableBlossoms()).toBe(0);
    expect(availableUnlocks().some((n) => n.id.startsWith('blossom:'))).toBe(false);

    // Same index again, with any option: nothing happens.
    for (const o of offer.options) expect(p().claimBlossom(1, rewardKey(o))).toBe(false);
    expect(p().inventory[choice.itemId]).toBe(1);
    expect(p().blossoms.picks).toHaveLength(1);
    // claimUnlock does not know blossoms.
    expect(p().claimUnlock('blossom:2')).toBe(false);
  });

  it('claims in order and never offers a taken exclusive again', () => {
    giveStars(200 + 25 * 4);
    const got: string[] = [];
    for (let index = 1; index <= 4; index++) {
      const offer = currentBlossomOffer() as { index: number; options: BlossomReward[] };
      expect(offer.index).toBe(index);
      for (const o of offer.options) if (o.kind === 'item') expect(got).not.toContain(o.itemId);
      const first = offer.options[0] as { kind: 'item'; itemId: string };
      expect(p().claimBlossom(index, rewardKey(first))).toBe(true);
      got.push(first.itemId);
    }
    expect(new Set(got).size).toBe(4);
    expect(currentBlossomOffer()).toBeNull();
    expect(p().claimedUnlocks.filter((id) => id.startsWith('blossom:'))).toEqual(['blossom:1', 'blossom:2', 'blossom:3', 'blossom:4']);
  });

  it('falls back to a generous coin bundle once every exclusive is owned, forever', () => {
    giveStars(200 + 25 * 9);
    for (let index = 1; index <= 6; index++) expect(p().claimBlossom(index, firstKey())).toBe(true);
    expect(takenItems(p().blossoms.picks).size).toBe(POOL.length);
    for (let index = 7; index <= 9; index++) {
      expect(currentBlossomOffer()).toEqual({ index, options: [{ kind: 'coins', coins: BLOSSOM_COINS }] });
      const coins = p().coins;
      events = {};
      expect(p().claimBlossom(index, 'coins')).toBe(true);
      expect(p().coins).toBe(coins + BLOSSOM_COINS);
      expect(events['wallet:changed']).toHaveLength(1);
    }
    expect(useUI.getState().toasts.some((t) => /Star Blossom 9 burst into 400 coins/.test(t.text))).toBe(true);
    expect(claimableBlossoms()).toBe(0);
    giveStars(25);
    expect(currentBlossomOffer()?.options).toEqual([{ kind: 'coins', coins: BLOSSOM_COINS }]);
  });
});

describe('undo safety', () => {
  it('keeps a claimed blossom when its stars are undone, and never pays it again', () => {
    giveStars(223);
    const rec = record('c1', 3);
    handleTaskCompleted(rec);
    expect(p().stars).toBe(226);
    const key = firstKey();
    expect(p().claimBlossom(1, key)).toBe(true);
    const itemId = key.slice('item:'.length);

    revertCompletion(rec);
    expect(p().stars).toBe(223);
    expect(p().blossoms.starsBest).toBe(226);
    expect(p().inventory[itemId]).toBe(1);
    expect(p().blossoms.picks).toHaveLength(1);
    expect(blossomStatus()).toMatchObject({ earned: 1, claimed: 1, claimable: 0, nextIndex: 2, nextCost: 250, toGo: 27 });

    // Completing again crosses 225★ a second time: no new blossom, no new announcement.
    events = {};
    handleTaskCompleted(record('c2', 3));
    expect(p().stars).toBe(226);
    expect(claimableBlossoms()).toBe(0);
    expect((events['unlock:available'] ?? []).filter((e) => e.node.id.startsWith('blossom:'))).toEqual([]);
    expect(p().claimBlossom(1, key)).toBe(false);
    expect(p().inventory[itemId]).toBe(1);
  });

  it('keeps an earned, unclaimed blossom claimable after an undo (never punish)', () => {
    giveStars(223);
    const rec = record('c1', 3);
    handleTaskCompleted(rec);
    revertCompletion(rec);
    expect(p().stars).toBe(223);
    expect(blossomStatus()).toMatchObject({ earned: 1, claimable: 1, claimIndex: 1 });
    expect(p().claimBlossom(1, firstKey())).toBe(true);
    // Undo/redo loops cannot farm blossoms.
    for (let i = 0; i < 5; i++) {
      const r = record(`loop${i}`, 3);
      handleTaskCompleted(r);
      revertCompletion(r);
    }
    expect(blossomStatus()).toMatchObject({ earned: 1, claimed: 1, claimable: 0 });
    expect(p().blossoms.starsBest).toBe(226);
  });
});

describe('save', () => {
  it('round-trips the track', () => {
    giveStars(260);
    expect(p().claimBlossom(1, firstKey())).toBe(true);
    const snap = JSON.parse(JSON.stringify(serializeProgress()));
    expect(snap.blossoms.picks).toHaveLength(1);
    const h = hydrateProgress(snap);
    expect(h).toEqual(serializeProgress());
    resetProgress();
    expect(p().blossoms).toEqual({ starsBest: 0, seed: 0, picks: [] });
    useProgress.setState(h);
    expect(blossomStatus()).toMatchObject({ earned: 2, claimed: 1, claimable: 1, claimIndex: 2 });
    expect(p().claimedUnlocks).toContain('blossom:1');
    expect(p().claimBlossom(1, firstKey())).toBe(false);
    expect(p().claimBlossom(2, firstKey())).toBe(true);
  });

  it('gives a save from before blossoms existed the blossoms its stars already earned', () => {
    const old = { coins: 40, stars: 260, xp: 900, discovered: ['furniture_chair'], claimedUnlocks: ['island:blossom-key'] };
    const h = hydrateProgress(old);
    expect(h.blossoms).toMatchObject({ starsBest: 260, picks: [] });
    expect(h.blossoms.seed).not.toBe(0);
    expect(hydrateProgress(old).blossoms.seed).toBe(h.blossoms.seed); // same three on every reload
    useProgress.setState(h);
    expect(blossomStatus()).toMatchObject({ earned: 2, claimable: 2 });
    const a = currentBlossomOffer();
    useProgress.setState(hydrateProgress(old));
    expect(currentBlossomOffer()).toEqual(a);
    expect(hydrateProgress({ stars: 120 }).blossoms).toEqual({ starsBest: 120, seed: 0, picks: [] });
  });

  it('validates on hydrate: no blossom or exclusive twice, picks renumbered, garbage dropped', () => {
    expect(sanitizeBlossoms(null, 10)).toEqual({ starsBest: 10, seed: 0, picks: [] });
    expect(sanitizeBlossoms('nope', -5)).toEqual({ starsBest: 0, seed: 0, picks: [] });
    expect(sanitizeBlossoms({ starsBest: 'x', seed: -3, picks: 'x' }, 30)).toEqual({ starsBest: 30, seed: 0, picks: [] });
    const s = sanitizeBlossoms(
      {
        starsBest: 310.7,
        seed: 42,
        picks: [
          { index: 3, reward: { kind: 'coins', coins: 400 } },
          { index: 1, reward: { kind: 'item', itemId: 'decor_star_globe' } },
          { index: 1, reward: { kind: 'item', itemId: 'plant_star_tree' } }, // same blossom twice
          { index: 2, reward: { kind: 'item', itemId: 'decor_star_globe' } }, // same exclusive twice
          { index: 0, reward: { kind: 'coins', coins: 5 } },
          { index: 4, reward: { kind: 'mystery' } },
          { index: 5 },
          null
        ]
      },
      280
    );
    expect(s).toEqual({
      starsBest: 310,
      seed: 42,
      picks: [
        { index: 1, reward: { kind: 'item', itemId: 'decor_star_globe' } },
        { index: 2, reward: { kind: 'coins', coins: 400 } }
      ]
    });
    // The best never reads below the current stars.
    expect(sanitizeBlossoms({ starsBest: 100, picks: [] }, 280).starsBest).toBe(280);
  });

  it('keeps claimedUnlocks in step with the claimed blossoms', () => {
    const h = hydrateProgress({
      stars: 300,
      claimedUnlocks: ['island:blossom-key', 'blossom:1', 'blossom:7', 'island:blossom-key'],
      blossoms: { starsBest: 300, seed: 5, picks: [{ index: 1, reward: { kind: 'coins', coins: 400 } }, { index: 2, reward: { kind: 'item', itemId: 'plant_star_tree' } }] }
    });
    expect(h.claimedUnlocks).toEqual(['island:blossom-key', 'blossom:1', 'blossom:2']);
    useProgress.setState(h);
    expect(blossomStatus()).toMatchObject({ earned: 4, claimed: 2, claimable: 2, claimIndex: 3 });
    expect(currentBlossomOffer()?.options.some((o) => o.kind === 'item' && o.itemId === 'plant_star_tree')).toBe(false);
  });
});

describe('StarTreePanel past 200★', () => {
  it('teases the track before it starts', () => {
    setupFreshSave();
    giveStars(30);
    render(<StarTreePanel />);
    expect(screen.queryByText(/Everything unlocked/)).toBeNull();
    expect(screen.queryByTestId('startree-blossom-progress')).toBeNull();
    const next = screen.getByTestId('startree-blossom-next');
    expect(next.getAttribute('data-to-go')).toBe('195');
    expect(next.textContent).toContain('every 25★ opens a Star Blossom');
  });

  it('always shows progress to the next blossom instead of "Everything unlocked"', () => {
    setupFreshSave();
    giveStars(213);
    for (const n of availableUnlocks()) p().claimUnlock(n.id);
    render(<StarTreePanel />);
    expect(screen.queryByText(/Everything unlocked/)).toBeNull();
    expect(screen.getByTestId('startree-blossom-progress').textContent).toBe('12★ to your next Star Blossom');
    expect(screen.getByText('You are here · 213 ★')).toBeTruthy();
    const next = screen.getByTestId('startree-blossom-next');
    expect(next.getAttribute('data-to-go')).toBe('12');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('13');
    expect(screen.queryByTestId('startree-blossom-1')).toBeNull();
  });

  it('lets the player choose one of three rewards and claim it', () => {
    setupFreshSave();
    giveStars(255);
    render(<StarTreePanel />);
    expect(screen.getByText(/ready to claim!/)).toBeTruthy();
    const card = screen.getByTestId('startree-blossom-1');
    expect(card.textContent).toContain('1 more blossom waiting');
    const offer = currentBlossomOffer() as { options: BlossomReward[] };
    const keys = offer.options.map(rewardKey);
    for (const k of keys) expect(screen.getByTestId(`blossom-option-${k}`).getAttribute('aria-pressed')).toBe('false');
    const claim = screen.getByTestId('blossom-claim-1') as HTMLButtonElement;
    expect(claim.disabled).toBe(true);

    fireEvent.click(screen.getByTestId(`blossom-option-${keys[2]}`));
    expect(screen.getByTestId(`blossom-option-${keys[2]}`).getAttribute('aria-pressed')).toBe('true');
    expect(claim.disabled).toBe(false);
    fireEvent.click(claim);

    const chosen = offer.options[2] as { kind: 'item'; itemId: string };
    expect(p().inventory[chosen.itemId]).toBe(1);
    expect(screen.getByTestId('startree-blossom-claimed-1').textContent).toContain('✓ Claimed');
    // The second blossom is up next, with a fresh choice and nothing pre-selected.
    expect(screen.queryByTestId('startree-blossom-1')).toBeNull();
    expect(screen.getByTestId('startree-blossom-2')).toBeTruthy();
    expect((screen.getByTestId('blossom-claim-2') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId(`blossom-option-${keys[2]}`)).toBeNull();
    expect(screen.getByTestId('startree-blossom-progress').textContent).toBe('20★ to your next Star Blossom');
  });

  it('shows the coin bundle ready to claim when it is the only reward left', () => {
    giveStars(200 + 25 * 7);
    for (let index = 1; index <= 6; index++) p().claimBlossom(index, firstKey());
    render(<StarTreePanel />);
    expect(screen.getByTestId('blossom-option-coins').getAttribute('aria-pressed')).toBe('true');
    const claim = screen.getByTestId('blossom-claim-7') as HTMLButtonElement;
    expect(claim.textContent).toBe('Claim 400 coins');
    const coins = p().coins;
    fireEvent.click(claim);
    expect(p().coins).toBe(coins + 400);
    expect(screen.getByTestId('startree-blossom-claimed-7').textContent).toContain('400 coins');
  });
});
