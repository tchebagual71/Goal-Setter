/**
 * Villager bonus quests: generation, progress, undo, claim and expiry. Pure functions over plain data
 * so they can be tested with fixtures; the store wires them to the event bus.
 */
import type {
  CompletionRecord,
  DayKey,
  ItemDef,
  ItemId,
  Rarity,
  Task,
  TaskCategory,
  TaskSize,
  VillagerDef,
  VillagerId,
  VillagerQuest,
  VillagerQuestTemplate
} from '../../core/types';
import { addDays, daysBetween } from '../../core/time';
import { hashString, mulberry32, randInt, weightedPick, type Rng } from '../../core/rng';

/** Max quests the player can have accepted at once (offers don't count). */
export const MAX_ACTIVE_QUESTS = 3;
/** Villagers that get an automatic offer on a new day (others offer when talked to). */
export const MAX_DAILY_OFFERS = 3;
/** Completed quests stay claimable this many days after they would have expired. */
export const CLAIM_GRACE_DAYS = 3;
/** How many finished (claimed/expired) quests to keep for history. */
export const HISTORY_LIMIT = 40;

export const RARITY_WEIGHTS: Record<Rarity, number> = { common: 50, uncommon: 30, rare: 14, epic: 5, legendary: 1 };

const CATEGORY_LABEL: Record<TaskCategory, string> = {
  home: 'home',
  work: 'work',
  health: 'health',
  learning: 'learning',
  social: 'social',
  errands: 'errand',
  creative: 'creative',
  'self-care': 'self-care'
};
const SIZE_LABEL: Record<TaskSize, string> = { S: 'small', M: 'medium', L: 'big' };

export function hourLabel(hour: number): string {
  if (hour === 0 || hour === 24) return 'midnight';
  if (hour === 12) return 'noon';
  return hour < 12 ? `${hour}am` : `${hour - 12}pm`;
}

/** Deterministic RNG for a villager's quest on a given day. */
export function questRng(villagerId: VillagerId, day: DayKey): Rng {
  return mulberry32(hashString(`vq|${villagerId}|${day}`));
}

/** Template weight for a villager: personality match and favorite category raise the odds. */
export function templateWeight(t: VillagerQuestTemplate, def: Pick<VillagerDef, 'personality' | 'favoriteCategory'>): number {
  let w = 1;
  if (t.personalities.length > 0) w = t.personalities.includes(def.personality) ? 3 : 0.4;
  if (t.params?.category) w *= t.params.category === def.favoriteCategory ? 3 : 0.6;
  if (t.kind === 'completeCategory' && !t.params?.category) w *= 1.5;
  return w;
}

function fillQuestText(text: string, values: { count: number; category?: TaskCategory; size?: TaskSize; hour?: number }): string {
  const plural = values.count === 1 ? '' : 's';
  return text
    .replace(/\{count\}/g, String(values.count))
    .replace(/\{category\}/g, values.category ? CATEGORY_LABEL[values.category] : 'any')
    .replace(/\{size\}/g, values.size ? SIZE_LABEL[values.size] : 'any')
    .replace(/\{hour\}/g, values.hour !== undefined ? hourLabel(values.hour) : 'noon')
    .replace(/\{s\}/g, plural)
    .replace(/\b1 ((?:[\w-]+ )?)tasks\b/g, '1 $1task');
}

/**
 * Generate a quest offer from the templates for this villager and day. Deterministic for a given rng.
 * Returns null when there are no templates.
 */
