/**
 * Pure celebration queue reducer. Events emitted in the same tick arrive as one batch and are ordered
 * task → goal → level up → unlock/gift/quest claim. A task finishing while a task card is on screen
 * merges into that card (fast-forward) instead of queueing another long card.
 */
import type { CelebrationKind } from '../../core/events';
import type { BuiltLandmark, CompletionRecord, HomeStage, ItemId, RewardBundle, UnlockNode, VillagerId, VillagerQuest } from '../../core/types';
import type { Moment } from '../ladder/moments';

export interface TaskCard {
  kind: 'task' | 'bigTask';
  key: number;
  records: CompletionRecord[];
  /** Increments every time another completion merges in (component fast-forwards on change). */
  merges: number;
  /** The rhythm moments of the latest completion (first of the day, combo, streak milestone, list cleared). */
  moments: Moment[];
}
export interface GoalCard {
  kind: 'goal';
  key: number;
  goalId: string;
  goalTitle: string;
  landmarkId: string | null;
  reward: RewardBundle | null;
}
export interface LevelCard {
  kind: 'levelUp';
  key: number;
  level: number;
  reward: RewardBundle;
}
export interface UnlockCard {
  kind: 'unlock';
  key: number;
  node: UnlockNode;
}
export interface QuestCard {
  kind: 'questClaim';
  key: number;
  quest: VillagerQuest;
}
export interface GiftCard {
  kind: 'gift';
  key: number;
  /** The item revealed, or null for a gift of coins (a Star Blossom coin bundle). */
  itemId: ItemId | null;
  fromVillagerId: VillagerId | null;
  message: string;
  /** Coins paid by this gift (coin bundles only). */
  coins?: number;
  /** Which Star Blossom opened, when the gift came from one. */
  blossomIndex?: number;
}
/** The player's home reached a new construction stage (built by finishing tasks). */
export interface HomeCard {
  kind: 'home';
  key: number;
  stage: HomeStage;
}
export type Card = TaskCard | GoalCard | LevelCard | UnlockCard | QuestCard | GiftCard | HomeCard;

/** Raw inputs collected from the bus during one tick. */
export type CelebrationInput =
  | { type: 'task'; record: CompletionRecord; moments?: Moment[] }
  | { type: 'goal'; goalId: string; goalTitle: string; landmarkId: string; reward: RewardBundle }
  | { type: 'landmark'; landmark: BuiltLandmark }
  | { type: 'levelUp'; level: number; reward: RewardBundle }
  | { type: 'unlock'; node: UnlockNode }
  | { type: 'questClaim'; quest: VillagerQuest }
  | { type: 'gift'; itemId: ItemId; fromVillagerId: VillagerId | null; message: string }
  /** A Star Blossom was claimed for its coin bundle (shown as a gift card with a coin count-up). */
  | { type: 'blossomCoins'; index: number; coins: number }
  | { type: 'home'; stage: HomeStage };

export interface QueueState {
  current: Card | null;
  queue: Card[];
  nextKey: number;
}

export const EMPTY_QUEUE: QueueState = { current: null, queue: [], nextKey: 1 };

export function priorityOf(kind: CelebrationKind): number {
  switch (kind) {
    case 'task':
    case 'bigTask':
      return 0;
    case 'goal':
      return 1;
    case 'levelUp':
      return 2;
    case 'home':
      return 2;
    default:
      return 3;
  }
}

function isTaskCard(c: Card | null | undefined): c is TaskCard {
  return !!c && (c.kind === 'task' || c.kind === 'bigTask');
}

function mergeTask(card: TaskCard, records: CompletionRecord[], moments: Moment[]): TaskCard {
  const all = [...card.records, ...records];
  return { ...card, records: all, moments, merges: card.merges + 1, kind: all.some((r) => r.size === 'L') ? 'bigTask' : card.kind };
}

/** Insert keeping the queue sorted by priority (stable: equal priority keeps arrival order). */
function insertSorted(queue: Card[], card: Card): Card[] {
  const p = priorityOf(card.kind);
  const idx = queue.findIndex((c) => priorityOf(c.kind) > p);
  if (idx === -1) return [...queue, card];
  return [...queue.slice(0, idx), card, ...queue.slice(idx)];
}

