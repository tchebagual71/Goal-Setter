/**
 * Tidy Isles — shared contract types.
 * OWNER: lead (src/core). Modules import from here; only the lead edits this file.
 * See docs/CONTRACTS.md for the prose version and rules.
 */

/* ------------------------------------------------------------------ */
/* Primitive ids                                                       */
/* ------------------------------------------------------------------ */

/** Local calendar day key, 'YYYY-MM-DD' in the player's local timezone. */
export type DayKey = string;
/** Epoch milliseconds. */
export type Millis = number;

export const ISLAND_IDS = [
  'sprout-cove',
  'blossom-key',
  'pebble-shoals',
  'mossy-hollow',
  'lantern-bay',
  'frostberry-isle',
  'ember-mesa',
  'starfall-atoll'
] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
/** Somewhere decor can be placed: an island's garden area, or the inside of the player's home. */
export type PlaceId = IslandId | 'home';
/** Where the player is: out on the current island, or inside their home (on Sprout Cove). */
export type WorldLocation = 'island' | 'home';
/** Home construction stage, built by finishing real tasks: 0 staked plot, 1 foundation, 2 timber frame, 3 finished cottage. */
export type HomeStage = 0 | 1 | 2 | 3;

export type VillagerId = string;
export type ItemId = string;
export type TaskId = string;
export type GoalId = string;

/* ------------------------------------------------------------------ */
/* Quests: tasks & goals (owned by src/quests)                         */
/* ------------------------------------------------------------------ */

export const TASK_CATEGORIES = ['home', 'work', 'health', 'learning', 'social', 'errands', 'creative', 'self-care'] as const;
export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export type TaskSize = 'S' | 'M' | 'L';

