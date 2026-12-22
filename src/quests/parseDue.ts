/**
 * Typed dates: finds a date / time phrase at the end (or the start) of a task title.
 * "Call dentist tomorrow 3pm" → { title: "Call dentist", dueDate: tomorrow, dueTime: "15:00" }.
 *
 * Pure: "now" is injected. Deliberately conservative: a phrase is only taken when it has a clear date shape
 * and sits at an edge of the title, so "Read Friday Night Lights" or "Buy May flowers" are left alone.
 * The UI always shows the result as a removable chip before saving; nothing is applied silently.
 *
 * Understood (case-insensitive):
 * - today, tonight, tomorrow (tmrw)
 * - weekday names → the next such day after today ("Friday", "on Fri", "next Monday", "this Sat")
 * - "next week" (7 days), "in 3 days", "in 2 weeks", "in a week"
 * - "on the 14th" (the next 14th, today included)
 * - "Jan 5", "January 5th", "5 Jan", "Jan 5 2027" (the next such date), "2027-01-05"
 * - times: 3pm, 3 pm, 3:30pm, 15:00, "at 9:30", "at noon", "at midnight"; a time alone means today,
 *   or tomorrow when that time has already passed
 * - parts of the day after a date: "tomorrow morning" (9:00), "Friday afternoon" (14:00), "this evening" (18:00),
 *   "Saturday night" (20:00); a typed time wins ("Friday evening at 7:30" is 19:30)
 * - a bare H:MM as the very last word, right after a plain word ("Standup 10:30"): see `parseBareTime` for its limits
 * - date and time together in either order, with an optional "at": "tomorrow at 3pm", "3pm Friday"
 * - lead-in words are part of the phrase: on, by, due, for, at, this, next
 */
import { addDays, dayKeyOf, isValidDayKey, weekdayOf } from '../core/time';
import type { DayKey } from '../core/types';
import { toDueTime } from './dueTime';

export interface ParsedDue {
  /** The title with the phrase removed (never empty). */
  title: string;
  /** The words that were understood as a date, as typed (e.g. "tomorrow 3pm"). */
  phrase: string;
  dueDate: DayKey;
  /** "HH:MM" when a time was typed, else null. */
  dueTime: string | null;
}

const WEEKDAYS_FULL = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEKDAYS_ABBR: Record<string, number> = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, weds: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
const MONTHS_FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTHS_ABBR: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** A bare weekday right after one of these is a name, not a date ("Black Friday", "every Monday"). */
const WEEKDAY_STOP_BEFORE = new Set([
  'black', 'good', 'cyber', 'freaky', 'taco', 'super', 'ash', 'palm', 'easter', 'casual', 'every', 'each', 'last', 'bloody', 'fat', 'shrove',
  'maundy', 'holy', 'manic', 'blue', 'ruby', 'whit', 'pancake', 'giving', 'meatless', 'lazy', 'stormy', 'gloomy', 'any', 'no', 'a', 'the',
  'of', 'and', 'or', 'until', 'till', 'since', 'from', 'after', 'before', 'than', 'like', 'not', 'except'
]);
/** A bare today / tonight / tomorrow right after one of these is part of the sentence ("Edge of Tomorrow"). */
const RELATIVE_STOP_BEFORE = new Set(['of', 'after', 'before', 'about', 'until', 'till', 'than', 'from', 'like', 'not', 'and', 'or', 'the', 'a', 'no', 'since', 'except']);
/** A leading today / tonight / tomorrow followed by one of these is not a date ("Tomorrow Never Dies"). */
const RELATIVE_STOP_AFTER = new Set(['night', 'nite', 'morning', 'afternoon', 'evening', 'never', 'is', 'was', 'will', 'show', 'land', 'people', 'and', 'or', 's', 'we', 'i']);

/** Lead-in words left hanging in front of a phrase mean we misread it ("Call at Friday"). */
const DANGLING = new Set(['at', 'on', 'by', 'for', 'due', 'before', 'this', 'next', 'the', '@']);

