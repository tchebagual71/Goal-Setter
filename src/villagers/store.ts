/**
 * Villagers store: quests, friendship, talk state and dialogue. Persisted as the 'villagers' slice.
 */
import { create } from 'zustand';
import type { CompletionRecord, DayKey, DialogueContext, ItemId, Task, VillagerDef, VillagerId, VillagerQuest } from '../core/types';
import { bus } from '../core/events';
import { markDirty, registerSlice } from '../core/save';
import { isValidDayKey, todayKey } from '../core/time';
import { env, findVillager } from './env';
import { chooseLine, fillLine, type Tokens } from './logic/lines';
import { birthdayKeepsakeFor, isBirthdayOn, isBirthdayQuest, makeBirthdayQuest } from './logic/birthdays';
import { FRIENDSHIP_MAX, clampFriendship, friendItemChance, owedTiers, pickBondLine } from './logic/friendship';
import { buildConversation, type DialogueChoice } from './logic/conversation';
import {
  MAX_ACTIVE_QUESTS,
  MAX_DAILY_OFFERS,
  activeCount,
  applyCompletion,
  canOffer,
  expireQuests,
  generateQuest,
  itemChanceFor,
  pickDailyOfferers,
  revertCompletion,
  rollQuestItem,
  syncDay,
  trimHistory,
  type QuestChange
} from './logic/quests';

export type { DialogueChoice } from './logic/conversation';

export { FRIENDSHIP_MAX, clampFriendship };
export const FRIENDSHIP_TALK = 5;
export const FRIENDSHIP_QUEST = 10;

export interface DialogueState {
  villagerId: VillagerId;
  lines: string[];
  index: number;
  choices?: DialogueChoice[];
  /** Someone who is not a resident (a traveling visitor): the dialogue box draws them from this. */
  guest?: GuestSpeaker;
}

/** A speaker who is not one of the 20 residents. No friendship, no quests: just a chat. */
export interface GuestSpeaker {
  def: VillagerDef;
  /** Shown where residents have their hearts: "Traveling mapmaker". */
  subtitle: string;
}

export interface GuestTalk extends GuestSpeaker {
  lines: string[];
  /** Replies on the last line. `run` is called after the chat has closed. */
  choices?: { label: string; run?: () => void }[];
}

/** A friendship milestone that was just reached: the keepsake and what the villager says while giving it. */
export interface MilestoneGift {
  villagerId: VillagerId;
  /** 0-based index into the friendship tiers. */
  tier: number;
  itemId: ItemId | null;
  message: string;
}

/** During a festival every first chat of the day opens with it, and later chats about this often. */
export const FESTIVAL_GREETING_CHANCE = 0.35;

/** Friends hear a line of their own in about this share of chats (best friends: every chat). */
export const BOND_LINE_CHANCE = 0.6;

export interface VillagersPersisted {
  quests: VillagerQuest[];
  friendship: Record<VillagerId, number>;
  lastTalkDay: Record<VillagerId, DayKey>;
  lastQuestDay: Record<VillagerId, DayKey>;
  /** Day the automatic daily quests were last generated. */
  dailyOfferDay: DayKey | null;
  /** Friendship tiers already celebrated per villager (count, 0..3). Granted once, never taken back. */
  milestones: Record<VillagerId, number>;
  /** Day a villager's birthday quest was last started (one per birthday). */
  birthdayQuestDay: Record<VillagerId, DayKey>;
}

export interface VillagersState extends VillagersPersisted {
  talkingTo: VillagerId | null;
  dialogue: DialogueState | null;
  /** A birthday party that just started (the birthday quest was claimed); `key` changes with each party. */
  party: { villagerId: VillagerId; key: number } | null;
  /** Hand over the reward of a finished quest (the only step the player takes: tracking is automatic). */
  claimQuest: (id: string) => void;
  startTalk: (id: VillagerId) => void;
  /** A short chat with someone who is not a resident (same dialogue box, no friendship). */
  startGuestTalk: (talk: GuestTalk) => void;
  advanceDialogue: () => void;
  /** Pick a dialogue choice (only valid on the last line). */
  choose: (choice: DialogueChoice) => void;
  endTalk: () => void;
  /** Expire stale quests, start today's quests (once per day) and credit today's completions to them. */
  refreshDaily: () => void;
  /** Re-credit today's completions to today's quests (cheap; safe to call any time). */
  syncQuests: () => void;
}