export type RecurrenceKind = 'daily' | 'weekdays' | 'weekly' | 'monthly';
export interface Recurrence {
  kind: RecurrenceKind;
  /** Every N units (days for daily, weeks for weekly, months for monthly). >= 1. Ignored for 'weekdays'. */
  interval: number;
  /** For 'weekly': which weekdays (0=Sun..6=Sat). Empty/undefined = same weekday as due date. */
  daysOfWeek?: number[];
  /** For 'monthly': the intended day of month (1..31), so "the 31st" survives short months. Defaults to the due date's day. */
  dayOfMonth?: number;
  /** Optional last day of the series (inclusive): no occurrence is created after it. Absent = repeats without end. */
  until?: DayKey;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export type TaskStatus = 'open' | 'done';

export interface Task {
  id: TaskId;
  title: string;
  notes: string;
  /** Optional due date (local day). */
  dueDate: DayKey | null;
  /**
   * Optional time of day on `dueDate`, local, 24h "HH:MM" (e.g. "15:00"). Only ever set together with a due date.
   * It orders tasks within a day and feeds reminders; a passed time is never treated as "overdue".
   */
  dueTime?: string;
  category: TaskCategory;
  size: TaskSize;
  recurrence: Recurrence | null;
  subtasks: Subtask[];
  /** If this task is a step of a big goal. */
  goalId: GoalId | null;
  status: TaskStatus;
  createdAt: Millis;
  completedAt: Millis | null;
  /** Manual sort order inside the quest log (lower first). */
  order: number;
  /** Pinned tasks show in the HUD "next up" chip. */
  pinned: boolean;
  /**
   * "Do this today" pin for one specific local day: the task joins Today on that day only.
   * A pin from an earlier day simply lapses (it is ignored, never shown as missed).
   */
  pinnedDay?: DayKey | null;
}

export type GoalStatus = 'active' | 'complete';

export interface Goal {
  id: GoalId;
  title: string;
  notes: string;
  /** Landmark that gets built when the goal completes (LandmarkDef.id from content). */
  landmarkId: string;
  /** Island the landmark is built on. */
  islandId: IslandId;
  status: GoalStatus;
  createdAt: Millis;
  completedAt: Millis | null;
  /** Goal completion reward is granted once; re-completing after a reopen grants nothing extra. */
  rewardClaimed: boolean;
}

/** Input when the player creates a task. Missing fields get defaults. */
export interface TaskDraft {
  title: string;
  notes?: string;
  dueDate?: DayKey | null;
  /** Time of day on `dueDate`, 24h "HH:MM". Ignored without a due date. */
  dueTime?: string | null;
  category?: TaskCategory;
  size?: TaskSize;
  recurrence?: Recurrence | null;
  subtasks?: { title: string; done?: boolean }[];
  goalId?: GoalId | null;
  pinned?: boolean;
  pinnedDay?: DayKey | null;
}

export interface GoalDraft {
  title: string;
  notes?: string;
  landmarkId: string;
  islandId: IslandId;
}

/* ------------------------------------------------------------------ */
/* Rewards                                                             */
/* ------------------------------------------------------------------ */

export type RewardBonusKind =
  | 'firstOfDay'
  | 'combo'
  | 'streak'
  | 'overdueCleared'
  | 'subtasks'
  | 'goalStep'
  | 'goalComplete'
  | 'villagerQuest'
  | 'levelUp'
  | 'gift';

export interface RewardBonus {
  kind: RewardBonusKind;
  /** Human-friendly label, e.g. "Combo x1.2", "First task today!" */
  label: string;
  coins: number;
  stars: number;
  xp: number;
}

export interface RewardBundle {
  coins: number;
  stars: number;
  xp: number;
  /** Item ids granted (rare drops, gifts, quest items). */
  items: ItemId[];
}

export interface RewardBreakdown extends RewardBundle {
  base: { coins: number; stars: number; xp: number };
  bonuses: RewardBonus[];
  /** Combo multiplier applied (1 = none). */
  comboMultiplier: number;
  /** Number of tasks completed today including this one. */
  tasksToday: number;
  /** Streak length in days after this completion. */
  streakDays: number;
  /** Rare drop rolled for this completion, if any (also included in items). */
  drop: { itemId: ItemId; rarity: Rarity } | null;
}

/** Record kept for every completion; drives streaks, combos, undo and stats. */
export interface CompletionRecord {
  id: string;
  taskId: TaskId;
  taskTitle: string;
  category: TaskCategory;
  size: TaskSize;
  goalId: GoalId | null;
  wasOverdue: boolean;
  at: Millis;
  dayKey: DayKey;
  reward: RewardBreakdown;
  /** For recurring tasks: id of the next occurrence created (removed on undo). */
  spawnedTaskId: TaskId | null;
  /** Snapshot of the spawned occurrence's editable fields at creation; undo removes it only if unchanged. */
  spawnedFingerprint?: string;
}

export interface StreakState {
  /** Current streak in days (0 if none). */
  current: number;
  best: number;
  /** Day key of the last day with at least one completion. */
  lastActiveDay: DayKey | null;
  /** Grace days available (forgiving: a single missed day doesn't break the streak). */
  graceAvailable: number;
  /** True if today's streak continuation relied on a grace day. */
  usedGraceToday: boolean;
}

/* ------------------------------------------------------------------ */
/* Content definitions (data in src/content)                           */
/* ------------------------------------------------------------------ */

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Biome = 'meadow' | 'orchard' | 'beach' | 'forest' | 'harbor' | 'snow' | 'mesa' | 'crystal';

/** Procedural low-poly model description: a list of primitives, all units in meters, y up. */
export type PrimitiveShape = 'box' | 'roundedBox' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'capsule' | 'icosahedron' | 'dodecahedron';
export interface Primitive {
  shape: PrimitiveShape;
  /**
   * Size semantics by shape:
   * box/roundedBox: [w, h, d]; sphere/icosahedron/dodecahedron: [radius];
   * cylinder: [radiusTop, radiusBottom, height]; cone: [radius, height];
   * torus: [radius, tube]; capsule: [radius, length]
   */
  size: number[];
  position?: [number, number, number];
  /** Euler radians. */
  rotation?: [number, number, number];
  scale?: [number, number, number];
  /** CSS hex color '#rrggbb'. */
  color: string;
  /** Emissive glow (lamps, crystals). */
  emissive?: string;
  /** 0..1, for glass etc. */
  opacity?: number;
}
export interface ModelSpec {
  parts: Primitive[];
  /** Footprint in grid cells (1 cell = 1m) for placement and collision. */
  footprint: [number, number];
}

export interface IslandDef {
  id: IslandId;
  name: string;
  /** One-line flavor description shown on the travel map. */
  blurb: string;
  biome: Biome;
  /** Lifetime stars required to unlock (0 = start island). */
  starCost: number;
  /** Seed for procedural generation. */
  seed: number;
  /** Palette used by the world generator. */
  palette: {
    grass: string;
    grassAlt: string;
    sand: string;
    rock: string;
    water: string;
    foliage: string[];
    accent: string;
  };
  /** Ambient music mood key for the juice music system. */
  musicMood: 'breezy' | 'sunny' | 'mellow' | 'mysterious' | 'festive' | 'snowy' | 'warm' | 'dreamy';
}

export const SPECIES = ['cat', 'dog', 'bunny', 'bear', 'fox', 'frog', 'duck', 'owl', 'sheep', 'penguin', 'hamster', 'deer', 'koala', 'raccoon', 'mouse', 'pig'] as const;
export type Species = (typeof SPECIES)[number];

export const PERSONALITIES = ['cheerful', 'sleepy', 'sporty', 'bookish', 'grumpy', 'dreamy', 'fancy', 'shy'] as const;
export type Personality = (typeof PERSONALITIES)[number];

export interface VillagerDef {
  id: VillagerId;
  name: string;
  species: Species;
  personality: Personality;
  islandId: IslandId;
  /** Lifetime stars at which this villager moves in (must be >= their island's starCost). */
  unlockStars: number;
  colors: { body: string; accent: string; eyes: string };
  /** Signature outfit pieces/colors (worn by the villager model). */
  outfit: { top: string; hat: AvatarStyle<'hat'> | null; hatColor: string };
  /** Babble voice: base pitch in Hz (110..520) and speed multiplier (0.7..1.4). */
  voice: { pitch: number; speed: number };
  /** Catchphrase appended to some lines. */
  catchphrase: string;
  /** Favorite category; their bonus quests lean toward it. */
  favoriteCategory: TaskCategory;
  bio: string;
  birthday: { month: number; day: number };
}

export type DialogueContext =
  | 'greeting'
  | 'idle'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'night'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter'
  | 'taskCompleted'
  | 'bigTaskCompleted'
  | 'goalCompleted'
  | 'streak'
  | 'comboHigh'
  | 'firstTaskToday'
  | 'overdueCleared'
  | 'encourage'
  | 'noTasks'
  | 'questOffer'
  | 'questProgress'
  | 'questComplete'
  | 'gift'
  | 'welcomeNew'
  | 'comeback'
  | 'birthday'
  | 'outfitCompliment'
  | 'landmark'
  | 'home'
  | 'farewell';

export interface DialogueLine {
  id: string;
  context: DialogueContext;
  /** If set, only this personality uses it. */
  personality?: Personality;
  /** If set, only this villager uses it (overrides personality filtering). */
  villagerId?: VillagerId;
  /**
   * Text with tokens: {player} {villager} {task} {streak} {count} {island} {catchphrase} {item}.
   * Max ~140 chars so it fits a bubble.
   */
  text: string;
}

export type ItemCategory = 'furniture' | 'decor' | 'plant' | 'lighting' | 'outdoor' | 'wall' | 'tool' | 'outfit' | 'collectible';

/** Avatar outfit slots and the style keys the avatar module can render. */
export const AVATAR_STYLES = {
  hat: ['none', 'beanie', 'cap', 'strawHat', 'flowerCrown', 'beret', 'bucketHat', 'wizard', 'crown', 'bow', 'headband', 'bunnyEars', 'catEars', 'chefHat', 'topHat', 'hood'],
  hair: ['bob', 'pigtails', 'spiky', 'long', 'bun', 'curly', 'short', 'ponytail', 'buzz', 'wavy'],
  top: ['tee', 'hoodie', 'sweater', 'overalls', 'dress', 'raincoat', 'kimono', 'vest', 'tank', 'cardigan', 'puffer', 'apron'],
  bottom: ['shorts', 'pants', 'skirt', 'leggings', 'cargo', 'none'],
  shoes: ['sneakers', 'boots', 'sandals', 'slippers', 'rainBoots', 'loafers'],
  accessory: ['none', 'glasses', 'sunglasses', 'scarf', 'backpack', 'flower', 'bowtie', 'necklace', 'wings', 'cape']
} as const;
export type AvatarSlot = keyof typeof AVATAR_STYLES;
export type AvatarStyle<S extends AvatarSlot> = (typeof AVATAR_STYLES)[S][number];
/** Slots that are equippable outfit items (hair is customization, not an item). */
export type OutfitSlot = Exclude<AvatarSlot, 'hair'>;

export type OutfitPattern = 'plain' | 'stripes' | 'dots' | 'checker' | 'stars' | 'hearts' | 'flowers';

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  rarity: Rarity;
  description: string;
  /** Coin price in the shop. 0 = not sold (drop/gift/quest only). */
  price: number;
  /** Lifetime stars needed before it appears in the shop. */
  unlockStars: number;
  /** Where it can be obtained. `blossom` = offered only as a Star Blossom reward (the post-200★ track). */
  sources: ('shop' | 'drop' | 'gift' | 'quest' | 'starter' | 'level' | 'blossom')[];
  /** Seasonal shop availability; undefined = all year. */
  seasons?: Season[];
  /** Placeable items (furniture/decor/plant/lighting/outdoor/wall/collectible) have a model. */
  model?: ModelSpec;
  /** Outfit items. */
  outfit?: {
    slot: OutfitSlot;
    style: string; // one of AVATAR_STYLES[slot]; typed loosely so data files stay simple, validated by tests
    color: string;
    accent: string;
    pattern: OutfitPattern;
  };
  /** Tools unlock world interactions. */
  tool?: { kind: ToolKind };
  /** Collectibles: which daily tool spot yields this item. */
  spot?: SpotKind;
  /** Small emoji-free glyph color used for UI icons when no model render exists. */
  iconColor: string;
}

