/**
 * Villager bonus quests: generation, progress, undo, claim and expiry. Pure functions over plain data
 * so they can be tested with fixtures; the store wires them to the event bus.
 *
 * Quests are tracked automatically from the moment they exist: there is no accept step. A quest counts
 * every matching completion of its day (also the ones made before the player met the villager), and the
 * reward is handed over when the player claims it.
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

/** Max open (in progress or ready to claim) quests at once. */
export const MAX_ACTIVE_QUESTS = 3;
/** Villagers whose quest starts by itself on a new day (others bring one up when talked to, if there is room). */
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
  'self-care': 'self-care',
  // Never asked for (see templateWeight); here so every category has a word.
  other: 'other'
};
const SIZE_LABEL: Record<TaskSize, string> = { S: 'small', M: 'medium', L: 'big' };

/** A friendly clock label: "noon", "midnight", "9am", "4pm", "9:30am". Never "noon:00". */
export function hourLabel(hour: number): string {
  const total = Math.round((((hour % 24) + 24) % 24) * 60) % (24 * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (m === 0 && h === 0) return 'midnight';
  if (m === 0 && h === 12) return 'noon';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m === 0 ? '' : `:${String(m).padStart(2, '0')}`}${h < 12 ? 'am' : 'pm'}`;
}

/** Deterministic RNG for a villager's quest on a given day. */
export function questRng(villagerId: VillagerId, day: DayKey): Rng {
  return mulberry32(hashString(`vq|${villagerId}|${day}`));
}

/** The category a template would ask this villager's quest for, if any. */
function askedCategory(t: VillagerQuestTemplate, def: Pick<VillagerDef, 'favoriteCategory'>): TaskCategory | undefined {
  return t.params?.category ?? (t.kind === 'completeCategory' ? def.favoriteCategory : undefined);
}

/**
 * Template weight for a villager: personality match and favorite category raise the odds.
 * "Other" means "no category", so a template that would ask for it weighs nothing.
 */
export function templateWeight(t: VillagerQuestTemplate, def: Pick<VillagerDef, 'personality' | 'favoriteCategory'>): number {
  if (askedCategory(t, def) === 'other') return 0;
  let w = 1;
  if (t.personalities.length > 0) w = t.personalities.includes(def.personality) ? 3 : 0.4;
  if (t.params?.category) w *= t.params.category === def.favoriteCategory ? 3 : 0.6;
  if (t.kind === 'completeCategory' && !t.params?.category) w *= 1.5;
  return w;
}

export interface QuestTextValues {
  count: number;
  category?: TaskCategory;
  size?: TaskSize;
  hour?: number;
}

/** Nouns that follow a count in quest copy; they are made to agree with the number whatever the template wrote. */
const COUNT_NOUNS = 'task|step|errand|chore|thing|win';
const COUNT_NOUN_RE = new RegExp(`\\b(\\d+) ((?:[\\w-]+ )?)(${COUNT_NOUNS})s?\\b`, 'g');

/**
 * Fill a quest template text. Tokens: {count} {category} {size} {hour} and {s} (plural ending for the count).
 * Besides the tokens, "<n> [adjective] task(s)" is made to agree with n, and a clock suffix written after
 * {hour} (":00") is dropped because the hour label already reads as a time ("noon", "4pm").
 */
export function fillQuestText(text: string, values: QuestTextValues): string {
  const plural = values.count === 1 ? '' : 's';
  return text
    .replace(/\{hour\}(?::00)?/g, hourLabel(values.hour ?? 12))
    .replace(/\{count\}/g, String(values.count))
    .replace(/\{category\}/g, values.category ? CATEGORY_LABEL[values.category] : 'any')
    .replace(/\{size\}/g, values.size ? SIZE_LABEL[values.size] : 'any')
    .replace(/\{s\}/g, plural)
    .replace(COUNT_NOUN_RE, (_m, n: string, adjective: string, noun: string) => `${n} ${adjective}${noun}${n === '1' ? '' : 's'}`);
}

/**
 * Generate a villager's quest for a day from the templates. Deterministic for a given rng. The quest is
 * tracked straight away (status 'active', no progress yet: see `syncDay` for crediting earlier completions).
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
    status: 'active',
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

/** A villager can bring a new quest when they have no open quest and haven't had one today. */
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

/** In progress or ready to claim: the quests that follow the player's completions. */
export function isTracked(q: Pick<VillagerQuest, 'status'>): boolean {
  return q.status === 'active' || q.status === 'complete';
}

/**
 * A tracked quest with a new set of counted completions. Progress is the number of counted completions
 * (capped at the target), so completions beyond the target are remembered and an undo stays exact.
 * `carry` keeps progress that old saves stored without a matching record id.
 */
function withCounted(q: VillagerQuest, counted: string[], carry = 0): VillagerQuest {
  const progress = Math.min(q.target, counted.length + carry);
  return { ...q, countedCompletionIds: counted, progress, status: progress >= q.target ? 'complete' : 'active' };
}

/** Progress an old save stored that no counted id accounts for (always 0 for quests made by this version). */
function carried(q: VillagerQuest): number {
  return Math.max(0, q.progress - q.countedCompletionIds.length);
}

function changeKind(before: VillagerQuest, after: VillagerQuest): QuestChange['kind'] | null {
  if (before.status !== 'complete' && after.status === 'complete') return 'completed';
  if (before.status === 'complete' && after.status !== 'complete') return 'reopened';
  return before.progress !== after.progress ? 'progress' : null;
}

/**
 * Apply a completion to every tracked quest of that day. Returns the new list plus what visibly changed
 * (the list can change without a visible change: a completion beyond the target is still remembered).
 */
export function applyCompletion(
  quests: readonly VillagerQuest[],
  record: CompletionRecord,
  task: Pick<Task, 'subtasks'> | null
): { quests: VillagerQuest[]; changes: QuestChange[]; touched: boolean } {
  const changes: QuestChange[] = [];
  let touched = false;
  const next = quests.map((q) => {
    if (!isTracked(q)) return q;
    if (q.countedCompletionIds.includes(record.id)) return q;
    if (record.dayKey < q.offeredDay || record.dayKey > q.expiresDay) return q;
    if (!completionMatches(q, record, task)) return q;
    const updated = withCounted(q, [...q.countedCompletionIds, record.id], carried(q));
    touched = true;
    const kind = changeKind(q, updated);
    if (kind) changes.push({ quest: updated, kind });
    return updated;
  });
  return { quests: next, changes, touched };
}

/** Revert a completion (undo). A reward that was already claimed stays claimed: claimed quests are never touched. */
export function revertCompletion(
  quests: readonly VillagerQuest[],
  record: CompletionRecord
): { quests: VillagerQuest[]; changes: QuestChange[]; touched: boolean } {
  const changes: QuestChange[] = [];
  let touched = false;
  const next = quests.map((q) => {
    if (!isTracked(q)) return q;
    if (!q.countedCompletionIds.includes(record.id)) return q;
    const updated = withCounted(
      q,
      q.countedCompletionIds.filter((id) => id !== record.id),
      carried(q)
    );
    touched = true;
    const kind = changeKind(q, updated);
    if (kind) changes.push({ quest: updated, kind });
    return updated;
  });
  return { quests: next, changes, touched };
}

/**
 * Bring the quests of `day` in line with that day's completion records: this is what credits tasks done
 * before the quest existed or before the player talked to the villager, and what repairs quests from old
 * saves (accepted late, or with progress that was seeded without records). Quests of other days, claimed
 * and expired quests are left alone. `records` must be all completions of `day`.
 */
export function syncDay(
  quests: readonly VillagerQuest[],
  day: DayKey,
  records: readonly CompletionRecord[],
  taskOf: (record: CompletionRecord) => Pick<Task, 'subtasks'> | null
): { quests: VillagerQuest[]; changes: QuestChange[]; touched: boolean } {
  const changes: QuestChange[] = [];
  let touched = false;
  const todays = records.filter((r) => r.dayKey === day);
  const next = quests.map((q) => {
    if (!isTracked(q) || q.offeredDay !== day || q.expiresDay !== day) return q;
    const counted = todays.filter((r) => completionMatches(q, r, taskOf(r))).map((r) => r.id);
    const updated = withCounted(q, counted);
    const same =
      updated.progress === q.progress &&
      updated.status === q.status &&
      counted.length === q.countedCompletionIds.length &&
      counted.every((id, i) => id === q.countedCompletionIds[i]);
    if (same) return q;
    touched = true;
    const kind = changeKind(q, updated);
    if (kind) changes.push({ quest: updated, kind });
    return updated;
  });
  return { quests: touched ? next : [...quests], changes, touched };
}

/** Expire stale quests for `today`. Unfinished ones end with their day; complete ones after the claim grace period. */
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

/** Choose which villagers' quests start by themselves today (deterministic per day). */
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
