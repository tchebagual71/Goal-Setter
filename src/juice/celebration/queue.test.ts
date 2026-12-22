import { describe, expect, it } from 'vitest';
import type { CompletionRecord, RewardBreakdown, TaskSize, UnlockNode, VillagerQuest } from '../../core/types';
import { advance, cardDuration, EMPTY_QUEUE, enqueueBatch, priorityOf, removeRecord, taskTotals, type CelebrationInput, type QueueState } from './queue';

function reward(over: Partial<RewardBreakdown> = {}): RewardBreakdown {
  return {
    coins: 25,
    stars: 2,
    xp: 25,
    items: [],
    base: { coins: 25, stars: 2, xp: 25 },
    bonuses: [],
    comboMultiplier: 1,
    tasksToday: 1,
    streakDays: 1,
    drop: null,
    ...over
  };
}

let n = 0;
function rec(size: TaskSize = 'M', over: Partial<RewardBreakdown> = {}): CompletionRecord {
  n++;
  return {
    id: `c${n}`,
    taskId: `t${n}`,
    taskTitle: `Task ${n}`,
    category: 'home',
    size,
    goalId: null,
    wasOverdue: false,
    at: 0,
    dayKey: '2026-12-21',
    reward: reward(over),
    spawnedTaskId: null
  };
}

const zero = { coins: 0, stars: 0, xp: 0, items: [] };
const node: UnlockNode = { id: 'island:blossom-key', kind: 'island', targetId: 'blossom-key', label: 'Blossom Key', starCost: 10 };
const quest = { id: 'q1', villagerId: 'v_a', title: 'Do 3 tasks', reward: { coins: 30, stars: 1, xp: 0, items: [] } } as unknown as VillagerQuest;

function kinds(s: QueueState): string[] {
  return [s.current?.kind ?? 'none', ...s.queue.map((c) => c.kind)];
}

