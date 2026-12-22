/**
 * Seasons store: festival tokens and quest line, travelers, the weekly gazette. OWNER: seasons.
 * Festival and visitor progress is derived from the quests completion log (see logic/festivals.ts), so undo is
 * exact; this store only remembers what was collected, exchanged, seen and printed.
 */
import { create } from 'zustand';
import { VISITOR_QUEST_COINS, type FestivalDef, type VisitorDef, type VisitorQuestDef } from '../content';
import { markDirty, registerSlice } from '../core/save';
import { addDays, daysBetween, isValidDayKey, todayKey } from '../core/time';
import type { CompletionRecord, DayKey, ItemId } from '../core/types';
import { isUnpaidRepeat } from '../quests';
import { upcomingBirthdays } from '../villagers';
import { env } from './env';
import { completionsBetween, festivalOn, occurrenceId, stepViews, upcomingFestivals, type FestivalOccurrence, type StepView } from './logic/festivals';
import { composeIssue, dueIssue, type AheadEntry, type DiaryEvent, type GazetteIssue } from './logic/gazette';
import { offerFor, visitorOn, visitorQuestProgress, type VisitOffer } from './logic/visitors';

export interface FestivalLine {
  festivalId: string;
  start: DayKey;
  end: DayKey;
  /** Ids of collected steps. Never taken back. */
  claimed: string[];
  /** The festival is over and any finished step was paid out. */
  settled: boolean;
}

export interface VisitRecord {
  day: DayKey;
  visitorId: string;
  offer: VisitOffer;
  /** The player has talked to them. */
  met: boolean;
  /** Bought, traded or thanked. One deal per visit. */
  done: boolean;
}

export interface SeasonsPersisted {
  /** Festival tokens in the pouch. One kind for all festivals; they never expire. */
  tokens: number;
  tokensEarned: number;
  /** First day this module knew the save (null until the first refresh). */
  since: DayKey | null;
  /** Makes the travelers' timetable this island's own. 0 = not drawn yet. */
  seed: number;
  /** Quest lines by occurrence id ("petal-parade:2027-03-25"). */
  lines: Record<string, FestivalLine>;
  visits: VisitRecord[];
  diary: DiaryEvent[];
  /** First day of the week for the gazette and the calendar (0 = Sunday). */
  weekStart: number;
  issues: GazetteIssue[];
  /** Number of the newest issue the player has opened. */
  readIssue: number;
}

/** What a refresh changed, for one combined notice (init.ts). */
export interface RefreshNews {
  firstDay: boolean;
  festival: FestivalDef | null;
  visitor: VisitorDef | null;
  issue: GazetteIssue | null;
  /** Tokens paid for finished steps of a festival that has ended. */
  settled: { festival: string; tokens: number } | null;
  /** A thank-you that a visitor left behind. */
  leftBehind: { visitor: string; itemId: ItemId } | null;
}

export type Outcome = 'ok' | 'closed' | 'short' | 'owned' | 'none';

export interface SeasonsState extends SeasonsPersisted {
  /** The day the module last looked at the calendar. */
  day: DayKey;
  /** Call on load and whenever the day changes. Idempotent within a day. */
  refresh: () => RefreshNews;
  /** Collect the tokens of a finished step of the festival that is on. Returns the tokens paid (0 = nothing to collect). */
  claimStep: (stepId: string) => number;
  /** Exchange tokens for an item of the festival that is on. */
  exchange: (itemId: ItemId) => Outcome;
  meetVisitor: () => void;
  buyFromVisitor: () => Outcome;
  tradeWithVisitor: (give: ItemId) => Outcome;
  claimVisitorQuest: () => Outcome;
  setWeekStart: (day: number) => void;
  markGazetteRead: () => void;
  noteDiary: (e: DiaryEvent) => void;
  /** Take items that an undone task had brought back out of the diary. */
  forgetItems: (day: DayKey, itemIds: readonly ItemId[]) => void;
}

const DIARY_CAP = 600;
const ISSUES_CAP = 156;
const VISITS_CAP = 220;
const LINES_CAP = 40;

