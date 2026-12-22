/** The quest log's touch interactions and the hooks reward effects rely on. Uses the real quests store. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSettings } from '../core/settings';
import { addDays, setFrozenTime } from '../core/time';
import type { Task } from '../core/types';
import { useUI } from '../core/ui-store';
import { resetQuests, setDropTableSource, setQuestsRng, useQuests } from '../quests';
import { hudCounterEl, taskCheckEl } from './hudFx';
import { QuestLogPanel, SWIPE_HINT } from './QuestLog';
import { QuickAddSheet } from './QuickAdd';
import { DEFAULT_PREFS, useUILocal, useUIPrefs } from './store';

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
  useUILocal.setState({ touchMode: false });
  useUI.setState({ panel: null, params: {}, stack: [], quickAddOpen: false, toasts: [] });
});
afterEach(() => {
  cleanup();
  setFrozenTime(null);
  setQuestsRng(null);
  setDropTableSource(null);
  resetQuests();
});

const touch = (x: number, y = 300, extra: object = {}) => ({ pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, ...extra });
function swipe(card: Element, dx: number, dy = 0, type = 'touch') {
  const e = { pointerType: type };
  fireEvent.pointerDown(card, touch(200, 300, e));
  fireEvent.pointerMove(card, touch(200 + dx / 2, 300 + dy / 2, e));
  fireEvent.pointerMove(card, touch(200 + dx, 300 + dy, e));
  fireEvent.pointerUp(card, touch(200 + dx, 300 + dy, e));
}
const cardOf = (id: string) => document.querySelector(`[data-testid="task-row"][data-task-id="${id}"] .ql-row__card`) as HTMLElement;

describe('quest log: swipe actions', () => {
  it('swiping a row right finishes the task', () => {
    const t = q().addTask({ title: 'Water the herbs', dueDate: TODAY });
    render(<QuestLogPanel />);
    swipe(cardOf(t.id), 160);
    expect(task(t.id).status).toBe('done');
    expect(q().completions).toHaveLength(1);
  });

  it('swiping left moves it to tomorrow and offers to put it back', () => {
    const t = q().addTask({ title: 'Call the vet', dueDate: TODAY });
    render(<QuestLogPanel />);
    swipe(cardOf(t.id), -160);
    expect(task(t.id)).toMatchObject({ status: 'open', dueDate: addDays(TODAY, 1) });
    const toast = useUI.getState().toasts.find((x) => x.action);
    expect(toast?.action?.label).toBe('Put back');
    toast?.action?.run();
    expect(task(t.id).dueDate).toBe(TODAY);
  });

  it('a short swipe, a vertical drag and a mouse drag do nothing', () => {
    const t = q().addTask({ title: 'Stretch', dueDate: TODAY });
    render(<QuestLogPanel />);
    swipe(cardOf(t.id), 40);
    swipe(cardOf(t.id), 30, 200);
    swipe(cardOf(t.id), 200, 0, 'mouse');
    expect(task(t.id)).toMatchObject({ status: 'open', dueDate: TODAY });
    expect(cardOf(t.id).style.transform).toBe('');
  });

  it('a cancelled gesture (the system took the touch) never acts', () => {
    const t = q().addTask({ title: 'Stretch', dueDate: TODAY });
    render(<QuestLogPanel />);
    const card = cardOf(t.id);
    fireEvent.pointerDown(card, touch(200));
    fireEvent.pointerMove(card, touch(280));
    fireEvent.pointerMove(card, touch(380));
    fireEvent.pointerCancel(card, touch(380));
    expect(task(t.id).status).toBe('open');
  });

  it('the hint shows on touch devices only, and goes for good once dismissed or once a swipe is made', () => {
    const a = q().addTask({ title: 'One', dueDate: TODAY });
    q().addTask({ title: 'Two', dueDate: TODAY });
    const view = render(<QuestLogPanel />);
    expect(screen.queryByTestId('swipe-hint')).toBeNull();
    view.unmount();

    useUILocal.setState({ touchMode: true });
    render(<QuestLogPanel />);
    expect(screen.getByTestId('swipe-hint').textContent).toMatch(/right to finish.*left for tomorrow/);
    swipe(cardOf(a.id), 160);
    expect(useUIPrefs.getState().dismissedHints).toContain(SWIPE_HINT);
    expect(screen.queryByTestId('swipe-hint')).toBeNull();
  });

  it('every swipe action has a button: the checkbox and the row menu', () => {
    const t = q().addTask({ title: 'Stretch', dueDate: TODAY });
    render(<QuestLogPanel />);
    fireEvent.click(screen.getByTestId('task-more'));
    fireEvent.click(screen.getByTestId('task-menu-tomorrow'));
    expect(task(t.id).dueDate).toBe(addDays(TODAY, 1));
    fireEvent.click(screen.getByTestId('questlog-tab-upcoming'));
    fireEvent.click(screen.getByTestId('task-check'));
    expect(task(t.id).status).toBe('done');
  });
});

describe('quest log: long lists', () => {
  it('1,000 tasks: every row is reachable', () => {
    useQuests.setState({ tasks: Array.from({ length: 1000 }, (_, i) => ({ ...q().addTask({ title: `Task ${i}` }) })) });
    render(<QuestLogPanel />);
    fireEvent.click(screen.getByTestId('questlog-tab-all'));
    // Without IntersectionObserver (this test environment, very old browsers) nothing is held back.
    expect(screen.getAllByTestId('task-row')).toHaveLength(1000);
  });
});

describe('hooks for reward effects', () => {
  it('every check-off control is findable by task id', () => {
    const t = q().addTask({ title: 'Water the herbs', dueDate: TODAY });
    render(<QuestLogPanel />);
    const el = taskCheckEl(t.id);
    expect(el).toBe(screen.getByTestId('task-check'));
    expect(el?.getAttribute('data-fx')).toBe('task-check');
    expect(taskCheckEl('nope')).toBeNull();
  });
  it('HUD counters are looked up by kind and are absent while the HUD is not shown', () => {
    expect(hudCounterEl('coins')).toBeNull();
  });
});

describe('quick add: staying in the flow', () => {
  beforeEach(() => {
    useUI.setState({ quickAddOpen: true });
    render(<QuickAddSheet />);
  });
  const type = (value: string) => fireEvent.change(screen.getByTestId('quickadd-input'), { target: { value } });

  it('pressing a chip or Add does not take focus (and the keyboard) away from the field', () => {
    for (const id of ['quickadd-due-today', 'quickadd-size-M', 'quickadd-cat-home', 'quickadd-submit']) {
      // fireEvent returns false when the default action was prevented
      expect(fireEvent.mouseDown(screen.getByTestId(id)), id).toBe(false);
    }
  });

  it('offers a category read from the title; one tap takes it, and it is never applied by itself', () => {
    type('Buy oat milk');
    const chip = screen.getByTestId('quickadd-cat-errands');
    expect(chip.hasAttribute('data-suggested')).toBe(true);
    expect(chip.getAttribute('aria-label')).toBe('Errands (suggested)');
    expect(chip.getAttribute('aria-checked')).toBe('false');
    // suggested first in the rail
    expect(chip.parentElement?.firstElementChild).toBe(chip);
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(q().tasks[0].category).not.toBe('errands');

    type('Buy stamps');
    fireEvent.click(screen.getByTestId('quickadd-cat-errands'));
    expect(screen.getByTestId('quickadd-cat-errands').hasAttribute('data-suggested')).toBe(false);
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(q().tasks.find((t) => t.title === 'Buy stamps')?.category).toBe('errands');
  });

  it('rapid multi-add: the field clears, keeps focus and confirms each one', () => {
    const input = screen.getByTestId('quickadd-input') as HTMLInputElement;
    for (const title of ['One', 'Two', 'Three']) {
      type(title);
      fireEvent.submit(input.closest('form') as HTMLFormElement);
      expect(input.value).toBe('');
      expect(document.activeElement).toBe(input);
    }
    expect(q().tasks.map((t) => t.title).sort()).toEqual(['One', 'Three', 'Two']);
    expect(screen.getByText(/Added to your quest log/)).toBeTruthy();
  });
});
