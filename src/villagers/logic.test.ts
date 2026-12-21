import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../core/rng';
import type { VillagerQuest } from '../core/types';
import { candidates, chooseLine, fill, isBirthday, reactionContext } from './logic/lines';
import { buildConversation, type ConversationInput } from './logic/conversation';
import {
  CLAIM_GRACE_DAYS,
  MAX_ACTIVE_QUESTS,
  acceptOffer,
  applyCompletion,
  canOffer,
  completionMatches,
  expireQuests,
  generateQuest,
  hourLabel,
  pickDailyOfferers,
  revertCompletion,
  rollQuestItem,
  templateWeight
} from './logic/quests';
import { FIXTURE_GIFTS, FIXTURE_LINES, FIXTURE_TEMPLATES, fixtureRecord, fixtureReward, fixtureVillager } from './testFixtures';

const src = { lines: FIXTURE_LINES };

describe('line selection & tokens', () => {
  it('fills tokens and leaves unknown ones', () => {
    expect(fill('Hi {player}, {nope}', { player: 'Ada' })).toBe('Hi Ada, {nope}');
  });

  it('weights own > personality > generic and filters other personalities', () => {
    const c = candidates(src, 'greeting', 'cheerful', 'v_test');
    const byId = Object.fromEntries(c.map((x) => [x.line.id, x.weight]));
    expect(byId).toEqual({ g1: 1, g2: 2, g4: 4 });
    expect(candidates(src, 'greeting', 'cheerful', 'v_other').map((x) => x.line.id)).toEqual(['g1', 'g2']);
  });

  it('fills a chosen line and never repeats the previous pick', () => {
    const def = fixtureVillager();
    const mem = new Map<string, string>();
    const rng = mulberry32(3);
    let prev = '';
    for (let i = 0; i < 20; i++) {
      const line = chooseLine(src, def, 'greeting', { player: 'Ada', villager: 'Testy', catchphrase: 'yay-yay' }, rng, mem);
      expect(line).not.toMatch(/[{}]/);
      expect(line).not.toBe(prev);
      prev = line;
    }
  });

  it('prefers lines whose tokens are available', () => {
    const def = fixtureVillager();
    for (let i = 0; i < 10; i++) {
      expect(chooseLine(src, def, 'taskCompleted', {}, mulberry32(i), new Map())).toBe('Great job!');
    }
    const withTask = new Set<string>();
    for (let i = 0; i < 30; i++) withTask.add(chooseLine(src, def, 'taskCompleted', { task: 'Dishes' }, mulberry32(i), new Map()));
    expect(withTask.has('You did Dishes!')).toBe(true);
  });

  it('falls back to built-in lines when content is empty', () => {
    const line = chooseLine({ lines: [] }, fixtureVillager(), 'questOffer', { player: 'Ada' }, mulberry32(1), new Map());
    expect(line.length).toBeGreaterThan(5);
    expect(line).not.toMatch(/[{}]/);
  });

  it('reaction context follows priority', () => {
    const r = (o: Parameters<typeof fixtureRecord>[0]) => fixtureRecord(o);
    expect(reactionContext(r({ size: 'L', wasOverdue: true }), true)).toBe('goalCompleted');
    expect(reactionContext(r({ size: 'L', wasOverdue: true }), false)).toBe('bigTaskCompleted');
    expect(reactionContext(r({ wasOverdue: true, reward: fixtureReward({ tasksToday: 5 }) }), false)).toBe('overdueCleared');
    expect(reactionContext(r({ reward: fixtureReward({ tasksToday: 4 }) }), false)).toBe('comboHigh');
    expect(reactionContext(r({ reward: fixtureReward({ tasksToday: 1, streakDays: 3 }) }), false)).toBe('streak');
    expect(reactionContext(r({ reward: fixtureReward({ tasksToday: 1, streakDays: 1 }) }), false)).toBe('firstTaskToday');
    expect(reactionContext(r({ reward: fixtureReward({ tasksToday: 2, streakDays: 5 }) }), false)).toBe('taskCompleted');
  });

  it('detects birthdays', () => {
    const def = fixtureVillager({ birthday: { month: 6, day: 15 } });
    expect(isBirthday(def, new Date(2026, 5, 15, 9).getTime())).toBe(true);
    expect(isBirthday(def, new Date(2026, 5, 16, 9).getTime())).toBe(false);
  });
});

