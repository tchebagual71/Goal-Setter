/** Full task editor (new or existing task). */
import { useMemo, useState } from 'react';
import { bus } from '../core/events';
import { uid } from '../core/ids';
import { addDays, isValidDayKey, todayKey, weekdayOf } from '../core/time';
import { TASK_CATEGORIES, type Recurrence, type RecurrenceKind, type Task, type TaskCategory, type TaskSize } from '../core/types';
import { Button, CoinIcon, Panel, StarIcon } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { BASE_REWARD, cleanDueTime, DEFAULT_CATEGORY, hasNextOccurrence, useQuests } from '../quests';
import { CATEGORY_LABEL, SIZE_LABEL, WEEKDAY_LONG, WEEKDAY_SHORT } from './hooks';
import { CATEGORY_ICON, Icon } from './icons';
import { typingHandlers, useUILocal } from './store';
import { skipTask } from './TaskRow';
import { TypedDueChip, useTypedDue } from './TypedDue';

const MAX_TITLE = 120;
const MAX_NOTES = 2000;

type RecKind = 'none' | RecurrenceKind;
const REC_OPTIONS: { id: RecKind; label: string }[] = [
  { id: 'none', label: 'Never' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekdays', label: 'Weekdays' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' }
];
const UNIT: Record<Exclude<RecKind, 'none' | 'weekdays'>, [string, string]> = {
  daily: ['day', 'days'],
  weekly: ['week', 'weeks'],
  monthly: ['month', 'months']
};

interface SubDraft {
  id: string;
  title: string;
  done: boolean;
}

export interface EditorErrors {
  title?: string;
  dueDate?: string;
  dueTime?: string;
  until?: string;
  interval?: string;
  notes?: string;
}

/** Pure validation for the editor fields (exported for tests). */
export function validateEditor(v: { title: string; notes: string; dueDate: string; recKind: RecKind; interval: string; dueTime?: string; until?: string }): EditorErrors {
  const e: EditorErrors = {};
  const t = v.title.trim();
  if (!t) e.title = 'Every quest needs a name.';
  else if (t.length > MAX_TITLE) e.title = `Keep the name under ${MAX_TITLE} characters.`;
  if (v.notes.length > MAX_NOTES) e.notes = `Notes can be up to ${MAX_NOTES} characters.`;
  if (v.dueDate && !isValidDayKey(v.dueDate)) e.dueDate = 'That date doesn’t look right.';
  if (v.dueTime && !cleanDueTime(v.dueTime)) e.dueTime = 'That time doesn’t look right.';
  if (v.recKind !== 'none' && v.until) {
    if (!isValidDayKey(v.until)) e.until = 'That end date doesn’t look right.';
    else if (v.dueDate && isValidDayKey(v.dueDate) && v.until < v.dueDate) e.until = 'The end date is before the due date.';
  }
  if (v.recKind !== 'none' && v.recKind !== 'weekdays') {
    const n = Number(v.interval);
    if (!Number.isInteger(n) || n < 1 || n > 99) e.interval = 'Pick a number from 1 to 99.';
  }
  return e;
}

