/**
 * A heavy player's save for the performance harness: about 16 completions a day for two years (the same player as
 * src/core/save.size.test.ts), every island claimed, plenty of coins. Built on top of a save the running game has
 * just exported, so every other slice is exactly what this version writes.
 */
const NOTE = 'Remember the blue folder, the receipts from last month and to check the website before calling. ';
const DAYS = 730;
/** The quests store keeps this many completion records (MAX_COMPLETIONS in src/quests). */
const MAX_COMPLETIONS = 5000;

export const ISLANDS = [
  'sprout-cove',
  'blossom-key',
  'pebble-shoals',
  'mossy-hollow',
  'lantern-bay',
  'frostberry-isle',
  'ember-mesa',
  'starfall-atoll'
] as const;

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

interface Slice {
  version: number;
  data: Record<string, unknown>;
}
interface SaveFile {
  slices: Record<string, Slice>;
}

export function heavySave(exportedJson: string, today = new Date()): string {
  const file = JSON.parse(exportedJson) as SaveFile;
  const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - DAYS, 12);
  const dayAt = (d: number) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + d, 12);

  const tasks: Record<string, unknown>[] = [];
  let completions: Record<string, unknown>[] = [];
  const dailyCounts: Record<string, number> = {};
  const task = (id: string, patch: Record<string, unknown>) => ({
    id, title: id, notes: '', dueDate: null, category: 'home', size: 'S', recurrence: null, subtasks: [], goalId: null,
    status: 'done', createdAt: 0, completedAt: 0, order: 0, pinned: false, ...patch
  });
  const habit = (i: number, d: number) =>
    task(`task_habit_${i}_${d}`, {
      title: `Daily habit number ${i}`, notes: NOTE.repeat(i % 3), dueDate: dayKey(dayAt(d)), dueTime: '08:30', recurrence: { kind: 'daily', interval: 1 },
      subtasks: i % 2 ? ['First part', 'Second part', 'Third part'].map((title, k) => ({ id: `sub_${i}_${d}_${k}`, title, done: false })) : []
    });
  const push = (t: Record<string, unknown>, day: string, at: number, next: Record<string, unknown> | null) => {
    tasks.push(t);
    completions.push({
      id: `done_${String(t.id)}`, taskId: t.id, taskTitle: t.title, category: t.category, size: t.size, goalId: t.goalId, wasOverdue: false, at, dayKey: day,
      reward: {
        coins: 38, stars: 2, xp: 38, items: [], base: { coins: 25, stars: 2, xp: 25 },
        bonuses: [{ kind: 'combo', label: 'Combo x1.5', coins: 13, stars: 0, xp: 13 }], comboMultiplier: 1.5, tasksToday: 9, streakDays: 30, drop: null
      },
      spawnedTaskId: next?.id ?? null,
      ...(next ? { spawnedFingerprint: JSON.stringify(['open', next.title, next.notes, next.dueDate, next.recurrence, next.subtasks]) } : {})
    });
    dailyCounts[day] = (dailyCounts[day] ?? 0) + 1;
  };
  for (let d = 0; d < DAYS; d++) {
    const noon = dayAt(d).getTime();
    const day = dayKey(dayAt(d));
    for (let i = 0; i < 7; i++) push({ ...habit(i, d), completedAt: noon + i }, day, noon + i, habit(i, d + 1));
    for (let i = 0; i < 9; i++) {
      push(
        task(`task_errand_${d}_${i}`, {
          title: `Errand ${d}-${i}: call the office about invoice ${d * 31 + i}`, notes: i % 3 === 0 ? `${NOTE}Ref ${d}-${i}` : '', size: 'M', completedAt: noon + 100 + i
        }),
        day, noon + 100 + i, null
      );
    }
  }
  // Today's list: the seven habits and a handful of errands, all open.
  for (let i = 0; i < 7; i++) tasks.push({ ...habit(i, DAYS), status: 'open', completedAt: null });
  for (let i = 0; i < 12; i++) tasks.push(task(`task_open_${i}`, { title: `Open errand ${i}`, status: 'open', completedAt: null, dueDate: dayKey(dayAt(DAYS)), createdAt: 1 }));
  completions = completions.slice(-MAX_COMPLETIONS);

  const quests = file.slices.quests!.data;
  const categoryCounts = { ...(quests.categoryCounts as Record<string, number>), home: DAYS * 16 };
  Object.assign(quests, { tasks, completions, dailyCounts, categoryCounts });

  const prog = file.slices.progression!.data;
  const claimed = new Set(prog.claimedUnlocks as string[]);
  for (const id of ISLANDS.slice(1)) claimed.add(`island:${id}`);
  const inventory = { ...(prog.inventory as Record<string, number>), furniture_sprout_stool: 30, furniture_sprout_table: 30, plant_pocket_shrub: 40 };
  Object.assign(prog, { stars: 5000, coins: 250_000, claimedUnlocks: [...claimed], inventory });

  const settings = file.slices.settings!.data;
  Object.assign(settings, { onboarded: true, playerNameSet: true });
  return JSON.stringify(file);
}
