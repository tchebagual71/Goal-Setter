import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../core/events';
import { inputState, shapeStick, STICK_DEAD_ZONE } from '../core/input';
import { __resetInstallForTests, installState, setAppBadge } from '../core/platform';
import { useSettings } from '../core/settings';
import { addDays, setFrozenTime, todayKey } from '../core/time';
import type { Task, UnlockNode, VillagerQuest } from '../core/types';
import { useUI } from '../core/ui-store';
import { getUnlockTree, useProgress } from '../progression';
import { deriveStreak, useQuests } from '../quests';
import { useVillagers } from '../villagers';
import { BACKUP_NUDGE_DAYS, DEFAULT_COMFORT, sanitizeComfort, useComfort } from './comfort';
import { inStickZone, Joystick, STICK_SLOP, Toasts } from './Controls';
import { ClaimChip } from './Hud';
import { __resetUIForTests, initUI } from './init';
import { __resetLaunchForTests, parseLaunchIntent, performLaunchIntent, runLaunchIntent, sharedTextToTitle, stripLaunchParams } from './launch';
import { QuickAddSheet } from './QuickAdd';
import { checkDueTimes, checkMorning, dueMessage, dueMinutes, dueReminders, isMorning, morningMessage, syncBadge } from './reminders';
import { lastExportText, reminderNote, SettingsPanel } from './Settings';
import { useUILocal } from './store';
import { __setGestureSeenForTests } from './touchFeel';
import { backupNudgeDue, claimNames, claimSummary, dismissWelcome, greeting, hasRealContent, noteDayOpened, streakLine, welcomeOwed } from './welcome';
import { WelcomeBack } from './WelcomeBack';

