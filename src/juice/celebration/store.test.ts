import { afterEach, describe, expect, it } from 'vitest';
import type { CompletionRecord } from '../../core/types';
import { dismissCelebration, hasPendingTask, pushCelebration, removeCelebrationRecord, resetCelebrations, useCelebration } from './store';

const record = {
  id: 'c1',
  taskId: 't1',
  taskTitle: 'Water plants',
  category: 'home',
  size: 'S',
  goalId: null,
  wasOverdue: false,
  at: 0,
  dayKey: '2026-12-21',
  reward: { coins: 10, stars: 1, xp: 10, items: [], base: { coins: 10, stars: 1, xp: 10 }, bonuses: [], comboMultiplier: 1, tasksToday: 1, streakDays: 1, drop: null },
  spawnedTaskId: null
} as CompletionRecord;

afterEach(() => resetCelebrations());

describe('celebration store batching', () => {
  it('flushes same-tick inputs together in a microtask, ordered', async () => {
    pushCelebration({ type: 'levelUp', level: 2, reward: { coins: 50, stars: 0, xp: 0, items: [] } });
    pushCelebration({ type: 'task', record });
    expect(hasPendingTask()).toBe(true);
    expect(useCelebration.getState().current).toBeNull();
    await Promise.resolve();
    const s = useCelebration.getState();
    expect(s.current?.kind).toBe('task');
    expect(s.queue.map((c) => c.kind)).toEqual(['levelUp']);
    expect(hasPendingTask()).toBe(false);
    dismissCelebration();
    expect(useCelebration.getState().current?.kind).toBe('levelUp');
  });

  it('an undo before the batch flushes means the card never appears', async () => {
    pushCelebration({ type: 'task', record });
    removeCelebrationRecord(record.id);
    await Promise.resolve();
    expect(useCelebration.getState().current).toBeNull();
  });

  it('an undo while the card shows closes it', async () => {
    pushCelebration({ type: 'task', record });
    await Promise.resolve();
    expect(useCelebration.getState().current?.kind).toBe('task');
    removeCelebrationRecord(record.id);
    expect(useCelebration.getState().current).toBeNull();
  });
});