const EMPTY: VillagersPersisted = { quests: [], friendship: {}, lastTalkDay: {}, lastQuestDay: {}, dailyOfferDay: null, milestones: {}, birthdayQuestDay: {} };

/** Base tokens for a villager's lines. */
export function baseTokens(def: VillagerDef): Tokens {
  const open = env.openTasks();
  const tokens: Tokens = {
    player: env.playerName(),
    villager: def.name,
    streak: String(Math.max(1, env.streak())),
    count: String(Math.max(1, env.tasksToday())),
    island: env.islandName(def.islandId),
    catchphrase: def.catchphrase
  };
  if (open.length > 0) tokens.task = open[Math.floor(env.random() * open.length) % open.length].title;
  return tokens;
}

/** Pick and fill a line for a villager (uses content dialogue, falls back to built-in lines). */
export function lineFor(def: VillagerDef, context: DialogueContext, extra?: Tokens): string {
  return chooseLine({ lines: env.lines() }, def, context, { ...baseTokens(def), ...(extra ?? {}) }, env.random);
}

function emitChanges(changes: readonly QuestChange[]): void {
  for (const c of changes) {
    if (c.kind === 'completed') bus.emit('villagerQuest:completed', { quest: c.quest });
    else bus.emit('villagerQuest:progress', { quest: c.quest });
  }
}

function taskOf(record: CompletionRecord): Task | null {
  return env.taskById(record.taskId);
}

/* ---------------- friendship milestones ---------------- */

const NO_COINS = { coins: 0, stars: 0, xp: 0 } as const;

function tierCount(id: VillagerId): number {
  return useVillagers.getState().milestones[id] ?? 0;
}

/** True once every friendship tier with this villager has been reached. */
export function isBestFriend(id: VillagerId): boolean {
  const tiers = env.tiers();
  return tiers.length > 0 && tierCount(id) >= tiers.length;
}

function describeGift(def: VillagerDef, tier: number): MilestoneGift {
  const itemId = env.friendshipKeepsake(def, tier) ?? null;
  const item = itemId ? env.itemName(itemId) : 'a little keepsake';
  const template = env.friendshipLines(def.id)?.gifts[tier];
  const message = template ? fillLine(template, { ...baseTokens(def), item }) : `This is for you, ${env.playerName()}: ${item}.`;
  return { villagerId: def.id, tier, itemId, message };
}

/** What the player is told after the villager's own words: the new standing and where the keepsake went. */
export function milestoneNote(gift: MilestoneGift): string {
  const def = findVillager(gift.villagerId);
  const tiers = env.tiers();
  const tier = tiers[gift.tier];
  const who = def?.name ?? 'your neighbor';
  const where = gift.itemId ? ` ${env.itemName(gift.itemId)} is in your ${env.isOutfit(gift.itemId) ? 'wardrobe' : 'bag'}` : '';
  const perk = gift.tier === tiers.length - 1 ? `${where ? ',' : ''} and their bonus quests have better gift odds` : '';
  return `You and ${who} are now ${tier?.name ?? 'friends'}!${where}${perk}${where || perk ? '.' : ''}`;
}

/**
 * Grant every milestone this villager's hearts have reached but that was not celebrated yet: the tier is
 * recorded and the keepsake goes to the player straight away (so nothing is lost if the game closes).
 * Returns what was granted so the caller can present it.
 */
type MilestoneListener = (gift: MilestoneGift) => void;
const milestoneListeners = new Set<MilestoneListener>();

/** Called for every friendship milestone reached in play (not for the quiet catch-up of old saves). Returns an unsubscribe. */
export function onFriendshipMilestone(fn: MilestoneListener): () => void {
  milestoneListeners.add(fn);
  return () => milestoneListeners.delete(fn);
}

