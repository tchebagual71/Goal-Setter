import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../core/events';
import { emitAppResume } from '../core/platform';
import type { UnlockNode } from '../core/types';
import { useUI } from '../core/ui-store';
import { dismissCelebration, isBigCelebrationShowing, useCelebration } from '../juice';
import * as progression from '../progression';
import { __resetUIForTests, initUI } from './init';
import { isNotice, MAX_WAIT_MS } from './notices';

const goalCard = { kind: 'goal' as const, key: 1, goalId: 'g', goalTitle: 'Run my first 5k', landmarkId: null, reward: null };
const levelCard = { kind: 'levelUp' as const, key: 2, level: 3, reward: { coins: 0, stars: 0, xp: 0 } as never };
const taskCard = { kind: 'task' as const, key: 3, records: [], merges: 0, moments: [] };
const node = (id: string, label = id): UnlockNode => ({ id, kind: 'item', targetId: id, label, starCost: 1 }) as unknown as UnlockNode;
const ui = () => useUI.getState();
const shown = () => ui().toasts.map((t) => t.text);
const held = () => ui().heldToasts.map((t) => t.text);
const news = (text: string) => ui().toast({ text, tone: 'info', notice: true, ttlMs: 5000 });
const celebrate = (current: unknown, queue: unknown[] = []) => useCelebration.setState({ current, queue } as never);

