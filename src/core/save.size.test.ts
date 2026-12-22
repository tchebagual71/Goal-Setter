/**
 * How big a save gets, and what compaction may leave out. The player here is a heavy one: about 16 completions
 * a day for two years, recurring habits with notes and checklists, a few goals.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  buildHeatMap,
  createInitialQuestsData,
  goalProgress,
  groupCompletionsByDay,
  hydrateQuests,
  initQuests,
  MAX_COMPLETIONS,
  resetQuests,
  searchCompletions,
  selectOpenTasks,
  selectStats,
  serializeQuests,
  undoableCompletionIds,
  useQuests,
  type QuestsData
} from '../quests';
import { compactQuests, KEEP_FINGERPRINTS } from './compact';
import { MAX_BACKUP_BYTES } from './save';
import { gunzip, gzip, isPacked, pack, unpack } from './save-codec';
import { addDays, dayKeyToMs, setFrozenTime } from './time';
import type { CompletionRecord, Task } from './types';

const FIRST_DAY = '2024-01-01';
const DAYS = 730;
const LAST_DAY = addDays(FIRST_DAY, DAYS - 1);
const NOTE = 'Remember the blue folder, the receipts from last month and to check the website before calling. ';

function task(id: string, patch: Partial<Task>): Task {
  return {
    id, title: id, notes: '', dueDate: null, category: 'home', size: 'S', recurrence: null, subtasks: [], goalId: null,
    status: 'done', createdAt: 0, completedAt: 0, order: 0, pinned: false, ...patch
  };
}

/** The quests slice as the store leaves it: every done task still there, completions capped. */
function heavyPlayer(): QuestsData {
  const data = createInitialQuestsData();
  data.goals = [0, 1].map((i) => ({
    id: `goal_${i}`, title: `Goal ${i}`, notes: '', landmarkId: '', islandId: 'sprout-cove' as const, status: 'active' as const,
    createdAt: 0, completedAt: null, rewardClaimed: false
  }));
  const push = (t: Task, day: string, at: number, next: Task | null) => {
    data.tasks.push(t);
    data.completions.push({
      id: `done_${t.id}`, taskId: t.id, taskTitle: t.title, category: t.category, size: t.size, goalId: t.goalId, wasOverdue: false, at, dayKey: day,
      reward: {
        coins: 38, stars: 2, xp: 38, items: [], base: { coins: 25, stars: 2, xp: 25 },
        bonuses: [{ kind: 'combo', label: 'Combo x1.5', coins: 13, stars: 0, xp: 13 }], comboMultiplier: 1.5, tasksToday: 9, streakDays: 30, drop: null
      },
      spawnedTaskId: next?.id ?? null,
      ...(next ? { spawnedFingerprint: JSON.stringify(['open', next.title, next.notes, next.dueDate, next.recurrence, next.subtasks]) } : {})
    });
    data.dailyCounts[day] = (data.dailyCounts[day] ?? 0) + 1;
    data.categoryCounts[t.category]++;
  };
  const habit = (i: number, d: number): Task =>
    task(`task_habit_${i}_${d}`, {
      title: `Daily habit number ${i}`, notes: NOTE.repeat(i % 3), dueDate: addDays(FIRST_DAY, d), dueTime: '08:30', recurrence: { kind: 'daily', interval: 1 },
      subtasks: i % 2 ? ['First part', 'Second part', 'Third part'].map((title, k) => ({ id: `sub_${i}_${d}_${k}`, title, done: false })) : []
    });
  for (let d = 0; d < DAYS; d++) {
    const day = addDays(FIRST_DAY, d);
    const noon = dayKeyToMs(day) + 12 * 3600_000;
    for (let i = 0; i < 7; i++) push({ ...habit(i, d), completedAt: noon + i }, day, noon + i, habit(i, d + 1));
    for (let i = 0; i < 9; i++) {
      const goalId = d % 40 === 0 && i === 0 ? `goal_${(d / 40) % 2}` : null;
      const t = task(`task_errand_${d}_${i}`, {
        title: `Errand ${d}-${i}: call the office about invoice ${d * 31 + i}`, notes: i % 3 === 0 ? `${NOTE}Ref ${d}-${i}` : '', size: 'M', goalId, completedAt: noon + 100 + i
      });
      push(t, day, noon + 100 + i, null);
    }
  }
  for (let i = 0; i < 7; i++) data.tasks.push({ ...habit(i, DAYS), status: 'open', completedAt: null });
  data.completions = data.completions.slice(-MAX_COMPLETIONS);
  return data;
}

