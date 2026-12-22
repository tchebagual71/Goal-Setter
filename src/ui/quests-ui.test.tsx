/** Quest-log UI: typed dates, due times, search / sort, history paging, skip, heat-map. Uses the real quests store. */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettings } from '../core/settings';
import { addDays, setFrozenTime } from '../core/time';
import type { CompletionRecord, Task } from '../core/types';
import { useUI } from '../core/ui-store';
import { resetQuests, setDropTableSource, setQuestsRng, useQuests } from '../quests';
import { HISTORY_PAGE, QuestLogPanel, SEARCH_DEBOUNCE_MS } from './QuestLog';
import { QuickAddSheet } from './QuickAdd';
import { CompletionHeatMap, heatCellLabel } from './Stats';
import { DEFAULT_PREFS, sanitizePrefs, useUIPrefs } from './store';
import { TaskEditorPanel, validateEditor } from './TaskEditor';

/** Monday 21 Dec 2026, 10:00 local. */
const NOW = new Date(2026, 11, 21, 10, 0).getTime();
const TODAY = '2026-12-21';
const q = () => useQuests.getState();
const task = (id: string) => q().tasks.find((t) => t.id === id) as Task;

beforeEach(() => {
  setFrozenTime(NOW);
  resetQuests();
  setQuestsRng(() => 0.99);
  setDropTableSource(() => []);
  useSettings.getState().update({ motionPreference: 'reduced', onboarded: true });
  useUIPrefs.setState({ ...DEFAULT_PREFS, dismissedHints: [], pickTodayHandledDay: TODAY });
  useUI.setState({ panel: null, params: {}, stack: [], quickAddOpen: false, toasts: [] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setFrozenTime(null);
  setQuestsRng(null);
  setDropTableSource(null);
  resetQuests();
});

function typeQuickAdd(value: string) {
  fireEvent.change(screen.getByTestId('quickadd-input'), { target: { value } });
}

describe('quick add: typed dates', () => {
  beforeEach(() => {
    useUI.setState({ quickAddOpen: true });
    render(<QuickAddSheet />);
  });

  it('shows what it understood as a chip and saves the clean title with date and time', () => {
    typeQuickAdd('Call dentist tomorrow 3pm');
    const chip = screen.getByTestId('quickadd-typed-due');
    expect(chip.textContent).toContain('Tomorrow · 3:00 pm');
    expect(chip.getAttribute('aria-label')).toMatch(/Tomorrow · 3:00 pm.*tomorrow 3pm.*Remove/);
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(q().tasks).toHaveLength(1);
    expect(q().tasks[0]).toMatchObject({ title: 'Call dentist', dueDate: addDays(TODAY, 1), dueTime: '15:00' });
  });

  it('removing the chip keeps the words in the title and sets no date', () => {
    typeQuickAdd('Call dentist tomorrow 3pm');
    fireEvent.click(screen.getByTestId('quickadd-typed-due'));
    expect(screen.queryByTestId('quickadd-typed-due')).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('quickadd-input'));
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(q().tasks[0]).toMatchObject({ title: 'Call dentist tomorrow 3pm', dueDate: null });
    expect('dueTime' in q().tasks[0]).toBe(false);
  });

  it('a removed chip stays away for the same words but a new phrase is offered again', () => {
    typeQuickAdd('Call dentist tomorrow');
    fireEvent.click(screen.getByTestId('quickadd-typed-due'));
    typeQuickAdd('Call the dentist tomorrow');
    expect(screen.queryByTestId('quickadd-typed-due')).toBeNull();
    typeQuickAdd('Call the dentist friday');
    expect(screen.getByTestId('quickadd-typed-due').getAttribute('data-due-date')).toBe('2026-12-25');
  });

  it('leaves titles that only look like dates alone', () => {
    for (const title of ['Read Friday Night Lights', 'Buy May flowers']) {
      typeQuickAdd(title);
      expect(screen.queryByTestId('quickadd-typed-due')).toBeNull();
      fireEvent.click(screen.getByTestId('quickadd-submit'));
      expect(q().tasks.at(-1)).toMatchObject({ title, dueDate: null });
    }
  });

  it('a typed date wins over the due chips; without one the chip still applies', () => {
    fireEvent.click(screen.getByTestId('quickadd-due-today'));
    typeQuickAdd('Pay rent on the 31st');
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(q().tasks.at(-1)).toMatchObject({ title: 'Pay rent', dueDate: '2026-12-31' });
    typeQuickAdd('Plain one');
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(q().tasks.at(-1)).toMatchObject({ title: 'Plain one', dueDate: TODAY });
  });

  it('"More details" hands the understood date to the editor', () => {
    typeQuickAdd('Dentist Jan 5 at 9am');
    fireEvent.click(screen.getByTestId('quickadd-more'));
    expect(useUI.getState().panel).toBe('taskEditor');
    cleanup();
    render(<TaskEditorPanel />);
    expect((screen.getByTestId('task-editor-title') as HTMLInputElement).value).toBe('Dentist');
    expect((screen.getByTestId('task-editor-date') as HTMLInputElement).value).toBe('2027-01-05');
    expect((screen.getByTestId('task-editor-time') as HTMLInputElement).value).toBe('09:00');
  });

  it('the editor pins a quest for today and takes the pin off again', () => {
    cleanup();
    const t = q().addTask({ title: 'Someday' });
    const toggle = () => {
      useUI.setState({ panel: 'taskEditor', params: { taskId: t.id }, stack: [] });
      const { unmount } = render(<TaskEditorPanel />);
      const was = screen.getByTestId('task-editor-pin-today').getAttribute('aria-checked');
      fireEvent.click(screen.getByTestId('task-editor-pin-today'));
      fireEvent.click(screen.getByTestId('task-editor-save'));
      unmount();
      return was;
    };
    const task = () => q().tasks.find((x) => x.id === t.id);
    expect(toggle()).toBe('false');
    expect(task()).toMatchObject({ pinnedDay: '2026-12-21', dueDate: null });
    expect(toggle()).toBe('true');
    expect(task()?.pinnedDay).toBeUndefined();
    // A pin from another day has lapsed: it reads as off.
    q().updateTask(t.id, { pinnedDay: '2026-12-20' });
    expect(toggle()).toBe('false');
  });

  it('shows which category a new task gets instead of filing it silently', () => {
    expect(screen.getByTestId('quickadd-cat-other').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('quickadd-cat-work'));
    expect(screen.getByTestId('quickadd-cat-other').getAttribute('aria-checked')).toBe('false');
    typeQuickAdd('Send report');
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(q().tasks[0].category).toBe('work');
  });
});

describe('task editor: time, typed dates, end date, skip', () => {
  const open = (taskId?: string) => {
    useUI.setState({ panel: 'taskEditor', params: taskId ? { taskId } : {} });
    render(<TaskEditorPanel />);
  };
  const val = (id: string) => (screen.getByTestId(id) as HTMLInputElement).value;

  it('validates the time and the end date', () => {
    const base = { title: 'ok', notes: '', dueDate: '2026-12-21', recKind: 'daily' as const, interval: '1' };
    expect(validateEditor({ ...base, dueTime: '15:00', until: '2026-12-31' })).toEqual({});
    expect(validateEditor({ ...base, dueTime: '25:00' }).dueTime).toBeTruthy();
    expect(validateEditor({ ...base, until: '2026-12-20' }).until).toMatch(/before/);
    expect(validateEditor({ ...base, until: 'x' }).until).toBeTruthy();
    expect(validateEditor({ ...base, recKind: 'none', until: 'x' })).toEqual({});
  });

  it('sets a time (defaulting the day to today) and clears it', () => {
    open();
    fireEvent.change(screen.getByTestId('task-editor-title'), { target: { value: 'Stretch' } });
    fireEvent.change(screen.getByTestId('task-editor-time'), { target: { value: '07:15' } });
    expect(val('task-editor-date')).toBe(TODAY);
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(q().tasks[0]).toMatchObject({ title: 'Stretch', dueDate: TODAY, dueTime: '07:15' });

    cleanup();
    open(q().tasks[0].id);
    expect(val('task-editor-time')).toBe('07:15');
    fireEvent.click(screen.getByTestId('task-editor-time-clear'));
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(q().tasks[0].dueDate).toBe(TODAY);
    expect('dueTime' in q().tasks[0]).toBe(false);
  });

  it('"No date" also drops the time', () => {
    const t = q().addTask({ title: 'Timed', dueDate: TODAY, dueTime: '18:00' });
    open(t.id);
    fireEvent.click(screen.getByRole('button', { name: 'No date' }));
    expect(val('task-editor-time')).toBe('');
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(task(t.id).dueDate).toBeNull();
    expect('dueTime' in task(t.id)).toBe(false);
  });

  it('a date typed into the name fills the fields through a chip and is stripped on save', () => {
    open();
    fireEvent.change(screen.getByTestId('task-editor-title'), { target: { value: 'Call dentist tomorrow 3pm' } });
    expect(screen.getByTestId('task-editor-typed-due').textContent).toContain('Tomorrow · 3:00 pm');
    expect(val('task-editor-date')).toBe(addDays(TODAY, 1));
    expect(val('task-editor-time')).toBe('15:00');
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(q().tasks[0]).toMatchObject({ title: 'Call dentist', dueDate: addDays(TODAY, 1), dueTime: '15:00' });
  });

  it('removing the chip keeps the words and the fields as they were', () => {
    open();
    fireEvent.change(screen.getByTestId('task-editor-title'), { target: { value: 'Call dentist tomorrow 3pm' } });
    fireEvent.click(screen.getByTestId('task-editor-typed-due'));
    expect(val('task-editor-date')).toBe('');
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(q().tasks[0]).toMatchObject({ title: 'Call dentist tomorrow 3pm', dueDate: null });
  });

  it('picking a date by hand takes over from the chip (the words stay)', () => {
    open();
    fireEvent.change(screen.getByTestId('task-editor-title'), { target: { value: 'Call dentist tomorrow 3pm' } });
    fireEvent.change(screen.getByTestId('task-editor-date'), { target: { value: '2026-12-30' } });
    expect(screen.queryByTestId('task-editor-typed-due')).toBeNull();
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(q().tasks[0]).toMatchObject({ title: 'Call dentist tomorrow 3pm', dueDate: '2026-12-30', dueTime: '15:00' });
  });

  it('an existing quest whose name ends in a weekday is untouched until its name is edited', () => {
    const t = q().addTask({ title: 'Pizza Friday', notes: '' });
    open(t.id);
    expect(screen.queryByTestId('task-editor-typed-due')).toBeNull();
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(task(t.id)).toMatchObject({ title: 'Pizza Friday', dueDate: null });

    cleanup();
    open(t.id);
    fireEvent.change(screen.getByTestId('task-editor-title'), { target: { value: 'Order pizza Friday' } });
    expect(screen.getByTestId('task-editor-typed-due')).toBeTruthy();
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(task(t.id)).toMatchObject({ title: 'Order pizza', dueDate: '2026-12-25' });
  });

  it('saves and clears a recurrence end date', () => {
    open();
    fireEvent.change(screen.getByTestId('task-editor-title'), { target: { value: 'Course' } });
    expect(screen.queryByTestId('task-editor-until')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Daily' }));
    fireEvent.change(screen.getByTestId('task-editor-until'), { target: { value: '2027-01-10' } });
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(q().tasks[0].recurrence).toEqual({ kind: 'daily', interval: 1, until: '2027-01-10' });

    cleanup();
    open(q().tasks[0].id);
    expect(val('task-editor-until')).toBe('2027-01-10');
    fireEvent.click(screen.getByRole('button', { name: 'Remove the end date' }));
    fireEvent.click(screen.getByTestId('task-editor-save'));
    expect(q().tasks[0].recurrence).toEqual({ kind: 'daily', interval: 1 });
  });

  it('"Skip this time" moves a recurring quest on, closes the editor and offers to put it back', () => {
    const t = q().addTask({ title: 'Water plants', dueDate: TODAY, recurrence: { kind: 'daily', interval: 1 } });
    open(t.id);
    fireEvent.click(screen.getByTestId('task-editor-skip'));
    expect(task(t.id).dueDate).toBe(addDays(TODAY, 1));
    expect(q().completions).toHaveLength(0);
    expect(useUI.getState().panel).toBeNull();
    const toast = useUI.getState().toasts.at(-1);
    expect(toast?.text).toMatch(/Skipped “Water plants” this time\. Next: Tomorrow\./);
    act(() => toast?.action?.run());
    expect(task(t.id).dueDate).toBe(TODAY);
  });

  it('offers no skip for a one-off quest or the last occurrence', () => {
    const plain = q().addTask({ title: 'Plain' });
    open(plain.id);
    expect(screen.queryByTestId('task-editor-skip')).toBeNull();
    cleanup();
    const last = q().addTask({ title: 'Last', dueDate: TODAY, recurrence: { kind: 'daily', interval: 1, until: TODAY } });
    open(last.id);
    expect(screen.queryByTestId('task-editor-skip')).toBeNull();
  });
});

describe('task rows: due time and skip', () => {
  it('shows the time next to the day, and keeps the gentle wording for anything from an earlier day', () => {
    setFrozenTime(new Date(2026, 11, 21, 18, 0).getTime());
    const passed = q().addTask({ title: 'Morning call', dueDate: TODAY, dueTime: '09:00' });
    const tomorrow = q().addTask({ title: 'Dentist', dueDate: addDays(TODAY, 1), dueTime: '15:00' });
    const old = q().addTask({ title: 'Old one', dueDate: addDays(TODAY, -2), dueTime: '15:00' });
    useUIPrefs.setState({ questLogTab: 'all' });
    render(<QuestLogPanel />);
    const due = (id: string) => within(document.querySelector(`[data-task-id="${id}"]`) as HTMLElement).getByTestId('task-due');
    // A time that has passed today is not flagged in any way.
    expect(due(passed.id).textContent).toBe('Today · 9:00 am');
    expect(due(passed.id).className).not.toContain('overdue');
    expect(document.querySelector(`[data-task-id="${passed.id}"]`)?.className).not.toContain('overdue');
    expect(due(tomorrow.id).textContent).toBe('Tomorrow · 3:00 pm');
    expect(due(old.id).textContent).toBe('Ready when you are');
  });

  it('the row menu skips a recurring task (keyboard reachable) and "Put back" restores it', () => {
    const rec = q().addTask({ title: 'Water plants', dueDate: TODAY, recurrence: { kind: 'weekly', interval: 1 } });
    const plain = q().addTask({ title: 'Plain', dueDate: TODAY });
    render(<QuestLogPanel />);
    const row = (id: string) => document.querySelector(`[data-task-id="${id}"]`) as HTMLElement;
    fireEvent.click(within(row(plain.id)).getByTestId('task-more'));
    expect(within(row(plain.id)).queryByTestId('task-menu-skip')).toBeNull();
    fireEvent.click(within(row(plain.id)).getByTestId('task-more'));

    fireEvent.click(within(row(rec.id)).getByTestId('task-more'));
    const skip = within(row(rec.id)).getByTestId('task-menu-skip');
    expect(skip.getAttribute('role')).toBe('menuitem');
    expect(skip.getAttribute('aria-label')).toMatch(/^Skip: skip this time.*“Water plants”$/);
    fireEvent.click(skip);
    expect(task(rec.id).dueDate).toBe(addDays(TODAY, 7));
    expect(q().completions).toHaveLength(0);
    expect(q().streak.current).toBe(0);
    act(() => useUI.getState().toasts.at(-1)?.action?.run());
    expect(task(rec.id).dueDate).toBe(TODAY);
  });
});

describe('quest log: search and sort', () => {
  const search = (value: string) => {
    fireEvent.change(screen.getByTestId('questlog-search'), { target: { value } });
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 20);
    });
  };
  const rows = () => screen.queryAllByTestId('task-row').map((r) => r.querySelector('.ql-row__title')?.textContent?.replace(/^Edit: /, ''));

  beforeEach(() => {
    vi.useFakeTimers();
    setFrozenTime(NOW);
  });

  it('filters by title, notes and subtasks after a short pause, across tabs, with a clear button', () => {
    q().addTask({ title: 'Call dentist', dueDate: TODAY });
    q().addTask({ title: 'Groceries', notes: 'dentist-approved gum', dueDate: addDays(TODAY, 2) });
    q().addTask({ title: 'Errands', subtasks: [{ title: 'Dentist forms' }] });
    q().addTask({ title: 'Walk the dog' });
    const done = q().addTask({ title: 'Old dentist bill' });
    q().completeTask(done.id);
    useUIPrefs.setState({ questLogTab: 'all' });
    render(<QuestLogPanel />);
    expect(rows()).toHaveLength(4);

    fireEvent.change(screen.getByTestId('questlog-search'), { target: { value: 'DENTIST' } });
    // Debounced: nothing is filtered until typing pauses.
    expect(rows()).toHaveLength(4);
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 20);
    });
    expect(rows()?.sort()).toEqual(['Call dentist', 'Errands', 'Groceries']);
    // Every tab says how many matches it holds.
    const count = (tab: string) => screen.getByTestId(`questlog-match-${tab}`).textContent;
    expect(count('today')).toBe('2 matches');
    expect(count('anytime')).toBe('1 match');
    expect(count('upcoming')).toBe('1 match');
    expect(count('all')).toBe('3 matches');
    expect(count('done')).toBe('1 match');
    expect(screen.getByTestId('questlog-search-status').textContent).toBe('3 matches in All for “DENTIST”');

    // The search survives a tab change.
    fireEvent.click(screen.getByRole('tab', { name: /Done/ }));
    expect((screen.getByTestId('questlog-search') as HTMLInputElement).value).toBe('DENTIST');
    expect(rows()).toEqual(['Old dentist bill']);
    fireEvent.click(screen.getByRole('tab', { name: /Upcoming/ }));
    expect(rows()).toEqual(['Groceries']);

    fireEvent.click(screen.getByTestId('questlog-search-clear'));
    expect((screen.getByTestId('questlog-search') as HTMLInputElement).value).toBe('');
    expect(screen.queryByTestId('questlog-match-all')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /^All/ }));
    expect(rows()).toHaveLength(4);
  });

  it('points to the tabs that do have matches when this one has none', () => {
    q().addTask({ title: 'Plan trip', dueDate: addDays(TODAY, 3) });
    useUIPrefs.setState({ questLogTab: 'anytime' });
    render(<QuestLogPanel />);
    search('trip');
    expect(screen.getByTestId('questlog-nomatch').textContent).toContain('Nothing here matches “trip”');
    fireEvent.click(screen.getByTestId('questlog-nomatch-upcoming'));
    expect(useUIPrefs.getState().questLogTab).toBe('upcoming');
    expect(rows()).toEqual(['Plan trip']);
    search('zzzz');
    expect(screen.getByTestId('questlog-nomatch').textContent).toContain('Check the spelling');
  });

  it('the Today tab searches every Anytime task, not just the preview', () => {
    for (let i = 0; i < 9; i++) q().addTask({ title: `Anytime ${i}` });
    q().addTask({ title: 'Needle', notes: '' });
    q().reorderTask(q().tasks.at(-1)!.id, 9);
    render(<QuestLogPanel />);
    expect(rows()).not.toContain('Needle');
    search('needle');
    expect(rows()).toEqual(['Needle']);
  });

  it('Escape clears the search before it closes anything', () => {
    q().addTask({ title: 'A' });
    render(<QuestLogPanel />);
    search('a');
    fireEvent.keyDown(screen.getByTestId('questlog-search'), { key: 'Escape' });
    expect((screen.getByTestId('questlog-search') as HTMLInputElement).value).toBe('');
  });

  it('sorts open tasks by the chosen order, remembers it, and hides manual reordering meanwhile', () => {
    setFrozenTime(NOW);
    const a = q().addTask({ title: 'Big late', size: 'L', dueDate: addDays(TODAY, 5) });
    setFrozenTime(NOW + 1000);
    q().addTask({ title: 'Small undated', size: 'S' });
    setFrozenTime(NOW + 2000);
    q().addTask({ title: 'Medium soon', size: 'M', dueDate: addDays(TODAY, 1), dueTime: '09:00' });
    setFrozenTime(NOW + 3000);
    q().addTask({ title: 'Small soon', size: 'S', dueDate: addDays(TODAY, 1) });
    useUIPrefs.setState({ questLogTab: 'all' });
    render(<QuestLogPanel />);
    const sel = screen.getByTestId('questlog-sort') as HTMLSelectElement;
    expect(sel.value).toBe('smart');
    expect(rows()).toEqual(['Small soon', 'Medium soon', 'Small undated', 'Big late']);
    expect(screen.getByRole('button', { name: new RegExp(`Reorder “${a.title}”`) })).toBeTruthy();

    fireEvent.change(sel, { target: { value: 'due' } });
    expect(rows()).toEqual(['Medium soon', 'Small soon', 'Big late', 'Small undated']);
    expect(screen.queryByRole('button', { name: new RegExp(`Reorder “${a.title}”`) })).toBeNull();
    expect(useUIPrefs.getState().questLogSort).toBe('due');
    fireEvent.change(sel, { target: { value: 'size' } });
    expect(rows()).toEqual(['Small soon', 'Small undated', 'Medium soon', 'Big late']);
    fireEvent.change(sel, { target: { value: 'newest' } });
    expect(rows()).toEqual(['Small soon', 'Medium soon', 'Small undated', 'Big late']);
    fireEvent.change(sel, { target: { value: 'newest' } });
  });

  it('the sort preference is persisted and sanitized', () => {
    expect(sanitizePrefs({ questLogSort: 'size' }).questLogSort).toBe('size');
    expect(sanitizePrefs({ questLogSort: 'chaos' }).questLogSort).toBe('smart');
    expect(sanitizePrefs({}).questLogSort).toBe('smart');
  });
});

