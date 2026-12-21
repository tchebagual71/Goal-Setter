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
  acceptOffer,
  activeCount,
  applyCompletion,
  canOffer,
  expireQuests,
  generateQuest,
  itemChanceFor,
  pickDailyOfferers,
  revertCompletion,
  rollQuestItem,
  trimHistory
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
  /** Day the automatic daily offers were last generated. */
  dailyOfferDay: DayKey | null;
}

export interface VillagersState extends VillagersPersisted {
  talkingTo: VillagerId | null;
  dialogue: DialogueState | null;
  /** Offers the player said "maybe later" to this session (not re-pitched in talk; still in the panel). */
  declined: string[];
  acceptQuest: (id: string) => void;
  /** Politely pass on an offer (it stays in the panel until it expires tonight). */
  declineQuest: (id: string) => void;
  claimQuest: (id: string) => void;
  startTalk: (id: VillagerId) => void;
  advanceDialogue: () => void;
  /** Pick a dialogue choice (only valid on the last line). */
  choose: (choice: DialogueChoice) => void;
  endTalk: () => void;
  /** Expire stale quests and generate today's offers (idempotent per day). */
  refreshDaily: () => void;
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

function emitChanges(changes: { quest: VillagerQuest; kind: 'progress' | 'completed' | 'reopened' }[]): void {
  for (const c of changes) {
    if (c.kind === 'completed') bus.emit('villagerQuest:completed', { quest: c.quest });
    else bus.emit('villagerQuest:progress', { quest: c.quest });
  }
}

export const useVillagers = create<VillagersState>((set, get) => {
  /** Generate an offer for one villager if allowed. Returns the new quest. */
  const offerFor = (def: VillagerDef, today: DayKey): VillagerQuest | null => {
    const s = get();
    if (!canOffer(def.id, s.quests, s.lastQuestDay, today)) return null;
    const q = generateQuest(def, env.templates(), today);
    if (!q || s.quests.some((x) => x.id === q.id)) return null;
    set({ quests: [...s.quests, q], lastQuestDay: { ...s.lastQuestDay, [def.id]: today } });
    bus.emit('villagerQuest:offered', { quest: q });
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

  return {
    ...EMPTY,
    talkingTo: null,
    dialogue: null,
    declined: [],

    refreshDaily: () => {
      const today = todayKey();
      const { quests, expired } = expireQuests(get().quests, today);
      if (expired.length > 0 || quests.length !== get().quests.length) set({ quests });
      if (get().dailyOfferDay === today) return;
      set({ dailyOfferDay: today });
      const s = get();
      const eligible = env
        .villagers()
        .filter((v) => env.isUnlocked(v.id) && canOffer(v.id, s.quests, s.lastQuestDay, today))
        .map((v) => v.id);
      for (const id of pickDailyOfferers(eligible, today)) {
        const def = findVillager(id);
        if (def) offerFor(def, today);
      }
    },

    acceptQuest: (id) => {
      const today = todayKey();
      const next = acceptOffer(get().quests, id, today, env.tasksToday());
      if (!next) return;
      set({ quests: next });
      const q = next.find((x) => x.id === id);
      if (q) bus.emit('villagerQuest:accepted', { quest: q });
    },

    declineQuest: (id) => {
      const q = get().quests.find((x) => x.id === id);
      if (!q || q.status !== 'offered' || get().declined.includes(id)) return;
      set({ declined: [...get().declined, id] });
    },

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
      get().refreshDaily();
      if (activeCount(get().quests) < MAX_ACTIVE_QUESTS) offerFor(def, today);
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
          active: mine.find((q) => q.status === 'active') ?? null,
          offer: mine.find((q) => q.status === 'offered' && q.expiresDay >= today && !s.declined.includes(q.id)) ?? null,
          canAccept: activeCount(s.quests) < MAX_ACTIVE_QUESTS,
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
        case 'acceptQuest': {
          if (choice.questId) get().acceptQuest(choice.questId);
          const ok = get().quests.some((q) => q.id === choice.questId && q.status === 'active');
          const prefix = ok ? 'Yay! I\'ll be cheering for you. Check Bonus Quests anytime.' : 'Looks like your quest list is full. Maybe another time!';
          set({ dialogue: farewellDialogue(d.villagerId, prefix) });
          break;
        }
        case 'declineQuest': {
          if (choice.questId) get().declineQuest(choice.questId);
          set({ dialogue: farewellDialogue(d.villagerId, 'No worries! The offer stands until tonight.') });
          break;
        }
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
  const { quests, changes } = applyCompletion(useVillagers.getState().quests, record, task);
  if (changes.length === 0) return;
  useVillagers.setState({ quests });
  emitChanges(changes);
}

export function handleUncompleted(record: CompletionRecord): void {
  const { quests, changes } = revertCompletion(useVillagers.getState().quests, record);
  if (changes.length === 0) return;
  useVillagers.setState({ quests });
  emitChanges(changes);
}

/** Offer a quest from a newly arrived villager (if they can offer today). */
export function offerFromNewVillager(id: VillagerId): void {
  const def = findVillager(id);
  if (!def) return;
  const s = useVillagers.getState();
  const today = todayKey();
  if (!canOffer(id, s.quests, s.lastQuestDay, today)) return;
  const q = generateQuest(def, env.templates(), today);
  if (!q) return;
  useVillagers.setState({ quests: [...s.quests, q], lastQuestDay: { ...s.lastQuestDay, [id]: today } });
  bus.emit('villagerQuest:offered', { quest: q });
}

export function claimableQuestCount(): number {
  return useVillagers.getState().quests.filter((q) => q.status === 'complete').length;
}

/* ---------------- persistence ---------------- */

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
    status: status as VillagerQuest['status'],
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