export function TaskEditorPanel() {
  const params = useUI((s) => s.params);
  const closePanel = useUI((s) => s.closePanel);
  const existing = useQuests((s) => (params.taskId ? s.tasks.find((t) => t.id === params.taskId) : undefined));
  const goals = useQuests((s) => s.goals);

  // Snapshot the initial values once (prefill from quick-add "More details" when creating).
  const [init] = useState(() => {
    const draft = useUILocal.getState().editorDraft;
    useUILocal.getState().setEditorDraft(null);
    return initialValues(existing, draft, params.goalId ?? null);
  });

  const [title, setTitle] = useState(init.title);
  const [notes, setNotes] = useState(init.notes);
  const [dueDateRaw, setDueDateRaw] = useState(init.dueDate);
  const [dueTimeRaw, setDueTimeRaw] = useState(init.dueTime);
  const [until, setUntil] = useState(init.until);
  const [category, setCategory] = useState<TaskCategory>(init.category);
  const [size, setSize] = useState<TaskSize>(init.size);
  const [recKind, setRecKind] = useState<RecKind>(init.recKind);
  const [interval, setIntervalStr] = useState(init.interval);
  const [days, setDays] = useState<number[]>(init.days);
  const [subs, setSubs] = useState<SubDraft[]>(init.subs);
  const [newSub, setNewSub] = useState('');
  const [goalId, setGoalId] = useState<string | null>(init.goalId);
  const [pinned, setPinned] = useState(init.pinned);
  const [pinnedDay, setPinnedDay] = useState<string | null>(init.pinnedDay);
  const [errors, setErrors] = useState<EditorErrors>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  // A date typed into the name is offered as a chip. For an existing quest only once the name was changed, so a
  // quest that is simply called "Pizza Friday" is never touched by opening and saving it.
  const typed = useTypedDue(title, !existing || title !== init.title);
  const dueDate = typed.parsed ? typed.parsed.dueDate : dueDateRaw;
  const dueTime = typed.parsed ? (typed.parsed.dueTime ?? dueTimeRaw) : dueTimeRaw;
  /** Picking a date or time by hand takes over from the typed chip (its words then stay in the name). */
  const setDueDate = (v: string) => {
    if (typed.parsed) {
      setDueTimeRaw(dueTime);
      typed.dismiss();
    }
    setDueDateRaw(v);
    if (!v) setDueTimeRaw('');
  };
  const setDueTime = (v: string) => {
    if (typed.parsed) typed.dismiss();
    setDueTimeRaw(v);
    // A time needs a day: default to today.
    setDueDateRaw(v && !dueDate ? todayKey() : dueDate);
  };

  const editing = !!params.taskId;
  const missing = editing && !existing;
  const activeGoals = useMemo(() => goals.filter((g) => g.status === 'active' || g.id === goalId), [goals, goalId]);
  const today = todayKey();
  const reward = BASE_REWARD[size];
  // Pins from an earlier day have lapsed, so they read as "off" and are cleared on save.
  const pinnedToday = pinnedDay === today;
  const alreadyToday = !!dueDate && dueDate <= today;

  const save = () => {
    const finalTitle = (typed.parsed ? typed.parsed.title : title).trim();
    const errs = validateEditor({ title: finalTitle, notes, dueDate, recKind, interval, dueTime, until });
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      bus.emit('ui:sfx', { name: 'error' });
      return;
    }
    const recurrence: Recurrence | null =
      recKind === 'none'
        ? null
        : recKind === 'weekdays'
          ? { kind: 'weekdays', interval: 1 }
          : {
              kind: recKind,
              interval: Number(interval),
              ...(recKind === 'weekly' && days.length > 0 ? { daysOfWeek: [...days].sort() } : {}),
              // Keep a monthly task pinned to its day (e.g. the 31st) while its due date is unchanged.
              ...(recKind === 'monthly' && existing?.recurrence?.dayOfMonth && existing.dueDate === (dueDate || null)
                ? { dayOfMonth: existing.recurrence.dayOfMonth }
                : {})
            };
    if (recurrence && until) recurrence.until = until;
    const time = dueDate ? (cleanDueTime(dueTime) ?? null) : null;
    const cleanSubs = subs.map((s) => ({ ...s, title: s.title.trim() })).filter((s) => s.title.length > 0);
    const q = useQuests.getState();
    if (existing) {
      q.updateTask(existing.id, {
        title: finalTitle,
        notes,
        dueDate: dueDate || null,
        dueTime: time,
        category,
        size,
        recurrence,
        subtasks: cleanSubs,
        goalId,
        pinned,
        pinnedDay: pinnedToday ? today : null
      });
    } else {
      q.addTask({
        title: finalTitle,
        notes,
        dueDate: dueDate || null,
        dueTime: time,
        category,
        size,
        recurrence,
        subtasks: cleanSubs.map((s) => ({ title: s.title, done: s.done })),
        goalId,
        pinned,
        ...(pinnedToday ? { pinnedDay: today } : {})
      });
    }
    if (existing) bus.emit('ui:sfx', { name: 'chime' });
    closePanel();
  };

  const remove = () => {
    if (!existing) return;
    useQuests.getState().deleteTask(existing.id);
    bus.emit('ui:sfx', { name: 'whoosh' });
    useUI.getState().toast({ text: `Removed “${existing.title}”.`, tone: 'info' });
    closePanel();
  };

  const addSub = () => {
    const t = newSub.trim();
    if (!t) return;
    setSubs((s) => [...s, { id: uid('st'), title: t, done: false }]);
    setNewSub('');
  };

  if (missing) {
    return (
      <Panel title="Quest not found" testId="task-editor">
        <p className="ti-empty">This task isn’t here anymore. It may have been deleted.</p>
      </Panel>
    );
  }

  const dueChips: { label: string; value: string }[] = [
    { label: 'Today', value: today },
    { label: 'Tomorrow', value: addDays(today, 1) },
    { label: 'Next week', value: addDays(today, 7) },
    { label: 'No date', value: '' }
  ];

  return (
    <Panel
      title={editing ? 'Edit quest' : 'New quest'}
      testId="task-editor"
      className="te-panel"
      footer={
        <>
          {existing &&
            (confirmDelete ? (
              <span className="te-confirm">
                <span className="te-confirm__q">Delete for good?</span>
                <Button variant="danger" small sfx={null} onClick={remove}>
                  Yes, delete
                </Button>
                <Button variant="secondary" small onClick={() => setConfirmDelete(false)}>
                  Keep
                </Button>
              </span>
            ) : (
              <Button variant="ghost" onClick={() => setConfirmDelete(true)} className="te-delete">
                <Icon name="trash" size={18} /> Delete
              </Button>
            ))}
          <Button data-testid="task-editor-save" sfx={null} onClick={save}>
            <Icon name="check" size={18} /> {editing ? 'Save' : 'Add quest'}
          </Button>
        </>
      }
    >
      <form
        className="te-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="ti-field">
          <label htmlFor="te-title">Name</label>
          <input
            id="te-title"
            data-testid="task-editor-title"
            data-autofocus
            className="ti-input"
            value={title}
            placeholder="e.g. Water the plants"
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={errors.title ? 'te-title-err' : undefined}
            onChange={(e) => setTitle(e.target.value)}
            {...typingHandlers}
          />
          {errors.title && (
            <span id="te-title-err" className="te-error" role="alert">
              {errors.title}
            </span>
          )}
          {typed.parsed && <TypedDueChip parsed={typed.parsed} testId="task-editor-typed-due" onRemove={typed.dismiss} />}
        </div>

        <div className="ti-field">
          <label htmlFor="te-notes">Notes</label>
          <textarea
            id="te-notes"
            className="ti-input"
            value={notes}
            placeholder="Anything helpful to remember"
            aria-invalid={errors.notes ? true : undefined}
            onChange={(e) => setNotes(e.target.value)}
            {...typingHandlers}
          />
          {errors.notes && (
            <span className="te-error" role="alert">
              {errors.notes}
            </span>
          )}
        </div>

        <fieldset className="te-fieldset">
          <legend className="ti-label">Due date</legend>
          <div className="te-chips">
            {dueChips.map((c) => (
              <button key={c.label} type="button" className="te-chip" aria-pressed={dueDate === c.value} onClick={() => setDueDate(c.value)}>
                {c.label}
              </button>
            ))}
          </div>
          <div className="te-when">
            <span className="te-when__field">
              <label htmlFor="te-due" className="te-when__label">
                Date
              </label>
              <input
                id="te-due"
                type="date"
                data-testid="task-editor-date"
                className="ti-input te-date"
                value={dueDate}
                aria-invalid={errors.dueDate ? true : undefined}
                onChange={(e) => setDueDate(e.target.value)}
                {...typingHandlers}
              />
            </span>
            <span className="te-when__field">
              <label htmlFor="te-time" className="te-when__label">
                Time <span className="te-when__opt">(optional)</span>
              </label>
              <span className="te-when__time">
                <input
                  id="te-time"
                  type="time"
                  data-testid="task-editor-time"
                  className="ti-input te-time"
                  value={dueTime}
                  aria-invalid={errors.dueTime ? true : undefined}
                  onChange={(e) => setDueTime(e.target.value)}
                  {...typingHandlers}
                />
                {dueTime && (
                  <button type="button" className="te-iconbtn" data-testid="task-editor-time-clear" aria-label="Remove the time" title="Remove the time" onClick={() => setDueTime('')}>
                    <Icon name="close" size={16} />
                  </button>
                )}
              </span>
            </span>
          </div>
          {errors.dueDate && (
            <span className="te-error" role="alert">
              {errors.dueDate}
            </span>
          )}
          {errors.dueTime && (
            <span className="te-error" role="alert">
              {errors.dueTime}
            </span>
          )}
        </fieldset>

        <fieldset className="te-fieldset">
          <legend className="ti-label">Category</legend>
          <div className="te-cats" role="radiogroup" aria-label="Category">
            {TASK_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={category === c}
                className="te-cat"
                style={{ ['--cat' as string]: `var(--cat-${c})` }}
                onClick={() => setCategory(c)}
              >
                <Icon name={CATEGORY_ICON[c]} size={20} />
                <span>{CATEGORY_LABEL[c]}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="te-fieldset">
          <legend className="ti-label">Size</legend>
          <div className="te-sizes" role="radiogroup" aria-label="Size">
            {(['S', 'M', 'L'] as TaskSize[]).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={size === s} className={`te-size qa-size--${s}`} onClick={() => setSize(s)}>
                <span className="te-size__letter">{s}</span>
                <span className="te-size__name">{SIZE_LABEL[s]}</span>
              </button>
            ))}
          </div>
          <p className="te-reward" aria-live="polite">
            Reward: <CoinIcon size={16} /> {reward.coins} coins · <StarIcon size={16} /> {reward.stars} {reward.stars === 1 ? 'star' : 'stars'} · {reward.xp} XP
            <span className="te-reward__hint"> plus bonuses</span>
          </p>
        </fieldset>

        <fieldset className="te-fieldset">
          <legend className="ti-label">Repeat</legend>
          <div className="te-chips" role="radiogroup" aria-label="Repeat">
            {REC_OPTIONS.map((o) => (
              <button key={o.id} type="button" role="radio" aria-checked={recKind === o.id} className="te-chip" onClick={() => setRecKind(o.id)}>
                {o.id !== 'none' && <Icon name="repeat" size={14} />}
                {o.label}
              </button>
            ))}
          </div>
          {recKind !== 'none' && recKind !== 'weekdays' && (
            <div className="te-every">
              <label htmlFor="te-interval">Every</label>
              <input
                id="te-interval"
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                className="ti-input te-interval"
                value={interval}
                aria-invalid={errors.interval ? true : undefined}
                onChange={(e) => setIntervalStr(e.target.value)}
                {...typingHandlers}
              />
              <span>{Number(interval) === 1 ? UNIT[recKind][0] : UNIT[recKind][1]}</span>
            </div>
          )}
          {errors.interval && (
            <span className="te-error" role="alert">
              {errors.interval}
            </span>
          )}
          {recKind === 'weekly' && (
            <div className="te-weekdays" role="group" aria-label="On these days">
              {WEEKDAY_SHORT.map((d, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={days.includes(i)}
                  aria-label={WEEKDAY_LONG[i]}
                  className="te-weekday"
                  onClick={() => setDays((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]))}
                >
                  {d}
                </button>
              ))}
              {days.length === 0 && <span className="te-hint">Same weekday as the due date{dueDate && isValidDayKey(dueDate) ? ` (${WEEKDAY_LONG[weekdayOf(dueDate)]})` : ''}</span>}
            </div>
          )}
          {recKind !== 'none' && (
            <div className="te-until">
              <label htmlFor="te-until">
                Ends <span className="te-when__opt">(optional)</span>
              </label>
              <span className="te-when__time">
                <input
                  id="te-until"
                  type="date"
                  data-testid="task-editor-until"
                  className="ti-input te-date"
                  value={until}
                  min={dueDate || today}
                  aria-invalid={errors.until ? true : undefined}
                  aria-describedby="te-until-hint"
                  onChange={(e) => setUntil(e.target.value)}
                  {...typingHandlers}
                />
                {until && (
                  <button type="button" className="te-iconbtn" aria-label="Remove the end date" title="Remove the end date" onClick={() => setUntil('')}>
                    <Icon name="close" size={16} />
                  </button>
                )}
              </span>
              <span id="te-until-hint" className="te-hint">
                {until ? 'Repeats up to and including this day.' : 'Repeats until you stop it.'}
              </span>
            </div>
          )}
          {errors.until && (
            <span className="te-error" role="alert">
              {errors.until}
            </span>
          )}
          {existing && existing.status === 'open' && existing.recurrence && hasNextOccurrence(existing, today) && (
            <Button
              variant="secondary"
              small
              sfx="toggle"
              data-testid="task-editor-skip"
              className="te-skip"
              onClick={() => {
                if (skipTask(existing, today)) closePanel();
              }}
            >
              <Icon name="repeat" size={16} /> Skip this time
            </Button>
          )}
        </fieldset>

        <fieldset className="te-fieldset">
          <legend className="ti-label">Steps</legend>
          {subs.length > 0 && (
            <ul className="te-subs">
              {subs.map((s, i) => (
                <li key={s.id} className="te-sub">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={s.done}
                    aria-label={`Step ${i + 1} done`}
                    className={`ql-sub__box te-sub__check${s.done ? ' is-done' : ''}`}
                    onClick={() => setSubs((cur) => cur.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
                  >
                    {s.done && <Icon name="check" size={14} />}
                  </button>
                  <label htmlFor={`te-sub-${s.id}`} className="sr-only">
                    Step {i + 1}
                  </label>
                  <input
                    id={`te-sub-${s.id}`}
                    className="ti-input te-sub__input"
                    value={s.title}
                    onChange={(e) => setSubs((cur) => cur.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))}
                    {...typingHandlers}
                  />
                  <button
                    type="button"
                    className="te-iconbtn"
                    aria-label={`Remove step ${i + 1}`}
                    onClick={() => setSubs((cur) => cur.filter((x) => x.id !== s.id))}
                  >
                    <Icon name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="te-addsub">
            <label htmlFor="te-newsub" className="sr-only">
              New step
            </label>
            <input
              id="te-newsub"
              className="ti-input"
              placeholder="Add a step…"
              value={newSub}
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSub();
                }
              }}
              {...typingHandlers}
            />
            <Button variant="secondary" onClick={addSub} disabled={!newSub.trim()} aria-label="Add step">
              <Icon name="plus" size={16} />
            </Button>
          </div>
        </fieldset>

        <div className="ti-field">
          <label htmlFor="te-goal">Part of a goal</label>
          <select id="te-goal" className="ti-input" value={goalId ?? ''} onChange={(e) => setGoalId(e.target.value || null)}>
            <option value="">No goal</option>
            {activeGoals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
          {goalId && recKind !== 'none' && !until && (
            <p className="te-hint" data-testid="task-editor-habit-hint">
              Repeats without an end, so the goal shows it as an ongoing habit. It won’t hold the goal back.
            </p>
          )}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={pinnedToday}
          aria-describedby="te-today-hint"
          data-testid="task-editor-pin-today"
          className={`te-switch${pinnedToday ? ' is-on' : ''}`}
          onClick={() => setPinnedDay(pinnedToday ? null : today)}
        >
          <span className="te-switch__track" aria-hidden="true">
            <span className="te-switch__thumb" />
          </span>
          <Icon name="sun" size={16} /> Do it today
        </button>
        <p id="te-today-hint" className="te-hint te-switch__hint">
          {alreadyToday ? 'It’s already in Today because of its date.' : 'Shows it in Today for this day only. The due date stays as it is.'}
        </p>

        <button type="button" role="switch" aria-checked={pinned} className={`te-switch${pinned ? ' is-on' : ''}`} onClick={() => setPinned((p) => !p)}>
          <span className="te-switch__track" aria-hidden="true">
            <span className="te-switch__thumb" />
          </span>
          <Icon name="pin" size={16} /> Pin to “Next up”
        </button>
      </form>
    </Panel>
  );
}

function initialValues(t: Task | undefined, draft: ReturnType<typeof useUILocal.getState>['editorDraft'], goalParam: string | null) {
  if (t) {
    return {
      title: t.title,
      notes: t.notes,
      dueDate: t.dueDate ?? '',
      dueTime: t.dueTime ?? '',
      until: t.recurrence?.until ?? '',
      category: t.category,
      size: t.size,
      recKind: (t.recurrence?.kind ?? 'none') as RecKind,
      interval: String(t.recurrence?.interval ?? 1),
      days: t.recurrence?.daysOfWeek ?? [],
      subs: t.subtasks.map((s) => ({ ...s })),
      goalId: t.goalId,
      pinned: t.pinned,
      pinnedDay: t.pinnedDay ?? null
    };
  }
  return {
    title: draft?.title ?? '',
    notes: draft?.notes ?? '',
    dueDate: draft?.dueDate ?? '',
    dueTime: draft?.dueTime ?? '',
    until: draft?.recurrence?.until ?? '',
    category: draft?.category ?? DEFAULT_CATEGORY,
    size: draft?.size ?? ('S' as TaskSize),
    recKind: (draft?.recurrence?.kind ?? 'none') as RecKind,
    interval: String(draft?.recurrence?.interval ?? 1),
    days: draft?.recurrence?.daysOfWeek ?? [],
    subs: (draft?.subtasks ?? []).map((s) => ({ id: uid('st'), title: s.title, done: !!s.done })),
    goalId: draft?.goalId ?? goalParam,
    pinned: draft?.pinned ?? false,
    pinnedDay: draft?.pinnedDay ?? null
  };
}
