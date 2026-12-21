/** Small fixture content used by the villagers tests (not shipped content). */
import type { CompletionRecord, DialogueLine, ItemDef, RewardBreakdown, VillagerDef, VillagerQuestTemplate } from '../core/types';
import type { BirthdayLines, FriendshipLines, FriendshipTier } from '../content';
import type { VillagerEnv } from './env';

export function fixtureVillager(over: Partial<VillagerDef> = {}): VillagerDef {
  return {
    id: 'v_test',
    name: 'Testy',
    species: 'bear',
    personality: 'cheerful',
    islandId: 'sprout-cove',
    unlockStars: 0,
    colors: { body: '#c99a6b', accent: '#f3dcc0', eyes: '#3a2a22' },
    outfit: { top: '#8fd3c7', hat: 'beanie', hatColor: '#f28bb0' },
    voice: { pitch: 300, speed: 1 },
    catchphrase: 'yay-yay',
    favoriteCategory: 'health',
    bio: 'A fixture bear.',
    birthday: { month: 1, day: 2 },
    ...over
  };
}

export const FIXTURE_LINES: DialogueLine[] = [
  { id: 'g1', context: 'greeting', text: 'Hello {player}!' },
  { id: 'g2', context: 'greeting', personality: 'cheerful', text: 'Hiya {player}, {catchphrase}' },
  { id: 'g3', context: 'greeting', personality: 'grumpy', text: 'Hmph.' },
  { id: 'g4', context: 'greeting', villagerId: 'v_test', text: 'It is me, {villager}!' },
  { id: 't1', context: 'taskCompleted', text: 'You did {task}!' },
  { id: 't2', context: 'taskCompleted', text: 'Great job!' },
  { id: 'f1', context: 'farewell', text: 'Bye {player}.' },
  { id: 'gc1', context: 'goalCompleted', text: 'You built {task}!' },
  { id: 'lm1', context: 'landmark', text: 'What a landmark!' }
];

export const FIXTURE_TEMPLATES: VillagerQuestTemplate[] = [
  { id: 'q_count', kind: 'completeCount', title: 'Finish {count} task{s}', description: 'Any tasks count.', targetRange: [2, 4], reward: { coins: 30, stars: 1, itemChance: 0.5 }, personalities: [] },
  { id: 'q_cat', kind: 'completeCategory', title: 'Do {count} {category} task{s}', description: 'Stay on theme.', targetRange: [1, 2], reward: { coins: 40, stars: 1, itemChance: 0.2 }, personalities: ['cheerful', 'sporty'] },
  { id: 'q_overdue', kind: 'clearOverdue', title: 'Clear {count} overdue task{s}', description: 'Old ones count double in my heart.', targetRange: [1, 1], reward: { coins: 50, stars: 2, itemChance: 0.3 }, personalities: ['grumpy'] },
  { id: 'q_combo', kind: 'comboReach', title: 'Reach a {count}-task combo', description: 'Keep it going.', targetRange: [3, 3], reward: { coins: 60, stars: 2, itemChance: 0.4 }, personalities: [] }
];

export const FIXTURE_GIFTS: ItemDef[] = [
  { id: 'decor_tiny_star', name: 'Tiny Star', category: 'decor', rarity: 'common', description: 'Twinkles.', price: 0, unlockStars: 0, sources: ['gift'], iconColor: '#ffd166' }
];

export function fixtureReward(over: Partial<RewardBreakdown> = {}): RewardBreakdown {
  return {
    coins: 10,
    stars: 1,
    xp: 10,
    items: [],
    base: { coins: 10, stars: 1, xp: 10 },
    bonuses: [],
    comboMultiplier: 1,
    tasksToday: 1,
    streakDays: 1,
    drop: null,
    ...over
  };
}

let recordN = 0;
export function fixtureRecord(over: Partial<CompletionRecord> = {}): CompletionRecord {
  recordN++;
  return {
    id: `rec_${recordN}`,
    taskId: `task_${recordN}`,
    taskTitle: 'Water plants',
    category: 'home',
    size: 'M',
    goalId: null,
    wasOverdue: false,
    at: new Date(2026, 5, 15, 10).getTime(),
    dayKey: '2026-06-15',
    reward: fixtureReward(),
    spawnedTaskId: null,
    ...over
  };
}

/* ---------------- friendship & birthdays ---------------- */

export const FIXTURE_TIERS: FriendshipTier[] = [
  { id: 'friend', hearts: 3, name: 'Friends' },
  { id: 'close', hearts: 6, name: 'Close friends' },
  { id: 'best', hearts: 10, name: 'Best friends' }
];

export const FIXTURE_FRIEND_LINES: FriendshipLines = {
  friend: ['Friend one, {player}.', 'Friend two.', 'Friend three.'],
  close: ['Close one.', 'Close two.', 'Close three.'],
  best: ['Best one, {player}!', 'Best two.', 'Best three.'],
  gifts: ['Friends! Take this {item}.', 'Close friends! Take this {item}.', 'Best friends! Take this {item}, {player}.']
};

export const FIXTURE_BIRTHDAY_LINES: BirthdayLines = {
  greeting: 'It is my birthday, {player}!',
  wish: 'My wish: a couple of your tasks.',
  party: 'Party time, {player}!',
  keepsake: 'A party favor: {item}.'
};

export const FIXTURE_KEEPSAKES = ['decor_keep_1', 'decor_keep_2', 'outfit_keep_3'];
export const FIXTURE_BIRTHDAY_KEEPSAKES = ['decor_bday_a', 'decor_bday_b'];

/** Friendship and birthday content for tests whose `../content` is mocked away. */
export function fixtureSocialEnv(): Pick<VillagerEnv, 'tiers' | 'friendshipLines' | 'friendshipKeepsake' | 'birthdayLines' | 'birthdayKeepsakes' | 'isKeepsake' | 'isOutfit'> {
  return {
    tiers: () => FIXTURE_TIERS,
    friendshipLines: () => FIXTURE_FRIEND_LINES,
    friendshipKeepsake: (_def, tier) => FIXTURE_KEEPSAKES[tier],
    birthdayLines: () => FIXTURE_BIRTHDAY_LINES,
    birthdayKeepsakes: () => FIXTURE_BIRTHDAY_KEEPSAKES,
    isKeepsake: (id) => FIXTURE_KEEPSAKES.includes(id) || FIXTURE_BIRTHDAY_KEEPSAKES.includes(id),
    isOutfit: (id) => id.startsWith('outfit_')
  };
}
