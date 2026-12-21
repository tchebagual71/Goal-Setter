/**
 * Birthdays (pure): which day a birthday falls on in a given year, what is coming up, and the birthday
 * quest. A 29 February birthday is celebrated on 28 February in years without one.
 */
import type { DayKey, ItemId, VillagerDef, VillagerQuest } from '../../core/types';
import { daysBetween } from '../../core/time';
import { hashString } from '../../core/rng';

export type Birthday = VillagerDef['birthday'];

export const BIRTHDAY_TEMPLATE_ID = 'q_birthday';
export const BIRTHDAY_QUEST_TARGET = 2;
export const BIRTHDAY_QUEST_REWARD = { coins: 60, stars: 1 } as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** The day a birthday is celebrated in `year`. */
export function birthdayInYear(b: Birthday, year: number): DayKey {
  const day = b.month === 2 && b.day === 29 && !isLeapYear(year) ? 28 : b.day;
  return `${year}-${pad(b.month)}-${pad(day)}`;
}

function yearOf(day: DayKey): number {
  return Number(day.slice(0, 4));
}

export function isBirthdayOn(b: Birthday, day: DayKey): boolean {
  return birthdayInYear(b, yearOf(day)) === day;
}

/** The next time the birthday comes round, today included (`inDays` 0 = today). Works across the year end. */
export function nextBirthday(b: Birthday, today: DayKey): { day: DayKey; inDays: number } {
  const year = yearOf(today);
  let day = birthdayInYear(b, year);
  if (day < today) day = birthdayInYear(b, year + 1);
  return { day, inDays: daysBetween(today, day) };
}

export interface UpcomingBirthday {
  villagerId: string;
  day: DayKey;
  inDays: number;
}

/** Villagers ordered by how soon their birthday is (ties by id, so the order is stable). */
export function upcomingBirthdays(defs: readonly Pick<VillagerDef, 'id' | 'birthday'>[], today: DayKey, limit = defs.length): UpcomingBirthday[] {
  return defs
    .map((d) => ({ villagerId: d.id, ...nextBirthday(d.birthday, today) }))
    .sort((a, b) => a.inDays - b.inDays || (a.villagerId < b.villagerId ? -1 : 1))
    .slice(0, Math.max(0, limit));
}

/** "Jan 11" */
export function birthdayLabel(b: Birthday): string {
  return `${MONTHS[Math.max(0, Math.min(11, b.month - 1))]} ${b.day}`;
}

/** "Today", "Tomorrow", "In 12 days" */
export function inDaysLabel(inDays: number): string {
  if (inDays <= 0) return 'Today';
  if (inDays === 1) return 'Tomorrow';
  return `In ${inDays} days`;
}

export function isBirthdayQuest(q: Pick<VillagerQuest, 'templateId'>): boolean {
  return q.templateId === BIRTHDAY_TEMPLATE_ID;
}

/** The keepsake a villager gives after this year's party: a different one each year, spread across villagers. */
export function birthdayKeepsakeFor(villagerId: string, year: number, pool: readonly ItemId[]): ItemId | null {
  if (pool.length === 0) return null;
  return pool[Math.abs(hashString(`bday|${villagerId}`) + year) % pool.length];
}

/**
 * The quest a villager brings on their birthday. Like every bonus quest it wraps real tasks, is tracked from
 * the moment it exists and ends with its day; its reward always includes a keepsake.
 */
export function makeBirthdayQuest(def: Pick<VillagerDef, 'id' | 'name'>, day: DayKey, keepsake: ItemId | null): VillagerQuest {
  return {
    id: `vq_${def.id}_${day}_birthday`,
    templateId: BIRTHDAY_TEMPLATE_ID,
    villagerId: def.id,
    kind: 'completeCount',
    title: `${def.name}'s birthday wish: finish ${BIRTHDAY_QUEST_TARGET} tasks`,
    description: 'Any tasks of yours count, big or small. Then the party can start!',
    target: BIRTHDAY_QUEST_TARGET,
    progress: 0,
    params: {},
    reward: { coins: BIRTHDAY_QUEST_REWARD.coins, stars: BIRTHDAY_QUEST_REWARD.stars, xp: 0, items: keepsake ? [keepsake] : [] },
    offeredDay: day,
    expiresDay: day,
    status: 'active',
    countedCompletionIds: []
  };
}