function grantMilestones(id: VillagerId): MilestoneGift[] {
  const def = findVillager(id);
  if (!def) return [];
  const s = useVillagers.getState();
  const owed = owedTiers(s.friendship[id] ?? 0, s.milestones[id] ?? 0, env.tiers());
  if (owed.length === 0) return [];
  useVillagers.setState({ milestones: { ...s.milestones, [id]: owed[owed.length - 1] + 1 } });
  const gifts = owed.map((tier) => describeGift(def, tier));
  const items = gifts.map((g) => g.itemId).filter((x): x is ItemId => !!x);
  if (items.length > 0) bus.emit('reward:grant', { source: 'gift', reward: { ...NO_COINS, items }, label: `A keepsake from ${def.name}` });
  for (const g of gifts) for (const fn of milestoneListeners) fn(g);
  return gifts;
}

/** Milestone cards wait here while a conversation is going on, so the villager gets to say it first. */
let pendingCards: MilestoneGift[] = [];

function showCard(g: MilestoneGift): void {
  if (g.itemId) bus.emit('gift:received', { itemId: g.itemId, fromVillagerId: g.villagerId, message: g.message });
}

function presentGifts(gifts: readonly MilestoneGift[], talking: boolean): void {
  if (gifts.length === 0) return;
  if (talking) pendingCards.push(...gifts);
  else gifts.forEach(showCard);
}

/**
 * Old saves (and imported ones) can hold hearts whose milestones were never celebrated. Grant them all in
 * one go: every keepsake in a single reward, no cards. The caller tells the player once.
 */
export function catchUpMilestones(): MilestoneGift[] {
  const s = useVillagers.getState();
  const tiers = env.tiers();
  const milestones = { ...s.milestones };
  const gifts: MilestoneGift[] = [];
  for (const def of env.villagers()) {
    const owed = owedTiers(s.friendship[def.id] ?? 0, milestones[def.id] ?? 0, tiers);
    if (owed.length === 0) continue;
    milestones[def.id] = owed[owed.length - 1] + 1;
    for (const tier of owed) gifts.push(describeGift(def, tier));
  }
  if (gifts.length === 0) return [];
  useVillagers.setState({ milestones });
  const items = gifts.map((g) => g.itemId).filter((x): x is ItemId => !!x);
  if (items.length > 0) bus.emit('reward:grant', { source: 'gift', reward: { ...NO_COINS, items }, label: 'Friendship keepsakes' });
  return gifts;
}

/** On a villager's birthday their quest of the day is the birthday quest (one per birthday, tracked at once). */
function ensureBirthdayQuests(today: DayKey, quietFor?: VillagerId): void {
  const year = Number(today.slice(0, 4));
  for (const def of env.villagers()) {
    if (!isBirthdayOn(def.birthday, today) || !env.isUnlocked(def.id)) continue;
    const s = useVillagers.getState();
    if (s.birthdayQuestDay[def.id] === today) continue;
    const fresh = makeBirthdayQuest(def, today, birthdayKeepsakeFor(def.id, year, env.birthdayKeepsakes()));
    const mark = { birthdayQuestDay: { ...s.birthdayQuestDay, [def.id]: today }, lastQuestDay: { ...s.lastQuestDay, [def.id]: today } };
    if (s.quests.some((x) => x.id === fresh.id)) {
      useVillagers.setState(mark);
      continue;
    }
    const q = syncDay([fresh], today, env.completionsOn(today), taskOf).quests[0];
    useVillagers.setState({ quests: [...s.quests, q], ...mark });
    bus.emit('villagerQuest:offered', { quest: q });
    if (q.status === 'complete' && def.id !== quietFor) bus.emit('villagerQuest:completed', { quest: q });
  }
}

/** The friendship line said last per villager, so the next chat brings a different one. */
const lastBondLine = new Map<VillagerId, string>();
let partyKey = 0;

