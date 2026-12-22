/**
 * Pure reward math (GDD §5.1). No store access, no clock access: everything comes in through the context,
 * randomness through the injected RNG, so results are deterministic under test.
 */
import { defaultRng, weightedPick, type Rng } from '../core/rng';
import type { ItemDef, Rarity, RewardBonus, RewardBreakdown, RewardBundle, Task, TaskSize } from '../core/types';

export interface RewardContext {
  task: Task;
  /** Completions already recorded today (before this one), not counting same-day repeats of a recurring task. */
  tasksTodayBefore: number;
  /** A recurring task whose series was already completed today: it is recorded and counted, but pays only once a day. */
  repeatToday?: boolean;
  /** Streak length in days after this completion is counted. */
  streakDaysAfter: number;
  isFirstOfDay: boolean;
  wasOverdue: boolean;
  completedSubtasks: number;
  /** Items eligible for rare drops (content `dropTable()`). */
  dropTable: ItemDef[];
}

export const BASE_REWARD: Record<TaskSize, { coins: number; stars: number; xp: number }> = {
  S: { coins: 10, stars: 1, xp: 10 },
  M: { coins: 25, stars: 2, xp: 25 },
  L: { coins: 50, stars: 3, xp: 50 }
};

/** Chance of a rare drop by task size (before the first-of-day boost). */
export const DROP_CHANCE: Record<TaskSize, number> = { S: 0.06, M: 0.12, L: 0.2 };
/** Extra drop chance on the first task of the day. */
export const FIRST_OF_DAY_DROP_BOOST = 0.05;

export const RARITY_ORDER: readonly Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
export const RARITY_WEIGHTS: Record<Rarity, number> = { common: 50, uncommon: 30, rare: 14, epic: 5, legendary: 1 };

export const FIRST_OF_DAY_BONUS = { coins: 20, stars: 1, xp: 10 } as const;
export const OVERDUE_BONUS = { coins: 10, stars: 0, xp: 5 } as const;
export const GOAL_STEP_BONUS = { coins: 5, stars: 0, xp: 5 } as const;
export const SUBTASK_COINS_EACH = 2;
export const SUBTASK_COINS_MAX = 10;
export const STREAK_COINS_PER_DAY = 2;
export const STREAK_COINS_MAX = 30;
export const COMBO_STEP = 0.1;
export const COMBO_MAX = 1.5;
/** Nth task of the day that grants a combo star. */
export const COMBO_STAR_TASKS: readonly number[] = [3, 5];

/** Completions a day that earn stars. After these the stars rest until tomorrow; coins and XP carry on as usual. */
export const STAR_TASKS_PER_DAY = 15;

/** Granted once per goal on `goal:completed`. */
export const GOAL_COMPLETE_REWARD: Readonly<RewardBundle> = Object.freeze({ coins: 100, stars: 5, xp: 100, items: [] });

/** Combo multiplier for the Nth task completed today (N >= 1), rounded to one decimal. */
export function comboMultiplier(nthToday: number): number {
  const n = Math.max(1, Math.floor(nthToday));
  const raw = Math.min(1 + COMBO_STEP * (n - 1), COMBO_MAX);
  return Math.round(raw * 10) / 10;
}

/** Drop chance for a completion. */
export function dropChanceFor(size: TaskSize, isFirstOfDay: boolean): number {
  return DROP_CHANCE[size] + (isFirstOfDay ? FIRST_OF_DAY_DROP_BOOST : 0);
}

/**
 * Pick an item of the rolled rarity; if none exist, fall back to the nearest rarity that has items
 * (ties prefer the more common rarity). Returns null for an empty table.
 */
export function pickDrop(table: readonly ItemDef[], rng: Rng): { itemId: string; rarity: Rarity } | null {
  if (table.length === 0) return null;
  const rolled = weightedPick(
    rng,
    RARITY_ORDER.map((r) => [r, RARITY_WEIGHTS[r]] as const)
  );
  const rolledIdx = RARITY_ORDER.indexOf(rolled);
  for (let dist = 0; dist < RARITY_ORDER.length; dist++) {
    const candidates = [rolledIdx - dist, rolledIdx + dist];
    for (const idx of candidates) {
      if (idx < 0 || idx >= RARITY_ORDER.length) continue;
      const rarity = RARITY_ORDER[idx];
      const pool = table.filter((i) => i.rarity === rarity);
      if (pool.length > 0) {
        const item = pool[Math.floor(rng() * pool.length) % pool.length];
        return { itemId: item.id, rarity };
      }
    }
  }
  return null;
}

function bonus(kind: RewardBonus['kind'], label: string, b: { coins: number; stars: number; xp: number }): RewardBonus {
  return { kind, label, coins: b.coins, stars: b.stars, xp: b.xp };
}