describe('quest log: history', () => {
  function record(i: number, dayKey: string): CompletionRecord {
    return {
      id: `c${i}`,
      taskId: `h${i}`,
      taskTitle: `Finished ${i}`,
      category: 'home',
      size: 'S',
      goalId: null,
      wasOverdue: false,
      at: new Date(`${dayKey}T12:00:00`).getTime() + i,
      dayKey,
      reward: { coins: 10, stars: 1, xp: 10, items: [], base: { coins: 10, stars: 1, xp: 10 }, bonuses: [], comboMultiplier: 1, tasksToday: 1, streakDays: 1, drop: null },
      spawnedTaskId: null
    };
  }

  it('groups by day with real totals, renders one page, and "Show more" reveals the rest (no cap)', () => {
    // 3000 completions over 600 days, oldest first; the last 5 are today.
    const completions: CompletionRecord[] = [];
    for (let i = 0; i < 3000; i++) completions.push(record(i, addDays(TODAY, -(599 - Math.floor(i / 5)))));
    useQuests.setState({ completions });
    useUIPrefs.setState({ questLogTab: 'done' });
    const t0 = performance.now();
    render(<QuestLogPanel />);
    const ms = performance.now() - t0;

    const history = screen.getByTestId('questlog-history');
    expect(history.getAttribute('data-total')).toBe('3000');
    expect(screen.getAllByTestId('task-row')).toHaveLength(HISTORY_PAGE);
    const days = screen.getAllByTestId('history-day');
    expect(days).toHaveLength(HISTORY_PAGE / 5);
    expect(within(days[0]).getByRole('heading').textContent).toBe('Today · 5 done');
    expect(within(days[1]).getByRole('heading').textContent).toBe('Yesterday · 5 done');
    expect(within(days[2]).getByRole('heading').textContent).toBe('Sat, Dec 19 · 5 done');
    // Newest first inside a day.
    expect(within(days[0]).getAllByTestId('task-row')[0].textContent).toContain('Finished 2999');
    expect(screen.getByText(`Showing ${HISTORY_PAGE} of 3,000`)).toBeTruthy();
    // Rendering a page of thousands stays quick.
    expect(ms).toBeLessThan(1500);

    fireEvent.click(screen.getByTestId('history-more'));
    expect(screen.getAllByTestId('task-row')).toHaveLength(HISTORY_PAGE * 2);
    fireEvent.click(screen.getByTestId('history-more'));
    expect(screen.getAllByTestId('task-row')).toHaveLength(HISTORY_PAGE * 3);
    expect(screen.getByText(`Showing ${HISTORY_PAGE * 3} of 3,000`)).toBeTruthy();
  });

  it('shows more than the old 80 and ends with a kind note', () => {
    const completions: CompletionRecord[] = [];
    for (let i = 0; i < 100; i++) completions.push(record(i, addDays(TODAY, -Math.floor((99 - i) / 10))));
    useQuests.setState({ completions });
    useUIPrefs.setState({ questLogTab: 'done' });
    render(<QuestLogPanel />);
    fireEvent.click(screen.getByTestId('history-more'));
    expect(screen.getAllByTestId('task-row')).toHaveLength(100);
    expect(screen.queryByTestId('history-more')).toBeNull();
    expect(screen.getByText(/That’s all 100/)).toBeTruthy();
  });

  it('undo is offered on the latest completion of a done task, from any day', () => {
    const t = q().addTask({ title: 'Real one' });
    q().completeTask(t.id);
    useQuests.setState((s) => ({ completions: [record(1, addDays(TODAY, -30)), ...s.completions] }));
    useUIPrefs.setState({ questLogTab: 'done' });
    render(<QuestLogPanel />);
    expect(screen.getAllByTestId('task-undo')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('task-undo'));
    expect(task(t.id).status).toBe('open');
    expect(screen.getAllByTestId('history-day')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: /Nov 21 · 1 done/ })).toBeTruthy();
  });

  it('search narrows the history', () => {
    vi.useFakeTimers();
    setFrozenTime(NOW);
    useQuests.setState({ completions: [record(1, TODAY), { ...record(2, addDays(TODAY, -1)), taskTitle: 'Dentist visit' }] });
    useUIPrefs.setState({ questLogTab: 'done' });
    render(<QuestLogPanel />);
    fireEvent.change(screen.getByTestId('questlog-search'), { target: { value: 'dentist' } });
    act(() => {
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS + 20);
    });
    expect(screen.getAllByTestId('task-row')).toHaveLength(1);
    expect(screen.getByTestId('questlog-history').getAttribute('data-total')).toBe('1');
  });
});

