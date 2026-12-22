import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../core/rng';
import type { VillagerQuest } from '../core/types';
import { candidates, chooseLine, fill, isBirthday, reactionContext } from './logic/lines';
import { buildConversation, questDetail, type ConversationInput } from './logic/conversation';
import { CONTENT } from '../content';

const QUEST_TEMPLATES = CONTENT.questTemplates;
import {
  CLAIM_GRACE_DAYS,
  applyCompletion,
  canOffer,
  completionMatches,
  expireQuests,
  fillQuestText,
  generateQuest,
  hourLabel,
  pickDailyOfferers,
  revertCompletion,
  rollQuestItem,
  syncDay,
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
    expect(reactionContext(r({ size: 'L', wasOverdue: true }))).toBe('bigTaskCompleted');
    expect(reactionContext(r({ wasOverdue: true, reward: fixtureReward({ tasksToday: 5 }) }))).toBe('overdueCleared');
    expect(reactionContext(r({ reward: fixtureReward({ tasksToday: 4 }) }))).toBe('comboHigh');
    expect(reactionContext(r({ reward: fixtureReward({ tasksToday: 1, streakDays: 3 }) }))).toBe('streak');
    expect(reactionContext(r({ reward: fixtureReward({ tasksToday: 1, streakDays: 1 }) }))).toBe('firstTaskToday');
    expect(reactionContext(r({ reward: fixtureReward({ tasksToday: 2, streakDays: 5 }) }))).toBe('taskCompleted');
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

  it('first chat of the day tells the player about the tracked quest: nothing to accept', () => {
    const c = buildConversation(base({ active: quest({ progress: 0 }) }), say);
    expect(c.steps.map((s) => s.context)).toEqual(expect.arrayContaining(['questOffer', 'questDetail', 'farewell']));
    expect(c.choices).toBeUndefined();
    const detail = c.steps.find((s) => s.context === 'questDetail')?.text ?? '';
    expect(detail).toContain('It counts by itself');
    expect(detail).not.toContain('already at');
  });

  it('first chat mentions what was already done today before meeting the villager', () => {
    const c = buildConversation(base({ active: quest({ progress: 1 }) }), say);
    expect(c.steps.find((s) => s.context === 'questDetail')?.text).toContain('already at 1/2 today');
  });

  it('reports progress on later chats', () => {
    const c = buildConversation(base({ lastTalkDay: '2026-06-15', active: quest({ progress: 1 }) }), say);
    expect(c.steps.map((s) => s.context)).toEqual(expect.arrayContaining(['questProgress', 'questDetail', 'farewell']));
    expect(c.steps.map((s) => s.context)).not.toContain('questOffer');
    expect(c.steps.find((s) => s.context === 'questDetail')?.text).toContain('1/2');
    expect(c.choices).toBeUndefined();
  });

  it('offers claim on a complete quest, even on the very first chat', () => {
    const c = buildConversation(base({ lastTalkDay: null, complete: quest({ status: 'complete', progress: 2 }), active: quest({ id: 'x' }) }), say);
    expect(c.choices?.map((x) => x.action)).toEqual(['claimQuest', 'close']);
    expect(c.choices?.[0]).toMatchObject({ action: 'claimQuest', questId: 'vq_1' });
  });
});