export const useVillagers = create<VillagersState>((set, get) => {
  /**
   * Start a villager's quest for today if they can have one. It is tracked from this moment and is
   * credited with everything already completed today. `quiet` skips the "quest done" notice (used when
   * the villager is about to say it in person).
   */
  const offerFor = (def: VillagerDef, today: DayKey, quiet = false): VillagerQuest | null => {
    const s = get();
    if (!canOffer(def.id, s.quests, s.lastQuestDay, today)) return null;
    const fresh = generateQuest(def, env.templates(), today);
    if (!fresh || s.quests.some((x) => x.id === fresh.id)) return null;
    const q = syncDay([fresh], today, env.completionsOn(today), taskOf).quests[0];
    set({ quests: [...s.quests, q], lastQuestDay: { ...s.lastQuestDay, [def.id]: today } });
    bus.emit('villagerQuest:offered', { quest: q });
    if (q.status === 'complete' && !quiet) bus.emit('villagerQuest:completed', { quest: q });
    return q;
  };

  /** Friendship only ever comes from here: a first chat of the day or a claimed bonus quest. */
  const addFriendship = (id: VillagerId, amount: number): MilestoneGift[] => {
    const f = get().friendship;
    set({ friendship: { ...f, [id]: clampFriendship((f[id] ?? 0) + amount) } });
    return grantMilestones(id);
  };

  const farewellDialogue = (villagerId: VillagerId, prefix: readonly string[] = []): DialogueState | null => {
    const def = findVillager(villagerId);
    if (!def) return null;
    return { villagerId, lines: [...prefix, lineFor(def, 'farewell')], index: 0 };
  };

  /** Claim a finished quest. Returns the claimed quest and any friendship milestone it tipped over. */
  const claim = (id: string): { quest: VillagerQuest; gifts: MilestoneGift[] } | null => {
    const q = get().quests.find((x) => x.id === id);
    if (!q || q.status !== 'complete') return null;
    const chance = friendItemChance(itemChanceFor(q, env.templates()), isBestFriend(q.villagerId));
    const itemId = rollQuestItem(chance, env.giftTable(), env.random);
    const reward = { ...q.reward, items: itemId ? [...q.reward.items, itemId] : [...q.reward.items] };
    const claimed: VillagerQuest = { ...q, status: 'claimed', reward };
    set({ quests: trimHistory(get().quests.map((x) => (x.id === id ? claimed : x))) });
    const def = findVillager(q.villagerId);
    bus.emit('villagerQuest:claimed', { quest: claimed });
    bus.emit('reward:grant', { source: 'villagerQuest', reward, label: def ? `${def.name}'s quest: ${q.title}` : q.title });
    const gifts = addFriendship(q.villagerId, FRIENDSHIP_QUEST);
    presentGifts(gifts, get().talkingTo !== null);
    if (isBirthdayQuest(claimed)) set({ party: { villagerId: q.villagerId, key: ++partyKey } });
    return { quest: claimed, gifts };
  };

  /** `quietFor`: the villager the player is talking to right now, who will say "it is done" in person. */
  const refresh = (quietFor?: VillagerId): void => {
    const today = todayKey();
    const { quests, expired } = expireQuests(get().quests, today);
    if (expired.length > 0 || quests.length !== get().quests.length) set({ quests });
    get().syncQuests();
    ensureBirthdayQuests(today, quietFor);
    if (get().dailyOfferDay === today) return;
    set({ dailyOfferDay: today });
    const s = get();
    const room = Math.max(0, MAX_ACTIVE_QUESTS - activeCount(s.quests));
    const eligible = env
      .villagers()
      .filter((v) => env.isUnlocked(v.id) && canOffer(v.id, s.quests, s.lastQuestDay, today))
      .map((v) => v.id);
    for (const id of pickDailyOfferers(eligible, today, Math.min(MAX_DAILY_OFFERS, room))) {
      const def = findVillager(id);
      if (def) offerFor(def, today, id === quietFor);
    }
  };

  return {
    ...EMPTY,
    talkingTo: null,
    dialogue: null,
    party: null,

    syncQuests: () => {
      const today = todayKey();
      const res = syncDay(get().quests, today, env.completionsOn(today), taskOf);
      if (!res.touched) return;
      set({ quests: res.quests });
      emitChanges(res.changes);
    },

    refreshDaily: () => refresh(),

    claimQuest: (id) => {
      claim(id);
    },

    startTalk: (id) => {
      const def = findVillager(id);
      if (!def) return;
      if (get().talkingTo) get().endTalk();
      const today = todayKey();
      refresh(id);
      if (activeCount(get().quests) < MAX_ACTIVE_QUESTS) offerFor(def, today, true);
      const lastTalkDay = get().lastTalkDay[id] ?? null;
      // The first chat of a day is worth half a heart; it may tip a friendship milestone over.
      const gifts = lastTalkDay !== today ? addFriendship(id, FRIENDSHIP_TALK) : [];
      pendingCards.push(...gifts);
      const s = get();
      const mine = s.quests.filter((q) => q.villagerId === id);
      const ready = mine.filter((q) => q.status === 'complete');
      const going = mine.filter((q) => q.status === 'active' && q.expiresDay >= today);
      const birthday = isBirthdayOn(def.birthday, today);
      const wishes = birthday ? env.birthdayLines(id) : undefined;
      const tokens = baseTokens(def);
      // A line only friends hear (not on top of a milestone: that moment has its own words).
      let bond: string | null = null;
      const tier = s.milestones[id] ?? 0;
      if (gifts.length === 0 && tier > 0 && (isBestFriend(id) || env.random() < BOND_LINE_CHANCE)) {
        const picked = pickBondLine(env.friendshipLines(id), tier, env.tiers(), env.random, lastBondLine.get(id));
        if (picked) {
          lastBondLine.set(id, picked);
          bond = fillLine(picked, tokens);
        }
      }
      const festive = birthday ? null : env.festivalGreeting(def);
      const greetFestival = festive !== null && (lastTalkDay !== today || env.random() < FESTIVAL_GREETING_CHANCE);
      const conv = buildConversation(
        {
          today,
          hour: env.hour(),
          season: env.season(),
          birthday,
          openTaskCount: env.openTasks().length,
          lastTalkDay,
          complete: ready.find(isBirthdayQuest) ?? ready[0] ?? null,
          active: going.find(isBirthdayQuest) ?? going[0] ?? null,
          rng: env.random,
          birthdayGreeting: wishes ? fillLine(wishes.greeting, tokens) : null,
          festivalGreeting: greetFestival ? fillLine(festive, tokens) : null,
          birthdayWish: wishes ? fillLine(wishes.wish, tokens) : null,
          milestone: gifts.flatMap((g) => [g.message, milestoneNote(g)]),
          bond
        },
        (ctx, extra) => lineFor(def, ctx, extra)
      );
      set({
        lastTalkDay: { ...get().lastTalkDay, [id]: today },
        talkingTo: id,
        dialogue: { villagerId: id, lines: conv.steps.map((st) => st.text), index: 0, choices: conv.choices }
      });
      bus.emit('villager:talkStart', { villagerId: id });
    },

    startGuestTalk: ({ def, subtitle, lines, choices }) => {
      if (lines.length === 0) return;
      if (get().talkingTo) get().endTalk();
      set({
        talkingTo: def.id,
        dialogue: { villagerId: def.id, lines, index: 0, guest: { def, subtitle }, choices: choices?.map((c) => ({ label: c.label, action: 'guest', run: c.run })) }
      });
      bus.emit('villager:talkStart', { villagerId: def.id });
    },

    advanceDialogue: () => {
      const d = get().dialogue;
      if (!d) return;
      if (d.index < d.lines.length - 1) {
        set({ dialogue: { ...d, index: d.index + 1 } });
        return;
      }
      if (d.choices && d.choices.length > 0) return;
      get().endTalk();
    },

    choose: (choice) => {
      const d = get().dialogue;
      if (!d) return;
      switch (choice.action) {
        case 'claimQuest': {
          const res = choice.questId ? claim(choice.questId) : null;
          const lines: string[] = [];
          const def = findVillager(d.villagerId);
          if (res) {
            const party = def && isBirthdayQuest(res.quest) ? env.birthdayLines(def.id) : undefined;
            if (def && party) {
              const tokens = baseTokens(def);
              const keepsake = res.quest.reward.items[0];
              lines.push(fillLine(party.party, tokens));
              if (keepsake) lines.push(fillLine(party.keepsake, { ...tokens, item: env.itemName(keepsake) }));
            } else {
              lines.push(`Thank you so much, ${env.playerName()}! Enjoy your reward.`);
            }
            for (const g of res.gifts) lines.push(g.message, milestoneNote(g));
          }
          set({ dialogue: farewellDialogue(d.villagerId, lines) });
          break;
        }
        case 'guest':
          get().endTalk();
          choice.run?.();
          return;
        case 'more':
          get().advanceDialogue();
          break;
        case 'close':
        default:
          set({ dialogue: farewellDialogue(d.villagerId) });
          break;
      }
      if (!get().dialogue) get().endTalk();
    },

    endTalk: () => {
      const id = get().talkingTo ?? get().dialogue?.villagerId ?? null;
      set({ talkingTo: null, dialogue: null });
      if (id) bus.emit('villager:talkEnd', { villagerId: id });
      // Keepsakes handed over during the chat are already in the bag; now they get their card.
      const cards = pendingCards;
      pendingCards = [];
      cards.forEach(showCard);
    }
  };
});

