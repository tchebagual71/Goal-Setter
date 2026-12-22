import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Isolate from sibling modules: the store only reaches them through `env`, which tests override.
vi.mock('../content', () => ({ CONTENT: { villagers: [], dialogue: [], questTemplates: [] }, getIsland: () => ({ name: 'Sprout Cove' }), getItem: () => undefined, giftTable: () => [] }));
vi.mock('../progression', () => ({ isVillagerUnlocked: () => true }));
vi.mock('../quests', () => ({ selectOpenTasks: () => [], tasksCompletedOn: () => 0, useQuests: { getState: () => ({ streak: { current: 0 } }) } }));
vi.mock('../avatar', () => ({ useAvatar: { getState: () => ({ look: { name: 'Ada' } }) }, onPlayerEmote: () => () => undefined }));
vi.mock('../world', () => ({ getClock: () => ({ hour: 10, season: 'summer' }), useWorld: { getState: () => ({ currentIsland: 'sprout-cove' }) }, playerRuntime: { x: 0, z: 0 } }));
vi.mock('../juice', () => ({ confettiRain: vi.fn(), sparkleAt: vi.fn() }));

import { bus, type GameEvents } from '../core/events';
import { mulberry32 } from '../core/rng';
import { setFrozenTime } from '../core/time';
import { useUI } from '../core/ui-store';
import type { CompletionRecord, Goal, VillagerDef } from '../core/types';
import { confettiRain } from '../juice';
import { setVillagerEnv } from './env';
import { __clearPendingGoalCheers, initVillagers } from './init';
import {
  BIRTHDAY_QUEST_TARGET,
  birthdayInYear,
  birthdayKeepsakeFor,
  birthdayLabel,
  inDaysLabel,
  isBirthdayOn,
  isBirthdayQuest,
  isLeapYear,
  makeBirthdayQuest,
  nextBirthday,
  upcomingBirthdays
} from './logic/birthdays';
import { buildConversation, rewardText } from './logic/conversation';
import { BEST_FRIEND_ITEM_BONUS, bondProgress, bondText, friendItemChance, heartsLabel, heartsOf, owedTiers, pickBondLine, tiersReached, unlockedLines } from './logic/friendship';
import { partyRuntime, useBubbles, useEmotes, villagerRuntime } from './reactions';
import { catchUpMilestones, handleCompleted, handleUncompleted, isBestFriend, milestoneNote, offerFromNewVillager, sanitizePersisted, serializeVillagers, useVillagers } from './store';
import {
  FIXTURE_BIRTHDAY_KEEPSAKES,
  FIXTURE_FRIEND_LINES,
  FIXTURE_GIFTS,
  FIXTURE_KEEPSAKES,
  FIXTURE_LINES,
  FIXTURE_TEMPLATES,
  FIXTURE_TIERS,
  fixtureRecord,
  fixtureSocialEnv,
  fixtureVillager
} from './testFixtures';

const TODAY = '2026-06-15';
let villagers: VillagerDef[] = [];
let completions: CompletionRecord[] = [];
let random: () => number = mulberry32(42);

function complete(over: Partial<CompletionRecord> = {}): CompletionRecord {
  const r = fixtureRecord({ dayKey: TODAY, ...over });
  completions.push(r);
  handleCompleted(r, null);
  return r;
}
const st = () => useVillagers.getState();
const questsOf = (id: string) => st().quests.filter((q) => q.villagerId === id);
/** Read the whole conversation, stopping at a choice. */
function listen(): string[] {
  const heard: string[] = [];
  let guard = 0;
  while (st().dialogue && guard++ < 30) {
    const d = st().dialogue!;
    heard.push(d.lines[d.index]);
    if (d.index >= d.lines.length - 1 && d.choices?.length) break;
    st().advanceDialogue();
  }
  return heard;
}
function record<K extends keyof GameEvents>(type: K): { calls: GameEvents[K][]; off: () => void } {
  const calls: GameEvents[K][] = [];
  return { calls, off: bus.on(type, (p) => calls.push(p)) };
}
function place(id: string, x: number, z = 0): void {
  villagerRuntime.set(id, { id, x, z, facing: 0, present: true, anim: 'idle', hop: 0, attentionUntil: 0, appear: 1 });
}

