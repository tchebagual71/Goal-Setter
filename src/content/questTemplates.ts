/**
 * Villager bonus quests. Each one wraps the player's real tasks. OWNER: content agent.
 * Text tokens: {count} {category} {size} {hour}. Write counted nouns in the plural ("{count} tasks",
 * "{count} goal steps"): the villagers module makes them agree with the count ("1 task"). Write times as
 * "before {hour}": {hour} already reads "noon" / "4pm", so never add ":00".
 * Descriptions must read well for every count in targetRange.
 */
import type { VillagerQuestTemplate } from '../core/types';

export const QUEST_TEMPLATES: VillagerQuestTemplate[] = [
  /* completeCount */
  {
    id: 'q_little_wins', kind: 'completeCount', title: 'Little wins: finish {count} tasks',
    description: 'Any tasks count! Small ones are wonderful.', targetRange: [1, 2],
    reward: { coins: 25, stars: 0, itemChance: 0.15 }, personalities: ['cheerful', 'shy', 'sleepy']
  },
  {
    id: 'q_busy_bee', kind: 'completeCount', title: 'Busy bee: finish {count} tasks today',
    description: 'Check off {count} tasks before the day wraps up.', targetRange: [3, 4],
    reward: { coins: 60, stars: 1, itemChance: 0.25 }, personalities: ['sporty', 'cheerful']
  },
  {
    id: 'q_marathon_day', kind: 'completeCount', title: 'Big day energy: {count} tasks',
    description: 'For a day when you feel like rolling. Rest is allowed too!', targetRange: [5, 5],
    reward: { coins: 110, stars: 2, itemChance: 0.4 }, personalities: ['sporty', 'fancy']
  },
  /* completeCategory */
  {
    id: 'q_take_care', kind: 'completeCategory', title: 'Be kind to you: {count} {category} tasks',
    description: 'Do something nice for yourself. You deserve it.', targetRange: [1, 2], params: { category: 'self-care' },
    reward: { coins: 35, stars: 0, itemChance: 0.2 }, personalities: ['sleepy', 'dreamy', 'shy']
  },
  {
    id: 'q_move_body', kind: 'completeCategory', title: 'Wiggle time: {count} {category} tasks',
    description: 'A walk, a stretch, a glass of water: it all counts.', targetRange: [1, 2], params: { category: 'health' },
    reward: { coins: 40, stars: 0, itemChance: 0.2 }, personalities: ['sporty']
  },
  {
    id: 'q_nest_tidy', kind: 'completeCategory', title: 'Cozy nest: {count} {category} tasks',
    description: 'Tidy, fix or freshen up something at home.', targetRange: [1, 3], params: { category: 'home' },
    reward: { coins: 45, stars: 1, itemChance: 0.2 }, personalities: ['fancy', 'grumpy']
  },
  {
    id: 'q_brain_snack', kind: 'completeCategory', title: 'Brain snack: {count} {category} tasks',
    description: 'Read, practice or learn something new.', targetRange: [1, 2], params: { category: 'learning' },
    reward: { coins: 40, stars: 0, itemChance: 0.25 }, personalities: ['bookish']
  },
  {
    id: 'q_make_something', kind: 'completeCategory', title: 'Make a little magic: {count} {category} tasks',
    description: 'Draw, write, build or doodle. Messy is marvelous.', targetRange: [1, 2], params: { category: 'creative' },
    reward: { coins: 40, stars: 0, itemChance: 0.3 }, personalities: ['dreamy', 'fancy']
  },
  {
    id: 'q_say_hello', kind: 'completeCategory', title: 'Friendship spark: {count} {category} tasks',
    description: 'Message a friend, call family, or plan a hangout.', targetRange: [1, 2], params: { category: 'social' },
    reward: { coins: 35, stars: 0, itemChance: 0.2 }, personalities: ['cheerful', 'shy']
  },
  {
    id: 'q_errand_run', kind: 'completeCategory', title: 'Errand run: {count} {category} tasks',
    description: 'Out and about! Every errand crossed off is a relief.', targetRange: [1, 3], params: { category: 'errands' },
    reward: { coins: 40, stars: 0, itemChance: 0.15 }, personalities: ['grumpy', 'sporty']
  },
  {
    id: 'q_desk_focus', kind: 'completeCategory', title: 'Focus mode: {count} {category} tasks',
    description: 'Knock out something from your work list. Snacks encouraged.', targetRange: [1, 3], params: { category: 'work' },
    reward: { coins: 50, stars: 1, itemChance: 0.2 }, personalities: ['bookish', 'grumpy']
  },
  /* completeSize */
  {
    id: 'q_big_one', kind: 'completeSize', title: 'Tackle the big one: {count} {size} tasks',
    description: 'Pick something chunky and give it a go. You have got this.', targetRange: [1, 1], params: { size: 'L' },
    reward: { coins: 80, stars: 2, itemChance: 0.45 }, personalities: ['sporty', 'fancy', 'grumpy']
  },
  {
    id: 'q_quick_bites', kind: 'completeSize', title: 'Quick bites: {count} {size} tasks',
    description: 'Little tasks add up fast. Pop a few!', targetRange: [2, 4], params: { size: 'S' },
    reward: { coins: 35, stars: 0, itemChance: 0.15 }, personalities: ['cheerful', 'sleepy', 'shy']
  },
  {
    id: 'q_steady_middle', kind: 'completeSize', title: 'Steady pace: {count} {size} tasks',
    description: 'Medium tasks, medium effort, maximum pride.', targetRange: [1, 2], params: { size: 'M' },
    reward: { coins: 55, stars: 1, itemChance: 0.25 }, personalities: []
  },
  /* clearOverdue */
  {
    id: 'q_ready_when_you_are', kind: 'clearOverdue', title: 'Ready when you are: {count} waiting tasks',
    description: 'Something has been patiently waiting. No rush, but it would love a hug.', targetRange: [1, 1],
    reward: { coins: 50, stars: 1, itemChance: 0.3 }, personalities: ['shy', 'sleepy', 'dreamy']
  },
  {
    id: 'q_fresh_slate', kind: 'clearOverdue', title: 'Fresh slate: clear {count} older tasks',
    description: 'Give a couple of waiting tasks their happy ending.', targetRange: [2, 3],
    reward: { coins: 90, stars: 2, itemChance: 0.4 }, personalities: ['grumpy', 'bookish']
  },
  /* completeBeforeHour */
  {
    id: 'q_early_bird', kind: 'completeBeforeHour', title: 'Early bird: {count} tasks before {hour}',
    description: 'Get going before lunchtime and float through the afternoon.', targetRange: [1, 2], params: { hour: 12 },
    reward: { coins: 45, stars: 1, itemChance: 0.2 }, personalities: ['sporty', 'cheerful', 'bookish']
  },
  {
    id: 'q_before_tea', kind: 'completeBeforeHour', title: 'Before teatime: {count} tasks before {hour}',
    description: 'Finish up before teatime, then enjoy a guilt-free cuppa.', targetRange: [1, 3], params: { hour: 16 },
    reward: { coins: 40, stars: 0, itemChance: 0.2 }, personalities: ['fancy', 'sleepy']
  },
  /* completeWithSubtasks */
  {
    id: 'q_step_by_step', kind: 'completeWithSubtasks', title: 'Step by step: {count} tasks with subtasks',
    description: 'Break something into little steps and finish every one.', targetRange: [1, 2],
    reward: { coins: 50, stars: 1, itemChance: 0.25 }, personalities: ['bookish', 'shy']
  },
  /* goalStep */
  {
    id: 'q_dream_builder', kind: 'goalStep', title: 'Dream builder: {count} goal steps',
    description: 'Move your big goals a little closer to their landmarks.', targetRange: [1, 2],
    reward: { coins: 60, stars: 1, itemChance: 0.3 }, personalities: ['dreamy', 'fancy', 'cheerful']
  },
  {
    id: 'q_landmark_push', kind: 'goalStep', title: 'Raise the rafters: {count} goal steps',
    description: 'A few steps on a goal today and the builders will throw a party.', targetRange: [2, 3],
    reward: { coins: 100, stars: 2, itemChance: 0.45 }, personalities: ['sporty', 'grumpy']
  },
  /* comboReach */
  {
    id: 'q_combo_chain', kind: 'comboReach', title: 'Combo chain: reach a {count}-task combo',
    description: 'String tasks together today and watch the multiplier climb.', targetRange: [3, 4],
    reward: { coins: 70, stars: 1, itemChance: 0.35 }, personalities: ['sporty', 'cheerful', 'fancy']
  },
  {
    id: 'q_super_combo', kind: 'comboReach', title: 'Super combo: {count} tasks in one day',
    description: 'A big, bouncy day. Only if it feels good!', targetRange: [5, 5],
    reward: { coins: 120, stars: 2, itemChance: 0.5 }, personalities: ['sporty']
  }
];
