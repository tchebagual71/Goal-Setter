import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../../core/events';
import type { CompletionRecord } from '../../core/types';
import { CONTENT } from '../../content';
import { useProgress } from '../../progression';
import { stopBlossomWatch } from './blossomWatch';
import { CelebrationOverlay } from './CelebrationOverlay';
import { startCelebrationController } from './controller';
import { pushCelebration, resetCelebrations, useCelebration } from './store';

const record = {
  id: 'c1',
  taskId: 't1',
  taskTitle: 'Tidy the desk',
  category: 'home',
  size: 'M',
  goalId: null,
  wasOverdue: false,
  at: 0,
  dayKey: '2026-12-21',
  reward: {
    coins: 45,
    stars: 3,
    xp: 35,
    items: [],
    base: { coins: 25, stars: 2, xp: 25 },
    bonuses: [{ kind: 'firstOfDay', label: 'First task today!', coins: 20, stars: 1, xp: 10 }],
    comboMultiplier: 1,
    tasksToday: 2,
    streakDays: 3,
    drop: null
  },
  spawnedTaskId: null
} as CompletionRecord;

afterEach(() => {
  cleanup();
  act(() => resetCelebrations());
  vi.useRealTimers();
});

describe('CelebrationOverlay', () => {
  it('shows a task card, emits start/end, and dismisses on tap', async () => {
    startCelebrationController();
    const starts: string[] = [];
    const ends: string[] = [];
    const off1 = bus.on('celebration:start', ({ kind }) => starts.push(kind));
    const off2 = bus.on('celebration:end', ({ kind }) => ends.push(kind));
    render(<CelebrationOverlay />);
    expect(screen.queryByTestId('celebration')).toBeNull();
    await act(async () => {
      pushCelebration({ type: 'task', record });
      await Promise.resolve();
    });
    const root = screen.getByTestId('celebration');
    expect(root.getAttribute('data-kind')).toBe('task');
    expect(screen.getAllByText('Tidy the desk').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Combo ×2/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/3-day streak/).length).toBeGreaterThan(0);
    expect(starts).toEqual(['task']);
    fireEvent.click(screen.getByTestId('celebration-dismiss'));
    expect(screen.queryByTestId('celebration')).toBeNull();
    expect(ends).toEqual(['task']);
    off1();
    off2();
  });

  it('dismisses with Escape and advances to the next card', async () => {
    render(<CelebrationOverlay />);
    await act(async () => {
      pushCelebration({ type: 'levelUp', level: 4, reward: { coins: 50, stars: 0, xp: 0, items: [] } });
      pushCelebration({ type: 'task', record });
      await Promise.resolve();
    });
    expect(screen.getByTestId('celebration').getAttribute('data-kind')).toBe('task');
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(screen.getByTestId('celebration').getAttribute('data-kind')).toBe('levelUp');
    expect(screen.getByText('You reached level 4')).toBeTruthy();
    act(() => {
      fireEvent.keyDown(window, { key: 'Enter' });
    });
    expect(useCelebration.getState().current).toBeNull();
  });

  it('a task card is not modal: focus stays put and Enter still belongs to the control that has it', async () => {
    render(<CelebrationOverlay />);
    const next = document.createElement('button');
    document.body.appendChild(next);
    next.focus();
    await act(async () => {
      pushCelebration({ type: 'task', record });
      await Promise.resolve();
    });
    const root = screen.getByTestId('celebration');
    expect(root.getAttribute('data-modal')).toBe('false');
    expect(document.querySelector('.cel-backdrop')).toBeNull();
    expect(document.activeElement).toBe(next);
    // Enter and Space are for the next checkbox, not for the card
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => {
      next.dispatchEvent(enter);
    });
    expect(enter.defaultPrevented).toBe(false);
    expect(useCelebration.getState().current?.kind).toBe('task');
    // Tab moves on as usual
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => {
      next.dispatchEvent(tab);
    });
    expect(tab.defaultPrevented).toBe(false);
    next.remove();
  });

  it('shows the rhythm moments of a completion and the day tune', async () => {
    render(<CelebrationOverlay />);
    const plain = { ...record, id: 'c9', reward: { ...record.reward, bonuses: [], tasksToday: 4, streakDays: 7 } } as CompletionRecord;
    await act(async () => {
      pushCelebration({
        type: 'task',
        record: plain,
        moments: [
          { kind: 'combo', value: 4, label: 'Combo ×4' },
          { kind: 'dayClear', value: 4, label: 'That was the last one for today!' }
        ]
      });
      await Promise.resolve();
    });
    expect(screen.getAllByText(/That was the last one for today!/).length).toBeGreaterThan(0);
    // one dot per task done today, the newest marked
    expect(document.querySelectorAll('.cel-tune i')).toHaveLength(4);
    expect(document.querySelectorAll('.cel-tune i.is-new')).toHaveLength(1);
    // no bonus lines means no breakdown list: the card stays small
    expect(document.querySelector('.cel-lines')).toBeNull();
  });

  it('a big card continues on a tap and passes the tap on to an add or check-off control under it, and to nothing else', async () => {
    render(<CelebrationOverlay />);
    const fab = document.createElement('button');
    fab.dataset.testid = 'fab-add';
    const other = document.createElement('button');
    document.body.append(fab, other);
    const fabClick = vi.fn();
    const otherClick = vi.fn();
    fab.addEventListener('click', fabClick);
    other.addEventListener('click', otherClick);
    const original = document.elementsFromPoint;
    let under: Element[] = [];
    document.elementsFromPoint = () => under;
    try {
      const push = async () =>
        act(async () => {
          pushCelebration({ type: 'levelUp', level: 2, reward: { coins: 50, stars: 0, xp: 0, items: [] } });
          await Promise.resolve();
        });
      await push();
      expect(screen.getByTestId('celebration').getAttribute('data-modal')).toBe('true');
      under = [screen.getByTestId('celebration-dismiss'), fab];
      act(() => {
        fireEvent.click(screen.getByTestId('celebration-dismiss'), { detail: 1, clientX: 5, clientY: 5 });
      });
      expect(useCelebration.getState().current).toBeNull();
      expect(fabClick).toHaveBeenCalledTimes(1);
      await push();
      under = [screen.getByTestId('celebration-dismiss'), other];
      act(() => {
        fireEvent.click(screen.getByTestId('celebration-dismiss'), { detail: 1, clientX: 5, clientY: 5 });
      });
      expect(useCelebration.getState().current).toBeNull();
      expect(otherClick).not.toHaveBeenCalled();
    } finally {
      document.elementsFromPoint = original;
      fab.remove();
      other.remove();
    }
  });

  it('settles under the toasts, measures again when they change, and reads no layout in between', async () => {
    const stack = document.createElement('div');
    stack.className = 'ui-toasts';
    const place = (bottom: number) => {
      stack.getBoundingClientRect = () => ({ left: 0, top: 20, right: 300, bottom, width: 300, height: bottom - 20, x: 0, y: 20, toJSON: () => ({}) });
    };
    place(100);
    stack.append(document.createElement('div'));
    document.body.append(stack);
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never;
    try {
      render(<CelebrationOverlay />);
      await act(async () => {
        pushCelebration({ type: 'task', record });
        await Promise.resolve();
      });
      const top = () => screen.getByTestId('celebration').style.getPropertyValue('--cel-dock-top');
      expect(top()).toBe('108px');
      const read = vi.spyOn(stack, 'getBoundingClientRect');
      await act(async () => {
        await new Promise((r) => setTimeout(r, 450));
      });
      expect(read).not.toHaveBeenCalled();
      read.mockRestore();
      place(160);
      await act(async () => {
        stack.append(document.createElement('div'));
        await Promise.resolve();
      });
      expect(top()).toBe('168px');
    } finally {
      window.matchMedia = matchMedia;
      stack.remove();
    }
  });

  it('a big card never takes focus from a field someone is typing in', async () => {
    render(<CelebrationOverlay />);
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();
    await act(async () => {
      pushCelebration({ type: 'levelUp', level: 2, reward: { coins: 50, stars: 0, xp: 0, items: [] } });
      await Promise.resolve();
    });
    expect(screen.getByTestId('celebration').getAttribute('data-modal')).toBe('true');
    expect(document.activeElement).toBe(field);
    // Enter still belongs to the field (it adds the task)
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(useCelebration.getState().current?.kind).toBe('levelUp');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(useCelebration.getState().current).toBeNull();
    expect(document.activeElement).toBe(field);
    field.remove();
  });

  it('a drop holds its breath before it opens, and is simply there under reduced motion', async () => {
    vi.useFakeTimers();
    render(<CelebrationOverlay />);
    const item = CONTENT.items[0];
    const withDrop = { ...record, id: 'c7', reward: { ...record.reward, bonuses: [], drop: { itemId: item.id, rarity: 'rare' } } } as CompletionRecord;
    await act(async () => {
      pushCelebration({ type: 'task', record: withDrop });
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(document.querySelector('.cel-drop.is-closed')).not.toBeNull();
    expect(screen.queryByText(item.name)).toBeNull();
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(document.querySelector('.cel-drop.is-open')).not.toBeNull();
    expect(screen.getAllByText(item.name).length).toBeGreaterThan(0);
  });

  it('auto-advances after the card duration', async () => {
    vi.useFakeTimers();
    startCelebrationController();
    render(<CelebrationOverlay />);
    await act(async () => {
      pushCelebration({ type: 'gift', itemId: 'nope', fromVillagerId: null, message: 'For you!' });
      await Promise.resolve();
    });
    expect(screen.getByTestId('celebration').getAttribute('data-kind')).toBe('gift');
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByTestId('celebration')).toBeNull();
  });

  it('unlock and goal cards carry hero art; ids and kinds are unchanged', async () => {
    render(<CelebrationOverlay />);
    const island = CONTENT.islands[1];
    const lm = CONTENT.landmarks[0];
    await act(async () => {
      pushCelebration({ type: 'unlock', node: { id: `island:${island.id}`, kind: 'island', targetId: island.id, title: island.name, starCost: 10 } as never });
      await Promise.resolve();
    });
    expect(screen.getByTestId('celebration').getAttribute('data-kind')).toBe('unlock');
    expect(screen.getByTestId('celebration-hero').querySelector('svg.cel-art--island')).not.toBeNull();
    act(() => {
      fireEvent.click(screen.getByTestId('celebration-dismiss'));
    });
    await act(async () => {
      pushCelebration({ type: 'goal', goalId: 'g1', goalTitle: 'Run 5k', landmarkId: lm.id, reward: { coins: 100, stars: 5, xp: 50, items: [] } });
      await Promise.resolve();
    });
    expect(screen.getByTestId('celebration').getAttribute('data-kind')).toBe('goal');
    expect(screen.getByTestId('celebration-hero').querySelector('svg.cel-art--model')).not.toBeNull();
  });

  it('a Star Blossom coin bundle gets its own card (gift kind), once, and never on a save load', async () => {
    stopBlossomWatch();
    startCelebrationController();
    render(<CelebrationOverlay />);
    const before = useProgress.getState().blossoms;
    const pick = { index: 1, reward: { kind: 'coins' as const, coins: 120 } };
    // What progression's claim does: add the pick, then play the coin sound.
    await act(async () => {
      useProgress.setState({ blossoms: { ...before, picks: [...before.picks, pick] } });
      bus.emit('ui:sfx', { name: 'coin' });
      await Promise.resolve();
    });
    const root = screen.getByTestId('celebration');
    expect(root.getAttribute('data-kind')).toBe('gift');
    expect(screen.getByText('A bundle of coins')).toBeTruthy();
    expect(screen.getAllByText(/120 coins/).length).toBeGreaterThan(0);
    act(() => {
      fireEvent.click(screen.getByTestId('celebration-dismiss'));
    });
    expect(screen.queryByTestId('celebration')).toBeNull();
    // A later coin sound alone, or a wholesale replacement of the picks (import / load), celebrates nothing.
    await act(async () => {
      bus.emit('ui:sfx', { name: 'coin' });
      useProgress.setState({ blossoms: { ...before, picks: [pick, { index: 2, reward: { kind: 'coins' as const, coins: 90 } }].map((p) => ({ ...p })) } });
      await Promise.resolve();
      bus.emit('ui:sfx', { name: 'coin' });
      await Promise.resolve();
    });
    expect(screen.queryByTestId('celebration')).toBeNull();
    act(() => useProgress.setState({ blossoms: before }));
  });
});
