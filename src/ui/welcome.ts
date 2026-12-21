/**
 * Welcome-back logic (pure where it can be): which day a card is owed for, what it says about the streak,
 * and what is ready to claim. The card itself is WelcomeBack.tsx; the HUD chip shares `claimSummary`.
 */
import { addDays } from '../core/time';
import type { DayKey, StreakState, UnlockNode } from '../core/types';
import { isBlossomNodeId } from '../progression';
import { BACKUP_NUDGE_DAYS, useComfort, type ComfortPrefs } from './comfort';

/* ---------------- streak wording ---------------- */

export type StreakMood = 'counted' | 'going' | 'grace' | 'fresh' | 'new';

export interface StreakLine {
  mood: StreakMood;
  text: string;
  /** True when the banked grace day is what keeps the streak alive today. */
  graceProtecting: boolean;
}

const days = (n: number) => `${n}-day streak`;

/**
 * One kind sentence about the streak for the first open of a day. Never a warning: a streak that is not
 * running is a fresh start, and a grace day is something that is looking after the player.
 */
export function streakLine(streak: StreakState, today: DayKey): StreakLine {
  const last = streak.lastActiveDay;
  if (streak.current <= 0 || !last) {
    return streak.best > 0
      ? { mood: 'fresh', graceProtecting: false, text: 'A fresh start is waiting: the first thing you finish begins a new streak.' }
      : { mood: 'new', graceProtecting: false, text: 'Finish anything, any day, and a streak begins. No rush.' };
  }
  if (last === today) {
    return streak.usedGraceToday
      ? { mood: 'counted', graceProtecting: false, text: `${days(streak.current)}: your grace day carried it, and today already counts.` }
      : { mood: 'counted', graceProtecting: false, text: `${days(streak.current)}, and today already counts.` };
  }
  if (last === addDays(today, -1)) {
    const tail = streak.graceAvailable > 0 ? ' Your grace day is tucked away too, so there is no rush.' : '';
    return { mood: 'going', graceProtecting: false, text: `${days(streak.current)}. One finished task today keeps it growing.${tail}` };
  }
  // Still alive with a gap of a day: only a banked grace day can do that.
  return {
    mood: 'grace',
    graceProtecting: true,
    text: `Your grace day is looking after your ${days(streak.current)}. Finish anything today and it carries on.`
  };
}

/* ---------------- ready to claim ---------------- */

export type ClaimKind = 'island' | 'blossom' | 'generic';

export interface ClaimSummary {
  kind: ClaimKind;
  /** How many unlocks are waiting in the Star Tree. */
  count: number;
  /** "New island ready!" */
  label: string;
  /** Phone-width version: "Island!" */
  short: string;
  /** Accessible name of the HUD chip. */
  aria: string;
}

/** What the HUD chip says for the unlocks waiting in the Star Tree; null when there are none. */
export function claimSummary(nodes: readonly UnlockNode[]): ClaimSummary | null {
  const count = nodes.length;
  if (count === 0) return null;
  const more = count > 1 ? `, ${count} things to claim in all` : '';
  const island = nodes.find((n) => n.kind === 'island');
  if (island) {
    return { kind: 'island', count, label: 'New island ready!', short: 'Island!', aria: `New island ready: ${island.label}${more}. Open the Star Tree` };
  }
  if (nodes.some((n) => isBlossomNodeId(n.id))) {
    return { kind: 'blossom', count, label: 'Star Blossom ready!', short: 'Blossom!', aria: `Star Blossom ready${more}. Open the Star Tree` };
  }
  const first = nodes[0]!;
  return {
    kind: 'generic',
    count,
    label: count > 1 ? `${count} unlocks ready!` : 'Unlock ready!',
    short: 'Claim!',
    aria: `${count > 1 ? `${count} unlocks ready` : `Unlock ready: ${first.label}`}. Open the Star Tree`
  };
}

/** Short names of what is waiting in the Star Tree, for the welcome card ("Blossom Key, Star Blossom 2 and 1 more"). */
export function claimNames(nodes: readonly UnlockNode[], max = 2): string {
  const names = nodes.slice(0, max).map((n) => n.label);
  const rest = nodes.length - names.length;
  if (rest > 0) names.push(`${rest} more`);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/* ---------------- which day is a card owed for ---------------- */

/**
 * A save with something worth keeping (so a backup nudge makes sense and a play day counts).
 * A couple of tutorial tasks is not "real content" yet.
 */
export function hasRealContent(q: { tasks: readonly unknown[]; completions: readonly unknown[]; goals: readonly unknown[] }): boolean {
  return q.tasks.length >= 5 || q.completions.length >= 3 || q.goals.length >= 1;
}

/**
 * Record that the game is open on `today`. The first time on a new day this owes a welcome-back card
 * (when `owed`), and counts a day of play toward the backup nudge (when the save has real content).
 * Returns the patch that was applied (empty when the day was already known).
 */
export function noteDayOpened(today: DayKey, opts: { owed: boolean; realContent: boolean }): Partial<ComfortPrefs> {
  const c = useComfort.getState();
  if (c.lastOpenDay === today) return {};
  const patch: Partial<ComfortPrefs> = { lastOpenDay: today };
  if (opts.owed) patch.welcomeFor = today;
  if (opts.realContent) patch.playDaysSinceBackup = c.playDaysSinceBackup + 1;
  c.setComfort(patch);
  return patch;
}

/** True while today's welcome-back card has not been put away. */
export function welcomeOwed(c: Pick<ComfortPrefs, 'welcomeFor' | 'welcomeSeen'>, today: DayKey): boolean {
  return c.welcomeFor === today && c.welcomeSeen !== today;
}

/** The gentle "export a backup" line: at most every BACKUP_NUDGE_DAYS days of play, only with real content. */
export function backupNudgeDue(c: Pick<ComfortPrefs, 'playDaysSinceBackup'>, realContent: boolean): boolean {
  return realContent && c.playDaysSinceBackup >= BACKUP_NUDGE_DAYS;
}

/** Put today's card away. If it carried the backup nudge, the nudge has had its turn for another stretch. */
export function dismissWelcome(today: DayKey, nudgeShown: boolean): void {
  const c = useComfort.getState();
  const patch: Partial<ComfortPrefs> = { welcomeSeen: today };
  if (nudgeShown) patch.playDaysSinceBackup = 0;
  c.setComfort(patch);
}

/** "Good morning" / "Good afternoon" / "Good evening" / "Welcome back" (late at night). */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning!';
  if (hour >= 12 && hour < 17) return 'Good afternoon!';
  if (hour >= 17 && hour < 22) return 'Good evening!';
  return 'Welcome back!';
}
