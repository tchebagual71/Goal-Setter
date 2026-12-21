/**
 * Dialogue line selection and token filling (pure; content is injected so tests can use fixtures).
 */
import type { CompletionRecord, DialogueContext, DialogueLine, Personality, VillagerDef, VillagerId } from '../../core/types';
import type { Rng } from '../../core/rng';
import { dayKeyOf } from '../../core/time';
import { isBirthdayOn } from './birthdays';
import { FALLBACK_LINES } from './fallbackLines';

export type Tokens = Record<string, string>;

/** Replace {token} occurrences; unknown tokens are left as-is. */
export function fill(text: string, tokens: Tokens): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => tokens[k] ?? m);
}

/** Token names used in a text. */
export function tokensIn(text: string): string[] {
  const out: string[] = [];
  const re = /\{(\w+)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(m[1]);
  return out;
}

export interface LineSource {
  /** All dialogue lines (content pack). */
  lines: readonly DialogueLine[];
}

/** Candidate lines for a villager + context with selection weights (own 4, personality 2, generic 1). */
export function candidates(
  source: LineSource,
  context: DialogueContext,
  personality: Personality,
  villagerId: VillagerId
): { line: DialogueLine; weight: number }[] {
  const out: { line: DialogueLine; weight: number }[] = [];
  for (const l of source.lines) {
    if (l.context !== context) continue;
    if (l.villagerId) {
      if (l.villagerId === villagerId) out.push({ line: l, weight: 4 });
    } else if (l.personality) {
      if (l.personality === personality) out.push({ line: l, weight: 2 });
    } else {
      out.push({ line: l, weight: 1 });
    }
  }
  return out;
}

/** Remembers the last line id per villager+context to avoid immediate repeats. */
export const recentLines = new Map<string, string>();

/**
 * Pick a line for the villager and context and fill tokens.
 * Prefers lines whose tokens are all available, avoids repeating the previous pick,
 * and falls back to built-in lines when content has none for this context.
 */
export function chooseLine(
  source: LineSource,
  def: Pick<VillagerDef, 'id' | 'personality'>,
  context: DialogueContext,
  tokens: Tokens,
  rng: Rng,
  memory: Map<string, string> = recentLines
): string {
  let pool = candidates(source, context, def.personality, def.id);
  if (pool.length === 0) {
    pool = FALLBACK_LINES[context].map((text, i) => ({ line: { id: `fallback_${context}_${i}`, context, text }, weight: 1 }));
  }
  const satisfiable = pool.filter(({ line }) => tokensIn(line.text).every((t) => tokens[t] !== undefined && tokens[t] !== ''));
  if (satisfiable.length > 0) pool = satisfiable;
  const memKey = `${def.id}|${context}`;
  const last = memory.get(memKey);
  if (pool.length > 1 && last) {
    const fresh = pool.filter(({ line }) => line.id !== last);
    if (fresh.length > 0) pool = fresh;
  }
  const total = pool.reduce((s, p) => s + p.weight, 0);
  let r = rng() * total;
  let chosen = pool[pool.length - 1].line;
  for (const p of pool) {
    r -= p.weight;
    if (r < 0) {
      chosen = p.line;
      break;
    }
  }
  memory.set(memKey, chosen.id);
  return fill(chosen.text, { ...TOKEN_DEFAULTS, ...tokens }).replace(/\s+/g, ' ').trim();
}

/** Gentle defaults so an unfilled token never shows raw braces. */
const TOKEN_DEFAULTS: Tokens = {
  player: 'friend',
  villager: 'me',
  task: 'that next little thing',
  streak: '1',
  count: '1',
  island: 'the island',
  catchphrase: '',
  item: 'a little something',
  stage: 'new home'
};

/** Fill a line that is not picked from the dialogue tables (friendship, birthday): same defaults and tidy-up. */
export function fillLine(text: string, tokens: Tokens): string {
  return fill(text, { ...TOKEN_DEFAULTS, ...tokens }).replace(/\s+/g, ' ').trim();
}

/**
 * Reaction context for a task completion, by priority. A goal is built by the player's own confirmation,
 * later and on its own: villagers cheer that separately (`goalCompleted`, see init).
 */
export function reactionContext(record: Pick<CompletionRecord, 'size' | 'wasOverdue' | 'reward'>): DialogueContext {
  if (record.size === 'L') return 'bigTaskCompleted';
  if (record.wasOverdue) return 'overdueCleared';
  if (record.reward.tasksToday >= 4) return 'comboHigh';
  if (record.reward.streakDays >= 3 && record.reward.tasksToday === 1) return 'streak';
  if (record.reward.tasksToday === 1) return 'firstTaskToday';
  return 'taskCompleted';
}

/** True when the local day of `ms` is the villager's birthday (29 Feb is kept on 28 Feb in other years). */
export function isBirthday(def: Pick<VillagerDef, 'birthday'>, ms: number): boolean {
  return isBirthdayOn(def.birthday, dayKeyOf(ms));
}
