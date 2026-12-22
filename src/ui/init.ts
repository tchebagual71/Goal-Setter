/** UI bus listeners and keyboard shortcuts. */
import { bus } from '../core/events';
import { inputState } from '../core/input';
import { isAppActive, onAppPause, onAppResume } from '../core/platform';
import { getSettings } from '../core/settings';
import { todayKey } from '../core/time';
import { useUI } from '../core/ui-store';
import { availableUnlocks, useProgress } from '../progression';
import { isGoalReady, isHabit, isUnpaidRepeat, STAR_TASKS_PER_DAY, useQuests } from '../quests';
import { useWorld } from '../world';
import { useComfort } from './comfort';
import { startNotices, stopNotices } from './notices';
import { startReminders, stopReminders } from './reminders';
import { useUILocal, useUIPrefs } from './store';
import { tick } from './touchFeel';
import { hasRealContent, noteDayOpened } from './welcome';

const UNDO_TOAST_MS = 6000;
/** How long an undo toast stays once a celebration that covered it ends. */
const UNDO_AFTER_CELEBRATION_MS = 4000;
let initialized = false;
const offs: (() => void)[] = [];

/*
 * The celebration overlay covers the screen (and the toasts under it). An undo toast must not silently time
 * out behind it, so undo toasts are dismissed by us: after UNDO_TOAST_MS, or — if a celebration is still
 * showing — a little while after the last celebration card closes.
 */
let celebrating = false;
const deferredUndo = new Set<string>();
/** taskId → its undo toast, so the toast goes away once the task was undone or deleted elsewhere. */
const undoToastFor = new Map<string, string>();
const undoTimers = new Set<ReturnType<typeof setTimeout>>();

function later(fn: () => void, ms: number): void {
  const t = setTimeout(() => {
    undoTimers.delete(t);
    fn();
  }, ms);
  undoTimers.add(t);
}

function expireUndoToast(id: string): void {
  if (!useUI.getState().toasts.some((t) => t.id === id)) {
    for (const [k, v] of undoToastFor) if (v === id) undoToastFor.delete(k);
    return;
  }
  if (celebrating) deferredUndo.add(id);
  else useUI.getState().dismissToast(id);
}

function dropUndoToast(taskId: string): void {
  const id = undoToastFor.get(taskId);
  if (!id) return;
  undoToastFor.delete(taskId);
  deferredUndo.delete(id);
  useUI.getState().dismissToast(id);
}

function onCelebrationEnd(): void {
  celebrating = false;
  // The controller emits end(old) and start(next) back to back; only act once the queue is really empty.
  queueMicrotask(() => {
    if (celebrating || deferredUndo.size === 0) return;
    const ids = [...deferredUndo];
    deferredUndo.clear();
    later(() => ids.forEach((id) => useUI.getState().dismissToast(id)), UNDO_AFTER_CELEBRATION_MS);
  });
}

/** True while the goals list is on screen (the ready goal shows its own "build it" button there). */
function goalsVisible(): boolean {
  const panel = useUI.getState().panel;
  return panel === 'goals' || (panel === 'questLog' && useUIPrefs.getState().questLogTab === 'goals');
}

/**
 * The last step of a goal was just finished: goals never complete by themselves, so point the player at
 * the "build it" confirmation (unless they are already looking at it).
 */
function announceReadyGoal(goalId: string | null): void {
  if (!goalId || goalsVisible()) return;
  const qs = useQuests.getState();
  if (!isGoalReady(qs, goalId)) return;
  const goal = qs.goals.find((g) => g.id === goalId);
  if (!goal) return;
  dropReadyToast(goalId);
  const id = useUI.getState().toast({
    notice: true,
    text: `Every step of “${goal.title}” is done. Ready to build?`,
    tone: 'success',
    ttlMs: 9000,
    action: {
      label: 'Open',
      run: () => {
        useUIPrefs.getState().setPrefs({ questLogTab: 'goals' });
        useUI.getState().openPanel('questLog');
      }
    }
  });
  readyToastFor.set(goalId, id);
}

/** goalId → its "ready to build" toast: it may have waited for a celebration, so it goes once it is not true. */
const readyToastFor = new Map<string, string>();
function dropReadyToast(goalId: string): void {
  const id = readyToastFor.get(goalId);
  if (id) useUI.getState().dismissToast(id);
  readyToastFor.delete(goalId);
}