/* ---------------- quest event handlers (used by init) ---------------- */

export function handleCompleted(record: CompletionRecord, task: Task | null): void {
  const { quests, changes, touched } = applyCompletion(useVillagers.getState().quests, record, task);
  if (!touched) return;
  useVillagers.setState({ quests });
  emitChanges(changes);
}

export function handleUncompleted(record: CompletionRecord): void {
  const { quests, changes, touched } = revertCompletion(useVillagers.getState().quests, record);
  if (!touched) return;
  useVillagers.setState({ quests });
  emitChanges(changes);
}

/** A newly arrived villager brings a quest along (if there is room today); it is tracked at once. */
export function offerFromNewVillager(id: VillagerId): void {
  const def = findVillager(id);
  if (!def) return;
  const today = todayKey();
  // On their birthday they arrive with the birthday quest instead.
  ensureBirthdayQuests(today);
  const s = useVillagers.getState();
  if (activeCount(s.quests) >= MAX_ACTIVE_QUESTS || !canOffer(id, s.quests, s.lastQuestDay, today)) return;
  const fresh = generateQuest(def, env.templates(), today);
  if (!fresh || s.quests.some((x) => x.id === fresh.id)) return;
  const q = syncDay([fresh], today, env.completionsOn(today), taskOf).quests[0];
  useVillagers.setState({ quests: [...s.quests, q], lastQuestDay: { ...s.lastQuestDay, [id]: today } });
  bus.emit('villagerQuest:offered', { quest: q });
  if (q.status === 'complete') bus.emit('villagerQuest:completed', { quest: q });
}

