import { beforeEach, describe, expect, it } from 'vitest';
import { FESTIVALS, getItem, VISITORS, VISITOR_QUEST_COINS } from '../content';
import { addDays, dayKeyToMs, setFrozenTime } from '../core/time';
import type { CompletionRecord, DayKey, Goal, ItemId, Task } from '../core/types';
import { setSeasonsEnv } from './env';
import { visitorOn } from './logic/visitors';
import { guestTalk } from './guestChat';
import { newsNotice } from './init';
import { claimableSteps, lookAhead, sanitizeSeasons, seasonsBadgeCount, serializeSeasons, setSeedSource, useSeasons, visitToday } from './store';

let completions: CompletionRecord[] = [];
let tasks: Task[] = [];
let goals: Goal[] = [];
let given: { items: ItemId[]; coins: number; source: string }[] = [];
let owned = new Set<string>();
let coins = 0;
let bag: Record<string, number> = {};
let n = 0;

const S = () => useSeasons.getState();
const go = (day: DayKey) => setFrozenTime(dayKeyToMs(day) + 10 * 3600_000);
const finish = (dayKey: DayKey, extra: Partial<CompletionRecord> = {}, paid = true): CompletionRecord => {
  const base = paid ? { coins: 10, stars: 1, xp: 5 } : { coins: 0, stars: 0, xp: 0 };
  const c = { id: `c${++n}`, taskId: `t${n}`, taskTitle: 'x', category: 'home', size: 'S', goalId: null, wasOverdue: false, at: 0, dayKey, reward: { base, items: [] }, spawnedTaskId: null, ...extra } as unknown as CompletionRecord;
  completions.push(c);
  return c;
};
const undo = (c: CompletionRecord) => (completions = completions.filter((x) => x !== c));

beforeEach(() => {
  completions = [];
  tasks = [];
  goals = [];
  given = [];
  owned = new Set();
  coins = 0;
  bag = {};
  setSeedSource(() => 77);
  setSeasonsEnv({
    hemisphere: () => 'north',
    completions: () => completions,
    tasks: () => tasks,
    goals: () => goals,
    streak: () => 3,
    owns: (id) => owned.has(id),
    coins: () => coins,
    tradeables: () => Object.entries(bag).flatMap(([id, count]) => (count > 0 ? [{ item: getItem(id)!, count }] : [])),
    give: (items, c, source) => {
      given.push({ items, coins: c, source });
      for (const i of items) owned.add(i);
    },
    spendCoins: (amount) => {
      if (coins < amount) return false;
      coins -= amount;
      return true;
    },
    takeItem: (id) => {
      if (!bag[id]) return false;
      bag[id]--;
      return true;
    },
    neighbors: () => []
  });
  useSeasons.setState({ ...sanitizeSeasons(null), day: '' });
});

describe('festival tokens', () => {
  beforeEach(() => {
    go('2026-12-27');
    useSeasons.setState({ since: '2026-12-20', seed: 77 });
    S().refresh();
  });

  it('opens a quest line once', () => {
    expect(Object.keys(S().lines)).toEqual(['snowglow-week:2026-12-27']);
    expect(S().refresh().festival).toBeNull();
  });
  it('pays each finished step once', () => {
    expect(S().claimStep('first')).toBe(0);
    finish('2026-12-27');
    expect(S().claimStep('first')).toBe(2);
    expect(S().claimStep('first')).toBe(0);
    expect(S().claimStep('nope')).toBe(0);
    expect(S()).toMatchObject({ tokens: 2, tokensEarned: 2 });
  });
  it('takes back progress with an undone task, but never what was collected', () => {
    const c = finish('2026-12-27', { category: 'self-care' });
    expect(claimableSteps(S()).map((v) => v.step.id)).toEqual(['first', 'care']);
    S().claimStep('first');
    undo(c);
    expect(claimableSteps(S())).toEqual([]);
    expect(S().claimStep('care')).toBe(0);
    expect(S().tokens).toBe(2);
    // Doing it again finishes the open step and does not pay the collected one twice.
    finish('2026-12-27', { category: 'self-care' });
    expect(claimableSteps(S()).map((v) => v.step.id)).toEqual(['care']);
    expect(S().claimStep('first')).toBe(0);
  });
  it('does not count unpaid same-day repeats', () => {
    finish('2026-12-27', {}, false);
    expect(claimableSteps(S())).toEqual([]);
  });
  it('exchanges tokens at the stall of the festival that is on, and carries the rest over', () => {
    const f = FESTIVALS.find((x) => x.id === 'snowglow-week')!;
    const hat = f.stall.find((s) => getItem(s.itemId)?.outfit?.slot === 'hat')!;
    const cheap = f.stall[0];
    expect(S().exchange(cheap.itemId)).toBe('short');
    useSeasons.setState({ tokens: 20 });
    expect(S().exchange(cheap.itemId)).toBe('ok');
    expect(S().exchange(cheap.itemId)).toBe('ok');
    expect(S().exchange(hat.itemId)).toBe('ok');
    expect(S().exchange(hat.itemId)).toBe('owned');
    expect(S().exchange(FESTIVALS[0].stall[0].itemId)).toBe('closed');
    const left = 20 - 2 * cheap.tokens - hat.tokens;
    expect(S().tokens).toBe(left);
    go('2027-01-10');
    S().refresh();
    expect(S().tokens).toBe(left);
    expect(S().exchange(cheap.itemId)).toBe('closed');
    go('2027-12-28');
    S().refresh();
    expect(S().tokens).toBe(left);
    expect(S().lines['snowglow-week:2027-12-27']).toMatchObject({ claimed: [], settled: false });
  });
  it('pays out finished steps when the festival is over, once, across the year end', () => {
    finish('2026-12-30');
    finish('2027-01-01', { category: 'health' });
    finish('2027-01-03', { size: 'L' });
    go('2027-02-01');
    expect(S().refresh().settled).toEqual({ festival: 'Snowglow Week', tokens: 6 });
    expect(S().tokens).toBe(6);
    expect(S().refresh().settled).toBeNull();
    expect(S().tokens).toBe(6);
  });
});

