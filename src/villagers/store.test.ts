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
import type { Task } from '../core/types';
import { setVillagerEnv } from './env';
import { FRIENDSHIP_MAX, claimableQuestCount, handleCompleted, handleUncompleted, sanitizePersisted, serializeVillagers, useVillagers } from './store';
import { FIXTURE_GIFTS, FIXTURE_LINES, FIXTURE_TEMPLATES, fixtureRecord, fixtureVillager } from './testFixtures';

const villagers = [fixtureVillager(), fixtureVillager({ id: 'v_two', name: 'Duo', species: 'fox', personality: 'grumpy' })];
let openTasks: Task[] = [];

function reset() {
  useVillagers.setState({ quests: [], friendship: {}, lastTalkDay: {}, lastQuestDay: {}, dailyOfferDay: null, talkingTo: null, dialogue: null });
}

beforeEach(() => {
  setFrozenTime(new Date(2026, 5, 15, 10).getTime());
  openTasks = [];
  setVillagerEnv({
    villagers: () => villagers,
    lines: () => FIXTURE_LINES,
    templates: () => FIXTURE_TEMPLATES,
    giftTable: () => FIXTURE_GIFTS,
    itemName: () => 'Tiny Star',
    islandName: () => 'Sprout Cove',
    isUnlocked: () => true,
    openTasks: () => openTasks,
    tasksToday: () => 0,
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
  it('refreshDaily generates offers once per day', () => {
    const offered = vi.fn();
    const off = bus.on('villagerQuest:offered', offered);
    useVillagers.getState().refreshDaily();
    const n = useVillagers.getState().quests.length;
    expect(n).toBe(2);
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

  it('talk offers a quest; accepting via choice activates it and the dialogue ends after farewell', () => {
    useVillagers.getState().startTalk('v_test');
    const d = useVillagers.getState().dialogue;
    expect(d?.choices?.[0].action).toBe('acceptQuest');
    useVillagers.getState().choose(d!.choices![0]);
    const q = useVillagers.getState().quests.find((x) => x.villagerId === 'v_test');
    expect(q?.status).toBe('active');
    const after = useVillagers.getState().dialogue;
    expect(after?.choices).toBeUndefined();
    while (useVillagers.getState().dialogue) useVillagers.getState().advanceDialogue();
    expect(useVillagers.getState().talkingTo).toBeNull();
  });

  it('progress, undo, and claim with reward grant and friendship cap', () => {
    useVillagers.getState().startTalk('v_test');
    const choice = useVillagers.getState().dialogue!.choices![0];
    useVillagers.getState().choose(choice);
    useVillagers.getState().endTalk();
    const q = useVillagers.getState().quests.find((x) => x.status === 'active')!;
    const records = Array.from({ length: q.target }, () =>
      fixtureRecord({ category: 'health', size: q.params.size ?? 'M', wasOverdue: true, reward: { ...fixtureRecord().reward, tasksToday: 3 } })
    );
    for (const r of records) handleCompleted(r, null);
    expect(useVillagers.getState().quests.find((x) => x.id === q.id)?.status).toBe('complete');
    expect(claimableQuestCount()).toBe(1);

    handleUncompleted(records[records.length - 1]);
    expect(useVillagers.getState().quests.find((x) => x.id === q.id)?.status).toBe('active');
    handleCompleted(records[records.length - 1], null);

    const grants = vi.fn();
    const off = bus.on('reward:grant', grants);
    useVillagers.setState({ friendship: { v_test: 95 } });
    useVillagers.getState().claimQuest(q.id);
    expect(useVillagers.getState().quests.find((x) => x.id === q.id)?.status).toBe('claimed');
    expect(useVillagers.getState().friendship.v_test).toBe(FRIENDSHIP_MAX);
    expect(grants).toHaveBeenCalledTimes(1);
    expect(grants.mock.calls[0][0]).toMatchObject({ source: 'villagerQuest', reward: { coins: q.reward.coins, stars: q.reward.stars } });
    useVillagers.getState().claimQuest(q.id);
    expect(grants).toHaveBeenCalledTimes(1);
    // Undo after claim never takes the reward back.
    handleUncompleted(records[0]);
    expect(useVillagers.getState().quests.find((x) => x.id === q.id)?.status).toBe('claimed');
    off();
  });

  it('day change expires yesterday’s quests and makes new offers', () => {
    useVillagers.getState().refreshDaily();
    const first = useVillagers.getState().quests.map((q) => q.id);
    setFrozenTime(new Date(2026, 5, 16, 9).getTime());
    useVillagers.getState().refreshDaily();
    const s = useVillagers.getState();
    for (const id of first) expect(s.quests.find((q) => q.id === id)?.status).toBe('expired');
    expect(s.quests.filter((q) => q.status === 'offered' && q.offeredDay === '2026-06-16').length).toBe(2);
  });

  it('handles empty content gracefully', () => {
    setVillagerEnv({ villagers: () => [], templates: () => [], lines: () => [] });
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
    expect(sanitizePersisted(undefined)).toEqual({ quests: [], friendship: {}, lastTalkDay: {}, lastQuestDay: {}, dailyOfferDay: null });
  });
});