let seq = 0;
function makeTask(p: Partial<Task> = {}): Task {
  seq++;
  return {
    id: `ct${seq}`,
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

const node = (p: Partial<UnlockNode>): UnlockNode => ({ id: 'feature:x', kind: 'feature', targetId: 'x', label: 'Thing', starCost: 5, ...p });

const initialQuests = useQuests.getState();
const initialProgress = useProgress.getState();
const initialVillagers = useVillagers.getState();

/** Noon today, so "today" never flips mid-test and the morning window is closed unless a test opens it. */
function freezeAt(hour: number, minute = 0): void {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  setFrozenTime(d.getTime());
}

beforeEach(() => {
  freezeAt(12);
  useSettings.getState().update({ motionPreference: 'reduced', onboarded: true, haptics: true });
  useUI.setState({ panel: null, params: {}, stack: [], quickAddOpen: false, decorating: false, toasts: [] });
  useUILocal.setState({ menuOpen: false, touchMode: false, editorDraft: null });
  useComfort.setState({ ...DEFAULT_COMFORT, notifiedDue: [] });
  useQuests.setState({ tasks: [], goals: [], completions: [] });
  inputState.blocked = false;
  inputState.move.x = 0;
  inputState.move.y = 0;
});

afterEach(() => {
  cleanup();
  setFrozenTime(null);
  useQuests.setState(initialQuests, true);
  useProgress.setState(initialProgress, true);
  useVillagers.setState(initialVillagers, true);
  __resetUIForTests();
  __resetLaunchForTests();
  __resetInstallForTests();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.hand;
});

describe('joystick response curve', () => {
  it('has a radial dead zone of about 11 % and reaches full speed at the rim', () => {
    expect(STICK_DEAD_ZONE).toBeGreaterThanOrEqual(0.1);
    expect(STICK_DEAD_ZONE).toBeLessThanOrEqual(0.12);
    expect(shapeStick(0.05, 0.05)).toEqual({ x: 0, y: 0, run: false });
    expect(shapeStick(STICK_DEAD_ZONE, 0).x).toBe(0);
    expect(shapeStick(1, 0).x).toBeCloseTo(1);
    expect(shapeStick(3, 0).x).toBeCloseTo(1); // never more than full
  });

  it('is eased (gentle near the centre), monotonic, and keeps the direction', () => {
    let prev = 0;
    for (let m = 0.12; m <= 1.0001; m += 0.04) {
      const out = shapeStick(m, 0).x;
      expect(out).toBeGreaterThanOrEqual(prev);
      expect(out).toBeLessThanOrEqual(m); // below the linear response everywhere
      prev = out;
    }
    const d = shapeStick(0.3, -0.4);
    expect(Math.atan2(d.y, d.x)).toBeCloseTo(Math.atan2(-0.4, 0.3));
    expect(shapeStick(0.5, 0).run).toBe(false);
    expect(shapeStick(0.95, 0).run).toBe(true);
  });
});

describe('floating joystick', () => {
  it('zone is the lower corner on the stick side, mirrored when left-handed', () => {
    expect(inStickZone(60, 600, 360, 740)).toBe(true);
    expect(inStickZone(60, 200, 360, 740)).toBe(false); // upper part of the screen
    expect(inStickZone(300, 600, 360, 740)).toBe(false); // the dock's side
    expect(inStickZone(300, 600, 360, 740, true)).toBe(true);
    expect(inStickZone(60, 600, 360, 740, true)).toBe(false);
  });

  function world(): HTMLCanvasElement {
    const host = document.createElement('div');
    host.id = 'game-canvas';
    const canvas = document.createElement('canvas');
    host.appendChild(canvas);
    document.body.appendChild(host);
    return canvas;
  }
  const touch = (id: number, x: number, y: number) => ({ pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true });

  it('grabbing the resting stick drives movement with the dead zone', () => {
    useUILocal.setState({ touchMode: true });
    render(<Joystick />);
    const stick = screen.getByTestId('joystick');
    fireEvent.pointerDown(stick, touch(1, 80, 600));
    fireEvent.pointerMove(window, touch(1, 83, 600)); // 3 px of 46: inside the dead zone
    expect(inputState.move.x).toBe(0);
    fireEvent.pointerMove(window, touch(1, 80 + 46, 600));
    expect(inputState.move.x).toBeCloseTo(1);
    expect(inputState.run).toBe(true);
    fireEvent.pointerMove(window, touch(1, 80, 600 - 23)); // half tilt up
    expect(inputState.move.y).toBeGreaterThan(0.2);
    expect(inputState.move.y).toBeLessThan(0.5);
    // Another finger lifting does not release it; its own finger does.
    fireEvent.pointerUp(window, touch(7, 0, 0));
    expect(inputState.move.y).toBeGreaterThan(0);
    fireEvent.pointerUp(window, touch(1, 80, 577));
    expect(inputState.move).toEqual({ x: 0, y: 0 });
  });

  it('a thumb landing on the world in the zone becomes the stick once it slides; a tap stays a tap', () => {
    useUILocal.setState({ touchMode: true });
    render(<Joystick />);
    const canvas = world();
    const cancels: number[] = [];
    const onCancel = (e: Event) => cancels.push((e as PointerEvent).pointerId);
    window.addEventListener('pointercancel', onCancel);
    try {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const x = w * 0.2;
      const y = h * 0.8;
      // A tap: down, a wobble under the slop, up. Nothing engages, nothing is cancelled.
      fireEvent.pointerDown(canvas, touch(3, x, y));
      fireEvent.pointerMove(window, touch(3, x + STICK_SLOP - 2, y));
      fireEvent.pointerUp(window, touch(3, x, y));
      expect(inputState.move.x).toBe(0);
      expect(cancels).toEqual([]);
      expect(screen.getByTestId('joystick').classList.contains('is-active')).toBe(false);

      // A slide: the stick engages centred where the thumb landed and takes the finger back from the camera.
      fireEvent.pointerDown(canvas, touch(4, x, y));
      fireEvent.pointerMove(window, touch(4, x + 46, y));
      expect(cancels).toEqual([4]);
      expect(inputState.move.x).toBeCloseTo(1);
      expect(screen.getByTestId('joystick').classList.contains('is-active')).toBe(true);
      fireEvent.pointerUp(window, touch(4, x + 46, y));
      expect(inputState.move.x).toBe(0);

      // Outside the zone the world keeps the touch.
      fireEvent.pointerDown(canvas, touch(5, w * 0.8, y));
      fireEvent.pointerMove(window, touch(5, w * 0.8 + 40, y));
      expect(inputState.move.x).toBe(0);
      fireEvent.pointerUp(window, touch(5, 0, 0));

      // A second finger before the slide means a pinch: the stick stands down.
      fireEvent.pointerDown(canvas, touch(6, x, y));
      fireEvent.pointerDown(canvas, touch(7, x + 80, y - 40));
      fireEvent.pointerMove(window, touch(6, x + 40, y));
      expect(inputState.move.x).toBe(0);
      expect(cancels).toEqual([4]);
    } finally {
      window.removeEventListener('pointercancel', onCancel);
      canvas.parentElement?.remove();
    }
  });

  it('left-handed toggle in Settings is persisted state and mirrors the layout attribute', () => {
    initUI();
    render(<SettingsPanel />);
    const sw = screen.getByTestId('settings-left-handed');
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(useComfort.getState().leftHanded).toBe(true);
    expect(document.documentElement.dataset.hand).toBe('left');
    expect(screen.getByTestId('settings-left-handed').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('settings-left-handed'));
    expect(document.documentElement.dataset.hand).toBeUndefined();
    expect(sanitizeComfort({ leftHanded: true, notifiedDue: 'x', lastOpenDay: 'nope' })).toMatchObject({ leftHanded: true, notifiedDue: [], lastOpenDay: null });
  });
});

describe('light haptics', () => {
  it('ticks on add, complete and zoom, and stays silent when vibration is off', async () => {
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { vibrate }));
    // Juice drops light taps that arrive within a few ms of each other: space the test's taps out.
    let clock = 10_000;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => (clock += 1000));
    initUI();
    const task = makeTask();
    // Nothing before the first tap (browsers block and log vibration then, e.g. while a save loads).
    __setGestureSeenForTests(false);
    bus.emit('task:added', { task });
    expect(vibrate).not.toHaveBeenCalled();
    __setGestureSeenForTests(true);
    bus.emit('task:added', { task });
    expect(vibrate).toHaveBeenCalledTimes(1);
    const { useWorld } = await import('../world');
    useWorld.setState({ zoomLevel: useWorld.getState().zoomLevel === 0 ? 1 : 0 });
    expect(vibrate).toHaveBeenCalledTimes(2);
    useSettings.getState().update({ haptics: false });
    bus.emit('task:added', { task });
    expect(vibrate).toHaveBeenCalledTimes(2);
    nowSpy.mockRestore();
  });
});