function freshPersisted(): SeasonsPersisted {
  return { tokens: 0, tokensEarned: 0, since: null, seed: 0, lines: {}, visits: [], diary: [], weekStart: 1, issues: [], readIssue: 0 };
}

/* ------------------------------------------------------------------ */
/* Derived views                                                       */
/* ------------------------------------------------------------------ */

/** Completions that count for quests: real ones, not the unpaid same-day repeats of a recurring task. */
export function countingCompletions(from: DayKey, to: DayKey): CompletionRecord[] {
  return completionsBetween(env.completions(), from, to).filter((c) => !isUnpaidRepeat(c.reward));
}

export function currentFestival(day: DayKey = todayKey(), hemisphere = env.hemisphere()): FestivalOccurrence | null {
  return festivalOn(env.festivals(), day, hemisphere);
}

export function nextFestivals(day: DayKey = todayKey(), limit = 8): FestivalOccurrence[] {
  return upcomingFestivals(env.festivals(), day, env.hemisphere(), limit);
}

/** The steps of an occurrence with the player's progress. */
export function lineSteps(s: Pick<SeasonsPersisted, 'lines'>, o: FestivalOccurrence): StepView[] {
  return stepViews(o.festival, countingCompletions(o.start, o.end), s.lines[occurrenceId(o)]?.claimed ?? []);
}

export function claimableSteps(s: Pick<SeasonsPersisted, 'lines'>, day: DayKey = todayKey()): StepView[] {
  const o = currentFestival(day);
  return o ? lineSteps(s, o).filter((v) => v.done && !v.claimed) : [];
}

export interface VisitView {
  visit: VisitRecord;
  visitor: VisitorDef;
  quest: (VisitorQuestDef & { progress: number; complete: boolean }) | null;
}

export function visitView(visit: VisitRecord): VisitView | null {
  const visitor = env.visitors().find((v) => v.id === visit.visitorId);
  if (!visitor) return null;
  const q = visit.offer.kind === 'quest' ? env.visitorQuests().find((x) => x.id === visit.offer.questId) : undefined;
  if (!q) return { visit, visitor, quest: null };
  const progress = visit.done ? q.target : visitorQuestProgress(q, countingCompletions(visit.day, visit.day));
  return { visit, visitor, quest: { ...q, progress, complete: progress >= q.target } };
}

export function visitToday(s: Pick<SeasonsPersisted, 'visits'>, day: DayKey = todayKey()): VisitView | null {
  const visit = s.visits.find((v) => v.day === day);
  return visit ? visitView(visit) : null;
}

export const unreadIssue = (s: Pick<SeasonsPersisted, 'issues' | 'readIssue'>): GazetteIssue | null => {
  const last = s.issues[s.issues.length - 1];
  return last && last.number > s.readIssue ? last : null;
};

/** Things waiting in the Seasons panel (for a menu badge). */
export function seasonsBadgeCount(s: SeasonsPersisted, day: DayKey = todayKey()): number {
  const v = visitToday(s, day);
  return claimableSteps(s, day).length + (unreadIssue(s) ? 1 : 0) + (v?.quest?.complete && !v.visit.done ? 1 : 0);
}