describe('celebration queue', () => {
  it('orders a same-tick batch task → goal → levelUp → unlock/gift/quest', () => {
    const batch: CelebrationInput[] = [
      { type: 'gift', itemId: 'decor_x', fromVillagerId: 'v_a', message: 'hi' },
      { type: 'levelUp', level: 3, reward: { ...zero, coins: 50 } },
      { type: 'unlock', node },
      { type: 'goal', goalId: 'g1', goalTitle: 'Run 5k', landmarkId: 'lm_tower', reward: { ...zero, coins: 100 } },
      { type: 'task', record: rec() }
    ];
    const s = enqueueBatch(EMPTY_QUEUE, batch);
    expect(kinds(s)).toEqual(['task', 'goal', 'levelUp', 'gift', 'unlock']);
  });

  it('uses bigTask for L tasks', () => {
    const s = enqueueBatch(EMPTY_QUEUE, [{ type: 'task', record: rec('L') }]);
    expect(s.current?.kind).toBe('bigTask');
  });

  it('merges several tasks in one batch into a single card', () => {
    const s = enqueueBatch(EMPTY_QUEUE, [
      { type: 'task', record: rec() },
      { type: 'task', record: rec('L') }
    ]);
    expect(s.queue).toHaveLength(0);
    expect(s.current?.kind).toBe('bigTask');
    if (s.current?.kind !== 'bigTask') throw new Error('expected task');
    expect(s.current.records).toHaveLength(2);
  });

  it('merges a new task into the visible task card (fast-forward) without queueing', () => {
    let s = enqueueBatch(EMPTY_QUEUE, [{ type: 'task', record: rec() }]);
    const key = s.current?.key;
    s = enqueueBatch(s, [{ type: 'task', record: rec() }]);
    expect(s.current?.key).toBe(key);
    expect(s.queue).toHaveLength(0);
    if (s.current?.kind !== 'task') throw new Error('expected task');
    expect(s.current.merges).toBe(1);
    expect(taskTotals(s.current)).toEqual({ coins: 50, stars: 4, xp: 50 });
  });

  it('a task arriving while another card shows is queued ahead of lower priority cards', () => {
    let s = enqueueBatch(EMPTY_QUEUE, [
      { type: 'unlock', node },
      { type: 'questClaim', quest }
    ]);
    expect(kinds(s)).toEqual(['unlock', 'questClaim']);
    s = enqueueBatch(s, [{ type: 'levelUp', level: 2, reward: zero }, { type: 'task', record: rec() }]);
    expect(kinds(s)).toEqual(['unlock', 'task', 'levelUp', 'questClaim']);
  });

  it('attaches landmark:built to the matching goal card', () => {
    const s = enqueueBatch(EMPTY_QUEUE, [
      { type: 'task', record: rec() },
      { type: 'goal', goalId: 'g1', goalTitle: 'Learn piano', landmarkId: 'lm_a', reward: zero },
      { type: 'landmark', landmark: { goalId: 'g1', landmarkId: 'lm_b', islandId: 'sprout-cove', slot: 0, goalTitle: 'Learn piano', builtAt: 0 } }
    ]);
    expect(kinds(s)).toEqual(['task', 'goal']);
    const g = s.queue[0];
    if (g.kind !== 'goal') throw new Error('expected goal');
    expect(g.landmarkId).toBe('lm_b');
  });

  it('creates a goal card from a lone landmark event', () => {
    const s = enqueueBatch(EMPTY_QUEUE, [{ type: 'landmark', landmark: { goalId: 'g9', landmarkId: 'lm_c', islandId: 'sprout-cove', slot: 1, goalTitle: 'Read 12 books', builtAt: 0 } }]);
    expect(s.current?.kind).toBe('goal');
  });

  it('collapses multiple level ups into the highest level with summed rewards', () => {
    const s = enqueueBatch(EMPTY_QUEUE, [
      { type: 'levelUp', level: 2, reward: { ...zero, coins: 50 } },
      { type: 'levelUp', level: 3, reward: { ...zero, coins: 50 } }
    ]);
    if (s.current?.kind !== 'levelUp') throw new Error('expected level');
    expect(s.current.level).toBe(3);
    expect(s.current.reward.coins).toBe(100);
  });

  it('advance walks the queue then empties', () => {
    let s = enqueueBatch(EMPTY_QUEUE, [{ type: 'task', record: rec() }, { type: 'unlock', node }]);
    s = advance(s);
    expect(s.current?.kind).toBe('unlock');
    s = advance(s);
    expect(s.current).toBeNull();
    expect(advance(s).current).toBeNull();
  });

  it('ignores empty batches and assigns unique keys', () => {
    expect(enqueueBatch(EMPTY_QUEUE, [])).toBe(EMPTY_QUEUE);
    const s = enqueueBatch(EMPTY_QUEUE, [{ type: 'unlock', node }, { type: 'unlock', node }, { type: 'gift', itemId: 'x', fromVillagerId: null, message: '' }]);
    const keys = [s.current?.key, ...s.queue.map((c) => c.key)];
    expect(new Set(keys).size).toBe(3);
  });

  it('priorities and durations are sensible', () => {
    expect(priorityOf('task')).toBeLessThan(priorityOf('goal'));
    expect(priorityOf('goal')).toBeLessThan(priorityOf('levelUp'));
    expect(priorityOf('levelUp')).toBeLessThan(priorityOf('unlock'));
    const plain = enqueueBatch(EMPTY_QUEUE, [{ type: 'task', record: rec() }]).current;
    const withDrop = enqueueBatch(EMPTY_QUEUE, [{ type: 'task', record: rec('M', { drop: { itemId: 'x', rarity: 'rare' } }) }]).current;
    if (!plain || !withDrop) throw new Error('cards');
    // a plain task card is a glance, not a pause: long enough to read, short enough to be gone by the next tap
    expect(cardDuration(plain, 0)).toBeGreaterThanOrEqual(1600);
    expect(cardDuration(plain, 0)).toBeLessThanOrEqual(2400);
    expect(cardDuration(withDrop, 0)).toBeGreaterThan(cardDuration(plain, 0));
    expect(cardDuration(plain, 3)).toBeLessThan(cardDuration(plain, 0));
  });

  it('a Star Blossom coin bundle becomes a gift card carrying its coins', () => {
    const q = enqueueBatch(EMPTY_QUEUE, [{ type: 'blossomCoins', index: 3, coins: 180 }]);
    expect(q.current).toMatchObject({ kind: 'gift', itemId: null, coins: 180, blossomIndex: 3, fromVillagerId: null });
  });

  it('undo takes exactly one completion out of its card', () => {
    const a = rec('M');
    const b = rec('L');
    let s = enqueueBatch(EMPTY_QUEUE, [
      { type: 'task', record: a },
      { type: 'task', record: b, moments: [{ kind: 'dayClear', value: 2, label: 'That was the last one for today!' }] }
    ]);
    if (s.current?.kind !== 'bigTask') throw new Error('expected one merged big card');
    expect(s.current.records).toHaveLength(2);
    expect(s.current.moments).toHaveLength(1);
    const key = s.current.key;
    // undoing the latest one takes its moment and its size with it; the card itself stays
    s = removeRecord(s, b.id);
    if (s.current?.kind !== 'task') throw new Error('expected a plain task card');
    expect(s.current.key).toBe(key);
    expect(s.current.records.map((r) => r.id)).toEqual([a.id]);
    expect(s.current.moments).toEqual([]);
    expect(taskTotals(s.current)).toEqual({ coins: a.reward.coins, stars: a.reward.stars, xp: a.reward.xp });
    // undoing the last completion of a card closes it and moves the next card up
    s = enqueueBatch(s, [{ type: 'levelUp', level: 2, reward: zero }]);
    s = removeRecord(s, a.id);
    expect(s.current?.kind).toBe('levelUp');
    expect(s.queue).toHaveLength(0);
  });

  it('undoing a completion that has no card changes nothing', () => {
    const s = enqueueBatch(EMPTY_QUEUE, [{ type: 'task', record: rec() }]);
    expect(removeRecord(s, 'nope')).toBe(s);
    expect(removeRecord(EMPTY_QUEUE, 'nope')).toBe(EMPTY_QUEUE);
  });

  it('moments make a card stay a little longer', () => {
    const plain = enqueueBatch(EMPTY_QUEUE, [{ type: 'task', record: rec() }]).current;
    const clear = enqueueBatch(EMPTY_QUEUE, [{ type: 'task', record: rec(), moments: [{ kind: 'dayClear', value: 1, label: 'x' }] }]).current;
    if (!plain || !clear) throw new Error('cards');
    expect(cardDuration(clear, 0)).toBeGreaterThan(cardDuration(plain, 0));
  });
});
