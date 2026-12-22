/**
 * Real-time clock utilities: local day keys, seasons, day/night. OWNER: lead (src/core).
 * Everything that needs "now" must call `now()` so tests and the debug panel can override time.
 */
import { isAppActive, onAppPause, onAppResume } from './platform';
import type { DayKey, GameClock, Season } from './types';

let offsetMs = 0;
let frozenAt: number | null = null;

/** Current time in ms, honoring the debug/test override. */
export function now(): number {
  return frozenAt ?? Date.now() + offsetMs;
}

/** Test/debug: freeze time at a given epoch ms (null to unfreeze). */
export function setFrozenTime(ms: number | null): void {
  frozenAt = ms;
}
/** Debug: shift time by an offset (ms). */
export function setTimeOffset(ms: number): void {
  offsetMs = ms;
}

export function dayKeyOf(ms: number): DayKey {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function todayKey(): DayKey {
  return dayKeyOf(now());
}

/** Parse a day key to local-midnight ms. */
export function dayKeyToMs(key: DayKey): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

/** Add N days to a day key (DST-safe). */
export function addDays(key: DayKey, n: number): DayKey {
  const [y, m, d] = key.split('-').map(Number);
  return dayKeyOf(new Date(y, m - 1, d + n, 12).getTime());
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: DayKey, b: DayKey): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

export function weekdayOf(key: DayKey): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getDay();
}

export function isValidDayKey(key: unknown): key is DayKey {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function seasonOf(ms: number, hemisphere: 'north' | 'south' = 'north'): Season {
  const month = new Date(ms).getMonth(); // 0..11
  const north: Season[] = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
  const s = north[month];
  if (hemisphere === 'north') return s;
  return ({ winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' } as const)[s];
}

/** Build the game clock for a moment. */
export function clockAt(ms: number, hemisphere: 'north' | 'south' = 'north'): GameClock {
  const d = new Date(ms);
  const hour = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  // Smooth daylight curve: 0 at ~1am, 1 at ~1pm.
  const daylight = Math.max(0, Math.min(1, 0.5 - 0.5 * Math.cos(((hour - 1) / 24) * Math.PI * 2)));
  const phase: GameClock['phase'] = hour >= 5 && hour < 7.5 ? 'dawn' : hour >= 7.5 && hour < 17.5 ? 'day' : hour >= 17.5 && hour < 20 ? 'dusk' : 'night';
  return { hour, dayKey: dayKeyOf(ms), season: seasonOf(ms, hemisphere), daylight, phase };
}

let dayWatcher: ReturnType<typeof setInterval> | null = null;
let dayWatcherStarted = false;
/**
 * Emits `day:changed` via the provided callback when the local day rolls over: checked every 30 s while the game is
 * on screen, and the moment it comes back. Nothing ticks while it is hidden.
 */
export function startDayWatcher(onChange: (dayKey: DayKey) => void): void {
  if (dayWatcherStarted || typeof window === 'undefined') return;
  dayWatcherStarted = true;
  let last = todayKey();
  const check = () => {
    const k = todayKey();
    if (k !== last) {
      last = k;
      onChange(k);
    }
  };
  const sync = () => {
    const visible = isAppActive();
    if (visible) check();
    if (visible && !dayWatcher) dayWatcher = setInterval(check, 30_000);
    else if (!visible && dayWatcher) {
      clearInterval(dayWatcher);
      dayWatcher = null;
    }
  };
  sync();
  window.addEventListener('focus', check);
  onAppPause(sync);
  onAppResume(sync);
}

export function timeOfDayContext(hour: number): 'morning' | 'afternoon' | 'evening' | 'night' {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

/** Human friendly relative due label: "Today", "Tomorrow", "In 3 days", "2 days ago", or a date. */
export function relativeDayLabel(key: DayKey, today: DayKey = todayKey()): string {
  const diff = daysBetween(today, key);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return `In ${diff} days`;
  if (diff < -1 && diff > -7) return `${-diff} days ago`;
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