/** Quests that follow the player's tasks right now: ready to claim first, then today's in progress. */
export function selectTrackedQuests(s: Pick<VillagersPersisted, 'quests'>, today: DayKey = todayKey()): VillagerQuest[] {
  const ready = s.quests.filter((q) => q.status === 'complete');
  const going = s.quests.filter((q) => q.status === 'active' && q.expiresDay >= today);
  return [...ready, ...going];
}

export function claimableQuestCount(): number {
  return useVillagers.getState().quests.filter((q) => q.status === 'complete').length;
}

/* ---------------- persistence ---------------- */

/** 'offered' only exists in saves from before quests were tracked automatically; it loads as 'active'. */
const QUEST_STATUSES = new Set(['offered', 'active', 'complete', 'claimed', 'expired']);
const QUEST_KINDS = new Set(['completeCount', 'completeCategory', 'completeSize', 'clearOverdue', 'completeBeforeHour', 'completeWithSubtasks', 'goalStep', 'comboReach']);

function isRecord(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}

function num(x: unknown, d = 0): number {
  return typeof x === 'number' && Number.isFinite(x) ? x : d;
}

/** Sanitize one persisted quest; returns null when unusable. */
export function sanitizeQuest(x: unknown): VillagerQuest | null {
  if (!isRecord(x)) return null;
  const { id, villagerId, kind, status, offeredDay } = x;
  if (typeof id !== 'string' || typeof villagerId !== 'string') return null;
  if (typeof kind !== 'string' || !QUEST_KINDS.has(kind)) return null;
  if (typeof status !== 'string' || !QUEST_STATUSES.has(status)) return null;
  if (!isValidDayKey(offeredDay)) return null;
  const expiresDay = isValidDayKey(x.expiresDay) ? x.expiresDay : offeredDay;
  const reward = isRecord(x.reward) ? x.reward : {};
  const params = isRecord(x.params) ? x.params : {};
  const target = Math.max(1, Math.round(num(x.target, 1)));
  return {
    id,
    templateId: typeof x.templateId === 'string' ? x.templateId : '',
    villagerId,
    kind: kind as VillagerQuest['kind'],
    title: typeof x.title === 'string' ? x.title : 'Bonus quest',
    description: typeof x.description === 'string' ? x.description : '',
    target,
    progress: Math.max(0, Math.min(target, Math.round(num(x.progress)))),
    params: {
      ...(typeof params.category === 'string' ? { category: params.category as NonNullable<VillagerQuest['params']['category']> } : {}),
      ...(params.size === 'S' || params.size === 'M' || params.size === 'L' ? { size: params.size } : {}),
      ...(typeof params.hour === 'number' ? { hour: params.hour } : {})
    },
    reward: {
      coins: Math.max(0, num(reward.coins)),
      stars: Math.max(0, num(reward.stars)),
      xp: Math.max(0, num(reward.xp)),
      items: Array.isArray(reward.items) ? reward.items.filter((i): i is string => typeof i === 'string') : []
    },
    offeredDay,
    expiresDay,
    status: status === 'offered' ? 'active' : (status as VillagerQuest['status']),
    countedCompletionIds: Array.isArray(x.countedCompletionIds) ? x.countedCompletionIds.filter((i): i is string => typeof i === 'string') : []
  };
}

