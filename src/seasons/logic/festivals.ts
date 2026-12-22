/**
 * Festival windows and quest steps (pure). OWNER: seasons.
 *
 * A festival starts a fixed number of days into its season, and the season comes from the game's own
 * `seasonOf`, so in the southern hemisphere every festival moves with the seasons. Progress is never stored:
 * it is derived from the completion log for the days of the festival, so undoing a task takes back exactly
 * what it added. Only what the player has already collected is remembered (and never taken back).
 */
import type { FestivalDef, FestivalStepDef } from '../../content';
import { addDays, dayKeyToMs, seasonOf } from '../../core/time';
import type { CompletionRecord, DayKey, Season } from '../../core/types';

export type Hemisphere = 'north' | 'south';

export interface FestivalOccurrence {
  festival: FestivalDef;
  /** First and last day, both included. */
  start: DayKey;
  end: DayKey;
}

const yearOf = (day: DayKey): number => Number(day.slice(0, 4));
const monthStart = (year: number, month: number): DayKey => `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;

/** First day of a season that begins in calendar year `year`. */
export function seasonStart(season: Season, year: number, hemisphere: Hemisphere): DayKey {
  for (let m = 1; m <= 12; m++) {
    const first = monthStart(year, m);
    if (seasonOf(dayKeyToMs(first), hemisphere) !== season) continue;
    if (seasonOf(dayKeyToMs(addDays(first, -1)), hemisphere) !== season) return first;
  }
  return monthStart(year, 1);
}

/** The occurrence whose season begins in `year` (a winter one may end in the next year). */
export function occurrenceIn(festival: FestivalDef, year: number, hemisphere: Hemisphere): FestivalOccurrence {
  const start = addDays(seasonStart(festival.season, year, hemisphere), festival.startOffset);
  return { festival, start, end: addDays(start, festival.days - 1) };
}

/** Occurrences that touch [from, to], in date order. */
export function occurrencesBetween(festivals: readonly FestivalDef[], from: DayKey, to: DayKey, hemisphere: Hemisphere): FestivalOccurrence[] {
  const out: FestivalOccurrence[] = [];
  for (let y = yearOf(from) - 1; y <= yearOf(to); y++) {
    for (const f of festivals) {
      const o = occurrenceIn(f, y, hemisphere);
      if (o.end >= from && o.start <= to) out.push(o);
    }
  }
  return out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

export function festivalOn(festivals: readonly FestivalDef[], day: DayKey, hemisphere: Hemisphere): FestivalOccurrence | null {
  return occurrencesBetween(festivals, day, day, hemisphere)[0] ?? null;
}

/** The next festivals that start after `day`, soonest first (there is always a next one). */
export function upcomingFestivals(festivals: readonly FestivalDef[], day: DayKey, hemisphere: Hemisphere, limit = festivals.length): FestivalOccurrence[] {
  return occurrencesBetween(festivals, addDays(day, 1), addDays(day, 380), hemisphere)
    .filter((o) => o.start > day)
    .slice(0, limit);
}

export const occurrenceId = (o: Pick<FestivalOccurrence, 'start'> & { festival: Pick<FestivalDef, 'id'> }): string => `${o.festival.id}:${o.start}`;

type Counted = Pick<CompletionRecord, 'dayKey' | 'category' | 'size' | 'goalId'>;

/** How far a step is, capped at its target. `completions` must already be limited to the festival's days. */
export function stepProgress(step: FestivalStepDef, completions: readonly Counted[]): number {
  let n = 0;
  switch (step.kind) {
    case 'count':
      n = completions.length;
      break;
    case 'category':
      n = completions.filter((c) => step.categories?.includes(c.category)).length;
      break;
    case 'size':
      n = completions.filter((c) => step.sizes?.includes(c.size)).length;
      break;
    case 'goalStep':
      n = completions.filter((c) => c.goalId !== null || c.size === 'L').length;
      break;
    case 'days':
      n = new Set(completions.map((c) => c.dayKey)).size;
      break;
    case 'variety':
      n = new Set(completions.map((c) => c.category)).size;
      break;
  }
  return Math.min(step.target, n);
}

export interface StepView {
  step: FestivalStepDef;
  progress: number;
  done: boolean;
  claimed: boolean;
}

/** Every step with its progress. A collected step stays finished whatever is undone later. */
export function stepViews(festival: FestivalDef, completions: readonly Counted[], claimed: readonly string[]): StepView[] {
  return festival.steps.map((step) => {
    const isClaimed = claimed.includes(step.id);
    const progress = isClaimed ? step.target : stepProgress(step, completions);
    return { step, progress, done: progress >= step.target, claimed: isClaimed };
  });
}

export function completionsBetween<T extends { dayKey: DayKey }>(all: readonly T[], from: DayKey, to: DayKey): T[] {
  const out: T[] = [];
  // The log is in date order; walk back from the newest and stop once we are before the window.
  for (let i = all.length - 1; i >= 0; i--) {
    const d = all[i].dayKey;
    if (d < from) break;
    if (d <= to) out.push(all[i]);
  }
  return out.reverse();
}