export function generateQuest(
  def: Pick<VillagerDef, 'id' | 'personality' | 'favoriteCategory'>,
  templates: readonly VillagerQuestTemplate[],
  day: DayKey,
  rng: Rng = questRng(def.id, day)
): VillagerQuest | null {
  const weighted = templates.map((t) => [t, templateWeight(t, def)] as const).filter(([, w]) => w > 0);
  if (weighted.length === 0) return null;
  const t = weightedPick(rng, weighted);
  const [lo, hi] = t.targetRange[0] <= t.targetRange[1] ? t.targetRange : [t.targetRange[1], t.targetRange[0]];
  const target = Math.max(1, randInt(rng, Math.max(1, lo), Math.max(1, hi)));
  const params: VillagerQuest['params'] = { ...(t.params ?? {}) };
  if (t.kind === 'completeCategory' && !params.category) params.category = def.favoriteCategory;
  if (t.kind === 'completeSize' && !params.size) params.size = 'L';
  if (t.kind === 'completeBeforeHour' && params.hour === undefined) params.hour = 12;
  const values = { count: target, category: params.category, size: params.size, hour: params.hour };
  return {
    id: `vq_${def.id}_${day}_${t.id}`,
    templateId: t.id,
    villagerId: def.id,
    kind: t.kind,
    title: fillQuestText(t.title, values),
    description: fillQuestText(t.description, values),
    target,
    progress: 0,
    params,
    reward: { coins: Math.max(0, Math.round(t.reward.coins)), stars: Math.max(0, Math.round(t.reward.stars)), xp: 0, items: [] },
    offeredDay: day,
    expiresDay: day,
    status: 'offered',
    countedCompletionIds: []
  };
}

/** Item chance from the template (0 if the template is gone). */
export function itemChanceFor(quest: VillagerQuest, templates: readonly VillagerQuestTemplate[]): number {
  const t = templates.find((x) => x.id === quest.templateId);
  return t ? Math.max(0, Math.min(1, t.reward.itemChance)) : 0;
}

/** Roll a quest reward item from a gift table, weighted by rarity. */
export function rollQuestItem(chance: number, table: readonly ItemDef[], rng: Rng): ItemId | null {
  if (table.length === 0 || rng() >= chance) return null;
  return weightedPick(
    rng,
    table.map((i) => [i.id, RARITY_WEIGHTS[i.rarity] ?? 1] as const)
  );
}

export function activeCount(quests: readonly VillagerQuest[]): number {
  return quests.filter((q) => q.status === 'active' || q.status === 'complete').length;
}

/** A villager can offer when they have no open (offered/active/complete) quest and haven't offered today. */
export function canOffer(
  villagerId: VillagerId,
  quests: readonly VillagerQuest[],
  lastQuestDay: Record<VillagerId, DayKey>,
  today: DayKey
): boolean {
  if (lastQuestDay[villagerId] === today) return false;
  return !quests.some((q) => q.villagerId === villagerId && (q.status === 'offered' || q.status === 'active' || q.status === 'complete'));
}

/** Whether a completion counts toward a quest (ignores status). */
export function completionMatches(quest: VillagerQuest, record: CompletionRecord, task: Pick<Task, 'subtasks'> | null): boolean {
  switch (quest.kind) {
    case 'completeCount':
    case 'comboReach':
      return true;
    case 'completeCategory':
      return !quest.params.category || record.category === quest.params.category;
    case 'completeSize':
      return !quest.params.size || record.size === quest.params.size;
    case 'clearOverdue':
      return record.wasOverdue;
    case 'completeBeforeHour':
      return new Date(record.at).getHours() < (quest.params.hour ?? 12);
    case 'completeWithSubtasks':
      return !!task && task.subtasks.length > 0;
    case 'goalStep':
      return record.goalId !== null;
    default:
      return false;
  }
}

export interface QuestChange {
  quest: VillagerQuest;
  kind: 'progress' | 'completed' | 'reopened';
}

/** Apply a completion to all active quests. Returns the new list plus what changed. */
export function applyCompletion(
  quests: readonly VillagerQuest[],
  record: CompletionRecord,
  task: Pick<Task, 'subtasks'> | null
): { quests: VillagerQuest[]; changes: QuestChange[] } {
  const changes: QuestChange[] = [];
  const next = quests.map((q) => {
    if (q.status !== 'active') return q;
    if (q.countedCompletionIds.includes(record.id)) return q;
    if (record.dayKey < q.offeredDay || record.dayKey > q.expiresDay) return q;
    if (!completionMatches(q, record, task)) return q;
    const progress = q.kind === 'comboReach' ? Math.min(q.target, Math.max(q.progress, record.reward.tasksToday)) : Math.min(q.target, q.progress + 1);
    const updated: VillagerQuest = {
      ...q,
      progress,
      countedCompletionIds: [...q.countedCompletionIds, record.id],
      status: progress >= q.target ? 'complete' : 'active'
    };
    changes.push({ quest: updated, kind: updated.status === 'complete' ? 'completed' : 'progress' });
    return updated;
  });
  return { quests: next, changes };
}

