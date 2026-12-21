/** Mutable bridge between DOM-side celebrations and the r3f WorldEffects (no React state). */

export interface WorldBurst {
  /** 0..1.5: particle count / spread multiplier. */
  strength: number;
  /** Include rising coin sprites. */
  coins: boolean;
}

export const worldFxRuntime: { pending: WorldBurst[] } = { pending: [] };

export function triggerWorldBurst(strength = 1, coins = true): void {
  if (worldFxRuntime.pending.length > 4) worldFxRuntime.pending.shift();
  worldFxRuntime.pending.push({ strength, coins });
}
