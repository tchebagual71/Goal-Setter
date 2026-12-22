/** Small shared hooks & helpers for the UI module. */
import { useSyncExternalStore } from 'react';
import { bus } from '../core/events';
import { todayKey } from '../core/time';
import type { TaskCategory, TaskSize } from '../core/types';

export const CATEGORY_LABEL: Record<TaskCategory, string> = {
  home: 'Home',
  work: 'Work',
  health: 'Health',
  learning: 'Learning',
  social: 'Social',
  errands: 'Errands',
  creative: 'Creative',
  'self-care': 'Self-care',
  other: 'Other'
};

export const SIZE_LABEL: Record<TaskSize, string> = { S: 'Small', M: 'Medium', L: 'Large' };

export const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function subscribeDay(cb: () => void): () => void {
  const offDay = bus.on('day:changed', cb);
  const offLoad = bus.on('save:loaded', cb);
  return () => {
    offDay();
    offLoad();
  };
}

/** Current local day key; re-renders when the day rolls over. */
export function useToday(): string {
  return useSyncExternalStore(subscribeDay, todayKey, todayKey);
}

/** Format a fractional hour (0..24) as a friendly clock string. */
export function formatHour(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