function dayMap(x: unknown): Record<string, DayKey> {
  const out: Record<string, DayKey> = {};
  if (!isRecord(x)) return out;
  for (const [k, v] of Object.entries(x)) if (isValidDayKey(v)) out[k] = v;
  return out;
}

export function sanitizePersisted(data: unknown): VillagersPersisted {
  const d = isRecord(data) ? data : {};
  const friendship: Record<string, number> = {};
  if (isRecord(d.friendship)) {
    for (const [k, v] of Object.entries(d.friendship)) if (typeof v === 'number' && Number.isFinite(v)) friendship[k] = clampFriendship(v);
  }
  const seen = new Set<string>();
  const quests: VillagerQuest[] = [];
  if (Array.isArray(d.quests)) {
    for (const raw of d.quests) {
      const q = sanitizeQuest(raw);
      if (q && !seen.has(q.id)) {
        seen.add(q.id);
        quests.push(q);
      }
    }
  }
  const milestones: Record<string, number> = {};
  if (isRecord(d.milestones)) {
    for (const [k, v] of Object.entries(d.milestones)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) milestones[k] = Math.min(10, Math.floor(v));
    }
  }
  return {
    quests,
    friendship,
    lastTalkDay: dayMap(d.lastTalkDay),
    lastQuestDay: dayMap(d.lastQuestDay),
    dailyOfferDay: isValidDayKey(d.dailyOfferDay) ? d.dailyOfferDay : null,
    milestones,
    birthdayQuestDay: dayMap(d.birthdayQuestDay)
  };
}

export function serializeVillagers(): VillagersPersisted {
  const s = useVillagers.getState();
  return {
    quests: s.quests,
    friendship: s.friendship,
    lastTalkDay: s.lastTalkDay,
    lastQuestDay: s.lastQuestDay,
    dailyOfferDay: s.dailyOfferDay,
    milestones: s.milestones,
    birthdayQuestDay: s.birthdayQuestDay
  };
}

registerSlice<VillagersPersisted>({
  key: 'villagers',
  version: 1,
  serialize: serializeVillagers,
  hydrate: (data) => {
    pendingCards = [];
    useVillagers.setState({ ...sanitizePersisted(data), talkingTo: null, dialogue: null, party: null });
  },
  reset: () => {
    pendingCards = [];
    useVillagers.setState({ ...EMPTY, talkingTo: null, dialogue: null, party: null });
  },
  validate: (d) => isRecord(d)
});

useVillagers.subscribe((s, p) => {
  if (s.quests !== p.quests || s.friendship !== p.friendship || s.lastTalkDay !== p.lastTalkDay || s.lastQuestDay !== p.lastQuestDay || s.dailyOfferDay !== p.dailyOfferDay || s.milestones !== p.milestones || s.birthdayQuestDay !== p.birthdayQuestDay) {
    markDirty();
  }
});