/** Gentle default times for a part of the day. The chip shows the time, so it is easy to change. */
const DAY_PARTS: Record<string, string> = { morning: '09:00', afternoon: '14:00', evening: '18:00', night: '20:00' };

const MAX_PHRASE_TOKENS = 9;
const SEPARATOR_END = /[\s,;:\-–—@(]+$/;
const SEPARATOR_START = /^[\s,;:\-–—)]+/;

interface Token {
  /** Lowercased, trailing punctuation removed. */
  w: string;
  start: number;
  end: number;
  /** Ends with a separator such as ":" or "," or "-" (as typed). */
  sep: boolean;
}

interface DatePart {
  date: DayKey;
  len: number;
  /** How the date was written; weak shapes need company (a time or a lead-in word). */
  kind: 'relative' | 'weekday' | 'weekdayAbbr' | 'dom' | 'strong';
}
interface TimePart {
  time: string;
  len: number;
  /** `bare24` = H:MM without am/pm; `word` = noon / midnight; `clear` = has am/pm, or HH:MM with a 24h-only hour. */
  kind: 'clear' | 'bare24' | 'word';
}

function tokenize(input: string): Token[] {
  const out: Token[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    const raw = m[0];
    const stripped = raw.replace(/[,.;:!]+$/, '');
    out.push({ w: stripped.toLowerCase(), start: m.index, end: m.index + raw.length, sep: /[,;:]$/.test(raw) });
  }
  return out;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
function daysInMonth(year: number, month0: number): number {
  return new Date(year, month0 + 1, 0, 12).getDate();
}
function weekdayIndex(w: string): { wd: number; abbr: boolean } | null {
  const full = WEEKDAYS_FULL.indexOf(w);
  if (full >= 0) return { wd: full, abbr: false };
  return Object.hasOwn(WEEKDAYS_ABBR, w) ? { wd: WEEKDAYS_ABBR[w], abbr: true } : null;
}
function monthIndex(w: string): number {
  const full = MONTHS_FULL.indexOf(w);
  if (full >= 0) return full;
  return Object.hasOwn(MONTHS_ABBR, w) ? MONTHS_ABBR[w] : -1;
}
/** "5" or "5th" → 5 (1..31), else null. `ordinalOnly` demands the suffix. */
function dayNumber(w: string | undefined, ordinalOnly = false): number | null {
  if (!w) return null;
  const m = /^(\d{1,2})(st|nd|rd|th)?$/.exec(w);
  if (!m || (ordinalOnly && !m[2])) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 31 ? n : null;
}

/** The next `wd` strictly after `today`. */
function nextWeekday(today: DayKey, wd: number): DayKey {
  const diff = (wd - weekdayOf(today) + 7) % 7 || 7;
  return addDays(today, diff);
}

/** The next day-of-month `dom`, today included; skips months that are too short. */
function nextDayOfMonth(today: DayKey, dom: number): DayKey | null {
  const [y, m, d] = today.split('-').map(Number);
  for (let i = 0; i < 14; i++) {
    const total = y * 12 + (m - 1) + i;
    const ny = Math.floor(total / 12);
    const nm0 = total % 12;
    if (dom > daysInMonth(ny, nm0)) continue;
    if (i === 0 && dom < d) continue;
    return `${ny}-${pad(nm0 + 1)}-${pad(dom)}`;
  }
  return null;
}

/** The next month/day on or after today (or exactly `year` when given). */
function monthDay(today: DayKey, month0: number, day: number, year: number | null): DayKey | null {
  const ty = Number(today.slice(0, 4));
  for (const y of year !== null ? [year] : [ty, ty + 1, ty + 2, ty + 3, ty + 4]) {
    if (day > daysInMonth(y, month0)) continue;
    const key = `${y}-${pad(month0 + 1)}-${pad(day)}`;
    if (year !== null || key >= today) return key;
  }
  return null;
}

function yearNumber(w: string | undefined, today: DayKey): number | null {
  if (!w || !/^\d{4}$/.test(w)) return null;
  const y = Number(w);
  const ty = Number(today.slice(0, 4));
  return y >= ty && y <= ty + 20 ? y : null;
}

function parseDate(t: string[], i: number, today: DayKey): DatePart | null {
  const w = t[i];
  if (w === undefined) return null;
  if (w === 'today' || w === 'tonight') return { date: today, len: 1, kind: 'relative' };
  if (w === 'tomorrow' || w === 'tmrw') return { date: addDays(today, 1), len: 1, kind: 'relative' };

  if (w === 'next' && t[i + 1] === 'week') return { date: addDays(today, 7), len: 2, kind: 'strong' };
  // "this evening": the day is the word "this", the part is read by the caller.
  if (w === 'this' && (t[i + 1] ?? '') !== 'night' && Object.hasOwn(DAY_PARTS, t[i + 1] ?? '')) return { date: today, len: 1, kind: 'relative' };
  if (w === 'next' || w === 'this') {
    const wd = weekdayIndex(t[i + 1] ?? '');
    return wd ? { date: nextWeekday(today, wd.wd), len: 2, kind: 'strong' } : null;
  }
  if (w === 'in') {
    const raw = t[i + 1] ?? '';
    const n = /^\d{1,3}$/.test(raw) ? Number(raw) : (NUMBER_WORDS[raw] ?? 0);
    const unit = t[i + 2] ?? '';
    if (n < 1) return null;
    if ((unit === 'day' || unit === 'days') && n <= 365) return { date: addDays(today, n), len: 3, kind: 'strong' };
    if ((unit === 'week' || unit === 'weeks') && n <= 52) return { date: addDays(today, n * 7), len: 3, kind: 'strong' };
    return null;
  }
  // "the 14th" / "14th": only meaningful after on / by / due (checked by the caller through `kind`).
  if (w === 'the') {
    const dom = dayNumber(t[i + 1], true);
    const date = dom ? nextDayOfMonth(today, dom) : null;
    return date ? { date, len: 2, kind: 'dom' } : null;
  }
  const wd = weekdayIndex(w);
  if (wd) return { date: nextWeekday(today, wd.wd), len: 1, kind: wd.abbr ? 'weekdayAbbr' : 'weekday' };

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w);
  if (iso) return isValidDayKey(w) && w >= today ? { date: w, len: 1, kind: 'strong' } : null;

  // "Jan 5", "January 5th", "Jan 5 2027"
  const mon = monthIndex(w);
  if (mon >= 0) {
    const day = dayNumber(t[i + 1]);
    if (!day) return null;
    const year = yearNumber(t[i + 2], today);
    const date = monthDay(today, mon, day, year);
    return date ? { date, len: year !== null ? 3 : 2, kind: 'strong' } : null;
  }
  // "5 Jan", "5th January 2027"
  const day = dayNumber(w);
  if (day) {
    const mon2 = monthIndex(t[i + 1] ?? '');
    if (mon2 < 0) {
      // "on 14th": an ordinal by itself, the next such day of the month.
      const dom = dayNumber(w, true);
      const date = dom ? nextDayOfMonth(today, dom) : null;
      return date ? { date, len: 1, kind: 'dom' } : null;
    }
    const year = yearNumber(t[i + 2], today);
    const date = monthDay(today, mon2, day, year);
    return date ? { date, len: year !== null ? 3 : 2, kind: 'strong' } : null;
  }
  return null;
}

