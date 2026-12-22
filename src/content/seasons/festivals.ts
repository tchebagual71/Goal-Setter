/** The eight festivals of the Tidy Isles: two per season, one per island theme. OWNER: seasons. */
import type { ItemId } from '../../core/types';
import { FESTIVAL_ITEM_SETS } from '../items/festival';
import type { FestivalDef, FestivalStallItem } from './types';

/** Token prices by rarity; a full quest line (28 tokens) covers most of a stall (29 to 35). */
const TOKENS = { common: 3, uncommon: 5, rare: 8, epic: 10, legendary: 12 } as const;
const stall = (key: keyof typeof FESTIVAL_ITEM_SETS): FestivalStallItem[] =>
  FESTIVAL_ITEM_SETS[key].map((i): FestivalStallItem => ({ itemId: i.id as ItemId, tokens: TOKENS[i.rarity] })).sort((a, b) => a.tokens - b.tokens);

export const FESTIVALS: FestivalDef[] = [
  {
    id: 'petal-parade', name: 'Petal Parade', islandId: 'blossom-key', season: 'spring', startOffset: 24, days: 7,
    tagline: 'The orchards let go, all at once.',
    description: 'For one week the petals come down faster than anyone can sweep, so nobody sweeps. We parade instead.',
    palette: { main: '#f7a8c4', second: '#fff2b8', third: '#8cc97a', glow: '#ffb0cc' },
    dressing: ['outdoor_festival_petal_arch', 'lighting_festival_petal_lantern'],
    stall: stall('petal'),
    steps: [
      { id: 'first', kind: 'count', target: 1, title: 'Toss the first petal', note: 'Finish any task.', tokens: 2 },
      { id: 'care', kind: 'category', target: 1, categories: ['self-care', 'health'], title: 'Stop and smell something', note: 'Finish a self-care or health task.', tokens: 4 },
      { id: 'make', kind: 'category', target: 2, categories: ['creative', 'social'], title: 'Decorate the float', note: 'Finish 2 creative or social tasks.', tokens: 5 },
      { id: 'days', kind: 'days', target: 3, title: 'Join the parade', note: 'Finish something on 3 different days.', tokens: 5 },
      { id: 'goal', kind: 'goalStep', target: 1, title: 'Lead the way', note: 'Finish a goal step, or any big task.', tokens: 6 },
      { id: 'many', kind: 'count', target: 8, title: 'A basket for everyone', note: 'Finish 8 tasks during the festival.', tokens: 6 }
    ],
    greetings: {
      cheerful: 'Happy Petal Parade, {player}! I have petals in my pockets, my hat and my lunch!',
      sleepy: 'Petal Parade, {player}... I lay down for a minute and now I am a hill of petals. Cozy.',
      sporty: 'Petal Parade! I am doing laps and catching petals. Current score: eleven. {catchphrase}!',
      bookish: 'It is Petal Parade, {player}. I pressed one in every chapter so spring can find its place.',
      grumpy: 'Petals. In the porridge again. Fine. Happy Petal Parade, {player}. It is pretty.',
      dreamy: 'It is the Petal Parade, {player}. The sky is writing letters and dropping all of them.',
      fancy: 'Welcome to the Petal Parade, darling {player}. Pink is not a color this week, it is a duty.',
      shy: 'Um, happy Petal Parade, {player}. I saved you the roundest petal. It is only small.'
    }
  },
  {
    id: 'seedling-fair', name: 'Seedling Fair', islandId: 'sprout-cove', season: 'spring', startOffset: 66, days: 7,
    tagline: 'Everything big started in a little pot.',
    description: 'Neighbors swap seeds, compare radishes and hand ribbons to anything that is trying its best.',
    palette: { main: '#9bd77a', second: '#ffd166', third: '#6c9bd2', glow: '#ffe08a' },
    dressing: ['plant_festival_giant_sprout', 'outdoor_festival_friendly_scarecrow'],
    stall: stall('seedling'),
    steps: [
      { id: 'first', kind: 'count', target: 1, title: 'Plant one seed', note: 'Finish any task.', tokens: 2 },
      { id: 'care', kind: 'category', target: 1, categories: ['self-care', 'health'], title: 'Water yourself first', note: 'Finish a self-care or health task.', tokens: 4 },
      { id: 'home', kind: 'category', target: 2, categories: ['home', 'errands'], title: 'Tidy the seed trays', note: 'Finish 2 home or errand tasks.', tokens: 5 },
      { id: 'days', kind: 'days', target: 3, title: 'A little every day', note: 'Finish something on 3 different days.', tokens: 5 },
      { id: 'goal', kind: 'goalStep', target: 1, title: 'Feed the big one', note: 'Finish a goal step, or any big task.', tokens: 6 },
      { id: 'many', kind: 'count', target: 8, title: 'A whole garden row', note: 'Finish 8 tasks during the festival.', tokens: 6 }
    ],
    greetings: {
      cheerful: 'Welcome to the Seedling Fair, {player}! Everything gets a ribbon! You get a ribbon!',
      sleepy: 'It is the Seedling Fair... seeds nap for weeks and then win prizes. My heroes, {player}.',
      sporty: 'Seedling Fair, {player}! I carried nine sacks of soil and called it a warm-up. {catchphrase}!',
      bookish: 'Happy Seedling Fair, {player}. I labeled every pot. Twice. One says "surprise".',
      grumpy: 'Seedling Fair. My radish came second. I am not discussing it. Yours looks good, {player}.',
      dreamy: 'At the Seedling Fair I listen to the pots, {player}. You can nearly hear them deciding.',
      fancy: 'The Seedling Fair, {player}! Even the soil is dressed up. I dusted it myself.',
      shy: 'Happy Seedling Fair, {player}. My sprout is tiny, but, um, it leaned toward you just now.'
    }
  },
  {
    id: 'little-boat-regatta', name: 'Little Boat Regatta', islandId: 'pebble-shoals', season: 'summer', startOffset: 18, days: 7,
    tagline: 'If it floats, it races. If it sinks, it dives.',
    description: 'Boats made of crates, teacups and optimism. Everyone crosses the line in the end, and everyone gets a shell.',
    palette: { main: '#5cc6c6', second: '#ffffff', third: '#e76f6f', glow: '#ffe08a' },
    dressing: ['decor_festival_toy_sailboat', 'lighting_festival_buoy_lamp'],
    stall: stall('regatta'),
    steps: [
      { id: 'first', kind: 'count', target: 1, title: 'Push off from the pier', note: 'Finish any task.', tokens: 2 },
      { id: 'care', kind: 'category', target: 1, categories: ['self-care', 'health'], title: 'Drift for a while', note: 'Finish a self-care or health task.', tokens: 4 },
      { id: 'crew', kind: 'category', target: 2, categories: ['health', 'social'], title: 'Gather a crew', note: 'Finish 2 health or social tasks.', tokens: 5 },
      { id: 'small', kind: 'size', target: 3, sizes: ['S'], title: 'Three quick strokes', note: 'Finish 3 small tasks.', tokens: 5 },
      { id: 'goal', kind: 'goalStep', target: 1, title: 'Round the far buoy', note: 'Finish a goal step, or any big task.', tokens: 6 },
      { id: 'many', kind: 'count', target: 8, title: 'Bring the whole fleet home', note: 'Finish 8 tasks during the festival.', tokens: 6 }
    ],
    greetings: {
      cheerful: 'Regatta week, {player}! My boat is a teacup! It sank twice and I waved both times!',
      sleepy: 'My regatta plan is to float, {player}. So far I am winning at floating.',
      sporty: 'Little Boat Regatta, {player}! I built three boats in case I need to race myself!',
      bookish: 'Welcome to the regatta, {player}. I read up on sails. Mine is a page I had two copies of.',
      grumpy: 'Regatta. Everybody is wet and cheerful. I patched six hulls. You are welcome, {player}.',
      dreamy: 'The little boats look like thoughts leaving on a trip, {player}. Happy regatta.',
      fancy: 'Regatta season, {player}! My boat has curtains. Speed is for boats without curtains.',
      shy: 'Happy regatta, {player}. I named my boat after you. I hope that is, um, all right.'
    }
  },
  {
    id: 'ember-glow', name: 'Ember Glow Days', islandId: 'ember-mesa', season: 'summer', startOffset: 61, days: 7,
    tagline: 'Long evenings, warm clay, slow stories.',
    description: 'The kilns stay lit all week. Throw a pot, tell a story, and watch the cliffs turn every kind of orange.',
    palette: { main: '#e9965b', second: '#ffd166', third: '#58b9c9', glow: '#ff9a4a' },
    dressing: ['lighting_festival_fire_bowl', 'decor_festival_painted_pot'],
    stall: stall('ember'),
    steps: [
      { id: 'first', kind: 'count', target: 1, title: 'Light the first coal', note: 'Finish any task.', tokens: 2 },
      { id: 'care', kind: 'category', target: 1, categories: ['self-care', 'health'], title: 'Warm your hands', note: 'Finish a self-care or health task.', tokens: 4 },
      { id: 'shape', kind: 'category', target: 2, categories: ['creative', 'learning'], title: 'Shape some clay', note: 'Finish 2 creative or learning tasks.', tokens: 5 },
      { id: 'variety', kind: 'variety', target: 3, title: 'Paint every stripe', note: 'Finish tasks from 3 different categories.', tokens: 5 },
      { id: 'goal', kind: 'goalStep', target: 1, title: 'Fire up the big kiln', note: 'Finish a goal step, or any big task.', tokens: 6 },
      { id: 'many', kind: 'count', target: 8, title: 'Keep the embers going', note: 'Finish 8 tasks during the festival.', tokens: 6 }
    ],
    greetings: {
      cheerful: 'Ember Glow Days, {player}! I made a pot! It is also a hat! Nobody planned that!',
      sleepy: 'Ember Glow Days, {player}. Warm rock, warm air, warm blanket. I may never get up.',
      sporty: 'Happy Ember Glow! I hauled clay up the mesa twice, {player}. Stories count as cooldown.',
      bookish: 'At Ember Glow everyone tells one true story, {player}. I have footnotes ready for mine.',
      grumpy: 'Ember Glow. The fire is a decent size. I built it. Sit down, {player}, you look busy.',
      dreamy: 'The embers are tiny towns at night, {player}. I have been waving to the mayors.',
      fancy: 'Ember Glow, {player}! Everyone looks good by firelight. Some of us look magnificent.',
      shy: 'Happy Ember Glow Days, {player}. My pot came out wobbly. You can, um, have it if you like.'
    }
  },
  {
    id: 'mushroom-moon', name: 'Mushroom Moon', islandId: 'mossy-hollow', season: 'autumn', startOffset: 22, days: 7,
    tagline: 'The moon is round and so is everything else.',
    description: 'Under the roundest moon of autumn the mushrooms glow and the whole forest hums along, mostly in tune.',
    palette: { main: '#e76f6f', second: '#fdf6e9', third: '#6daf5c', glow: '#7fe0c0' },
    dressing: ['lighting_festival_glowcaps', 'furniture_festival_toadstool'],
    stall: stall('moon'),
    steps: [
      { id: 'first', kind: 'count', target: 1, title: 'Hum the first note', note: 'Finish any task.', tokens: 2 },
      { id: 'care', kind: 'category', target: 1, categories: ['self-care', 'health'], title: 'Sit under the moon', note: 'Finish a self-care or health task.', tokens: 4 },
      { id: 'forage', kind: 'category', target: 2, categories: ['learning', 'errands'], title: 'Go foraging', note: 'Finish 2 learning or errand tasks.', tokens: 5 },
      { id: 'days', kind: 'days', target: 3, title: 'Three glowing nights', note: 'Finish something on 3 different days.', tokens: 5 },
      { id: 'goal', kind: 'goalStep', target: 1, title: 'Find the giant one', note: 'Finish a goal step, or any big task.', tokens: 6 },
      { id: 'many', kind: 'count', target: 8, title: 'Fill the ring', note: 'Finish 8 tasks during the festival.', tokens: 6 }
    ],
    greetings: {
      cheerful: 'Happy Mushroom Moon, {player}! Hum with me! Any note! That one! That one was great!',
      sleepy: 'Mushroom Moon, {player}. Even the forest dims its lights. Finally, a sensible festival.',
      sporty: 'Mushroom Moon run tonight, {player}! We go by glowcap light. Mind the snails, they are ahead.',
      bookish: 'Fun fact for Mushroom Moon, {player}: a ring of them is one friend holding its own hands.',
      grumpy: 'Mushroom Moon. Too much humming. I only do the low part, {player}. Somebody has to.',
      dreamy: 'The moon is just the highest mushroom, {player}. Happy Mushroom Moon.',
      fancy: 'For Mushroom Moon one wears spots, {player}. Large ones. Restraint is for other weeks.',
      shy: 'Happy Mushroom Moon, {player}. It is nice when it is dark and everyone is, um, soft.'
    }
  },
  {
    id: 'lantern-drift', name: 'Lantern Drift', islandId: 'lantern-bay', season: 'autumn', startOffset: 66, days: 7,
    tagline: 'One small light for every thank-you.',
    description: 'We set lanterns on the water for people, days and small things that went right. By midnight the bay is full.',
    palette: { main: '#e35d4f', second: '#ffb43b', third: '#4f6d8f', glow: '#ffb43b' },
    dressing: ['outdoor_festival_wish_tree', 'lighting_festival_lantern_boat'],
    stall: stall('lantern'),
    steps: [
      { id: 'first', kind: 'count', target: 1, title: 'Fold a paper boat', note: 'Finish any task.', tokens: 2 },
      { id: 'care', kind: 'category', target: 1, categories: ['self-care', 'health'], title: 'A lantern for yourself', note: 'Finish a self-care or health task.', tokens: 4 },
      { id: 'thanks', kind: 'category', target: 2, categories: ['social', 'home'], title: 'Lanterns for your people', note: 'Finish 2 social or home tasks.', tokens: 5 },
      { id: 'variety', kind: 'variety', target: 3, title: 'Every color on the water', note: 'Finish tasks from 3 different categories.', tokens: 5 },
      { id: 'goal', kind: 'goalStep', target: 1, title: 'Light the lighthouse', note: 'Finish a goal step, or any big task.', tokens: 6 },
      { id: 'many', kind: 'count', target: 8, title: 'Fill the bay', note: 'Finish 8 tasks during the festival.', tokens: 6 }
    ],
    greetings: {
      cheerful: 'It is Lantern Drift, {player}! I made one for you! And one for your shoes! They work hard!',
      sleepy: 'Lantern Drift, {player}. Slow little lights going nowhere in a hurry. My kind of parade.',
      sporty: 'Lantern Drift, {player}! I swam mine out past the pier. It was already doing fine without me.',
      bookish: 'For Lantern Drift I wrote my thank-yous out in full, {player}. My lantern is rather heavy.',
      grumpy: 'Lantern Drift. I made one lantern. No, I will not say who it is for, {player}. Hmph. You.',
      dreamy: 'Tonight the bay has more stars than the sky does, {player}. Happy Lantern Drift.',
      fancy: 'Lantern Drift, {player}. Red silk, gold trim, a little gratitude. The perfect outfit.',
      shy: 'Happy Lantern Drift, {player}. It is easier to say thank you with a, um, lantern.'
    }
  },
  {
    id: 'snowglow-week', name: 'Snowglow Week', islandId: 'frostberry-isle', season: 'winter', startOffset: 26, days: 7,
    tagline: 'The longest nights get the best lights.',
    description: 'Ice lanterns on every step and cocoa on every stove, right across the turn of the season. Come in, it is warm.',
    palette: { main: '#7f9fd0', second: '#ffffff', third: '#d24a6a', glow: '#ffd98a' },
    dressing: ['decor_festival_snow_friend', 'lighting_festival_ice_lantern'],
    stall: stall('snowglow'),
    steps: [
      { id: 'first', kind: 'count', target: 1, title: 'Light one ice lantern', note: 'Finish any task.', tokens: 2 },
      { id: 'care', kind: 'category', target: 1, categories: ['self-care', 'health'], title: 'Cocoa, sitting down', note: 'Finish a self-care or health task.', tokens: 4 },
      { id: 'nest', kind: 'category', target: 2, categories: ['home', 'social'], title: 'Make room by the stove', note: 'Finish 2 home or social tasks.', tokens: 5 },
      { id: 'small', kind: 'size', target: 3, sizes: ['S'], title: 'Three snowflakes', note: 'Finish 3 small tasks.', tokens: 5 },
      { id: 'goal', kind: 'goalStep', target: 1, title: 'Build the tall snow friend', note: 'Finish a goal step, or any big task.', tokens: 6 },
      { id: 'many', kind: 'count', target: 8, title: 'Glow up the whole path', note: 'Finish 8 tasks during the festival.', tokens: 6 }
    ],
    greetings: {
      cheerful: 'Happy Snowglow Week, {player}! I built a snow friend and introduced it to everyone!',
      sleepy: 'Snowglow Week, {player}. The nights are long on purpose. For blankets. I checked.',
      sporty: 'Snowglow Week, {player}! Sled goes down, legs go up, repeat until cocoa. {catchphrase}!',
      bookish: 'Snowglow Week is one chapter long and has cocoa in every scene, {player}. Do come in.',
      grumpy: 'Snowglow. I shoveled the path. And yours. Do not make it a thing, {player}.',
      dreamy: 'In Snowglow Week the snow remembers the sun, {player}. That is what the glow is.',
      fancy: 'Snowglow Week, {player}! Ice lanterns are simply jewelry for doorsteps.',
      shy: 'Happy Snowglow Week, {player}. I left a small lantern by your path. In case it was dark.'
    }
  },
  {
    id: 'starwish-nights', name: 'Starwish Nights', islandId: 'starfall-atoll', season: 'winter', startOffset: 75, days: 7,
    tagline: 'Look up. Something is on its way down.',
    description: 'A week of falling stars. We lie on rugs, point a lot, and wish for things we have already half begun.',
    palette: { main: '#7a6fd0', second: '#ffe9a8', third: '#9fd8f0', glow: '#ffdf6b' },
    dressing: ['lighting_festival_star_mobile', 'furniture_festival_wish_telescope'],
    stall: stall('starwish'),
    steps: [
      { id: 'first', kind: 'count', target: 1, title: 'Spot the first star', note: 'Finish any task.', tokens: 2 },
      { id: 'care', kind: 'category', target: 1, categories: ['self-care', 'health'], title: 'Lie back and look up', note: 'Finish a self-care or health task.', tokens: 4 },
      { id: 'chart', kind: 'category', target: 2, categories: ['learning', 'work'], title: 'Chart the sky', note: 'Finish 2 learning or work tasks.', tokens: 5 },
      { id: 'days', kind: 'days', target: 3, title: 'Three clear nights', note: 'Finish something on 3 different days.', tokens: 5 },
      { id: 'goal', kind: 'goalStep', target: 1, title: 'Wish for the big one', note: 'Finish a goal step, or any big task.', tokens: 6 },
      { id: 'many', kind: 'count', target: 8, title: 'Name a constellation', note: 'Finish 8 tasks during the festival.', tokens: 6 }
    ],
    greetings: {
      cheerful: 'Starwish Nights, {player}! I wished you would come by and look! Look! It works!',
      sleepy: 'A festival you attend lying down, {player}. Starwish Nights. Somebody finally listened.',
      sporty: 'Starwish Nights, {player}! I tried to outrun a falling star. We called it a tie.',
      bookish: 'By my notes, {player}, wishes made during Starwish Nights work best with a short list.',
      grumpy: 'Starwish Nights. My neck hurts from looking up. Worth it. Do not quote me, {player}.',
      dreamy: 'It is Starwish Nights, {player}. If one lands near you, ask how the trip was.',
      fancy: 'Starwish Nights, {player}. The sky wore sequins. I feel we should respond in kind.',
      shy: 'Happy Starwish Nights, {player}. I used my wish already. It was a, um, nice one for you.'
    }
  }
];