/** Apply one batch of same-tick inputs. */
export function enqueueBatch(state: QueueState, inputs: CelebrationInput[]): QueueState {
  if (inputs.length === 0) return state;
  let { current, queue, nextKey } = state;

  // 1. Tasks: merge into the visible task card, else a queued one, else make one card for the batch.
  const tasks = inputs.filter((i): i is Extract<CelebrationInput, { type: 'task' }> => i.type === 'task');
  const records = tasks.map((i) => i.record);
  if (records.length > 0) {
    const moments = tasks[tasks.length - 1].moments ?? [];
    if (isTaskCard(current)) {
      current = mergeTask(current, records, moments);
    } else {
      const qi = queue.findIndex(isTaskCard);
      if (qi >= 0) {
        const merged = mergeTask(queue[qi] as TaskCard, records, moments);
        queue = [...queue.slice(0, qi), { ...merged, merges: 0 }, ...queue.slice(qi + 1)];
      } else {
        const card: TaskCard = { kind: records.some((r) => r.size === 'L') ? 'bigTask' : 'task', key: nextKey++, records, merges: 0, moments };
        queue = insertSorted(queue, card);
      }
    }
  }

  // 2. Goals (+ landmark info merged onto the matching goal card).
  for (const i of inputs) {
    if (i.type === 'goal') {
      const exists = (current?.kind === 'goal' && current.goalId === i.goalId) || queue.some((c) => c.kind === 'goal' && c.goalId === i.goalId);
      if (exists) continue;
      queue = insertSorted(queue, { kind: 'goal', key: nextKey++, goalId: i.goalId, goalTitle: i.goalTitle, landmarkId: i.landmarkId, reward: i.reward });
    }
  }
  for (const i of inputs) {
    if (i.type !== 'landmark') continue;
    const lm = i.landmark;
    if (current?.kind === 'goal' && current.goalId === lm.goalId) {
      current = { ...current, landmarkId: lm.landmarkId };
      continue;
    }
    const qi = queue.findIndex((c) => c.kind === 'goal' && c.goalId === lm.goalId);
    if (qi >= 0) {
      const g = queue[qi] as GoalCard;
      queue = [...queue.slice(0, qi), { ...g, landmarkId: lm.landmarkId }, ...queue.slice(qi + 1)];
    } else {
      queue = insertSorted(queue, { kind: 'goal', key: nextKey++, goalId: lm.goalId, goalTitle: lm.goalTitle, landmarkId: lm.landmarkId, reward: null });
    }
  }

  // 3. Level ups: several in one batch collapse into the highest level (rewards summed).
  const levels = inputs.filter((i): i is Extract<CelebrationInput, { type: 'levelUp' }> => i.type === 'levelUp');
  if (levels.length > 0) {
    const top = levels.reduce((a, b) => (b.level > a.level ? b : a));
    const reward = levels.reduce<RewardBundle>(
      (acc, l) => ({ coins: acc.coins + l.reward.coins, stars: acc.stars + l.reward.stars, xp: acc.xp + l.reward.xp, items: [...acc.items, ...l.reward.items] }),
      { coins: 0, stars: 0, xp: 0, items: [] }
    );
    const qi = queue.findIndex((c) => c.kind === 'levelUp');
    if (qi >= 0) {
      const prev = queue[qi] as LevelCard;
      const merged: LevelCard = {
        ...prev,
        level: Math.max(prev.level, top.level),
        reward: { coins: prev.reward.coins + reward.coins, stars: prev.reward.stars + reward.stars, xp: prev.reward.xp + reward.xp, items: [...prev.reward.items, ...reward.items] }
      };
      queue = [...queue.slice(0, qi), merged, ...queue.slice(qi + 1)];
    } else {
      queue = insertSorted(queue, { kind: 'levelUp', key: nextKey++, level: top.level, reward });
    }
  }

  // 4. Home stages: one card for the highest stage reached (a queued one is upgraded in place).
  const homes = inputs.filter((i): i is Extract<CelebrationInput, { type: 'home' }> => i.type === 'home');
  if (homes.length > 0) {
    const stage = homes.reduce<HomeStage>((a, b) => (b.stage > a ? b.stage : a), 0);
    const qi = queue.findIndex((c) => c.kind === 'home');
    if (qi >= 0) {
      const prev = queue[qi] as HomeCard;
      queue = [...queue.slice(0, qi), { ...prev, stage: stage > prev.stage ? stage : prev.stage }, ...queue.slice(qi + 1)];
    } else {
      queue = insertSorted(queue, { kind: 'home', key: nextKey++, stage });
    }
  }

  // 5. Unlocks, quest claims, gifts in arrival order.
  for (const i of inputs) {
    if (i.type === 'unlock') queue = insertSorted(queue, { kind: 'unlock', key: nextKey++, node: i.node });
    else if (i.type === 'questClaim') queue = insertSorted(queue, { kind: 'questClaim', key: nextKey++, quest: i.quest });
    else if (i.type === 'gift') queue = insertSorted(queue, { kind: 'gift', key: nextKey++, itemId: i.itemId, fromVillagerId: i.fromVillagerId, message: i.message });
    else if (i.type === 'blossomCoins')
      queue = insertSorted(queue, { kind: 'gift', key: nextKey++, itemId: null, fromVillagerId: null, message: `Star Blossom ${i.index} burst into coins.`, coins: i.coins, blossomIndex: i.index });
  }

  if (!current && queue.length > 0) {
    current = queue[0];
    queue = queue.slice(1);
  }
  return { current, queue, nextKey };
}