/** The Nth completion of the day (N >= 1) comes after the stars have gone to rest. */
export function starsRestAt(nthToday: number): boolean {
  return nthToday > STAR_TASKS_PER_DAY;
}

/** True for the reward of a same-day repeat: nothing was paid, not even the base. */
export function isUnpaidRepeat(r: Pick<RewardBreakdown, 'base'>): boolean {
  return r.base.coins === 0 && r.base.stars === 0 && r.base.xp === 0;
}

/**
 * Compute the full reward breakdown for one completion.
 * Totals = round(base × combo) + bonuses; every number is an integer.
 * From the 16th task of the day on, stars rest (0); coins, XP and drops are unchanged. A same-day repeat pays nothing.
 * Whatever is decided here is what the completion record keeps, so undo takes back exactly what was given.
 * RNG call order: drop roll, then (only on a hit) rarity, then item.
 */
export function computeReward(ctx: RewardContext, rng: Rng = defaultRng): RewardBreakdown {
  const before = Math.max(0, Math.floor(ctx.tasksTodayBefore));
  if (ctx.repeatToday) {
    return {
      ...emptyBundle(),
      base: { coins: 0, stars: 0, xp: 0 },
      // A line that says why there is nothing to count up (the celebration card lists every bonus label).
      bonuses: [bonus('combo', 'Again today! Rewarded once a day', { coins: 0, stars: 0, xp: 0 })],
      comboMultiplier: 1,
      tasksToday: Math.max(1, before),
      streakDays: Math.max(0, Math.floor(ctx.streakDaysAfter)),
      drop: null
    };
  }
  const tasksToday = before + 1;
  const base = { ...BASE_REWARD[ctx.task.size] };
  if (starsRestAt(tasksToday)) base.stars = 0;
  const combo = comboMultiplier(tasksToday);
  const bonuses: RewardBonus[] = [];

  if (ctx.isFirstOfDay) bonuses.push(bonus('firstOfDay', 'First task today!', FIRST_OF_DAY_BONUS));

  if (combo > 1) {
    const coins = Math.round(base.coins * combo) - base.coins;
    const xp = Math.round(base.xp * combo) - base.xp;
    bonuses.push(bonus('combo', `Combo x${combo.toFixed(1)}`, { coins, stars: 0, xp }));
  }
  if (COMBO_STAR_TASKS.includes(tasksToday)) {
    bonuses.push(bonus('combo', 'Combo star!', { coins: 0, stars: 1, xp: 0 }));
  }

  if (tasksToday === STAR_TASKS_PER_DAY + 1) {
    bonuses.push(bonus('combo', 'Big day! Stars are resting', { coins: 0, stars: 0, xp: 0 }));
  }

  const streak = Math.max(0, Math.floor(ctx.streakDaysAfter));
  if (ctx.isFirstOfDay && streak >= 2) {
    bonuses.push(
      bonus('streak', `${streak}-day streak!`, { coins: Math.min(STREAK_COINS_PER_DAY * streak, STREAK_COINS_MAX), stars: 0, xp: 0 })
    );
  }

  if (ctx.wasOverdue) bonuses.push(bonus('overdueCleared', 'Better late than great!', OVERDUE_BONUS));

  const subs = Math.max(0, Math.floor(ctx.completedSubtasks));
  if (subs > 0) {
    const coins = Math.min(subs * SUBTASK_COINS_EACH, SUBTASK_COINS_MAX);
    bonuses.push(bonus('subtasks', subs === 1 ? 'Little step done!' : `${subs} little steps done!`, { coins, stars: 0, xp: 0 }));
  }

  if (ctx.task.goalId) bonuses.push(bonus('goalStep', 'Goal step!', GOAL_STEP_BONUS));

  let drop: RewardBreakdown['drop'] = null;
  if (ctx.dropTable.length > 0 && rng() < dropChanceFor(ctx.task.size, ctx.isFirstOfDay)) {
    drop = pickDrop(ctx.dropTable, rng);
  }

  const sum = (k: 'coins' | 'stars' | 'xp') => bonuses.reduce((acc, b) => acc + b[k], base[k]);
  return {
    coins: sum('coins'),
    stars: sum('stars'),
    xp: sum('xp'),
    items: drop ? [drop.itemId] : [],
    base,
    bonuses,
    comboMultiplier: combo,
    tasksToday,
    streakDays: streak,
    drop
  };
}

/** A reward bundle with nothing in it (used for repeat goal completions). */
export function emptyBundle(): RewardBundle {
  return { coins: 0, stars: 0, xp: 0, items: [] };
}
