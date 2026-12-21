/** A quest-log task row: big round checkbox, title, info chips, inline subtasks. */
import { useEffect, useRef, useState } from 'react';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import { relativeDayLabel } from '../core/time';
import type { Task } from '../core/types';
import { useUI } from '../core/ui-store';
import { describeRecurrence, isOverdue, useQuests } from '../quests';
import { CATEGORY_LABEL, SIZE_LABEL } from './hooks';
import { CATEGORY_ICON, Icon } from './icons';

const CHECK_ANIM_MS = 420;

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
  const mounted = useRef(true);
  const goal = useQuests((s) => (task.goalId ? s.goals.find((g) => g.id === task.goalId) : undefined));
  const openPanel = useUI((s) => s.openPanel);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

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
          onClick={() => openPanel('taskEditor', { taskId: task.id })}
          title={`Edit “${task.title}”`}
        >
          <span className="ql-row__title">
            <span className="sr-only">Edit: </span>
            {task.pinned && <Icon name="pin" size={15} className="ql-row__pin" title="Pinned" />}
            {task.title}
          </span>
          <span className="ql-row__chips">
            <span className={`ql-chip ql-chip--size ql-chip--size-${task.size}`} title={SIZE_LABEL[task.size]}>
              <span className="sr-only">Size </span>
              {task.size}
            </span>
            {task.dueDate && (
              <span className={`ql-chip${overdue ? ' ql-chip--overdue' : ''}`}>
                <Icon name={overdue ? 'clock' : 'calendar'} size={14} />
                {overdue ? 'Ready when you are' : relativeDayLabel(task.dueDate, today)}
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
