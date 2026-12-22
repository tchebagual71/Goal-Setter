/** Goals: big multi-task ambitions that build a permanent landmark when finished. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { CONTENT, getIsland, getLandmark } from '../content';
import { bus } from '../core/events';
import { ISLAND_IDS, type Goal, type IslandId, type LandmarkDef } from '../core/types';
import { Button, Panel, StarIcon } from '../core/ui/kit';
import { isIslandUnlocked, isLandmarkUnlocked, useProgress } from '../progression';
import { goalHabits, goalProgress, isGoalReady, isHabit, searchGoals, useQuests } from '../quests';
import { useUI } from '../core/ui-store';
import { useToday } from './hooks';
import { Icon } from './icons';
import { typingHandlers } from './store';
import { TaskRow } from './TaskRow';

/** Small original landmark badge drawn from the landmark's model colors. */
export function LandmarkBadge({ landmark, size = 44, locked = false }: { landmark: LandmarkDef | undefined; size?: number; locked?: boolean }) {
  const colors = landmark?.model.parts.map((p) => p.color) ?? [];
  const a = colors[0] ?? '#c3b1e1';
  const b = colors[1] ?? '#ffd166';
  const c = colors[2] ?? '#8fd3c7';
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={`gl-badge${locked ? ' is-locked' : ''}`}>
      <circle cx="24" cy="24" r="22" fill="#fff" stroke={locked ? '#d8cdb9' : b} strokeWidth="3" />
      <ellipse cx="24" cy="38" rx="15" ry="4" fill="#9bd77a" />
      <rect x="15" y="20" width="18" height="18" rx="3" fill={locked ? '#d8cdb9' : a} />
      <path d="M12 21L24 9l12 12z" fill={locked ? '#c9bda8' : b} />
      <rect x="21" y="28" width="6" height="10" rx="3" fill={locked ? '#bdb09a' : c} />
      <path d="M24 9V3.5l6 2.2-6 2.1" fill={locked ? '#c9bda8' : c} stroke="#8a7a66" strokeWidth="1" />
    </svg>
  );
}

function ProgressBar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="gl-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={`${done} of ${total} steps done`}>
      <span className="gl-progress__fill" style={{ transform: `translateX(${pct - 100}%)` }} />
    </div>
  );
}

