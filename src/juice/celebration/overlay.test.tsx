import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../../core/events';
import type { CompletionRecord } from '../../core/types';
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
});