export interface LandmarkDef {
  id: string;
  name: string;
  description: string;
  model: ModelSpec;
  /** Lifetime stars needed to choose this landmark for a goal. */
  unlockStars: number;
}

export type VillagerQuestKind =
  | 'completeCount' // complete N tasks today
  | 'completeCategory' // complete N tasks of params.category
  | 'completeSize' // complete N tasks of params.size
  | 'clearOverdue' // complete N overdue tasks
  | 'completeBeforeHour' // complete N tasks before params.hour
  | 'completeWithSubtasks' // complete N tasks that had subtasks
  | 'goalStep' // complete N tasks that belong to a goal
  | 'comboReach'; // reach a combo of N tasks in one day

export interface VillagerQuestTemplate {
  id: string;
  kind: VillagerQuestKind;
  /** Title with tokens {count} {category} {size} {hour}. */
  title: string;
  description: string;
  targetRange: [number, number];
  params?: { category?: TaskCategory; size?: TaskSize; hour?: number };
  reward: { coins: number; stars: number; itemChance: number };
  /** Personalities that like to offer it (empty = any). */
  personalities: Personality[];
}

export interface ContentPack {
  islands: IslandDef[];
  villagers: VillagerDef[];
  items: ItemDef[];
  landmarks: LandmarkDef[];
  dialogue: DialogueLine[];
  questTemplates: VillagerQuestTemplate[];
}

