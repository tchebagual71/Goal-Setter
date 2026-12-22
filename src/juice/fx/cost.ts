/**
 * Test mode only (`?e2e`): what the effects cost per frame, for the budget in GDD §11.1. Two counters, the 2D
 * stage and the in-world particles; outside test mode `costStart` returns 0 and `costEnd` does nothing.
 */
import { E2E_MODE } from '../../core/e2e';

export type CostMeter = 'stage' | 'world';

/** Milliseconds of each frame since the last reading (test mode only; capped so a forgotten reader cannot grow it). */
const samples: Record<CostMeter, number[]> = { stage: [], world: [] };
const MAX_SAMPLES = 2000;

export function costStart(): number {
  return E2E_MODE ? performance.now() : 0;
}

export function costEnd(which: CostMeter, start: number): void {
  if (!E2E_MODE || samples[which].length >= MAX_SAMPLES) return;
  samples[which].push(performance.now() - start);
}

/** The frames since the last call, and start again. */
export function takeCost(): Record<CostMeter, number[]> {
  const out = { stage: samples.stage, world: samples.world };
  samples.stage = [];
  samples.world = [];
  return out;
}
