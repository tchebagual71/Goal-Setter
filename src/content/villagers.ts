/** The 20 villagers of the Tidy Isles. OWNER: content agent. */
import type { VillagerDef } from '../core/types';

export const GUIDE_ID = 'v_pemmi';

export const VILLAGERS: VillagerDef[] = [
  /* ---------------- Sprout Cove (0★) ---------------- */
  {
    id: 'v_pemmi', name: 'Pemmi', species: 'duck', personality: 'cheerful', islandId: 'sprout-cove', unlockStars: 0,
    colors: { body: '#fff4c2', accent: '#f4a259', eyes: '#3d2f2a' },
    outfit: { top: '#8fd3c7', hat: 'cap', hatColor: '#ffd166' },
    voice: { pitch: 430, speed: 1.25 }, catchphrase: 'quack-tastic',
    favoriteCategory: 'errands',
    bio: 'The cove\'s self-appointed welcome committee. Pemmi keeps a clipboard of everyone\'s wins and reads it aloud at sunset.',
    birthday: { month: 4, day: 12 }
  },
  {
    id: 'v_rufflo', name: 'Rufflo', species: 'sheep', personality: 'sleepy', islandId: 'sprout-cove', unlockStars: 0,
    colors: { body: '#f7f3ea', accent: '#b9a7d6', eyes: '#3d2f2a' },
    outfit: { top: '#b9a7d6', hat: 'beanie', hatColor: '#9bd77a' },
    voice: { pitch: 175, speed: 0.75 }, catchphrase: 'mm, cozy',
    favoriteCategory: 'self-care',
    bio: 'A fluffy dozer who believes every big day deserves a nap in the middle. Gives the softest pep talks on the island.',
    birthday: { month: 11, day: 3 }
  },
  {
    id: 'v_dashka', name: 'Dashka', species: 'dog', personality: 'sporty', islandId: 'sprout-cove', unlockStars: 5,
    colors: { body: '#e3b98f', accent: '#ffffff', eyes: '#2f2a2a' },
    outfit: { top: '#e76f6f', hat: 'headband', hatColor: '#ffffff' },
    voice: { pitch: 310, speed: 1.3 }, catchphrase: 'go go go',
    favoriteCategory: 'health',
    bio: 'Jogs laps around the cove at dawn and counts every finished task as a rep. Has never met a goal she would not cheer for.',
    birthday: { month: 6, day: 21 }
  },

  /* ---------------- Blossom Key (10★) ---------------- */
  {
    id: 'v_quimby', name: 'Quimby', species: 'bunny', personality: 'dreamy', islandId: 'blossom-key', unlockStars: 10,
    colors: { body: '#fbe1ea', accent: '#c3b1e1', eyes: '#4a3b5c' },
    outfit: { top: '#f9c6d8', hat: 'flowerCrown', hatColor: '#f7a8c4' },
    voice: { pitch: 450, speed: 0.85 }, catchphrase: 'la-dee-dum',
    favoriteCategory: 'creative',
    bio: 'Writes poems on fallen petals and leaves them where someone might need one. Thinks clouds are just sky daydreams.',
    birthday: { month: 3, day: 28 }
  },
  {
    id: 'v_saffi', name: 'Saffi', species: 'cat', personality: 'fancy', islandId: 'blossom-key', unlockStars: 12,
    colors: { body: '#f2d0a9', accent: '#a8d5e2', eyes: '#2f6b5a' },
    outfit: { top: '#f7e1f0', hat: 'beret', hatColor: '#a8d5e2' },
    voice: { pitch: 360, speed: 1.0 }, catchphrase: 'simply divine',
    favoriteCategory: 'home',
    bio: 'An elegant orchard cat who arranges fruit by color and teacups by mood. Believes a tidy shelf is a tidy mind.',
    birthday: { month: 9, day: 14 }
  },
  {
    id: 'v_hobnob', name: 'Hobnob', species: 'bear', personality: 'grumpy', islandId: 'blossom-key', unlockStars: 16,
    colors: { body: '#b58a6a', accent: '#e8d3a8', eyes: '#2f2a2a' },
    outfit: { top: '#8a9a5b', hat: 'strawHat', hatColor: '#f2d38a' },
    voice: { pitch: 130, speed: 0.85 }, catchphrase: 'hmph, fine',
    favoriteCategory: 'home',
    bio: 'Grumbles about the petals in his porridge, then quietly prunes every tree on the key. Secretly keeps a jar of thank-you notes.',
    birthday: { month: 1, day: 30 }
  },

  /* ---------------- Pebble Shoals (25★) ---------------- */
  {
    id: 'v_wendle', name: 'Wendle', species: 'penguin', personality: 'sporty', islandId: 'pebble-shoals', unlockStars: 25,
    colors: { body: '#4a5a72', accent: '#fdfbf5', eyes: '#2f2a2a' },
    outfit: { top: '#5cc6c6', hat: 'bucketHat', hatColor: '#ffd166' },
    voice: { pitch: 290, speed: 1.2 }, catchphrase: 'splash on',
    favoriteCategory: 'health',
    bio: 'A champion belly-slider who swims to the far buoy every morning. Insists warm-ups count as half the workout.',
    birthday: { month: 7, day: 8 }
  },
  {
    id: 'v_coralie', name: 'Coralie', species: 'frog', personality: 'cheerful', islandId: 'pebble-shoals', unlockStars: 28,
    colors: { body: '#9fdc9a', accent: '#ffc2a8', eyes: '#2f2a2a' },
    outfit: { top: '#ffc2a8', hat: 'bow', hatColor: '#f28bb0' },
    voice: { pitch: 400, speed: 1.2 }, catchphrase: 'ribbit-yay',
    favoriteCategory: 'social',
    bio: 'Runs the tidepool tour and greets every crab by name. Throws a tiny party for any accomplishment, however small.',
    birthday: { month: 8, day: 2 }
  },
  {
    id: 'v_ploof', name: 'Ploof', species: 'hamster', personality: 'shy', islandId: 'pebble-shoals', unlockStars: 33,
    colors: { body: '#f6d3a8', accent: '#ffffff', eyes: '#3d2f2a' },
    outfit: { top: '#bfe3f0', hat: null, hatColor: '#bfe3f0' },
    voice: { pitch: 500, speed: 0.8 }, catchphrase: 'um, yay',
    favoriteCategory: 'learning',
    bio: 'Collects smooth pebbles and hides one in each friend\'s pocket for luck. Speaks softly, notices everything.',
    birthday: { month: 5, day: 17 }
  },

  /* ---------------- Mossy Hollow (45★) ---------------- */
  {
    id: 'v_fennick', name: 'Fennick', species: 'fox', personality: 'bookish', islandId: 'mossy-hollow', unlockStars: 45,
    colors: { body: '#e9965b', accent: '#fdf6e9', eyes: '#2f2a2a' },
    outfit: { top: '#6daf5c', hat: 'hood', hatColor: '#4f9e5a' },
    voice: { pitch: 270, speed: 0.95 }, catchphrase: 'footnote: wow',
    favoriteCategory: 'learning',
    bio: 'Keeps a lending library inside a hollow stump. Can recommend the perfect book for any mood, including "procrastinating".',
    birthday: { month: 10, day: 9 }
  },
  {
    id: 'v_grizzwold', name: 'Grizzwold', species: 'raccoon', personality: 'grumpy', islandId: 'mossy-hollow', unlockStars: 52,
    colors: { body: '#9aa0a6', accent: '#4a4f55', eyes: '#2f2a2a' },
    outfit: { top: '#8a6247', hat: 'bucketHat', hatColor: '#6f8f4a' },
    voice: { pitch: 150, speed: 0.9 }, catchphrase: 'eh, not bad',
    favoriteCategory: 'errands',
    bio: 'Fixes broken things with a scowl and returns them with a bow on top. Pretends not to enjoy compliments.',
    birthday: { month: 2, day: 22 }
  },

  /* ---------------- Lantern Bay (70★) ---------------- */
  {
    id: 'v_tavi', name: 'Tavi', species: 'owl', personality: 'bookish', islandId: 'lantern-bay', unlockStars: 70,
    colors: { body: '#c9a98a', accent: '#f4e7d3', eyes: '#3b2f6b' },
    outfit: { top: '#4f6d8f', hat: 'topHat', hatColor: '#3d474d' },
    voice: { pitch: 250, speed: 0.9 }, catchphrase: 'hoo, splendid',
    favoriteCategory: 'work',
    bio: 'The harbormaster, who logs every boat and every lantern. Believes a good list is a love letter to your future self.',
    birthday: { month: 12, day: 5 }
  },
  {
    id: 'v_zinnow', name: 'Zinnow', species: 'pig', personality: 'cheerful', islandId: 'lantern-bay', unlockStars: 76,
    colors: { body: '#f7b8c4', accent: '#ffe3a3', eyes: '#2f2a2a' },
    outfit: { top: '#ffb43b', hat: 'chefHat', hatColor: '#ffffff' },
    voice: { pitch: 380, speed: 1.2 }, catchphrase: 'oink-credible',
    favoriteCategory: 'social',
    bio: 'Runs the dumpling stall by the pier and names a new recipe after every regular. Laughs loud enough to light lanterns.',
    birthday: { month: 6, day: 4 }
  },
  {
    id: 'v_velvetta', name: 'Velvetta', species: 'mouse', personality: 'fancy', islandId: 'lantern-bay', unlockStars: 84,
    colors: { body: '#d9d2e0', accent: '#f7c6e8', eyes: '#3b2f4a' },
    outfit: { top: '#b03a5b', hat: 'crown', hatColor: '#ffcf3f' },
    voice: { pitch: 470, speed: 1.05 }, catchphrase: 'how marvelous',
    favoriteCategory: 'creative',
    bio: 'A tiny designer with enormous taste who sews lantern silks into gowns. Says every outfit is a celebration you wear.',
    birthday: { month: 4, day: 30 }
  },

  /* ---------------- Frostberry Isle (100★) ---------------- */
  {
    id: 'v_nubbin', name: 'Nubbin', species: 'koala', personality: 'sleepy', islandId: 'frostberry-isle', unlockStars: 100,
    colors: { body: '#a9b2b8', accent: '#f4f4f4', eyes: '#2f2a2a' },
    outfit: { top: '#e07a7a', hat: 'beanie', hatColor: '#fdf6e9' },
    voice: { pitch: 160, speed: 0.72 }, catchphrase: 'snuggle up',
    favoriteCategory: 'self-care',
    bio: 'Brews frostberry cocoa and hibernates in short, delightful bursts. Always has an extra blanket for a friend.',
    birthday: { month: 1, day: 11 }
  },
  {
    id: 'v_aurelo', name: 'Aurelo', species: 'deer', personality: 'shy', islandId: 'frostberry-isle', unlockStars: 110,
    colors: { body: '#d9b48f', accent: '#fdf6e9', eyes: '#3d2f2a' },
    outfit: { top: '#c3e3ea', hat: null, hatColor: '#c3e3ea' },
    voice: { pitch: 420, speed: 0.8 }, catchphrase: 'oh, gosh',
    favoriteCategory: 'creative',
    bio: 'Carves tiny snow sculptures at night and leaves them for others to find. Blushes when caught being kind.',
    birthday: { month: 12, day: 19 }
  },

  /* ---------------- Ember Mesa (140★) ---------------- */
  {
    id: 'v_pazo', name: 'Pazo', species: 'dog', personality: 'sporty', islandId: 'ember-mesa', unlockStars: 140,
    colors: { body: '#c97b5a', accent: '#f3d3a1', eyes: '#2f2a2a' },
    outfit: { top: '#58b9c9', hat: 'cap', hatColor: '#e9965b' },
    voice: { pitch: 280, speed: 1.35 }, catchphrase: 'full steam',
    favoriteCategory: 'work',
    bio: 'Hikes the mesa trails before sunrise and coaches anyone who wants to tackle their own big climb.',
    birthday: { month: 8, day: 27 }
  },
  {
    id: 'v_ruddle', name: 'Ruddle', species: 'bear', personality: 'shy', islandId: 'ember-mesa', unlockStars: 155,
    colors: { body: '#a0603f', accent: '#f3d3a1', eyes: '#2f2a2a' },
    outfit: { top: '#f3d3a1', hat: 'strawHat', hatColor: '#e3b97c' },
    voice: { pitch: 190, speed: 0.78 }, catchphrase: 'if you like',
    favoriteCategory: 'home',
    bio: 'A gentle giant who throws clay pots by the hot spring. Hands out his "wobbly" pots as gifts, which are everyone\'s favorites.',
    birthday: { month: 9, day: 1 }
  },

  /* ---------------- Starfall Atoll (190★) ---------------- */
  {
    id: 'v_selenne', name: 'Selenne', species: 'cat', personality: 'dreamy', islandId: 'starfall-atoll', unlockStars: 190,
    colors: { body: '#e9e3fb', accent: '#9fd8f0', eyes: '#5a4fb0' },
    outfit: { top: '#c3b1e1', hat: 'wizard', hatColor: '#5a4fb0' },
    voice: { pitch: 480, speed: 0.82 }, catchphrase: 'starry-eyed',
    favoriteCategory: 'self-care',
    bio: 'Names every star that falls on the atoll and keeps the list in a moonlit journal. Believes everyone has a constellation.',
    birthday: { month: 2, day: 14 }
  },
  {
    id: 'v_orbin', name: 'Orbin', species: 'frog', personality: 'bookish', islandId: 'starfall-atoll', unlockStars: 200,
    colors: { body: '#8fb6d9', accent: '#e9e3fb', eyes: '#2f2a2a' },
    outfit: { top: '#3b3a7a', hat: 'beret', hatColor: '#ffcf3f' },
    voice: { pitch: 240, speed: 0.95 }, catchphrase: 'by my charts',
    favoriteCategory: 'learning',
    bio: 'An astronomer frog who maps the crystal tides. Thinks the best discoveries come from asking one more question.',
    birthday: { month: 11, day: 24 }
  }
];