/* ------------------------------------------------------------------ */
/* Villager quests (runtime, owned by src/villagers)                   */
/* ------------------------------------------------------------------ */

export type VillagerQuestStatus = 'offered' | 'active' | 'complete' | 'claimed' | 'expired';
export interface VillagerQuest {
  id: string;
  templateId: string;
  villagerId: VillagerId;
  kind: VillagerQuestKind;
  title: string;
  description: string;
  target: number;
  progress: number;
  params: { category?: TaskCategory; size?: TaskSize; hour?: number };
  reward: RewardBundle;
  offeredDay: DayKey;
  /** Quest expires at end of this day (inclusive). */
  expiresDay: DayKey;
  status: VillagerQuestStatus;
  /** Completion record ids that counted toward progress (so undo can subtract). */
  countedCompletionIds: string[];
}

/* ------------------------------------------------------------------ */
/* Progression (runtime, owned by src/progression)                     */
/* ------------------------------------------------------------------ */

export type UnlockKind = 'island' | 'villager' | 'landmark' | 'shopTier' | 'feature';
export interface UnlockNode {
  id: string; // e.g. 'island:blossom-key', 'villager:v_pip', 'feature:decorate'
  kind: UnlockKind;
  targetId: string;
  label: string;
  starCost: number;
}