describe('quest generation', () => {
  const def = fixtureVillager();

  it('is deterministic per villager and day', () => {
    const a = generateQuest(def, FIXTURE_TEMPLATES, '2026-06-15');
    const b = generateQuest(def, FIXTURE_TEMPLATES, '2026-06-15');
    expect(a).toEqual(b);
    expect(a?.status).toBe('active');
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
    expect(hourLabel(0)).toBe('midnight');
    expect(hourLabel(24)).toBe('midnight');
    expect(hourLabel(16)).toBe('4pm');
    expect(hourLabel(9.5)).toBe('9:30am');
    expect(hourLabel(12.25)).toBe('12:15pm');
    expect(hourLabel(0.5)).toBe('12:30am');
  });

  it('new quests are tracked from the start: no accept step', () => {
    expect(generateQuest(def, FIXTURE_TEMPLATES, '2026-06-15')).toMatchObject({ status: 'active', progress: 0, countedCompletionIds: [] });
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

  it('ignores other days, claimed and expired quests', () => {
    expect(applyCompletion([quest()], fixtureRecord({ dayKey: '2026-06-16' }), null).touched).toBe(false);
    expect(applyCompletion([quest({ status: 'claimed' })], fixtureRecord(), null).touched).toBe(false);
    expect(applyCompletion([quest({ status: 'expired' })], fixtureRecord(), null).touched).toBe(false);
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

  it('combo quests follow the number of tasks completed today', () => {
    const recs = [fixtureRecord(), fixtureRecord(), fixtureRecord()];
    let list = [quest({ kind: 'comboReach', target: 3 })];
    for (const r of recs) list = applyCompletion(list, r, null).quests;
    expect(list[0]).toMatchObject({ status: 'complete', progress: 3 });
    expect(revertCompletion(list, recs[0]).quests[0]).toMatchObject({ status: 'active', progress: 2 });
  });

  it('undo reverts progress and reopens complete quests, but never claimed ones', () => {
    const r1 = fixtureRecord();
    const r2 = fixtureRecord();
    const done = applyCompletion(applyCompletion([quest()], r1, null).quests, r2, null).quests;
    const reverted = revertCompletion(done, r2);
    expect(reverted.quests[0]).toMatchObject({ status: 'active', progress: 1, countedCompletionIds: [r1.id] });
    expect(reverted.changes[0].kind).toBe('reopened');
    const claimed = [{ ...done[0], status: 'claimed' as const }];
    expect(revertCompletion(claimed, r2).touched).toBe(false);
    expect(revertCompletion(claimed, r2).quests[0]).toEqual(claimed[0]);
    expect(revertCompletion(done, fixtureRecord()).touched).toBe(false);
  });

  it('remembers completions beyond the target, so undoing one of them keeps the quest complete', () => {
    const recs = [fixtureRecord(), fixtureRecord(), fixtureRecord()];
    let list = [quest()]; // target 2
    let last = applyCompletion(list, recs[0], null);
    for (const r of recs) {
      last = applyCompletion(list, r, null);
      list = last.quests;
    }
    expect(list[0]).toMatchObject({ status: 'complete', progress: 2 });
    expect(list[0].countedCompletionIds).toHaveLength(3);
    expect(last.touched).toBe(true);
    expect(last.changes).toHaveLength(0); // nothing visible changed
    const one = revertCompletion(list, recs[0]);
    expect(one.quests[0]).toMatchObject({ status: 'complete', progress: 2 });
    expect(one.changes).toHaveLength(0);
    const two = revertCompletion(one.quests, recs[1]);
    expect(two.quests[0]).toMatchObject({ status: 'active', progress: 1, countedCompletionIds: [recs[2].id] });
    expect(two.changes[0].kind).toBe('reopened');
    expect(revertCompletion(two.quests, recs[2]).quests[0]).toMatchObject({ status: 'active', progress: 0, countedCompletionIds: [] });
  });
});

describe('automatic tracking (syncDay)', () => {
  const none = () => null;

  it('credits tasks completed earlier today, before the quest existed or the villager was met', () => {
    const early = [fixtureRecord(), fixtureRecord()];
    const res = syncDay([quest({ target: 3 })], '2026-06-15', early, none);
    expect(res.touched).toBe(true);
    expect(res.quests[0]).toMatchObject({ status: 'active', progress: 2, countedCompletionIds: early.map((r) => r.id) });
    expect(res.changes[0].kind).toBe('progress');
    const done = syncDay([quest({ target: 2 })], '2026-06-15', early, none);
    expect(done.quests[0].status).toBe('complete');
    expect(done.changes[0].kind).toBe('completed');
  });

  it('only counts completions that match the quest, and only from its own day', () => {
    const recs = [
      fixtureRecord({ category: 'health' }),
      fixtureRecord({ category: 'work' }),
      fixtureRecord({ category: 'health', dayKey: '2026-06-14' })
    ];
    const q = quest({ kind: 'completeCategory', params: { category: 'health' }, target: 3 });
    expect(syncDay([q], '2026-06-15', recs, none).quests[0]).toMatchObject({ progress: 1, countedCompletionIds: [recs[0].id] });
  });

  it('looks the task up for subtask quests', () => {
    const r = fixtureRecord();
    const q = quest({ kind: 'completeWithSubtasks', target: 1 });
    expect(syncDay([q], '2026-06-15', [r], () => ({ subtasks: [{ id: 's', title: 'x', done: true }] })).quests[0].status).toBe('complete');
    expect(syncDay([q], '2026-06-15', [r], none).touched).toBe(false);
  });

  it('is idempotent and leaves other days, claimed and expired quests alone', () => {
    const recs = [fixtureRecord(), fixtureRecord()];
    const first = syncDay([quest({ target: 3 })], '2026-06-15', recs, none);
    const again = syncDay(first.quests, '2026-06-15', recs, none);
    expect(again.touched).toBe(false);
    expect(again.quests[0]).toBe(first.quests[0]);
    const others = [
      quest({ id: 'old', status: 'complete', progress: 2, offeredDay: '2026-06-14', expiresDay: '2026-06-14' }),
      quest({ id: 'k', status: 'claimed', progress: 2 }),
      quest({ id: 'e', status: 'expired' })
    ];
    expect(syncDay(others, '2026-06-15', recs, none).touched).toBe(false);
  });

  it('drops credit whose completion no longer exists and reopens the quest', () => {
    const r = fixtureRecord();
    const q = quest({ status: 'complete', progress: 2, countedCompletionIds: [r.id, 'rec_gone'] });
    const res = syncDay([q], '2026-06-15', [r], none);
    expect(res.quests[0]).toMatchObject({ status: 'active', progress: 1, countedCompletionIds: [r.id] });
    expect(res.changes[0].kind).toBe('reopened');
  });

  it('old saves: a combo quest seeded without records is recounted from today, not double counted', () => {
    const recs = [fixtureRecord(), fixtureRecord()];
    const legacy = quest({ kind: 'comboReach', target: 3, progress: 2, countedCompletionIds: [] });
    expect(syncDay([legacy], '2026-06-15', recs, none).quests[0]).toMatchObject({ status: 'active', progress: 2 });
    // Outside its own day nothing is recounted, and seeded progress survives later events.
    const next = applyCompletion([legacy], fixtureRecord(), null).quests[0];
    expect(next).toMatchObject({ status: 'complete', progress: 3 });
  });
});

describe('quest copy', () => {
  const ARTEFACTS: [RegExp, string][] = [
    [/[{}]/, 'unfilled token'],
    [/\b1 (?:[\w-]+ )?(?:tasks|steps)\b/, 'plural after 1'],
    [/\b(?:[2-9]|\d{2,}) (?:[\w-]+ )?(?:task|step)\b(?!s)/, 'singular after 2+'],
    [/(?:noon|midnight|am|pm):\d\d/, 'clock suffix after a time label'],
    [/\b(?:\d+|noon|midnight):00\b/, 'raw :00 time'],
    [/\bany\b/, 'missing category or size'],
    [/ {2}|\.\.|\s[.,!]/, 'spacing or punctuation']
  ];

  it('every template reads cleanly for 1, 2 and many', () => {
    expect(QUEST_TEMPLATES.length).toBeGreaterThanOrEqual(16);
    for (const t of QUEST_TEMPLATES) {
      for (const count of [1, 2, 3, 5, 12]) {
        const values = { count, category: t.params?.category ?? ('self-care' as const), size: t.params?.size ?? ('L' as const), hour: t.params?.hour ?? 12 };
        for (const text of [fillQuestText(t.title, values), fillQuestText(t.description, values)]) {
          for (const [re, what] of ARTEFACTS) expect(re.test(text), `${t.id} (${count}): ${what} in "${text}"`).toBe(false);
        }
        const title = fillQuestText(t.title, values);
        if (/\{count\}/.test(t.title)) expect(title).toContain(String(count));
      }
    }
  });

  it('never asks for "other" tasks: that is no category to ask for', () => {
    expect(QUEST_TEMPLATES.filter((t) => t.params?.category === 'other')).toEqual([]);
    const byFavorite = { ...FIXTURE_TEMPLATES[0]!, id: 'fav', kind: 'completeCategory' as const, params: undefined };
    const asked = { ...byFavorite, id: 'asked', params: { category: 'other' as const } };
    expect(generateQuest(fixtureVillager({ favoriteCategory: 'other' }), [byFavorite], '2026-06-15')).toBeNull();
    expect(generateQuest(fixtureVillager(), [asked], '2026-06-15')).toBeNull();
    for (let seed = 0; seed < 40; seed++) {
      const q = generateQuest(fixtureVillager({ favoriteCategory: 'other' }), QUEST_TEMPLATES, '2026-06-15', mulberry32(seed));
      expect(q?.params.category).not.toBe('other');
    }
  });

  it('every quest a real villager can get reads cleanly, in the title, the panel and the dialogue', () => {
    for (const t of QUEST_TEMPLATES) {
      for (const personality of ['cheerful', 'grumpy'] as const) {
        for (let seed = 0; seed < 6; seed++) {
          const q = generateQuest(fixtureVillager({ personality, favoriteCategory: 'social' }), [{ ...t, personalities: [] }], '2026-06-15', mulberry32(seed));
          expect(q).not.toBeNull();
          if (!q) continue;
          for (const text of [q.title, q.description, questDetail(q)]) {
            for (const [re, what] of ARTEFACTS) expect(re.test(text), `${t.id}: ${what} in "${text}"`).toBe(false);
          }
        }
      }
    }
  });

  it('agrees with the count whatever the template wrote', () => {
    expect(fillQuestText('Be kind to you: {count} {category} task', { count: 2, category: 'self-care' })).toBe('Be kind to you: 2 self-care tasks');
    expect(fillQuestText('Friendship spark: {count} {category} tasks', { count: 1, category: 'social' })).toBe('Friendship spark: 1 social task');
    expect(fillQuestText('Friendship spark: {count} {category} task', { count: 2, category: 'social' })).toBe('Friendship spark: 2 social tasks');
    expect(fillQuestText('Finish {count} task{s}', { count: 1 })).toBe('Finish 1 task');
    expect(fillQuestText('Finish {count} task{s}', { count: 4 })).toBe('Finish 4 tasks');
    expect(fillQuestText('{count} goal step', { count: 3 })).toBe('3 goal steps');
    expect(fillQuestText('Reach a {count}-task combo', { count: 3 })).toBe('Reach a 3-task combo');
    expect(fillQuestText('{count} task with subtasks', { count: 1 })).toBe('1 task with subtasks');
    expect(fillQuestText('{count} tasks', { count: 11 })).toBe('11 tasks');
    expect(fillQuestText('{count} tasks', { count: 21 })).toBe('21 tasks');
  });

  it('formats times as words, never "noon:00"', () => {
    expect(fillQuestText('{count} task before {hour}:00', { count: 1, hour: 12 })).toBe('1 task before noon');
    expect(fillQuestText('{count} tasks before {hour}:00', { count: 2, hour: 16 })).toBe('2 tasks before 4pm');
    expect(fillQuestText('before {hour}', { count: 2, hour: 9 })).toBe('before 9am');
    expect(fillQuestText('before {hour}', { count: 2 })).toBe('before noon');
  });
});

describe('quest expiry and offers', () => {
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
