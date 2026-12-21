/**
 * Builds a talk conversation (pure). The text realizer `say` is injected so tests can assert contexts.
 */
import type { DayKey, DialogueContext, Season, VillagerQuest } from '../../core/types';
import type { Rng } from '../../core/rng';
import { daysBetween, timeOfDayContext } from '../../core/time';
import type { Tokens } from './lines';

export interface DialogueChoice {
  label: string;
  action: 'acceptQuest' | 'declineQuest' | 'claimQuest' | 'close' | 'more';
  questId?: string;
}

export interface ConversationInput {
  today: DayKey;
  hour: number;
  season: Season;
  birthday: boolean;
  openTaskCount: number;
  /** Last day the player talked to this villager (before this talk). */
  lastTalkDay: DayKey | null;
  /** This villager's quests in each state, if any. */
  complete: VillagerQuest | null;
  active: VillagerQuest | null;
  offer: VillagerQuest | null;
  /** False when the player already has the max number of accepted quests. */
  canAccept: boolean;
  rng: Rng;
}

export interface ConversationStep {
  context: DialogueContext | 'questDetail';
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
  return parts.length ? parts.join(' + ') : 'a thank-you hug';
}

export function questDetail(q: VillagerQuest): string {
  return `Bonus quest: ${q.title}. ${q.description} Reward: ${rewardText(q)}.`.replace(/\.\./g, '.');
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
  const open = openingContext(input);
  steps.push({ context: open, text: say(open) });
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
    steps.push({ context: 'questProgress', text: say('questProgress', { count: String(left) }) });
    steps.push({ context: 'questDetail', text: `${q.title}: ${q.progress}/${q.target} done.` });
  } else if (input.offer && input.canAccept) {
    const q = input.offer;
    steps.push({ context: 'questOffer', text: say('questOffer', { count: String(q.target) }) });
    steps.push({ context: 'questDetail', text: questDetail(q) });
    return {
      steps,
      choices: [
        { label: 'Accept', action: 'acceptQuest', questId: q.id },
        { label: 'Maybe later', action: 'declineQuest', questId: q.id }
      ]
    };
  }
  steps.push({ context: 'farewell', text: say('farewell') });
  return { steps };
}