function quest(over: Partial<VillagerQuest> = {}): VillagerQuest {
  return {
    id: 'vq_1',
    templateId: 'q_count',
    villagerId: 'v_test',
    kind: 'completeCount',
    title: 'Finish 2 tasks',
    description: '',
    target: 2,
    progress: 0,
    params: {},
    reward: { coins: 30, stars: 1, xp: 0, items: [] },
    offeredDay: '2026-06-15',
    expiresDay: '2026-06-15',
    status: 'active',
    countedCompletionIds: [],
    ...over
  };
}

describe('conversation building', () => {
  const base = (over: Partial<ConversationInput> = {}): ConversationInput => ({
    today: '2026-06-15',
    hour: 10,
    season: 'summer',
    birthday: false,
    openTaskCount: 2,
    lastTalkDay: '2026-06-14',
    complete: null,
    active: null,
    offer: null,
    canAccept: true,
    rng: mulberry32(7),
    ...over
  });
  const say = (ctx: string) => `[${ctx}]`;

  it('ends with farewell and no choices when there is no quest', () => {
    const c = buildConversation(base(), say);
    expect(c.choices).toBeUndefined();
    expect(c.steps[c.steps.length - 1].context).toBe('farewell');
  });

  it('opens with a birthday line on the birthday', () => {
    expect(buildConversation(base({ birthday: true }), say).steps[0].context).toBe('birthday');
  });

  it('opening uses greeting, time of day or season', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) seen.add(buildConversation(base({ rng: mulberry32(i) }), say).steps[0].context);
    expect([...seen].every((c) => ['greeting', 'morning', 'summer'].includes(c))).toBe(true);
    expect(seen.size).toBe(3);
  });

  it('adds comeback after 3+ days away, noTasks when the list is empty', () => {
    expect(buildConversation(base({ lastTalkDay: '2026-06-10' }), say).steps[1].context).toBe('comeback');
    expect(buildConversation(base({ openTaskCount: 0 }), say).steps[1].context).toBe('noTasks');
  });

  it('offers a quest with accept / later choices', () => {
    const offer = quest({ status: 'offered' });
    const c = buildConversation(base({ offer }), say);
    expect(c.steps.map((s) => s.context)).toContain('questOffer');
    expect(c.choices?.map((x) => x.action)).toEqual(['acceptQuest', 'declineQuest']);
    expect(c.choices?.[0].questId).toBe(offer.id);
  });

  it('does not offer when the active list is full', () => {
    const c = buildConversation(base({ offer: quest({ status: 'offered' }), canAccept: false }), say);
    expect(c.choices).toBeUndefined();
    expect(c.steps.map((s) => s.context)).not.toContain('questOffer');
  });

  it('reports progress on an active quest', () => {
    const c = buildConversation(base({ active: quest({ progress: 1 }) }), say);
    expect(c.steps.map((s) => s.context)).toEqual(expect.arrayContaining(['questProgress', 'questDetail', 'farewell']));
    expect(c.steps.find((s) => s.context === 'questDetail')?.text).toContain('1/2');
  });

  it('offers claim on a complete quest', () => {
    const c = buildConversation(base({ complete: quest({ status: 'complete', progress: 2 }), offer: quest({ id: 'x', status: 'offered' }) }), say);
    expect(c.choices?.[0]).toMatchObject({ action: 'claimQuest', questId: 'vq_1' });
  });
});

