/**
 * Villagers store: quests, friendship, talk state and dialogue. Persisted as the 'villagers' slice.
 */
import { create } from 'zustand';
import type { CompletionRecord, DayKey, DialogueContext, Task, VillagerDef, VillagerId, VillagerQuest } from '../core/types';
import { bus } from '../core/events';
import { markDirty, registerSlice } from '../core/save';
import { isValidDayKey, now, todayKey } from '../core/time';
import { env, findVillager } from './env';
import { chooseLine, isBirthday, type Tokens } from './logic/lines';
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

export const FRIENDSHIP_MAX = 100;
export const FRIENDSHIP_TALK = 5;
export const FRIENDSHIP_QUEST = 10;

export interface DialogueState {
  villagerId: VillagerId;
  lines: string[];
  index: number;
  choices?: DialogueChoice[];
}

export interface VillagersPersisted {
  quests: VillagerQuest[];
  friendship: Record<VillagerId, number>;
  lastTalkDay: Record<VillagerId, DayKey>;
  lastQuestDay: Record<VillagerId, DayKey>;
  /** Day the automatic daily quests were last generated. */
  dailyOfferDay: DayKey | null;
}

export interface VillagersState extends VillagersPersisted {
  talkingTo: VillagerId | null;
  dialogue: DialogueState | null;
  /** Hand over the reward of a finished quest (the only step the player takes: tracking is automatic). */
  claimQuest: (id: string) => void;
  startTalk: (id: VillagerId) => void;
  advanceDialogue: () => void;
  /** Pick a dialogue choice (only valid on the last line). */
  choose: (choice: DialogueChoice) => void;
  endTalk: () => void;
  /** Expire stale quests, start today's quests (once per day) and credit today's completions to them. */
  refreshDaily: () => void;
  /** Re-credit today's completions to today's quests (cheap; safe to call any time). */
  syncQuests: () => void;
}

const EMPTY: VillagersPersisted = { quests: [], friendship: {}, lastTalkDay: {}, lastQuestDay: {}, dailyOfferDay: null };

export function clampFriendship(n: number): number {
  return Math.max(0, Math.min(FRIENDSHIP_MAX, Math.round(n)));
}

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

  const addFriendship = (id: VillagerId, amount: number) => {
    const f = get().friendship;
    set({ friendship: { ...f, [id]: clampFriendship((f[id] ?? 0) + amount) } });
  };

  const farewellDialogue = (villagerId: VillagerId, prefix?: string): DialogueState | null => {
    const def = findVillager(villagerId);
    if (!def) return null;
    const lines = prefix ? [prefix, lineFor(def, 'farewell')] : [lineFor(def, 'farewell')];
    return { villagerId, lines, index: 0 };
  };

  /** `quietFor`: the villager the player is talking to right now, who will say "it is done" in person. */
  const refresh = (quietFor?: VillagerId): void => {
    const today = todayKey();
    const { quests, expired } = expireQuests(get().quests, today);
    if (expired.length > 0 || quests.length !== get().quests.length) set({ quests });
    get().syncQuests();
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

    syncQuests: () => {
      const today = todayKey();
      const res = syncDay(get().quests, today, env.completionsOn(today), taskOf);
      if (!res.touched) return;
      set({ quests: res.quests });
      emitChanges(res.changes);
    },

    refreshDaily: () => refresh(),

    claimQuest: (id) => {
      const q = get().quests.find((x) => x.id === id);
      if (!q || q.status !== 'complete') return;
      const itemId = rollQuestItem(itemChanceFor(q, env.templates()), env.giftTable(), env.random);
      const reward = { ...q.reward, items: itemId ? [...q.reward.items, itemId] : [...q.reward.items] };
      const claimed: VillagerQuest = { ...q, status: 'claimed', reward };
      set({ quests: trimHistory(get().quests.map((x) => (x.id === id ? claimed : x))) });
      addFriendship(q.villagerId, FRIENDSHIP_QUEST);
      const def = findVillager(q.villagerId);
      bus.emit('villagerQuest:claimed', { quest: claimed });
      bus.emit('reward:grant', { source: 'villagerQuest', reward, label: def ? `${def.name}'s quest: ${q.title}` : q.title });
    },

    startTalk: (id) => {
      const def = findVillager(id);
      if (!def) return;
      if (get().talkingTo) get().endTalk();
      const today = todayKey();
      refresh(id);
      if (activeCount(get().quests) < MAX_ACTIVE_QUESTS) offerFor(def, today, true);
      const s = get();
      const mine = s.quests.filter((q) => q.villagerId === id);
      const conv = buildConversation(
        {
          today,
          hour: env.hour(),
          season: env.season(),
          birthday: isBirthday(def, now()),
          openTaskCount: env.openTasks().length,
          lastTalkDay: s.lastTalkDay[id] ?? null,
          complete: mine.find((q) => q.status === 'complete') ?? null,
          active: mine.find((q) => q.status === 'active' && q.expiresDay >= today) ?? null,
          rng: env.random
        },
        (ctx, extra) => lineFor(def, ctx, extra)
      );
      if (s.lastTalkDay[id] !== today) addFriendship(id, FRIENDSHIP_TALK);
      set({
        lastTalkDay: { ...get().lastTalkDay, [id]: today },
        talkingTo: id,
        dialogue: { villagerId: id, lines: conv.steps.map((st) => st.text), index: 0, choices: conv.choices }
      });
      bus.emit('villager:talkStart', { villagerId: id });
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
          if (choice.questId) get().claimQuest(choice.questId);
          const claimed = get().quests.some((q) => q.id === choice.questId && q.status === 'claimed');
          const thanks = claimed ? `Thank you so much, ${env.playerName()}! Enjoy your reward.` : undefined;
          set({ dialogue: farewellDialogue(d.villagerId, thanks) });
          break;
        }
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
  const s = useVillagers.getState();
  const today = todayKey();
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
  return {
    quests,
    friendship,
    lastTalkDay: dayMap(d.lastTalkDay),
    lastQuestDay: dayMap(d.lastQuestDay),
    dailyOfferDay: isValidDayKey(d.dailyOfferDay) ? d.dailyOfferDay : null
  };
}

export function serializeVillagers(): VillagersPersisted {
  const s = useVillagers.getState();
  return { quests: s.quests, friendship: s.friendship, lastTalkDay: s.lastTalkDay, lastQuestDay: s.lastQuestDay, dailyOfferDay: s.dailyOfferDay };
}

registerSlice<VillagersPersisted>({
  key: 'villagers',
  version: 1,
  serialize: serializeVillagers,
  hydrate: (data) => useVillagers.setState({ ...sanitizePersisted(data), talkingTo: null, dialogue: null }),
  reset: () => useVillagers.setState({ ...EMPTY, talkingTo: null, dialogue: null }),
  validate: (d) => isRecord(d)
});

useVillagers.subscribe((s, p) => {
  if (s.quests !== p.quests || s.friendship !== p.friendship || s.lastTalkDay !== p.lastTalkDay || s.lastQuestDay !== p.lastQuestDay || s.dailyOfferDay !== p.dailyOfferDay) {
    markDirty();
  }
});
