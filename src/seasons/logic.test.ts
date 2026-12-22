import { describe, expect, it } from 'vitest';
import { CONTENT, FESTIVALS, SEASONS_CONTENT, VISITORS, VISITOR_QUESTS, validateSeasons } from '../content';
import { addDays, dayKeyOf, daysBetween, seasonOf, dayKeyToMs } from '../core/time';
import type { CompletionRecord, DayKey } from '../core/types';
import { monthGrid, shiftMonth, startOfWeek } from './logic/calendar';
import { completionsBetween, festivalOn, occurrenceIn, occurrencesBetween, stepProgress, stepViews, upcomingFestivals } from './logic/festivals';
import { composeIssue, dueIssue, MIN_ISSUE_DAYS, type DiaryEvent, type IssueInput } from './logic/gazette';
import { FIRST_VISIT_AFTER_DAYS, offerFor, visitorOn, visitorQuestProgress } from './logic/visitors';

const byId = (id: string) => FESTIVALS.find((f) => f.id === id)!;
let n = 0;
const done = (dayKey: DayKey, extra: Partial<CompletionRecord> = {}): CompletionRecord => ({
  id: `c${++n}`,
  taskId: `t${n}`,
  taskTitle: `Task ${n}`,
  category: 'home',
  size: 'S',
  goalId: null,
  wasOverdue: false,
  at: dayKeyToMs(dayKey) + 3600_000 * 10,
  dayKey,
  reward: {} as CompletionRecord['reward'],
  spawnedTaskId: null,
  ...extra
});

describe('seasons content', () => {
  it('is valid', () => expect(validateSeasons(CONTENT.items)).toEqual([]));
  it('reports broken content', () => {
    const bad = { ...SEASONS_CONTENT, festivals: SEASONS_CONTENT.festivals.map((f, i) => (i ? f : { ...f, startOffset: 88, stall: [{ itemId: 'decor_nope', tokens: 0 }] })) };
    const p = validateSeasons(CONTENT.items, bad).join('\n');
    expect(p).toContain('window leaves its season');
    expect(p).toContain('unknown item decor_nope');
    expect(p).toContain('bad token price');
  });
  it('never talks about missing out', () => {
    const text = JSON.stringify(SEASONS_CONTENT).toLowerCase();
    for (const w of ['hurry up', 'last chance', 'miss out', 'missed', 'too late', 'only a few']) expect(text).not.toContain(w);
  });
});

describe('festival windows', () => {
  it('has eight a year, never overlapping, inside their own season, in both hemispheres', () => {
    for (const h of ['north', 'south'] as const) {
      for (let y = 2024; y <= 2032; y++) {
        const list = occurrencesBetween(FESTIVALS, `${y}-01-01`, `${y}-12-31`, h);
        expect(new Set(list.map((o) => o.festival.id)).size).toBe(8);
        list.forEach((o, i) => {
          expect(daysBetween(o.start, o.end)).toBe(6);
          expect(seasonOf(dayKeyToMs(o.start), h)).toBe(o.festival.season);
          expect(seasonOf(dayKeyToMs(o.end), h)).toBe(o.festival.season);
          if (i) expect(o.start > list[i - 1].end).toBe(true);
        });
      }
    }
  });
  it('spans the year end as one occurrence', () => {
    const f = byId('snowglow-week');
    expect(occurrenceIn(f, 2026, 'north')).toMatchObject({ start: '2026-12-27', end: '2027-01-02' });
    expect(festivalOn(FESTIVALS, '2026-12-26', 'north')).toBeNull();
    for (const d of ['2026-12-27', '2026-12-31', '2027-01-01', '2027-01-02']) expect(festivalOn(FESTIVALS, d, 'north')?.start).toBe('2026-12-27');
    expect(festivalOn(FESTIVALS, '2027-01-03', 'north')).toBeNull();
  });
  it('is not moved by leap years', () => {
    const f = byId('starwish-nights');
    expect(occurrenceIn(f, 2027, 'north')).toMatchObject({ start: '2028-02-14', end: '2028-02-20' });
    expect(occurrenceIn(f, 2028, 'north')).toMatchObject({ start: '2029-02-14', end: '2029-02-20' });
    expect(occurrenceIn(byId('petal-parade'), 2028, 'north').start).toBe('2028-03-25');
  });
  it('follows the seasons south of the equator', () => {
    expect(occurrenceIn(byId('petal-parade'), 2027, 'south').start).toBe('2027-09-25');
    expect(occurrenceIn(byId('little-boat-regatta'), 2026, 'south')).toMatchObject({ start: '2026-12-19' });
    // The hot end of a southern summer lies in the next year.
    expect(festivalOn(FESTIVALS, '2027-02-01', 'south')?.festival.id).toBe('ember-glow');
  });
  it('always knows the next one', () => {
    expect(upcomingFestivals(FESTIVALS, '2026-12-22', 'north', 1)[0]).toMatchObject({ start: '2026-12-27' });
    const all = upcomingFestivals(FESTIVALS, '2026-12-27', 'north');
    expect(all).toHaveLength(8);
    expect(all[0].festival.id).toBe('starwish-nights');
    expect(all[7].festival.id).toBe('snowglow-week');
  });
});

