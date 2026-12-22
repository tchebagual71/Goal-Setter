/**
 * Celebration queue store + same-tick batching. Inputs pushed during one synchronous event cascade
 * (task:completed → goal:completed → level:up → gift:received) are flushed together in a microtask.
 */
import { create } from 'zustand';
import { cardRung } from '../ladder/ladder';
import { advance, clearQueue, EMPTY_QUEUE, enqueueBatch, removeRecord, type CelebrationInput, type QueueState } from './queue';

export const useCelebration = create<QueueState>(() => ({ ...EMPTY_QUEUE }));

let pending: CelebrationInput[] = [];
let scheduled = false;

function flush(): void {
  scheduled = false;
  const batch = pending;
  pending = [];
  if (batch.length) useCelebration.setState((s) => enqueueBatch(s, batch));
}

export function pushCelebration(input: CelebrationInput): void {
  pending.push(input);
  if (!scheduled) {
    scheduled = true;
    queueMicrotask(flush);
  }
}

/** True while inputs are waiting for the end-of-tick flush (used to tell if a drop belongs to a task). */
export function hasPendingTask(): boolean {
  return pending.some((p) => p.type === 'task');
}

/** True while a milestone or spectacle card is up, queued, or about to be queued: a moment to keep the screen clear. */
export function isBigCelebrationShowing(): boolean {
  const { current, queue } = useCelebration.getState();
  const big = [current, ...queue].some((c) => {
    if (!c) return false;
    const rung = cardRung(c.kind);
    return rung === 'milestone' || rung === 'spectacle';
  });
  // Everything but a finished task becomes a milestone card or better (ladder.ts).
  return big || pending.some((p) => p.type !== 'task');
}

export function dismissCelebration(): void {
  useCelebration.setState((s) => advance(s));
}

/** Undo: the completion leaves whatever card it is on (or was about to be on). */
export function removeCelebrationRecord(recordId: string): void {
  pending = pending.filter((p) => p.type !== 'task' || p.record.id !== recordId);
  useCelebration.setState((s) => removeRecord(s, recordId));
}

export function resetCelebrations(): void {
  pending = [];
  useCelebration.setState((s) => clearQueue(s));
}
