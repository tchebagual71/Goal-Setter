/** Game clock access: `getClock()` (fresh) and `useGameClock()` (re-renders at most every 30 s). */
import { create } from 'zustand';
import { isAppActive, onAppPause, onAppResume } from '../core/platform';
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
    // Ticks only while the app is on screen; coming back catches up at once.
    let timer: ReturnType<typeof setInterval> | undefined;
    const run = () => {
      clearInterval(timer);
      timer = setInterval(() => refreshClock(), 5_000);
    };
    if (isAppActive()) run();
    onAppPause(() => {
      clearInterval(timer);
      timer = undefined;
    });
    onAppResume(() => {
      refreshClock(true);
      run();
    });
    window.addEventListener('focus', () => refreshClock());
  }
  useSettings.subscribe((s, prev) => {
    if (s.settings.hemisphere !== prev.settings.hemisphere) refreshClock(true);
  });
}

export function useGameClock(): GameClock {
  return useClockStore((s) => s.clock);
}