beforeEach(() => {
  setFrozenTime(new Date(2026, 5, 15, 10).getTime());
  villagers = [fixtureVillager(), fixtureVillager({ id: 'v_two', name: 'Duo', species: 'fox', personality: 'grumpy' })];
  completions = [];
  random = mulberry32(42);
  setVillagerEnv({
    ...fixtureSocialEnv(),
    villagers: () => villagers,
    lines: () => FIXTURE_LINES,
    templates: () => FIXTURE_TEMPLATES,
    giftTable: () => FIXTURE_GIFTS,
    itemName: (id) => `Item ${id}`,
    islandName: () => 'Sprout Cove',
    isUnlocked: () => true,
    openTasks: () => [],
    tasksToday: () => completions.length,
    completionsOn: (day) => completions.filter((c) => c.dayKey === day),
    taskById: () => null,
    streak: () => 2,
    playerName: () => 'Ada',
    hour: () => 10,
    season: () => 'summer',
    currentIsland: () => 'sprout-cove',
    random: () => random()
  });
  useVillagers.setState({ quests: [], friendship: {}, lastTalkDay: {}, lastQuestDay: {}, dailyOfferDay: null, milestones: {}, birthdayQuestDay: {}, party: null, talkingTo: null, dialogue: null });
  useBubbles.setState({ bubbles: {}, pendingWelcome: [] });
  useEmotes.setState({ emotes: {} });
  useUI.setState({ toasts: [] });
  villagerRuntime.clear();
  partyRuntime.until = 0;
  __clearPendingGoalCheers();
});

afterEach(() => {
  vi.useRealTimers();
});
afterAll(() => setFrozenTime(null));

describe('friendship milestones (pure)', () => {
  it('counts hearts and reached tiers', () => {
    expect(heartsOf(0)).toBe(0);
    expect(heartsOf(35)).toBe(3);
    expect(heartsOf(999)).toBe(10);
    expect([0, 29, 30, 59, 60, 99, 100].map((f) => tiersReached(f, FIXTURE_TIERS))).toEqual([0, 0, 1, 1, 2, 2, 3]);
  });

  it('owes only what was reached and not granted yet', () => {
    expect(owedTiers(25, 0, FIXTURE_TIERS)).toEqual([]);
    expect(owedTiers(30, 0, FIXTURE_TIERS)).toEqual([0]);
    expect(owedTiers(100, 0, FIXTURE_TIERS)).toEqual([0, 1, 2]);
    expect(owedTiers(100, 2, FIXTURE_TIERS)).toEqual([2]);
    // Hearts can never drop, but even if a save said so, a granted tier is not granted again or taken back.
    expect(owedTiers(10, 2, FIXTURE_TIERS)).toEqual([]);
  });

  it('describes the way to the next milestone, halves included', () => {
    const p = bondProgress(15, FIXTURE_TIERS);
    expect(p).toMatchObject({ hearts: 1, heartsExact: 1.5, tier: 0, tierName: null, fraction: 0.5 });
    expect(p.next).toEqual({ name: 'Friends', hearts: 3, toGo: 1.5 });
    expect(bondText(p)).toBe('1½ hearts to Friends');
    expect(bondText(bondProgress(50, FIXTURE_TIERS))).toBe('1 heart to Close friends');
    expect(bondText(bondProgress(95, FIXTURE_TIERS))).toBe('½ heart to Best friends');
    expect(bondProgress(45, FIXTURE_TIERS)).toMatchObject({ tier: 1, tierName: 'Friends', fraction: 0.5 });
    const top = bondProgress(100, FIXTURE_TIERS);
    expect(top).toMatchObject({ tier: 3, tierName: 'Best friends', next: null, fraction: 1 });
    expect(bondText(top)).toBe('Best friends');
    expect(heartsLabel(3)).toBe('3 hearts');
  });

  it('only unlocked tiers have lines, and the same one is not said twice in a row', () => {
    expect(pickBondLine(FIXTURE_FRIEND_LINES, 0, FIXTURE_TIERS, mulberry32(1))).toBeNull();
    expect(pickBondLine(undefined, 3, FIXTURE_TIERS, mulberry32(1))).toBeNull();
    expect(new Set(unlockedLines(FIXTURE_FRIEND_LINES, 1, FIXTURE_TIERS))).toEqual(new Set(FIXTURE_FRIEND_LINES.friend));
    const best = new Set(unlockedLines(FIXTURE_FRIEND_LINES, 3, FIXTURE_TIERS));
    for (const l of [...FIXTURE_FRIEND_LINES.friend, ...FIXTURE_FRIEND_LINES.close, ...FIXTURE_FRIEND_LINES.best]) expect(best.has(l)).toBe(true);
    const rng = mulberry32(3);
    let last: string | undefined;
    for (let i = 0; i < 40; i++) {
      const l = pickBondLine(FIXTURE_FRIEND_LINES, 1, FIXTURE_TIERS, rng, last)!;
      expect(FIXTURE_FRIEND_LINES.friend).toContain(l);
      expect(l).not.toBe(last);
      last = l;
    }
  });

  it('best friends get slightly better item odds, never worse ones', () => {
    expect(friendItemChance(0.25, false)).toBe(0.25);
    expect(friendItemChance(0.25, true)).toBeCloseTo(0.25 + BEST_FRIEND_ITEM_BONUS);
    expect(friendItemChance(0.55, true)).toBeCloseTo(0.6);
    expect(friendItemChance(0, true)).toBe(0);
  });
});