/** Everything the quest log, goals and stats screens can show, count, search or undo. */
function visible(s: QuestsData) {
  const byId = new Map(s.tasks.map((t) => [t.id, t]));
  const rows = (cs: CompletionRecord[]) => cs.map((c) => [c.id, c.taskTitle, c.at, c.reward]);
  const undoable = undoableCompletionIds(s.completions, s.tasks);
  return {
    history: groupCompletionsByDay(s.completions).map((d) => [d.day, rows(d.records)]),
    search: ['blue folder', 'ref 700-3', 'third part'].map((query) => rows(searchCompletions(s.completions, query, byId))),
    undoable: [...undoable],
    undoTargets: s.completions.filter((c) => undoable.has(c.id)).map((c) => byId.get(c.taskId)),
    open: selectOpenTasks(s),
    goals: s.goals.map((g) => [g, goalProgress(s, g.id), s.tasks.filter((t) => t.goalId === g.id)]),
    stats: selectStats(s, LAST_DAY),
    heat: buildHeatMap(s.dailyCounts, LAST_DAY, 104)
  };
}

const chars = (x: unknown) => JSON.stringify(x).length;

describe('save size of a heavy two-year player', () => {
  let full: QuestsData;
  let compacted: QuestsData;
  beforeAll(() => {
    full = heavyPlayer();
    compacted = compactQuests(full) as QuestsData;
  });

  it('compaction is worth it and leaves the live save bounded', () => {
    expect(full.tasks.length).toBeGreaterThan(11_000);
    expect(compacted.tasks.length).toBeLessThan(MAX_COMPLETIONS + 100);
    expect(chars(compacted)).toBeLessThan(chars(full) * 0.65);
    // Compacting again changes nothing.
    expect(compactQuests(compacted)).toEqual(compacted);
  });

  it('nothing the player can see, search, count or undo changes', () => {
    expect(visible(compacted)).toEqual(visible(full));
  });

  it('the journal fits localStorage and eight backups fit the cap', async () => {
    const packed = JSON.stringify(pack(compacted));
    expect(packed.length).toBeLessThan(3_000_000);
    const back: unknown = JSON.parse(packed);
    expect(isPacked(back) && unpack(back)).toEqual(compacted);

    const text = JSON.stringify(compacted);
    const zipped = await gzip(text);
    expect(zipped).not.toBeNull();
    expect(zipped!.byteLength * 8).toBeLessThan(MAX_BACKUP_BYTES);
    expect(await gunzip(zipped!)).toBe(text);
  });
});

describe('compaction and undo', () => {
  it('a chain of recurring completions can still be undone after compaction dropped its fingerprints', () => {
    initQuests();
    resetQuests();
    const q = () => useQuests.getState();
    setFrozenTime(dayKeyToMs(FIRST_DAY) + 12 * 3600_000);
    const first = q().addTask({ title: 'Stretch', notes: NOTE, dueDate: FIRST_DAY, recurrence: { kind: 'daily', interval: 1 }, subtasks: [{ title: 'Neck' }] });
    q().completeTask(first.id);
    const second = q().tasks.find((t) => t.status === 'open')!;
    q().completeTask(second.id);
    for (let i = 0; i < KEEP_FINGERPRINTS; i++) q().completeTask(q().addTask({ title: `Other ${i}` }).id);

    const saved = compactQuests(serializeQuests()) as QuestsData;
    // The first one's occurrence is done; the second one's is still open and may be untouched.
    expect(saved.completions[0]!.spawnedFingerprint).toBeUndefined();
    expect(saved.completions[1]!.spawnedFingerprint).toBeDefined();
    hydrateQuests(JSON.parse(JSON.stringify(saved)));

    expect(q().uncompleteTask(second.id)).toBe(true);
    expect(q().uncompleteTask(first.id)).toBe(true);
    // Both spawned occurrences were untouched, so undoing leaves just the original.
    expect(selectOpenTasks(q()).map((t) => t.id)).toEqual([first.id]);
    setFrozenTime(null);
  });

  it('leaves data it does not recognise alone', () => {
    for (const odd of [null, 'text', [], {}, { tasks: [] }]) expect(compactQuests(odd)).toBe(odd);
  });
});

describe('journal packing', () => {
  it('round-trips awkward values exactly like JSON does', () => {
    const value = { a: [1, -2.5, null, true, '', 'same text', 'same text'], b: { a: [], 'odd \u0000 key': {} }, c: [[0, 1], [1, 'x'], [2, 'same text']], d: undefined, ['__proto__']: 1 };
    const plain: unknown = JSON.parse(JSON.stringify(value));
    expect(JSON.stringify(unpack(JSON.parse(JSON.stringify(pack(value))) as ReturnType<typeof pack>))).toBe(JSON.stringify(plain));
  });

  it('refuses damaged input instead of returning half a save', () => {
    expect(() => unpack({ packed: 1, shapes: [], strings: [], root: [0, 3] })).toThrow();
    expect(() => unpack({ packed: 1, shapes: [['a']], strings: [], root: [2] })).toThrow();
  });
});