function to24(hour12: number, ampm: string): number | null {
  if (hour12 < 1 || hour12 > 12) return null;
  const pm = ampm.startsWith('p');
  return (hour12 % 12) + (pm ? 12 : 0);
}

function parseTime(t: string[], i: number): TimePart | null {
  const w = t[i];
  if (w === undefined) return null;
  if (w === 'noon' || w === 'midday') return { time: '12:00', len: 1, kind: 'word' };
  if (w === 'midnight') return { time: '00:00', len: 1, kind: 'word' };

  // 3pm, 3:30pm, 3p.m. is not supported on purpose (dots end sentences).
  const joined = /^(\d{1,2})(?::([0-5]\d))?(am|pm)$/.exec(w);
  if (joined) {
    const h = to24(Number(joined[1]), joined[3]);
    return h === null ? null : { time: toDueTime(h, Number(joined[2] ?? 0)), len: 1, kind: 'clear' };
  }
  const plain = /^(\d{1,2})(?::([0-5]\d))?$/.exec(w);
  if (!plain) return null;
  const next = t[i + 1];
  if (next === 'am' || next === 'pm') {
    const h = to24(Number(plain[1]), next);
    return h === null ? null : { time: toDueTime(h, Number(plain[2] ?? 0)), len: 2, kind: 'clear' };
  }
  // H:MM without am/pm. A bare number ("at 3") is never a time: too easy to get wrong.
  if (plain[2] === undefined) return null;
  const h = Number(plain[1]);
  if (h > 23) return null;
  // Alone, only an unmistakable 24h time on a five-minute mark counts ("15:00", "09:30"), so "Luke 15:11" or
  // "Romans 12:21" stay titles. With a date or "at" next to it any H:MM is fine.
  const only24 = h >= 13 || (plain[1].length === 2 && plain[1][0] === '0');
  return { time: toDueTime(h, Number(plain[2])), len: 1, kind: only24 && Number(plain[2]) % 5 === 0 ? 'clear' : 'bare24' };
}