describe('birthdays (pure)', () => {
  it('knows leap years and keeps a 29 February birthday on the 28th in other years', () => {
    expect([2024, 2026, 2028, 2100, 2000].map(isLeapYear)).toEqual([true, false, true, false, true]);
    const leapling = { month: 2, day: 29 };
    expect(birthdayInYear(leapling, 2028)).toBe('2028-02-29');
    expect(birthdayInYear(leapling, 2027)).toBe('2027-02-28');
    expect(isBirthdayOn(leapling, '2027-02-28')).toBe(true);
    expect(isBirthdayOn(leapling, '2028-02-28')).toBe(false);
    expect(isBirthdayOn(leapling, '2028-02-29')).toBe(true);
    // Someone born on the 28th is not celebrated twice in a leap year.
    expect(isBirthdayOn({ month: 2, day: 28 }, '2028-02-29')).toBe(false);
    expect(isBirthdayOn({ month: 2, day: 28 }, '2028-02-28')).toBe(true);
  });

  it('finds the next birthday across the end of the year', () => {
    expect(nextBirthday({ month: 1, day: 11 }, '2026-12-21')).toEqual({ day: '2027-01-11', inDays: 21 });
    expect(nextBirthday({ month: 1, day: 1 }, '2026-12-31')).toEqual({ day: '2027-01-01', inDays: 1 });
    expect(nextBirthday({ month: 12, day: 31 }, '2026-12-31')).toEqual({ day: '2026-12-31', inDays: 0 });
    expect(nextBirthday({ month: 12, day: 19 }, '2026-12-21')).toEqual({ day: '2027-12-19', inDays: 363 });
    // The day after a birthday the next one is a whole (leap) year away.
    expect(nextBirthday({ month: 2, day: 28 }, '2027-03-01').inDays).toBe(364);
    expect(nextBirthday({ month: 3, day: 1 }, '2027-03-02').inDays).toBe(365);
    // 29 February: from a leap day to the next celebration, and into a leap year.
    expect(nextBirthday({ month: 2, day: 29 }, '2028-02-29').inDays).toBe(0);
    expect(nextBirthday({ month: 2, day: 29 }, '2028-03-01')).toEqual({ day: '2029-02-28', inDays: 364 });
    expect(nextBirthday({ month: 2, day: 29 }, '2027-12-31')).toEqual({ day: '2028-02-29', inDays: 60 });
    expect(nextBirthday({ month: 2, day: 29 }, '2027-02-28').inDays).toBe(0);
  });

  it('lists upcoming birthdays soonest first, wrapping into next year', () => {
    const defs = [
      { id: 'v_jan', birthday: { month: 1, day: 11 } },
      { id: 'v_dec', birthday: { month: 12, day: 19 } },
      { id: 'v_nye', birthday: { month: 12, day: 31 } },
      { id: 'v_jun', birthday: { month: 6, day: 4 } }
    ];
    expect(upcomingBirthdays(defs, '2026-12-21').map((b) => b.villagerId)).toEqual(['v_nye', 'v_jan', 'v_jun', 'v_dec']);
    expect(upcomingBirthdays(defs, '2026-12-21', 2)).toHaveLength(2);
    expect(upcomingBirthdays(defs, '2026-12-31')[0]).toEqual({ villagerId: 'v_nye', day: '2026-12-31', inDays: 0 });
    expect(birthdayLabel({ month: 1, day: 11 })).toBe('Jan 11');
    expect([0, 1, 12].map(inDaysLabel)).toEqual(['Today', 'Tomorrow', 'In 12 days']);
  });

  it('the birthday quest wraps real tasks and carries a keepsake that changes with the year', () => {
    const q = makeBirthdayQuest({ id: 'v_test', name: 'Testy' }, TODAY, 'decor_bday_a');
    expect(isBirthdayQuest(q)).toBe(true);
    expect(q).toMatchObject({ kind: 'completeCount', target: BIRTHDAY_QUEST_TARGET, status: 'active', offeredDay: TODAY, expiresDay: TODAY, progress: 0 });
    expect(q.reward.items).toEqual(['decor_bday_a']);
    expect(q.title.length).toBeLessThanOrEqual(60);
    expect(rewardText(q)).toBe('60 coins + 1 star + a keepsake');
    const a = birthdayKeepsakeFor('v_test', 2026, FIXTURE_BIRTHDAY_KEEPSAKES);
    const b = birthdayKeepsakeFor('v_test', 2027, FIXTURE_BIRTHDAY_KEEPSAKES);
    expect(FIXTURE_BIRTHDAY_KEEPSAKES).toContain(a);
    expect(b).not.toBe(a);
    expect(birthdayKeepsakeFor('v_test', 2026, [])).toBeNull();
  });

  it('conversation: personal greeting and wish, generic lines without them', () => {
    const q = makeBirthdayQuest({ id: 'v_test', name: 'Testy' }, TODAY, null);
    const base = { today: TODAY, hour: 10, season: 'summer' as const, birthday: true, openTaskCount: 1, lastTalkDay: null, complete: null, active: q, rng: mulberry32(1) };
    const say = (ctx: string) => `[${ctx}]`;
    const mine = buildConversation({ ...base, birthdayGreeting: 'Happy me!', birthdayWish: 'My wish.' }, say);
    expect(mine.steps[0]).toEqual({ context: 'birthday', text: 'Happy me!' });
    expect(mine.steps.find((s) => s.context === 'questOffer')?.text).toBe('My wish.');
    expect(mine.steps.find((s) => s.context === 'questDetail')?.text).toMatch(/^Birthday quest: /);
    const generic = buildConversation(base, say);
    expect(generic.steps[0].text).toBe('[birthday]');
    expect(generic.steps.find((s) => s.context === 'questOffer')?.text).toBe('[questOffer]');
  });
});

