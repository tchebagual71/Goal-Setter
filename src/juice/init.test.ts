import { afterEach, describe, expect, it } from 'vitest';
import { bus } from '../core/events';
import type { CompletionRecord, Task } from '../core/types';
import { resetCelebrations, useCelebration } from './celebration/store';
import { __resetJuiceForTests, initJuice } from './init';

const record = {
  id: 'c1',
  taskId: 't1',
  taskTitle: 'Stretch',
  category: 'health',
  size: 'L',
  goalId: null,
  wasOverdue: false,
  at: 0,
  dayKey: '2026-12-21',
  reward: { coins: 50, stars: 3, xp: 50, items: [], base: { coins: 50, stars: 3, xp: 50 }, bonuses: [], comboMultiplier: 1, tasksToday: 1, streakDays: 1, drop: null },
  spawnedTaskId: null
} as CompletionRecord;

afterEach(() => {
  __resetJuiceForTests();
  resetCelebrations();
});

describe('initJuice', () => {
  it('is idempotent and turns game events into ordered celebrations', async () => {
    initJuice();
    initJuice();
    bus.emit('task:completed', { task: { id: 't1' } as Task, record });
    bus.emit('level:up', { level: 2, reward: { coins: 50, stars: 0, xp: 0, items: [] } });
    bus.emit('unlock:claimed', { node: { id: 'island:blossom-key', kind: 'island', targetId: 'blossom-key', label: 'Blossom Key', starCost: 10 } });
    bus.emit('unlock:claimed', { node: { id: 'villager:v_free', kind: 'villager', targetId: 'v_free', label: 'Free', starCost: 0 } });
    await Promise.resolve();
    const s = useCelebration.getState();
    expect(s.current?.kind).toBe('bigTask');
    expect(s.queue.map((c) => c.kind)).toEqual(['levelUp', 'unlock']);
  });

  it('does not open a card for shop purchases or undo', async () => {
    initJuice();
    bus.emit('shop:purchased', { itemId: 'x', price: 40 });
    bus.emit('task:uncompleted', { task: { id: 't1' } as Task, record });
    await Promise.resolve();
    expect(useCelebration.getState().current).toBeNull();
  });
});
