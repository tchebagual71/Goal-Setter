/**
 * Builds a talk conversation (pure). The text realizer `say` is injected so tests can assert contexts.
 */
import type { DayKey, DialogueContext, Season, VillagerQuest } from '../../core/types';
import type { Rng } from '../../core/rng';
import { daysBetween, timeOfDayContext } from '../../core/time';
import { isBirthdayQuest } from './birthdays';
import type { Tokens } from './lines';

export interface DialogueChoice {
  label: string;
  action: 'claimQuest' | 'close' | 'more' | 'guest';
  questId?: string;
  /** 'guest' choices only (a traveler's chat, see `startGuestTalk`): runs after the chat has closed. */
  run?: () => void;
}

export interface ConversationInput {
  today: DayKey;
  hour: number;
  season: Season;
  birthday: boolean;
  openTaskCount: number;
  /** Last day the player talked to this villager (before this talk). */
  lastTalkDay: DayKey | null;
  /** This villager's quest that is ready to claim, if any. */
  complete: VillagerQuest | null;
  /** This villager's quest for today that is still in progress, if any (it tracks by itself). */
  active: VillagerQuest | null;
  rng: Rng;
  /** The villager's own birthday greeting (already filled); the generic birthday line is used without it. */
  birthdayGreeting?: string | null;
  /** A festival is on: the villager opens with this (already filled). A birthday comes first. */
  festivalGreeting?: string | null;
  /** How the villager introduces their birthday quest (already filled). */
  birthdayWish?: string | null;
  /** A friendship milestone reached with this very chat: what the villager says, then what the player got. */
  milestone?: string[] | null;
  /** A line only friends get to hear (already filled), said after the opening. */
  bond?: string | null;
}

export interface ConversationStep {
  context: DialogueContext | 'questDetail' | 'milestone' | 'friendship';
  text: string;
}

export interface Conversation {
  steps: ConversationStep[];
  choices?: DialogueChoice[];
}

export type Say = (context: DialogueContext, extra?: Tokens) => string;

export function rewardText(q: Pick<VillagerQuest, 'reward'>): string {
  const parts: string[] = [];
  if (q.reward.coins > 0) parts.push(`${q.reward.coins} coins`);
  if (q.reward.stars > 0) parts.push(`${q.reward.stars} star${q.reward.stars === 1 ? '' : 's'}`);
  if (q.reward.items.length > 0) parts.push(q.reward.items.length === 1 ? 'a keepsake' : `${q.reward.items.length} keepsakes`);
  return parts.length ? parts.join(' + ') : 'a thank-you hug';
}

export function questDetail(q: VillagerQuest): string {
  return `${isBirthdayQuest(q) ? 'Birthday quest' : 'Bonus quest'}: ${q.title}. ${q.description} Reward: ${rewardText(q)}.`.replace(/\.\./g, '.');
}

/** How a quest that is still going is described: it counts on its own, including what is already done today. */
export function trackingNote(q: Pick<VillagerQuest, 'progress' | 'target'>): string {
  const sofar = q.progress > 0 ? `You are already at ${q.progress}/${q.target} today! ` : '';
  return `${sofar}It counts by itself as you finish tasks. Come and see me when it is done!`;
}

export function openingContext(input: Pick<ConversationInput, 'birthday' | 'hour' | 'season' | 'rng'>): DialogueContext {
  if (input.birthday) return 'birthday';
  const r = input.rng();
  if (r < 0.4) return 'greeting';
  if (r < 0.75) return timeOfDayContext(input.hour);
  return input.season;
}

export function extraContext(input: Pick<ConversationInput, 'lastTalkDay' | 'today' | 'openTaskCount' | 'rng'>): DialogueContext | null {
  if (input.lastTalkDay && daysBetween(input.lastTalkDay, input.today) >= 3) return 'comeback';
  if (input.openTaskCount === 0) return 'noTasks';
  const r = input.rng();
  if (r < 0.2) return 'outfitCompliment';
  if (r < 0.65) return 'encourage';
  return null;
}

export function buildConversation(input: ConversationInput, say: Say): Conversation {
  const steps: ConversationStep[] = [];
  if (input.festivalGreeting && !input.birthday) {
    steps.push({ context: 'greeting', text: input.festivalGreeting });
  } else {
    const open = openingContext(input);
    steps.push({ context: open, text: open === 'birthday' && input.birthdayGreeting ? input.birthdayGreeting : say(open) });
  }
  for (const text of input.milestone ?? []) steps.push({ context: 'milestone', text });
  if (input.bond) steps.push({ context: 'friendship', text: input.bond });
  const extra = extraContext(input);
  if (extra) steps.push({ context: extra, text: say(extra) });

  if (input.complete) {
    const q = input.complete;
    steps.push({ context: 'questComplete', text: say('questComplete', { count: String(q.target) }) });
    steps.push({ context: 'questDetail', text: `Quest complete: ${q.title}! Your reward: ${rewardText(q)}.` });
    return {
      steps,
      choices: [
        { label: 'Claim reward', action: 'claimQuest', questId: q.id },
        { label: 'Later', action: 'close' }
      ]
    };
  }
  if (input.active) {
    const q = input.active;
    const left = Math.max(0, q.target - q.progress);
    if (input.lastTalkDay !== input.today) {
      // First chat of the day: the villager tells the player about the quest. Nothing to accept.
      const wish = isBirthdayQuest(q) ? input.birthdayWish : null;
      steps.push({ context: 'questOffer', text: wish || say('questOffer', { count: String(q.target) }) });
      steps.push({ context: 'questDetail', text: `${questDetail(q)} ${trackingNote(q)}` });
    } else {
      steps.push({ context: 'questProgress', text: say('questProgress', { count: String(left) }) });
      steps.push({ context: 'questDetail', text: `${q.title}: ${q.progress}/${q.target} done.` });
    }
  }
  steps.push({ context: 'farewell', text: say('farewell') });
  return { steps };
}
