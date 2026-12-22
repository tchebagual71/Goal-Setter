/** The Quest Log panel: your real to-do list, organized into tabs. */
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { bus } from '../core/events';
import { lazyComponent } from '../core/lazy';
import { relativeDayLabel } from '../core/time';
import { TASK_CATEGORIES, type CompletionRecord, type Task } from '../core/types';
import { Button, CoinIcon, Panel, StarIcon, Tabs } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import {
  formatDueTime,
  groupCompletionsByDay,
  pageHistory,
  searchCompletions,
  searchGoals,
  searchTasks,
  searchTerms,
  selectAnytimeTasks,
  selectOpenTasks,
  selectReadyGoals,
  selectTodayTasks,
  selectUpcomingTasks,
  snoozePatch,
  sortTasks,
  TASK_SORTS,
  undoableCompletionIds,
  useQuests,
  type QuestsData,
  type TaskSort
} from '../quests';
import { BonusQuestSummary } from '../villagers';
import { CATEGORY_LABEL, pluralize, useToday } from './hooks';
import { formatExact } from './hudFormat';
import { CATEGORY_ICON, Icon } from './icons';
import { animate, SPRING_SOFT, useFlip, useIncrementalList } from './motion';
import { typingHandlers, useUILocal, useUIPrefs, type CategoryFilter, type QuestLogTab } from './store';
import { TaskRow } from './TaskRow';

const GoalsView = lazyComponent(() => import('./Goals').then((m) => m.GoalsView));

const TAB_LABEL: Record<QuestLogTab, string> = { today: 'Today', anytime: 'Anytime', upcoming: 'Upcoming', all: 'All', goals: 'Goals', done: 'Done' };