/* One toast speaks for every unlock that became ready while it is waiting or showing. */
let unlockToast: string | null = null;
let unlockNews: { id: string; label: string }[] = [];

function unlockText(): string {
  const [first] = unlockNews;
  return unlockNews.length === 1 && first ? `New unlock ready in the Star Tree: ${first.label}!` : `${unlockNews.length} new unlocks ready in the Star Tree`;
}

function announceUnlock(node: { id: string; label: string }): void {
  const ui = useUI.getState();
  const open = unlockToast !== null && [...ui.toasts, ...ui.heldToasts].some((t) => t.id === unlockToast);
  if (!open) unlockNews = [];
  unlockNews = [...unlockNews.filter((n) => n.id !== node.id), { id: node.id, label: node.label }];
  if (open && unlockToast) {
    ui.updateToast(unlockToast, { text: unlockText() });
    return;
  }
  unlockToast = ui.toast({
    text: unlockText(),
    tone: 'success',
    notice: true,
    ttlMs: 5000,
    action: { label: 'Open', run: () => useUI.getState().openPanel('starTree') }
  });
}

/** An unlock was claimed, or an undo took its stars back: the toast must not promise it any more. */
function recheckUnlocks(): void {
  if (!unlockToast) return;
  const ready = new Set(availableUnlocks().map((n) => n.id));
  const left = unlockNews.filter((n) => ready.has(n.id));
  if (left.length === unlockNews.length) return;
  unlockNews = left;
  if (left.length > 0) useUI.getState().updateToast(unlockToast, { text: unlockText() });
  else {
    useUI.getState().dismissToast(unlockToast);
    unlockToast = null;
  }
}

function isEditable(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (inputState.typing || isEditable(document.activeElement)) return;
  const ui = useUI.getState();
  const local = useUILocal.getState();
  const free = !ui.panel && !ui.quickAddOpen && !local.menuOpen && !ui.decorating && getSettings().onboarded;
  if (!free) return;
  if (e.key === 'n' || e.key === 'N' || e.key === '+') {
    e.preventDefault();
    bus.emit('ui:sfx', { name: 'pop' });
    ui.setQuickAdd(true);
  } else if (e.key === 'q' || e.key === 'Q') {
    e.preventDefault();
    ui.openPanel('questLog');
  } else if (e.key === 'm' || e.key === 'M') {
    e.preventDefault();
    local.setMenu(true);
  } else if ((e.key === 'z' || e.key === 'Z') && !e.repeat) {
    e.preventDefault();
    bus.emit('ui:sfx', { name: 'tap' });
    useWorld.getState().cycleZoom();
  }
}

/* ---------------- first open of a day ---------------- */

/** How recently the page must have come back to the front for a midnight rollover to count as "reopening". */
const RESUME_WINDOW_MS = 5000;
let lastHiddenAt = -Infinity;
let lastShownAt = -Infinity;

function noteShown(): void {
  lastShownAt = performance.now();
}
function noteHidden(): void {
  lastHiddenAt = performance.now();
}

/** The game was away (hidden now, or back only a moment ago after being hidden). */
function cameBackFromAway(): boolean {
  if (!isAppActive()) return true;
  return lastHiddenAt > -Infinity && performance.now() - lastShownAt < RESUME_WINDOW_MS;
}

/**
 * Note that the game is open today. A welcome-back card is owed on the first open of a new day, except on a
 * brand-new save, during onboarding, or when the day rolled over while the player was in the middle of playing.
 */
function markDayOpened(owed: boolean): void {
  noteDayOpened(todayKey(), { owed: owed && getSettings().onboarded, realContent: hasRealContent(useQuests.getState()) });
}

/** Mirror the controls for left-handed play (CSS reads the attribute; see `.ctl-*` rules in ui.css). */
function applyHand(leftHanded: boolean): void {
  if (typeof document === 'undefined') return;
  if (leftHanded) document.documentElement.dataset.hand = 'left';
  else delete document.documentElement.dataset.hand;
}

