/** Assembles all dialogue tables into DialogueLine[] with stable ids `d_<context>_<n>`. OWNER: content agent. */
import type { DialogueContext, DialogueLine, Personality, VillagerId } from '../../core/types';
import { DAILY_LINES } from './daily';
import { PERSONALITY_LINES } from './personality';
import { SOCIAL_LINES } from './social';
import { TASK_LINES } from './tasks';
import type { LineTable } from './types';
import { VILLAGER_LINES } from './villagers';

export const DIALOGUE_CONTEXTS: DialogueContext[] = [
  'greeting', 'idle', 'morning', 'afternoon', 'evening', 'night', 'spring', 'summer', 'autumn', 'winter',
  'taskCompleted', 'bigTaskCompleted', 'goalCompleted', 'streak', 'comboHigh', 'firstTaskToday', 'overdueCleared',
  'encourage', 'noTasks', 'questOffer', 'questProgress', 'questComplete', 'gift', 'welcomeNew', 'comeback',
  'birthday', 'outfitCompliment', 'landmark', 'home', 'farewell'
];

/** Tokens every line may use; the dialogue system should always supply these. */
export const UNIVERSAL_TOKENS = ['player', 'villager', 'island', 'catchphrase'] as const;

/**
 * Extra tokens a context's lines may use (beyond UNIVERSAL_TOKENS), and what they mean:
 * task = the completed task's title (goalCompleted: the goal's title); streak = streak days;
 * count = tasks today (comboHigh) or tasks remaining (questProgress); item = the gifted item's name;
 * stage = what the player's home just became ("foundation", "timber frame", "cozy cottage").
 */
export const CONTEXT_TOKENS: Record<DialogueContext, string[]> = {
  greeting: [], idle: [], morning: [], afternoon: [], evening: [], night: [],
  spring: [], summer: [], autumn: [], winter: [],
  taskCompleted: ['task'], bigTaskCompleted: ['task'], goalCompleted: ['task'], streak: ['streak'], comboHigh: ['count'],
  firstTaskToday: ['task'], overdueCleared: ['task'], encourage: [], noTasks: [],
  questOffer: [], questProgress: ['count'], questComplete: [], gift: ['item'], welcomeNew: [], comeback: [],
  birthday: [], outfitCompliment: [], landmark: [], home: ['stage'], farewell: []
};

function build(): DialogueLine[] {
  const out: DialogueLine[] = [];
  const counters = new Map<DialogueContext, number>();
  const push = (context: DialogueContext, text: string, personality?: Personality, villagerId?: VillagerId): void => {
    const n = (counters.get(context) ?? 0) + 1;
    counters.set(context, n);
    const line: DialogueLine = { id: `d_${context}_${n}`, context, text };
    if (personality) line.personality = personality;
    if (villagerId) line.villagerId = villagerId;
    out.push(line);
  };
  const addTable = (table: LineTable, personality?: Personality, villagerId?: VillagerId): void => {
    for (const ctx of DIALOGUE_CONTEXTS) {
      for (const text of table[ctx] ?? []) push(ctx, text, personality, villagerId);
    }
  };
  addTable(DAILY_LINES);
  addTable(TASK_LINES);
  addTable(SOCIAL_LINES);
  for (const [p, table] of Object.entries(PERSONALITY_LINES) as [Personality, LineTable][]) addTable(table, p);
  for (const [v, table] of Object.entries(VILLAGER_LINES)) addTable(table, undefined, v);
  return out;
}

export const DIALOGUE: DialogueLine[] = build();
