/** Heads-up display: wallet, level, clock, streak, combo and the Next-up chip. */
import { useMemo, useState } from 'react';
import { bus } from '../core/events';
import { CoinIcon, StarIcon } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { availableUnlocks, homeHintText, homeProgress, homeProgressText, levelForXp, useProgress } from '../progression';
import { comboMultiplier, selectNextUp, tasksCompletedOn, useQuests } from '../quests';
import { SeasonsHudChip } from '../seasons';
import { useGameClock } from '../world';
import { formatHour, useAnimatedNumber, useToday } from './hooks';
import { formatCompact, formatExact } from './hudFormat';
import { Icon, SEASON_ICON } from './icons';
import { useMenuBadges } from './Menu';
import { useUILocal } from './store';
import { TaskCheckbox, completeWithFlourish } from './TaskRow';
import { claimSummary } from './welcome';

function MenuButton() {
  const setMenu = useUILocal((s) => s.setMenu);
  const badges = useMenuBadges();
  const total = badges.starTree + badges.villagerQuests + badges.seasons;
  return (
    <button
      type="button"
      className="hud-btn hud-menu"
      data-testid="menu-btn"
      aria-label={total > 0 ? `Menu (${total} things ready)` : 'Menu'}
      onClick={() => {
        bus.emit('ui:sfx', { name: 'open' });
        setMenu(true);
      }}
    >
      <Icon name="menu" size={24} />
      {total > 0 && <span className="ui-badge ui-badge--dot" aria-hidden="true" />}
    </button>
  );
}

function Coins() {
  const coins = useProgress((s) => s.coins);
  const shown = useAnimatedNumber(coins);
  const exact = formatExact(coins);
  return (
    <div
      className={`hud-pill hud-pill--coins${shown !== coins ? ' is-counting' : ''}`}
      data-testid="hud-coins"
      data-value={coins}
      role="status"
      aria-label={`${exact} coins`}
      title={`${exact} coins`}
    >
      <CoinIcon size={20} />
      <span className="hud-pill__n" aria-hidden="true">
        {formatCompact(shown)}
      </span>
    </div>
  );
}

function Stars() {
  const stars = useProgress((s) => s.stars);
  const shown = useAnimatedNumber(stars, 500);
  const exact = formatExact(stars);
  return (
    <div
      className={`hud-pill hud-pill--stars${shown !== stars ? ' is-counting' : ''}`}
      data-testid="hud-stars"
      data-value={stars}
      role="status"
      aria-label={`${exact} lifetime stars`}
      title={`${exact} lifetime stars`}
    >
      <StarIcon size={20} />
      <span className="hud-pill__n" aria-hidden="true">
        {formatCompact(shown)}
      </span>
    </div>
  );
}

function LevelRing() {
  const xp = useProgress((s) => s.xp);
  const { level, into, needed } = levelForXp(xp);
  const pct = needed > 0 ? Math.min(1, into / needed) : 0;
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <button
      type="button"
      className="hud-btn hud-level"
      data-testid="hud-level"
      data-level={level}
      aria-label={`Level ${level}, ${into} of ${needed} XP to next level. Open stats`}
      onClick={() => useUI.getState().openPanel('stats')}
    >
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r={r} fill="#fff" stroke="var(--c-panel-2)" strokeWidth="5" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          stroke="var(--c-lilac)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          transform="rotate(-90 20 20)"
          className="hud-level__arc"
        />
        <text x="20" y="25" textAnchor="middle" className="hud-level__n">
          {level}
        </text>
      </svg>
    </button>
  );
}

function ClockChip() {
  const clock = useGameClock();
  const night = clock.phase === 'night' || clock.phase === 'dusk';
  const [time, ampm] = formatHour(clock.hour).split(' ');
  return (
    <div className="hud-chip hud-clock" role="status" aria-label={`${formatHour(clock.hour)}, ${clock.season}`} title={`${formatHour(clock.hour)}, ${clock.season}`}>
      <Icon name={night ? 'moon' : 'sun'} size={16} />
      <span aria-hidden="true">
        {time}
        <span className="hud-clock__ampm"> {ampm}</span>
      </span>
      <Icon name={SEASON_ICON[clock.season]} size={16} className={`hud-season hud-season--${clock.season}`} />
    </div>
  );
}

function StreakChip() {
  const streak = useQuests((s) => s.streak);
  const grace = streak.graceAvailable > 0;
  const label = `${streak.current}-day streak${grace ? ', grace day ready' : ''}${streak.usedGraceToday ? ', grace day used today' : ''}`;
  return (
    <div className={`hud-chip hud-streak${streak.current > 0 ? ' is-on' : ''}`} data-testid="hud-streak" data-value={streak.current} role="status" aria-label={label} title={label}>
      <Icon name="flame" size={18} />
      <span aria-hidden="true">{formatCompact(streak.current)}</span>
      <span className={`hud-grace${grace ? ' is-full' : ''}`} aria-hidden="true" title={grace ? 'Grace day ready' : 'Grace day used'} />
    </div>
  );
}