describe('friendship milestones (store)', () => {
  it('a chat that tips a milestone: the keepsake is granted once, the villager says so, the card comes after the chat', () => {
    const grants = record('reward:grant');
    const cards = record('gift:received');
    useVillagers.setState({ friendship: { v_test: 25 }, dailyOfferDay: TODAY });
    st().startTalk('v_test');
    expect(st().friendship.v_test).toBe(30);
    expect(st().milestones.v_test).toBe(1);
    expect(grants.calls).toHaveLength(1);
    expect(grants.calls[0]).toMatchObject({ source: 'gift', reward: { coins: 0, stars: 0, xp: 0, items: [FIXTURE_KEEPSAKES[0]] } });
    expect(cards.calls).toHaveLength(0);
    const heard = listen();
    expect(heard).toContain(`Friends! Take this Item ${FIXTURE_KEEPSAKES[0]}.`);
    expect(heard).toContain(`You and Testy are now Friends! Item ${FIXTURE_KEEPSAKES[0]} is in your bag.`);
    st().endTalk();
    expect(cards.calls).toEqual([{ itemId: FIXTURE_KEEPSAKES[0], fromVillagerId: 'v_test', message: `Friends! Take this Item ${FIXTURE_KEEPSAKES[0]}.` }]);

    // Talking again (same day or later) never grants it twice.
    st().startTalk('v_test');
    st().endTalk();
    setFrozenTime(new Date(2026, 5, 16, 10).getTime());
    st().startTalk('v_test');
    st().endTalk();
    expect(st().friendship.v_test).toBe(35);
    expect(grants.calls).toHaveLength(1);
    expect(cards.calls).toHaveLength(1);
    grants.off();
    cards.off();
  });

  it('claiming a bonus quest from the panel tips a milestone: quest reward first, then the keepsake card', () => {
    const seen: string[] = [];
    const offs = [
      bus.on('villagerQuest:claimed', () => seen.push('claimed')),
      bus.on('reward:grant', ({ source }) => seen.push(`grant:${source}`)),
      bus.on('gift:received', ({ itemId }) => seen.push(`card:${itemId}`))
    ];
    random = () => 0.99; // no random quest item
    st().refreshDaily();
    const q = questsOf('v_test')[0];
    for (let i = 0; i < q.target; i++) complete({ category: 'health', size: q.params.size ?? 'M', wasOverdue: true });
    useVillagers.setState({ friendship: { v_test: 50 }, milestones: { v_test: 1 } });
    st().claimQuest(q.id);
    expect(st().friendship.v_test).toBe(60);
    expect(st().milestones.v_test).toBe(2);
    expect(seen).toEqual(['claimed', 'grant:villagerQuest', 'grant:gift', `card:${FIXTURE_KEEPSAKES[1]}`]);
    offs.forEach((off) => off());
  });

  it('claiming in a chat: the villager hands the keepsake over in their own words', () => {
    random = () => 0.99;
    st().refreshDaily();
    const q = questsOf('v_test')[0];
    for (let i = 0; i < q.target; i++) complete({ category: 'health', size: q.params.size ?? 'M', wasOverdue: true });
    useVillagers.setState({ friendship: { v_test: 90 }, milestones: { v_test: 2 }, lastTalkDay: { v_test: TODAY } });
    const cards = record('gift:received');
    st().startTalk('v_test');
    listen();
    st().choose(st().dialogue!.choices![0]);
    expect(st().milestones.v_test).toBe(3);
    expect(isBestFriend('v_test')).toBe(true);
    const after = st().dialogue!.lines;
    expect(after[0]).toMatch(/^Thank you so much, Ada/);
    expect(after[1]).toBe(`Best friends! Take this Item ${FIXTURE_KEEPSAKES[2]}, Ada.`);
    expect(after[2]).toBe(`You and Testy are now Best friends! Item ${FIXTURE_KEEPSAKES[2]} is in your wardrobe, and their bonus quests have better gift odds.`);
    expect(cards.calls).toHaveLength(0);
    st().endTalk();
    expect(cards.calls.map((c) => c.itemId)).toEqual([FIXTURE_KEEPSAKES[2]]);
    cards.off();
  });

  it('milestones survive undo: nothing is taken back and nothing is granted again', () => {
    st().refreshDaily();
    const q = questsOf('v_test')[0];
    const recs = Array.from({ length: q.target }, () => complete({ category: 'health', size: q.params.size ?? 'M', wasOverdue: true }));
    useVillagers.setState({ friendship: { v_test: 20 } });
    st().claimQuest(q.id);
    expect(st().milestones.v_test).toBe(1);
    const grants = record('reward:grant');
    for (const r of recs) {
      completions = completions.filter((c) => c.id !== r.id);
      handleUncompleted(r);
    }
    st().syncQuests();
    st().refreshDaily();
    expect(st().milestones.v_test).toBe(1);
    expect(st().friendship.v_test).toBe(30);
    expect(catchUpMilestones()).toEqual([]);
    expect(grants.calls).toHaveLength(0);
    grants.off();
  });

  it('persists and hydrates; garbage is tolerated', () => {
    useVillagers.setState({ friendship: { v_test: 70 }, milestones: { v_test: 2 }, birthdayQuestDay: { v_test: TODAY } });
    const round = sanitizePersisted(JSON.parse(JSON.stringify(serializeVillagers())));
    expect(round.milestones).toEqual({ v_test: 2 });
    expect(round.birthdayQuestDay).toEqual({ v_test: TODAY });
    const messy = sanitizePersisted({ milestones: { a: 2.9, b: -1, c: 'x', d: 99 }, birthdayQuestDay: { a: 'nope', b: TODAY } });
    expect(messy.milestones).toEqual({ a: 2, d: 10 });
    expect(messy.birthdayQuestDay).toEqual({ b: TODAY });
    expect(sanitizePersisted({ friendship: { a: 40 } }).milestones).toEqual({});
  });

  it('old saves: hearts that already earned milestones get them all at once, in one reward and without cards', () => {
    const grants = record('reward:grant');
    const cards = record('gift:received');
    // A save from before milestones existed: hearts, but no `milestones`.
    useVillagers.setState({ ...sanitizePersisted({ friendship: { v_test: 100, v_two: 35, v_gone: 100 } }) });
    const gifts = catchUpMilestones();
    expect(gifts.map((g) => `${g.villagerId}:${g.tier}`)).toEqual(['v_test:0', 'v_test:1', 'v_test:2', 'v_two:0']);
    expect(st().milestones).toEqual({ v_test: 3, v_two: 1 });
    expect(grants.calls).toHaveLength(1);
    expect(grants.calls[0].reward.items).toEqual([...FIXTURE_KEEPSAKES, FIXTURE_KEEPSAKES[0]]);
    expect(cards.calls).toHaveLength(0);
    // Idempotent: the next load has nothing left to catch up, and chatting does not re-grant.
    expect(catchUpMilestones()).toEqual([]);
    st().startTalk('v_two');
    st().endTalk();
    expect(grants.calls).toHaveLength(1);
    expect(cards.calls).toHaveLength(0);
    expect(milestoneNote(gifts[0])).toBe(`You and Testy are now Friends! Item ${FIXTURE_KEEPSAKES[0]} is in your bag.`);
    grants.off();
    cards.off();
  });

  it('friends hear lines of their own tier; best friends hear one in every chat', () => {
    useVillagers.setState({ dailyOfferDay: TODAY });
    const all = new Set<string>();
    // Nobody special yet: never a friendship line.
    st().startTalk('v_test');
    for (const l of listen()) all.add(l);
    st().endTalk();
    expect([...all].some((l) => /^(Friend|Close|Best) (one|two|three)/.test(l))).toBe(false);

    useVillagers.setState({ friendship: { v_test: 40 }, milestones: { v_test: 1 } });
    const heardAsFriend = new Set<string>();
    for (let i = 0; i < 30; i++) {
      st().startTalk('v_test');
      for (const l of listen()) if (/^(Friend|Close|Best) (one|two|three)/.test(l)) heardAsFriend.add(l);
      st().endTalk();
    }
    expect(heardAsFriend.size).toBe(3);
    expect([...heardAsFriend].every((l) => l.startsWith('Friend '))).toBe(true);
    expect(heardAsFriend.has('Friend one, Ada.')).toBe(true);

    useVillagers.setState({ friendship: { v_test: 100 }, milestones: { v_test: 3 } });
    const tiersHeard = new Set<string>();
    for (let i = 0; i < 40; i++) {
      st().startTalk('v_test');
      const bond = listen().filter((l) => /^(Friend|Close|Best) (one|two|three)/.test(l));
      expect(bond).toHaveLength(1);
      tiersHeard.add(bond[0].split(' ')[0]);
      st().endTalk();
    }
    expect(tiersHeard).toEqual(new Set(['Friend', 'Close', 'Best']));
  });

  it('a best friend improves the item odds of a bonus quest', () => {
    const claimWith = (milestones: Record<string, number>): string[] => {
      useVillagers.setState({ quests: [], lastQuestDay: {}, dailyOfferDay: null, friendship: { v_test: 100 }, milestones });
      completions = [];
      random = mulberry32(42);
      st().refreshDaily();
      const q = questsOf('v_test')[0];
      const base = FIXTURE_TEMPLATES.find((t) => t.id === q.templateId)!.reward.itemChance;
      for (let i = 0; i < q.target; i++) complete({ category: 'health', size: q.params.size ?? 'M', wasOverdue: true });
      // A roll that just misses the usual chance and falls inside the best-friend bonus.
      const rolls = [base + BEST_FRIEND_ITEM_BONUS / 2, 0];
      random = () => rolls.shift() ?? 0;
      st().claimQuest(q.id);
      return st().quests.find((x) => x.id === q.id)!.reward.items;
    };
    expect(claimWith({ v_test: 2 })).toEqual([]);
    expect(claimWith({ v_test: 3 })).toEqual([FIXTURE_GIFTS[0].id]);
  });
});