/** What is on in the days after `from`: the next festival, birthdays of neighbors, days with due tasks. */
export function lookAhead(from: DayKey): AheadEntry[] {
  const out: AheadEntry[] = [];
  const until = addDays(from, 7);
  const now = currentFestival(from);
  const next = now ?? nextFestivals(from, 1)[0];
  if (next) out.push({ kind: 'festival', day: next.start, festivalId: next.festival.id });
  for (const b of upcomingBirthdays(env.neighbors(), from, 3)) if (b.inDays <= 14) out.push({ kind: 'birthday', day: b.day, villagerId: b.villagerId });
  const due = new Map<DayKey, { count: number; first: string }>();
  for (const t of env.tasks()) {
    if (t.status !== 'open' || !t.dueDate || t.dueDate < from || t.dueDate > until) continue;
    const e = due.get(t.dueDate);
    if (e) e.count++;
    else due.set(t.dueDate, { count: 1, first: t.title });
  }
  for (const [day, e] of due) out.push({ kind: 'tasks', day, ...e });
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

const NO_NEWS: RefreshNews = { firstDay: false, festival: null, visitor: null, issue: null, settled: null, leftBehind: null };
const cap = <T>(a: T[], n: number): T[] => (a.length > n ? a.slice(a.length - n) : a);

/** The random seed of a new island. Everything after it is deterministic. */
let drawSeed = (): number => 1 + Math.floor(Math.random() * 0x7ffffffe);
export function setSeedSource(fn: () => number): void {
  drawSeed = fn;
}

export const useSeasons = create<SeasonsState>()((set, get) => {
  const finishVisit = (visit: VisitRecord): void => set({ visits: get().visits.map((v) => (v.day === visit.day ? { ...v, met: true, done: true } : v)) });
  const openVisit = (kind: VisitOffer['kind']): VisitRecord | null => {
    const v = get().visits.find((x) => x.day === todayKey());
    return v && !v.done && v.offer.kind === kind ? v : null;
  };

  return {
    ...freshPersisted(),
    day: '',

    refresh: () => {
      const today = todayKey();
      const news: RefreshNews = { ...NO_NEWS };
      const patch: Partial<SeasonsPersisted> = {};
      let s: SeasonsPersisted = get();
      const put = (p: Partial<SeasonsPersisted>): void => {
        Object.assign(patch, p);
        s = { ...s, ...p };
      };

      if (s.seed === 0) put({ seed: drawSeed() });
      if (s.since === null) {
        // An island that was here before this module gets its first gazette about the week just gone.
        const log = env.completions();
        const before = log.some((c) => c.dayKey < today);
        put({ since: before ? addDays(today, -7) : today });
      }
      const since = s.since ?? today;
      news.firstDay = since === today;

      /* festivals that have ended: finished steps are paid out, whatever was not finished comes back next year */
      const lines = { ...s.lines };
      let linesChanged = false;
      let paid = 0;
      for (const [id, line] of Object.entries(lines)) {
        if (line.settled || line.end >= today) continue;
        const festival = env.festivals().find((f) => f.id === line.festivalId);
        const ready = festival ? stepViews(festival, countingCompletions(line.start, line.end), line.claimed).filter((v) => v.done && !v.claimed) : [];
        const sum = ready.reduce((n, v) => n + v.step.tokens, 0);
        lines[id] = { ...line, claimed: [...line.claimed, ...ready.map((v) => v.step.id)], settled: true };
        linesChanged = true;
        if (sum > 0 && festival) {
          paid += sum;
          news.settled = { festival: festival.name, tokens: sum };
          put({ diary: [...s.diary, { day: line.end, kind: 'tokens', festivalId: line.festivalId, amount: sum }] });
        }
      }
      if (paid > 0) put({ tokens: s.tokens + paid, tokensEarned: s.tokensEarned + paid });

      /* the festival that is on */
      const now = currentFestival(today);
      if (now) {
        const id = occurrenceId(now);
        if (!lines[id]) {
          lines[id] = { festivalId: now.festival.id, start: now.start, end: now.end, claimed: [], settled: false };
          linesChanged = true;
          news.festival = now.festival;
        }
      }
      if (linesChanged) {
        const kept = Object.entries(lines).sort(([, a], [, b]) => (a.start < b.start ? -1 : 1));
        put({ lines: Object.fromEntries(cap(kept, LINES_CAP)) });
      }

      /* travelers: a finished quest that was not collected is left in the bag */
      const owed: { visitor: VisitorDef; itemId: ItemId }[] = [];
      const visits = s.visits.map((v) => {
        if (v.day >= today || v.done || v.offer.kind !== 'quest') return v;
        const view = visitView(v);
        if (!view?.quest?.complete) return v;
        owed.push({ visitor: view.visitor, itemId: v.offer.itemId });
        return { ...v, done: true };
      });
      if (owed.length > 0) put({ visits });
      if (!s.visits.some((v) => v.day === today)) {
        const visitor = visitorOn(env.visitors(), today, s.seed, since);
        if (visitor) {
          const offer = offerFor(visitor, env.visitors().map((v) => v.souvenir), env.visitorQuests(), today, s.seed, {
            owns: env.owns,
            canTrade: env.tradeables().length > 0
          });
          put({ visits: cap([...s.visits, { day: today, visitorId: visitor.id, offer, met: false, done: false }], VISITS_CAP) });
          news.visitor = visitor;
        }
      }

      /* the gazette */
      const last = s.issues[s.issues.length - 1];
      const due = dueIssue(last?.to ?? null, since, today, s.weekStart);
      if (due) {
        const issue = composeIssue({
          number: (last?.number ?? 0) + 1,
          ...due,
          completions: env.completions(),
          goals: env.goals(),
          diary: s.diary,
          visits: s.visits,
          streak: env.streak(),
          ahead: lookAhead(today),
          names: {
            villager: env.villagerName,
            island: env.islandName,
            festival: (id) => env.festivals().find((f) => f.id === id)?.name ?? 'the festival',
            item: (id) => env.item(id) ?? null
          }
        });
        // The diary has been told; keep only what belongs to the next issue.
        put({ issues: cap([...s.issues, issue], ISSUES_CAP), diary: s.diary.filter((e) => e.day > due.to) });
        news.issue = issue;
      }

      set({ ...patch, day: today });
      for (const o of owed) {
        env.give([o.itemId], VISITOR_QUEST_COINS, 'quest');
        news.leftBehind = { visitor: o.visitor.name, itemId: o.itemId };
      }
      return news;
    },

    claimStep: (stepId) => {
      const s = get();
      const o = currentFestival();
      if (!o) return 0;
      const view = lineSteps(s, o).find((v) => v.step.id === stepId);
      if (!view || !view.done || view.claimed) return 0;
      const id = occurrenceId(o);
      const line = s.lines[id] ?? { festivalId: o.festival.id, start: o.start, end: o.end, claimed: [], settled: false };
      const amount = view.step.tokens;
      set({
        lines: { ...s.lines, [id]: { ...line, claimed: [...line.claimed, stepId] } },
        tokens: s.tokens + amount,
        tokensEarned: s.tokensEarned + amount,
        diary: cap([...s.diary, { day: todayKey(), kind: 'tokens', festivalId: o.festival.id, amount }], DIARY_CAP)
      });
      return amount;
    },

    exchange: (itemId) => {
      const s = get();
      const offer = currentFestival()?.festival.stall.find((x) => x.itemId === itemId);
      const item = env.item(itemId);
      if (!offer || !item) return 'closed';
      if (item.outfit && env.owns(itemId)) return 'owned';
      if (s.tokens < offer.tokens) return 'short';
      set({ tokens: s.tokens - offer.tokens });
      env.give([itemId], 0, 'quest');
      return 'ok';
    },

    meetVisitor: () => {
      const today = todayKey();
      if (get().visits.some((v) => v.day === today && !v.met)) set({ visits: get().visits.map((v) => (v.day === today ? { ...v, met: true } : v)) });
    },

    buyFromVisitor: () => {
      const v = openVisit('sale');
      if (!v) return 'none';
      if (!env.spendCoins(v.offer.price ?? 0, v.offer.itemId)) return 'short';
      finishVisit(v);
      env.give([v.offer.itemId], 0, 'shop');
      return 'ok';
    },

    tradeWithVisitor: (give) => {
      const v = openVisit('trade');
      if (!v) return 'none';
      if (!env.tradeables().some((t) => t.item.id === give) || !env.takeItem(give)) return 'short';
      finishVisit(v);
      env.give([v.offer.itemId], 0, 'quest');
      return 'ok';
    },

    claimVisitorQuest: () => {
      const v = openVisit('quest');
      if (!v || !visitView(v)?.quest?.complete) return 'none';
      finishVisit(v);
      env.give([v.offer.itemId], VISITOR_QUEST_COINS, 'quest');
      return 'ok';
    },

    setWeekStart: (day) => {
      if (Number.isInteger(day) && day >= 0 && day <= 6) set({ weekStart: day });
    },
    markGazetteRead: () => {
      const last = get().issues[get().issues.length - 1];
      if (last && last.number > get().readIssue) set({ readIssue: last.number });
    },
    noteDiary: (e) => set({ diary: cap([...get().diary, e], DIARY_CAP) }),
    forgetItems: (day, itemIds) => {
      const diary = [...get().diary];
      let changed = false;
      for (const id of itemIds) {
        let at = diary.length - 1;
        for (; at >= 0; at--) {
          const e = diary[at];
          if (e.kind === 'item' && e.itemId === id && e.day === day) break;
        }
        if (at < 0) continue;
        diary.splice(at, 1);
        changed = true;
      }
      if (changed) set({ diary });
    }
  };
});

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const count = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : 0);
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
const str = (x: unknown): string => (typeof x === 'string' ? x : '');
function list<T>(x: unknown, parse: (r: Record<string, unknown>) => T | null): T[] {
  const out: T[] = [];
  if (!Array.isArray(x)) return out;
  for (const raw of x) {
    const v = isRecord(raw) ? parse(raw) : null;
    if (v !== null) out.push(v);
  }
  return out;
}