describe('festival steps', () => {
  const step = (kind: string, target: number, rest = {}) => ({ id: 'x', kind, target, title: '', note: '', tokens: 1, ...rest }) as never;
  const log = [
    done('2026-12-27', { category: 'self-care' }),
    done('2026-12-27', { category: 'home', size: 'L' }),
    done('2026-12-29', { category: 'home', goalId: 'g' })
  ];
  it('counts each kind', () => {
    expect(stepProgress(step('count', 8), log)).toBe(3);
    expect(stepProgress(step('category', 5, { categories: ['home'] }), log)).toBe(2);
    expect(stepProgress(step('size', 5, { sizes: ['L'] }), log)).toBe(1);
    expect(stepProgress(step('goalStep', 5), log)).toBe(2);
    expect(stepProgress(step('days', 5), log)).toBe(2);
    expect(stepProgress(step('variety', 5), log)).toBe(2);
    expect(stepProgress(step('count', 2), log)).toBe(2);
  });
  it('keeps a collected step whatever is undone', () => {
    const f = byId('snowglow-week');
    const v = stepViews(f, [], ['first']);
    expect(v[0]).toMatchObject({ done: true, claimed: true });
    expect(v[1]).toMatchObject({ done: false, progress: 0 });
  });
  it('only sees the days of the window', () => {
    const all = [done('2026-12-26'), done('2026-12-27'), done('2027-01-02'), done('2027-01-03')];
    expect(completionsBetween(all, '2026-12-27', '2027-01-02').map((c) => c.dayKey)).toEqual(['2026-12-27', '2027-01-02']);
  });
});