interface PhraseResult {
  date: DayKey | null;
  time: string | null;
  /** The phrase is a lone today / tonight / tomorrow / full weekday name: only trusted in the right surroundings. */
  bare: 'relative' | 'weekday' | null;
  /** The part of the day that follows a date ("morning"), when there is one. */
  part?: string;
}

const DATE_LEADS = new Set(['on', 'by', 'for', 'before']);
const TIME_LEADS = new Set(['at', 'by', '@', 'before']);

/**
 * The shapes that need company to be believed:
 * - an abbreviated weekday ("fri") needs a lead-in or a time; "the 14th" / "14th" needs on / by / due before it
 * - noon / midnight and H:MM without am/pm need a date or a lead-in ("at 9:30", "tomorrow noon")
 */
function combine(date: DatePart | null, time: TimePart | null, dateLead: boolean, timeLead: boolean): PhraseResult | null {
  if (!date && !time) return null;
  if (date) {
    if (date.kind === 'dom' && !dateLead) return null;
    if (date.kind === 'weekdayAbbr' && !time && !dateLead) return null;
  }
  if (time && time.kind !== 'clear' && !date && !timeLead) return null;
  const bare = date && !time && !dateLead && (date.kind === 'relative' || date.kind === 'weekday') ? date.kind : null;
  return { date: date ? date.date : null, time: time ? time.time : null, bare };
}

/** "07:30" → "19:30"; times from noon on are left as they are. Midnight stays midnight. */
function toAfternoon(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return h >= 1 && h < 12 ? toDueTime(h + 12, m) : time;
}

