/** The Quest Log panel: your real to-do list, organized into tabs. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { bus } from '../core/events';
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
  type QuestsState,
  type TaskSort
} from '../quests';
import { BonusQuestSummary } from '../villagers';
import { GoalsView } from './Goals';
import { CATEGORY_LABEL, pluralize, useToday } from './hooks';
import { formatExact } from './hudFormat';
import { CATEGORY_ICON, Icon } from './icons';
import { typingHandlers, useUIPrefs, type CategoryFilter, type QuestLogTab } from './store';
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

export function QuestLogPanel() {
  const qs = useQuests();
  const today = useToday();
  const tab = useUIPrefs((s) => s.questLogTab);
  const filter = useUIPrefs((s) => s.categoryFilter);
  const sort = useUIPrefs((s) => s.questLogSort);
  const setPrefs = useUIPrefs((s) => s.setPrefs);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  // The search lives with the panel, so it keeps filtering while you move between tabs.
  const [searchText, setSearchText] = useState('');
  const query = useDebounced(searchText.trim(), SEARCH_DEBOUNCE_MS);
  const searching = searchTerms(query).length > 0;

  const todayCount = useMemo(() => selectTodayTasks(qs, today).length, [qs, today]);
  const readyGoals = useMemo(() => selectReadyGoals(qs).length, [qs]);
  const list = useMemo(() => sortTasks(searchTasks(tasksForTab(qs, tab, today), query), sort), [qs, tab, today, query, sort]);
  const filtered = filter === 'all' ? list : list.filter((t) => t.category === filter);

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
      done: searchCompletions(qs.completions, query, taskById).length
    };
  }, [qs, today, query, searching]);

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
      <div className="ql-tools" role="search">
        <div className="ql-search">
          <SearchGlyph />
          <label htmlFor="ql-search" className="sr-only">
            Search your quests
          </label>
          <input
            id="ql-search"
            type="search"
            data-testid="questlog-search"
            className="ti-input ql-search__input"
            placeholder="Search quests"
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
              <SortGlyph />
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
      </div>
      <p className="sr-only" role="status" data-testid="questlog-search-status">
        {matches ? `${pluralize(matches[tab], 'match', 'matches')} in ${TAB_LABEL[tab]} for “${query}”` : ''}
      </p>

      <Tabs label="Quest log sections" tabs={tabs} value={tab} onChange={(id) => setPrefs({ questLogTab: id })} />

      {showFilter && (
        <div className="ql-filters" role="radiogroup" aria-label="Filter by category">
          <FilterChip value="all" current={filter} onPick={(v) => setPrefs({ categoryFilter: v })} />
          {TASK_CATEGORIES.map((c) => (
            <FilterChip key={c} value={c} current={filter} onPick={(v) => setPrefs({ categoryFilter: v })} />
          ))}
        </div>
      )}

      {tab === 'goals' && (searching && matches?.goals === 0 ? noMatch : <GoalsView query={query} />)}
      {tab === 'done' && (searching && matches?.done === 0 ? noMatch : <DoneList today={today} query={query} />)}
      {tab === 'today' && (
        <>
          {!searching && <BonusQuestSummary />}
          <TodayView today={today} filter={filter} query={query} sort={sort} noMatch={noMatch} />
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
          <ul className="ql-list" aria-label={`${TAB_LABEL[tab]} tasks`}>
            {filtered.map((t, i) => (
              <TaskRow
                key={t.id}
                task={t}
                today={today}
                reorder={
                  tab === 'all' && filter === 'all' && sort === 'smart' && !searching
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

const GLYPH = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
function SearchGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" className="ql-search__icon" aria-hidden="true" focusable="false">
      <circle cx="10.5" cy="10.5" r="6" {...GLYPH} />
      <path d="M15.2 15.2L20 20" {...GLYPH} />
    </svg>
  );
}
function SortGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4 7h16M7 12h10M10 17h4" {...GLYPH} />
    </svg>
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
function TodayView({ today, filter, query, sort, noMatch }: { today: string; filter: CategoryFilter; query: string; sort: TaskSort; noMatch: ReactNode }) {
  const qs = useQuests();
  const handledDay = useUIPrefs((s) => s.pickTodayHandledDay);
  const setPrefs = useUIPrefs((s) => s.setPrefs);
  const [picking, setPicking] = useState(false);

  const searching = searchTerms(query).length > 0;
  const todayAll = useMemo(() => sortTasks(searchTasks(selectTodayTasks(qs, today), query), sort), [qs, today, query, sort]);
  const anytimeAll = useMemo(() => sortTasks(searchTasks(selectAnytimeTasks(qs, today), query), sort), [qs, today, query, sort]);
  const match = (t: Task) => filter === 'all' || t.category === filter;
  const todays = todayAll.filter(match);
  const anytime = anytimeAll.filter(match);
  // The pick card is an invitation for a quiet moment, not a search result.
  const offerPick = !searching && todayAll.length === 0 && anytimeAll.length > 0 && handledDay !== today;
  // A search shows every Anytime match, not just the preview.
  const preview = searching ? anytime.length : ANYTIME_PREVIEW;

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
        <ul className="ql-list" aria-label="Today tasks">
          {todays.map((t) => (
            <TaskRow key={t.id} task={t} today={today} />
          ))}
        </ul>
      ) : (
        !offerPick && (
          <p className="ql-today__clear" data-testid="today-clear">
            <Icon name="sparkle" size={16} />
            {searching ? 'No matches set for today.' : todayAll.length === 0 ? 'Nothing set for today. Pick from Anytime whenever you like.' : `No ${filter === 'all' ? '' : `${CATEGORY_LABEL[filter]} `}quests for today.`}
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
            {anytime.slice(0, preview).map((t) => (
              <TaskRow key={t.id} task={t} today={today} />
            ))}
          </ul>
          {anytime.length > preview && (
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
        <EmptyIsland />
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
            <h3 className="ql-section ql-day__head">
              {label} · {d.total} done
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

function DoneRow({ record, canUndo }: { record: CompletionRecord; canUndo: boolean }) {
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

/** "HH:MM" local clock time of a moment. */
function clockOf(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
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
