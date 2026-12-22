/**
 * First-run onboarding: pitch → look → meet the guide → brain-dump (up to 3 real tasks) → check one off, see the
 * celebration and its undo → the Star Tree ("N★ to your first island") and the home plot.
 * Skippable at every step; Settings → "Replay the tutorial" starts it again.
 */
import { useEffect, useRef, useState } from 'react';
import { CharacterCreator, useAvatar } from '../avatar';
import { GUIDE_VILLAGER_ID, getVillager } from '../content';
import { bus } from '../core/events';
import { useSettings } from '../core/settings';
import { todayKey } from '../core/time';
import type { IslandId, Task } from '../core/types';
import { Button, StarIcon } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { useCelebration } from '../juice';
import { getUnlockTree, homeProgress, isIslandUnlocked, useProgress } from '../progression';
import { describeDue, useQuests } from '../quests';
import { VillagerPortrait, sayLine } from '../villagers';
import { Icon } from './icons';
import { QuickAddForm } from './QuickAdd';
import { ONBOARDING_MAX_TASKS, ONBOARDING_STEPS, useUIPrefs } from './store';
import { TaskCheckbox, completeWithFlourish } from './TaskRow';

export function finishOnboarding(): void {
  useSettings.getState().update({ onboarded: true });
}

export function Onboarding() {
  const onboarded = useSettings((s) => s.settings.onboarded);
  if (onboarded) return null;
  return <OnboardingFlow />;
}