const EMPTY_COPY: Record<Exclude<QuestLogTab, 'goals'>, { title: string; body: string }> = {
  today: { title: 'All clear for today!', body: 'The flag is up and the island is humming. Add something small whenever you feel like it.' },
  anytime: { title: 'Nothing waiting in Anytime', body: 'Tasks without a date swing here until you feel like doing them. No rush.' },
  upcoming: { title: 'Nothing on the horizon', body: 'Give a task a date (“Friday”, “in 3 days”) and it sails in when its day comes.' },
  all: { title: 'Your quest log is empty', body: 'Every real-life task you add becomes a quest. Start with something tiny!' },
  done: { title: 'The stamp is inked and waiting', body: 'Check off a task and its mark is kept here, with what it earned.' }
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
export function tasksForTab(s: Pick<QuestsData, 'tasks'>, tab: QuestLogTab, today: string): Task[] {
  if (tab === 'today') return selectTodayTasks(s, today);
  if (tab === 'anytime') return selectAnytimeTasks(s, today);
  if (tab === 'upcoming') return selectUpcomingTasks(s, today);
  if (tab === 'all') return [...selectOpenTasks(s)].sort(byOrder);
  return [];
}

const SORT_LABEL: Record<TaskSort, string> = { smart: 'Smart', due: 'Due date', size: 'Size (small first)', newest: 'Newest' };
/** Typing pauses this long before the lists are filtered. */
export const SEARCH_DEBOUNCE_MS = 180;
const SEARCH_MAX = 80;

/** A value that follows `value` after `ms` of quiet; clearing it (empty) is immediate. */
function useDebounced(value: string, ms: number): string {
  const [out, setOut] = useState(value);
  useEffect(() => {
    if (value === '') {
      setOut('');
      return;
    }
    const t = setTimeout(() => setOut(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return out;
}

const NO_COMPLETIONS: CompletionRecord[] = [];
/** Dismissed-hint id for the swipe tip (a swipe, or "Got it", puts it away for good). */
export const SWIPE_HINT = 'swipe-rows';

export function QuestLogPanel() {
  // One subscription per slice that is actually shown: a streak or reward update alone re-renders nothing here.
  const tasks = useQuests((s) => s.tasks);
  const goals = useQuests((s) => s.goals);
  const today = useToday();
  const tab = useUIPrefs((s) => s.questLogTab);
  const filter = useUIPrefs((s) => s.categoryFilter);
  const sort = useUIPrefs((s) => s.questLogSort);
  const setPrefs = useUIPrefs((s) => s.setPrefs);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  // The search lives with the panel, so it keeps filtering while you move between tabs.
  const [searchText, setSearchText] = useState('');
  const [chipsOpen, setChipsOpen] = useState(false);
  const query = useDebounced(searchText.trim(), SEARCH_DEBOUNCE_MS);
  const searching = searchTerms(query).length > 0;
  // The history is only looked through while a search is on.
  const completions = useQuests((s) => (searching ? s.completions : NO_COMPLETIONS));
  const qs = useMemo(() => ({ tasks, goals }), [tasks, goals]);
  const listRef = useRef<HTMLDivElement>(null);
  const listKey = `${tab}|${filter}|${sort}|${query}`;
  useFlip(listRef, useQuests.subscribe, tasks, listKey);

  const todayCount = useMemo(() => selectTodayTasks(qs, today).length, [qs, today]);
  const readyGoals = useMemo(() => selectReadyGoals(qs).length, [qs]);
  const list = useMemo(() => (tab === 'today' || tab === 'goals' || tab === 'done' ? [] : sortTasks(searchTasks(tasksForTab(qs, tab, today), query), sort)), [qs, tab, today, query, sort]);
  const filtered = useMemo(() => (filter === 'all' ? list : list.filter((t) => t.category === filter)), [list, filter]);

  /** While searching, every tab shows how many matches it holds, so it is clear where to look. */
  const matches = useMemo<Record<QuestLogTab, number> | null>(() => {
    if (!searching) return null;
    const count = (t: QuestLogTab) => searchTasks(tasksForTab(qs, t, today), query).length;
    const taskById = new Map(qs.tasks.map((t) => [t.id, t]));
    const anytime = count('anytime');
    return {
      // The Today tab also lists Anytime matches under today's, so its count covers both.
      today: count('today') + anytime,
      anytime,
      upcoming: count('upcoming'),
      all: count('all'),
      goals: searchGoals(qs.goals, qs.tasks, query).length,
      done: searchCompletions(completions, query, taskById).length
    };
  }, [qs, completions, today, query, searching]);

  const tabs = (Object.keys(TAB_LABEL) as QuestLogTab[]).map((id) => ({
    id,
    label: (
      <span data-testid={`questlog-tab-${id}`} className="ql-tablabel">
        {TAB_LABEL[id]}
        {matches ? (
          <span className={`ql-tabcount ql-tabcount--match${matches[id] === 0 ? ' is-zero' : ''}`} data-testid={`questlog-match-${id}`}>
            {matches[id] > 99 ? '99+' : matches[id]}
            <span className="sr-only"> {matches[id] === 1 ? 'match' : 'matches'}</span>
          </span>
        ) : (
          <>
            {id === 'today' && todayCount > 0 && <span className="ql-tabcount">{todayCount}</span>}
            {id === 'goals' && readyGoals > 0 && (
              <span className="ql-tabcount ql-tabcount--ready" data-testid="questlog-goals-ready">
                <Icon name="sparkle" size={12} />
                <span className="sr-only">{pluralize(readyGoals, 'goal')} ready to build</span>
              </span>
            )}
          </>
        )}
      </span>
    )
  }));

  const showFilter = tab !== 'goals' && tab !== 'done';
  const showList = showFilter && tab !== 'today';
  // Category chips stay folded away until asked for (or while a filter is on), so the tasks start higher up.
  const showChips = showFilter && (chipsOpen || filter !== 'all');
  const clearSearch = () => setSearchText('');
  const elsewhere = matches ? (Object.keys(TAB_LABEL) as QuestLogTab[]).filter((t) => t !== tab && matches[t] > 0) : [];
  const noMatch = (
    <NoMatches
      query={query}
      tabs={elsewhere.map((t) => ({ id: t, label: TAB_LABEL[t], count: matches?.[t] ?? 0 }))}
      onTab={(t) => setPrefs({ questLogTab: t })}
      onClear={clearSearch}
    />
  );
  const manualOrder = tab === 'all' && filter === 'all' && sort === 'smart' && !searching;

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
      <div className="ql-chrome">
        <div className="ql-tools" role="search">
          <div className="ql-search">
            <Icon name="search" size={18} className="ql-search__icon" />
            <label htmlFor="ql-search" className="sr-only">
              Search your quests
            </label>
            <input
              id="ql-search"
              type="search"
              data-testid="questlog-search"
              className="ti-input ql-search__input"
              placeholder="Search"
              value={searchText}
              maxLength={SEARCH_MAX}
              autoComplete="off"
              enterKeyHint="search"
              onChange={(e) => setSearchText(e.target.value)}
              onKeyDown={(e) => {
                // Escape clears a search first; a second Escape closes the panel as usual.
                if (e.key === 'Escape' && searchText) {
                  e.stopPropagation();
                  e.nativeEvent.stopImmediatePropagation();
                  clearSearch();
                }
              }}
              {...typingHandlers}
            />
            {searchText && (
              <button type="button" className="ql-search__clear" data-testid="questlog-search-clear" aria-label="Clear search" onClick={clearSearch}>
                <Icon name="close" size={16} />
              </button>
            )}
          </div>
          {showFilter && (
            <div className="ql-sort">
              <label htmlFor="ql-sort" className="ql-sort__label">
                <Icon name="sort" size={16} />
                <span className="sr-only">Sort open quests by</span>
              </label>
              <select id="ql-sort" data-testid="questlog-sort" className="ti-input ql-sort__select" value={sort} onChange={(e) => setPrefs({ questLogSort: e.target.value as TaskSort })}>
                {TASK_SORTS.map((id) => (
                  <option key={id} value={id}>
                    {SORT_LABEL[id]}
                  </option>
                ))}
              </select>
            </div>
          )}
          {showFilter && (
            <button
              type="button"
              className={`ql-filtertoggle${filter !== 'all' ? ' is-on' : ''}`}
              data-testid="questlog-filter-toggle"
              aria-expanded={showChips}
              aria-controls="ql-filters"
              aria-label={filter === 'all' ? 'Filter by category' : `Filter by category (showing ${CATEGORY_LABEL[filter]})`}
              title="Filter by category"
              onClick={() => {
                bus.emit('ui:sfx', { name: 'tap' });
                // Folding the chips away also takes the filter off: nothing stays filtered out of sight.
                if (showChips) setPrefs({ categoryFilter: 'all' });
                setChipsOpen(!showChips);
              }}
            >
              <Icon name="filter" size={20} />
            </button>
          )}
        </div>
        <p className="sr-only" role="status" data-testid="questlog-search-status">
          {matches ? `${pluralize(matches[tab], 'match', 'matches')} in ${TAB_LABEL[tab]} for “${query}”` : ''}
        </p>

        <Tabs label="Quest log sections" tabs={tabs} value={tab} onChange={(id) => setPrefs({ questLogTab: id })} />

        {showChips && (
          <div className="ql-filters" id="ql-filters" role="radiogroup" aria-label="Filter by category">
            <FilterChip value="all" current={filter} onPick={(v) => setPrefs({ categoryFilter: v })} />
            {TASK_CATEGORIES.map((c) => (
              <FilterChip key={c} value={c} current={filter} onPick={(v) => setPrefs({ categoryFilter: v })} />
            ))}
          </div>
        )}
      </div>

      <div ref={listRef} className="ql-content">
        {tab === 'goals' && (searching && matches?.goals === 0 ? noMatch : <GoalsView query={query} />)}
        {tab === 'done' && (searching && matches?.done === 0 ? noMatch : <DoneList today={today} query={query} />)}
        {tab === 'today' && (
          <>
            <TodayView tasks={tasks} today={today} filter={filter} query={query} sort={sort} noMatch={noMatch} />
            {/* Tasks first: the villagers' bonus quests wrap them, so they sit underneath. */}
            {!searching && <BonusQuestSummary />}
          </>
        )}
        {showList &&
          (filtered.length === 0 ? (
            searching && list.length === 0 ? (
              noMatch
            ) : (
              <EmptyState tab={tab} filtered={filter !== 'all' && list.length > 0} filter={filter} />
            )
          ) : (
            <>
              <TaskList tasks={filtered} today={today} label={`${TAB_LABEL[tab]} tasks`} listKey={listKey} reorder={manualOrder} />
              <SwipeHint />
            </>
          ))}
      </div>
    </Panel>
  );
}

interface TaskListProps {
  tasks: Task[];
  today: string;
  label: string;
  /** Names the list being shown; a different key starts from the first page again. */
  listKey: string;
  /** Manual order: rows get move up / down buttons. */
  reorder?: boolean;
  /** Show at most this many rows (the Anytime preview). */
  limit?: number;
}

/**
 * A list of task rows. Long lists are rendered a page at a time as they are scrolled (see `useIncrementalList`),
 * and every row is memoized, so a list of a thousand tasks opens and updates like a short one.
 */
const TaskList = memo(function TaskList({ tasks, today, label, listKey, reorder, limit }: TaskListProps) {
  const total = limit === undefined ? tasks.length : Math.min(limit, tasks.length);
  const { count, sentinel } = useIncrementalList(total, listKey);
  return (
    <ul className="ql-list" aria-label={label}>
      {tasks.slice(0, count).map((t, i) => (
        <TaskRow key={t.id} task={t} today={today} reorderIndex={reorder ? i : undefined} reorderCount={reorder ? tasks.length : undefined} />
      ))}
      {count < total && <li ref={sentinel} className="ql-sentinel" aria-hidden="true" />}
    </ul>
  );
});

/**
 * Swiping is a shortcut, never the only way (the checkbox and the "more" menu do the same), so it is taught
 * lightly: on touch screens the first row leans aside once to show what is behind it, and one line says it in
 * words until it has been used or put away.
 */
function SwipeHint() {
  const touch = useUILocal((s) => s.touchMode);
  const seen = useUIPrefs((s) => s.dismissedHints.includes(SWIPE_HINT));
  const dismiss = useUIPrefs((s) => s.dismissHint);
  const ref = useRef<HTMLParagraphElement>(null);
  const show = touch && !seen;

  useEffect(() => {
    if (!show) return;
    const row = ref.current?.closest('.ql-content')?.querySelector<HTMLElement>('.ql-row:not(.ql-row--done)');
    const card = row?.querySelector<HTMLElement>('.ql-row__card');
    if (!row || !card) return;
    const t = setTimeout(() => {
      row.dataset.swipe = 'done';
      const a = animate(card, [{ transform: 'translateX(0)' }, { transform: 'translateX(44px)', offset: 0.4 }, { transform: 'translateX(44px)', offset: 0.6 }, { transform: 'translateX(0)' }], {
        duration: 900,
        easing: SPRING_SOFT
      });
      const done = () => {
        if (row.dataset.swipe === 'done' && !card.style.transform) delete row.dataset.swipe;
      };
      if (a) a.onfinish = a.oncancel = done;
      else done();
    }, 500);
    return () => clearTimeout(t);
  }, [show]);

  if (!show) return null;
  return (
    <p ref={ref} className="ql-hint" data-testid="swipe-hint">
      <Icon name="hand" size={16} />
      <span>Swipe a quest right to finish it, left for tomorrow.</span>
      <Button variant="ghost" small sfx="tap" onClick={() => dismiss(SWIPE_HINT)}>
        Got it
      </Button>
    </p>
  );
}

/** Nothing matched in this tab: say so kindly and point at the tabs that do have matches. */
function NoMatches({ query, tabs, onTab, onClear }: { query: string; tabs: { id: QuestLogTab; label: string; count: number }[]; onTab: (t: QuestLogTab) => void; onClear: () => void }) {
  return (
    <div className="ti-empty ql-empty ql-nomatch" data-testid="questlog-nomatch">
      <p className="ql-empty__title">Nothing here matches “{query}”</p>
      {tabs.length > 0 ? <p className="ql-empty__body">It turns up in:</p> : <p className="ql-empty__body">Check the spelling, or try fewer words.</p>}
      {tabs.length > 0 && (
        <div className="ql-nomatch__tabs">
          {tabs.map((t) => (
            <Button key={t.id} variant="secondary" small data-testid={`questlog-nomatch-${t.id}`} onClick={() => onTab(t.id)}>
              {t.label} · {t.count}
            </Button>
          ))}
        </div>
      )}
      <Button variant="ghost" small onClick={onClear}>
        <Icon name="close" size={14} /> Clear search
      </Button>
    </div>
  );
}

function EmptyState({ tab, filtered, filter }: { tab: Exclude<QuestLogTab, 'goals'>; filtered: boolean; filter: CategoryFilter }) {
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  return (
    <div className="ti-empty ql-empty">
      <EmptyIsland kind={tab} />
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
function TodayView({ tasks, today, filter, query, sort, noMatch }: { tasks: Task[]; today: string; filter: CategoryFilter; query: string; sort: TaskSort; noMatch: ReactNode }) {
  const handledDay = useUIPrefs((s) => s.pickTodayHandledDay);
  const setPrefs = useUIPrefs((s) => s.setPrefs);
  const [picking, setPicking] = useState(false);

  const searching = searchTerms(query).length > 0;
  const qs = useMemo(() => ({ tasks }), [tasks]);
  const todayAll = useMemo(() => sortTasks(searchTasks(selectTodayTasks(qs, today), query), sort), [qs, today, query, sort]);
  const anytimeAll = useMemo(() => sortTasks(searchTasks(selectAnytimeTasks(qs, today), query), sort), [qs, today, query, sort]);
  const todays = useMemo(() => (filter === 'all' ? todayAll : todayAll.filter((t) => t.category === filter)), [todayAll, filter]);
  const anytime = useMemo(() => (filter === 'all' ? anytimeAll : anytimeAll.filter((t) => t.category === filter)), [anytimeAll, filter]);
  // The pick card is an invitation for a quiet moment, not a search result.
  const offerPick = !searching && todayAll.length === 0 && anytimeAll.length > 0 && handledDay !== today;
  // A search shows every Anytime match, not just the preview.
  const preview = searching ? anytime.length : ANYTIME_PREVIEW;
  const listKey = `today|${filter}|${sort}|${query}`;

  if (searching && todayAll.length === 0 && anytimeAll.length === 0) return <>{noMatch}</>;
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
        <section className="ql-group" aria-label="Today">
          <h3 className="ql-section" aria-label={`Today · ${todays.length}, ${todayHeading(today)}`}>
            <span className="ql-section__label">Today</span>
            <span className="ql-section__dot"> · </span>
            <span className="ql-section__count">{todays.length}</span>
            <span className="ql-section__hint">{todayHeading(today)}</span>
          </h3>
          <TaskList tasks={todays} today={today} label="Today tasks" listKey={listKey} />
        </section>
      ) : (
        !offerPick && (
          <p className="ql-today__clear" data-testid="today-clear">
            <Icon name="sparkle" size={16} />
            {searching ? 'No matches set for today.' : todayAll.length === 0 ? 'Nothing set for today. Pick from Anytime whenever you like.' : `No ${filter === 'all' ? '' : `${CATEGORY_LABEL[filter]} `}quests for today.`}
          </p>
        )
      )}
      {anytime.length > 0 && !(offerPick && picking) && (
        <section className="ql-group ql-anytime" aria-label="Anytime" data-testid="today-anytime">
          <h3 className="ql-section" aria-label={`Anytime · ${anytime.length}, no date, no rush`}>
            <span className="ql-section__label">Anytime</span>
            <span className="ql-section__dot"> · </span>
            <span className="ql-section__count">{anytime.length}</span>
            <span className="ql-section__hint">no date, no rush</span>
          </h3>
          <TaskList tasks={anytime} today={today} label="Anytime tasks" listKey={`${listKey}|anytime`} limit={preview} />
          {anytime.length > preview && (
            <Button variant="ghost" small className="ql-anytime__all" data-testid="today-anytime-all" onClick={() => setPrefs({ questLogTab: 'anytime' })}>
              See all {anytime.length} in Anytime <Icon name="right" size={14} />
            </Button>
          )}
        </section>
      )}
      <SwipeHint />
    </div>
  );
}

/** "Tue, Dec 22": the date beside the Today heading. */
function todayHeading(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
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

/** History rows rendered at first, and added by each "Show more" (the history itself has no limit). */
export const HISTORY_PAGE = 60;

function historyDayLabel(day: string, today: string): string {
  const rel = relativeDayLabel(day, today);
  if (rel === 'Today' || rel === 'Yesterday') return rel;
  const [y, m, d] = day.split('-').map(Number);
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}

/**
 * The Done tab: every recorded completion, grouped by day, newest first. Only a page of rows is in the DOM at a
 * time ("Show more" adds the next page), so years of history stay quick to open and scroll.
 */
function DoneList({ today, query }: { today: string; query: string }) {
  const completions = useQuests((s) => s.completions);
  const tasks = useQuests((s) => s.tasks);
  const [limit, setLimit] = useState(HISTORY_PAGE);

  // A new search starts from the first page again.
  useEffect(() => setLimit(HISTORY_PAGE), [query]);

  const undoable = useMemo(() => undoableCompletionIds(completions, tasks), [completions, tasks]);
  const days = useMemo(() => {
    const found = searchTerms(query).length > 0 ? searchCompletions(completions, query, new Map(tasks.map((t) => [t.id, t]))) : completions;
    return groupCompletionsByDay(found);
  }, [completions, tasks, query]);
  const page = useMemo(() => pageHistory(days, limit), [days, limit]);

  if (page.total === 0) {
    return (
      <div className="ti-empty ql-empty">
        <EmptyIsland kind="done" />
        <p className="ql-empty__title">{EMPTY_COPY.done.title}</p>
        <p className="ql-empty__body">{EMPTY_COPY.done.body}</p>
      </div>
    );
  }

  const left = page.total - page.shown;
  return (
    <div className="ql-done" data-testid="questlog-history" data-total={page.total} data-shown={page.shown}>
      {page.days.map((d) => {
        const label = historyDayLabel(d.day, today);
        return (
          <section key={d.day} className="ql-day" data-testid="history-day" data-day={d.day} aria-label={`${label}: ${d.total} done`}>
            <h3 className="ql-section ql-day__head" aria-label={`${label} · ${d.total} done`}>
              <span className="ql-section__label">{label}</span>
              <span className="ql-section__dot"> · </span>
              <span className="ql-section__count ql-section__count--done">{d.total} done</span>
            </h3>
            <ul className="ql-list">
              {d.records.map((c) => (
                <DoneRow key={c.id} record={c} canUndo={undoable.has(c.id)} />
              ))}
            </ul>
          </section>
        );
      })}
      {left > 0 ? (
        <div className="ql-more-history">
          <Button variant="secondary" data-testid="history-more" onClick={() => setLimit((n) => n + HISTORY_PAGE)}>
            <Icon name="down" size={16} /> Show {formatExact(Math.min(HISTORY_PAGE, left))} more
          </Button>
          <span className="ql-more-history__count" aria-live="polite">
            Showing {formatExact(page.shown)} of {formatExact(page.total)}
          </span>
        </div>
      ) : (
        page.total > HISTORY_PAGE && (
          <p className="ql-more-history__count ql-more-history__end" aria-live="polite">
            That’s all {formatExact(page.total)}. Look at everything you’ve done!
          </p>
        )
      )}
    </div>
  );
}

const DoneRow = memo(function DoneRow({ record, canUndo }: { record: CompletionRecord; canUndo: boolean }) {
  return (
    <li className="ql-row ql-row--done" data-testid="task-row" data-task-id={record.taskId}>
      <div className="ql-row__card">
        <div className="ql-row__main">
          <span className="ui-check is-checked ui-check--static" aria-hidden="true">
            <span className="ui-check__ring">
              <svg className="ui-check__tick" width="22" height="22" viewBox="0 0 24 24" focusable="false">
                <path d="M5.5 12.6l4.4 4.4L18.5 7.6" pathLength={1} />
              </svg>
            </span>
          </span>
          <div className="ql-row__body ql-row__body--static">
            <span className="ql-row__title">
              <span className="ql-row__name">{record.taskTitle}</span>
            </span>
            <span className="ql-row__chips">
              <span className="ql-chip">{formatDueTime(clockOf(record.at))}</span>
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
            <Button variant="secondary" small sfx="undo" data-testid="task-undo" aria-label={`Undo completing “${record.taskTitle}”`} onClick={() => useQuests.getState().uncompleteTask(record.taskId)}>
              <Icon name="undo" size={16} /> Undo
            </Button>
          )}
        </div>
      </div>
    </li>
  );
});

/** "HH:MM" local clock time of a moment. */
function clockOf(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

type EmptyKind = Exclude<QuestLogTab, 'goals'>;

/**
 * Cut-paper scenes for the empty states: the same little island at a different moment for each list.
 * Today: the sun is out and a flag is up. Anytime: a hammock. Upcoming: a boat on its way. All: a first sprout.
 * Done: a stamp waiting for its first mark.
 */
export function EmptyIsland({ kind = 'all' }: { kind?: EmptyKind }) {
  return (
    <svg className={`ql-empty__art ql-empty__art--${kind}`} width="168" height="104" viewBox="0 0 168 104" aria-hidden="true">
      {/* sea, shore, lawn: three sheets of paper, each with its cut shadow */}
      <ellipse cx="84" cy="88" rx="80" ry="12" fill="#bfe6ee" />
      <ellipse cx="84" cy="85" rx="58" ry="8" fill="#e6f7fa" />
      <ellipse cx="84" cy="80" rx="52" ry="12.5" fill="#e3cf9c" />
      <ellipse cx="84" cy="77.5" rx="52" ry="12" fill="#f7e2b0" />
      <ellipse cx="84" cy="72" rx="41" ry="10" fill="#6fb86a" />
      <ellipse cx="84" cy="69.5" rx="41" ry="9.6" fill="#8cc97a" />
      {kind === 'today' && (
        <g>
          <circle className="ql-empty__sun" cx="128" cy="26" r="13" fill="#ffd166" />
          <circle cx="128" cy="26" r="19" fill="none" stroke="#ffd166" strokeWidth="2.4" strokeDasharray="2 7" strokeLinecap="round" />
          <path d="M70 68V30" stroke="#a97c50" strokeWidth="3.6" strokeLinecap="round" />
          <path className="ql-empty__flag" d="M71.5 31c7-4 12 3 20-1v15c-8 4-13-3-20 1z" fill="#ffb38a" />
          <circle cx="100" cy="66" r="3" fill="#f7a8c4" />
          <circle cx="56" cy="70" r="2.6" fill="#fff" />
          <circle cx="110" cy="72" r="2.4" fill="#ffd166" />
        </g>
      )}
      {kind === 'anytime' && (
        <g>
          <path d="M52 70V34M116 70V34" stroke="#a97c50" strokeWidth="3.6" strokeLinecap="round" />
          <ellipse cx="50" cy="31" rx="15" ry="9" fill="#5fb86a" />
          <ellipse cx="118" cy="31" rx="15" ry="9" fill="#5fb86a" />
          <ellipse cx="57" cy="27" rx="9" ry="6" fill="#8cd17e" />
          <ellipse cx="111" cy="27" rx="9" ry="6" fill="#8cd17e" />
          <path className="ql-empty__hammock" d="M53 46c14 20 48 20 62 0" fill="none" stroke="#f7a8c4" strokeWidth="5" strokeLinecap="round" />
          <path d="M53 46c14 13 48 13 62 0" fill="none" stroke="#fff" strokeWidth="1.6" strokeDasharray="3 5" strokeLinecap="round" />
        </g>
      )}
      {kind === 'upcoming' && (
        <g>
          <path d="M96 68V40" stroke="#a97c50" strokeWidth="3.6" strokeLinecap="round" />
          <ellipse cx="96" cy="36" rx="16" ry="10" fill="#5fb86a" />
          <ellipse cx="89" cy="32" rx="9" ry="6" fill="#8cd17e" />
          <g className="ql-empty__boat">
            <path d="M14 78h26l-5 8H19z" fill="#f4a259" />
            <path d="M27 77V54" stroke="#a97c50" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M29 56l11 17H29z" fill="#fff" />
          </g>
          <path d="M132 22h18M124 30h12" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {kind === 'all' && (
        <g>
          <path d="M84 68V48" stroke="#2f8a7b" strokeWidth="3.6" strokeLinecap="round" />
          <path className="ql-empty__leaf" d="M84 52c-2-10-12-14-19-11 2 9 9 14 19 11z" fill="#2f8a7b" />
          <path className="ql-empty__leaf ql-empty__leaf--r" d="M84 56c2-9 11-13 18-10-2 9-9 13-18 10z" fill="#5fb86a" />
          <circle cx="62" cy="71" r="2.6" fill="#f7a8c4" />
          <circle cx="108" cy="68" r="2.6" fill="#ffd166" />
          <path d="M126 24h20M118 32h12" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {kind === 'done' && (
        <g>
          <g className="ql-empty__stamp" transform="rotate(-9 84 44)">
            <circle cx="84" cy="44" r="21" fill="none" stroke="#2f8a7b" strokeWidth="3" strokeDasharray="3 5" strokeLinecap="round" />
            <circle cx="84" cy="44" r="14.5" fill="none" stroke="#2f8a7b" strokeWidth="3" />
            <path d="M77 44.5l5 5 9.5-10.5" fill="none" stroke="#2f8a7b" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <circle cx="56" cy="70" r="2.6" fill="#fff" />
          <circle cx="112" cy="70" r="2.6" fill="#ffd166" />
        </g>
      )}
    </svg>
  );
}