describe('visitor timetable', () => {
  const since = '2026-01-01';
  const days = Array.from({ length: 400 }, (_, i) => addDays(since, i));
  it('is the same for the same day and island, and differs between islands', () => {
    const plan = (seed: number) => days.map((d) => visitorOn(VISITORS, d, seed, since)?.id ?? '-').join();
    expect(plan(5)).toBe(plan(5));
    expect(plan(5)).not.toBe(plan(6));
  });
  it('about twice a week, never two days running, never the same guest twice in a row, everyone comes by', () => {
    for (const seed of [1, 42, 987654321]) {
      const visits = days.flatMap((d) => {
        const v = visitorOn(VISITORS, d, seed, since);
        return v ? [{ d, id: v.id }] : [];
      });
      expect(visits.length).toBeGreaterThan(105);
      expect(visits.length).toBeLessThan(120);
      visits.forEach((v, i) => {
        if (!i) return;
        expect(daysBetween(visits[i - 1].d, v.d)).toBeGreaterThan(1);
        expect(v.id).not.toBe(visits[i - 1].id);
      });
      for (let i = 0; i + 12 <= visits.length; i++) expect(new Set(visits.slice(i, i + 12).map((v) => v.id)).size).toBe(VISITORS.length);
    }
  });
  it('leaves a new island alone for its first days', () => {
    for (let s = 1; s < 60; s++) for (let i = 0; i < FIRST_VISIT_AFTER_DAYS; i++) expect(visitorOn(VISITORS, addDays(since, i), s, since)).toBeNull();
  });
  it('offers what makes sense, and always the same on the same day', () => {
    const v = VISITORS[0];
    const souvenirs = VISITORS.map((x) => x.souvenir);
    const kinds = new Set<string>();
    for (const d of days) {
      const none = offerFor(v, souvenirs, VISITOR_QUESTS, d, 9, { owns: () => false, canTrade: false });
      expect(none.kind).not.toBe('trade');
      const o = offerFor(v, souvenirs, VISITOR_QUESTS, d, 9, { owns: (id) => id === v.souvenir, canTrade: true });
      expect(o).toEqual(offerFor(v, souvenirs, VISITOR_QUESTS, d, 9, { owns: (id) => id === v.souvenir, canTrade: true }));
      kinds.add(o.kind);
      if (o.kind !== 'sale') expect(o.itemId).toBe(VISITORS[1].souvenir);
      if (o.kind === 'quest') expect(VISITOR_QUESTS.some((q) => q.id === o.questId)).toBe(true);
    }
    expect([...kinds].sort()).toEqual(['quest', 'sale', 'trade']);
  });
  it('tiny quests count the right tasks', () => {
    const q = { id: 'care', title: '', note: '', target: 1, categories: ['health' as const] };
    expect(visitorQuestProgress(q, [{ category: 'home' }])).toBe(0);
    expect(visitorQuestProgress(q, [{ category: 'health' }, { category: 'health' }])).toBe(1);
  });
});

describe('calendar', () => {
  it('starts weeks where asked', () => {
    expect(startOfWeek('2026-12-22', 1)).toBe('2026-12-21');
    expect(startOfWeek('2026-12-22', 0)).toBe('2026-12-20');
    expect(startOfWeek('2027-01-01', 1)).toBe('2026-12-28');
    expect(startOfWeek('2026-12-21', 1)).toBe('2026-12-21');
  });
  it('covers whole months, leap day included', () => {
    const feb = monthGrid(2028, 2, 1).flat();
    expect(feb).toContain('2028-02-29');
    expect(feb.length % 7).toBe(0);
    expect(monthGrid(2027, 2, 1)).toHaveLength(4);
    expect(monthGrid(2026, 12, 0).flat()).toContain('2026-12-31');
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
  });
});