describe('quest generation', () => {
  const def = fixtureVillager();

  it('is deterministic per villager and day', () => {
    const a = generateQuest(def, FIXTURE_TEMPLATES, '2026-06-15');
    const b = generateQuest(def, FIXTURE_TEMPLATES, '2026-06-15');
    expect(a).toEqual(b);
    expect(a?.status).toBe('offered');
    expect(a?.expiresDay).toBe('2026-06-15');
  });

  it('respects target range and fills title tokens', () => {
    for (let i = 0; i < 30; i++) {
      const q = generateQuest(def, FIXTURE_TEMPLATES, '2026-06-15', mulberry32(i));
      expect(q).not.toBeNull();
      if (!q) continue;
      const t = FIXTURE_TEMPLATES.find((x) => x.id === q.templateId);
      expect(t).toBeDefined();
      if (!t) continue;
      expect(q.target).toBeGreaterThanOrEqual(t.targetRange[0]);
      expect(q.target).toBeLessThanOrEqual(t.targetRange[1]);
      expect(q.title).not.toMatch(/[{}]/);
      if (q.kind === 'completeCategory') expect(q.params.category).toBe('health');
    }
  });

  it('weights by personality and favorite category', () => {
    const grumpy = fixtureVillager({ personality: 'grumpy' });
    const overdue = FIXTURE_TEMPLATES[2];
    expect(templateWeight(overdue, grumpy)).toBeGreaterThan(templateWeight(overdue, def));
    expect(templateWeight({ ...FIXTURE_TEMPLATES[1], params: { category: 'health' } }, def)).toBeGreaterThan(templateWeight({ ...FIXTURE_TEMPLATES[1], params: { category: 'work' } }, def));
  });

  it('returns null with no templates', () => {
    expect(generateQuest(def, [], '2026-06-15')).toBeNull();
  });

  it('daily offerers are deterministic and capped', () => {
    const ids = ['v_a', 'v_b', 'v_c', 'v_d', 'v_e'];
    const a = pickDailyOfferers(ids, '2026-06-15');
    expect(a).toHaveLength(3);
    expect(pickDailyOfferers([...ids].reverse(), '2026-06-15')).toEqual(a);
  });

  it('uses singular task wording for a target of one', () => {
    const q = generateQuest(def, [{ ...FIXTURE_TEMPLATES[0], title: 'Finish {count} self-care tasks', targetRange: [1, 1] }], '2026-06-15');
    expect(q?.title).toBe('Finish 1 self-care task');
  });

  it('labels hours kindly', () => {
    expect(hourLabel(12)).toBe('noon');
    expect(hourLabel(9)).toBe('9am');
    expect(hourLabel(15)).toBe('3pm');
  });

  it('rolls quest items from the gift table', () => {
    expect(rollQuestItem(1, FIXTURE_GIFTS, mulberry32(1))).toBe('decor_tiny_star');
    expect(rollQuestItem(0, FIXTURE_GIFTS, mulberry32(1))).toBeNull();
    expect(rollQuestItem(1, [], mulberry32(1))).toBeNull();
  });
});

