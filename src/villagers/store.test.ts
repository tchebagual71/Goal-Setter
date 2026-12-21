import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Isolate from sibling modules: the store only reaches them through `env`, which tests override.
vi.mock('../content', () => ({ CONTENT: { villagers: [], dialogue: [], questTemplates: [] }, getIsland: () => ({ name: 'Sprout Cove' }), getItem: () => undefined, giftTable: () => [] }));
vi.mock('../progression', () => ({ isVillagerUnlocked: () => true }));
vi.mock('../quests', () => ({ selectOpenTasks: () => [], tasksCompletedOn: () => 0, useQuests: { getState: () => ({ streak: { current: 0 } }) } }));
vi.mock('../avatar', () => ({ useAvatar: { getState: () => ({ look: { name: 'Ada' } }) } }));
vi.mock('../world', () => ({ getClock: () => ({ hour: 10, season: 'summer' }), useWorld: { getState: () => ({ currentIsland: 'sprout-cove' }) } }));

import { bus } from '../core/events';
import { mulberry32 } from '../core/rng';
import { setFrozenTime } from '../core/time';
import type { CompletionRecord, Task, VillagerQuest } from '../core/types';
import { setVillagerEnv } from './env';
import { FRIENDSHIP_MAX, claimableQuestCount, handleCompleted, handleUncompleted, offerFromNewVillager, sanitizePersisted, selectTrackedQuests, serializeVillagers, useVillagers } from './store';
import { FIXTURE_GIFTS, FIXTURE_LINES, FIXTURE_TEMPLATES, fixtureRecord, fixtureSocialEnv, fixtureVillager } from './testFixtures';

const villagers = [fixtureVillager(), fixtureVillager({ id: 'v_two', name: 'Duo', species: 'fox', personality: 'grumpy' })];
let openTasks: Task[] = [];
/** Stand-in for the quests store: every completion recorded so far. */
let completions: CompletionRecord[] = [];

/** Complete / undo a task the way the game does: the quests store records it, then the bus tells villagers. */
function complete(over: Partial<CompletionRecord> = {}): CompletionRecord {
  const r = fixtureRecord(over);
  completions.push(r);
  handleCompleted(r, null);
  return r;
}
function undo(r: CompletionRecord): void {
  completions = completions.filter((c) => c.id !== r.id);
  handleUncompleted(r);
}
const questOf = (villagerId: string) => useVillagers.getState().quests.find((q) => q.villagerId === villagerId);
const talkThrough = () => {
  let guard = 0;
  while (useVillagers.getState().dialogue && !useVillagers.getState().dialogue?.choices && guard++ < 20) useVillagers.getState().advanceDialogue();
};

function reset() {
  useVillagers.setState({ quests: [], friendship: {}, lastTalkDay: {}, lastQuestDay: {}, dailyOfferDay: null, milestones: {}, birthdayQuestDay: {}, party: null, talkingTo: null, dialogue: null });
}

beforeEach(() => {
  setFrozenTime(new Date(2026, 5, 15, 10).getTime());
  openTasks = [];
  completions = [];
  setVillagerEnv({
    ...fixtureSocialEnv(),
    villagers: () => villagers,
    lines: () => FIXTURE_LINES,
    templates: () => FIXTURE_TEMPLATES,
    giftTable: () => FIXTURE_GIFTS,
    itemName: () => 'Tiny Star',
    islandName: () => 'Sprout Cove',
    isUnlocked: () => true,
    openTasks: () => openTasks,
    tasksToday: () => completions.length,
    completionsOn: (day) => completions.filter((c) => c.dayKey === day),
    taskById: () => null,
    streak: () => 2,
    playerName: () => 'Ada',
    hour: () => 10,
    season: () => 'summer',
    currentIsland: () => 'sprout-cove',
    random: mulberry32(42)
  });
  reset();
});

afterAll(() => setFrozenTime(null));

