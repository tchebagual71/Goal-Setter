import { afterEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../core/events';
import type { CompletionRecord, Task } from '../core/types';
import { resetCelebrations, useCelebration } from './celebration/store';
import { __resetStageForTests, __stepStageForTests, aliveWithTag, confettiAlive } from './fx/stage';
import { __resetPayoutForTests, activePayouts, hudCounterShown, registerHudCounter, setHudCounterValue, tagForRecord } from './fx/payout';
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
  vi.restoreAllMocks();
  __resetJuiceForTests();
  resetCelebrations();
  __resetStageForTests();
  __resetPayoutForTests();
  document.body.innerHTML = '';
});

function hudPill(id: string, left: number): HTMLElement {
  const pill = document.createElement('div');
  pill.dataset.testid = id;
  pill.getBoundingClientRect = () => ({ left, top: 10, right: left + 80, bottom: 50, width: 80, height: 40, x: left, y: 10, toJSON: () => ({}) });
  const n = document.createElement('span');
  pill.appendChild(n);
  document.body.appendChild(pill);
  return n;
}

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

  it('a completion bursts and pays out at once, and its first-of-the-day moment rides on the card', async () => {
    initJuice();
    registerHudCounter('coins', hudPill('hud-coins', 10), 0);
    bus.emit('task:completed', { task: { id: 't1' } as Task, record });
    // before the card queue has even flushed: the impact is on screen and the payout is in the air
    expect(useCelebration.getState().current).toBeNull();
    expect(confettiAlive()).toBeGreaterThan(0);
    expect(activePayouts()).toBe(1);
    await Promise.resolve();
    const card = useCelebration.getState().current;
    if (card?.kind !== 'bigTask') throw new Error('card');
    expect(card.moments.map((m) => m.kind)).toEqual(['firstToday']);
  });

  // Each piece's flight time is random (±8 %). The extremes are pinned, and the undo comes at a moment defined by the
  // effects themselves (some pieces have landed, some are in the air), never at a fixed time that a slow draw misses.
  it.each([
    ['fastest flights', 0],
    ['slowest flights', 0.999],
    ['random flights', null]
  ])('undo reverses a celebration exactly: card, particles, payout and the counter (%s)', async (_, roll) => {
    if (roll !== null) vi.spyOn(Math, 'random').mockReturnValue(roll);
    initJuice();
    registerHudCounter('coins', hudPill('hud-coins', 10), 100);
    bus.emit('task:completed', { task: { id: 't1' } as Task, record });
    setHudCounterValue('coins', 150);
    await Promise.resolve();
    for (let t = 0; t < 2 && hudCounterShown('coins') === 100; t += 1 / 30) __stepStageForTests(1 / 30);
    const mid = hudCounterShown('coins') ?? 0;
    expect(mid).toBeGreaterThan(100);
    expect(mid).toBeLessThan(150);
    const tag = tagForRecord(record.id);
    expect(aliveWithTag(tag)).toBeGreaterThan(0);

    bus.emit('task:uncompleted', { task: { id: 't1' } as Task, record });
    setHudCounterValue('coins', 100);
    expect(useCelebration.getState().current).toBeNull();
    expect(activePayouts()).toBe(0);
    expect(hudCounterShown('coins')).toBe(100);
    for (let t = 0; t < 0.5; t += 1 / 30) __stepStageForTests(1 / 30);
    expect(aliveWithTag(tag)).toBe(0);
    for (let t = 0; t < 3; t += 1 / 30) __stepStageForTests(1 / 30);
    expect(hudCounterShown('coins')).toBe(100);
    expect(confettiAlive()).toBe(0);
  });

  it('a pile of completions in one tick shares one burst but every one still pays out', () => {
    initJuice();
    registerHudCounter('coins', hudPill('hud-coins', 10), 0);
    const many = Array.from({ length: 12 }, (_, i) => ({ ...record, id: `p${i}`, size: 'M' as const, reward: { ...record.reward, tasksToday: i + 1 } }));
    bus.emit('task:completed', { task: { id: 'p0' } as Task, record: many[0] });
    const one = confettiAlive();
    for (const r of many.slice(1)) bus.emit('task:completed', { task: { id: r.id } as Task, record: r });
    expect(activePayouts()).toBe(12);
    // far less than twelve bursts: later completions add a ring and their flyers, not another fountain
    expect(confettiAlive()).toBeLessThan(one * 6);
  });
});
