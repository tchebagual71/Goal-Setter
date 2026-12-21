import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../core/events';
import { useSettings } from '../core/settings';
import { todayKey } from '../core/time';
import type { CompletionRecord, Task, TaskDraft } from '../core/types';
import { useUI } from '../core/ui-store';
import { useProgress } from '../progression';
import { useQuests } from '../quests';
import { useWorld } from '../world';
import { FabAdd, Toasts } from './Controls';
import { __resetUIForTests, initUI } from './init';
import { Onboarding } from './Onboarding';
import { QuestLogPanel } from './QuestLog';
import { QuickAddSheet } from './QuickAdd';
import { DEFAULT_PREFS, sanitizePrefs, useUIPrefs } from './store';
import { TaskEditorPanel, validateEditor } from './TaskEditor';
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
    for (const id of ['today', 'upcoming', 'all', 'goals', 'done']) expect(screen.getByTestId(`questlog-tab-${id}`)).toBeTruthy();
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
    fireEvent.click(screen.getByRole('radio', { name: /Health/ }));
    expect(screen.getAllByTestId('task-row')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('questlog-tab-done'));
    fireEvent.click(screen.getByTestId('task-undo'));
    expect(uncompleteTask).toHaveBeenCalledWith(done.id);
  });

  it('shows a warm empty state', () => {
    stubQuests([]);
    render(<QuestLogPanel />);
    expect(screen.getByText('All clear for today!')).toBeTruthy();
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

  it('advances and requires a real task at the add step', () => {
    const { addTask } = stubQuests();
    useSettings.getState().update({ onboarded: false });
    useUIPrefs.setState({ onboardingStep: 3 });
    render(<Onboarding />);
    expect(screen.queryByTestId('onboarding-next')).toBeNull();
    fireEvent.change(screen.getByTestId('quickadd-input'), { target: { value: 'Drink a glass of water' } });
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(addTask).toHaveBeenCalled();
    expect(useUIPrefs.getState().onboardingStep).toBe(4);
    expect(screen.getByTestId('onboarding-check')).toBeTruthy();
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
  });
});