describe('villagers store', () => {
  it('refreshDaily starts tracked quests once per day', () => {
    const offered = vi.fn();
    const off = bus.on('villagerQuest:offered', offered);
    useVillagers.getState().refreshDaily();
    const n = useVillagers.getState().quests.length;
    expect(n).toBe(2);
    expect(useVillagers.getState().quests.every((q) => q.status === 'active' && q.progress === 0)).toBe(true);
    useVillagers.getState().refreshDaily();
    expect(useVillagers.getState().quests.length).toBe(n);
    expect(offered).toHaveBeenCalledTimes(2);
    off();
  });

  it('startTalk builds a dialogue, raises friendship once per day and emits talkStart', () => {
    const started = vi.fn();
    const off = bus.on('villager:talkStart', started);
    useVillagers.getState().startTalk('v_test');
    const s = useVillagers.getState();
    expect(s.talkingTo).toBe('v_test');
    expect(s.dialogue?.lines.length).toBeGreaterThan(1);
    expect(s.dialogue?.lines.join(' ')).not.toMatch(/[{}]/);
    expect(s.friendship.v_test).toBe(5);
    expect(started).toHaveBeenCalledWith({ villagerId: 'v_test' });
    useVillagers.getState().endTalk();
    useVillagers.getState().startTalk('v_test');
    expect(useVillagers.getState().friendship.v_test).toBe(5);
    off();
  });

  it('tracks from the start of the day without talking to anyone, and never asks to accept', () => {
    useVillagers.getState().refreshDaily();
    const q = questOf('v_test')!;
    expect(q.status).toBe('active');
    const progressed = vi.fn();
    const off = bus.on('villagerQuest:progress', progressed);
    complete({ category: 'health' });
    expect(questOf('v_test')).toMatchObject({ progress: 1 });
    expect(progressed).toHaveBeenCalledTimes(2); // both villagers' quests moved
    off();
    // The first chat tells the player about it: progress so far, no choices.
    useVillagers.getState().startTalk('v_test');
    const d = useVillagers.getState().dialogue!;
    expect(d.choices).toBeUndefined();
    if (questOf('v_test')!.status === 'active') expect(d.lines.join(' ')).toContain(`already at 1/${q.target} today`);
    while (useVillagers.getState().dialogue) useVillagers.getState().advanceDialogue();
    expect(useVillagers.getState().talkingTo).toBeNull();
  });

  it('retroactive credit: tasks done before the quest existed count when the villager is first met', () => {
    // A full day of tasks, done before any villager quest exists (no daily refresh has run yet).
    for (let i = 0; i < 4; i++) complete({ category: 'health', wasOverdue: true });
    expect(useVillagers.getState().quests).toHaveLength(0);
    const completed = vi.fn();
    const off = bus.on('villagerQuest:completed', completed);
    useVillagers.getState().startTalk('v_test');
    const q = questOf('v_test')!;
    expect(q.status).toBe('complete');
    expect(q.progress).toBe(q.target);
    expect(q.countedCompletionIds).toHaveLength(4);
    // Every finished quest is announced exactly once (the one being talked about by the villager in person).
    const done = useVillagers.getState().quests.filter((x) => x.status === 'complete');
    expect(completed).toHaveBeenCalledTimes(done.length - 1);
    off();
    // ...and the villager offers the claim straight away.
    talkThrough();
    expect(useVillagers.getState().dialogue?.choices?.map((c) => c.action)).toEqual(['claimQuest', 'close']);
  });

  it('retroactive credit: a quest generated later in the day starts with what is already done', () => {
    complete({ category: 'health' });
    useVillagers.getState().refreshDaily();
    for (const q of useVillagers.getState().quests) {
      if (q.kind === 'completeCount' || q.kind === 'comboReach' || q.kind === 'completeCategory') expect(q.progress).toBe(1);
      expect(q.countedCompletionIds.length).toBe(q.progress);
    }
    expect(useVillagers.getState().quests.some((q) => q.progress === 1)).toBe(true);
  });

  it('a villager who moves in brings a quest that already counts today', () => {
    for (let i = 0; i < 4; i++) complete({ category: 'health' });
    offerFromNewVillager('v_test');
    expect(questOf('v_test')).toMatchObject({ status: 'complete' });
    offerFromNewVillager('v_test');
    expect(useVillagers.getState().quests).toHaveLength(1);
  });

  it('progress, exact undo, and claim with reward grant and friendship cap', () => {
    useVillagers.getState().refreshDaily();
    const q = questOf('v_test')!;
    const records = Array.from({ length: q.target }, () => complete({ category: 'health', size: q.params.size ?? 'M', wasOverdue: true }));
    expect(questOf('v_test')?.status).toBe('complete');
    expect(claimableQuestCount()).toBeGreaterThanOrEqual(1);

    // Undo takes exactly one step back and reopens the quest; redoing completes it again.
    undo(records[records.length - 1]);
    expect(questOf('v_test')).toMatchObject({ status: 'active', progress: q.target - 1 });
    expect(questOf('v_test')?.countedCompletionIds).not.toContain(records[records.length - 1].id);
    // No reward for a reopened quest.
    const grants = vi.fn();
    const off = bus.on('reward:grant', grants);
    useVillagers.getState().claimQuest(q.id);
    expect(grants).not.toHaveBeenCalled();
    const again = complete({ category: 'health', size: q.params.size ?? 'M', wasOverdue: true });
    expect(questOf('v_test')?.status).toBe('complete');

    // The reward is granted on claim, once.
    useVillagers.setState({ friendship: { v_test: 95 }, milestones: { v_test: 3 } });
    useVillagers.getState().claimQuest(q.id);
    expect(questOf('v_test')?.status).toBe('claimed');
    expect(useVillagers.getState().friendship.v_test).toBe(FRIENDSHIP_MAX);
    expect(grants).toHaveBeenCalledTimes(1);
    expect(grants.mock.calls[0][0]).toMatchObject({ source: 'villagerQuest', reward: { coins: q.reward.coins, stars: q.reward.stars } });
    useVillagers.getState().claimQuest(q.id);
    expect(grants).toHaveBeenCalledTimes(1);

    // Undo after claim never takes the reward back, also not through a later re-sync.
    const claimed = questOf('v_test');
    undo(records[0]);
    undo(again);
    useVillagers.getState().syncQuests();
    useVillagers.getState().refreshDaily();
    expect(questOf('v_test')).toEqual(claimed);
    off();
  });

  it('undoing a task beyond the target keeps a finished quest finished', () => {
    useVillagers.getState().refreshDaily();
    const q = questOf('v_test')!;
    const records = Array.from({ length: q.target + 1 }, () => complete({ category: 'health', wasOverdue: true }));
    expect(questOf('v_test')?.status).toBe('complete');
    undo(records[0]);
    expect(questOf('v_test')).toMatchObject({ status: 'complete', progress: q.target });
    undo(records[1]);
    expect(questOf('v_test')).toMatchObject({ status: 'active', progress: q.target - 1 });
  });

  it('claiming in conversation grants the reward at that moment', () => {
    for (let i = 0; i < 4; i++) complete({ category: 'health' });
    const grants = vi.fn();
    const off = bus.on('reward:grant', grants);
    useVillagers.getState().startTalk('v_test');
    talkThrough();
    expect(grants).not.toHaveBeenCalled();
    const d = useVillagers.getState().dialogue!;
    useVillagers.getState().choose(d.choices![0]);
    expect(grants).toHaveBeenCalledTimes(1);
    expect(questOf('v_test')?.status).toBe('claimed');
    expect(useVillagers.getState().dialogue?.lines[0]).toContain('Thank you');
    off();
  });

  it('selectTrackedQuests lists ready quests first, then today\'s in progress', () => {
    useVillagers.getState().refreshDaily();
    const [a, b] = useVillagers.getState().quests;
    useVillagers.setState({ quests: [a, { ...b, status: 'complete', progress: b.target }, { ...a, id: 'gone', status: 'expired' }, { ...a, id: 'paid', status: 'claimed' }] });
    expect(selectTrackedQuests(useVillagers.getState()).map((q) => q.id)).toEqual([b.id, a.id]);
    expect(selectTrackedQuests(useVillagers.getState(), '2026-06-16').map((q) => q.id)).toEqual([b.id]);
  });

  it('day change expires yesterday’s unfinished quests and starts new ones', () => {
    useVillagers.getState().refreshDaily();
    const first = useVillagers.getState().quests.map((q) => q.id);
    setFrozenTime(new Date(2026, 5, 16, 9).getTime());
    useVillagers.getState().refreshDaily();
    const s = useVillagers.getState();
    for (const id of first) expect(s.quests.find((q) => q.id === id)?.status).toBe('expired');
    expect(s.quests.filter((q) => q.status === 'active' && q.offeredDay === '2026-06-16').length).toBe(2);
  });

  it('a finished quest stays claimable after its day, and yesterday\'s tasks do not count for today', () => {
    useVillagers.getState().refreshDaily();
    const q = questOf('v_test')!;
    for (let i = 0; i < q.target; i++) complete({ category: 'health', wasOverdue: true });
    setFrozenTime(new Date(2026, 5, 16, 9).getTime());
    useVillagers.getState().refreshDaily();
    expect(useVillagers.getState().quests.find((x) => x.id === q.id)?.status).toBe('complete');
    const todays = useVillagers.getState().quests.filter((x) => x.offeredDay === '2026-06-16');
    expect(todays.length).toBeGreaterThan(0);
    expect(todays.every((x) => x.progress === 0 && x.status === 'active')).toBe(true);
  });

  it('handles empty content gracefully', () => {
    setVillagerEnv({ ...fixtureSocialEnv(), villagers: () => [], templates: () => [], lines: () => [], completionsOn: () => [], taskById: () => null });
    useVillagers.getState().refreshDaily();
    useVillagers.getState().startTalk('v_missing');
    expect(useVillagers.getState().dialogue).toBeNull();
    expect(useVillagers.getState().quests).toHaveLength(0);
  });

  it('serializes and hydrates tolerant of garbage', () => {
    useVillagers.getState().refreshDaily();
    const snap = serializeVillagers();
    expect(sanitizePersisted(JSON.parse(JSON.stringify(snap)))).toEqual(snap);
    const messy = sanitizePersisted({
      quests: [null, 5, { id: 'x' }, { ...snap.quests[0], progress: 99, reward: 'nope', countedCompletionIds: [1, 'a'] }, snap.quests[0]],
      friendship: { a: 250, b: -3, c: 'x' },
      lastTalkDay: { a: '2026-06-15', b: 'not-a-day' },
      lastQuestDay: 7,
      dailyOfferDay: 'nah'
    });
    expect(messy.quests).toHaveLength(1);
    expect(messy.quests[0].progress).toBe(messy.quests[0].target);
    expect(messy.quests[0].reward).toEqual({ coins: 0, stars: 0, xp: 0, items: [] });
    expect(messy.quests[0].countedCompletionIds).toEqual(['a']);
    expect(messy.friendship).toEqual({ a: 100, b: 0 });
    expect(messy.lastTalkDay).toEqual({ a: '2026-06-15' });
    expect(messy.lastQuestDay).toEqual({});
    expect(messy.dailyOfferDay).toBeNull();
    expect(sanitizePersisted(undefined)).toEqual({ quests: [], friendship: {}, lastTalkDay: {}, lastQuestDay: {}, dailyOfferDay: null, milestones: {}, birthdayQuestDay: {} });
  });
});