describe('streak wording (kind, never a warning)', () => {
  const today = todayKey();
  const d = (n: number) => addDays(today, n);
  const never = /lose|lost|miss|danger|warning|hurry|at risk|don't|expire/i;

  it('covers a new player, a running streak, a counted day, grace protection and a fresh start', () => {
    const fresh = streakLine(deriveStreak([], today), today);
    expect(fresh.mood).toBe('new');

    const going = streakLine(deriveStreak([d(-3), d(-2), d(-1)], today), today);
    expect(going.mood).toBe('going');
    expect(going.text).toContain('3-day streak');
    expect(going.graceProtecting).toBe(false);

    const counted = streakLine(deriveStreak([d(-1), d(0)], today), today);
    expect(counted.mood).toBe('counted');

    const grace = streakLine(deriveStreak([d(-4), d(-3), d(-2)], today), today);
    expect(grace.mood).toBe('grace');
    expect(grace.graceProtecting).toBe(true);
    expect(grace.text).toMatch(/grace day is looking after your 3-day streak/);

    const restart = streakLine(deriveStreak([d(-9), d(-8)], today), today);
    expect(restart.mood).toBe('fresh');
    expect(restart.text).toMatch(/fresh start/i);

    for (const l of [fresh, going, counted, grace, restart]) expect(l.text).not.toMatch(never);
  });
});

