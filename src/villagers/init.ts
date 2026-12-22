/**
 * Bus wiring for the villagers module (idempotent).
 */
import type { CompletionRecord, DialogueContext, Goal, VillagerId } from '../core/types';
import { bus } from '../core/events';
import { getSettings } from '../core/settings';
import { useUI } from '../core/ui-store';
import { onPlayerEmote, type PlayerEmote } from '../avatar';
import { confettiRain, sparkleAt } from '../juice';
import { playerRuntime } from '../world';
import { env, findVillager } from './env';
import { fillLine, reactionContext } from './logic/lines';
import { cheer, excite, nearestVillager, react, startPartyHops, useBubbles, useEmotes, villagerRuntime, villagersNear, type ReactionKind } from './reactions';
import { baseTokens, catchUpMilestones, handleCompleted, handleUncompleted, lineFor, offerFromNewVillager, useVillagers, type MilestoneGift } from './store';

/** Distance within which a villager is considered "in view" for reactions. */
const VIEW_RADIUS = 14;
/** A goal's cheer line waits for its celebration card to close, but never longer than this. */
const GOAL_CHEER_FALLBACK_MS = 9000;

/** Pick the villager that should react: nearest within view, else nearest present on the island. */
export function pickReactor(): VillagerId | null {
  const near = nearestVillager(playerRuntime.x, playerRuntime.z, VIEW_RADIUS) ?? nearestVillager(playerRuntime.x, playerRuntime.z);
  return near?.id ?? null;
}

