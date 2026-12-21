/** Shared fixtures for quests tests. */
import type { Rng } from '../core/rng';
import type { ItemDef, Rarity, Task } from '../core/types';

/** RNG that returns the given values in order (then repeats the last one). */
export function scriptedRng(values: number[]): Rng {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

export function makeItem(id: string, rarity: Rarity): ItemDef {
  return { id, name: id, category: 'decor', rarity, description: 'test item', price: 0, unlockStars: 0, sources: ['drop'], iconColor: '#ffffff' };
}

export function makeTask(over: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Water the plants',
    notes: '',
    dueDate: null,
    category: 'home',
    size: 'S',
    recurrence: null,
    subtasks: [],
    goalId: null,
    status: 'open',
    createdAt: 0,
    completedAt: null,
    order: 0,
    pinned: false,
    ...over
  };
}
