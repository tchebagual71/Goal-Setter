/** A quest-log task row: the stamp checkbox, title, quiet info tags, swipe actions, inline subtasks. */
import { memo, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import type { Task } from '../core/types';
import { useUI } from '../core/ui-store';
import { pressFeel, releaseFeel } from '../juice';
import { describeRecurrence, dueLabel, hasNextOccurrence, isOverdue, isPinnedToday, snoozePatch, useQuests, type SnoozeAction } from '../quests';
import { CATEGORY_LABEL, SIZE_LABEL } from './hooks';
import { CATEGORY_ICON, Icon, type IconName } from './icons';
import { animate, EASE_IN, EASE_OUT, SPRING_SOFT, swipeAction, swipeIntent, swipeOffset } from './motion';
import { useRowDrag } from './reorder';
import { useUIPrefs } from './store';
import { tick } from './touchFeel';

/**
 * From tap to the task being done: the stamp lands and the tick draws (first ~180 ms), the title is struck
 * through, the row leaves (the rest). Then the list closes up (FLIP, see motion.ts).
 */
const CHECK_ANIM_MS = 420;
/** Touch-and-hold time that opens a row's quick menu. */
export const LONG_PRESS_MS = 500;
/** Finger travel (px) that turns a hold into a scroll. */
const LONG_PRESS_SLOP = 10;

/** Shared tracker so a task being checked off can't be double-completed from two places. */
const completing = new Set<string>();

/**
 * Complete a task with a short check animation first (instant with reduced motion).
 * `onStart` lets the caller play its own leaving animation.
 */
export function completeWithFlourish(taskId: string, onStart?: () => void): void {
  if (completing.has(taskId)) return;
  completing.add(taskId);
  onStart?.();
  const run = () => {
    completing.delete(taskId);
    const t = useQuests.getState().tasks.find((x) => x.id === taskId);
    if (t && t.status === 'open') useQuests.getState().completeTask(taskId);
  };
  if (getSettings().reducedMotion) run();
  else setTimeout(run, CHECK_ANIM_MS);
}

export function isCompleting(taskId: string): boolean {
  return completing.has(taskId);
}

interface CheckboxProps {
  checked: boolean;
  label: string;
  onCheck: () => void;
  testId?: string;
  big?: boolean;
  disabled?: boolean;
  /** The task this box completes: exposed as `data-task-id` so reward effects can start from the right box. */
  taskId?: string;
}

/**
 * The stamp: the round checkbox used everywhere a task can be checked off. Pressing sinks it, checking inks it:
 * the tick is drawn as a stroke and a ring of ink spreads from the edge.
 * Hook for effects: `[data-fx="task-check"][data-task-id]`.
 */
export function TaskCheckbox({ checked, label, onCheck, testId, big, disabled, taskId }: CheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      data-fx="task-check"
      data-task-id={taskId}
      disabled={disabled}
      className={`ui-check${checked ? ' is-checked' : ''}${big ? ' ui-check--big' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        if (!checked) onCheck();
      }}
    >
      <span className="ui-check__burst" aria-hidden="true" />
      <span className="ui-check__ring" aria-hidden="true">
        <svg className="ui-check__tick" width={big ? 34 : 22} height={big ? 34 : 22} viewBox="0 0 24 24" focusable="false">
          <path d="M5.5 12.6l4.4 4.4L18.5 7.6" pathLength={1} />
        </svg>
      </span>
    </button>
  );
}

export interface TaskRowProps {
  task: Task;
  today: string;
  /** Position in a manually ordered list (All tab): shows the grip, and Move up / down in the menu. */
  reorderIndex?: number;
  /** With `reorderIndex`: how many rows the list has. */
  reorderCount?: number;
  /** Hide the goal chip (e.g. when listed inside its goal). */
  hideGoal?: boolean;
}

interface SwipeState {
  id: number;
  x: number;
  y: number;
  width: number;
  active: boolean;
  armed: 'done' | 'later' | null;
}

function TaskRowImpl({ task, today, reorderIndex, reorderCount = 0, hideGoal }: TaskRowProps) {
  const [leaving, setLeaving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const mounted = useRef(true);
  const moreRef = useRef<HTMLButtonElement>(null);
  const rowRef = useRef<HTMLLIElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const swipe = useRef<SwipeState | null>(null);
  /** Set when a long-press or a swipe handled the touch, so the click that ends it doesn't also open the editor. */
  const swallowClick = useRef(false);
  // A string, so the row only re-renders when the goal's name changes.
  const goalTitle = useQuests((s) => (task.goalId ? (s.goals.find((g) => g.id === task.goalId)?.title ?? null) : null));
  const openPanel = useUI((s) => s.openPanel);

  const cancelPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelPress();
    };
  }, []);

  const openMenu = () => {
    bus.emit('ui:sfx', { name: 'pop' });
    setMenuOpen(true);
  };
  const closeMenu = (refocus: boolean) => {
    setMenuOpen(false);
    if (refocus) moreRef.current?.focus({ preventScroll: true });
  };

  const onPressStart = (e: ReactPointerEvent) => {
    // A new touch starts clean (a long-press is not always followed by a click to swallow).
    swallowClick.current = false;
    if (e.pointerType === 'mouse' || menuOpen) return;
    cancelPress();
    press.current = {
      x: e.clientX,
      y: e.clientY,
      timer: setTimeout(() => {
        press.current = null;
        if (!mounted.current || swipe.current?.active) return;
        swallowClick.current = true;
        openMenu();
      }, LONG_PRESS_MS)
    };
  };
  const onPressMove = (e: ReactPointerEvent) => {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > LONG_PRESS_SLOP) cancelPress();
  };

  const overdue = task.status === 'open' && isOverdue(task, today);
  const subDone = task.subtasks.filter((s) => s.done).length;
  const subTotal = task.subtasks.length;
  const done = task.status === 'done';

  const check = () => {
    completeWithFlourish(task.id, () => {
      bus.emit('ui:sfx', { name: 'complete' });
      if (mounted.current) setLeaving(true);
    });
  };

  /* ---- swipe: right finishes the task, left moves it to tomorrow (touch and pen; the checkbox and the
     "more" menu do the same for everyone else) ---- */
  const setSwipeLook = (dx: number, armed: SwipeState['armed']) => {
    const row = rowRef.current;
    const card = cardRef.current;
    if (!row || !card) return;
    card.style.transform = dx === 0 ? '' : `translateX(${dx}px)`;
    if (dx === 0) delete row.dataset.swipe;
    else row.dataset.swipe = dx > 0 ? 'done' : 'later';
    if (armed) row.dataset.armed = armed;
    else delete row.dataset.armed;
  };
  const springBack = (from: number) => {
    setSwipeLook(0, null);
    if (from !== 0) animate(cardRef.current, [{ transform: `translateX(${from}px)` }, { transform: 'translateX(0)' }], { duration: 280, easing: SPRING_SOFT });
  };
  const onSwipeDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' || !e.isPrimary || done || leaving || menuOpen) return;
    // The reorder and subtask controls are not places to start a swipe from.
    if (e.target instanceof Element && e.target.closest('.ql-reorder, .ql-subs, .ql-menu')) return;
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, width: e.currentTarget.offsetWidth, active: false, armed: null };
  };
  const onSwipeMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    if (!s.active) {
      const intent = swipeIntent(dx, e.clientY - s.y);
      if (intent === 'scroll') swipe.current = null;
      if (intent !== 'swipe') return;
      s.active = true;
      swallowClick.current = true;
      cancelPress();
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        /* the pointer is already gone: the gesture just ends without capture */
      }
    }
    const armed = swipeAction(dx, s.width);
    if (armed !== s.armed) {
      s.armed = armed;
      if (armed) tick();
    }
    setSwipeLook(swipeOffset(dx, s.width), armed);
  };
  const onSwipeEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    swipe.current = null;
    if (!s.active) return;
    const dx = swipeOffset(e.clientX - s.x, s.width);
    const action = e.type === 'pointercancel' ? null : s.armed;
    if (!action) {
      springBack(dx);
      return;
    }
    // The gesture has been found: the hint about it can go.
    useUIPrefs.getState().dismissHint('swipe-rows');
    const card = cardRef.current;
    if (action === 'done') {
      // The same press feel as the checkbox, and the place the reward bursts from (the box is about to leave).
      const box = card?.querySelector<HTMLElement>('[data-fx="task-check"]');
      if (box) {
        pressFeel(box);
        releaseFeel(false);
      }
    }
    const out = action === 'done' ? s.width + 24 : -s.width - 24;
    if (card) card.style.transform = `translateX(${out}px)`;
    const slide = animate(card, [{ transform: `translateX(${dx}px)` }, { transform: `translateX(${out}px)` }], { duration: 170, easing: EASE_IN });
    if (action === 'done') {
      completeWithFlourish(task.id, () => bus.emit('ui:sfx', { name: 'complete' }));
      return;
    }
    const finish = () => {
      bus.emit('ui:sfx', { name: 'toggle' });
      snoozeTask(task, 'tomorrow', today);
      // Still listed (All, Upcoming…): the row comes back into place with its new date.
      if (mounted.current) {
        setSwipeLook(0, null);
        animate(cardRef.current, [{ transform: 'translateX(-28px)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 240, easing: EASE_OUT });
      }
    };
    if (slide) slide.onfinish = finish;
    else finish();
  };

  // A row that stays listed once done (inside its goal) settles back into place, and an undo finds it at rest.
  useEffect(() => {
    if (!done) return;
    setLeaving(false);
    setSwipeLook(0, null);
  }, [done]);

  const canReorder = reorderIndex !== undefined;
  const [placeText, setPlaceText] = useState('');
  /** Move by this many places in the manual order (the drag, the arrow keys and the menu all end up here). */
  const moveBy = (by: number) => {
    if (reorderIndex === undefined) return;
    const to = Math.max(0, Math.min(reorderCount - 1, reorderIndex + by));
    if (to === reorderIndex) return;
    bus.emit('ui:sfx', { name: 'tap' });
    const focused = document.activeElement;
    useQuests.getState().reorderTask(task.id, to);
    setPlaceText(`Moved to place ${to + 1} of ${reorderCount}`);
    // Moving the row's element can drop keyboard focus: give it back, and keep the row in view.
    requestAnimationFrame(() => {
      if (!mounted.current || !(focused instanceof HTMLElement) || !rowRef.current?.contains(focused)) return;
      if (document.activeElement !== focused) focused.focus({ preventScroll: true });
      rowRef.current.scrollIntoView?.({ block: 'nearest' });
    });
  };
  const grip = useRowDrag(rowRef, moveBy);

  return (
    <li
      ref={rowRef}
      className={`ql-row${leaving ? ' ql-row--leaving' : ''}${overdue ? ' ql-row--overdue' : ''}${done ? ' ql-row--done' : ''}`}
      data-testid="task-row"
      data-task-id={task.id}
      data-flip-id={task.id}
      onBlur={(e) => {
        // Keyboard focus moved on to another row or control: fold the menu away.
        if (menuOpen && e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) setMenuOpen(false);
      }}
    >
      {!done && (
        <div className="ql-row__under" aria-hidden="true">
          <span className="ql-row__act ql-row__act--done">
            <Icon name="check" size={22} />
            Done
          </span>
          <span className="ql-row__act ql-row__act--later">
            Tomorrow
            <Icon name="sun" size={22} />
          </span>
        </div>
      )}
      <div ref={cardRef} className="ql-row__card" onPointerDown={onSwipeDown} onPointerMove={onSwipeMove} onPointerUp={onSwipeEnd} onPointerCancel={onSwipeEnd}>
        <div className="ql-row__main">
          <TaskCheckbox
            checked={done || leaving}
            label={done ? `${task.title} (done)` : `Complete “${task.title}”`}
            onCheck={check}
            testId="task-check"
            taskId={task.id}
            disabled={done}
          />
          <button
            type="button"
            className="ql-row__body"
            onClick={() => {
              if (swallowClick.current) {
                swallowClick.current = false;
                return;
              }
              openPanel('taskEditor', { taskId: task.id });
            }}
            title={`Edit “${task.title}”`}
            {...(done
              ? {}
              : {
                  onPointerDown: onPressStart,
                  onPointerMove: onPressMove,
                  onPointerUp: cancelPress,
                  onPointerCancel: cancelPress,
                  onPointerLeave: cancelPress,
                  // Long-press (Android) and right-click raise a context menu: show ours instead.
                  onContextMenu: (e) => {
                    e.preventDefault();
                    cancelPress();
                    if (!menuOpen && !swipe.current?.active) {
                      swallowClick.current = (e.nativeEvent as Partial<PointerEvent>).pointerType === 'touch';
                      openMenu();
                    }
                  }
                })}
          >
            <span className="ql-row__title">
              <span className="sr-only">Edit: </span>
              {!done && isPinnedToday(task, today) && <Icon name="pin" size={15} className="ql-row__pin" title={task.pinned ? 'Pinned' : 'Pinned for today'} />}
              <span className="ql-row__name">{task.title}</span>
            </span>
            <span className="ql-row__chips">
              <span className={`ql-chip ql-chip--size ql-chip--size-${task.size}`} title={SIZE_LABEL[task.size]}>
                <span className="sr-only">Size </span>
                {task.size}
              </span>
              {task.dueDate && (
                <span className={`ql-chip${overdue ? ' ql-chip--overdue' : ' ql-chip--due'}`} data-testid="task-due">
                  <Icon name={overdue ? 'clock' : 'calendar'} size={14} />
                  {overdue ? 'Ready when you are' : dueLabel(task.dueDate, task.dueTime, today)}
                </span>
              )}
              <span className="ql-chip ql-chip--cat" style={{ ['--cat' as string]: `var(--cat-${task.category})` }}>
                <Icon name={CATEGORY_ICON[task.category]} size={14} />
                <span className="ql-chip__word">{CATEGORY_LABEL[task.category]}</span>
              </span>
              {task.recurrence && (
                <span className="ql-chip">
                  <Icon name="repeat" size={14} />
                  {describeRecurrence(task.recurrence)}
                </span>
              )}
              {goalTitle && !hideGoal && (
                <span className="ql-chip ql-chip--goal">
                  <Icon name="flag" size={14} />
                  <span className="sr-only">Goal: </span>
                  {goalTitle}
                </span>
              )}
            </span>
          </button>
          {subTotal > 0 && (
            <button type="button" className="ql-subtoggle" aria-expanded={expanded} title={`${expanded ? 'Hide' : 'Show'} subtasks`} onClick={() => setExpanded((x) => !x)}>
              <Icon name="subtasks" size={16} />
              <span className="sr-only">Subtasks: </span>
              {subDone}/{subTotal}
              <span className="sr-only"> done</span>
            </button>
          )}
          {!done && (
            <button
              ref={moreRef}
              type="button"
              className="ql-more"
              data-testid="task-more"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`More options for “${task.title}”`}
              title="Snooze, pin or edit"
              onClick={() => (menuOpen ? closeMenu(false) : openMenu())}
            >
              <Icon name="more" size={20} />
            </button>
          )}
          {canReorder && (
            <button
              type="button"
              className="ql-reorder"
              data-testid="task-grip"
              aria-label={`Reorder “${task.title}”, place ${reorderIndex + 1} of ${reorderCount}`}
              aria-keyshortcuts="ArrowUp ArrowDown"
              title="Drag to reorder (or use the arrow keys)"
              {...grip.handlers}
              onClick={() => {
                if (grip.dragged.current) grip.dragged.current = false;
                else if (!menuOpen) openMenu();
              }}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                e.preventDefault();
                moveBy(e.key === 'ArrowUp' ? -1 : 1);
              }}
            >
              <Icon name="grip" size={20} />
            </button>
          )}
        </div>
        {menuOpen && !done && <TaskRowMenu task={task} today={today} onClose={closeMenu} moveBy={canReorder ? moveBy : undefined} atTop={reorderIndex === 0} atBottom={reorderIndex === reorderCount - 1} />}
        {canReorder && (
          <span className="sr-only" role="status">
            {placeText}
          </span>
        )}
        {expanded && subTotal > 0 && (
          <ul className="ql-subs" aria-label={`Subtasks of ${task.title}`}>
            {task.subtasks.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={s.done}
                  className={`ql-sub${s.done ? ' is-done' : ''}`}
                  disabled={done}
                  onClick={() => {
                    bus.emit('ui:sfx', { name: 'toggle' });
                    useQuests.getState().toggleSubtask(task.id, s.id);
                  }}
                >
                  <span className="ql-sub__box" aria-hidden="true">
                    {s.done && <Icon name="check" size={14} />}
                  </span>
                  <span>{s.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/** Memoized: a row re-renders when its own task (or its place in a manual order) changes, not when the list does. */
export const TaskRow = memo(TaskRowImpl);

type MenuItemId = 'today' | 'tomorrow' | 'nextweek' | 'clear' | 'skip' | 'up' | 'down' | 'edit';

/** What a quick scheduling move did, in a few friendly words (shown in a toast with "Put back"). */
const MOVED_COPY: Record<SnoozeAction, string> = {
  pinToday: 'is pinned for today',
  unpinToday: 'is off today’s list',
  tomorrow: 'moved to tomorrow',
  nextWeek: 'moved to next week',
  clearDate: 'has no date now. Anytime is fine'
};

/** Apply a quick scheduling move and offer to put the task back exactly as it was. */
export function snoozeTask(task: Task, action: SnoozeAction, today: string): void {
  const before = { dueDate: task.dueDate, dueTime: task.dueTime ?? null, pinned: task.pinned, pinnedDay: task.pinnedDay ?? null };
  useQuests.getState().updateTask(task.id, snoozePatch(action, today));
  useUI.getState().toast({
    text: `“${task.title}” ${MOVED_COPY[action]}.`,
    tone: 'info',
    ttlMs: 5000,
    action: { label: 'Put back', run: () => useQuests.getState().updateTask(task.id, before) }
  });
}

/**
 * "Skip this time" on a recurring task: it moves to its next occurrence. Nothing is recorded, so there is no
 * reward and nothing happens to the streak; the toast offers to put it back exactly as it was.
 */
export function skipTask(task: Task, today: string): boolean {
  const before = useQuests.getState().skipOccurrence(task.id);
  if (!before) return false;
  const next = useQuests.getState().tasks.find((t) => t.id === task.id);
  const when = next?.dueDate ? dueLabel(next.dueDate, next.dueTime, today) : '';
  useUI.getState().toast({
    text: `Skipped “${task.title}” this time.${when ? ` Next: ${when}.` : ''}`,
    tone: 'info',
    ttlMs: 5000,
    action: { label: 'Put back', run: () => useQuests.getState().restoreTask(before) }
  });
  return true;
}

/**
 * The quick menu under a task row: pin for today, snooze, clear the date, skip an occurrence, or open the editor.
 * Arrow keys / Home / End move between items, Escape closes it and returns focus to the "more" button.
 */
interface TaskRowMenuProps {
  task: Task;
  today: string;
  onClose: (refocus: boolean) => void;
  /** Manual order: adds Move up / Move down. The menu stays open, so a quest can go up several places in a row. */
  moveBy?: (by: number) => void;
  atTop?: boolean;
  atBottom?: boolean;
}

function TaskRowMenu({ task, today, onClose, moveBy, atTop, atBottom }: TaskRowMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const pinnedToday = isPinnedToday(task, today);
  const hasDate = task.dueDate !== null || task.pinnedDay === today;

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true });
    ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  const move = (action: SnoozeAction) => {
    bus.emit('ui:sfx', { name: 'toggle' });
    snoozeTask(task, action, today);
    onClose(true);
  };

  const items: { id: MenuItemId; label: string; hint: string; icon: IconName; disabled?: boolean; run: () => void }[] = [
    pinnedToday
      ? { id: 'today', label: 'Not today', hint: 'Unpin from today', icon: 'pin', run: () => move('unpinToday') }
      : { id: 'today', label: 'Today', hint: 'Pin for today', icon: 'pin', run: () => move('pinToday') },
    { id: 'tomorrow', label: 'Tomorrow', hint: 'Move to tomorrow', icon: 'sun', run: () => move('tomorrow') },
    { id: 'nextweek', label: 'Next week', hint: 'Move to next week', icon: 'calendar', run: () => move('nextWeek') },
    { id: 'clear', label: 'Clear date', hint: 'Remove the date', icon: 'close', disabled: !hasDate, run: () => move('clearDate') },
    ...(task.recurrence && hasNextOccurrence(task, today)
      ? [
          {
            id: 'skip' as const,
            label: 'Skip',
            hint: 'Skip this time, on to the next one for',
            icon: 'repeat' as const,
            run: () => {
              bus.emit('ui:sfx', { name: 'toggle' });
              skipTask(task, today);
              onClose(true);
            }
          }
        ]
      : []),
    ...(moveBy
      ? [
          { id: 'up' as const, label: 'Move up', hint: 'Move up one place:', icon: 'up' as const, disabled: atTop, run: () => moveBy(-1) },
          { id: 'down' as const, label: 'Move down', hint: 'Move down one place:', icon: 'down' as const, disabled: atBottom, run: () => moveBy(1) }
        ]
      : []),
    {
      id: 'edit',
      label: 'Edit',
      hint: 'Open the editor',
      icon: 'edit',
      run: () => {
        onClose(false);
        useUI.getState().openPanel('taskEditor', { taskId: task.id });
      }
    }
  ];

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const btns = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])];
    const i = btns.indexOf(document.activeElement as HTMLElement);
    let n = -1;
    if (e.key === 'Escape') {
      // Close only the menu; the panel underneath stays open.
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      onClose(true);
      return;
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % btns.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + btns.length) % btns.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = btns.length - 1;
    if (n < 0) return;
    e.preventDefault();
    btns[n]?.focus();
  };

  return (
    <div ref={ref} className="ql-menu" role="menu" aria-label={`Options for “${task.title}”`} data-testid="task-menu" onKeyDown={onKeyDown}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          role="menuitem"
          className="ql-menu__item"
          data-testid={`task-menu-${it.id}`}
          title={it.hint}
          aria-label={`${it.label}: ${it.hint.toLowerCase()} “${task.title}”`}
          disabled={it.disabled}
          onClick={it.run}
        >
          <Icon name={it.icon} size={16} />
          {it.label}
        </button>
      ))}
    </div>
  );
}