/** Attach UI listeners (idempotent). */
export function initUI(): void {
  if (initialized) return;
  initialized = true;
  const toast = (...args: Parameters<ReturnType<typeof useUI.getState>['toast']>) => useUI.getState().toast(...args);

  offs.push(
    bus.on('task:completed', ({ task, record }) => {
      const coins = record.reward.coins;
      const stars = record.reward.stars;
      const parts = [`+${coins} coins`];
      if (stars > 0) parts.push(`+${stars} ${stars === 1 ? 'star' : 'stars'}`);
      // Kind notes for the two gentle limits; never framed as something lost.
      const text = isUnpaidRepeat(record.reward)
        ? 'Done again, lovely! Repeating quests pay out once a day.'
        : record.reward.tasksToday === STAR_TASKS_PER_DAY + 1
          ? `That’s a big day! Stars rest after ${STAR_TASKS_PER_DAY}, coins keep coming. ${parts.join(', ')}`
          : `Nice! ${parts.join(', ')}`;
      const id = toast({
        text,
        tone: 'reward',
        // Dismissed by expireUndoToast (kept alive while a celebration covers it); this is only a safety net.
        ttlMs: 10 * 60_000,
        action: { label: 'Undo', run: () => useQuests.getState().uncompleteTask(task.id) }
      });
      const prev = undoToastFor.get(task.id);
      if (prev) useUI.getState().dismissToast(prev);
      undoToastFor.set(task.id, id);
      later(() => expireUndoToast(id), UNDO_TOAST_MS);
      // A habit can go on long after its goal became ready: only finishing a real step is news.
      if (!isHabit(task)) announceReadyGoal(task.goalId);
    }),
    bus.on('task:deleted', ({ task }) => dropUndoToast(task.id)),
    bus.on('celebration:start', () => {
      celebrating = true;
    }),
    bus.on('celebration:end', onCelebrationEnd),
    bus.on('task:uncompleted', ({ task }) => {
      dropUndoToast(task.id);
      if (task.goalId && !isGoalReady(useQuests.getState(), task.goalId)) dropReadyToast(task.goalId);
      toast({ text: `Undone. “${task.title}” is back in your quest log.`, tone: 'info', ttlMs: 2500 });
    }),
    bus.on('unlock:available', ({ node }) => announceUnlock(node)),
    // Claimed (a node, a Star Blossom) or taken back by an undo.
    useProgress.subscribe(() => {
      if (unlockToast) queueMicrotask(recheckUnlocks);
    }),
    bus.on('unlock:claimed', () => queueMicrotask(recheckUnlocks)),
    bus.on('goal:completed', ({ goal }) => dropReadyToast(goal.id)),
    bus.on('save:imported', () => {
      toast({ text: 'Save loaded. Your island is just as you left it!', tone: 'success' });
      markDayOpened(false);
    }),
    bus.on('save:reset', () => {
      useUILocal.getState().setMenu(false);
      useUI.getState().closeAll();
      toast({ text: 'A fresh start! Your old island is kept as a backup.', tone: 'info' });
      markDayOpened(false);
    }),
    bus.on('save:loaded', ({ fresh }) => markDayOpened(!fresh)),
    bus.on('day:changed', () => markDayOpened(cameBackFromAway())),

    // Light haptics for the small moments (the big ones belong to the celebration); see touchFeel.ts.
    bus.on('task:added', () => tick('select')),
    bus.on('task:completed', () => tick()),
    bus.on('subtask:toggled', () => tick()),
    useWorld.subscribe((s, prev) => {
      if (s.zoomLevel !== prev.zoomLevel) tick();
    }),

    useComfort.subscribe((s, prev) => {
      if (s.leftHanded !== prev.leftHanded) applyHand(s.leftHanded);
    })
  );
  applyHand(useComfort.getState().leftHanded);
  startNotices();
  startReminders();
  offs.push(stopReminders, stopNotices, onAppResume(noteShown), onAppPause(noteHidden));

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown);
    offs.push(() => {
      window.removeEventListener('keydown', onKeyDown);
    });
  }
}

/** Test helper: detach listeners so initUI can run again. */
export function __resetUIForTests(): void {
  for (const off of offs.splice(0)) off();
  for (const t of undoTimers) clearTimeout(t);
  undoTimers.clear();
  deferredUndo.clear();
  undoToastFor.clear();
  readyToastFor.clear();
  unlockToast = null;
  unlockNews = [];
  celebrating = false;
  initialized = false;
  lastHiddenAt = -Infinity;
  lastShownAt = -Infinity;
}
