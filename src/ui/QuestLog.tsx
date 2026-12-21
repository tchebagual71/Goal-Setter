/** The Quest Log panel: your real to-do list, organized into tabs. */
import { useMemo, useState } from 'react';
import { bus } from '../core/events';
import { relativeDayLabel } from '../core/time';
import { TASK_CATEGORIES, type CompletionRecord, type Task } from '../core/types';
import { Button, CoinIcon, Panel, StarIcon, Tabs } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { selectAnytimeTasks, selectOpenTasks, selectReadyGoals, selectTodayTasks, selectUpcomingTasks, snoozePatch, useQuests, type QuestsState } from '../quests';
import { BonusQuestSummary } from '../villagers';
import { GoalsView } from './Goals';
import { CATEGORY_LABEL, pluralize, useToday } from './hooks';
import { CATEGORY_ICON, Icon } from './icons';
import { useUIPrefs, type CategoryFilter, type QuestLogTab } from './store';
import { TaskRow } from './TaskRow';

const TAB_LABEL: Record<QuestLogTab, string> = { today: 'Today', anytime: 'Anytime', upcoming: 'Upcoming', all: 'All', goals: 'Goals', done: 'Done' };

const EMPTY_COPY: Record<Exclude<QuestLogTab, 'goals'>, { title: string; body: string }> = {
  today: { title: 'All clear for today!', body: 'Your island is humming happily. Add something small whenever you feel like it.' },
  anytime: { title: 'Nothing waiting in Anytime', body: 'Tasks without a date rest here until you feel like doing them. No rush.' },
  upcoming: { title: 'Nothing on the horizon', body: 'Give a task a due date and it will wait for you here.' },
  all: { title: 'Your quest log is empty', body: 'Every real-life task you add becomes a quest. Start with something tiny!' },
  done: { title: 'No finished quests yet', body: 'Check off a task and it will be celebrated here.' }
};

/** How many Anytime tasks the Today tab previews under today's list (the Anytime tab shows them all). */
export const ANYTIME_PREVIEW = 5;
/** The gentle daily pick: at most this many tasks get pinned for today in one go. */
export const PICK_TODAY_MAX = 3;
/** How many Anytime tasks the pick card offers. */
const PICK_TODAY_OFFER = 12;

function byOrder(a: Task, b: Task): number {
  return a.order - b.order || a.createdAt - b.createdAt;
}

/** Tasks for a quest-log tab (before the category filter). */
export function tasksForTab(s: QuestsState, tab: QuestLogTab, today: string): Task[] {
  if (tab === 'today') return selectTodayTasks(s, today);
  if (tab === 'anytime') return selectAnytimeTasks(s, today);
  if (tab === 'upcoming') return selectUpcomingTasks(s, today);
  if (tab === 'all') return [...selectOpenTasks(s)].sort(byOrder);
  return [];
}

