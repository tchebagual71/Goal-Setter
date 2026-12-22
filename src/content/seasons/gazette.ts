/**
 * Copy for the weekly Island Gazette. OWNER: seasons.
 * Only ever celebrates: no comparisons with other weeks, nothing about what was not done.
 * Tokens: {title} (task, goal or item), {name} (villager or island), {count}.
 */
import type { GazetteMomentKind } from './types';

export const GAZETTE_HEADLINES: { busy: string[]; gentle: string[]; quiet: string[] } = {
  busy: [
    'Island hums from shore to shore',
    'Neighbors report "a very good week"',
    'Gulls run out of things to gossip about',
    'Lanterns lit late over a full, happy week'
  ],
  gentle: [
    'Small steps, warm footprints',
    'Good things done, tea still hot',
    'Tide in, tide out, things ticked off',
    'A week with room to breathe in it'
  ],
  quiet: [
    'Quiet seas, soft light',
    'Island rests, hammocks in good order',
    'Slow week declared "extremely cozy"',
    'Nothing to report, and it was lovely'
  ]
};

export const GAZETTE_MOMENTS: Record<GazetteMomentKind, string[]> = {
  goal: [
    '"{title}" is done, and there is a landmark to prove it. People keep walking past just to look.',
    'The builders put down their hammers: "{title}" is finished. The whole island clapped.'
  ],
  friend: [
    '{name} told the whole plaza about you. The words "my friend" came up a lot.',
    'You and {name} grew closer. A keepsake changed hands and so did a very long hug.'
  ],
  island: ['The boat found a new shore: {name}. The map had to be unrolled a little further.', '{name} is open to visitors, and the first footprints on it are yours.'],
  neighbor: ['{name} moved in. The kettle has been on ever since.', 'A new light in a window: welcome home, {name}.'],
  festival: ['{name} filled the plaza with color, and you were part of it.', 'There is still bunting in the trees from {name}. Nobody wants to take it down.'],
  bigTask: ['You took on a big one: "{title}". The ground shook a little. In a good way.', 'The big one got done: "{title}". Someone rang the harbor bell.'],
  waiting: ['"{title}" had been waiting patiently, and it got its happy ending.', 'An old friend of a task, "{title}", was finally waved off from the pier.'],
  item: ['{title} turned up, and everybody wanted to see it.', 'Find of the week: {title}. It already has a favorite shelf.'],
  steady: ['"{title}" got done. It looks small on paper. It did not feel small, and we noticed.', 'Our favorite line in the harbor log: "{title}: done".'],
  quiet: ['The sea was flat as a plate and someone napped in the good hammock. A fine moment.', 'A crab crossed the whole plaza without hurrying. We watched all of it.']
};

export const GAZETTE_SIGNOFFS: string[] = [
  'That is the news. Drink some water, wave at a gull.',
  'Printed on real pretend paper. See you next week!',
  'Until next time: be as kind to yourself as you are to your plants.',
  'Letters to the editor may be left under any friendly rock.'
];
