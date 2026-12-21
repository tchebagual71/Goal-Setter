/** A quest-log task row: big round checkbox, title, info chips, inline subtasks. */
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import type { Task } from '../core/types';
import { useUI } from '../core/ui-store';
import { describeRecurrence, dueLabel, hasNextOccurrence, isOverdue, isPinnedToday, snoozePatch, useQuests, type SnoozeAction } from '../quests';
import { CATEGORY_LABEL, SIZE_LABEL } from './hooks';
import { CATEGORY_ICON, Icon, type IconName } from './icons';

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
}

/** The chunky round checkbox used everywhere a task can be checked off. */
export function TaskCheckbox({ checked, label, onCheck, testId, big, disabled }: CheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      className={`ui-check${checked ? ' is-checked' : ''}${big ? ' ui-check--big' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        if (!checked) onCheck();
      }}
    >
      <span className="ui-check__ring" aria-hidden="true">
        <Icon name="check" size={big ? 30 : 22} />
      </span>
    </button>
  );
}

export interface TaskRowProps {
  task: Task;
  today: string;
  /** Show manual reorder controls (All tab). */
  reorder?: { canUp: boolean; canDown: boolean; onUp: () => void; onDown: () => void };
  /** Hide the goal chip (e.g. when listed inside its goal). */
  hideGoal?: boolean;
}

export function TaskRow({ task, today, reorder, hideGoal }: TaskRowProps) {
  const [leaving, setLeaving] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const mounted = useRef(true);
  const moreRef = useRef<HTMLButtonElement>(null);
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  /** Set when a long-press opened the menu, so the click that ends the press doesn't also open the editor. */
  const swallowClick = useRef(false);
  const goal = useQuests((s) => (task.goalId ? s.goals.find((g) => g.id === task.goalId) : undefined));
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
        if (!mounted.current) return;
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

  return (
    <li
      className={`ql-row${leaving ? ' ql-row--leaving' : ''}${overdue ? ' ql-row--overdue' : ''}${done ? ' ql-row--done' : ''}`}
      data-testid="task-row"
      data-task-id={task.id}
      onBlur={(e) => {
        // Keyboard focus moved on to another row or control: fold the menu away.
        if (menuOpen && e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) setMenuOpen(false);
      }}
    >
      <div className="ql-row__main">
        <TaskCheckbox
          checked={done || leaving}
          label={done ? `${task.title} (done)` : `Complete “${task.title}”`}
          onCheck={check}
          testId="task-check"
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
                  if (!menuOpen) {
                    swallowClick.current = (e.nativeEvent as Partial<PointerEvent>).pointerType === 'touch';
                    openMenu();
                  }
                }
              })}
        >
          <span className="ql-row__title">
            <span className="sr-only">Edit: </span>
            {!done && isPinnedToday(task, today) && <Icon name="pin" size={15} className="ql-row__pin" title={task.pinned ? 'Pinned' : 'Pinned for today'} />}
            {task.title}
          </span>
          <span className="ql-row__chips">
            <span className={`ql-chip ql-chip--size ql-chip--size-${task.size}`} title={SIZE_LABEL[task.size]}>
              <span className="sr-only">Size </span>
              {task.size}
            </span>
            {task.dueDate && (
              <span className={`ql-chip${overdue ? ' ql-chip--overdue' : ''}`} data-testid="task-due">
                <Icon name={overdue ? 'clock' : 'calendar'} size={14} />
                {overdue ? 'Ready when you are' : dueLabel(task.dueDate, task.dueTime, today)}
              </span>
            )}
            <span className="ql-chip ql-chip--cat" style={{ ['--cat' as string]: `var(--cat-${task.category})` }}>
              <span className="ql-dot" aria-hidden="true" />
              <Icon name={CATEGORY_ICON[task.category]} size={14} />
              {CATEGORY_LABEL[task.category]}
            </span>
            {task.recurrence && (
              <span className="ql-chip">
                <Icon name="repeat" size={14} />
                {describeRecurrence(task.recurrence)}
              </span>
            )}
            {goal && !hideGoal && (
              <span className="ql-chip ql-chip--goal">
                <Icon name="flag" size={14} />
                <span className="sr-only">Goal: </span>
                {goal.title}
              </span>
            )}
          </span>
        </button>
        {subTotal > 0 && (
          <button
            type="button"
            className="ql-subtoggle"
            aria-expanded={expanded}
            title={`${expanded ? 'Hide' : 'Show'} subtasks`}
            onClick={() => setExpanded((x) => !x)}
          >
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
        {reorder && (
          <span className="ql-reorder">
            <button type="button" className="ql-reorder__btn" aria-label={`Move “${task.title}” up`} disabled={!reorder.canUp} onClick={reorder.onUp}>
              <Icon name="up" size={16} />
            </button>
            <button type="button" className="ql-reorder__btn" aria-label={`Move “${task.title}” down`} disabled={!reorder.canDown} onClick={reorder.onDown}>
              <Icon name="down" size={16} />
            </button>
          </span>
        )}
      </div>
      {menuOpen && !done && <TaskRowMenu task={task} today={today} onClose={closeMenu} />}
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
    </li>
  );
}

type MenuItemId = 'today' | 'tomorrow' | 'nextweek' | 'clear' | 'skip' | 'edit';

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
function TaskRowMenu({ task, today, onClose }: { task: Task; today: string; onClose: (refocus: boolean) => void }) {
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
