/**
 * Notices a Star Blossom being claimed for its coin bundle and queues its celebration card.
 *
 * Progression has no event for this (the item choice arrives as `gift:received`; the coin choice only showed a
 * toast), so it is read from what the claim does, in order and in one synchronous step:
 *   1. the progress store gains exactly one pick, appended to the same earlier picks, whose reward is coins;
 *   2. `ui:sfx { name: 'coin' }` is emitted.
 * Loading or importing a save replaces the pick list wholesale and plays no coin sound, so it can never be
 * mistaken for a claim. If progression later emits a dedicated event, this file becomes a one-line listener.
 */
import { bus } from '../../core/events';
import { useProgress } from '../../progression';
import { pushCelebration } from './store';

let stop: (() => void) | null = null;

export function startBlossomWatch(): void {
  if (stop) return;
  let candidate: { index: number; coins: number } | null = null;
  const unsub = useProgress.subscribe((state, prev) => {
    const before = prev.blossoms?.picks;
    const after = state.blossoms?.picks;
    if (!before || !after || before === after) return;
    candidate = null;
    if (after.length !== before.length + 1) return;
    for (let i = 0; i < before.length; i++) if (before[i] !== after[i]) return;
    const pick = after[after.length - 1];
    if (pick.reward.kind !== 'coins' || !(pick.reward.coins > 0)) return;
    const mine = { index: pick.index, coins: pick.reward.coins };
    candidate = mine;
    // The confirming sound follows in the same synchronous step; never carry a candidate into a later one.
    queueMicrotask(() => {
      if (candidate === mine) candidate = null;
    });
  });
  const off = bus.on('ui:sfx', ({ name }) => {
    if (name !== 'coin' || !candidate) return;
    pushCelebration({ type: 'blossomCoins', index: candidate.index, coins: candidate.coins });
    candidate = null;
  });
  stop = () => {
    unsub();
    off();
  };
}

/** Test helper. */
export function stopBlossomWatch(): void {
  stop?.();
  stop = null;
}