export function QuestLogPanel() {
  const qs = useQuests();
  const today = useToday();
  const tab = useUIPrefs((s) => s.questLogTab);
  const filter = useUIPrefs((s) => s.categoryFilter);
  const setPrefs = useUIPrefs((s) => s.setPrefs);
  const setQuickAdd = useUI((s) => s.setQuickAdd);

  const todayCount = useMemo(() => selectTodayTasks(qs, today).length, [qs, today]);
  const readyGoals = useMemo(() => selectReadyGoals(qs).length, [qs]);
  const list = useMemo(() => tasksForTab(qs, tab, today), [qs, tab, today]);
  const filtered = filter === 'all' ? list : list.filter((t) => t.category === filter);

  const tabs = (Object.keys(TAB_LABEL) as QuestLogTab[]).map((id) => ({
    id,
    label: (
      <span data-testid={`questlog-tab-${id}`} className="ql-tablabel">
        {TAB_LABEL[id]}
        {id === 'today' && todayCount > 0 && <span className="ql-tabcount">{todayCount}</span>}
        {id === 'goals' && readyGoals > 0 && (
          <span className="ql-tabcount ql-tabcount--ready" data-testid="questlog-goals-ready">
            <Icon name="sparkle" size={12} />
            <span className="sr-only">{pluralize(readyGoals, 'goal')} ready to build</span>
          </span>
        )}
      </span>
    )
  }));

  const showFilter = tab !== 'goals' && tab !== 'done';
  const showList = showFilter && tab !== 'today';

  return (
    <Panel
      title={
        <span className="ql-title">
          <Icon name="list" size={24} /> Quest Log
        </span>
      }
      testId="questlog-panel"
      className="ql-panel"
      shortcuts="none"
      headerExtra={
        <Button small onClick={() => setQuickAdd(true)} aria-label="Add a task" className="ql-addbtn">
          <Icon name="plus" size={16} /> Add
        </Button>
      }
    >
      <Tabs label="Quest log sections" tabs={tabs} value={tab} onChange={(id) => setPrefs({ questLogTab: id })} />

      {showFilter && (
        <div className="ql-filters" role="radiogroup" aria-label="Filter by category">
          <FilterChip value="all" current={filter} onPick={(v) => setPrefs({ categoryFilter: v })} />
          {TASK_CATEGORIES.map((c) => (
            <FilterChip key={c} value={c} current={filter} onPick={(v) => setPrefs({ categoryFilter: v })} />
          ))}
        </div>
      )}

      {tab === 'goals' && <GoalsView />}
      {tab === 'done' && <DoneList today={today} />}
      {tab === 'today' && (
        <>
          <BonusQuestSummary />
          <TodayView today={today} filter={filter} />
        </>
      )}
      {showList &&
        (filtered.length === 0 ? (
          <EmptyState tab={tab} filtered={filter !== 'all' && list.length > 0} filter={filter} />
        ) : (
          <ul className="ql-list" aria-label={`${TAB_LABEL[tab]} tasks`}>
            {filtered.map((t, i) => (
              <TaskRow
                key={t.id}
                task={t}
                today={today}
                reorder={
                  tab === 'all' && filter === 'all'
                    ? {
                        canUp: i > 0,
                        canDown: i < filtered.length - 1,
                        onUp: () => {
                          bus.emit('ui:sfx', { name: 'tap' });
                          useQuests.getState().reorderTask(t.id, i - 1);
                        },
                        onDown: () => {
                          bus.emit('ui:sfx', { name: 'tap' });
                          useQuests.getState().reorderTask(t.id, i + 1);
                        }
                      }
                    : undefined
                }
              />
            ))}
          </ul>
        ))}
    </Panel>
  );
}

function EmptyState({ tab, filtered, filter }: { tab: Exclude<QuestLogTab, 'goals'>; filtered: boolean; filter: CategoryFilter }) {
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  return (
    <div className="ti-empty ql-empty">
      <EmptyIsland />
      <p className="ql-empty__title">{filtered && filter !== 'all' ? `No ${CATEGORY_LABEL[filter]} quests here` : EMPTY_COPY[tab].title}</p>
      <p className="ql-empty__body">{filtered ? 'Try another category, or add one.' : EMPTY_COPY[tab].body}</p>
      <Button onClick={() => setQuickAdd(true)}>
        <Icon name="plus" size={18} /> Add a task
      </Button>
    </div>
  );
}

/**
 * The Today tab: what is due or pinned for today, then a short preview of Anytime (so any task can still be
 * checked off in two taps). On a day with nothing set for today it offers the gentle "Pick up to 3" card once.
 */
function TodayView({ today, filter }: { today: string; filter: CategoryFilter }) {
  const qs = useQuests();
  const handledDay = useUIPrefs((s) => s.pickTodayHandledDay);
  const setPrefs = useUIPrefs((s) => s.setPrefs);
  const [picking, setPicking] = useState(false);

  const todayAll = useMemo(() => selectTodayTasks(qs, today), [qs, today]);
  const anytimeAll = useMemo(() => selectAnytimeTasks(qs, today), [qs, today]);
  const match = (t: Task) => filter === 'all' || t.category === filter;
  const todays = todayAll.filter(match);
  const anytime = anytimeAll.filter(match);
  const offerPick = todayAll.length === 0 && anytimeAll.length > 0 && handledDay !== today;

  if (todayAll.length === 0 && anytimeAll.length === 0) return <EmptyState tab="today" filtered={false} filter={filter} />;
  if (todays.length === 0 && anytime.length === 0) return <EmptyState tab="today" filtered filter={filter} />;

  return (
    <div className="ql-today">
      {offerPick && (
        <PickTodayCard
          tasks={anytimeAll.slice(0, PICK_TODAY_OFFER)}
          picking={picking}
          onStart={() => setPicking(true)}
          onCancel={() => setPicking(false)}
          onHandled={(ids) => {
            for (const id of ids) useQuests.getState().updateTask(id, snoozePatch('pinToday', today));
            setPicking(false);
            setPrefs({ pickTodayHandledDay: today });
          }}
        />
      )}
      {todays.length > 0 ? (
        <ul className="ql-list" aria-label="Today tasks">
          {todays.map((t) => (
            <TaskRow key={t.id} task={t} today={today} />
          ))}
        </ul>
      ) : (
        !offerPick && (
          <p className="ql-today__clear" data-testid="today-clear">
            <Icon name="sparkle" size={16} />
            {todayAll.length === 0 ? 'Nothing set for today. Pick from Anytime whenever you like.' : `No ${filter === 'all' ? '' : `${CATEGORY_LABEL[filter]} `}quests for today.`}
          </p>
        )
      )}
      {anytime.length > 0 && !(offerPick && picking) && (
        <section className="ql-anytime" aria-label="Anytime" data-testid="today-anytime">
          <h3 className="ql-section">
            Anytime · {anytime.length}
            <span className="ql-section__hint">no date, no rush</span>
          </h3>
          <ul className="ql-list" aria-label="Anytime tasks">
            {anytime.slice(0, ANYTIME_PREVIEW).map((t) => (
              <TaskRow key={t.id} task={t} today={today} />
            ))}
          </ul>
          {anytime.length > ANYTIME_PREVIEW && (
            <Button variant="ghost" small className="ql-anytime__all" data-testid="today-anytime-all" onClick={() => setPrefs({ questLogTab: 'anytime' })}>
              See all {anytime.length} in Anytime <Icon name="right" size={14} />
            </Button>
          )}
        </section>
      )}
    </div>
  );
}