/** Parses `t` as one complete date/time phrase (every token must be used). */
function parsePhrase(t: string[], today: DayKey): PhraseResult | null {
  // Lead-in words: "due", "on", "by", "for", "at", also "due on" / "due by" / "due at".
  let i = 0;
  const due = t[0] === 'due';
  if (due) i++;
  let leadWord: string | null = null;
  if (t[i] !== undefined && (DATE_LEADS.has(t[i]) || TIME_LEADS.has(t[i]))) leadWord = t[i++];
  if (i >= t.length) return null;
  // A lead-in must fit what follows it: "at Friday" / "on 3pm" are not phrases we trust.
  const dateLead = leadWord ? DATE_LEADS.has(leadWord) : due;
  const timeLead = leadWord ? TIME_LEADS.has(leadWord) : due;

  // DATE [at|@] [TIME]
  const d1 = parseDate(t, i, today);
  if (d1 && (!leadWord || dateLead)) {
    let j = i + d1.len;
    if (j === t.length) return combine(d1, null, dateLead, false);
    // DATE [in the] morning / afternoon / evening / night
    const p = t[j] === 'in' && t[j + 1] === 'the' ? j + 2 : j;
    const part = t[p] !== undefined && Object.hasOwn(DAY_PARTS, t[p]) ? t[p] : null;
    if (part) {
      j = p + 1;
      if (j === t.length) {
        const r = combine(d1, { time: DAY_PARTS[part], len: 1, kind: 'word' }, dateLead, false);
        const bare = !dateLead && (d1.kind === 'relative' || d1.kind === 'weekday') ? d1.kind : null;
        return r && { ...r, bare, part };
      }
    }
    if (t[j] === 'at' || t[j] === '@') j++;
    const tm = parseTime(t, j);
    // "Friday evening at 7:30" can only mean the second half of the day.
    if (tm && part && part !== 'morning' && !/m$/.test(t[t.length - 1])) tm.time = toAfternoon(tm.time);
    if (tm && j + tm.len === t.length) return combine(d1, tm, dateLead, false);
  }
  // TIME [on] [DATE]
  const t1 = parseTime(t, i);
  if (t1 && (!leadWord || timeLead)) {
    let j = i + t1.len;
    if (j === t.length) return combine(null, t1, false, timeLead);
    const on = t[j] === 'on';
    if (on) j++;
    const d2 = parseDate(t, j, today);
    if (d2 && j + d2.len === t.length) return combine(d2, t1, on, timeLead);
  }
  return null;
}

function finish(input: string, phraseStart: number, phraseEnd: number, r: PhraseResult, nowMs: number): ParsedDue | null {
  const before = input.slice(0, phraseStart).replace(SEPARATOR_END, '');
  const after = input.slice(phraseEnd).replace(SEPARATOR_START, '');
  const title = `${before} ${after}`.replace(/\s+/g, ' ').trim();
  if (!/[\p{L}\p{N}]/u.test(title)) return null;
  const today = dayKeyOf(nowMs);
  // What is left has to be a title of its own, not more date words ("tomorrow 3pm", "on Friday").
  const rest = tokenize(title).map((t) => t.w);
  if (rest.every((w) => DANGLING.has(w)) || parsePhrase(rest, today)) return null;
  let dueDate = r.date;
  if (!dueDate) {
    // A time alone: today, or tomorrow if that time has already gone by.
    const d = new Date(nowMs);
    const nowMin = d.getHours() * 60 + d.getMinutes();
    const [h, m] = (r.time ?? '00:00').split(':').map(Number);
    dueDate = h * 60 + m > nowMin ? today : addDays(today, 1);
  }
  const phrase = input.slice(phraseStart, phraseEnd).replace(/[,.;:!]+$/, '').trim();
  return { title, phrase, dueDate, dueTime: r.time };
}

/** Words before "10:30" that make it a verse, a ratio, a score, a duration or part of a sentence instead of a time. */
const BARE_TIME_STOP_BEFORE = new Set(
  (
    'genesis gen exodus ex leviticus lev numbers num deuteronomy deut joshua josh judges ruth samuel sam kings chronicles chron ezra nehemiah neh ' +
    'esther job psalm psalms ps proverbs prov ecclesiastes eccl song songs solomon isaiah isa jeremiah jer lamentations lam ezekiel ezek daniel dan ' +
    'hosea joel amos obadiah jonah micah nahum habakkuk zephaniah haggai zechariah zech malachi mal matthew matt mark luke john acts romans rom ' +
    'corinthians cor galatians gal ephesians eph philippians phil colossians col thessalonians thess timothy tim titus philemon hebrews heb james ' +
    'peter pet jude revelation revelations rev quran koran surah sura gita ' +
    'chapter ch verse version v ver ratio scale mix aspect score odds vs versus page pages section act scene ' +
    'pace mile miles lap laps split splits timer time duration length track ' +
    // An evening guess would be needed for these, and there is no am / pm to go by.
    'dinner supper movie movies film cinema theatre theater concert gig party drinks pub club bar bedtime bed night evening tonight ' +
    'in under over to of for per and or is was than after until till before from since about around not a an the no with'
  ).split(' ')
);
/** A title that starts like this is about a text, so "9:15" at the end is a passage. */
const READING_VERBS = new Set(['read', 'reread', 'memorize', 'memorise', 'recite']);