describe('birthdays (store)', () => {
  const birthdayVillager = () => fixtureVillager({ id: 'v_bday', name: 'Candle', birthday: { month: 6, day: 15 } });

  it('on the birthday the villager has a birthday quest, tracked like any other and credited with earlier tasks', () => {
    villagers = [birthdayVillager(), ...villagers];
    complete();
    const offered = record('villagerQuest:offered');
    st().refreshDaily();
    const mine = questsOf('v_bday');
    expect(mine).toHaveLength(1);
    expect(isBirthdayQuest(mine[0])).toBe(true);
    expect(mine[0]).toMatchObject({ status: 'active', progress: 1, target: 2, offeredDay: TODAY, expiresDay: TODAY });
    expect(FIXTURE_BIRTHDAY_KEEPSAKES).toContain(mine[0].reward.items[0]);
    expect(offered.calls.some((c) => c.quest.id === mine[0].id)).toBe(true);
    expect(st().birthdayQuestDay.v_bday).toBe(TODAY);
    // Nobody else gets one, and a second refresh does not add another.
    expect(st().quests.filter(isBirthdayQuest)).toHaveLength(1);
    st().refreshDaily();
    st().startTalk('v_bday');
    st().endTalk();
    expect(questsOf('v_bday')).toHaveLength(1);
    // Undo and redo are exact, like every bonus quest.
    const r = complete();
    expect(questsOf('v_bday')[0].status).toBe('complete');
    completions = completions.filter((c) => c.id !== r.id);
    handleUncompleted(r);
    expect(questsOf('v_bday')[0]).toMatchObject({ status: 'active', progress: 1 });
    offered.off();
  });

  it('it comes on top of the usual three, also when the other slots are already taken', () => {
    villagers = [birthdayVillager(), ...villagers, fixtureVillager({ id: 'v_three' }), fixtureVillager({ id: 'v_four' })];
    st().refreshDaily();
    expect(questsOf('v_bday').filter(isBirthdayQuest)).toHaveLength(1);
    expect(st().quests.filter((q) => !isBirthdayQuest(q)).length).toBeGreaterThanOrEqual(2);
  });

  it('the chat: birthday greeting, the wish, then a party and a keepsake when the reward is claimed', () => {
    villagers = [birthdayVillager(), ...villagers];
    st().refreshDaily();
    st().startTalk('v_bday');
    const first = listen();
    expect(first[0]).toBe('It is my birthday, Ada!');
    expect(first).toContain('My wish: a couple of your tasks.');
    expect(first.some((l) => l.startsWith('Birthday quest: Candle\'s birthday wish: finish 2 tasks.'))).toBe(true);
    st().endTalk();

    complete();
    complete();
    const q = questsOf('v_bday')[0];
    expect(q.status).toBe('complete');
    const grants = record('reward:grant');
    st().startTalk('v_bday');
    const second = listen();
    expect(second[0]).toBe('It is my birthday, Ada!');
    expect(st().dialogue!.choices![0]).toMatchObject({ action: 'claimQuest', questId: q.id });
    st().choose(st().dialogue!.choices![0]);
    const keepsake = q.reward.items[0];
    expect(st().dialogue!.lines.slice(0, 2)).toEqual(['Party time, Ada!', `A party favor: Item ${keepsake}.`]);
    expect(grants.calls[0]).toMatchObject({ source: 'villagerQuest', reward: { coins: 60, stars: 1, items: [keepsake] } });
    expect(st().party?.villagerId).toBe('v_bday');
    expect(questsOf('v_bday')[0].status).toBe('claimed');
    st().endTalk();

    // Once per birthday: nothing new today, a normal quest tomorrow, and the keepsake stays whatever is undone.
    st().refreshDaily();
    expect(questsOf('v_bday')).toHaveLength(1);
    setFrozenTime(new Date(2026, 5, 16, 10).getTime());
    st().refreshDaily();
    expect(questsOf('v_bday').filter((x) => x.offeredDay === '2026-06-16').every((x) => !isBirthdayQuest(x))).toBe(true);
    expect(questsOf('v_bday').find(isBirthdayQuest)?.status).toBe('claimed');
    grants.off();
  });

  it('an unfinished birthday quest just ends with the day; a villager moving in on their birthday brings it', () => {
    villagers = [birthdayVillager()];
    offerFromNewVillager('v_bday');
    expect(questsOf('v_bday')).toHaveLength(1);
    expect(isBirthdayQuest(questsOf('v_bday')[0])).toBe(true);
    setFrozenTime(new Date(2026, 5, 16, 10).getTime());
    st().refreshDaily();
    expect(questsOf('v_bday').find(isBirthdayQuest)?.status).toBe('expired');
  });

  it('a 29 February birthday is kept on 28 February, and on the 29th in a leap year', () => {
    villagers = [fixtureVillager({ id: 'v_leap', birthday: { month: 2, day: 29 } })];
    setFrozenTime(new Date(2027, 1, 28, 10).getTime());
    st().refreshDaily();
    expect(questsOf('v_leap').filter(isBirthdayQuest)).toHaveLength(1);
    useVillagers.setState({ quests: [], lastQuestDay: {}, dailyOfferDay: null, birthdayQuestDay: {} });
    setFrozenTime(new Date(2028, 1, 28, 10).getTime());
    st().refreshDaily();
    expect(questsOf('v_leap').filter(isBirthdayQuest)).toHaveLength(0);
    setFrozenTime(new Date(2028, 1, 29, 10).getTime());
    st().refreshDaily();
    expect(questsOf('v_leap').filter(isBirthdayQuest)).toHaveLength(1);
  });

  it('a birthday at the turn of the year starts on the right day', () => {
    villagers = [fixtureVillager({ id: 'v_nyd', birthday: { month: 1, day: 1 } })];
    setFrozenTime(new Date(2026, 11, 31, 23, 30).getTime());
    st().refreshDaily();
    expect(st().quests.filter(isBirthdayQuest)).toHaveLength(0);
    setFrozenTime(new Date(2027, 0, 1, 0, 5).getTime());
    st().refreshDaily();
    expect(st().quests.filter(isBirthdayQuest).map((q) => q.offeredDay)).toEqual(['2027-01-01']);
  });
});