describe('old saves (accept-era quests)', () => {
  const legacy = (over: Record<string, unknown>): Record<string, unknown> => ({
    id: 'vq_old',
    templateId: 'q_count',
    villagerId: 'v_test',
    kind: 'completeCount',
    title: 'Finish 3 tasks',
    description: 'Any tasks count.',
    target: 3,
    progress: 0,
    params: {},
    reward: { coins: 30, stars: 1, xp: 0, items: [] },
    offeredDay: '2026-06-15',
    expiresDay: '2026-06-15',
    status: 'offered',
    countedCompletionIds: [],
    ...over
  });
  /** Load a save the way the game does: hydrate the slice, then the save:loaded refresh. */
  const load = (quests: Record<string, unknown>[], extra: Record<string, unknown> = {}) => {
    useVillagers.setState({ ...sanitizePersisted({ quests, lastQuestDay: { v_test: '2026-06-15' }, dailyOfferDay: '2026-06-15', declined: ['vq_old'], ...extra }), talkingTo: null, dialogue: null });
    useVillagers.getState().refreshDaily();
  };
  const byId = (id: string): VillagerQuest | undefined => useVillagers.getState().quests.find((q) => q.id === id);

  it('an offer that was never accepted becomes tracked and gets credit for today', () => {
    completions = [fixtureRecord(), fixtureRecord()];
    load([legacy({})]);
    expect(byId('vq_old')).toMatchObject({ status: 'active', progress: 2, countedCompletionIds: completions.map((c) => c.id) });
    expect(useVillagers.getState().quests.some((q) => q.status === 'offered')).toBe(false);
  });

  it('an accepted quest keeps its progress and also gains the tasks done before it was accepted', () => {
    const before = fixtureRecord();
    const counted = fixtureRecord();
    completions = [before, counted];
    load([legacy({ status: 'active', progress: 1, countedCompletionIds: [counted.id] })]);
    expect(byId('vq_old')).toMatchObject({ status: 'active', progress: 2 });
    const completed = vi.fn();
    const off = bus.on('villagerQuest:completed', completed);
    complete();
    expect(byId('vq_old')?.status).toBe('complete');
    expect(completed).toHaveBeenCalledTimes(1);
    off();
  });

  it('an accepted quest that the earlier tasks already finish is ready to claim on load', () => {
    completions = [fixtureRecord(), fixtureRecord(), fixtureRecord()];
    const completed = vi.fn();
    const off = bus.on('villagerQuest:completed', completed);
    load([legacy({ status: 'active', progress: 1, countedCompletionIds: [completions[2].id] })]);
    expect(byId('vq_old')?.status).toBe('complete');
    expect(completed).toHaveBeenCalledTimes(1);
    off();
  });

  it('a seeded combo quest is recounted from today instead of being double counted', () => {
    completions = [fixtureRecord(), fixtureRecord()];
    load([legacy({ kind: 'comboReach', status: 'active', progress: 2 })]);
    expect(byId('vq_old')).toMatchObject({ status: 'active', progress: 2 });
  });

  it('complete and claimed quests load unchanged; a finished one from an earlier day stays claimable', () => {
    load([
      legacy({ id: 'vq_done', status: 'complete', progress: 3, countedCompletionIds: ['a', 'b', 'c'], offeredDay: '2026-06-14', expiresDay: '2026-06-14' }),
      legacy({ id: 'vq_paid', status: 'claimed', progress: 3, countedCompletionIds: ['a', 'b', 'c'], offeredDay: '2026-06-14', expiresDay: '2026-06-14' })
    ]);
    expect(byId('vq_done')).toMatchObject({ status: 'complete', progress: 3, countedCompletionIds: ['a', 'b', 'c'] });
    expect(byId('vq_paid')).toMatchObject({ status: 'claimed', progress: 3 });
    const grants = vi.fn();
    const off = bus.on('reward:grant', grants);
    useVillagers.getState().claimQuest('vq_done');
    expect(grants).toHaveBeenCalledTimes(1);
    off();
  });

  it('stale offers and unfinished quests from earlier days expire quietly; the day gets fresh quests', () => {
    load(
      [
        legacy({ id: 'vq_o', offeredDay: '2026-06-13', expiresDay: '2026-06-13' }),
        legacy({ id: 'vq_a', villagerId: 'v_two', status: 'active', progress: 1, offeredDay: '2026-06-14', expiresDay: '2026-06-14' })
      ],
      { lastQuestDay: { v_test: '2026-06-13', v_two: '2026-06-14' }, dailyOfferDay: '2026-06-14' }
    );
    expect(byId('vq_o')?.status).toBe('expired');
    expect(byId('vq_a')?.status).toBe('expired');
    expect(useVillagers.getState().quests.filter((q) => q.offeredDay === '2026-06-15' && q.status === 'active')).toHaveLength(2);
  });

  it('the round trip of a loaded old save is stable', () => {
    completions = [fixtureRecord()];
    load([legacy({})]);
    const snap = serializeVillagers();
    expect(snap).not.toHaveProperty('declined');
    expect(sanitizePersisted(JSON.parse(JSON.stringify(snap)))).toEqual(snap);
  });
});
