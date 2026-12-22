/** Mutable bridge between DOM-side celebrations and the r3f WorldEffects (no React state). */

export interface WorldBurst {
  /** 0..1.5: particle count / spread multiplier. */
  strength: number;
  /** Include rising coin sprites. */
  coins: boolean;
  /** Seconds of slow sparkle drifting up around the player afterwards (the afterglow). */
  afterglow: number;
  /** Seconds to wait before the burst (lets the screen-space impact land first). */
  delay: number;
}

export const worldFxRuntime: { pending: WorldBurst[]; settle: boolean } = { pending: [], settle: false };

export function triggerWorldBurst(strength = 1, coins = true, afterglow = 0, delay = 0): void {
  if (worldFxRuntime.pending.length > 4) worldFxRuntime.pending.shift();
  worldFxRuntime.pending.push({ strength, coins, afterglow: Math.max(0, afterglow), delay: Math.max(0, delay) });
}

/** Undo: bursts that have not started are dropped, and what is in the air fades out within a moment. */
export function settleWorldBursts(): void {
  worldFxRuntime.pending.length = 0;
  worldFxRuntime.settle = true;
}