describe('ready-to-claim summary', () => {
  it('prefers a new island, then a Star Blossom, then a generic label', () => {
    expect(claimSummary([])).toBeNull();
    const island = claimSummary([node({}), node({ id: 'island:blossom-key', kind: 'island', label: 'Blossom Key' })]);
    expect(island).toMatchObject({ kind: 'island', label: 'New island ready!', short: 'Island!', count: 2 });
    expect(island?.aria).toContain('Blossom Key');
    expect(claimSummary([node({ id: 'blossom:2', label: 'Star Blossom 2' })])).toMatchObject({ kind: 'blossom', label: 'Star Blossom ready!' });
    expect(claimSummary([node({})])).toMatchObject({ kind: 'generic', label: 'Unlock ready!' });
    expect(claimSummary([node({}), node({ id: 'feature:y' })])?.label).toBe('2 unlocks ready!');
    expect(claimNames([node({ label: 'A' }), node({ label: 'B' }), node({ label: 'C' })])).toBe('A, B and 1 more');
  });

  it('HUD chip shows when something is claimable and opens the Star Tree', () => {
    const all = getUnlockTree().map((n) => n.id);
    useProgress.setState({ stars: 0, claimedUnlocks: all });
    const { container } = render(<ClaimChip />);
    expect(container.querySelector('[data-testid="hud-claim"]')).toBeNull();
    const island = getUnlockTree().find((n) => n.kind === 'island' && n.starCost > 0)!;
    act(() => useProgress.setState({ stars: island.starCost, claimedUnlocks: all.filter((id) => id !== island.id) }));
    const chip = screen.getByTestId('hud-claim');
    expect(chip.tagName).toBe('BUTTON');
    expect(chip.getAttribute('aria-label')).toMatch(/Open the Star Tree/);
    expect(chip.getAttribute('data-kind')).toBe('island');
    fireEvent.click(chip);
    expect(useUI.getState().panel).toBe('starTree');
  });
});