/** Move to the next card (dismiss or auto-advance). */
export function advance(state: QueueState): QueueState {
  if (state.queue.length === 0) return { ...state, current: null };
  return { ...state, current: state.queue[0], queue: state.queue.slice(1) };
}

/**
 * Undo: take one completion out of whatever task card holds it. A card left without completions goes away
 * (the next card moves up); a merged card keeps showing the others. Its moments belonged to the latest
 * completion, so they go with it.
 */
export function removeRecord(state: QueueState, recordId: string): QueueState {
  const strip = (card: TaskCard): TaskCard | null => {
    if (!card.records.some((r) => r.id === recordId)) return card;
    const records = card.records.filter((r) => r.id !== recordId);
    if (records.length === 0) return null;
    const wasLatest = card.records[card.records.length - 1].id === recordId;
    return { ...card, records, moments: wasLatest ? [] : card.moments, merges: card.merges + 1, kind: records.some((r) => r.size === 'L') ? 'bigTask' : 'task' };
  };
  let { current, queue } = state;
  let changed = false;
  if (isTaskCard(current)) {
    const next = strip(current);
    if (next !== current) {
      changed = true;
      current = next;
    }
  }
  const kept: Card[] = [];
  for (const c of queue) {
    if (!isTaskCard(c)) {
      kept.push(c);
      continue;
    }
    const next = strip(c);
    if (next !== c) changed = true;
    if (next) kept.push(next);
  }
  if (!changed) return state;
  queue = kept;
  if (!current && queue.length > 0) {
    current = queue[0];
    queue = queue.slice(1);
  }
  return { ...state, current, queue };
}

/** Clear everything (e.g. save reset). */
export function clearQueue(state: QueueState): QueueState {
  return { ...state, current: null, queue: [] };
}

/** How long a card stays up before auto-advancing (ms). Shorter when cards are piling up. */
export function cardDuration(card: Card, backlog: number): number {
  let ms: number;
  switch (card.kind) {
    case 'task':
    case 'bigTask': {
      // A task card never blocks anything, so it only needs to stay as long as it takes to read:
      // a small task is a quick pop, and each extra thing on the card buys a little more time.
      const last = card.records[card.records.length - 1];
      const lines = last ? last.reward.bonuses.length : 0;
      const base = card.kind === 'bigTask' ? 2900 : last && last.size === 'S' && card.records.length === 1 ? 1700 : 2000;
      const moments = card.moments.reduce((a, m) => a + (m.kind === 'dayClear' ? 1100 : m.kind === 'streak' ? 600 : 0), 0);
      ms = base + lines * 240 + moments + (card.records.some((r) => r.reward.drop) ? 2400 : 0);
      break;
    }
    case 'goal':
      ms = 4400;
      break;
    case 'levelUp':
      ms = 2800;
      break;
    case 'unlock':
      ms = 3200;
      break;
    case 'gift':
      // the reveal holds its breath for a moment first
      ms = 3800;
      break;
    case 'questClaim':
      ms = 2500;
      break;
    case 'home':
      ms = card.stage === 3 ? 4200 : 3200;
      break;
  }
  return backlog >= 2 ? Math.round(ms * 0.65) : ms;
}

/** Totals across every record of a (possibly merged) task card. */
export function taskTotals(card: TaskCard): { coins: number; stars: number; xp: number } {
  return card.records.reduce((a, r) => ({ coins: a.coins + r.reward.coins, stars: a.stars + r.reward.stars, xp: a.xp + r.reward.xp }), { coins: 0, stars: 0, xp: 0 });
}
