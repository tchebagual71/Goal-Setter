/**
 * Save compaction: what may safely be left out of the quests slice when it is written. OWNER: src/core.
 *
 * Nothing the player can see, search, count or undo is dropped:
 *  - every CompletionRecord is kept (history, search, stats, undo),
 *  - every open task is kept,
 *  - a done task is kept while a completion record points at it (undo and history search need it) or while it is a
 *    step of an existing goal (goal progress needs it). What remains are done tasks whose record was already
 *    trimmed by the quests store's cap: no screen lists them and `uncompleteTask` refuses them. Their counts live
 *    on in `dailyCounts` / `categoryCounts`, which are never trimmed.
 *  - `spawnedFingerprint` (a copy of a whole task) only answers "was the next occurrence left untouched?" when a
 *    recurring completion is undone. Once that occurrence is itself done or gone the answer is "no". (If it is
 *    reopened later, the quests store falls back to comparing it with the task it came from.)
 *
 * Pure, and defensive: data in a shape it does not recognise is returned as it is.
 */
import type { CompletionRecord, Goal, Task } from './types';

/** The newest completions keep their fingerprint whatever happened: they are the ones people actually undo. */
export const KEEP_FINGERPRINTS = 200;

interface QuestsLike {
  tasks: Task[];
  goals: Goal[];
  completions: CompletionRecord[];
}

function isQuestsLike(x: unknown): x is QuestsLike {
  const d = x as Partial<QuestsLike> | null;
  return !!d && typeof d === 'object' && Array.isArray(d.tasks) && Array.isArray(d.goals) && Array.isArray(d.completions);
}

/**
 * A record without its fingerprint, the same object every time it is asked for: the save worker is sent only what is
 * new since the last save (save-delta.ts compares by identity), and a fresh copy per save would look new every time.
 */
const slimmed = new WeakMap<CompletionRecord, CompletionRecord>();

export function compactQuests(data: unknown): unknown {
  if (!isQuestsLike(data)) return data;
  const recorded = new Set(data.completions.map((c) => c.taskId));
  const goalIds = new Set(data.goals.map((g) => g.id));
  const openIds = new Set<string>();
  for (const t of data.tasks) if (t.status !== 'done') openIds.add(t.id);

  const tasks = data.tasks.filter((t) => t.status !== 'done' || recorded.has(t.id) || (t.goalId !== null && goalIds.has(t.goalId)));
  const recentFrom = data.completions.length - KEEP_FINGERPRINTS;
  const completions = data.completions.map((c, i) => {
    if (c.spawnedFingerprint === undefined || i >= recentFrom) return c;
    if (c.spawnedTaskId !== null && openIds.has(c.spawnedTaskId)) return c;
    let slim = slimmed.get(c);
    if (!slim) {
      slim = { ...c };
      delete slim.spawnedFingerprint;
      slimmed.set(c, slim);
    }
    return slim;
  });
  return { ...data, tasks, completions };
}

/** Slice key → what to leave out when that slice is written or exported. */
export const COMPACTORS: Readonly<Record<string, (data: unknown) => unknown>> = { quests: compactQuests };