/** Goals list + create flow. Used by the Goals panel and the Quest Log's Goals tab. */
export function GoalsView({ query = '' }: { query?: string }) {
  const allGoals = useQuests((s) => s.goals);
  const tasks = useQuests((s) => s.tasks);
  // Quest-log search: goals whose name, notes or steps match.
  const goals = useMemo(() => searchGoals(allGoals, tasks, query), [allGoals, tasks, query]);
  const [creating, setCreating] = useState(false);
  const active = goals.filter((g) => g.status === 'active');
  const complete = goals.filter((g) => g.status === 'complete');

  if (creating) return <GoalCreator onDone={() => setCreating(false)} />;

  return (
    <div className="gl-view">
      <div className="gl-intro">
        <p>Goals are big things made of several tasks. Finish every step, say the word, and a landmark rises on your island, forever.</p>
        <Button onClick={() => setCreating(true)}>
          <Icon name="flag" size={18} /> New goal
        </Button>
      </div>
      {allGoals.length === 0 && (
        <div className="ti-empty">
          <LandmarkBadge landmark={CONTENT.landmarks[0]} size={64} />
          <p>No goals yet. Dream a little! “Plan the garden”, “Learn three songs”…</p>
        </div>
      )}
      {active.length > 0 && (
        <ul className="gl-list" aria-label="Active goals">
          {active.map((g) => (
            <GoalCard key={g.id} goal={g} />
          ))}
        </ul>
      )}
      {complete.length > 0 && (
        <>
          <h3 className="ql-section">Built landmarks</h3>
          <ul className="gl-list" aria-label="Completed goals">
            {complete.map((g) => (
              <GoalCard key={g.id} goal={g} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Build the goal; ended habits can be brought back from the toast. */
function buildGoal(goalId: string, habits: 'keep' | 'end'): void {
  const q = useQuests.getState();
  const ended = habits === 'end' ? goalHabits(q, goalId).open : [];
  if (!q.completeGoal(goalId, { habits }) || ended.length === 0) return;
  const what = ended.length === 1 ? `“${ended[0].title}” has ended` : `${ended.length} habits have ended`;
  useUI.getState().toast({
    text: `${what}. Everything you did still counts.`,
    tone: 'info',
    ttlMs: 8000,
    action: { label: 'Keep going', run: () => useQuests.getState().putBackTasks(ended) }
  });
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

function GoalCard({ goal }: { goal: Goal }) {
  const tasks = useQuests((s) => s.tasks);
  const goals = useQuests((s) => s.goals);
  const today = useToday();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [focusAdder, setFocusAdder] = useState(0);
  const [endHabits, setEndHabits] = useState(false);
  const progress = goalProgress({ tasks }, goal.id);
  const habits = useMemo(() => goalHabits({ tasks }, goal.id), [tasks, goal.id]);
  const hasHabits = habits.open.length > 0 || habits.timesDone > 0;
  const ready = isGoalReady({ tasks, goals }, goal.id);
  const landmark = getLandmark(goal.landmarkId);
  const steps = useMemo(() => tasks.filter((t) => t.goalId === goal.id && !isHabit(t)), [tasks, goal.id]);
  const openSteps = steps.filter((t) => t.status === 'open');
  const doneSteps = steps.filter((t) => t.status === 'done');
  const complete = goal.status === 'complete';
  /** Nothing but habits: there is no last step, so say how the landmark gets built. */
  const habitsOnly = !complete && hasHabits && progress.total === 0;
  const islandName = getIsland(goal.islandId).name;

  return (
    <li className={`gl-card${complete ? ' gl-card--complete' : ''}${ready ? ' gl-card--ready' : ''}`} data-testid="goal-card" data-goal-id={goal.id} data-state={complete ? 'complete' : ready ? 'ready' : 'active'}>
      <button type="button" className="gl-card__head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <LandmarkBadge landmark={landmark} />
        <span className="gl-card__text">
          <span className="gl-card__title">{goal.title}</span>
          <span className="gl-card__sub">
            {complete ? (
              <>
                <Icon name="sparkle" size={14} /> Built on {islandName}
              </>
            ) : ready ? (
              <>
                <Icon name="sparkle" size={14} /> Every step done. Ready to build!
              </>
            ) : (
              <>
                Builds {landmark?.name ?? 'a landmark'} on {islandName}
              </>
            )}
          </span>
          {!habitsOnly && <ProgressBar done={progress.done} total={progress.total} label={`${goal.title} progress`} />}
          <span className="gl-card__count" data-testid="goal-count">
            {!habitsOnly && `${progress.done}/${progress.total} steps`}
            {!habitsOnly && habits.open.length > 0 && ' · '}
            {habits.open.length > 0 && plural(habits.open.length, 'ongoing habit')}
          </span>
        </span>
        <Icon name={open ? 'up' : 'down'} size={18} />
      </button>
      {ready && (
        <div className="gl-ready" data-testid="goal-ready">
          <p className="gl-ready__text">
            You finished every step of “{goal.title}”. Is that everything? Then {landmark?.name ?? 'your landmark'} can rise on {islandName}!
          </p>
          {habits.open.length > 0 && (
            <div className="gl-ready__habits">
              <p className="gl-ready__q" id={`gl-habitq-${goal.id}`}>
                And {habits.open.length === 1 ? `the habit “${habits.open[0].title}”` : `your ${habits.open.length} habits`}?
              </p>
              <div className="te-chips" role="radiogroup" aria-labelledby={`gl-habitq-${goal.id}`}>
                <button type="button" role="radio" aria-checked={!endHabits} className="te-chip" data-testid="goal-habits-keep" onClick={() => setEndHabits(false)}>
                  <Icon name="repeat" size={14} /> Keep going
                </button>
                <button type="button" role="radio" aria-checked={endHabits} className="te-chip" data-testid="goal-habits-end" onClick={() => setEndHabits(true)}>
                  <Icon name="flag" size={14} /> End with the goal
                </button>
              </div>
            </div>
          )}
          <div className="gl-ready__actions">
            <Button data-testid="goal-build" className="gl-ready__build" onClick={() => buildGoal(goal.id, endHabits ? 'end' : 'keep')}>
              <Icon name="sparkle" size={18} /> That’s everything — build it!
            </Button>
            <Button
              variant="secondary"
              data-testid="goal-add-more"
              onClick={() => {
                setOpen(true);
                setFocusAdder((n) => n + 1);
              }}
            >
              <Icon name="plus" size={16} /> Add more steps
            </Button>
          </div>
        </div>
      )}
      {habitsOnly && (
        <p className="gl-habitnote" data-testid="goal-habits-only">
          Habits have no finish line, so add a one-time step too (like “Do it 10 times”). When it’s done, {landmark?.name ?? 'your landmark'} can rise.
          {!open && (
            <Button
              variant="secondary"
              small
              onClick={() => {
                setOpen(true);
                setFocusAdder((n) => n + 1);
              }}
            >
              <Icon name="plus" size={16} /> Add a step
            </Button>
          )}
        </p>
      )}
      {open && (
        <div className="gl-card__body">
          {goal.notes && <p className="gl-notes">{goal.notes}</p>}
          {openSteps.length > 0 && (
            <ul className="ql-list">
              {openSteps.map((t) => (
                <TaskRow key={t.id} task={t} today={today} hideGoal />
              ))}
            </ul>
          )}
          {doneSteps.length > 0 && (
            <p className="gl-donesteps">
              <Icon name="check" size={14} /> Done: {doneSteps.map((t) => t.title).join(', ')}
            </p>
          )}
          {hasHabits && (
            <section className="gl-habits" data-testid="goal-habits" aria-label="Ongoing habits">
              <h4 className="gl-habits__h">
                <Icon name="repeat" size={16} /> Ongoing habits
              </h4>
              <p className="te-hint">
                {habits.open.length === 0
                  ? 'Not repeating anymore.'
                  : complete
                    ? 'Still going, alongside your landmark.'
                    : 'These keep repeating, so they don’t count toward finishing.'}
                {habits.timesDone > 0 && ` Done ${habits.timesDone === 1 ? 'once' : `${habits.timesDone} times`} so far.`}
              </p>
              {habits.open.length > 0 && (
                <ul className="ql-list">
                  {habits.open.map((t) => (
                    <TaskRow key={t.id} task={t} today={today} hideGoal />
                  ))}
                </ul>
              )}
            </section>
          )}
          {!complete && <StepAdder goalId={goal.id} focusSignal={focusAdder} />}
          {progress.total === 0 && !hasHabits && !complete && <p className="te-hint">Add at least one step to get this goal going.</p>}
          <div className="gl-card__actions">
            {confirmDelete ? (
              <span className="te-confirm">
                <span className="te-confirm__q">Remove goal?</span>
                <Button
                  variant="danger"
                  small
                  onClick={() => {
                    useQuests.getState().deleteGoal(goal.id, false);
                    setConfirmDelete(false);
                  }}
                >
                  Remove (keep tasks)
                </Button>
                <Button variant="secondary" small onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
              </span>
            ) : (
              <Button variant="ghost" small onClick={() => setConfirmDelete(true)}>
                <Icon name="trash" size={16} /> Remove goal
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function StepAdder({ goalId, autoFocus = false, focusSignal = 0 }: { goalId: string; autoFocus?: boolean; focusSignal?: number }) {
  const [title, setTitle] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // "Add more steps" bumps the signal: bring the field into view and focus it.
  useEffect(() => {
    if (focusSignal <= 0) return;
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [focusSignal]);
  const add = () => {
    const t = title.trim();
    if (!t) return;
    useQuests.getState().addTask({ title: t, goalId });
    setTitle('');
  };
  return (
    <form
      className="te-addsub"
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <label htmlFor={`gl-step-${goalId}`} className="sr-only">
        New step
      </label>
      <input
        id={`gl-step-${goalId}`}
        ref={inputRef}
        className="ti-input"
        placeholder="Add a step…"
        value={title}
        autoFocus={autoFocus}
        data-autofocus={autoFocus ? true : undefined}
        onChange={(e) => setTitle(e.target.value)}
        {...typingHandlers}
      />
      <Button type="submit" variant="secondary" disabled={!title.trim()}>
        <Icon name="plus" size={16} /> Add
      </Button>
    </form>
  );
}

function GoalCreator({ onDone }: { onDone: () => void }) {
  const stars = useProgress((s) => s.stars);
  useProgress((s) => s.claimedUnlocks);
  const [stage, setStage] = useState<'details' | 'steps'>('details');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [landmarkId, setLandmarkId] = useState<string | null>(() => CONTENT.landmarks.find((l) => isLandmarkUnlocked(l.id))?.id ?? null);
  const [islandId, setIslandId] = useState<IslandId>('sprout-cove');
  const [error, setError] = useState<string | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);
  const allTasks = useQuests((s) => s.tasks);
  const steps = useMemo(() => (goalId ? allTasks.filter((t) => t.goalId === goalId) : null), [allTasks, goalId]);

  const unlockedIslands = ISLAND_IDS.filter((id) => isIslandUnlocked(id));

  const create = () => {
    const t = title.trim();
    if (!t) return setError('Give your goal a name.');
    if (!landmarkId) return setError('Pick a landmark to build.');
    const goal = useQuests.getState().addGoal({ title: t, notes, landmarkId, islandId });
    bus.emit('ui:sfx', { name: 'chime' });
    setGoalId(goal.id);
    setStage('steps');
  };

  if (stage === 'steps' && goalId) {
    return (
      <div className="gl-create">
        <h3 className="gl-create__h">Add steps to “{title.trim()}”</h3>
        <p className="te-hint">Break it into small tasks. Each one counts as a quest; finish them all to build your landmark.</p>
        <StepAdder goalId={goalId} autoFocus />
        {steps && steps.length > 0 && (
          <ol className="gl-steps">
            {steps.map((s) => (
              <li key={s.id}>{s.title}</li>
            ))}
          </ol>
        )}
        <Button onClick={onDone} disabled={!steps || steps.length === 0}>
          <Icon name="check" size={18} /> Done
        </Button>
      </div>
    );
  }

  return (
    <div className="gl-create">
      <div className="ti-field">
        <label htmlFor="gl-title">Goal name</label>
        <input
          id="gl-title"
          className="ti-input"
          value={title}
          autoFocus
          data-autofocus
          placeholder="e.g. Plant a herb garden"
          onChange={(e) => {
            setTitle(e.target.value);
            setError(null);
          }}
          {...typingHandlers}
        />
      </div>
      <div className="ti-field">
        <label htmlFor="gl-notes">Why it matters (optional)</label>
        <textarea id="gl-notes" className="ti-input" value={notes} onChange={(e) => setNotes(e.target.value)} {...typingHandlers} />
      </div>
      <fieldset className="te-fieldset">
        <legend className="ti-label">Landmark to build</legend>
        <div className="gl-landmarks" role="radiogroup" aria-label="Landmark">
          {CONTENT.landmarks.map((l) => {
            const unlocked = isLandmarkUnlocked(l.id);
            return (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={landmarkId === l.id}
                aria-disabled={!unlocked}
                className={`gl-lm${unlocked ? '' : ' is-locked'}`}
                onClick={() => unlocked && setLandmarkId(l.id)}
                title={l.description}
              >
                <LandmarkBadge landmark={l} size={40} locked={!unlocked} />
                <span className="gl-lm__name">{l.name}</span>
                {!unlocked && (
                  <span className="gl-lm__lock">
                    <Icon name="lock" size={12} /> <StarIcon size={12} /> {l.unlockStars}
                    <span className="sr-only"> stars needed, you have {stars}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {CONTENT.landmarks.length === 0 && <p className="te-hint">No landmarks to choose from yet.</p>}
      </fieldset>
      <fieldset className="te-fieldset">
        <legend className="ti-label">Build it on</legend>
        <div className="te-chips" role="radiogroup" aria-label="Island">
          {unlockedIslands.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={islandId === id} className="te-chip" onClick={() => setIslandId(id)}>
              {getIsland(id).name}
            </button>
          ))}
        </div>
      </fieldset>
      {error && (
        <p className="te-error" role="alert">
          {error}
        </p>
      )}
      <div className="gl-create__actions">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={create}>
          Next: add steps <Icon name="right" size={16} />
        </Button>
      </div>
    </div>
  );
}

export function GoalsPanel() {
  return (
    <Panel
      title={
        <span className="ql-title">
          <Icon name="flag" size={24} /> Goals
        </span>
      }
      testId="goals-panel"
    >
      <GoalsView />
    </Panel>
  );
}