function diaryEntry(e: Record<string, unknown>): DiaryEvent | null {
  if (!isValidDayKey(e.day)) return null;
  const day = e.day;
  switch (e.kind) {
    case 'item':
      return typeof e.itemId === 'string' ? { day, kind: 'item', itemId: e.itemId } : null;
    case 'friend':
      return typeof e.villagerId === 'string' ? { day, kind: 'friend', villagerId: e.villagerId, tier: count(e.tier) } : null;
    case 'neighbor':
      return typeof e.villagerId === 'string' ? { day, kind: 'neighbor', villagerId: e.villagerId } : null;
    case 'island':
      return typeof e.islandId === 'string' ? { day, kind: 'island', islandId: e.islandId } : null;
    case 'level':
      return { day, kind: 'level', level: count(e.level) };
    case 'tokens':
      return typeof e.festivalId === 'string' ? { day, kind: 'tokens', festivalId: e.festivalId, amount: count(e.amount) } : null;
    default:
      return null;
  }
}

function aheadEntry(e: Record<string, unknown>): AheadEntry | null {
  if (!isValidDayKey(e.day)) return null;
  if (e.kind === 'festival' && typeof e.festivalId === 'string') return { kind: 'festival', day: e.day, festivalId: e.festivalId };
  if (e.kind === 'birthday' && typeof e.villagerId === 'string') return { kind: 'birthday', day: e.day, villagerId: e.villagerId };
  if (e.kind === 'tasks') return { kind: 'tasks', day: e.day, count: count(e.count), first: str(e.first) };
  return null;
}