interface PickTodayCardProps {
  tasks: Task[];
  picking: boolean;
  onStart: () => void;
  onCancel: () => void;
  /** The player answered (ids may be empty = "not today"); the card stays away for the rest of the day. */
  onHandled: (ids: string[]) => void;
}

/** A small, skippable invitation to pin up to three Anytime tasks for today. Shown at most once a day. */
function PickTodayCard({ tasks, picking, onStart, onCancel, onHandled }: PickTodayCardProps) {
  const [chosen, setChosen] = useState<string[]>([]);
  const picked = chosen.filter((id) => tasks.some((t) => t.id === id));
  const full = picked.length >= PICK_TODAY_MAX;

  const toggle = (id: string) => {
    bus.emit('ui:sfx', { name: 'toggle' });
    setChosen((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= PICK_TODAY_MAX ? cur : [...cur, id]));
  };

  return (
    <section className="ql-pick" aria-label={`Pick up to ${PICK_TODAY_MAX} for today`} data-testid="pick-today-card">
      <div className="ql-pick__head">
        <span className="ql-pick__icon" aria-hidden="true">
          <Icon name="sun" size={22} />
        </span>
        <div className="ql-pick__text">
          <h3 className="ql-pick__title">Pick up to {PICK_TODAY_MAX} for today?</h3>
          <p className="ql-pick__body">{picking ? 'Tap the ones that feel right. The rest will keep.' : 'Today is wide open. Choose a few, or just enjoy the island.'}</p>
        </div>
      </div>
      {picking && (
        <ul className="ql-pick__list">
          {tasks.map((t) => {
            const on = picked.includes(t.id);
            return (
              <li key={t.id}>
                <button
                  type="button"
                  className="ql-pick__opt"
                  aria-pressed={on}
                  disabled={!on && full}
                  data-testid="pick-today-option"
                  data-task-id={t.id}
                  onClick={() => toggle(t.id)}
                >
                  <span className="ql-pick__box" aria-hidden="true">
                    {on && <Icon name="pin" size={14} />}
                  </span>
                  <span className="ql-pick__name">{t.title}</span>
                  <span className={`ql-chip ql-chip--size ql-chip--size-${t.size}`}>
                    <span className="sr-only">Size </span>
                    {t.size}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="ql-pick__actions">
        {picking ? (
          <>
            <Button small sfx="chime" disabled={picked.length === 0} data-testid="pick-today-confirm" onClick={() => onHandled(picked)}>
              <Icon name="pin" size={16} />
              {picked.length === 0 ? 'Pin for today' : `Pin ${picked.length} for today`}
            </Button>
            <Button
              variant="ghost"
              small
              onClick={() => {
                setChosen([]);
                onCancel();
              }}
            >
              Back
            </Button>
            <span className="ql-pick__count" aria-live="polite">
              {picked.length}/{PICK_TODAY_MAX} picked
            </span>
          </>
        ) : (
          <>
            <Button small data-testid="pick-today-start" onClick={onStart}>
              <Icon name="pin" size={16} /> Pick for today
            </Button>
            <Button variant="ghost" small data-testid="pick-today-skip" onClick={() => onHandled([])}>
              Not today
            </Button>
          </>
        )}
      </div>
    </section>
  );
}

function FilterChip({ value, current, onPick }: { value: CategoryFilter; current: CategoryFilter; onPick: (v: CategoryFilter) => void }) {
  const on = value === current;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      className="ql-filter"
      style={value === 'all' ? undefined : { ['--cat' as string]: `var(--cat-${value})` }}
      onClick={() => onPick(value)}
    >
      {value === 'all' ? <Icon name="sparkle" size={14} /> : <Icon name={CATEGORY_ICON[value]} size={14} />}
      {value === 'all' ? 'All' : CATEGORY_LABEL[value]}
    </button>
  );
}

const DONE_LIMIT = 80;

function DoneList({ today }: { today: string }) {
  const completions = useQuests((s) => s.completions);
  const tasks = useQuests((s) => s.tasks);

  const { todays, earlier, undoable } = useMemo(() => {
    const recent = completions.slice(-DONE_LIMIT).reverse();
    // Only the latest completion of a still-done task can be undone.
    const latestByTask = new Map<string, string>();
    for (let i = completions.length - 1; i >= 0; i--) {
      const c = completions[i];
      if (!latestByTask.has(c.taskId)) latestByTask.set(c.taskId, c.id);
    }
    const doneIds = new Set(tasks.filter((t) => t.status === 'done').map((t) => t.id));
    const can = new Set<string>();
    for (const c of recent) if (doneIds.has(c.taskId) && latestByTask.get(c.taskId) === c.id) can.add(c.id);
    return { todays: recent.filter((c) => c.dayKey === today), earlier: recent.filter((c) => c.dayKey !== today), undoable: can };
  }, [completions, tasks, today]);

  if (todays.length === 0 && earlier.length === 0) {
    return (
      <div className="ti-empty ql-empty">
        <EmptyIsland />
        <p className="ql-empty__title">{EMPTY_COPY.done.title}</p>
        <p className="ql-empty__body">{EMPTY_COPY.done.body}</p>
      </div>
    );
  }

  return (
    <div className="ql-done">
      {todays.length > 0 && (
        <>
          <h3 className="ql-section">Today · {todays.length} done</h3>
          <ul className="ql-list">
            {todays.map((c) => (
              <DoneRow key={c.id} record={c} canUndo={undoable.has(c.id)} today={today} />
            ))}
          </ul>
        </>
      )}
      {earlier.length > 0 && (
        <>
          <h3 className="ql-section">Earlier</h3>
          <ul className="ql-list">
            {earlier.map((c) => (
              <DoneRow key={c.id} record={c} canUndo={undoable.has(c.id)} today={today} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function DoneRow({ record, canUndo, today }: { record: CompletionRecord; canUndo: boolean; today: string }) {
  return (
    <li className="ql-row ql-row--done" data-testid="task-row" data-task-id={record.taskId}>
      <div className="ql-row__main">
        <span className="ui-check is-checked ui-check--static" aria-hidden="true">
          <span className="ui-check__ring">
            <Icon name="check" size={22} />
          </span>
        </span>
        <div className="ql-row__body ql-row__body--static">
          <span className="ql-row__title">{record.taskTitle}</span>
          <span className="ql-row__chips">
            <span className="ql-chip">{record.dayKey === today ? 'Today' : relativeDayLabel(record.dayKey, today)}</span>
            <span className="ql-chip ql-chip--reward">
              <CoinIcon size={14} />+{record.reward.coins}
            </span>
            {record.reward.stars > 0 && (
              <span className="ql-chip ql-chip--reward">
                <StarIcon size={14} />+{record.reward.stars}
              </span>
            )}
          </span>
        </div>
        {canUndo && (
          <Button
            variant="secondary"
            small
            sfx="undo"
            data-testid="task-undo"
            aria-label={`Undo completing “${record.taskTitle}”`}
            onClick={() => useQuests.getState().uncompleteTask(record.taskId)}
          >
            <Icon name="undo" size={16} /> Undo
          </Button>
        )}
      </div>
    </li>
  );
}

/** Tiny decorative island used by empty states. */
export function EmptyIsland() {
  return (
    <svg className="ql-empty__art" width="120" height="70" viewBox="0 0 120 70" aria-hidden="true">
      <ellipse cx="60" cy="58" rx="56" ry="9" fill="var(--c-sky)" opacity="0.6" />
      <ellipse cx="60" cy="52" rx="38" ry="12" fill="#f7e2b0" />
      <ellipse cx="60" cy="47" rx="30" ry="9" fill="var(--c-leaf)" />
      <rect x="66" y="22" width="4" height="24" rx="2" fill="#b98a5a" />
      <ellipse cx="68" cy="20" rx="13" ry="7" fill="#6fbf73" />
      <ellipse cx="60" cy="24" rx="9" ry="5" fill="#8fd17e" />
      <circle cx="46" cy="44" r="3" fill="var(--c-pink)" />
      <circle cx="52" cy="46" r="2.4" fill="var(--c-lemon)" />
    </svg>
  );
}
