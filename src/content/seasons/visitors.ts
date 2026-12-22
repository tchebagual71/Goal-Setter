/** Travelers who stop by for a day, and the tiny quests they may bring. OWNER: seasons. */
import type { VisitorDef, VisitorQuestDef } from './types';

export const VISITORS: VisitorDef[] = [
  {
    id: 'guest_odalie', name: 'Odalie', role: 'Mapmaker', species: 'owl',
    colors: { body: '#8d7fae', accent: '#f3e8d2', eyes: '#2f2a3a' },
    outfit: { top: '#33406b', hat: 'beret', hatColor: '#d9a24f' },
    voice: { pitch: 290, speed: 0.95 }, pack: '#d9a24f',
    bio: 'Draws maps of places she has not finished looking at yet.',
    ware: { itemId: 'wall_traveler_star_map', price: 520 }, souvenir: 'decor_traveler_compass',
    hello: [
      'Ah, {player}! You are on my map. A small dot, very well drawn.',
      'Hello again, {player}. The coast has moved a little. Or I have.',
      'Hold still, {player}. There. Now this spot is on the map forever.'
    ],
    sale: 'I can part with one thing today: {item}. The blank corners are included.',
    trade: 'I am filling a drawer with small finds. Swap one of yours for {item}?',
    quest: 'I chart small journeys too. Take one today, and there is something in my pack for you.',
    thanks: 'Splendid. I will mark this down as a good day, in the good ink.'
  },
  {
    id: 'guest_tumbo', name: 'Tumbo', role: 'Tinker', species: 'bear',
    colors: { body: '#7f8f9a', accent: '#e9d6b4', eyes: '#2f2a2a' },
    outfit: { top: '#b58a5a', hat: 'cap', hatColor: '#7fb0a8' },
    voice: { pitch: 165, speed: 0.9 }, pack: '#b58a5a',
    bio: 'Repairs anything that ticks, and a few things that never did.',
    ware: { itemId: 'decor_traveler_music_box', price: 480 }, souvenir: 'decor_traveler_cog_box',
    hello: [
      'Hullo, {player}! Anything squeak? Anything rattle? Anything you miss hearing rattle?',
      'There you are, {player}. I oiled your gate on the way in. It asked nicely.',
      'Hullo, {player}! My pack weighs more than I do. I would not leave a screw behind.'
    ],
    sale: 'Finished this one last night: {item}. Runs a touch slow. So does the sea.',
    trade: 'I can always use odd bits. One small find from your bag for {item}, fair?',
    quest: 'Big machines run on small turns. Do one of yours today and I will do one of mine.',
    thanks: 'Ha! Fits like it was made for you. I may have made it for you.'
  },
  {
    id: 'guest_fizzle', name: 'Fizzle', role: 'Tea peddler', species: 'fox',
    colors: { body: '#d98a7a', accent: '#fff0dc', eyes: '#3a2a2a' },
    outfit: { top: '#58a08c', hat: 'topHat', hatColor: '#a8503f' },
    voice: { pitch: 340, speed: 1.2 }, pack: '#a8503f',
    bio: 'Has a tea for every weather and a weather for every tea.',
    ware: { itemId: 'furniture_traveler_tea_trunk', price: 640 }, souvenir: 'decor_traveler_tea_tin',
    hello: [
      'The kettle said you would come by, {player}. It is usually right, and always loud.',
      '{player}! Sit, sip, stay a minute. The first cup is always on the house. Or the beach.',
      'Good steam today, {player}. That means friends, or a leak. Let us say friends.'
    ],
    sale: 'For someone with taste and a bit of floor: {item}. Watch your toes when it opens.',
    trade: 'I flavor teas with stories. Give me a little find with one, and take {item}.',
    quest: 'Tea takes four minutes. Pick a small task that takes about as long, then come back.',
    thanks: 'Lovely doing business. Drink it slowly, whatever it is.'
  },
  {
    id: 'guest_marnoo', name: 'Marnoo', role: 'Bottle-post diver', species: 'penguin',
    colors: { body: '#3f7f8f', accent: '#fdfbf5', eyes: '#22302f' },
    outfit: { top: '#ffd166', hat: 'bucketHat', hatColor: '#e35d4f' },
    voice: { pitch: 260, speed: 1.05 }, pack: '#ffd166',
    bio: 'Delivers messages in bottles, including the ones with no address.',
    ware: { itemId: 'lighting_traveler_bottle_lamp', price: 560 }, souvenir: 'decor_traveler_note_bottle',
    hello: [
      'Special delivery, {player}: one hello, slightly damp.',
      'I dove for three hours and found your name in a bottle, {player}. Spelled right and all!',
      'Ahoy, {player}! No mail today. I just like your pier.'
    ],
    sale: 'Nobody ever claimed this one: {item}. It would like a windowsill, I think.',
    trade: 'My cousins love little island things. One of your finds for {item}?',
    quest: 'Got a message for you. It says: "One thing today is plenty." Shall we prove it right?',
    thanks: 'Signed, sealed and mostly dry. Thank you!'
  },
  {
    id: 'guest_sorrelle', name: 'Sorrelle', role: 'Seed walker', species: 'deer',
    colors: { body: '#c49a76', accent: '#f1f6e2', eyes: '#33402a' },
    outfit: { top: '#6b8f5a', hat: 'flowerCrown', hatColor: '#f2a0c0' },
    voice: { pitch: 400, speed: 0.82 }, pack: '#e9c46a',
    bio: 'Walks from island to island planting things and never staying to brag.',
    ware: { itemId: 'plant_traveler_wandering_bonsai', price: 500 }, souvenir: 'plant_traveler_maybe_flower',
    hello: [
      'Oh, {player}. The grass said you were kind to it.',
      'Your island has grown since I was last here, {player}. So have you, a bit.',
      'Mind the seedling by your foot, {player}. Now you two have met.'
    ],
    sale: 'This one has been asking to settle down: {item}. I think it means here.',
    trade: 'Something small from your bag would make good company on the road. For {item}?',
    quest: 'Plant one small thing today, {player}. Any task will do. I will wait by the flowers.',
    thanks: 'It is in good hands. Good roots, too.'
  },
  {
    id: 'guest_quillby', name: 'Quillby', role: 'Pocket storyteller', species: 'mouse',
    colors: { body: '#b9a08f', accent: '#ffd9e0', eyes: '#2f2430' },
    outfit: { top: '#7a6fd0', hat: 'wizard', hatColor: '#c0455a' },
    voice: { pitch: 470, speed: 1.15 }, pack: '#c0455a',
    bio: 'Knows ninety-one stories and is always out looking for one more.',
    ware: { itemId: 'decor_traveler_puppet_theater', price: 600 }, souvenir: 'decor_traveler_paper_bird',
    hello: [
      'Once upon a time, {player} walked up and said hello. See? Already a good one.',
      '{player}! You are in story sixty-four. You come off very well.',
      'Chapter one: a small mouse, a big hat, and you, {player}.'
    ],
    sale: 'Every storyteller needs an understudy. {item} knows all the lines.',
    trade: 'A small find always has a story stuck to it. Trade me one for {item}?',
    quest: 'I need an ending. Finish one small thing today and tell me how it felt.',
    thanks: 'And they traded happily ever after. The end! For now.'
  }
];

/** Tiny one-day quests. Every one can be done with a single real task. */
export const VISITOR_QUESTS: VisitorQuestDef[] = [
  { id: 'any', title: 'One small thing', note: 'Finish any task today.', target: 1, categories: [] },
  { id: 'pair', title: 'Two small things', note: 'Finish any 2 tasks today.', target: 2, categories: [] },
  { id: 'care', title: 'Something kind for you', note: 'Finish a self-care or health task today.', target: 1, categories: ['self-care', 'health'] },
  { id: 'nest', title: 'A corner made nicer', note: 'Finish a home or errand task today.', target: 1, categories: ['home', 'errands'] },
  { id: 'spark', title: 'A spark of something', note: 'Finish a creative, learning or social task today.', target: 1, categories: ['creative', 'learning', 'social'] }
];

/** Coins paid with the thank-you item of a visitor's quest. */
export const VISITOR_QUEST_COINS = 40;
