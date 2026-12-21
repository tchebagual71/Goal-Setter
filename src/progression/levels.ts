/** Level curve: going from level L to L+1 needs `50 + 25·L` XP. Level 1 at 0 XP. */
export function xpToNext(level: number): number {
  return 50 + 25 * level;
}

export function levelForXp(xp: number): { level: number; into: number; needed: number } {
  let level = 1;
  let rest = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  while (rest >= xpToNext(level)) {
    rest -= xpToNext(level);
    level++;
  }
  return { level, into: rest, needed: xpToNext(level) };
}

/** Total XP needed to reach `level` from zero. */
export function totalXpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += xpToNext(l);
  return total;
}

export const LEVEL_UP_COINS = 50;
export const LEVEL_ITEM_EVERY = 5;
