/** First-run onboarding: pitch → look → meet the guide → add a real task → check it off → tips. */
import { useEffect, useRef, useState } from 'react';
import { CharacterCreator, useAvatar } from '../avatar';
import { GUIDE_VILLAGER_ID, getVillager } from '../content';
import { bus } from '../core/events';
import { useSettings } from '../core/settings';
import { Button } from '../core/ui/kit';
import { useCelebration } from '../juice';
import { useQuests } from '../quests';
import { VillagerPortrait, sayLine } from '../villagers';
import { Icon } from './icons';
import { QuickAddForm } from './QuickAdd';
import { ONBOARDING_STEPS, useUIPrefs } from './store';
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
  const taskId = useUIPrefs((s) => s.onboardingTaskId);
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
        {step === 3 && <StepAddTask onAdded={(id) => setPrefs({ onboardingTaskId: id, onboardingStep: 4 })} />}
        {step === 4 && <StepComplete taskId={taskId} onDone={() => go(5)} onBack={() => go(3)} />}
        {step === 5 && <StepTips />}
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

function StepAddTask({ onAdded }: { onAdded: (taskId: string) => void }) {
  return (
    <div className="onb-step">
      <h2 id="onb-title" className="onb-title">
        Add your first quest
      </h2>
      <p className="onb-lead">Pick something real and small you can do soon. A suggestion works great!</p>
      <QuickAddForm allowMore={false} showOptions={false} suggestionCount={4} onAdded={(t) => onAdded(t.id)} />
    </div>
  );
}

function StepComplete({ taskId, onDone, onBack }: { taskId: string | null; onDone: () => void; onBack: () => void }) {
  const task = useQuests((s) => (taskId ? s.tasks.find((t) => t.id === taskId) : undefined));
  const [checked, setChecked] = useState(false);
  const done = task?.status === 'done';

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(onDone, 600);
    return () => clearTimeout(t);
  }, [done, onDone]);

  if (!task) {
    return (
      <div className="onb-step">
        <h2 id="onb-title" className="onb-title">
          Let’s add a quest first
        </h2>
        <Button data-testid="onboarding-next" data-onb-primary onClick={onBack}>
          Add a quest
        </Button>
      </div>
    );
  }

  return (
    <div className="onb-step">
      <h2 id="onb-title" className="onb-title">
        Now check it off!
      </h2>
      <p className="onb-lead">Did it already, or do it now. We’ll wait! Then tap the circle.</p>
      <div className="onb-task">
        <TaskCheckbox
          big
          checked={checked || done}
          label={`Complete “${task.title}”`}
          testId="onboarding-check"
          onCheck={() =>
            completeWithFlourish(task.id, () => {
              bus.emit('ui:sfx', { name: 'complete' });
              setChecked(true);
            })
          }
        />
        <span className="onb-task__title">{task.title}</span>
      </div>
      <p className="onb-hint">
        <Icon name="undo" size={14} /> Tapped by mistake? Every completion can be undone.
      </p>
    </div>
  );
}

function StepTips() {
  return (
    <div className="onb-step">
      <h2 id="onb-title" className="onb-title">
        You’re all set!
      </h2>
      <ul className="onb-tips">
        <li>
          <span className="onb-tips__icon" style={{ background: 'var(--c-mint)' }}>
            <Icon name="plus" size={20} />
          </span>
          <span>
            <strong>Two taps, anywhere.</strong> The big + adds a task; the Quests button checks one off. The Next-up chip up top is just one tap.
          </span>
        </li>
        <li>
          <span className="onb-tips__icon" style={{ background: 'var(--c-lemon)' }}>
            <Icon name="tree" size={20} />
          </span>
          <span>
            <strong>Stars grow the Star Tree.</strong> Claim new islands, neighbors and landmarks from the menu.
          </span>
        </li>
        <li>
          <span className="onb-tips__icon" style={{ background: 'var(--c-pink)' }}>
            <Icon name="chat" size={20} />
          </span>
          <span>
            <strong>Chat with villagers.</strong> They offer bonus quests that wrap your real tasks for extra rewards.
          </span>
        </li>
        <li>
          <span className="onb-tips__icon" style={{ background: 'var(--c-sky)' }}>
            <Icon name="house" size={20} />
          </span>
          <span>
            <strong>Finish tasks to build your home.</strong> Your plot is waiting on Sprout Cove. Ten tasks and you can move in and decorate.
          </span>
        </li>
        <li>
          <span className="onb-tips__icon" style={{ background: 'var(--c-peach)' }}>
            <Icon name="flag" size={20} />
          </span>
          <span>
            <strong>Big goals build landmarks.</strong> Group tasks into a goal and watch something special rise.
          </span>
        </li>
      </ul>
      <Button data-testid="onboarding-next" data-onb-primary onClick={finishOnboarding}>
        Start exploring <Icon name="sparkle" size={18} />
      </Button>
    </div>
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