describe('visitors', () => {
  const since = '2026-10-01';
  const dayWith = (kind: string): DayKey => {
    for (let i = 3; i < 200; i++) {
      const d = addDays(since, i);
      if (!visitorOn(VISITORS, d, 77, since)) continue;
      go(d);
      useSeasons.setState({ visits: [] });
      S().refresh();
      if (visitToday(S(), d)?.visit.offer.kind === kind) return d;
    }
    throw new Error(`no ${kind}`);
  };
  const viewWith = (kind: string) => {
    const day = dayWith(kind);
    return visitToday(S(), day)!;
  };
  beforeEach(() => useSeasons.setState({ since, seed: 77 }));

  it('sells its ware once, only with enough coins', () => {
    const v = viewWith('sale');
    const price = v.visit.offer.price!;
    expect(S().buyFromVisitor()).toBe('short');
    coins = price + 5;
    expect(S().buyFromVisitor()).toBe('ok');
    expect(coins).toBe(5);
    coins = 9999;
    expect(S().buyFromVisitor()).toBe('none');
    expect(given).toEqual([{ items: [v.visitor.ware.itemId], coins: 0, source: 'shop' }]);
  });
  it('trades one find and leaves the rest', () => {
    const real = FESTIVALS[0].stall[0].itemId;
    bag = { [real]: 2 };
    dayWith('trade');
    expect(S().tradeWithVisitor('decor_nothing')).toBe('short');
    expect(S().tradeWithVisitor(real)).toBe('ok');
    expect(bag[real]).toBe(1);
    expect(S().tradeWithVisitor(real)).toBe('none');
  });
  it('thanks for a tiny quest; undo closes it again until it is collected', () => {
    const day = dayWith('quest');
    const all = ['home', 'self-care', 'creative'].map((category) => finish(day, { category: category as never }));
    expect(visitToday(S(), day)?.quest?.complete).toBe(true);
    expect(seasonsBadgeCount(S(), day)).toBeGreaterThan(0);
    all.forEach(undo);
    expect(S().claimVisitorQuest()).toBe('none');
    completions = all;
    expect(S().claimVisitorQuest()).toBe('ok');
    expect(S().claimVisitorQuest()).toBe('none');
    expect(given).toHaveLength(1);
    expect(given[0].coins).toBe(VISITOR_QUEST_COINS);
  });
  it('leaves an uncollected thank-you behind the next day, once', () => {
    const day = dayWith('quest');
    for (const category of ['home', 'self-care', 'creative']) finish(day, { category: category as never });
    go(addDays(day, 1));
    expect(S().refresh().leftBehind).not.toBeNull();
    S().refresh();
    expect(given).toHaveLength(1);
  });
  it('keeps the offer of a day that was seen, through a save', () => {
    const day = dayWith('sale');
    const before = visitToday(S(), day)!.visit;
    useSeasons.setState({ ...sanitizeSeasons(JSON.parse(JSON.stringify(serializeSeasons()))), day: '' });
    owned.add(before.offer.itemId);
    S().refresh();
    expect(visitToday(S(), day)!.visit).toEqual(before);
  });
  it('says something for every offer and state', () => {
    for (const kind of ['sale', 'quest']) {
      const v = viewWith(kind);
      const t = guestTalk(v, 'Ada', 9999);
      expect(t.lines.join(' ')).not.toMatch(/[{}]/);
      expect(t.choices?.length).toBeGreaterThan(1);
      expect(guestTalk({ ...v, visit: { ...v.visit, done: true } }, 'Ada', 0).choices).toBeUndefined();
    }
  });
});

