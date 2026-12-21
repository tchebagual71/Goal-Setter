/** UI bus listeners and keyboard shortcuts. */
import { bus } from '../core/events';
import { inputState } from '../core/input';
import { getSettings } from '../core/settings';
import { useUI } from '../core/ui-store';
import { isGoalReady, useQuests } from '../quests';
import { useWorld } from '../world';
import { useUILocal, useUIPrefs } from './store';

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
  useUI.getState().toast({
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
      const id = toast({
        text: `Nice! ${parts.join(', ')}`,
        tone: 'reward',
        // Dismissed by expireUndoToast (kept alive while a celebration covers it); this is only a safety net.
        ttlMs: 10 * 60_000,
        action: { label: 'Undo', run: () => useQuests.getState().uncompleteTask(task.id) }
      });
      const prev = undoToastFor.get(task.id);
      if (prev) useUI.getState().dismissToast(prev);
      undoToastFor.set(task.id, id);
      later(() => expireUndoToast(id), UNDO_TOAST_MS);
      announceReadyGoal(task.goalId);
    }),
    bus.on('task:deleted', ({ task }) => dropUndoToast(task.id)),
    bus.on('celebration:start', () => {
      celebrating = true;
    }),
    bus.on('celebration:end', onCelebrationEnd),
    bus.on('task:uncompleted', ({ task }) => {
      dropUndoToast(task.id);
      toast({ text: `Undone. “${task.title}” is back in your quest log.`, tone: 'info', ttlMs: 2500 });
    }),
    bus.on('unlock:available', ({ node }) => {
      toast({
        text: `New unlock ready in the Star Tree: ${node.label}!`,
        tone: 'success',
        ttlMs: 5000,
        action: { label: 'Open', run: () => useUI.getState().openPanel('starTree') }
      });
    }),
    bus.on('save:imported', () => {
      toast({ text: 'Save loaded. Your island is just as you left it!', tone: 'success' });
    }),
    bus.on('save:reset', () => {
      useUILocal.getState().setMenu(false);
      useUI.getState().closeAll();
      toast({ text: 'A fresh start! Your old island is kept as a backup.', tone: 'info' });
    })
  );

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown);
    offs.push(() => window.removeEventListener('keydown', onKeyDown));
  }
}

/** Test helper: detach listeners so initUI can run again. */
export function __resetUIForTests(): void {
  for (const off of offs.splice(0)) off();
  for (const t of undoTimers) clearTimeout(t);
  undoTimers.clear();
  deferredUndo.clear();
  undoToastFor.clear();
  celebrating = false;
  initialized = false;
}