function ComboChip() {
  const today = useToday();
  const count = useQuests((s) => tasksCompletedOn(s, today));
  if (count < 2) return null;
  const mult = comboMultiplier(count);
  return (
    <div className="hud-chip hud-combo" data-testid="hud-combo" role="status" aria-label={`Combo: ${count} tasks today, times ${mult.toFixed(1)}`}>
      <Icon name="bolt" size={16} />
      <span aria-hidden="true">
        <span className="hud-combo__word">Combo </span>×{mult.toFixed(1)}
      </span>
    </div>
  );
}

/** Subtle "your home is being built" chip; disappears for good once the cottage is finished. */
function HomeChip() {
  const tasks = useProgress((s) => s.home.tasksBest);
  const hint = homeHintText(tasks);
  if (!hint) return null;
  const p = homeProgress(tasks);
  return (
    <button
      type="button"
      className="hud-home"
      data-testid="home-hint"
      data-remaining={p.toFinish}
      aria-label={`${hint} until your home is finished`}
      title={hint}
      onClick={() => useUI.getState().toast({ text: `${homeProgressText(tasks)}. Every finished task builds it!`, tone: 'info', ttlMs: 4000 })}
    >
      <span className="hud-chip hud-home__chip">
        <Icon name="house" size={16} />
        <span aria-hidden="true">
          {p.tasks}/{p.tasks + p.toFinish}
        </span>
      </span>
    </button>
  );
}

/**
 * "Ready to claim" chip: something is waiting in the Star Tree (a new island, a Star Blossom, any unlock).
 * One tap opens the Star Tree. On phones it shows a one-word label so the chip row still fits 360 px.
 */
export function ClaimChip() {
  // Re-read the tree whenever the wallet, the claimed set or the blossom track changes.
  useProgress((s) => s.stars);
  useProgress((s) => s.claimedUnlocks);
  useProgress((s) => s.blossoms);
  const info = claimSummary(availableUnlocks());
  if (!info) return null;
  return (
    <button
      type="button"
      className="hud-claim"
      data-testid="hud-claim"
      data-kind={info.kind}
      data-count={info.count}
      aria-label={info.aria}
      title={info.label}
      onClick={() => useUI.getState().openPanel('starTree')}
    >
      <span className="hud-chip hud-claim__chip">
        <Icon name={info.kind === 'island' ? 'boat' : info.kind === 'blossom' ? 'flower' : 'sparkle'} size={16} />
        <span className="hud-claim__long" aria-hidden="true">
          {info.label}
        </span>
        <span className="hud-claim__short" aria-hidden="true">
          {info.short}
        </span>
        {info.count > 1 && (
          <span className="hud-claim__count" aria-hidden="true">
            {formatCompact(info.count)}
          </span>
        )}
      </span>
    </button>
  );
}

function NextUp() {
  const tasks = useQuests((s) => s.tasks);
  const today = useToday();
  const openPanel = useUI((s) => s.openPanel);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const [checking, setChecking] = useState<string | null>(null);
  const next = useMemo(() => selectNextUp({ tasks }, today), [tasks, today]);

  if (!next) {
    return (
      <button type="button" className="hud-nextup hud-nextup--clear" onClick={() => setQuickAdd(true)}>
        <Icon name="sparkle" size={18} />
        <span>All clear! Add something?</span>
      </button>
    );
  }

  return (
    <div className={`hud-nextup${checking === next.id ? ' is-checking' : ''}`} role="group" aria-label="Next up">
      <TaskCheckbox
        checked={checking === next.id}
        label={`Complete “${next.title}”`}
        testId="next-up-check"
        onCheck={() =>
          completeWithFlourish(next.id, () => {
            bus.emit('ui:sfx', { name: 'complete' });
            setChecking(next.id);
          })
        }
      />
      <button type="button" className="hud-nextup__title" onClick={() => openPanel('taskEditor', { taskId: next.id })} title={`Edit “${next.title}”`}>
        <span className="hud-nextup__kicker">Next up<span className="sr-only">:</span></span>
        <span className="hud-nextup__text">{next.title}</span>
      </button>
    </div>
  );
}

export function Hud() {
  return (
    <header className="hud" aria-label="Island status">
      {/* Wallet + level on the left, clock top-right, status chips on their own right-aligned row (wraps on phones). */}
      <div className="hud-top">
        <div className="hud-left">
          <MenuButton />
          <div className="hud-wallet">
            <Coins />
            <Stars />
          </div>
          <LevelRing />
        </div>
        <ClockChip />
        <div className="hud-chips">
          <ClaimChip />
          <SeasonsHudChip />
          <ComboChip />
          <HomeChip />
          <StreakChip />
        </div>
      </div>
      <NextUp />
    </header>
  );
}