function issueEntry(e: Record<string, unknown>): GazetteIssue | null {
  if (!isValidDayKey(e.from) || !isValidDayKey(e.to) || e.to < e.from || count(e.number) < 1) return null;
  const byCategory: Record<string, number> = {};
  if (isRecord(e.byCategory)) for (const [k, v] of Object.entries(e.byCategory)) if (count(v) > 0) byCategory[k] = count(v);
  const moment = isRecord(e.moment) ? e.moment : {};
  return {
    number: count(e.number),
    from: e.from,
    to: e.to,
    headline: str(e.headline),
    total: count(e.total),
    byCategory: byCategory as GazetteIssue['byCategory'],
    activeDays: count(e.activeDays),
    streak: count(e.streak),
    goalsBuilt: strings(e.goalsBuilt),
    goalsAdvanced: list(e.goalsAdvanced, (g) => (typeof g.title === 'string' ? { title: g.title, steps: count(g.steps) } : null)),
    friends: list(e.friends, (f) => (typeof f.villagerId === 'string' ? { villagerId: f.villagerId, tier: count(f.tier) } : null)),
    neighbors: strings(e.neighbors),
    islands: strings(e.islands),
    itemCount: count(e.itemCount),
    items: strings(e.items),
    level: typeof e.level === 'number' ? count(e.level) : null,
    visitors: strings(e.visitors),
    festivals: list(e.festivals, (f) => (typeof f.festivalId === 'string' ? { festivalId: f.festivalId, tokens: count(f.tokens) } : null)),
    moment: { kind: (str(moment.kind) || 'quiet') as GazetteIssue['moment']['kind'], text: str(moment.text) },
    ahead: list(e.ahead, aheadEntry),
    signoff: str(e.signoff)
  };
}

