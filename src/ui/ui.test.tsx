import { Profiler } from 'react';
import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../core/events';
import { useSettings } from '../core/settings';
import { addDays, todayKey } from '../core/time';
import type { CompletionRecord, Goal, Task, TaskDraft, VillagerQuest } from '../core/types';
import { useUI } from '../core/ui-store';
import { useProgress } from '../progression';
import { resetQuests, useQuests } from '../quests';
import { useVillagers } from '../villagers';
import { useWorld } from '../world';
import { FabAdd, QuestLogButton, Toasts } from './Controls';
import { GoalsView } from './Goals';
import { Hud } from './Hud';
import { __resetUIForTests, initUI } from './init';
import { Onboarding } from './Onboarding';
import { ANYTIME_PREVIEW, QuestLogPanel } from './QuestLog';
import { QuickAddSheet } from './QuickAdd';
import { DEFAULT_PREFS, sanitizePrefs, useUIPrefs } from './store';
import { lifetimeCoinsEarned, StatsPanel } from './Stats';
import { TaskEditorPanel, validateEditor } from './TaskEditor';
import { LONG_PRESS_MS } from './TaskRow';
import { TravelPanel } from './Travel';

let seq = 0;
function makeTask(p: Partial<Task> = {}): Task {
  seq++;
  return {
    id: `t${seq}`,
    title: `Task ${seq}`,
    notes: '',
    dueDate: null,
    category: 'home',
    size: 'S',
    recurrence: null,
    subtasks: [],
    goalId: null,
    status: 'open',
    createdAt: 1000 + seq,
    completedAt: null,
    order: seq,
    pinned: false,
    ...p
  };
}

function makeRecord(task: Task, coins = 30): CompletionRecord {
  return {
    id: `c-${task.id}`,
    taskId: task.id,
    taskTitle: task.title,
    category: task.category,
    size: task.size,
    goalId: null,
    wasOverdue: false,
    at: 5000,
    dayKey: todayKey(),
    reward: {
      coins,
      stars: 2,
      xp: 20,
      items: [],
      base: { coins: 10, stars: 1, xp: 10 },
      bonuses: [],
      comboMultiplier: 1,
      tasksToday: 1,
      streakDays: 1,
      drop: null
    },
    spawnedTaskId: null
  };
}

const initialQuests = useQuests.getState();

function stubQuests(tasks: Task[] = []) {
  const addTask = vi.fn((draft: TaskDraft): Task => {
    const t = makeTask({ title: draft.title, size: draft.size ?? 'S', dueDate: draft.dueDate ?? null, category: draft.category ?? 'home' });
    useQuests.setState((s) => ({ tasks: [...s.tasks, t] }));
    return t;
  });
  const completeTask = vi.fn((_id: string): CompletionRecord | null => null);
  const uncompleteTask = vi.fn((_id: string) => true);
  const updateTask = vi.fn();
  useQuests.setState({ tasks, goals: [], completions: [], addTask, completeTask, uncompleteTask, updateTask });
  return { addTask, completeTask, uncompleteTask, updateTask };
}

beforeEach(() => {
  useSettings.getState().update({ motionPreference: 'reduced', onboarded: true });
  useUIPrefs.setState({ ...DEFAULT_PREFS, dismissedHints: [] });
  useUI.setState({ panel: null, params: {}, stack: [], quickAddOpen: false, toasts: [] });
});

afterEach(() => {
  cleanup();
  useQuests.setState(initialQuests, true);
});

