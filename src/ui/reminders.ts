/**
 * Reminders without a backend.
 *
 * - App icon badge: the number of Today quests still open (Badging API, where the browser has it).
 * - Opt-in notifications: when a quest's due time arrives, and one "good morning" when the game comes to
 *   the front in the morning with things waiting.
 *
 * The honest limit: this code only runs while the game is open, or in the background and not yet put to sleep
 * by the phone. Once the app is fully closed nothing can be sent. Settings says so in the same words.
 */
import { isAppActive, notificationPermission, onAppPause, onAppResume, onNotificationOpen, setAppBadge, showAppNotification } from '../core/platform';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import { now, todayKey } from '../core/time';
import type { DayKey, Task } from '../core/types';
import { useUI } from '../core/ui-store';
import { availableUnlocks } from '../progression';
import { selectTodayTasks, useQuests } from '../quests';
import { claimableQuestCount } from '../villagers';
import { rememberNotified, useComfort } from './comfort';
import { pluralize } from './hooks';

/** A due time still counts as "arriving" this long after the minute itself (timers are slow in the background). */
export const DUE_WINDOW_MIN = 60;
const TICK_MS = 20_000;
const MORNING_FROM = 5;
const MORNING_TO = 12;

/* ---------------- pure helpers ---------------- */