describe('welcome-back card', () => {
  const today = todayKey();

  it('is owed only on the first open of a new day, never on a new save or during onboarding', () => {
    initUI();
    // Brand-new save.
    bus.emit('save:loaded', { fresh: true });
    expect(useComfort.getState().lastOpenDay).toBe(today);
    expect(welcomeOwed(useComfort.getState(), today)).toBe(false);
    // Same day again (a reload).
    bus.emit('save:loaded', { fresh: false });
    expect(welcomeOwed(useComfort.getState(), today)).toBe(false);
    // Next day.
    useComfort.setState({ lastOpenDay: addDays(today, -1) });
    bus.emit('save:loaded', { fresh: false });
    expect(welcomeOwed(useComfort.getState(), today)).toBe(true);
    // Put away: stays away across "reloads" that day.
    dismissWelcome(today, false);
    bus.emit('save:loaded', { fresh: false });
    expect(welcomeOwed(useComfort.getState(), today)).toBe(false);

    // Returning mid-onboarding: no card, and none later that day.
    useComfort.setState({ ...DEFAULT_COMFORT, lastOpenDay: addDays(today, -1) });
    useSettings.getState().update({ onboarded: false });
    bus.emit('save:loaded', { fresh: false });
    expect(welcomeOwed(useComfort.getState(), today)).toBe(false);
    expect(useComfort.getState().lastOpenDay).toBe(today);

    // Midnight while playing (page visible the whole time): no interruption.
    useSettings.getState().update({ onboarded: true });
    useComfort.setState({ ...DEFAULT_COMFORT, lastOpenDay: addDays(today, -1) });
    bus.emit('day:changed', { dayKey: today });
    expect(welcomeOwed(useComfort.getState(), today)).toBe(false);
  });

  it('shows Today, the streak, bonus quests and claimables, with buttons to each panel', () => {
    const tasks = [1, 2, 3, 4].map((i) => makeTask({ title: `Quest ${i}`, dueDate: today }));
    useQuests.setState({ tasks, streak: deriveStreak([addDays(today, -3), addDays(today, -2)], today) });
    const quest = (p: Partial<VillagerQuest>): VillagerQuest => ({
      id: 'q1',
      templateId: 't',
      villagerId: 'nobody',
      kind: 'completeCount',
      title: 'Finish 3 tasks today',
      description: '',
      target: 3,
      progress: 1,
      params: {},
      reward: { coins: 10, stars: 0, xp: 0, items: [] },
      offeredDay: today,
      expiresDay: today,
      status: 'active',
      countedCompletionIds: [],
      ...p
    });
    useVillagers.setState({ quests: [quest({}), quest({ id: 'q2', title: 'Done one', status: 'complete', progress: 3 })] });
    useProgress.setState({ stars: 10_000 });
    useComfort.setState({ welcomeFor: today, lastOpenDay: today });
    render(<WelcomeBack />);

    const card = screen.getByTestId('welcome-back');
    expect(card.getAttribute('aria-modal')).toBe('false');
    expect(document.querySelector('.ti-backdrop')).toBeNull(); // nothing blocks the world or the + button
    expect(screen.getByTestId('welcome-today').textContent).toContain('4 quests on Today');
    expect(screen.getByTestId('welcome-today').textContent).toContain('Quest 3');
    expect(screen.getByTestId('welcome-today').textContent).toContain('and 1 more');
    expect(screen.getByTestId('welcome-streak').getAttribute('data-mood')).toBe('grace');
    expect(screen.getByTestId('welcome-bonus').textContent).toContain('Finish 3 tasks today (1/3)');
    expect(screen.getByTestId('welcome-claims').textContent).toContain('Star Tree');
    expect(screen.getByTestId('welcome-claims').textContent).toContain('1 bonus quest reward');
    expect(screen.queryByTestId('welcome-backup')).toBeNull();

    fireEvent.click(screen.getByTestId('welcome-open-startree'));
    expect(useUI.getState().panel).toBe('starTree');
    expect(useComfort.getState().welcomeSeen).toBe(today);
    expect(screen.queryByTestId('welcome-back')).toBeNull();
  });

  it('a tap outside (e.g. on +) puts it away for the day; Escape and the close button too', () => {
    useComfort.setState({ welcomeFor: today, lastOpenDay: today });
    render(
      <>
        <WelcomeBack />
        <button data-testid="outside">+</button>
      </>
    );
    expect(screen.getByTestId('welcome-today').textContent).toContain('Your list is clear');
    fireEvent.pointerDown(screen.getByTestId('welcome-streak'));
    expect(screen.getByTestId('welcome-back')).toBeTruthy();
    fireEvent.pointerDown(screen.getByTestId('outside'));
    expect(screen.queryByTestId('welcome-back')).toBeNull();
    expect(useComfort.getState().welcomeSeen).toBe(today);

    act(() => useComfort.setState({ welcomeSeen: null }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('welcome-back')).toBeNull();

    act(() => useComfort.setState({ welcomeSeen: null }));
    fireEvent.click(screen.getByTestId('welcome-close'));
    expect(screen.queryByTestId('welcome-back')).toBeNull();
  });

  it('waits behind an open sheet (launch shortcut) and hides during onboarding', () => {
    useComfort.setState({ welcomeFor: today, lastOpenDay: today });
    useUI.setState({ quickAddOpen: true });
    render(<WelcomeBack />);
    expect(screen.queryByTestId('welcome-back')).toBeNull();
    act(() => useUI.setState({ quickAddOpen: false }));
    expect(screen.getByTestId('welcome-back')).toBeTruthy(); // still owed: it was never seen
    // Now it has been seen: opening something by keyboard counts as put away.
    act(() => useUI.setState({ quickAddOpen: true }));
    expect(useComfort.getState().welcomeSeen).toBe(today);

    act(() => {
      useComfort.setState({ welcomeSeen: null });
      useUI.setState({ quickAddOpen: false });
      useSettings.getState().update({ onboarded: false });
    });
    expect(screen.queryByTestId('welcome-back')).toBeNull();
  });
});

describe('backup nudge', () => {
  const today = todayKey();

  it('counts days of play only with real content, and is due after 14 of them', () => {
    expect(hasRealContent({ tasks: [1, 2], completions: [], goals: [] })).toBe(false);
    expect(hasRealContent({ tasks: [1, 2, 3, 4, 5], completions: [], goals: [] })).toBe(true);
    useComfort.setState({ lastOpenDay: addDays(today, -1) });
    expect(noteDayOpened(today, { owed: true, realContent: false })).toEqual({ lastOpenDay: today, welcomeFor: today });
    expect(useComfort.getState().playDaysSinceBackup).toBe(0);
    expect(noteDayOpened(today, { owed: true, realContent: true })).toEqual({}); // same day: counted once
    useComfort.setState({ lastOpenDay: addDays(today, -1), playDaysSinceBackup: BACKUP_NUDGE_DAYS - 1 });
    noteDayOpened(today, { owed: true, realContent: true });
    expect(backupNudgeDue(useComfort.getState(), true)).toBe(true);
    expect(backupNudgeDue(useComfort.getState(), false)).toBe(false);
  });

  it('shows in the welcome card, and "Not now" or closing the card starts the 14 days over', () => {
    const tasks = [1, 2, 3, 4, 5].map(() => makeTask());
    useQuests.setState({ tasks });
    useComfort.setState({ welcomeFor: today, lastOpenDay: today, playDaysSinceBackup: BACKUP_NUDGE_DAYS });
    render(<WelcomeBack />);
    expect(screen.getByTestId('welcome-backup').textContent).toMatch(/up to you/i);
    fireEvent.click(screen.getByTestId('welcome-backup-later'));
    expect(screen.queryByTestId('welcome-backup')).toBeNull();
    expect(useComfort.getState().playDaysSinceBackup).toBe(0);
    expect(screen.getByTestId('welcome-back')).toBeTruthy();

    act(() => useComfort.setState({ playDaysSinceBackup: BACKUP_NUDGE_DAYS + 3, welcomeSeen: null }));
    cleanup();
    render(<WelcomeBack />);
    expect(screen.getByTestId('welcome-backup')).toBeTruthy();
    fireEvent.click(screen.getByTestId('welcome-close'));
    expect(useComfort.getState().playDaysSinceBackup).toBe(0);
  });

  it('Settings shows when a backup was last exported', () => {
    expect(lastExportText(null, 1000)).toMatch(/No backup exported/);
    expect(lastExportText(1000, 1000 + 3 * 86_400_000)).toBe('Backup exported 3 days ago.');
    expect(greeting(8)).toBe('Good morning!');
    expect(greeting(2)).toBe('Welcome back!');
  });
});

describe('launch intents', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('parses shortcuts and shared text, and strips only its own keys', () => {
    expect(parseLaunchIntent('')).toBeNull();
    expect(parseLaunchIntent('?e2e')).toBeNull();
    expect(parseLaunchIntent('?add=1')).toEqual({ kind: 'add', text: '' });
    expect(parseLaunchIntent('?quests=1')).toEqual({ kind: 'quests' });
    expect(parseLaunchIntent('?title=Hi&text=Buy%20oat%20milk')).toEqual({ kind: 'add', text: 'Buy oat milk' });
    expect(sharedTextToTitle('A page', null, 'https://example.org/x')).toBe('A page');
    expect(sharedTextToTitle('A page', 'https://example.org/x', null)).toBe('A page');
    expect(sharedTextToTitle(null, null, 'https://example.org/x')).toBe('https://example.org/x');
    expect(sharedTextToTitle(null, '  two\n lines ', null)).toBe('two lines');
    expect(sharedTextToTitle(null, 'x'.repeat(300), null).length).toBe(120);
    expect(stripLaunchParams('?e2e&add=1')).toBe('?e2e');
    expect(stripLaunchParams('?quests=1')).toBe('');
    expect(stripLaunchParams('?text=a&keep=b')).toBe('?keep=b');
  });

  it('?add=1 opens quick-add and cleans the URL; ?quests=1 opens the quest log', () => {
    window.history.replaceState(null, '', '/?e2e&add=1');
    expect(runLaunchIntent()).toEqual({ kind: 'add', text: '' });
    expect(useUI.getState().quickAddOpen).toBe(true);
    expect(window.location.search).toBe('?e2e');
    expect(runLaunchIntent()).toBeNull(); // once

    useUI.setState({ quickAddOpen: false });
    window.history.replaceState(null, '', '/?quests=1');
    runLaunchIntent();
    expect(useUI.getState().panel).toBe('questLog');
    expect(window.location.search).toBe('');
  });

  it('shared text arrives as a prefilled quick-add that adds in one more tap', async () => {
    const addTask = vi.fn((draft: { title: string }) => makeTask({ title: draft.title }));
    useQuests.setState({ addTask } as never);
    render(<QuickAddSheet />);
    window.history.replaceState(null, '', '/?title=&text=Call%20the%20dentist&url=');
    act(() => {
      runLaunchIntent();
    });
    await waitFor(() => expect((screen.getByTestId('quickadd-input') as HTMLInputElement).value).toBe('Call the dentist'));
    fireEvent.click(screen.getByTestId('quickadd-submit'));
    expect(addTask.mock.calls[0]![0]).toMatchObject({ title: 'Call the dentist' });
  });

  it('text shared while quick-add is already open replaces the title, once', () => {
    render(<QuickAddSheet />);
    const field = () => (screen.getByTestId('quickadd-input') as HTMLInputElement).value;
    act(() => useUI.getState().setQuickAdd(true));
    fireEvent.change(screen.getByTestId('quickadd-input'), { target: { value: 'half typ' } });
    act(() => performLaunchIntent({ kind: 'add', text: 'Buy stamps' }));
    expect(field()).toBe('Buy stamps');
    expect(useUILocal.getState().quickAddDraft).toBeNull();
    act(() => useUI.getState().setQuickAdd(false));
    act(() => useUI.getState().setQuickAdd(true));
    expect(field()).toBe('');
  });

  it('during onboarding shortcuts are ignored but shared text is kept until onboarding is done', () => {
    vi.useFakeTimers();
    try {
      useSettings.getState().update({ onboarded: false });
      window.history.replaceState(null, '', '/?add=1');
      runLaunchIntent();
      expect(useUI.getState().quickAddOpen).toBe(false);
      window.history.replaceState(null, '', '/?text=Later');
      runLaunchIntent();
      expect(useUI.getState().quickAddOpen).toBe(false);
      useSettings.getState().update({ onboarded: true });
      vi.advanceTimersByTime(10);
      expect(useUI.getState().quickAddOpen).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('reminders', () => {
  const today = todayKey();

  it('finds quests whose time has arrived today, once each', () => {
    expect(dueMinutes('09:30')).toBe(570);
    expect(dueMinutes('9:30')).toBeNull();
    expect(dueMinutes(undefined)).toBeNull();
    const a = makeTask({ title: 'A', dueDate: today, dueTime: '14:00' });
    const b = makeTask({ title: 'B', dueDate: today, dueTime: '15:00' });
    const done = makeTask({ dueDate: today, dueTime: '14:00', status: 'done' });
    const other = makeTask({ dueDate: addDays(today, 1), dueTime: '14:00' });
    const noTime = makeTask({ dueDate: today });
    const all = [a, b, done, other, noTime];
    expect(dueReminders(all, today, 13 * 60 + 59, [])).toEqual([]);
    const at2 = dueReminders(all, today, 14 * 60, []);
    expect(at2.map((r) => r.title)).toEqual(['A']);
    expect(dueReminders(all, today, 14 * 60 + 5, [at2[0]!.key])).toEqual([]);
    expect(dueReminders(all, today, 15 * 60 + 59, []).map((r) => r.title)).toEqual(['B']); // A's hour has passed
  });

  it('words everything as an invitation', () => {
    const never = /overdue|late|missed|must|now!|hurry|don't forget/i;
    const one = dueMessage([{ key: 'k', taskId: 't', title: 'Water plants', dueTime: '15:00' }]);
    expect(one.title).toBe("It's 3:00 pm");
    expect(one.body).toContain('whenever you are');
    const many = dueMessage([
      { key: 'a', taskId: 'a', title: 'A', dueTime: '09:00' },
      { key: 'b', taskId: 'b', title: 'B', dueTime: '09:00' },
      { key: 'c', taskId: 'c', title: 'C', dueTime: '09:00' }
    ]);
    expect(many.body).toContain('and 1 more');
    expect(morningMessage(0, 0)).toBeNull();
    const morning = morningMessage(2, 1);
    expect(morning?.body).toContain('2 quests on Today and 1 reward ready to claim');
    for (const m of [one, many, morning!]) expect(`${m.title} ${m.body}`).not.toMatch(never);
    expect(isMorning(8)).toBe(true);
    expect(isMorning(13)).toBe(false);
    expect(reminderNote('unsupported', true, false)).toMatch(/Home Screen/);
    expect(reminderNote('granted', false, false)).toBe('');
  });

  it('badge shows the open Today count and clears at zero; missing APIs are harmless', () => {
    expect(() => setAppBadge(3)).not.toThrow(); // jsdom has no Badging API
    const setBadge = vi.fn(() => Promise.resolve());
    const clearBadge = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { setAppBadge: setBadge, clearAppBadge: clearBadge }));
    useQuests.setState({ tasks: [makeTask({ dueDate: today }), makeTask({ dueDate: today }), makeTask()] });
    syncBadge();
    expect(setBadge).toHaveBeenLastCalledWith(2);
    useQuests.setState({ tasks: [makeTask()] });
    syncBadge();
    expect(clearBadge).toHaveBeenCalledTimes(1);
  });

  it('does nothing without opt-in or permission, and never throws where Notification is missing', () => {
    freezeAt(14, 1);
    useQuests.setState({ tasks: [makeTask({ title: 'Tea', dueDate: today, dueTime: '14:00' })] });
    useComfort.setState({ notifications: true });
    expect(() => {
      checkDueTimes();
      checkMorning();
    }).not.toThrow();
    expect(useUI.getState().toasts).toEqual([]);
    expect(useComfort.getState().notifiedDue).toEqual([]);
  });

  it('with opt-in: a toast while the game is on screen, once; a notification in the morning, once', () => {
    const shown: { title: string; body?: string }[] = [];
    class FakeNotification {
      static permission = 'granted';
      static requestPermission = () => Promise.resolve('granted');
      onclick: (() => void) | null = null;
      constructor(title: string, opts?: { body?: string }) {
        shown.push({ title, body: opts?.body });
      }
      close() {}
    }
    vi.stubGlobal('Notification', FakeNotification);
    useComfort.setState({ notifications: true });
    freezeAt(14, 1);
    useQuests.setState({ tasks: [makeTask({ title: 'Tea', dueDate: today, dueTime: '14:00' })] });
    render(<Toasts />);
    act(() => checkDueTimes());
    expect(useUI.getState().toasts).toHaveLength(1);
    expect(useUI.getState().toasts[0]!.text).toContain('“Tea” is ready whenever you are');
    act(() => checkDueTimes());
    expect(useUI.getState().toasts).toHaveLength(1);
    fireEvent.click(screen.getByTestId('toast-action'));
    expect(useUI.getState().panel).toBe('questLog');

    checkMorning(); // 2 pm: not morning
    expect(useComfort.getState().morningNotifiedDay).toBeNull();
    freezeAt(8);
    checkMorning();
    checkMorning();
    expect(useComfort.getState().morningNotifiedDay).toBe(today);
  });

  it('Settings toggle asks for permission only when tapped, and explains the limit', async () => {
    const request = vi.fn(() => {
      FakeNotification.permission = 'granted';
      return Promise.resolve('granted');
    });
    class FakeNotification {
      static permission = 'default';
      static requestPermission = request;
    }
    vi.stubGlobal('Notification', FakeNotification);
    render(<SettingsPanel />);
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByTestId('settings-notifications-note').textContent).toMatch(/fully closed, nothing can be sent/);
    const sw = screen.getByTestId('settings-notifications');
    expect(sw.getAttribute('aria-checked')).toBe('false');
    await act(async () => {
      fireEvent.click(sw);
      await Promise.resolve();
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(useComfort.getState().notifications).toBe(true);
    expect(screen.getByTestId('settings-notifications').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('settings-notifications'));
    expect(useComfort.getState().notifications).toBe(false);
  });
});

describe('install help', () => {
  it('offers the captured prompt, and nothing once installed', async () => {
    expect(installState()).toBe('manual');
    render(<SettingsPanel />);
    expect(screen.getByTestId('settings-install-manual')).toBeTruthy();
    const prompt = vi.fn(() => Promise.resolve());
    const ev = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) });
    act(() => {
      window.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
    expect(installState()).toBe('prompt');
    await act(async () => {
      fireEvent.click(screen.getByTestId('settings-install'));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(installState()).toBe('installed');
    expect(screen.queryByTestId('settings-install')).toBeNull();
    expect(screen.queryByText('Install')).toBeNull();
  });

  it('shows Share → Add to Home Screen steps on iPhone, and hides them in standalone mode', () => {
    const ua = { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' };
    vi.stubGlobal('navigator', Object.create(navigator, { userAgent: ua }));
    expect(installState()).toBe('ios');
    const { unmount } = render(<SettingsPanel />);
    expect(screen.getByTestId('settings-install-ios').textContent).toMatch(/Share.*Add to Home Screen/s);
    unmount();
    vi.stubGlobal('navigator', Object.create(navigator, { userAgent: ua, standalone: { value: true } }));
    expect(installState()).toBe('installed');
    render(<SettingsPanel />);
    expect(screen.queryByTestId('settings-install-ios')).toBeNull();
  });
});
