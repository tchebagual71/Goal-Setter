/**
 * Typed global event bus. OWNER: lead (src/core).
 * Modules communicate side effects through these events instead of importing each other's internals.
 */
import type {
  BuiltLandmark,
  CompletionRecord,
  Goal,
  HomeStage,
  IslandId,
  ItemId,
  PanelId,
  PlaceId,
  RewardBundle,
  SpotKind,
  Task,
  UnlockNode,
  WorldLocation,
  VillagerId,
  VillagerQuest
} from './types';

export interface GameEvents {
  /* quests */
  'task:added': { task: Task };
  'task:updated': { task: Task };
  'task:deleted': { task: Task };
  /** Fired AFTER the quests store committed the completion. `record.reward` is the full breakdown. */
  'task:completed': { task: Task; record: CompletionRecord };
  /** Fired when a completion is undone. Listeners must revert what they did for `record`. */
  'task:uncompleted': { task: Task; record: CompletionRecord };
  'subtask:toggled': { task: Task; subtaskId: string; done: boolean };
  'goal:added': { goal: Goal };
  'goal:updated': { goal: Goal };
  'goal:deleted': { goal: Goal };
  /** All tasks of a goal are done. Progression builds the landmark. */
  'goal:completed': { goal: Goal; reward: RewardBundle };
  /** A completed goal was reopened by undoing one of its tasks (landmark stays, never punish). */
  'goal:reopened': { goal: Goal };
  'streak:changed': { current: number; best: number; usedGrace: boolean };

  /* progression */
  /** Any reward granted outside a task completion (villager quest, level up, gift). Progression applies it. */
  'reward:grant': { source: 'villagerQuest' | 'levelUp' | 'gift' | 'goal' | 'onboarding'; reward: RewardBundle; label: string };
  'wallet:changed': { coins: number; stars: number; lifetimeStars: number; xp: number; level: number };
  'level:up': { level: number; reward: RewardBundle };
  'unlock:available': { node: UnlockNode };
  'unlock:claimed': { node: UnlockNode };
  'item:acquired': { itemId: ItemId; source: 'shop' | 'drop' | 'gift' | 'quest' | 'starter' | 'level'; isNew: boolean };
  'item:placed': { uid: string; itemId: ItemId; islandId: PlaceId };
  /** The player's home reached a new construction stage (lifetime completed tasks crossed a threshold). */
  'home:stageChanged': { stage: HomeStage; previous: HomeStage };
  'landmark:built': { landmark: BuiltLandmark };
  'gift:received': { itemId: ItemId; fromVillagerId: VillagerId | null; message: string };
  'shop:purchased': { itemId: ItemId; price: number };

  /* villagers */
  'villager:talkStart': { villagerId: VillagerId };
  'villager:talkEnd': { villagerId: VillagerId };
  'villagerQuest:offered': { quest: VillagerQuest };
  'villagerQuest:accepted': { quest: VillagerQuest };
  'villagerQuest:progress': { quest: VillagerQuest };
  'villagerQuest:completed': { quest: VillagerQuest };
  'villagerQuest:claimed': { quest: VillagerQuest };

  /* world */
  'world:islandChanged': { from: IslandId | null; to: IslandId };
  /** The player stepped into or out of their home. */
  'world:locationChanged': { location: WorldLocation };
  /** Ground tapped/clicked at world coords (only fired when not consumed by an object). */
  'world:groundTap': { x: number; z: number };
  'world:shopTap': Record<string, never>;
  'world:dockTap': Record<string, never>;
  'world:landmarkTap': { goalId: string };
  /** Player used a tool on a daily spot. Progression resolves the collectible and emits item:acquired. */
  'world:spotUsed': { spotId: string; kind: SpotKind; islandId: IslandId };

  /* avatar */
  'avatar:outfitChanged': { slot: string; itemId: ItemId | null };

  /* ui */
  'ui:panelOpened': { panel: PanelId };
  'ui:panelClosed': { panel: PanelId };
  /** Requests the juice module to play a UI sound (decoupled click feedback). */
  'ui:sfx': { name: SfxName };

  /* juice */
  'celebration:start': { kind: CelebrationKind };
  'celebration:end': { kind: CelebrationKind };

  /* system */
  'save:loaded': { fresh: boolean };
  'save:written': { at: number };
  'save:imported': Record<string, never>;
  'save:reset': Record<string, never>;
  'day:changed': { dayKey: string };
}

export type CelebrationKind = 'task' | 'bigTask' | 'goal' | 'levelUp' | 'unlock' | 'questClaim' | 'gift' | 'purchase' | 'home';

export const SFX_NAMES = [
  'tap',
  'open',
  'close',
  'toggle',
  'add',
  'complete',
  'undo',
  'coin',
  'star',
  'drop',
  'rareDrop',
  'levelUp',
  'unlock',
  'purchase',
  'error',
  'footstep',
  'splash',
  'gift',
  'questOffer',
  'questComplete',
  'equip',
  'place',
  'pickup',
  'travel',
  'chime',
  'pop',
  'whoosh'
] as const;
export type SfxName = (typeof SFX_NAMES)[number];

type Handler<T> = (payload: T) => void;

class EventBus<E extends object> {
  private handlers = new Map<keyof E, Set<Handler<never>>>();

  on<K extends keyof E>(type: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(type, handler);
  }

  once<K extends keyof E>(type: K, handler: Handler<E[K]>): () => void {
    const off = this.on(type, (p) => {
      off();
      handler(p);
    });
    return off;
  }

  off<K extends keyof E>(type: K, handler: Handler<E[K]>): void {
    this.handlers.get(type)?.delete(handler as Handler<never>);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const h of [...set]) {
      try {
        (h as Handler<E[K]>)(payload);
      } catch (err) {
        console.error(`[events] handler for "${String(type)}" threw`, err);
      }
    }
  }

  clear(): void {
    this.handlers.clear();
  }
}

export const bus = new EventBus<GameEvents>();
export type { EventBus };