describe('stats heat-map', () => {
  it('labels every cell with its date and count and writes the count in the cell', () => {
    render(<CompletionHeatMap dailyCounts={{ [TODAY]: 3, [addDays(TODAY, -1)]: 1, [addDays(TODAY, -40)]: 12 }} today={TODAY} />);
    const cells = screen.getAllByTestId('heat-cell');
    expect(cells).toHaveLength(84);
    const cell = (day: string) => cells.find((c) => c.getAttribute('data-day') === day) as HTMLElement;
    const todayCell = cell(TODAY);
    expect(todayCell.getAttribute('data-count')).toBe('3');
    expect(todayCell.querySelector('.sr-only')?.textContent).toBe('Monday, December 21: 3 tasks done (today)');
    expect(todayCell.querySelector('[aria-hidden="true"]')?.textContent).toBe('3');
    expect(todayCell.className).toContain('is-today');
    expect(cell(addDays(TODAY, -1)).querySelector('.sr-only')?.textContent).toBe('Sunday, December 20: 1 task done');
    expect(cell(addDays(TODAY, -2)).querySelector('.sr-only')?.textContent).toBe('Saturday, December 19: nothing checked off');
    expect(cell(addDays(TODAY, 1)).querySelector('.sr-only')?.textContent).toBe('Tuesday, December 22: still to come');
    expect(cell(addDays(TODAY, -40)).getAttribute('data-level')).toBe('4');
    expect(todayCell.getAttribute('data-level')).toBe('1');
    // Every cell has a label; none relies on colour alone.
    for (const c of cells) expect(c.querySelector('.sr-only')?.textContent).toMatch(/^\w+day, \w+ \d+: /);
    // A real table: weekday column headers and one row header per week.
    expect(screen.getAllByRole('columnheader')).toHaveLength(8);
    expect(screen.getAllByRole('rowheader')).toHaveLength(12);
    expect(screen.getByTestId('stats-heatmap-summary').textContent).toBe('16 tasks done on 3 days. Every one of them counts.');
  });

  it('an empty calendar is encouraging, not empty-handed', () => {
    render(<CompletionHeatMap dailyCounts={{}} today={TODAY} />);
    expect(screen.getByTestId('stats-heatmap-summary').textContent).toMatch(/fresh calendar/);
    expect(heatCellLabel({ day: TODAY, count: 0, level: 0, future: false, today: true })).toBe('Monday, December 21: nothing checked off (today)');
  });
});
