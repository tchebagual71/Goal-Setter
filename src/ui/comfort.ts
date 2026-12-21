/**
 * Persisted slice `comfort`: how the player likes to hold the game and be reminded, plus the small
 * once-a-day memories behind the welcome-back card, reminders and the backup nudge.
 *
 * Nothing in here is ever used against the player: these are "already shown" markers, never scores.
 */
import { create } from 'zustand';
import { markDirty, registerSlice } from '../core/save';
import { isValidDayKey } from '../core/time';
import type { DayKey } from '../core/types';

export interface ComfortPrefs {
  /** Mirror the controls: joystick and zoom on the right, action / quests / + on the left. */
  leftHanded: boolean;
  /** The player switched reminders on in Settings (the browser permission is tracked by the browser). */
  notifications: boolean;
  /** Last local day the game was opened (null on saves from before this existed). */
  lastOpenDay: DayKey | null;
  /** Day a welcome-back card is owed for (the first open of that day). */
  welcomeFor: DayKey | null;
  /** Day whose welcome-back card has been seen and put away. */
  welcomeSeen: DayKey | null;
  /** Day the "good morning" notification was shown. */
  morningNotifiedDay: DayKey | null;
  /** Due-time reminders already delivered: `<taskId>@<day>T<HH:MM>` (only today's are kept). */
  notifiedDue: string[];
  /** Days played (with real content in the save) since the last export or backup nudge. */
  playDaysSinceBackup: number;
  /** When the save was last exported from Settings (epoch ms), or null. */
  lastExportAt: number | null;
}

/** A backup nudge is offered after this many days of play without an export, never more often. */
export const BACKUP_NUDGE_DAYS = 14;
const MAX_NOTIFIED = 200;

export const DEFAULT_COMFORT: ComfortPrefs = {
  leftHanded: false,
  notifications: false,
  lastOpenDay: null,
  welcomeFor: null,
  welcomeSeen: null,
  morningNotifiedDay: null,
  notifiedDue: [],
  playDaysSinceBackup: 0,
  lastExportAt: null
};

interface ComfortStore extends ComfortPrefs {
  setComfort: (patch: Partial<ComfortPrefs>) => void;
}

export const useComfort = create<ComfortStore>((set) => ({
  ...DEFAULT_COMFORT,
  notifiedDue: [],
  setComfort: (patch) => set(patch)
}));

const KEYS = Object.keys(DEFAULT_COMFORT) as (keyof ComfortPrefs)[];

function pick(s: ComfortPrefs): ComfortPrefs {
  return {
    leftHanded: s.leftHanded,
    notifications: s.notifications,
    lastOpenDay: s.lastOpenDay,
    welcomeFor: s.welcomeFor,
    welcomeSeen: s.welcomeSeen,
    morningNotifiedDay: s.morningNotifiedDay,
    notifiedDue: s.notifiedDue,
    playDaysSinceBackup: s.playDaysSinceBackup,
    lastExportAt: s.lastExportAt
  };
}

/** Merge unknown persisted data onto defaults, dropping anything malformed. */
export function sanitizeComfort(data: unknown): ComfortPrefs {
  const out: ComfortPrefs = { ...DEFAULT_COMFORT, notifiedDue: [] };
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
  const d = data as Record<string, unknown>;
  if (typeof d.leftHanded === 'boolean') out.leftHanded = d.leftHanded;
  if (typeof d.notifications === 'boolean') out.notifications = d.notifications;
  if (isValidDayKey(d.lastOpenDay)) out.lastOpenDay = d.lastOpenDay;
  if (isValidDayKey(d.welcomeFor)) out.welcomeFor = d.welcomeFor;
  if (isValidDayKey(d.welcomeSeen)) out.welcomeSeen = d.welcomeSeen;
  if (isValidDayKey(d.morningNotifiedDay)) out.morningNotifiedDay = d.morningNotifiedDay;
  if (Array.isArray(d.notifiedDue)) out.notifiedDue = d.notifiedDue.filter((x): x is string => typeof x === 'string').slice(-MAX_NOTIFIED);
  if (typeof d.playDaysSinceBackup === 'number' && Number.isFinite(d.playDaysSinceBackup)) {
    out.playDaysSinceBackup = Math.max(0, Math.min(100_000, Math.floor(d.playDaysSinceBackup)));
  }
  if (typeof d.lastExportAt === 'number' && Number.isFinite(d.lastExportAt) && d.lastExportAt > 0) out.lastExportAt = d.lastExportAt;
  return out;
}

registerSlice<ComfortPrefs>({
  key: 'comfort',
  version: 1,
  serialize: () => pick(useComfort.getState()),
  hydrate: (data) => useComfort.setState(sanitizeComfort(data)),
  reset: () => useComfort.setState({ ...DEFAULT_COMFORT, notifiedDue: [] }),
  validate: (d) => !!d && typeof d === 'object'
});
useComfort.subscribe((s, prev) => {
  if (KEYS.some((k) => s[k] !== prev[k])) markDirty();
});

/** Remember delivered due-time reminders, keeping only today's (older keys can never match again). */
export function rememberNotified(keys: readonly string[], today: DayKey): void {
  if (keys.length === 0) return;
  const st = useComfort.getState();
  const kept = st.notifiedDue.filter((k) => k.includes(`@${today}T`));
  const next = [...new Set([...kept, ...keys])].slice(-MAX_NOTIFIED);
  st.setComfort({ notifiedDue: next });
}

/** The player exported a backup: the nudge counter starts over. */
export function noteExported(at: number): void {
  useComfort.getState().setComfort({ lastExportAt: at, playDaysSinceBackup: 0 });
}