describe('quest progress, undo, expiry', () => {
  it('counts matching completions and completes at target', () => {
    const r1 = fixtureRecord();
    const r2 = fixtureRecord();
    let res = applyCompletion([quest()], r1, null);
    expect(res.quests[0].progress).toBe(1);
    expect(res.changes[0].kind).toBe('progress');
    res = applyCompletion(res.quests, r1, null);
    expect(res.quests[0].progress).toBe(1);
    res = applyCompletion(res.quests, r2, null);
    expect(res.quests[0]).toMatchObject({ progress: 2, status: 'complete', countedCompletionIds: [r1.id, r2.id] });
    expect(res.changes[0].kind).toBe('completed');
  });

  it('ignores offered quests and other days', () => {
    expect(applyCompletion([quest({ status: 'offered' })], fixtureRecord(), null).changes).toHaveLength(0);
    expect(applyCompletion([quest()], fixtureRecord({ dayKey: '2026-06-16' }), null).changes).toHaveLength(0);
  });

  it('matches each kind correctly', () => {
    const r = fixtureRecord({ category: 'health', size: 'L', wasOverdue: true, goalId: 'g1', at: new Date(2026, 5, 15, 9).getTime() });
    expect(completionMatches(quest({ kind: 'completeCategory', params: { category: 'health' } }), r, null)).toBe(true);
    expect(completionMatches(quest({ kind: 'completeCategory', params: { category: 'work' } }), r, null)).toBe(false);
    expect(completionMatches(quest({ kind: 'completeSize', params: { size: 'L' } }), r, null)).toBe(true);
    expect(completionMatches(quest({ kind: 'clearOverdue' }), r, null)).toBe(true);
    expect(completionMatches(quest({ kind: 'clearOverdue' }), fixtureRecord(), null)).toBe(false);
    expect(completionMatches(quest({ kind: 'completeBeforeHour', params: { hour: 10 } }), r, null)).toBe(true);
    expect(completionMatches(quest({ kind: 'completeBeforeHour', params: { hour: 9 } }), r, null)).toBe(false);
    expect(completionMatches(quest({ kind: 'completeWithSubtasks' }), r, { subtasks: [{ id: 's', title: 'x', done: true }] })).toBe(true);
    expect(completionMatches(quest({ kind: 'completeWithSubtasks' }), r, { subtasks: [] })).toBe(false);
    expect(completionMatches(quest({ kind: 'goalStep' }), r, null)).toBe(true);
    expect(completionMatches(quest({ kind: 'goalStep' }), fixtureRecord(), null)).toBe(false);
  });

  it('combo quests track tasks completed today', () => {
    const q = quest({ kind: 'comboReach', target: 3 });
    const res = applyCompletion([q], fixtureRecord({ reward: fixtureReward({ tasksToday: 3 }) }), null);
    expect(res.quests[0].status).toBe('complete');
    const undone = revertCompletion(res.quests, fixtureRecord({ id: res.quests[0].countedCompletionIds[0], reward: fixtureReward({ tasksToday: 3 }) }));
    expect(undone.quests[0]).toMatchObject({ status: 'active', progress: 2 });
  });

  it('undoing an EARLIER counted completion of a combo quest only drops progress by one (regression)', () => {
    const q = quest({ kind: 'comboReach', target: 4 });
    const r1 = fixtureRecord({ reward: fixtureReward({ tasksToday: 1 }) });
    const r2 = fixtureRecord({ reward: fixtureReward({ tasksToday: 2 }) });
    const r3 = fixtureRecord({ reward: fixtureReward({ tasksToday: 3 }) });
    let list = [q];
    for (const r of [r1, r2, r3]) list = applyCompletion(list, r, null).quests;
    expect(list[0].progress).toBe(3);
    expect(revertCompletion(list, r1).quests[0].progress).toBe(2);
  });

  it('undo reverts progress and reopens complete quests, but never claimed ones', () => {
    const r1 = fixtureRecord();
    const r2 = fixtureRecord();
    const done = applyCompletion(applyCompletion([quest()], r1, null).quests, r2, null).quests;
    const reverted = revertCompletion(done, r2);
    expect(reverted.quests[0]).toMatchObject({ status: 'active', progress: 1, countedCompletionIds: [r1.id] });
    expect(reverted.changes[0].kind).toBe('reopened');
    const claimed = [{ ...done[0], status: 'claimed' as const }];
    expect(revertCompletion(claimed, r2).changes).toHaveLength(0);
    expect(revertCompletion(done, fixtureRecord()).changes).toHaveLength(0);
  });

  it('accepts offers up to the max', () => {
    const offers = [quest({ id: 'a', status: 'offered' }), quest({ id: 'b', status: 'active' }), quest({ id: 'c', status: 'active' }), quest({ id: 'd', status: 'complete' })];
    expect(acceptOffer(offers, 'a', '2026-06-15', 0)).toBeNull();
    const fewer = offers.slice(0, 3);
    const next = acceptOffer(fewer, 'a', '2026-06-15', 0);
    expect(next?.find((q) => q.id === 'a')?.status).toBe('active');
    expect(MAX_ACTIVE_QUESTS).toBe(3);
    expect(acceptOffer(fewer, 'missing', '2026-06-15', 0)).toBeNull();
    expect(acceptOffer([quest({ id: 'old', status: 'offered', expiresDay: '2026-06-14' })], 'old', '2026-06-15', 0)).toBeNull();
  });

  it('seeds combo progress from today but leaves one task to do', () => {
    const next = acceptOffer([quest({ id: 'k', kind: 'comboReach', target: 3, status: 'offered' })], 'k', '2026-06-15', 5);
    expect(next?.[0].progress).toBe(2);
  });

  it('expires stale quests, keeps completed ones claimable for the grace period', () => {
    const qs = [
      quest({ id: 'o', status: 'offered' }),
      quest({ id: 'a', status: 'active' }),
      quest({ id: 'c', status: 'complete', progress: 2 }),
      quest({ id: 'k', status: 'claimed' })
    ];
    const sameDay = expireQuests(qs, '2026-06-15');
    expect(sameDay.expired).toHaveLength(0);
    const nextDay = expireQuests(qs, '2026-06-16');
    expect(nextDay.expired.map((q) => q.id).sort()).toEqual(['a', 'o']);
    expect(nextDay.quests.find((q) => q.id === 'c')?.status).toBe('complete');
    const lastDay = expireQuests(qs, `2026-06-${15 + CLAIM_GRACE_DAYS}`);
    expect(lastDay.quests.find((q) => q.id === 'c')?.status).toBe('complete');
    const after = expireQuests(qs, `2026-06-${16 + CLAIM_GRACE_DAYS}`);
    expect(after.quests.find((q) => q.id === 'c')?.status).toBe('expired');
    expect(after.quests.find((q) => q.id === 'k')?.status).toBe('claimed');
  });

  it('one offer per villager per day', () => {
    expect(canOffer('v_test', [], {}, '2026-06-15')).toBe(true);
    expect(canOffer('v_test', [], { v_test: '2026-06-15' }, '2026-06-15')).toBe(false);
    expect(canOffer('v_test', [quest()], {}, '2026-06-15')).toBe(false);
    expect(canOffer('v_test', [quest({ status: 'claimed' })], {}, '2026-06-15')).toBe(true);
  });
});