/**
 * "Standup 10:30": a bare H:MM as the very last word, right after a plain word. Kept narrow on purpose, because
 * verses, ratios and scores look the same: only 8:00 to 12:45, only on a quarter hour, never after a word from
 * BARE_TIME_STOP_BEFORE, never in a "Read …" title, and not when the title names a day elsewhere.
 */
function parseBareTime(words: string[]): string | null {
  const n = words.length;
  const m = /^(\d{1,2}):(00|15|30|45)$/.exec(words[n - 1]);
  const prev = (words[n - 2] ?? '').replace(/['’]s$/, '');
  if (!m || !/^\p{L}{2,}$/u.test(prev)) return null;
  const h = Number(m[1]);
  if (h < 8 || h > 12) return null;
  if (BARE_TIME_STOP_BEFORE.has(prev) || READING_VERBS.has(words[0])) return null;
  if (words.some((w) => weekdayIndex(w)?.abbr === false || w === 'today' || w === 'tomorrow' || w === 'tmrw')) return null;
  return toDueTime(h, Number(m[2]));
}

/**
 * Looks for a date / time phrase at the end of `input`, then at the start.
 * Returns null when nothing clear is found or when removing the phrase would leave no title.
 */
export function parseDuePhrase(input: string, nowMs: number): ParsedDue | null {
  const tokens = tokenize(input);
  const n = tokens.length;
  if (n < 2) return null;
  const today = dayKeyOf(nowMs);
  const words = tokens.map((t) => t.w);
  const maxLen = Math.min(MAX_PHRASE_TOKENS, n - 1);

  // Trailing: the longest run of final words that reads as one phrase.
  for (let k = maxLen; k >= 1; k--) {
    const from = n - k;
    const r = parsePhrase(words.slice(from), today);
    if (!r) continue;
    const prev = words[from - 1].replace(/^[("'“‘]+|[)"'”’]+$/g, '');
    if (r.bare === 'weekday' && WEEKDAY_STOP_BEFORE.has(prev)) continue;
    if (r.bare === 'relative' && RELATIVE_STOP_BEFORE.has(prev)) continue;
    if (DANGLING.has(prev)) continue;
    const res = finish(input, tokens[from].start, tokens[n - 1].end, r, nowMs);
    if (res) return res;
  }

  // Leading: stricter, because titles often start with a name ("Friday Night Lights tickets").
  for (let k = maxLen; k >= 1; k--) {
    const r = parsePhrase(words.slice(0, k), today);
    if (!r) continue;
    const last = tokens[k - 1];
    const next = words[k];
    const separated = last.sep || next === '-' || next === '–' || next === '—';
    if (r.bare === 'weekday' && !separated) continue;
    // "Sunday morning run" and "Tomorrow night party" are names; "Tomorrow morning call dentist" is a date.
    if (r.part && !separated && (r.part === 'night' || words[0] === 'this')) continue;
    if (r.bare === 'relative' && !separated && RELATIVE_STOP_AFTER.has(next.replace(/^['’]/, ''))) continue;
    const res = finish(input, tokens[0].start, last.end, r, nowMs);
    if (res) return res;
  }

  const time = parseBareTime(words);
  return time ? finish(input, tokens[n - 1].start, tokens[n - 1].end, { date: null, time, bare: null }, nowMs) : null;
}