/** Everyone who can see the player right now, nearest first (at least the nearest villager on the island). */
export function pickCrowd(): VillagerId[] {
  const near = villagersNear(playerRuntime.x, playerRuntime.z, VIEW_RADIUS);
  if (near.length > 0) return near;
  const one = pickReactor();
  return one ? [one] : [];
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

function reactToCompletion(record: CompletionRecord): void {
  if (useVillagers.getState().talkingTo) return;
  const id = pickReactor();
  if (!id) return;
  villagerSays(id, reactionContext(record), {
    task: record.taskTitle,
    count: String(Math.max(1, record.reward.tasksToday)),
    streak: String(Math.max(1, record.reward.streakDays))
  });
  // Body language to go with it: the speaker throws their arms up, friends within sight wave along.
  react(id, 'cheer');
  pickCrowd()
    .filter((other) => other !== id)
    .slice(0, 3)
    .forEach((other, i) => react(other, i % 2 === 0 ? 'wave' : 'laugh'));
}

/* ---------------- the player plays an emote ---------------- */

/** How close a neighbour has to be to answer an emote, and how they answer it (sitting down is just sitting down). */
const EMOTE_RADIUS = 6;
const EMOTE_ANSWER: Partial<Record<PlayerEmote, ReactionKind>> = { wave: 'wave', cheer: 'cheer', dance: 'cheer', clap: 'laugh', bow: 'nod' };

/** Neighbours close by answer the player's emote. Returns who did. */
export function answerEmote(kind: PlayerEmote): VillagerId[] {
  const answer = EMOTE_ANSWER[kind];
  if (!answer || useVillagers.getState().talkingTo) return [];
  return react('all', answer, { x: playerRuntime.x, z: playerRuntime.z, radius: EMOTE_RADIUS });
}

/* ---------------- a goal was built ---------------- */

/**
 * The moment the player confirms a goal, everyone nearby jumps for joy (hop + star emote). Returns who cheered.
 */
export function celebrateGoalBuilt(): VillagerId[] {
  const crowd = pickCrowd();
  for (const id of crowd) cheer(id, 'star');
  return crowd;
}

/**
 * The cheer line, said once the goal's celebration card is out of the way: the nearest villager names the
 * goal; when the landmark stands on this island the next one along admires it. Returns the speakers.
 */
export function cheerGoalBuilt(goal: Pick<Goal, 'title' | 'islandId'>): VillagerId[] {
  if (useVillagers.getState().talkingTo) return [];
  const crowd = pickCrowd();
  if (crowd.length === 0) return [];
  const speakers: VillagerId[] = [];
  if (villagerSays(crowd[0], 'goalCompleted', { task: goal.title }) !== null) speakers.push(crowd[0]);
  useEmotes.getState().show(crowd[0], 'star');
  crowd.slice(1).forEach((id, i) => {
    if (i === 0 && goal.islandId === env.currentIsland() && villagerSays(id, 'landmark') !== null) speakers.push(id);
    else cheer(id, i % 2 === 0 ? 'heart' : 'star');
  });
  return speakers;
}

/** Goals whose cheer line is still to come, with the timer that says it anyway if no celebration ends. */
const pendingGoalCheers = new Map<string, { goal: Goal; timer: ReturnType<typeof setTimeout> }>();

function flushGoalCheers(): void {
  const waiting = [...pendingGoalCheers.values()];
  pendingGoalCheers.clear();
  for (const w of waiting) {
    clearTimeout(w.timer);
    cheerGoalBuilt(w.goal);
  }
}

/** Goals cheered a moment ago (their landmark does not get a second, separate remark). */
const cheeredGoals = new Set<string>();

function onGoalBuilt(goal: Goal): void {
  celebrateGoalBuilt();
  cheeredGoals.add(goal.id);
  setTimeout(() => cheeredGoals.delete(goal.id), GOAL_CHEER_FALLBACK_MS + 2000);
  const old = pendingGoalCheers.get(goal.id);
  if (old) clearTimeout(old.timer);
  pendingGoalCheers.set(goal.id, {
    goal,
    timer: setTimeout(() => {
      pendingGoalCheers.delete(goal.id);
      cheerGoalBuilt(goal);
    }, GOAL_CHEER_FALLBACK_MS)
  });
}

/* ---------------- friendship & birthdays ---------------- */

/** Old saves: milestones that the hearts had already earned arrive together, announced once. */
export function announceCatchUp(gifts: readonly MilestoneGift[]): void {
  if (gifts.length === 0) return;
  const friends = new Set(gifts.map((g) => g.villagerId)).size;
  const keepsakes = gifts.filter((g) => g.itemId).length;
  const what = keepsakes === 1 ? 'a keepsake' : `${keepsakes} keepsakes`;
  const who = friends === 1 ? (findVillager(gifts[0].villagerId)?.name ?? 'A friend') : `${friends} friends`;
  useUI.getState().toast({
    text: keepsakes > 0 ? `${who} saved ${what} for you. ${keepsakes === 1 ? 'It is' : 'They are'} in your bag!` : `${who} ${friends === 1 ? 'is' : 'are'} glad you are friends!`,
    tone: 'reward',
    ttlMs: 8000,
    action: { label: 'See friends', run: () => useUI.getState().openPanel('villagerQuests', { tab: 'friends' }) }
  });
}

/** The birthday quest was claimed: the island throws a party. */
function throwParty(villagerId: VillagerId): void {
  const def = findVillager(villagerId);
  if (!def) return;
  const reduced = getSettings().reducedMotion;
  if (typeof window !== 'undefined') {
    if (reduced) sparkleAt(window.innerWidth / 2, window.innerHeight * 0.35, 10);
    else confettiRain(70);
  }
  const here = def.islandId === env.currentIsland() && !!villagerRuntime.get(villagerId)?.present;
  if (!here) {
    useUI.getState().toast({ text: `${def.name}'s birthday party has started, thanks to you!`, tone: 'reward', ttlMs: 5000 });
    return;
  }
  startPartyHops();
  for (const id of villagerRuntime.keys()) cheer(id, id === villagerId ? 'heart' : 'note');
  // In a conversation the birthday villager says it in person; otherwise in a bubble.
  if (!useVillagers.getState().talkingTo) {
    const line = env.birthdayLines(villagerId)?.party;
    if (line) useBubbles.getState().show(villagerId, fillLine(line, baseTokens(def)), 'birthday', 4200);
  }
}

const HOME_STAGE_WORDS = ['plot', 'foundation', 'timber frame', 'cozy cottage'] as const;

let initialized = false;

export function initVillagers(): void {
  if (initialized) return;
  initialized = true;

  bus.on('task:completed', ({ task, record }) => {
    handleCompleted(record, task);
    // After the celebration has started, so the bubble is not the first thing on screen.
    setTimeout(() => reactToCompletion(record), 60);
  });

  // A beat later than the player, so it reads as an answer.
  onPlayerEmote((kind) => setTimeout(() => answerEmote(kind), 450));

  bus.on('task:uncompleted', ({ record }) => handleUncompleted(record));

  // Goals are built by the player's own confirmation, so this arrives on its own (not with a task).
  bus.on('goal:completed', ({ goal }) => onGoalBuilt(goal));
  bus.on('celebration:end', ({ kind }) => {
    if (kind === 'goal' && pendingGoalCheers.size > 0) setTimeout(flushGoalCheers, 250);
  });

  const refresh = () => {
    useVillagers.getState().endTalk();
    useVillagers.getState().refreshDaily();
    announceCatchUp(catchUpMilestones());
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
    // A friendship keepsake comes with the villager's own words (on its card and in the chat).
    if (env.isKeepsake(itemId)) {
      cheer(fromVillagerId, 'heart');
      return;
    }
    const item = env.itemName(itemId);
    const rt = villagerRuntime.get(fromVillagerId);
    if (def.islandId === env.currentIsland() && rt?.present) {
      villagerSays(fromVillagerId, 'gift', { item });
      react(fromVillagerId, 'gift');
    } else {
      useUI.getState().toast({ text: `${def.name} sent you a gift: ${item}!`, tone: 'reward', notice: true });
    }
  });

  bus.on('landmark:built', ({ landmark }) => {
    if (landmark.islandId !== env.currentIsland()) return;
    setTimeout(() => {
      // Built for a goal that was just confirmed: the goal cheer covers it (a second villager admires the landmark).
      if (cheeredGoals.has(landmark.goalId) || useVillagers.getState().talkingTo) return;
      const id = pickReactor();
      if (id && villagerSays(id, 'landmark') !== null) react(id, 'admire');
    }, 400);
  });

  // The player's home reached a new stage: whoever is nearby on Sprout Cove comes to admire it.
  bus.on('home:stageChanged', ({ stage }) => {
    setTimeout(() => {
      if (useVillagers.getState().talkingTo) return;
      const id = pickReactor();
      if (id && villagerSays(id, 'home', { stage: HOME_STAGE_WORDS[stage] }) !== null) react(id, 'admire');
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

  useVillagers.subscribe((s, p) => {
    if (s.party && s.party.key !== p.party?.key) throwParty(s.party.villagerId);
  });
}

/** Tests: forget goals whose cheer line is still pending. */
export function __clearPendingGoalCheers(): void {
  for (const w of pendingGoalCheers.values()) clearTimeout(w.timer);
  pendingGoalCheers.clear();
  cheeredGoals.clear();
}
