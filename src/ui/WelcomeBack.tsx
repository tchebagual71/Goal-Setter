/**
 * Welcome-back card: on the first open of a new day, one warm look at what is waiting.
 *
 * It is not a modal. There is no backdrop and nothing is blocked: a tap anywhere else puts the card away
 * AND does what that tap was for, so "+" is still one tap and adding a task is still two.
 * Shown once per day (remembered in the save); never on a brand-new save or during onboarding.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getVillager } from '../content';
import { bus } from '../core/events';
import { downloadSave } from '../core/save';
import { useSettings } from '../core/settings';
import { now } from '../core/time';
import type { PanelId } from '../core/types';
import { Button, IconButton } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { availableUnlocks, useProgress } from '../progression';
import { selectAnytimeTasks, selectTodayTasks, useQuests } from '../quests';
import { SeasonsWelcomeRow } from '../seasons';
import { selectTrackedQuests, useVillagers } from '../villagers';
import { noteExported, useComfort } from './comfort';
import { pluralize, useToday } from './hooks';
import { Icon } from './icons';
import { useUILocal } from './store';
import { backupNudgeDue, claimNames, dismissWelcome, greeting, hasRealContent, streakLine, welcomeOwed } from './welcome';

const MAX_TITLES = 3;

export function WelcomeBack() {
  const today = useToday();
  const owed = useComfort((s) => welcomeOwed(s, today));
  const onboarded = useSettings((s) => s.settings.onboarded);
  const covered = useUI((s) => s.panel !== null || s.quickAddOpen || s.decorating);
  const menuOpen = useUILocal((s) => s.menuOpen);
  const talking = useVillagers((s) => s.talkingTo !== null);
  const hidden = covered || menuOpen || talking;
  const visible = owed && onboarded && !hidden;
  const wasVisible = useRef(false);

  // Once the player has seen the card, opening anything else (a keyboard shortcut, a villager) counts as "seen".
  useEffect(() => {
    if (visible) wasVisible.current = true;
    else if (owed && onboarded && hidden && wasVisible.current) dismissWelcome(today, false);
    if (!owed) wasVisible.current = false;
  }, [visible, owed, onboarded, hidden, today]);

  if (!visible) return null;
  return <WelcomeCard today={today} />;
}

function WelcomeCard({ today }: { today: string }) {
  const tasks = useQuests((s) => s.tasks);
  const questStreak = useQuests((s) => s.streak);
  const real = useQuests(hasRealContent);
  const quests = useVillagers((s) => s.quests);
  // Re-read the Star Tree whenever the wallet or the claimed set changes.
  useProgress((s) => s.stars);
  useProgress((s) => s.claimedUnlocks);
  useProgress((s) => s.blossoms);
  const playDays = useComfort((s) => s.playDaysSinceBackup);
  const ref = useRef<HTMLElement>(null);
  const [nudgeHidden, setNudgeHidden] = useState(false);

  const todayTasks = useMemo(() => selectTodayTasks({ tasks }, today), [tasks, today]);
  const anytime = useMemo(() => selectAnytimeTasks({ tasks }, today), [tasks, today]);
  const streak = streakLine(questStreak, today);
  const tracked = selectTrackedQuests({ quests }, today);
  const readyQuests = tracked.filter((q) => q.status === 'complete');
  const goingQuests = tracked.filter((q) => q.status !== 'complete');
  const unlocks = availableUnlocks();
  const nudge = backupNudgeDue({ playDaysSinceBackup: playDays }, real) && !nudgeHidden;
  // The nudge has had its turn once it was on screen, whichever way the card goes away.
  const nudgeShown = useRef(false);
  if (nudge) nudgeShown.current = true;

  const close = useCallback(() => dismissWelcome(today, nudgeShown.current), [today]);

  // Sit just under the HUD, however many rows it currently takes.
  useEffect(() => {
    const place = () => {
      const hud = document.querySelector('.hud');
      const el = ref.current;
      if (!hud || !el) return;
      const bottom = hud.getBoundingClientRect().bottom;
      if (bottom > 0) el.style.setProperty('--wb-top', `${Math.round(bottom + 8)}px`);
    };
    place();
    window.addEventListener('resize', place);
    // The chip row can wrap (a claim arrives, the wallet grows) without the window changing size.
    const hud = document.querySelector('.hud');
    const watch = typeof ResizeObserver === 'undefined' || !hud ? null : new ResizeObserver(place);
    if (hud) watch?.observe(hud);
    return () => {
      window.removeEventListener('resize', place);
      watch?.disconnect();
    };
  }, []);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    // A tap anywhere outside puts the card away without swallowing the tap.
    const onDown = (e: PointerEvent) => {
      const el = ref.current;
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [close]);

  const go = (panel: PanelId) => {
    close();
    useUI.getState().openPanel(panel);
  };
  const add = () => {
    close();
    bus.emit('ui:sfx', { name: 'pop' });
    useUI.getState().setQuickAdd(true);
  };

  const extra = todayTasks.length - MAX_TITLES;
  const hasClaims = unlocks.length > 0 || readyQuests.length > 0;

  return (
    <section ref={ref} className="wb-card" data-testid="welcome-back" role="dialog" aria-modal="false" aria-labelledby="wb-title" tabIndex={-1}>
      <header className="wb-head">
        <div className="wb-head__text">
          <h2 className="wb-title" id="wb-title">
            {greeting(new Date(now()).getHours())}
          </h2>
          <p className="wb-sub">Your island is just as you left it.</p>
        </div>
        <IconButton label="Close welcome card" className="wb-close" data-testid="welcome-close" sfx="close" onClick={close}>
          <Icon name="close" size={18} />
        </IconButton>
      </header>

      <div className="wb-body">
        <div className="wb-row" data-testid="welcome-today" data-count={todayTasks.length}>
          <span className="wb-row__icon wb-row__icon--today" aria-hidden="true">
            <Icon name="list" size={18} />
          </span>
          <div className="wb-row__text">
            {todayTasks.length > 0 ? (
              <>
                <strong>{pluralize(todayTasks.length, 'quest')} on Today</strong>
                <ul className="wb-list">
                  {todayTasks.slice(0, MAX_TITLES).map((t) => (
                    <li key={t.id}>{t.title}</li>
                  ))}
                  {extra > 0 && <li className="wb-list__more">and {extra} more</li>}
                </ul>
              </>
            ) : anytime.length > 0 ? (
              <>
                <strong>Nothing set for today</strong>
                <span>{pluralize(anytime.length, 'anytime quest')} whenever you feel like it.</span>
              </>
            ) : (
              <>
                <strong>Your list is clear</strong>
                <span>Add something whenever you like.</span>
              </>
            )}
          </div>
        </div>

        <SeasonsWelcomeRow onOpen={close} />
        <div className="wb-row" data-testid="welcome-streak" data-mood={streak.mood}>
          <span className={`wb-row__icon wb-row__icon--streak${streak.graceProtecting ? ' is-grace' : ''}`} aria-hidden="true">
            <Icon name={streak.graceProtecting ? 'heart' : 'flame'} size={18} />
          </span>
          <div className="wb-row__text">
            <span>{streak.text}</span>
          </div>
        </div>

        {goingQuests.length > 0 && (
          <div className="wb-row" data-testid="welcome-bonus">
            <span className="wb-row__icon wb-row__icon--bonus" aria-hidden="true">
              <Icon name="chat" size={18} />
            </span>
            <div className="wb-row__text">
              <strong>Today's bonus quests</strong>
              <ul className="wb-list">
                {goingQuests.map((q) => (
                  <li key={q.id}>
                    {getVillager(q.villagerId)?.name ?? 'A neighbor'}: {q.title}
                    {q.progress > 0 ? ` (${Math.min(q.progress, q.target)}/${q.target})` : ''}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {hasClaims && (
          <div className="wb-row" data-testid="welcome-claims">
            <span className="wb-row__icon wb-row__icon--claim" aria-hidden="true">
              <Icon name="sparkle" size={18} />
            </span>
            <div className="wb-row__text">
              <strong>Ready to claim</strong>
              <ul className="wb-list">
                {unlocks.length > 0 && <li>Star Tree: {claimNames(unlocks)}</li>}
                {readyQuests.length > 0 && <li>{pluralize(readyQuests.length, 'bonus quest reward')}</li>}
              </ul>
            </div>
          </div>
        )}

        {nudge && (
          <div className="wb-row wb-row--nudge" data-testid="welcome-backup">
            <span className="wb-row__icon wb-row__icon--backup" aria-hidden="true">
              <Icon name="download" size={18} />
            </span>
            <div className="wb-row__text">
              <span>Your island has grown. Want a backup copy to keep somewhere safe? Entirely up to you.</span>
              <div className="wb-nudge__actions">
                <Button
                  small
                  variant="secondary"
                  data-testid="welcome-backup-export"
                  onClick={() => {
                    downloadSave();
                    noteExported(now());
                    setNudgeHidden(true);
                  }}
                >
                  Export a backup
                </Button>
                <Button
                  small
                  variant="ghost"
                  data-testid="welcome-backup-later"
                  onClick={() => {
                    useComfort.getState().setComfort({ playDaysSinceBackup: 0 });
                    setNudgeHidden(true);
                  }}
                >
                  Not now
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <footer className="wb-actions">
        {todayTasks.length > 0 || anytime.length > 0 ? (
          <Button data-testid="welcome-open-quests" sfx={null} onClick={() => go('questLog')}>
            <Icon name="list" size={18} /> Quest log
          </Button>
        ) : (
          <Button data-testid="welcome-add" sfx={null} onClick={add}>
            <Icon name="plus" size={18} /> Add a task
          </Button>
        )}
        {unlocks.length > 0 && (
          <Button variant="lemon" data-testid="welcome-open-startree" sfx={null} onClick={() => go('starTree')}>
            <Icon name="tree" size={18} /> Star Tree
          </Button>
        )}
        {tracked.length > 0 && (
          <Button variant="secondary" data-testid="welcome-open-bonus" sfx={null} onClick={() => go('villagerQuests')}>
            <Icon name="chat" size={18} /> Bonus quests
          </Button>
        )}
      </footer>
    </section>
  );
}