function visitEntry(e: Record<string, unknown>): VisitRecord | null {
  if (!isValidDayKey(e.day) || typeof e.visitorId !== 'string' || !isRecord(e.offer)) return null;
  const o = e.offer;
  if ((o.kind !== 'sale' && o.kind !== 'trade' && o.kind !== 'quest') || typeof o.itemId !== 'string') return null;
  if (o.kind === 'sale' && !(typeof o.price === 'number' && o.price > 0)) return null;
  return {
    day: e.day,
    visitorId: e.visitorId,
    offer: {
      kind: o.kind,
      itemId: o.itemId,
      ...(o.kind === 'sale' ? { price: count(o.price) } : {}),
      ...(o.kind === 'quest' ? { questId: str(o.questId) } : {})
    },
    met: e.met === true,
    done: e.done === true
  };
}

/** Tolerant of anything: unknown parts are dropped, never fatal. */
export function sanitizeSeasons(data: unknown): SeasonsPersisted {
  const d = isRecord(data) ? data : {};
  const lines: Record<string, FestivalLine> = {};
  if (isRecord(d.lines)) {
    for (const l of Object.values(d.lines)) {
      if (!isRecord(l) || typeof l.festivalId !== 'string' || !isValidDayKey(l.start) || !isValidDayKey(l.end) || daysBetween(l.start, l.end) < 0) continue;
      lines[`${l.festivalId}:${l.start}`] = { festivalId: l.festivalId, start: l.start, end: l.end, claimed: [...new Set(strings(l.claimed))], settled: l.settled === true };
    }
  }
  const visits = new Map(list(d.visits, visitEntry).map((v) => [v.day, v]));
  const issues = list(d.issues, issueEntry).sort((a, b) => a.number - b.number);
  return {
    tokens: count(d.tokens),
    tokensEarned: Math.max(count(d.tokensEarned), count(d.tokens)),
    since: isValidDayKey(d.since) ? d.since : null,
    seed: count(d.seed),
    lines,
    visits: cap([...visits.values()].sort((a, b) => (a.day < b.day ? -1 : 1)), VISITS_CAP),
    diary: cap(list(d.diary, diaryEntry), DIARY_CAP),
    weekStart: typeof d.weekStart === 'number' && Number.isInteger(d.weekStart) && d.weekStart >= 0 && d.weekStart <= 6 ? d.weekStart : 1,
    issues: cap(issues, ISSUES_CAP),
    readIssue: count(d.readIssue)
  };
}

export function serializeSeasons(): SeasonsPersisted {
  const { tokens, tokensEarned, since, seed, lines, visits, diary, weekStart, issues, readIssue } = useSeasons.getState();
  return { tokens, tokensEarned, since, seed, lines, visits, diary, weekStart, issues, readIssue };
}

registerSlice<SeasonsPersisted>({
  key: 'seasons',
  version: 1,
  serialize: serializeSeasons,
  hydrate: (data) => useSeasons.setState({ ...sanitizeSeasons(data), day: '' }),
  reset: () => useSeasons.setState({ ...freshPersisted(), day: '' })
});

const KEYS = Object.keys(freshPersisted()) as (keyof SeasonsPersisted)[];
useSeasons.subscribe((s, p) => {
  if (KEYS.some((k) => s[k] !== p[k])) markDirty();
});