describe('bus wiring: goals, catch-up and parties', () => {
  const goal = (over: Partial<Goal> = {}): Goal => ({ id: 'g1', title: 'Learn piano', islandId: 'sprout-cove', ...over }) as Goal;
  const reward = { coins: 100, stars: 5, xp: 100, items: [] };
  const bubbleOf = (id: string) => useBubbles.getState().bubbles[id];

  beforeEach(() => {
    initVillagers();
    vi.useFakeTimers();
    place('v_test', 2);
    place('v_two', 5);
  });

  it('a goal built on its own makes everyone nearby cheer at once, and the cheer line follows its celebration', () => {
    place('v_far', 40);
    bus.emit('goal:completed', { goal: goal(), reward });
    // Emote + hop straight away for the villagers in view (not the one across the island).
    expect(useEmotes.getState().emotes.v_test?.kind).toBe('star');
    expect(useEmotes.getState().emotes.v_two?.kind).toBe('star');
    expect(useEmotes.getState().emotes.v_far).toBeUndefined();
    expect(villagerRuntime.get('v_test')!.hop).toBeGreaterThan(0);
    expect(villagerRuntime.get('v_two')!.hop).toBeGreaterThan(0);
    expect(villagerRuntime.get('v_far')!.hop).toBe(0);
    expect(bubbleOf('v_test')).toBeUndefined();

    // The landmark it builds does not get a second, separate remark.
    bus.emit('landmark:built', { landmark: { goalId: 'g1', landmarkId: 'lm_x', islandId: 'sprout-cove', slot: 0, goalTitle: 'Learn piano', builtAt: 0 } });
    vi.advanceTimersByTime(1000);
    expect(bubbleOf('v_test')).toBeUndefined();

    bus.emit('celebration:end', { kind: 'goal' });
    vi.advanceTimersByTime(300);
    expect(bubbleOf('v_test')).toMatchObject({ text: 'You built Learn piano!', context: 'goalCompleted' });
    expect(bubbleOf('v_two')).toMatchObject({ context: 'landmark' });
    // Said once: neither a second celebration nor the fallback timer repeats it.
    const key = bubbleOf('v_test').key;
    bus.emit('celebration:end', { kind: 'goal' });
    vi.advanceTimersByTime(20000);
    expect(useBubbles.getState().bubbles.v_test?.key ?? key).toBe(key);
  });

  it('without a celebration the cheer line still comes; a goal built elsewhere gets no landmark remark', () => {
    bus.emit('goal:completed', { goal: goal({ id: 'g2', title: 'Run 5k', islandId: 'blossom-key' }), reward });
    vi.advanceTimersByTime(8000);
    expect(bubbleOf('v_test')).toBeUndefined();
    vi.advanceTimersByTime(1500);
    expect(bubbleOf('v_test')).toMatchObject({ text: 'You built Run 5k!', context: 'goalCompleted' });
    expect(bubbleOf('v_two')).toBeUndefined();
    expect(useEmotes.getState().emotes.v_two).toBeDefined();
  });

  it('nobody interrupts a conversation with the cheer line', () => {
    bus.emit('goal:completed', { goal: goal({ id: 'g3' }), reward });
    useVillagers.setState({ talkingTo: 'v_test' });
    bus.emit('celebration:end', { kind: 'goal' });
    vi.advanceTimersByTime(500);
    expect(bubbleOf('v_test')).toBeUndefined();
    useVillagers.setState({ talkingTo: null });
  });

  it('finishing a step of a goal is an ordinary task reaction: the goal line belongs to the build', () => {
    const r = fixtureRecord({ goalId: 'g1', dayKey: TODAY });
    bus.emit('task:completed', { task: { id: r.taskId, subtasks: [] } as never, record: r });
    vi.advanceTimersByTime(100);
    expect(bubbleOf('v_test')?.context).not.toBe('goalCompleted');
    expect(bubbleOf('v_test')).toBeDefined();
    // A goal:completed for another goal later does not change that bubble's meaning either.
    expect(useEmotes.getState().emotes.v_test).toBeUndefined();
  });

  it('loading an old save tells the player once about the keepsakes that were waiting', () => {
    useVillagers.setState({ friendship: { v_test: 100, v_two: 60 } });
    const cards = record('gift:received');
    bus.emit('save:loaded', { fresh: false });
    const toasts = useUI.getState().toasts.filter((t) => /keepsake/.test(t.text));
    expect(toasts).toHaveLength(1);
    expect(toasts[0].text).toBe('2 friends saved 5 keepsakes for you. They are in your bag!');
    expect(toasts[0].action?.label).toBe('See friends');
    expect(cards.calls).toHaveLength(0);
    expect(st().milestones).toEqual({ v_test: 3, v_two: 2 });
    useUI.setState({ toasts: [] });
    bus.emit('save:loaded', { fresh: false });
    expect(useUI.getState().toasts.filter((t) => /keepsake/.test(t.text))).toHaveLength(0);
    cards.off();
  });

  it('claiming the birthday quest throws a party: confetti, everyone hops, the birthday villager speaks', () => {
    villagers = [fixtureVillager({ id: 'v_bday', name: 'Candle', birthday: { month: 6, day: 15 } }), ...villagers];
    place('v_bday', 1);
    st().refreshDaily();
    complete();
    complete();
    const q = questsOf('v_bday')[0];
    vi.mocked(confettiRain).mockClear();
    st().claimQuest(q.id);
    expect(confettiRain).toHaveBeenCalledTimes(1);
    expect(partyRuntime.until).toBeGreaterThan(0);
    expect(bubbleOf('v_bday')).toMatchObject({ text: 'Party time, Ada!', context: 'birthday' });
    expect(useEmotes.getState().emotes.v_bday?.kind).toBe('heart');
    expect(useEmotes.getState().emotes.v_two?.kind).toBe('note');
  });

  it('a friendship keepsake is not announced a second time as a surprise gift', () => {
    bus.emit('gift:received', { itemId: FIXTURE_KEEPSAKES[0], fromVillagerId: 'v_test', message: 'Friends!' });
    expect(bubbleOf('v_test')).toBeUndefined();
    expect(useEmotes.getState().emotes.v_test?.kind).toBe('heart');
    bus.emit('gift:received', { itemId: 'decor_tiny_star', fromVillagerId: 'v_test', message: '' });
    expect(bubbleOf('v_test')?.context).toBe('gift');
  });
});
