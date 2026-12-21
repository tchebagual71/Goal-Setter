/**
 * Bus wiring for the villagers module (idempotent).
 */
import type { CompletionRecord, DialogueContext, VillagerId } from '../core/types';
import { bus } from '../core/events';
import { useUI } from '../core/ui-store';
import { playerRuntime } from '../world';
import { env, findVillager } from './env';
import { reactionContext } from './logic/lines';
import { excite, nearestVillager, useBubbles, villagerRuntime } from './reactions';
import { handleCompleted, handleUncompleted, lineFor, offerFromNewVillager, useVillagers } from './store';

/** Distance within which a villager is considered "in view" for reactions. */
const VIEW_RADIUS = 14;

/** Pick the villager that should react: nearest within view, else nearest present on the island. */
export function pickReactor(): VillagerId | null {
  const near = nearestVillager(playerRuntime.x, playerRuntime.z, VIEW_RADIUS) ?? nearestVillager(playerRuntime.x, playerRuntime.z);
  return near?.id ?? null;
}

/** Show a speech bubble line from a villager (they hop and turn to the player). */
export function villagerSays(id: VillagerId, context: DialogueContext, extra?: Record<string, string>): string | null {
  const def = findVillager(id);
  if (!def) return null;
  const text = lineFor(def, context, extra);
  useBubbles.getState().show(id, text, context);
  excite(id);
  return text;
}

function reactToCompletion(record: CompletionRecord, goalCompleted: boolean): void {
  if (useVillagers.getState().talkingTo) return;
  const id = pickReactor();
  if (!id) return;
  villagerSays(id, reactionContext(record, goalCompleted), {
    task: record.taskTitle,
    count: String(Math.max(1, record.reward.tasksToday)),
    streak: String(Math.max(1, record.reward.streakDays))
  });
}

const HOME_STAGE_WORDS = ['plot', 'foundation', 'timber frame', 'cozy cottage'] as const;

let initialized = false;

export function initVillagers(): void {
  if (initialized) return;
  initialized = true;

  const completedGoals = new Set<string>();
  bus.on('goal:completed', ({ goal }) => {
    completedGoals.add(goal.id);
  });

  bus.on('task:completed', ({ task, record }) => {
    handleCompleted(record, task);
    // Defer so a goal:completed emitted right after this completion can raise the reaction priority.
    setTimeout(() => {
      const goalDone = !!record.goalId && completedGoals.has(record.goalId);
      if (record.goalId) completedGoals.delete(record.goalId);
      reactToCompletion(record, goalDone);
    }, 60);
  });

  bus.on('task:uncompleted', ({ record }) => handleUncompleted(record));

  const refresh = () => {
    useVillagers.getState().endTalk();
    useVillagers.getState().refreshDaily();
  };
  bus.on('save:loaded', refresh);
  bus.on('save:imported', refresh);
  bus.on('save:reset', refresh);
  bus.on('day:changed', () => useVillagers.getState().refreshDaily());

  bus.on('unlock:claimed', ({ node }) => {
    if (node.kind !== 'villager') return;
    const s = useBubbles.getState();
    if (!s.pendingWelcome.includes(node.targetId)) useBubbles.setState({ pendingWelcome: [...s.pendingWelcome, node.targetId] });
    offerFromNewVillager(node.targetId);
  });

  bus.on('gift:received', ({ itemId, fromVillagerId }) => {
    if (!fromVillagerId) return;
    const def = findVillager(fromVillagerId);
    if (!def) return;
    const item = env.itemName(itemId);
    const rt = villagerRuntime.get(fromVillagerId);
    if (def.islandId === env.currentIsland() && rt?.present) {
      villagerSays(fromVillagerId, 'gift', { item });
    } else {
      useUI.getState().toast({ text: `${def.name} sent you a gift: ${item}!`, tone: 'reward' });
    }
  });

  bus.on('landmark:built', ({ landmark }) => {
    if (landmark.islandId !== env.currentIsland()) return;
    setTimeout(() => {
      const id = pickReactor();
      if (id) villagerSays(id, 'landmark');
    }, 400);
  });

  // The player's home reached a new stage: whoever is nearby on Sprout Cove comes to admire it.
  bus.on('home:stageChanged', ({ stage }) => {
    setTimeout(() => {
      if (useVillagers.getState().talkingTo) return;
      const id = pickReactor();
      if (id) villagerSays(id, 'home', { stage: HOME_STAGE_WORDS[stage] });
    }, 900);
  });

  bus.on('villagerQuest:completed', ({ quest }) => {
    const def = findVillager(quest.villagerId);
    useUI.getState().toast({
      text: `${def ? `${def.name}'s` : 'A'} bonus quest is done!`,
      tone: 'success',
      ttlMs: 5000,
      action: { label: 'Claim', run: () => useUI.getState().openPanel('villagerQuests') }
    });
  });
}