describe('gazette in the store', () => {
  it('gives an island from before this module a first issue about its last week', () => {
    go('2026-12-22');
    finish('2026-12-01');
    finish('2026-12-17', { category: 'work' });
    const news = S().refresh();
    expect(S().since).toBe('2026-12-15');
    expect(news.issue).toMatchObject({ number: 1, from: '2026-12-15', to: '2026-12-20', total: 1, byCategory: { work: 1 } });
    expect(seasonsBadgeCount(S())).toBe(1);
    S().markGazetteRead();
    expect(seasonsBadgeCount(S())).toBe(0);
  });
  it('prints nothing on the first day of a new island', () => {
    go('2026-12-21');
    expect(S().refresh()).toMatchObject({ firstDay: true, issue: null, visitor: null });
  });
  it('prints one issue per week and never changes it', () => {
    go('2026-12-14');
    S().refresh();
    const c = finish('2026-12-15');
    S().noteDiary({ day: '2026-12-15', kind: 'item', itemId: 'outfit_festival_fair_hat' });
    S().noteDiary({ day: '2026-12-21', kind: 'level', level: 3 });
    go('2026-12-21');
    expect(S().refresh().issue?.number).toBe(1);
    const printed = structuredClone(S().issues[0]);
    undo(c);
    expect(S().refresh().issue).toBeNull();
    expect(S().issues[0]).toEqual(printed);
    expect(S().diary).toEqual([{ day: '2026-12-21', kind: 'level', level: 3 }]);
    go('2026-12-28');
    expect(S().refresh().issue).toMatchObject({ number: 2, total: 0, level: 3 });
    expect(S().issues).toHaveLength(2);
  });
  it('forgets the find of an undone task', () => {
    for (const itemId of ['a', 'a', 'b']) S().noteDiary({ day: '2026-12-15', kind: 'item', itemId });
    S().forgetItems('2026-12-15', ['a', 'zzz']);
    expect(S().diary.map((e) => (e.kind === 'item' ? e.itemId : ''))).toEqual(['a', 'b']);
  });
  it('looks ahead at the next festival and days with tasks', () => {
    tasks = [
      { id: 'a', title: 'Call Mo', status: 'open', dueDate: '2026-12-23' },
      { id: 'b', title: 'Mop', status: 'open', dueDate: '2026-12-23' },
      { id: 'c', title: 'Done', status: 'done', dueDate: '2026-12-23' },
      { id: 'd', title: 'Far', status: 'open', dueDate: '2027-03-01' },
      { id: 'e', title: 'Old', status: 'open', dueDate: '2026-12-01' }
    ] as unknown as Task[];
    expect(lookAhead('2026-12-21')).toEqual([
      { kind: 'tasks', day: '2026-12-23', count: 2, first: 'Call Mo' },
      { kind: 'festival', day: '2026-12-27', festivalId: 'snowglow-week' }
    ]);
  });
});

describe('save slice', () => {
  it('round-trips', () => {
    go('2026-12-28');
    finish('2026-12-20');
    S().refresh();
    finish('2026-12-28');
    S().claimStep('first');
    const snap = JSON.parse(JSON.stringify(serializeSeasons()));
    expect(sanitizeSeasons(snap)).toEqual(snap);
  });
  it('survives garbage', () => {
    for (const x of [null, 5, 'x', [], {}]) expect(sanitizeSeasons(x)).toMatchObject({ tokens: 0, seed: 0, since: null, issues: [], weekStart: 1 });
    const s = sanitizeSeasons({
      tokens: -4,
      seed: 'a',
      since: '2026-99-99',
      weekStart: 12,
      lines: { x: null, y: { festivalId: 'a', start: '2026-01-02', end: '2026-01-01' }, z: { festivalId: 'a', start: '2026-01-01', end: '2026-01-07', claimed: ['q', 'q', 4] } },
      visits: [{ day: 'x' }, { day: '2026-01-01', visitorId: 'v', offer: { kind: 'sale', itemId: 'i' } }],
      issues: [{ number: 1, from: '2026-01-01', to: '2026-01-07' }, 7],
      diary: [{ kind: 'item', day: '2026-01-01' }, { kind: 'level', day: '2026-01-01', level: 2 }]
    });
    expect(s).toMatchObject({ tokens: 0, seed: 0, since: null, weekStart: 1, visits: [], diary: [{ level: 2 }] });
    expect(Object.keys(s.lines)).toEqual(['a:2026-01-01']);
    expect(s.lines['a:2026-01-01'].claimed).toEqual(['q']);
    expect(s.issues[0]).toMatchObject({ number: 1, headline: '', items: [] });
  });
});

describe('the notice', () => {
  const none = { firstDay: false, festival: null, visitor: null, issue: null, settled: null, leftBehind: null };
  it('is one at most', () => {
    expect(newsNotice(none)).toBeNull();
    expect(newsNotice({ ...none, festival: FESTIVALS[0], visitor: VISITORS[0], issue: {} as never })).toEqual({
      text: 'Petal Parade is here! Odalie the mapmaker is visiting the plaza today.',
      tab: 'festival'
    });
    expect(newsNotice({ ...none, settled: { festival: 'X', tokens: 1 } })?.text).toBe('X left 1 festival token in your pouch.');
  });
});
