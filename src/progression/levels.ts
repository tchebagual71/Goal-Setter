/** Level curve: going from level L to L+1 needs `50 + 25·L` XP. Level 1 at 0 XP. */
export function xpToNext(level: number): number {
  return 50 + 25 * level;
}

/** Far beyond any real save (thousands of levels). A damaged or edited save cannot push the math past it. */
export const MAX_XP = 1e9;

/** Total XP needed to reach `level` from zero: the sum of `xpToNext(1..level - 1)`. */
export function totalXpForLevel(level: number): number {
  const steps = Math.max(0, level - 1);
  return 50 * steps + (25 * steps * (steps + 1)) / 2;
}

/** Constant time: solves `totalXpForLevel(level) <= xp` for the highest level. */
export function levelForXp(xp: number): { level: number; into: number; needed: number } {
  const total = Number.isNaN(xp) ? 0 : Math.floor(Math.min(MAX_XP, Math.max(0, xp)));
  let level = 1 + Math.floor((Math.sqrt(62.5 * 62.5 + 50 * total) - 62.5) / 25);
  // The square root may land a hair on the wrong side of an exact threshold.
  if (totalXpForLevel(level) > total) level--;
  else if (totalXpForLevel(level + 1) <= total) level++;
  return { level, into: total - totalXpForLevel(level), needed: xpToNext(level) };
}

export const LEVEL_UP_COINS = 50;
export const LEVEL_ITEM_EVERY = 5;