describe('quick add', () => {
  it('creates a task in two taps (FAB → Add)', () => {
    const { addTask } = stubQuests();
    render(
      <>
        <FabAdd />
        <QuickAddSheet />
      </>
    );
    fireEvent.click(screen.getByTestId('fab-add')); // tap 1
    const input = screen.getByTestId('quickadd-input');
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: 'Water the ferns' } });
    fireEvent.click(screen.getByTestId('quickadd-submit')); // tap 2
    expect(addTask).toHaveBeenCalledTimes(1);
    expect(addTask.mock.calls[0][0]).toMatchObject({ title: 'Water the ferns', size: 'S' });
    // Sheet stays open for batch adding, input cleared.
    expect((screen.getByTestId('quickadd-input') as HTMLInputElement).value).toBe('');
    expect(screen.getByText(/Added to your quest log/)).toBeTruthy();
  });

  it('submits with Enter, honors size chip and Today toggle, rejects empty titles', () => {
    const { addTask } = stubQuests();
    useUI.setState({ quickAddOpen: true });
    render(<QuickAddSheet />);
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(addTask).not.toHaveBeenCalled();
    expect(screen.getByText(/Give your quest a name/)).toBeTruthy();

    fireEvent.click(screen.getByTestId('quickadd-size-L'));
    fireEvent.click(screen.getByRole('switch', { name: /Due today/ }));
    const input = screen.getByTestId('quickadd-input');
    fireEvent.change(input, { target: { value: 'Clean the garage' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    expect(addTask.mock.calls[0][0]).toMatchObject({ title: 'Clean the garage', size: 'L', dueDate: todayKey() });
  });

  it('"Tomorrow" chip sits next to "Due today"; the two are exclusive and tap-off', () => {
    const { addTask } = stubQuests();
    useUI.setState({ quickAddOpen: true });
    render(<QuickAddSheet />);
    const todayChip = screen.getByTestId('quickadd-due-today');
    const tomorrowChip = screen.getByTestId('quickadd-due-tomorrow');
    expect(todayChip.nextElementSibling).toBe(tomorrowChip);
    const add = (title: string) => {
      fireEvent.change(screen.getByTestId('quickadd-input'), { target: { value: title } });
      fireEvent.click(screen.getByTestId('quickadd-submit'));
    };
    fireEvent.click(todayChip);
    fireEvent.click(tomorrowChip);
    expect(todayChip.getAttribute('aria-checked')).toBe('false');
    expect(tomorrowChip.getAttribute('aria-checked')).toBe('true');
    add('Post the letter');
    expect(addTask.mock.calls[0][0]).toMatchObject({ title: 'Post the letter', dueDate: addDays(todayKey(), 1) });
    fireEvent.click(tomorrowChip);
    add('Whenever');
    expect(addTask.mock.calls[1][0]).toMatchObject({ title: 'Whenever', dueDate: null });
  });

  it('"More details" hands a prefilled draft to the task editor', () => {
    stubQuests();
    useUI.setState({ quickAddOpen: true });
    render(<QuickAddSheet />);
    fireEvent.change(screen.getByTestId('quickadd-input'), { target: { value: 'Plan picnic' } });
    fireEvent.click(screen.getByTestId('quickadd-more'));
    expect(useUI.getState().panel).toBe('taskEditor');
    cleanup();
    render(<TaskEditorPanel />);
    expect((screen.getByTestId('task-editor-title') as HTMLInputElement).value).toBe('Plan picnic');
  });

  it('editing a monthly task keeps its pinned day of month (regression: "the 31st" drifted)', () => {
    const t = makeTask({ title: 'Rent', dueDate: '2027-02-28', recurrence: { kind: 'monthly', interval: 1, dayOfMonth: 31 } });
    const { updateTask } = stubQuests([t]);
    useUI.setState({ panel: 'taskEditor', params: { taskId: t.id } });
    render(<TaskEditorPanel />);
    fireEvent.change(screen.getByTestId('task-editor-title'), { target: { value: 'Pay rent' } });
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(updateTask.mock.calls[0][1].recurrence).toEqual({ kind: 'monthly', interval: 1, dayOfMonth: 31 });
  });
});

describe('quest log', () => {
  it('renders all tabs and task rows', () => {
    stubQuests([makeTask({ title: 'Buy oats' }), makeTask({ title: 'Call grandma', category: 'social' })]);
    render(<QuestLogPanel />);
    for (const id of ['today', 'anytime', 'upcoming', 'all', 'goals', 'done']) expect(screen.getByTestId(`questlog-tab-${id}`)).toBeTruthy();
    const rows = screen.getAllByTestId('task-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].getAttribute('data-task-id')).toBeTruthy();
    expect(screen.getByText('Buy oats')).toBeTruthy();
  });

  it('checkbox completes the task (2nd tap)', () => {
    const t = makeTask({ title: 'Fold laundry' });
    const { completeTask } = stubQuests([t]);
    render(<QuestLogPanel />);
    fireEvent.click(within(screen.getByTestId('task-row')).getByTestId('task-check'));
    expect(completeTask).toHaveBeenCalledWith(t.id);
  });

  it('category filter narrows the list and Done tab offers undo', () => {
    const open = makeTask({ title: 'Jog', category: 'health' });
    const other = makeTask({ title: 'Email boss', category: 'work' });
    const done = makeTask({ title: 'Dishes', status: 'done', completedAt: 5000 });
    const { uncompleteTask } = stubQuests([open, other, done]);
    useQuests.setState({ completions: [makeRecord(done)] });
    render(<QuestLogPanel />);
    // The category chips are folded away until asked for, so the tasks start higher up.
    expect(screen.queryByRole('radio', { name: /Health/ })).toBeNull();
    const toggle = screen.getByTestId('questlog-filter-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: /Health/ }));
    expect(screen.getAllByTestId('task-row')).toHaveLength(1);
    expect(toggle.getAttribute('aria-label')).toContain('Health');
    // Folding them away again takes the filter off: nothing stays filtered out of sight.
    fireEvent.click(toggle);
    expect(screen.queryByRole('radio', { name: /Health/ })).toBeNull();
    expect(screen.getAllByTestId('task-row')).toHaveLength(2);
    expect(useUIPrefs.getState().categoryFilter).toBe('all');
    fireEvent.click(screen.getByTestId('questlog-tab-done'));
    fireEvent.click(screen.getByTestId('task-undo'));
    expect(uncompleteTask).toHaveBeenCalledWith(done.id);
  });

  it('shows a warm empty state', () => {
    stubQuests([]);
    render(<QuestLogPanel />);
    expect(screen.getByText('All clear for today!')).toBeTruthy();
  });

  it('Today holds due, overdue and pinned tasks; undated ones sit in the Anytime section and tab', () => {
    const today = todayKey();
    const tasks = [
      makeTask({ title: 'Due now', dueDate: today }),
      makeTask({ title: 'Late one', dueDate: addDays(today, -2) }),
      makeTask({ title: 'Pinned one', pinnedDay: today }),
      makeTask({ title: 'Lapsed pin', pinnedDay: addDays(today, -1) }),
      makeTask({ title: 'Someday' }),
      makeTask({ title: 'Next month', dueDate: addDays(today, 30) })
    ];
    stubQuests(tasks);
    render(
      <>
        <QuestLogButton />
        <QuestLogPanel />
      </>
    );
    const titles = (el: HTMLElement) => within(el).getAllByTestId('task-row').map((r) => r.querySelector('.ql-row__title')?.textContent?.replace('Edit: ', ''));
    expect(titles(screen.getByRole('list', { name: 'Today tasks' }))).toEqual(['Late one', 'Pinned one', 'Due now']);
    expect(titles(screen.getByTestId('today-anytime'))).toEqual(['Lapsed pin', 'Someday']);
    // The gentle overdue framing is kept, and a lapsed pin shows no pin and no "missed" wording.
    expect(screen.getByText('Ready when you are')).toBeTruthy();
    expect(screen.getAllByRole('img', { name: 'Pinned for today' })).toHaveLength(1);
    expect(screen.queryByTestId('pick-today-card')).toBeNull();
    // Badges count Today only.
    expect(screen.getByTestId('questlog-tab-today').textContent).toBe('Today3');
    expect(screen.getByTestId('btn-questlog').textContent).toContain('3');

    fireEvent.click(screen.getByTestId('questlog-tab-anytime'));
    expect(titles(screen.getByRole('list', { name: 'Anytime tasks' }))).toEqual(['Lapsed pin', 'Someday']);
  });

  it('the Anytime preview on Today is capped, with a way to see them all', () => {
    stubQuests(Array.from({ length: ANYTIME_PREVIEW + 3 }, (_, i) => makeTask({ title: `Loose ${i}` })));
    useUIPrefs.setState({ pickTodayHandledDay: todayKey() });
    render(<QuestLogPanel />);
    expect(screen.getAllByTestId('task-row')).toHaveLength(ANYTIME_PREVIEW);
    expect(screen.getByTestId('today-clear').textContent).toMatch(/Nothing set for today/);
    fireEvent.click(screen.getByTestId('today-anytime-all'));
    expect(useUIPrefs.getState().questLogTab).toBe('anytime');
    expect(screen.getAllByTestId('task-row')).toHaveLength(ANYTIME_PREVIEW + 3);
  });

  it('"Pick up to 3 for today": offered when Today is empty, pins the picks, and stays away afterwards', () => {
    const tasks = Array.from({ length: 5 }, (_, i) => makeTask({ title: `Loose ${i}` }));
    const { updateTask } = stubQuests(tasks);
    render(<QuestLogPanel />);
    const card = screen.getByTestId('pick-today-card');
    // Rows stay checkable (two-tap rule) while the card is only an offer.
    expect(screen.getAllByTestId('task-check')).toHaveLength(5);
    fireEvent.click(within(card).getByTestId('pick-today-start'));
    const opts = within(card).getAllByTestId('pick-today-option');
    expect(opts).toHaveLength(5);
    expect(within(card).getByTestId('pick-today-confirm')).toHaveProperty('disabled', true);
    for (const i of [0, 1, 2]) fireEvent.click(opts[i]);
    // A fourth cannot be added until one is released.
    expect(opts[3]).toHaveProperty('disabled', true);
    fireEvent.click(opts[0]);
    fireEvent.click(opts[3]);
    expect(opts.map((o) => o.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'true', 'true', 'false']);
    fireEvent.click(within(card).getByTestId('pick-today-confirm'));
    expect(updateTask.mock.calls.map((c) => [c[0], c[1]])).toEqual([1, 2, 3].map((i) => [tasks[i].id, { pinnedDay: todayKey() }]));
    expect(useUIPrefs.getState().pickTodayHandledDay).toBe(todayKey());
    // updateTask is stubbed, so Today is still empty: the card must not come back today.
    expect(screen.queryByTestId('pick-today-card')).toBeNull();
  });

  it('the pick card is skippable, never returns that day, and is offered again on a new day', () => {
    const { updateTask } = stubQuests([makeTask({ title: 'Loose' })]);
    const view = render(<QuestLogPanel />);
    fireEvent.click(screen.getByTestId('pick-today-skip'));
    expect(updateTask).not.toHaveBeenCalled();
    expect(screen.queryByTestId('pick-today-card')).toBeNull();
    view.unmount();
    render(<QuestLogPanel />);
    expect(screen.queryByTestId('pick-today-card')).toBeNull();
    cleanup();
    useUIPrefs.setState({ pickTodayHandledDay: addDays(todayKey(), -1) });
    render(<QuestLogPanel />);
    expect(screen.getByTestId('pick-today-card')).toBeTruthy();
  });

  it('today\'s bonus quests sit on the Today tab only, after the player\'s own tasks (which always come first)', () => {
    const quest: VillagerQuest = {
      id: 'vq1',
      templateId: 'q_test',
      villagerId: 'v_pemmi',
      kind: 'completeCount',
      title: 'Finish 3 tasks today',
      description: '',
      target: 3,
      progress: 1,
      params: {},
      reward: { coins: 30, stars: 1, xp: 0, items: [] },
      offeredDay: todayKey(),
      expiresDay: todayKey(),
      status: 'active',
      countedCompletionIds: []
    };
    const before = useVillagers.getState().quests;
    useVillagers.setState({ quests: [quest] });
    try {
      stubQuests([makeTask({ title: 'Loose' })]);
      render(<QuestLogPanel />);
      const summary = screen.getByTestId('vquest-summary');
      const card = screen.getByTestId('pick-today-card');
      const row = screen.getByTestId('task-row');
      expect(card.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(row.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(summary).getByTestId('vquest-summary-item').textContent).toContain('1/3');
      fireEvent.click(screen.getByTestId('questlog-tab-anytime'));
      expect(screen.queryByTestId('vquest-summary')).toBeNull();
      fireEvent.click(screen.getByTestId('questlog-tab-today'));
      fireEvent.click(screen.getByTestId('vquest-summary-item'));
      expect(useUI.getState().panel).toBe('villagerQuests');
    } finally {
      useVillagers.setState({ quests: before });
    }
  });

  it('no pick card when something is already set for today or nothing is waiting', () => {
    stubQuests([makeTask({ title: 'Due', dueDate: todayKey() }), makeTask({ title: 'Loose' })]);
    render(<QuestLogPanel />);
    expect(screen.queryByTestId('pick-today-card')).toBeNull();
    cleanup();
    stubQuests([makeTask({ title: 'Later', dueDate: addDays(todayKey(), 3) })]);
    render(<QuestLogPanel />);
    expect(screen.queryByTestId('pick-today-card')).toBeNull();
  });
});

describe('task row quick menu', () => {
  const today = () => todayKey();
  function openMenuFor(t: Task) {
    const row = screen.getByTestId('task-row');
    const more = within(row).getByRole('button', { name: `More options for “${t.title}”` });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    return { row, more, menu: within(row).getByRole('menu') };
  }

  it('snoozes and pins without opening the editor, with a way to put the task back', () => {
    const t = makeTask({ title: 'Water ferns', dueDate: addDays(todayKey(), -1), pinned: true });
    const { updateTask } = stubQuests([t]);
    render(<QuestLogPanel />);
    const expected: [string, Record<string, unknown>][] = [
      ['task-menu-tomorrow', { dueDate: addDays(today(), 1), pinnedDay: null, pinned: false }],
      ['task-menu-nextweek', { dueDate: addDays(today(), 7), pinnedDay: null, pinned: false }],
      ['task-menu-clear', { dueDate: null, pinnedDay: null }],
      ['task-menu-today', { pinnedDay: null, pinned: false }]
    ];
    for (const [testId, patch] of expected) {
      const { menu } = openMenuFor(t);
      expect(within(menu).getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['Not today', 'Tomorrow', 'Next week', 'Clear date', 'Edit']);
      fireEvent.click(within(menu).getByTestId(testId));
      expect(updateTask).toHaveBeenLastCalledWith(t.id, patch);
      expect(screen.queryByRole('menu')).toBeNull();
      expect(useUI.getState().panel).toBeNull();
    }
    // "Put back" restores exactly what the task had.
    const toast = useUI.getState().toasts.at(-1);
    expect(toast?.action?.label).toBe('Put back');
    toast?.action?.run();
    expect(updateTask).toHaveBeenLastCalledWith(t.id, { dueDate: t.dueDate, dueTime: null, pinned: true, pinnedDay: null });
  });

  it('pins an undated task for today; "Clear date" is off when there is nothing to clear; Edit opens the editor', () => {
    const t = makeTask({ title: 'Sort photos' });
    const { updateTask } = stubQuests([t]);
    useUIPrefs.setState({ pickTodayHandledDay: todayKey() });
    render(<QuestLogPanel />);
    let { menu } = openMenuFor(t);
    expect(within(menu).getByTestId('task-menu-clear')).toHaveProperty('disabled', true);
    fireEvent.click(within(menu).getByRole('menuitem', { name: /^Today: pin for today/ }));
    expect(updateTask).toHaveBeenLastCalledWith(t.id, { pinnedDay: today() });
    ({ menu } = openMenuFor(t));
    fireEvent.click(within(menu).getByTestId('task-menu-edit'));
    expect(useUI.getState().panel).toBe('taskEditor');
    expect(useUI.getState().params).toEqual({ taskId: t.id });
  });

  it('is keyboard operable: focus lands in the menu, arrows move, Escape closes only the menu', () => {
    const t = makeTask({ title: 'Sort photos', dueDate: todayKey() });
    stubQuests([t]);
    useUI.setState({ panel: 'questLog' });
    render(<QuestLogPanel />);
    const { more, menu } = openMenuFor(t);
    const items = within(menu).getAllByRole('menuitem');
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(document.activeElement as Element, { key: 'End' });
    expect(document.activeElement).toBe(items[4]);
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(more);
    expect(useUI.getState().panel).toBe('questLog');
  });

  it('long-press on touch opens the menu instead of the editor; a short tap still edits', () => {
    vi.useFakeTimers();
    try {
      const t = makeTask({ title: 'Sort photos' });
      stubQuests([t]);
      useUIPrefs.setState({ pickTodayHandledDay: todayKey() });
      render(<QuestLogPanel />);
      const body = screen.getByTitle(`Edit “${t.title}”`);
      // A finger that moves is scrolling, not pressing.
      fireEvent.pointerDown(body, { pointerType: 'touch', clientX: 10, clientY: 10 });
      fireEvent.pointerMove(body, { pointerType: 'touch', clientX: 10, clientY: 60 });
      act(() => void vi.advanceTimersByTime(LONG_PRESS_MS + 50));
      expect(screen.queryByRole('menu')).toBeNull();

      fireEvent.pointerDown(body, { pointerType: 'touch', clientX: 10, clientY: 10 });
      act(() => void vi.advanceTimersByTime(LONG_PRESS_MS + 50));
      expect(screen.getByRole('menu')).toBeTruthy();
      fireEvent.pointerUp(body, { pointerType: 'touch' });
      fireEvent.click(body);
      expect(useUI.getState().panel).toBeNull();

      fireEvent.click(body);
      expect(useUI.getState().panel).toBe('taskEditor');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('goals: ready to build', () => {
  function makeGoal(p: Partial<Goal> = {}): Goal {
    return { id: 'g1', title: 'Herb garden', notes: '', landmarkId: 'lm_lighthouse', islandId: 'sprout-cove', status: 'active', createdAt: 1, completedAt: null, rewardClaimed: false, ...p };
  }

  it('a goal with every step done waits for "build it"; only that completes it', () => {
    resetQuests();
    const completed: string[] = [];
    const off = bus.on('goal:completed', ({ goal }) => completed.push(goal.id));
    const g = useQuests.getState().addGoal({ title: 'Herb garden', landmarkId: 'lm_lighthouse', islandId: 'sprout-cove' });
    const step = useQuests.getState().addTask({ title: 'Buy seeds', goalId: g.id });
    render(<GoalsView />);
    const card = screen.getByTestId('goal-card');
    expect(card.getAttribute('data-state')).toBe('active');
    expect(screen.queryByTestId('goal-build')).toBeNull();

    act(() => void useQuests.getState().completeTask(step.id));
    expect(card.getAttribute('data-state')).toBe('ready');
    expect(completed).toEqual([]);
    expect(within(card).getByText(/Ready to build/)).toBeTruthy();
    const build = within(card).getByRole('button', { name: /That’s everything — build it!/ });

    // "Add more steps" opens the card and focuses the step field instead of building.
    fireEvent.click(within(card).getByTestId('goal-add-more'));
    expect(document.activeElement).toBe(within(card).getByLabelText('New step'));
    expect(completed).toEqual([]);

    fireEvent.click(build);
    expect(completed).toEqual([g.id]);
    expect(card.isConnected ? card.getAttribute('data-state') : screen.getByTestId('goal-card').getAttribute('data-state')).toBe('complete');
    expect(screen.queryByTestId('goal-build')).toBeNull();
    expect(screen.getByText(/Built on/)).toBeTruthy();
    off();
  });

  it('habits are shown apart, never hold the goal back, and can end with it (and come back)', () => {
    resetQuests();
    const q = () => useQuests.getState();
    const g = q().addGoal({ title: 'Herb garden', landmarkId: 'lm_lighthouse', islandId: 'sprout-cove' });
    q().addTask({ title: 'Water daily', goalId: g.id, recurrence: { kind: 'daily', interval: 1 } });
    render(<GoalsView />);
    // Habits alone have no finish line: the card says how to get one.
    expect(screen.getByTestId('goal-habits-only').textContent).toMatch(/add a one-time step/);
    let step = '';
    act(() => void (step = q().addTask({ title: 'Buy seeds', goalId: g.id }).id));
    expect(screen.queryByTestId('goal-habits-only')).toBeNull();
    expect(screen.getByTestId('goal-count').textContent).toBe('0/1 steps · 1 ongoing habit');
    act(() => void q().completeTask(step));
    expect(screen.getByTestId('goal-card').getAttribute('data-state')).toBe('ready');
    expect(screen.getByTestId('goal-habits-keep').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('goal-habits-end'));
    fireEvent.click(screen.getByTestId('goal-build'));
    expect(q().goals[0]!.status).toBe('complete');
    expect(q().tasks.map((t) => t.title)).toEqual(['Buy seeds']);
    const toast = useUI.getState().toasts.find((t) => t.action?.label === 'Keep going');
    act(() => toast?.action?.run());
    expect(q().tasks.map((t) => t.title)).toEqual(['Buy seeds', 'Water daily']);
  });

  it('goals completed in an old save stay built, with no ready prompt', () => {
    const done = makeTask({ title: 'Old step', status: 'done', completedAt: 5, goalId: 'g1' });
    stubQuests([done]);
    useQuests.setState({ goals: [makeGoal({ status: 'complete', completedAt: 9, rewardClaimed: true })] });
    render(<GoalsView />);
    expect(screen.getByTestId('goal-card').getAttribute('data-state')).toBe('complete');
    expect(screen.queryByTestId('goal-ready')).toBeNull();
  });

  it('the quest log Goals tab is flagged and a toast points at a goal that became ready elsewhere', async () => {
    const done = makeTask({ title: 'Last step', status: 'done', completedAt: 5, goalId: 'g1' });
    stubQuests([done]);
    useQuests.setState({ goals: [makeGoal()] });
    __resetUIForTests();
    initUI();
    render(<QuestLogPanel />);
    expect(screen.getByTestId('questlog-goals-ready').textContent).toBe('1 goal ready to build');
    act(() => bus.emit('task:completed', { task: done, record: makeRecord(done) }));
    // A notice: it waits a tick to see whether a big celebration card is coming.
    const toast = await waitFor(() => {
      const t = useUI.getState().toasts.find((x) => x.action?.label === 'Open');
      expect(t?.text).toBe('Every step of “Herb garden” is done. Ready to build?');
      return t;
    });
    act(() => toast?.action?.run());
    expect(useUI.getState().panel).toBe('questLog');
    expect(useUIPrefs.getState().questLogTab).toBe('goals');
    expect(await screen.findByTestId('goal-build')).toBeTruthy(); // the goals list is its own chunk
    // Already looking at the goals: no second nudge.
    useUI.setState({ toasts: [] });
    act(() => bus.emit('task:completed', { task: done, record: makeRecord(done) }));
    expect(useUI.getState().toasts.some((x) => x.action?.label === 'Open')).toBe(false);
    __resetUIForTests();
  });
});

describe('stats', () => {
  it('lifetime coins count every source and never read below the balance', () => {
    const t = makeTask();
    const goal = (id: string, rewardClaimed: boolean): Goal => ({ id, title: id, notes: '', landmarkId: 'lm', islandId: 'sprout-cove', status: 'active', createdAt: 0, completedAt: null, rewardClaimed });
    const qs = { completions: [makeRecord(t, 30), { ...makeRecord(t, 12), id: 'c2' }], goals: [goal('a', true), goal('b', false)] };
    // 42 from tasks + 100 for the built goal + 2 level-ups × 50.
    expect(lifetimeCoinsEarned(qs, { coins: 10, levelRewardedUpTo: 3 })).toBe(242);
    // Coins from sources with no history (e.g. villager quests) still count: never less than the balance.
    expect(lifetimeCoinsEarned(qs, { coins: 5327, levelRewardedUpTo: 3 })).toBe(5327);
    expect(lifetimeCoinsEarned({ completions: [], goals: [] }, { coins: 0, levelRewardedUpTo: 1 })).toBe(0);
  });

  it('the Coins earned tile is not below the wallet', () => {
    const t = makeTask({ status: 'done', completedAt: 5 });
    stubQuests([t]);
    useQuests.setState({ completions: [makeRecord(t, 30)] });
    const before = useProgress.getState();
    useProgress.setState({ coins: 500, levelRewardedUpTo: 2 });
    render(<StatsPanel />);
    expect(within(screen.getByTestId('stat-coins-earned')).getByText('500')).toBeTruthy();
    useProgress.setState({ coins: before.coins, levelRewardedUpTo: before.levelRewardedUpTo });
  });
});

describe('task editor', () => {
  it('validates fields', () => {
    expect(validateEditor({ title: '  ', notes: '', dueDate: '', recKind: 'none', interval: '1' }).title).toBeTruthy();
    expect(validateEditor({ title: 'ok', notes: '', dueDate: '2026-02-31', recKind: 'none', interval: '1' }).dueDate).toBeTruthy();
    expect(validateEditor({ title: 'ok', notes: '', dueDate: '', recKind: 'daily', interval: '0' }).interval).toBeTruthy();
    expect(validateEditor({ title: 'ok', notes: '', dueDate: '', recKind: 'weekdays', interval: '0' })).toEqual({});
  });

  it('blocks saving without a title, then saves a new task', () => {
    const { addTask } = stubQuests();
    useUI.setState({ panel: 'taskEditor', params: {} });
    render(<TaskEditorPanel />);
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(screen.getByRole('alert').textContent).toMatch(/needs a name/);
    expect(addTask).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('task-editor-title'), { target: { value: 'Repot the cactus' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Weekly' }));
    fireEvent.click(screen.getByRole('button', { name: 'Monday' }));
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(addTask).toHaveBeenCalledTimes(1);
    expect(addTask.mock.calls[0][0]).toMatchObject({ title: 'Repot the cactus', recurrence: { kind: 'weekly', interval: 1, daysOfWeek: [1] } });
    expect(useUI.getState().panel).toBeNull();
  });

  it('edits an existing task', () => {
    const t = makeTask({ title: 'Old name' });
    const { updateTask } = stubQuests([t]);
    useUI.setState({ panel: 'taskEditor', params: { taskId: t.id } });
    render(<TaskEditorPanel />);
    fireEvent.change(screen.getByTestId('task-editor-title'), { target: { value: 'New name' } });
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(updateTask).toHaveBeenCalledWith(t.id, expect.objectContaining({ title: 'New name' }));
  });
});

describe('travel', () => {
  it('shows lock states and star costs', () => {
    useProgress.setState({ stars: 0 });
    useWorld.setState({ currentIsland: 'sprout-cove' });
    render(<TravelPanel />);
    expect(screen.getByTestId('travel-island-sprout-cove').getAttribute('data-status')).toBe('current');
    const blossom = screen.getByTestId('travel-island-blossom-key');
    expect(blossom.getAttribute('data-status')).toBe('locked');
    expect(blossom.getAttribute('aria-label')).toMatch(/needs 10 lifetime stars/);
    fireEvent.click(blossom);
    expect(screen.getByText(/Needs 10 lifetime stars/)).toBeTruthy();
  });

  it('marks an island claimable once enough stars are earned', () => {
    useProgress.setState({ stars: 12 });
    useWorld.setState({ currentIsland: 'sprout-cove' });
    render(<TravelPanel />);
    const status = screen.getByTestId('travel-island-blossom-key').getAttribute('data-status');
    expect(['claimable', 'open']).toContain(status);
    useProgress.setState({ stars: 0 });
  });
});

describe('onboarding', () => {
  it('skip marks the player as onboarded', () => {
    useSettings.getState().update({ onboarded: false });
    render(<Onboarding />);
    expect(screen.getByTestId('onboarding')).toBeTruthy();
    fireEvent.click(screen.getByTestId('onboarding-skip'));
    expect(useSettings.getState().settings.onboarded).toBe(true);
    expect(screen.queryByTestId('onboarding')).toBeNull();
  });

  const start = (step: number) => {
    resetQuests();
    useQuests.setState(initialQuests);
    resetQuests();
    useSettings.getState().update({ onboarded: false });
    useUIPrefs.setState({ onboardingStep: step, onboardingTaskIds: [] });
    render(<Onboarding />);
  };
  const jot = (title: string) => {
    fireEvent.change(screen.getByTestId('quickadd-input'), { target: { value: title } });
    fireEvent.click(screen.getByTestId('quickadd-submit'));
  };

  it('brain-dump takes up to three tasks with typed dates, and one can be taken out again', () => {
    start(3);
    jot('Water the basil');
    jot('Call mom tomorrow 3pm');
    const items = () => screen.queryAllByTestId('onboarding-added').map((x) => x.textContent);
    expect(items()).toEqual(['Water the basil', 'Call momTomorrow · 3:00 pm']);
    expect(useQuests.getState().tasks.find((x) => x.title === 'Call mom')).toMatchObject({ dueDate: addDays(todayKey(), 1), dueTime: '15:00', category: 'other' });
    jot('Read');
    expect(screen.queryByTestId('quickadd-input')).toBeNull(); // three is plenty
    fireEvent.click(screen.getByRole('button', { name: 'Remove “Read”' }));
    expect(items()).toHaveLength(2);
    expect(screen.getByTestId('quickadd-input')).toBeTruthy();
    fireEvent.click(screen.getByTestId('onboarding-next'));
    expect(useUIPrefs.getState().onboardingStep).toBe(4);
    expect(screen.getAllByTestId('onboarding-check')).toHaveLength(2);
  });

  it('the brain-dump can be skipped: nothing to check off, so it goes straight to the Star Tree', () => {
    start(3);
    fireEvent.click(screen.getByTestId('onboarding-next'));
    expect(useUIPrefs.getState().onboardingStep).toBe(5);
    expect(screen.getByTestId('onboarding-island').getAttribute('data-stars-left')).toBe('10');
    expect(screen.getByTestId('onboarding-island').textContent).toMatch(/10.*to your first island/);
    expect(screen.getByTestId('onboarding-home').textContent).toMatch(/home plot.*Sprout Cove/);
  });

  it('checking one off shows what it earned with an undo; undo offers it again', () => {
    start(3);
    jot('Water the basil');
    fireEvent.click(screen.getByTestId('onboarding-next'));
    fireEvent.click(screen.getByTestId('onboarding-check'));
    expect(useQuests.getState().tasks[0]!.status).toBe('done');
    expect(screen.getByTestId('onboarding-done').textContent).toMatch(/30 coins and 2 stars/);
    fireEvent.click(screen.getByTestId('onboarding-undo'));
    expect(useQuests.getState().tasks[0]!.status).toBe('open');
    expect(screen.getByText('All undone!')).toBeTruthy();
    fireEvent.click(screen.getByTestId('onboarding-check'));
    fireEvent.click(screen.getByTestId('onboarding-next'));
    expect(useUIPrefs.getState().onboardingStep).toBe(5);
  });

  it('nothing has to be checked off to go on', () => {
    start(3);
    jot('Water the basil');
    fireEvent.click(screen.getByTestId('onboarding-next'));
    fireEvent.click(screen.getByTestId('onboarding-next'));
    expect(useUIPrefs.getState().onboardingStep).toBe(5);
    expect(useQuests.getState().tasks[0]!.status).toBe('open');
  });
});

describe('kind notes', () => {
  const complete = (over: { tasksToday?: number; repeat?: boolean }) => {
    __resetUIForTests();
    initUI();
    const t = makeTask({ title: 'Tidy' });
    const r = makeRecord(t, over.repeat ? 0 : 15);
    r.reward.stars = 0;
    r.reward.tasksToday = over.tasksToday ?? 1;
    if (over.repeat) r.reward.base = { coins: 0, stars: 0, xp: 0 };
    act(() => bus.emit('task:completed', { task: t, record: r }));
    const last = useUI.getState().toasts.at(-1);
    __resetUIForTests();
    return last;
  };

  it('the 16th task of a day explains once that stars rest; a same-day repeat is thanked; both keep Undo', () => {
    const big = complete({ tasksToday: 16 });
    expect(big?.text).toBe('That’s a big day! Stars rest after 15, coins keep coming. +15 coins');
    expect(big?.action?.label).toBe('Undo');
    expect(complete({ tasksToday: 17 })?.text).toBe('Nice! +15 coins');
    const again = complete({ repeat: true });
    expect(again?.text).toBe('Done again, lovely! Repeating quests pay out once a day.');
    expect(again?.action?.label).toBe('Undo');
  });
});

describe('narrow subscriptions', () => {
  it('the quest-log button and Next-up chip do not re-render for changes that do not concern them', () => {
    useQuests.setState(initialQuests);
    resetQuests();
    useQuests.getState().addTask({ title: 'Now', dueDate: todayKey() });
    const renders = { button: 0, hud: 0 };
    render(
      <>
        <Profiler id="b" onRender={() => renders.button++}>
          <QuestLogButton />
        </Profiler>
        <Profiler id="h" onRender={() => renders.hud++}>
          <Hud />
        </Profiler>
      </>
    );
    const at = { ...renders };
    act(() => void useQuests.getState().addGoal({ title: 'G', landmarkId: 'lm', islandId: 'sprout-cove' }));
    act(() => useQuests.setState((s) => ({ goals: [...s.goals], categoryCounts: { ...s.categoryCounts } })));
    expect(renders).toEqual(at);
    act(() => void useQuests.getState().addTask({ title: 'Someday' })); // not for today: the badge stays
    expect(renders.button).toBe(at.button);
    act(() => void useQuests.getState().addTask({ title: 'Also today', dueDate: todayKey() }));
    expect(renders.button).toBe(at.button + 1);
    expect(screen.getByTestId('btn-questlog').textContent).toContain('2');
  });
});

describe('toasts & initUI', () => {
  it('completion toast Undo calls uncompleteTask', () => {
    const { uncompleteTask } = stubQuests();
    __resetUIForTests();
    initUI();
    initUI(); // idempotent
    render(<Toasts />);
    const t = makeTask({ title: 'Sweep porch' });
    act(() => bus.emit('task:completed', { task: t, record: makeRecord(t, 42) }));
    expect(screen.getAllByText(/\+42 coins/)).toHaveLength(1);
    fireEvent.click(screen.getByTestId('toast-undo'));
    expect(uncompleteTask).toHaveBeenCalledWith(t.id);
    expect(useUI.getState().toasts).toHaveLength(0);
    __resetUIForTests();
  });

  it('undo toast outlives a celebration that covers it, and goes away when the task is undone elsewhere (regression)', async () => {
    vi.useFakeTimers();
    try {
      stubQuests();
      __resetUIForTests();
      initUI();
      const t = makeTask({ title: 'Fold laundry' });
      bus.emit('task:completed', { task: t, record: makeRecord(t, 10) });
      bus.emit('celebration:start', { kind: 'task' });
      vi.advanceTimersByTime(7000);
      expect(useUI.getState().toasts.some((x) => x.action?.label === 'Undo')).toBe(true);
      // card → next card back to back, then the queue empties
      bus.emit('celebration:end', { kind: 'task' });
      bus.emit('celebration:start', { kind: 'levelUp' });
      await Promise.resolve();
      vi.advanceTimersByTime(5000);
      expect(useUI.getState().toasts.some((x) => x.action?.label === 'Undo')).toBe(true);
      bus.emit('celebration:end', { kind: 'levelUp' });
      await Promise.resolve();
      vi.advanceTimersByTime(3000);
      expect(useUI.getState().toasts.some((x) => x.action?.label === 'Undo')).toBe(true);
      vi.advanceTimersByTime(1500);
      expect(useUI.getState().toasts.some((x) => x.action?.label === 'Undo')).toBe(false);

      // Undone from the Done tab: the stale toast disappears.
      bus.emit('task:completed', { task: t, record: makeRecord(t, 10) });
      expect(useUI.getState().toasts.some((x) => x.action?.label === 'Undo')).toBe(true);
      bus.emit('task:uncompleted', { task: t, record: makeRecord(t, 10) });
      expect(useUI.getState().toasts.some((x) => x.action?.label === 'Undo')).toBe(false);
    } finally {
      __resetUIForTests();
      useUI.setState({ toasts: [] });
      vi.useRealTimers();
    }
  });

  it('keyboard shortcuts open quick add and the quest log', () => {
    __resetUIForTests();
    initUI();
    fireEvent.keyDown(window, { key: 'n' });
    expect(useUI.getState().quickAddOpen).toBe(true);
    useUI.getState().setQuickAdd(false);
    fireEvent.keyDown(window, { key: 'q' });
    expect(useUI.getState().panel).toBe('questLog');
    __resetUIForTests();
  });
});

describe('ui prefs slice', () => {
  it('sanitizes persisted data', () => {
    expect(sanitizePrefs({ questLogTab: 'nope', onboardingStep: 99, categoryFilter: 'health', dismissedHints: ['a', 3] })).toMatchObject({
      questLogTab: 'today',
      onboardingStep: 5,
      categoryFilter: 'health',
      dismissedHints: ['a']
    });
    expect(sanitizePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ questLogTab: 'anytime', quickAddDue: 'tomorrow', pickTodayHandledDay: '2026-01-05' })).toMatchObject({
      questLogTab: 'anytime',
      quickAddDue: 'tomorrow',
      pickTodayHandledDay: '2026-01-05'
    });
    // A tutorial that was under way before the brain-dump step keeps its one task.
    expect(sanitizePrefs({ onboardingTaskId: 't1' }).onboardingTaskIds).toEqual(['t1']);
    expect(sanitizePrefs({ onboardingTaskIds: ['a', 2, 'b', 'c', 'd'] }).onboardingTaskIds).toEqual(['a', 'b', 'c']);
    // Old saves: the boolean "Today" toggle carries over; junk is dropped.
    expect(sanitizePrefs({ quickAddToday: true }).quickAddDue).toBe('today');
    expect(sanitizePrefs({ quickAddDue: 'someday', pickTodayHandledDay: 'yesterday' })).toMatchObject({ quickAddDue: 'none', pickTodayHandledDay: null });
  });
});