/** Revert a completion (undo). Claimed quests are never touched. */
export function revertCompletion(quests: readonly VillagerQuest[], record: CompletionRecord): { quests: VillagerQuest[]; changes: QuestChange[] } {
  const changes: QuestChange[] = [];
  const next = quests.map((q) => {
    if (q.status !== 'active' && q.status !== 'complete') return q;
    if (!q.countedCompletionIds.includes(record.id)) return q;
    const counted = q.countedCompletionIds.filter((id) => id !== record.id);
    // comboReach progress mirrors today's completion count, which drops by one whichever completion is undone.
    const progress = Math.max(0, q.progress - 1);
    const wasComplete = q.status === 'complete';
    const updated: VillagerQuest = { ...q, progress, countedCompletionIds: counted, status: progress >= q.target ? 'complete' : 'active' };
    changes.push({ quest: updated, kind: wasComplete && updated.status === 'active' ? 'reopened' : 'progress' });
    return updated;
  });
  return { quests: next, changes };
}

/** Accept an offer. Returns null if not possible (unknown, not offered, or too many active). */
export function acceptOffer(quests: readonly VillagerQuest[], id: string, today: DayKey, tasksDoneToday: number): VillagerQuest[] | null {
  const q = quests.find((x) => x.id === id);
  if (!q || q.status !== 'offered' || q.expiresDay < today) return null;
  if (activeCount(quests) >= MAX_ACTIVE_QUESTS) return null;
  const seeded = q.kind === 'comboReach' ? Math.min(q.target - 1, Math.max(0, tasksDoneToday)) : 0;
  return quests.map((x) => (x.id === id ? { ...x, status: 'active', expiresDay: today, progress: seeded } : x));
}

/** Expire stale quests for `today`. Offered/active expire after expiresDay; complete ones after the grace period. */
export function expireQuests(quests: readonly VillagerQuest[], today: DayKey): { quests: VillagerQuest[]; expired: VillagerQuest[] } {
  const expired: VillagerQuest[] = [];
  const next = quests.map((q) => {
    let stale = false;
    if (q.status === 'offered' || q.status === 'active') stale = q.expiresDay < today;
    else if (q.status === 'complete') stale = addDays(q.expiresDay, CLAIM_GRACE_DAYS) < today;
    if (!stale) return q;
    const e: VillagerQuest = { ...q, status: 'expired' };
    expired.push(e);
    return e;
  });
  return { quests: trimHistory(next), expired };
}

/** Keep every open quest plus the most recent finished ones. */
export function trimHistory(quests: VillagerQuest[]): VillagerQuest[] {
  const finished = quests.filter((q) => q.status === 'claimed' || q.status === 'expired');
  if (finished.length <= HISTORY_LIMIT) return quests;
  const drop = new Set(finished.slice(0, finished.length - HISTORY_LIMIT).map((q) => q.id));
  return quests.filter((q) => !drop.has(q.id));
}

/** Choose which villagers get an automatic offer today (deterministic per day). */
export function pickDailyOfferers(eligible: readonly VillagerId[], today: DayKey, max = MAX_DAILY_OFFERS): VillagerId[] {
  const rng = mulberry32(hashString(`vq-day|${today}`));
  const arr = [...eligible].sort();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, max);
}

/** Remaining days a completed quest can still be claimed (0 = last day). */
export function claimDaysLeft(q: VillagerQuest, today: DayKey): number {
  return Math.max(0, daysBetween(today, addDays(q.expiresDay, CLAIM_GRACE_DAYS)));
}