export interface PlacedItem {
  uid: string;
  itemId: ItemId;
  /** The island whose garden area holds the item, or 'home' for the inside of the player's home. */
  islandId: PlaceId;
  /** Grid cell center in world meters (integers). */
  x: number;
  z: number;
  /** Rotation in quarter turns 0..3. */
  rot: 0 | 1 | 2 | 3;
}

export interface BuiltLandmark {
  goalId: GoalId;
  landmarkId: string;
  islandId: IslandId;
  /** Index into the island layout's landmarkSlots. */
  slot: number;
  goalTitle: string;
  builtAt: Millis;
}

/* ------------------------------------------------------------------ */
/* Avatar (runtime, owned by src/avatar)                               */
/* ------------------------------------------------------------------ */

export interface AvatarLook {
  name: string;
  skin: string;
  hairStyle: AvatarStyle<'hair'>;
  hairColor: string;
  eyeColor: string;
  blush: boolean;
}
export type EquippedOutfit = Record<OutfitSlot, ItemId | null>;

export type AvatarAnim = 'idle' | 'walk' | 'run' | 'cheer' | 'wave' | 'sit' | 'talk';

/* ------------------------------------------------------------------ */
/* World (runtime, owned by src/world)                                 */
/* ------------------------------------------------------------------ */

export interface Vec2 {
  x: number;
  z: number;
}

export interface IslandLayout {
  islandId: IslandId;
  /** Approximate radius of walkable land in meters. */
  radius: number;
  playerSpawn: Vec2;
  dock: Vec2;
  shop: Vec2;
  plaza: Vec2;
  /** Spawn/home points for villagers (at least 6). */
  villagerSpots: Vec2[];
  /** Spots reserved for goal landmarks (at least 6). */
  landmarkSlots: Vec2[];
  /** Center of the player's home plot (Sprout Cove only). The door faces +Z, toward the camera. */
  home?: Vec2;
  /** Rectangular area (cell coords, inclusive) where the player may place decor. */
  decorArea: { minX: number; maxX: number; minZ: number; maxZ: number };
}

/** Daily tool spots in the world (bugs to net, fish to catch, dig spots, flowers to water). */
export type ToolKind = 'net' | 'rod' | 'watering-can' | 'shovel' | 'camera' | 'umbrella';
export type SpotKind = 'bug' | 'fish' | 'dig' | 'flower';
export const SPOT_TOOL: Record<SpotKind, ToolKind> = { bug: 'net', fish: 'rod', dig: 'shovel', flower: 'watering-can' };

export interface GameClock {
  /** Local hour as a fraction 0..24. */
  hour: number;
  dayKey: DayKey;
  season: Season;
  /** 0 = midnight dark, 1 = noon bright. */
  daylight: number;
  phase: 'dawn' | 'day' | 'dusk' | 'night';
}

/* ------------------------------------------------------------------ */
/* Settings & UI (owned by src/core)                                   */
/* ------------------------------------------------------------------ */

export interface Settings {
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  voiceVolume: number; // 0..1
  haptics: boolean;
  reducedMotion: boolean;
  /** 'auto' follows prefers-reduced-motion. */
  motionPreference: 'auto' | 'full' | 'reduced';
  hemisphere: 'north' | 'south';
  /** Graphics quality; 'auto' adapts to frame rate. */
  quality: 'auto' | 'low' | 'high';
  textSpeed: 'slow' | 'normal' | 'fast' | 'instant';
  onboarded: boolean;
  playerNameSet: boolean;
}

export type PanelId =
  | 'questLog'
  | 'taskEditor'
  | 'goals'
  | 'wardrobe'
  | 'shop'
  | 'catalog'
  | 'inventory'
  | 'starTree'
  | 'travel'
  | 'villagerQuests'
  | 'settings'
  | 'stats';

export interface Toast {
  id: string;
  text: string;
  tone: 'info' | 'reward' | 'success' | 'warn';
  /** Optional action button (e.g. Undo). */
  action?: { label: string; run: () => void };
  ttlMs: number;
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

export const SAVE_VERSION = 1;
export interface SaveFile {
  game: 'tidy-isles';
  version: number;
  savedAt: Millis;
  /** One entry per registered persist slice, keyed by slice key. */
  slices: Record<string, { version: number; data: unknown }>;
}