/** Minutes after midnight for "HH:MM" (24 h); null for anything else. */
export function dueMinutes(time: unknown): number | null {
  if (typeof time !== 'string') return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** "15:00" → "3:00 pm". */
export function friendlyTime(time: string): string {
  const mins = dueMinutes(time);
  if (mins === null) return time;
  const h = Math.floor(mins / 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(mins % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export interface DueReminder {
  /** `<taskId>@<day>T<HH:MM>`: one reminder per task, day and time (editing the time allows a new one). */
  key: string;
  taskId: string;
  title: string;
  dueTime: string;
}

export function reminderKey(task: Pick<Task, 'id' | 'dueTime'>, day: DayKey): string {
  return `${task.id}@${day}T${task.dueTime ?? ''}`;
}

/**
 * Open tasks due today whose time has arrived (within the last `windowMin` minutes) and were not announced yet.
 * A task without a date or without a time never reminds; neither does one from another day.
 */
export function dueReminders(tasks: readonly Task[], today: DayKey, minutesNow: number, notified: readonly string[], windowMin = DUE_WINDOW_MIN): DueReminder[] {
  const seen = new Set(notified);
  const out: DueReminder[] = [];
  for (const t of tasks) {
    if (t.status !== 'open' || t.dueDate !== today) continue;
    const mins = dueMinutes(t.dueTime);
    if (mins === null || minutesNow < mins || minutesNow >= mins + windowMin) continue;
    const key = reminderKey(t, today);
    if (!seen.has(key)) out.push({ key, taskId: t.id, title: t.title, dueTime: t.dueTime as string });
  }
  return out.sort((a, b) => a.dueTime.localeCompare(b.dueTime));
}

/** Kind, optional-sounding wording for one or several quests reaching their time. */
export function dueMessage(list: readonly DueReminder[]): { title: string; body: string } {
  if (list.length === 1) {
    const r = list[0]!;
    return { title: `It's ${friendlyTime(r.dueTime)}`, body: `“${r.title}” is ready whenever you are.` };
  }
  const names = list
    .slice(0, 2)
    .map((r) => `“${r.title}”`)
    .join(', ');
  const rest = list.length > 2 ? ` and ${list.length - 2} more` : '';
  return { title: `${list.length} quests reached their time`, body: `${names}${rest}. Pick one up whenever you like.` };
}

/** The once-a-morning note; null when nothing is waiting (then there is nothing to say). */
export function morningMessage(todayCount: number, claimCount: number): { title: string; body: string } | null {
  const parts: string[] = [];
  if (todayCount > 0) parts.push(`${pluralize(todayCount, 'quest')} on Today`);
  if (claimCount > 0) parts.push(`${pluralize(claimCount, 'reward')} ready to claim`);
  if (parts.length === 0) return null;
  return { title: 'Good morning from Tidy Isles', body: `${parts.join(' and ')}. No rush, your island is glad to see you.` };
}

export function isMorning(hour: number): boolean {
  return hour >= MORNING_FROM && hour < MORNING_TO;
}

/* ---------------- runtime ---------------- */

function minutesNow(): number {
  const d = new Date(now());
  return d.getHours() * 60 + d.getMinutes();
}

function remindersOn(): boolean {
  return useComfort.getState().notifications && notificationPermission() === 'granted';
}

function openQuestLog(): void {
  if (!getSettings().onboarded) return;
  if (useUI.getState().panel !== 'questLog') useUI.getState().openPanel('questLog');
}

/** Today's open count on the app icon (cleared at zero). */
export function syncBadge(): void {
  setAppBadge(selectTodayTasks(useQuests.getState(), todayKey()).length);
}

/** Announce quests whose time has come. While the game is on screen a toast is enough; otherwise a notification. */
export function checkDueTimes(): void {
  if (!remindersOn() || !getSettings().onboarded) return;
  const today = todayKey();
  const list = dueReminders(useQuests.getState().tasks, today, minutesNow(), useComfort.getState().notifiedDue);
  if (list.length === 0) return;
  rememberNotified(
    list.map((r) => r.key),
    today
  );
  const msg = dueMessage(list);
  if (isAppActive()) {
    useUI.getState().toast({ text: `${msg.title}. ${msg.body}`, tone: 'info', notice: true, ttlMs: 9000, action: { label: 'Open', run: openQuestLog } });
  } else {
    void showAppNotification({ ...msg, tag: 'tidy-due' });
  }
}

/**
 * A task added or edited with a time that has already passed is not "arriving": mark it as announced so the
 * player is not pinged about something they typed a second ago.
 */
function quietIfAlreadyDue(task: Task): void {
  const today = todayKey();
  const hit = dueReminders([task], today, minutesNow(), useComfort.getState().notifiedDue);
  if (hit.length > 0) rememberNotified([hit[0]!.key], today);
}

/** One gentle note when the game comes to the front in the morning and something is waiting. Once a day. */
export function checkMorning(): void {
  if (!remindersOn() || !getSettings().onboarded) return;
  if (!isAppActive()) return;
  const today = todayKey();
  if (useComfort.getState().morningNotifiedDay === today) return;
  if (!isMorning(new Date(now()).getHours())) return;
  const msg = morningMessage(selectTodayTasks(useQuests.getState(), today).length, availableUnlocks().length + claimableQuestCount());
  if (!msg) return;
  useComfort.getState().setComfort({ morningNotifiedDay: today });
  void showAppNotification({ ...msg, tag: 'tidy-morning' });
}

let offs: (() => void)[] = [];

/** Start badge syncing and the reminder clock (idempotent). Returns nothing; stop with `stopReminders`. */
export function startReminders(): void {
  if (offs.length > 0) return;
  let queued = false;
  const queueBadge = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      syncBadge();
    });
  };
  const wake = () => {
    syncBadge();
    checkDueTimes();
    checkMorning();
  };
  offs.push(
    useQuests.subscribe((s, prev) => {
      if (s.tasks !== prev.tasks) queueBadge();
    }),
    bus.on('task:added', ({ task }) => quietIfAlreadyDue(task)),
    bus.on('task:updated', ({ task }) => quietIfAlreadyDue(task)),
    bus.on('day:changed', wake),
    bus.on('save:loaded', wake),
    bus.on('save:imported', wake),
    bus.on('save:reset', wake),
    onNotificationOpen(openQuestLog),
    onAppResume(wake),
    onAppPause(checkDueTimes)
  );
  // The clock ticks only while there is someone to remind: with notifications off nothing wakes the phone.
  let timer: ReturnType<typeof setInterval> | undefined;
  const syncClock = () => {
    const want = useComfort.getState().notifications;
    if (want && timer === undefined) timer = setInterval(checkDueTimes, TICK_MS);
    else if (!want && timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  };
  syncClock();
  offs.push(useComfort.subscribe(syncClock), () => {
    clearInterval(timer);
    timer = undefined;
  });
}

export function stopReminders(): void {
  for (const off of offs) off();
  offs = [];
}