describe('gazette', () => {
  it('is due once per week, on the week start or whenever the player is next here', () => {
    expect(dueIssue('2026-12-13', '2026-11-01', '2026-12-20', 1)).toBeNull();
    expect(dueIssue('2026-12-13', '2026-11-01', '2026-12-21', 1)).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(dueIssue('2026-12-13', '2026-11-01', '2026-12-24', 1)).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(dueIssue('2026-12-20', '2026-11-01', '2026-12-24', 1)).toBeNull();
    // Three weeks away: one issue about all of them.
    expect(dueIssue('2026-12-13', '2026-11-01', '2027-01-05', 1)).toEqual({ from: '2026-12-14', to: '2027-01-03' });
  });
  it('waits until there are a few days to write about', () => {
    expect(MIN_ISSUE_DAYS).toBe(3);
    expect(dueIssue(null, '2026-12-19', '2026-12-21', 1)).toBeNull();
    expect(dueIssue(null, '2026-12-18', '2026-12-21', 1)).toEqual({ from: '2026-12-18', to: '2026-12-20' });
    expect(dueIssue(null, '2026-12-19', '2026-12-28', 1)).toEqual({ from: '2026-12-19', to: '2026-12-27' });
    // Moving the week start never skips or repeats a day.
    expect(dueIssue('2026-12-20', '2026-11-01', '2026-12-23', 3)).toBeNull();
    expect(dueIssue('2026-12-20', '2026-11-01', '2026-12-30', 3)).toEqual({ from: '2026-12-21', to: '2026-12-29' });
  });

  const names: IssueInput['names'] = {
    villager: (id) => `V-${id}`,
    island: (id) => `I-${id}`,
    festival: (id) => `F-${id}`,
    item: (id) => (id === 'ghost' ? null : { name: `N-${id}`, rarity: id === 'gem' ? 'epic' : 'common' })
  };
  const compose = (p: Partial<IssueInput>) => composeIssue({ number: 1, from: '2026-12-14', to: '2026-12-20', completions: [], goals: [], diary: [], visits: [], streak: 0, ahead: [], names, ...p });

  it('adds up the week and nothing outside it', () => {
    const at = dayKeyToMs('2026-12-16') + 1000;
    const diary: DiaryEvent[] = [
      { day: '2026-12-13', kind: 'item', itemId: 'early' },
      { day: '2026-12-15', kind: 'item', itemId: 'shell' },
      { day: '2026-12-15', kind: 'item', itemId: 'shell' },
      { day: '2026-12-15', kind: 'item', itemId: 'ghost' },
      { day: '2026-12-16', kind: 'item', itemId: 'gem' },
      { day: '2026-12-16', kind: 'friend', villagerId: 'pip', tier: 0 },
      { day: '2026-12-17', kind: 'friend', villagerId: 'pip', tier: 1 },
      { day: '2026-12-17', kind: 'neighbor', villagerId: 'bo' },
      { day: '2026-12-17', kind: 'island', islandId: 'isle' },
      { day: '2026-12-18', kind: 'level', level: 4 },
      { day: '2026-12-18', kind: 'tokens', festivalId: 'f', amount: 4 },
      { day: '2026-12-19', kind: 'tokens', festivalId: 'f', amount: 2 },
      { day: '2026-12-21', kind: 'level', level: 9 }
    ];
    const issue = compose({
      completions: [done('2026-12-13'), done('2026-12-14', { goalId: 'g1' }), done('2026-12-14', { category: 'health' }), done('2026-12-20', { goalId: 'g2' }), done('2026-12-21')],
      goals: [
        { id: 'g1', title: 'Shed', status: 'active', completedAt: null },
        { id: 'g2', title: 'Garden', status: 'complete', completedAt: at },
        { id: 'g3', title: 'Old', status: 'complete', completedAt: dayKeyToMs('2026-12-01') }
      ],
      diary,
      visits: [
        { day: '2026-12-15', visitorId: 'guest_a' },
        { day: '2026-12-22', visitorId: 'guest_b' }
      ],
      streak: 6
    });
    expect(dayKeyOf(at)).toBe('2026-12-16');
    expect(issue).toMatchObject({
      total: 3,
      byCategory: { home: 2, health: 1 },
      activeDays: 2,
      streak: 6,
      goalsBuilt: ['Garden'],
      goalsAdvanced: [{ title: 'Shed', steps: 1 }],
      friends: [{ villagerId: 'pip', tier: 1 }],
      neighbors: ['bo'],
      islands: ['isle'],
      itemCount: 4,
      items: ['gem', 'shell'],
      level: 4,
      visitors: ['guest_a'],
      festivals: [{ festivalId: 'f', tokens: 6 }]
    });
    expect(issue.moment.kind).toBe('goal');
    expect(issue.moment.text).toContain('Garden');
  });
  it('picks a warm moment for every kind of week', () => {
    const kind = (p: Partial<IssueInput>) => compose(p).moment.kind;
    expect(kind({})).toBe('quiet');
    expect(kind({ completions: [done('2026-12-15')] })).toBe('steady');
    expect(kind({ completions: [done('2026-12-15', { wasOverdue: true })] })).toBe('waiting');
    expect(kind({ completions: [done('2026-12-15', { size: 'L' })] })).toBe('bigTask');
    expect(kind({ diary: [{ day: '2026-12-15', kind: 'item', itemId: 'gem' }] })).toBe('item');
    expect(kind({ diary: [{ day: '2026-12-15', kind: 'friend', villagerId: 'x', tier: 0 }] })).toBe('friend');
  });
  it('is deterministic and never scolds a quiet week', () => {
    expect(compose({})).toEqual(compose({}));
    for (let w = 0; w < 60; w++) {
      const from = addDays('2026-01-05', w * 7);
      const i = compose({ from, to: addDays(from, 6) });
      expect(`${i.headline} ${i.moment.text} ${i.signoff}`).not.toMatch(/less|fewer|only|missed|last week|\{/i);
    }
  });
});