function OnboardingFlow() {
  const step = useUIPrefs((s) => s.onboardingStep);
  const setPrefs = useUIPrefs((s) => s.setPrefs);
  const celebrating = useCelebration((s) => s.current !== null);
  const cardRef = useRef<HTMLDivElement>(null);

  const go = (n: number) => setPrefs({ onboardingStep: Math.max(0, Math.min(ONBOARDING_STEPS - 1, n)) });
  const next = () => {
    bus.emit('ui:sfx', { name: 'tap' });
    go(step + 1);
  };

  useEffect(() => {
    const el = cardRef.current;
    const target =
      el?.querySelector<HTMLElement>('[data-autofocus]') ??
      el?.querySelector<HTMLElement>('[data-onb-primary]') ??
      el?.querySelector<HTMLElement>('.onb-step input, .onb-step button');
    target?.focus({ preventScroll: true });
  }, [step]);

  return (
    <div className={`onb${celebrating ? ' onb--hidden' : ''}`} data-testid="onboarding" data-step={step}>
      <div
        ref={cardRef}
        className="onb-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onb-title"
        onKeyDown={(e) => {
          // Modal focus trap: keep Tab inside the onboarding card.
          if (e.key !== 'Tab') return;
          const items = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')];
          if (items.length === 0) return;
          const first = items[0];
          const last = items[items.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }}
      >
        <div className="onb-top">
          <span className="sr-only">{`Step ${step + 1} of ${ONBOARDING_STEPS}`}</span>
          <ol className="onb-dots" aria-hidden="true">
            {Array.from({ length: ONBOARDING_STEPS }, (_, i) => (
              <li key={i} className={`onb-dot${i === step ? ' is-current' : i < step ? ' is-done' : ''}`} />
            ))}
          </ol>
          <Button variant="ghost" small data-testid="onboarding-skip" onClick={finishOnboarding}>
            Skip
          </Button>
        </div>
        {step === 0 && <StepWelcome onNext={next} />}
        {step === 1 && <StepLook onNext={next} />}
        {step === 2 && <StepGuide onNext={next} />}
        {step === 3 && <StepBrainDump onNext={(any) => go(any ? 4 : 5)} />}
        {step === 4 && <StepComplete onNext={() => go(5)} />}
        {step === 5 && <StepStarTree />}
      </div>
    </div>
  );
}

function StepWelcome({ onNext }: { onNext: () => void }) {
  return (
    <div className="onb-step">
      <WelcomeArt />
      <h2 id="onb-title" className="onb-title">
        Welcome to Tidy Isles!
      </h2>
      <p className="onb-lead">
        <strong>Your real to-do list is your quest log.</strong> Every task you finish in real life earns coins and stars that grow a cozy
        little archipelago: new islands, new neighbors, and landmarks for your big goals.
      </p>
      <ul className="onb-points">
        <li>
          <Icon name="plus" size={18} /> Add a task in two taps
        </li>
        <li>
          <Icon name="check" size={18} /> Check it off for a celebration
        </li>
        <li>
          <Icon name="heart" size={18} /> No pressure, no guilt, ever
        </li>
      </ul>
      <Button data-testid="onboarding-next" data-onb-primary onClick={onNext}>
        Let’s go! <Icon name="right" size={18} />
      </Button>
    </div>
  );
}

function StepLook({ onNext }: { onNext: () => void }) {
  return (
    <div className="onb-step onb-step--wide">
      <h2 id="onb-title" className="onb-title">
        Who’s arriving on the island?
      </h2>
      <div className="onb-creator">
        <CharacterCreator
          onDone={() => {
            useSettings.getState().update({ playerNameSet: true });
            onNext();
          }}
        />
      </div>
      <Button variant="secondary" data-testid="onboarding-next" onClick={onNext}>
        Next <Icon name="right" size={18} />
      </Button>
    </div>
  );
}

function StepGuide({ onNext }: { onNext: () => void }) {
  const name = useAvatar((s) => s.look.name);
  const guide = getVillager(GUIDE_VILLAGER_ID);
  const [line] = useState(() => {
    const said = sayLine(GUIDE_VILLAGER_ID, 'welcomeNew', { player: name });
    return said || `Oh, hello ${name}! I’m ${guide?.name ?? 'your neighbor'}. Every little thing you get done makes this island bloom. I’ll be cheering for you!`;
  });
  return (
    <div className="onb-step">
      <div className="onb-guide">
        <div className="onb-portrait">
          <VillagerPortrait villagerId={GUIDE_VILLAGER_ID} size={96} />
        </div>
        <div className="onb-bubble">
          {guide && <span className="onb-bubble__name">{guide.name}</span>}
          <p id="onb-title">{line}</p>
        </div>
      </div>
      <Button data-testid="onboarding-next" data-onb-primary onClick={onNext}>
        Nice to meet you! <Icon name="right" size={18} />
      </Button>
    </div>
  );
}

function focusNext(step: HTMLElement | null): void {
  step?.querySelector<HTMLElement>('[data-testid="onboarding-next"]')?.focus({ preventScroll: true });
}

/** The tasks added in this run of the tutorial that still exist, in the order they were added. */
function useOnboardingTasks(): Task[] {
  const ids = useUIPrefs((s) => s.onboardingTaskIds);
  const tasks = useQuests((s) => s.tasks);
  return ids.map((id) => tasks.find((t) => t.id === id)).filter((t): t is Task => t !== undefined);
}

function StepBrainDump({ onNext }: { onNext: (any: boolean) => void }) {
  const added = useOnboardingTasks();
  const full = added.length >= ONBOARDING_MAX_TASKS;
  const stepRef = useRef<HTMLDivElement>(null);
  // The field leaves once three things are in: carry the focus on to the way forward.
  useEffect(() => {
    if (full) focusNext(stepRef.current);
  }, [full]);
  return (
    <div className="onb-step" ref={stepRef}>
      <h2 id="onb-title" className="onb-title">
        What’s on your mind?
      </h2>
      <p className="onb-lead">
        Jot down up to three real things, big or tiny. Dates work too: try “Call mom <strong>tomorrow 3pm</strong>”.
      </p>
      {added.length > 0 && (
        <ul className="onb-dump" aria-label="Your first quests">
          {added.map((t) => (
            <li key={t.id} className="onb-dump__item" data-testid="onboarding-added">
              <Icon name="check" size={18} />
              <span className="onb-dump__text">
                <span className="onb-dump__title">{t.title}</span>
                {t.dueDate && <span className="onb-dump__due">{describeDue(t.dueDate, t.dueTime, todayKey())}</span>}
              </span>
              <button type="button" className="te-iconbtn" aria-label={`Remove “${t.title}”`} title="Remove" onClick={() => useQuests.getState().deleteTask(t.id)}>
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <QuickAddForm
          allowMore={false}
          showOptions={false}
          suggestionCount={added.length === 0 ? 3 : 0}
          onAdded={(t) => {
            useUIPrefs.getState().setPrefs({ onboardingTaskIds: [...added.map((x) => x.id), t.id] });
          }}
        />
      )}
      <Button variant={added.length > 0 ? 'primary' : 'secondary'} data-testid="onboarding-next" onClick={() => onNext(added.length > 0)}>
        {full ? 'That’s plenty!' : added.length > 0 ? 'That’s all for now' : 'Nothing right now'} <Icon name="right" size={18} />
      </Button>
    </div>
  );
}

function StepComplete({ onNext }: { onNext: () => void }) {
  const tasks = useOnboardingTasks();
  const completions = useQuests((s) => s.completions);
  const [checking, setChecking] = useState<string | null>(null);
  const [undone, setUndone] = useState(false);
  const done = tasks.filter((t) => t.status === 'done');
  const last = done.length > 0 ? completions[completions.map((c) => done.some((t) => t.id === c.taskId)).lastIndexOf(true)] : undefined;
  const stepRef = useRef<HTMLDivElement>(null);
  const celebrating = useCelebration((s) => s.current !== null);

  // The checkbox that was tapped is gone: once the celebration closes, continue from the result card.
  useEffect(() => {
    if (last && !celebrating) focusNext(stepRef.current);
  }, [last, celebrating]);

  if (last) {
    const { coins, stars } = last.reward;
    return (
      <div className="onb-step" data-testid="onboarding-done" ref={stepRef}>
        <h2 id="onb-title" className="onb-title">
          That’s the whole trick!
        </h2>
        <div className="onb-task onb-task--done">
          <span className="onb-task__tick" aria-hidden="true">
            <Icon name="check" size={22} />
          </span>
          <span className="onb-task__title">{last.taskTitle}</span>
          <Button
            variant="secondary"
            small
            data-testid="onboarding-undo"
            onClick={() => {
              useQuests.getState().uncompleteTask(last.taskId);
              setChecking(null);
              setUndone(true);
            }}
          >
            <Icon name="undo" size={16} /> Undo
          </Button>
        </div>
        <p className="onb-lead">
          You earned <strong>{coins} coins</strong> and{' '}
          <strong>
            {stars} {stars === 1 ? 'star' : 'stars'}
          </strong>
          . Checked off the wrong thing? Undo puts everything back exactly as it was, any time.
        </p>
        <Button data-testid="onboarding-next" data-onb-primary onClick={onNext}>
          Lovely! <Icon name="right" size={18} />
        </Button>
      </div>
    );
  }

  return (
    <div className="onb-step">
      <h2 id="onb-title" className="onb-title">
        {undone ? 'All undone!' : 'Finished one already?'}
      </h2>
      <p className="onb-lead" aria-live="polite">
        {undone
          ? 'The coins and stars went back, and your quest is open again. Tap the circle whenever it’s really done.'
          : 'Or is one quick enough to do now? Take your time, then tap its circle.'}
      </p>
      {tasks.map((t) => (
        <div className="onb-task" key={t.id}>
          <TaskCheckbox
            big
            taskId={t.id}
            checked={checking === t.id}
            label={`Complete “${t.title}”`}
            testId="onboarding-check"
            onCheck={() => {
              if (checking) return;
              completeWithFlourish(t.id, () => {
                bus.emit('ui:sfx', { name: 'complete' });
                setChecking(t.id);
              });
            }}
          />
          <span className="onb-task__title">{t.title}</span>
        </div>
      ))}
      <Button variant="secondary" data-testid="onboarding-next" onClick={onNext}>
        {undone ? 'Next' : 'I’ll do them later'} <Icon name="right" size={18} />
      </Button>
    </div>
  );
}

function StepStarTree() {
  const stars = useProgress((s) => s.stars);
  useProgress((s) => s.claimedUnlocks);
  const homeTasks = useProgress((s) => s.home.tasksBest);
  const islands = getUnlockTree().filter((n) => n.kind === 'island');
  const island = islands.find((n) => !isIslandUnlocked(n.targetId as IslandId));
  const left = island ? Math.max(0, island.starCost - stars) : 0;
  const home = homeProgress(homeTasks);
  const first = !!island && !islands.some((n) => isIslandUnlocked(n.targetId as IslandId));
  const pct = island && island.starCost > 0 ? Math.min(100, Math.round((stars / island.starCost) * 100)) : 100;

  return (
    <div className="onb-step">
      <h2 id="onb-title" className="onb-title">
        Your Star Tree
      </h2>
      {island ? (
        <div className="onb-star" data-testid="onboarding-island" data-stars-left={left}>
          <StarTreeArt />
          <p className="onb-star__big">
            {left > 0 ? (
              <>
                {left}
                <StarIcon size={26} />
                <span className="sr-only">{left === 1 ? ' star' : ' stars'}</span> to your {first ? 'first' : 'next'} island
              </>
            ) : (
              <>{island.label} is ready to claim!</>
            )}
          </p>
          <div className="gl-progress" role="progressbar" aria-label={`Stars for ${island.label}`} aria-valuemin={0} aria-valuemax={island.starCost} aria-valuenow={Math.min(stars, island.starCost)}>
            <span className="gl-progress__fill" style={{ transform: `translateX(${pct - 100}%)` }} />
          </div>
          {left > 0 && <p className="onb-star__sub">Every real task you finish brings {island.label} closer.</p>}
        </div>
      ) : (
        <div className="onb-star" data-testid="onboarding-island" data-stars-left={0}>
          <StarTreeArt />
          <p className="onb-star__big">Every island is yours!</p>
        </div>
      )}
      <ul className="onb-tips">
        <li data-testid="onboarding-home">
          <span className="onb-tips__icon" style={{ background: 'var(--c-sky)' }}>
            <Icon name="house" size={20} />
          </span>
          <span>
            {home.finished ? (
              <>
                <strong>Your home is finished.</strong> Step inside any time and make it yours.
              </>
            ) : (
              <>
                <strong>Your home plot is waiting</strong> right here on Sprout Cove. {home.toFinish} more {home.toFinish === 1 ? 'task' : 'tasks'} and you can move in.
              </>
            )}
          </span>
        </li>
        <li>
          <span className="onb-tips__icon" style={{ background: 'var(--c-mint)' }}>
            <Icon name="plus" size={20} />
          </span>
          <span>
            <strong>The big + adds a task</strong> from anywhere. Quests is where they all live.
          </span>
        </li>
      </ul>
      <Button data-testid="onboarding-next" data-onb-primary onClick={finishOnboarding}>
        Start exploring <Icon name="sparkle" size={18} />
      </Button>
      <Button
        variant="ghost"
        small
        data-testid="onboarding-startree"
        onClick={() => {
          finishOnboarding();
          useUI.getState().openPanel('starTree');
        }}
      >
        <Icon name="tree" size={18} /> See the Star Tree
      </Button>
    </div>
  );
}

function StarTreeArt() {
  return (
    <svg className="onb-art" width="120" height="84" viewBox="0 0 120 84" aria-hidden="true">
      <ellipse cx="60" cy="76" rx="42" ry="7" fill="#9bd77a" />
      <path d="M56 76c1-14 0-22-8-30l4-3 8 9 8-9 4 3c-8 8-9 16-8 30z" fill="#b98a5a" />
      <circle cx="40" cy="36" r="17" fill="#8fd17e" />
      <circle cx="80" cy="36" r="17" fill="#8fd17e" />
      <circle cx="60" cy="25" r="21" fill="#6fbf73" />
      {[
        [60, 16],
        [42, 33],
        [79, 32],
        [61, 38]
      ].map(([x, y]) => (
        <path key={`${x}-${y}`} transform={`translate(${x} ${y})`} d="M0-7l2 5 5 .4-4 3.4 1.3 5.2L0 4.2-4.3 7-3 1.8-7-1.6-2-2z" fill="var(--c-star)" />
      ))}
    </svg>
  );
}

function WelcomeArt() {
  return (
    <svg className="onb-art" width="200" height="110" viewBox="0 0 200 110" aria-hidden="true">
      <ellipse cx="100" cy="92" rx="96" ry="14" fill="var(--c-sky)" opacity="0.7" />
      <ellipse cx="100" cy="84" rx="66" ry="16" fill="#f7e2b0" />
      <ellipse cx="100" cy="78" rx="54" ry="12" fill="#9bd77a" />
      <rect x="116" y="40" width="6" height="38" rx="3" fill="#b98a5a" />
      <ellipse cx="119" cy="38" rx="20" ry="10" fill="#6fbf73" />
      <ellipse cx="108" cy="44" rx="12" ry="7" fill="#8fd17e" />
      <rect x="66" y="56" width="26" height="20" rx="4" fill="#ffb38a" />
      <path d="M62 58l17-14 17 14z" fill="#e76f6f" />
      <rect x="75" y="64" width="8" height="12" rx="3" fill="#fffaf0" />
      <circle cx="140" cy="74" r="4" fill="var(--c-pink)" />
      <circle cx="148" cy="77" r="3" fill="var(--c-lemon)" />
      <path d="M30 30c4-3 8-3 12 0M44 22c3-2 6-2 9 0" stroke="#8a7a66" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M160 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="var(--c-lemon)" />
    </svg>
  );
}
