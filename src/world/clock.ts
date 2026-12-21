/** Game clock access: `getClock()` (fresh) and `useGameClock()` (re-renders at most every 30 s). */
import { create } from 'zustand';
import { getSettings, useSettings } from '../core/settings';
import { clockAt, now } from '../core/time';
import type { GameClock } from '../core/types';

export function getClock(): GameClock {
  return clockAt(now(), getSettings().hemisphere);
}

const useClockStore = create<{ clock: GameClock }>(() => ({ clock: getClock() }));

let lastPublish = 0;
/** Publish a new clock when the day/season/phase changed, or at most every 30 s for the hour. */
export function refreshClock(force = false): void {
  const next = getClock();
  const cur = useClockStore.getState().clock;
  const t = Date.now();
  const coarseChange = cur.dayKey !== next.dayKey || cur.season !== next.season || cur.phase !== next.phase;
  if (force || coarseChange || (t - lastPublish >= 30_000 && Math.abs(cur.hour - next.hour) > 0.004)) {
    lastPublish = t;
    useClockStore.setState({ clock: next });
  }
}

let started = false;
export function startClock(): void {
  if (started) return;
  started = true;
  if (typeof window !== 'undefined') {
    setInterval(() => refreshClock(), 5_000);
    window.addEventListener('focus', () => refreshClock());
  }
  useSettings.subscribe((s, prev) => {
    if (s.settings.hemisphere !== prev.settings.hemisphere) refreshClock(true);
  });
}

export function useGameClock(): GameClock {
  return useClockStore((s) => s.clock);
}