beforeEach(() => {
  vi.useFakeTimers();
  __resetUIForTests();
  useUI.setState({ toasts: [], heldToasts: [], panel: null, stack: [], quickAddOpen: false });
  celebrate(null);
  initUI();
});
afterEach(() => {
  __resetUIForTests();
  celebrate(null);
  useUI.setState({ toasts: [], heldToasts: [], panel: null, stack: [], quickAddOpen: false });
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('holding notices', () => {
  it('holds while a big card is up, and shows with full time once it is tapped away', () => {
    celebrate(goalCard);
    news('A');
    vi.advanceTimersByTime(9000);
    expect(shown()).toEqual([]);
    expect(held()).toEqual(['A']);
    dismissCelebration();
    vi.advanceTimersByTime(300);
    expect(shown()).toEqual(['A']);
    vi.advanceTimersByTime(4600);
    expect(shown()).toEqual(['A']);
    vi.advanceTimersByTime(500);
    expect(shown()).toEqual([]);
  });

  it('a big card in the queue counts, also from one card to the next; a task card alone does not', () => {
    celebrate(taskCard);
    expect(isBigCelebrationShowing()).toBe(false);
    news('A');
    vi.advanceTimersByTime(1);
    expect(shown()).toEqual(['A']);
    celebrate(taskCard, [goalCard, levelCard]);
    // Already on screen: it steps aside.
    expect(shown()).toEqual([]);
    dismissCelebration();
    dismissCelebration();
    vi.advanceTimersByTime(1000);
    expect(held()).toEqual(['A']);
    dismissCelebration();
    vi.advanceTimersByTime(300);
    expect(shown()).toEqual(['A']);
  });

  it('a card queued later in the same tick still holds the notice', () => {
    news('A');
    celebrate(goalCard);
    vi.advanceTimersByTime(10);
    expect(shown()).toEqual([]);
    expect(held()).toEqual(['A']);
  });

  it('never holds undo, warnings, save notices or answers to a tap', () => {
    celebrate(goalCard);
    ui().toast({ text: 'undo', tone: 'reward', action: { label: 'Undo', run: () => undefined } });
    ui().toast({ text: 'warn', tone: 'warn', notice: true });
    ui().toast({ text: 'save', tone: 'info' });
    ui().toast({ text: 'moved', tone: 'info', action: { label: 'Put back', run: () => undefined } });
    expect(shown()).toEqual(['undo', 'warn', 'save', 'moved']);
    expect(held()).toEqual([]);
  });

  it('knows news from modules that do not flag it, but a flag always decides', () => {
    const action = (label: string) => ({ label, run: () => undefined });
    expect(isNotice({ tone: 'reward', action: action('Meet them') })).toBe(true);
    expect(isNotice({ tone: 'reward', action: action('Collect 3') })).toBe(true);
    expect(isNotice({ tone: 'reward', action: action('Meet them'), notice: false })).toBe(false);
    expect(isNotice({ tone: 'warn', action: action('Reload') })).toBe(false);
  });

  it('waits no longer than the cap, and then stays', () => {
    celebrate(goalCard);
    news('A');
    vi.advanceTimersByTime(MAX_WAIT_MS - 100);
    expect(shown()).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(shown()).toEqual(['A']);
    celebrate(levelCard);
    celebrate(goalCard, [levelCard]);
    expect(shown()).toEqual(['A']);
  });

  it('loses nothing: many notices come a couple at a time', () => {
    celebrate(goalCard);
    const all = ['A', 'B', 'C', 'D', 'E', 'F'];
    all.forEach(news);
    dismissCelebration();
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      vi.advanceTimersByTime(100);
      expect(shown().length).toBeLessThanOrEqual(2);
      shown().forEach((t) => seen.add(t));
    }
    expect([...seen]).toEqual(all);
    expect(held()).toEqual([]);
  });

  it('survives panel changes, and an app that is paused when the card ends', () => {
    celebrate(goalCard);
    news('A');
    ui().openPanel('questLog');
    ui().closeAll();
    vi.advanceTimersByTime(10);
    expect(held()).toEqual(['A']);
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    dismissCelebration();
    vi.advanceTimersByTime(MAX_WAIT_MS * 2);
    expect(shown()).toEqual([]);
    expect(held()).toEqual(['A']);
    state.mockReturnValue('visible');
    emitAppResume();
    vi.advanceTimersByTime(1);
    expect(shown()).toEqual(['A']);
  });

  it('a held toast can be dismissed by its id', () => {
    celebrate(goalCard);
    ui().dismissToast(news('A'));
    dismissCelebration();
    vi.advanceTimersByTime(1000);
    expect(shown()).toEqual([]);
  });

  it('shows what is waiting when the ui stops, instead of dropping it', () => {
    celebrate(goalCard);
    news('A');
    __resetUIForTests();
    expect(shown()).toEqual(['A']);
  });
});

describe('merging unlocks', () => {
  it('several ready unlocks are one toast, held or shown', () => {
    celebrate(goalCard);
    bus.emit('unlock:available', { node: node('a', 'Dashka moves in') });
    expect(held()).toEqual(['New unlock ready in the Star Tree: Dashka moves in!']);
    bus.emit('unlock:available', { node: node('b') });
    bus.emit('unlock:available', { node: node('b') });
    dismissCelebration();
    vi.advanceTimersByTime(300);
    expect(shown()).toEqual(['2 new unlocks ready in the Star Tree']);
    vi.advanceTimersByTime(4000);
    bus.emit('unlock:available', { node: node('c') });
    vi.advanceTimersByTime(4000);
    expect(shown()).toEqual(['3 new unlocks ready in the Star Tree']);
    vi.advanceTimersByTime(1100);
    expect(shown()).toEqual([]);
    // The next one starts a new count.
    bus.emit('unlock:available', { node: node('d', 'Boat') });
    vi.advanceTimersByTime(1);
    expect(shown()).toEqual(['New unlock ready in the Star Tree: Boat!']);
  });

  it('does not promise an unlock that was claimed while the toast waited', async () => {
    const ready = vi.spyOn(progression, 'availableUnlocks');
    celebrate(goalCard);
    for (const id of ['a', 'b']) bus.emit('unlock:available', { node: node(id, id.toUpperCase()) });
    ready.mockReturnValue([node('b')]);
    bus.emit('unlock:claimed', { node: node('a') });
    await Promise.resolve();
    expect(held()).toEqual(['New unlock ready in the Star Tree: B!']);
    ready.mockReturnValue([]);
    bus.emit('unlock:claimed', { node: node('b') });
    await Promise.resolve();
    expect(held()).toEqual([]);
  });
});
