/**
 * Friendship and birthday keepsakes. Never sold, dropped or sent as a surprise gift: a villager hands one
 * over at a friendship milestone (three per personality, one for each tier) or after their birthday quest.
 * OWNER: villagers (content entries).
 */
import type { ItemDef, ItemId, OutfitPattern, OutfitSlot, Personality, Rarity } from '../../core/types';
import { bx, cn, cy, dd, ic, model, rb, sp, tr } from '../models';
import { placeable, type PlaceableArgs } from './make';

type KeepsakeArgs = Omit<PlaceableArgs, 'price' | 'stars' | 'sources'>;
const k = (category: 'decor' | 'lighting', a: KeepsakeArgs): ItemDef => placeable(category, { ...a, price: 0, stars: 0, sources: ['quest'] });

const wear = (
  slot: OutfitSlot, style: string, key: string, name: string, color: string, accent: string, pattern: OutfitPattern, rarity: Rarity, desc: string
): ItemDef => ({
  id: `outfit_keepsake_${key}`,
  name,
  category: 'outfit',
  rarity,
  description: desc,
  price: 0,
  unlockStars: 0,
  sources: ['quest'],
  outfit: { slot, style, color, accent, pattern },
  iconColor: color
});

const CREAM = '#fdf6e9';
const GOLD = '#ffcf3f';
const WOOD = '#c99a6b';
const HALF_PI = Math.PI / 2;

const PLACEABLES: ItemDef[] = [
  /* ---- cheerful ---- */
  k('decor', {
    id: 'decor_keepsake_confetti_jar', name: 'Jar of Saved Confetti', rarity: 'uncommon',
    desc: 'Confetti swept up after your wins and saved for the next one.',
    model: model([
      cy(0.14, 0.14, 0.26, [0, 0.13, 0], '#cfeef5', { opacity: 0.55 }),
      cy(0.1, 0.12, 0.05, [0, 0.285, 0], WOOD),
      sp(0.03, [0.05, 0.08, 0.04], '#f28bb0'),
      sp(0.03, [-0.05, 0.12, -0.03], GOLD),
      sp(0.03, [0.02, 0.17, -0.05], '#8fd3c7'),
      sp(0.03, [-0.03, 0.06, 0.05], '#c3b1e1'),
      tr(0.12, 0.012, [0, 0.25, 0], '#f4a259', { rot: [HALF_PI, 0, 0] })
    ])
  }),
  k('decor', {
    id: 'decor_keepsake_high_five_trophy', name: 'High-Five Trophy', rarity: 'rare',
    desc: 'A little golden hand, forever mid high-five. Awarded for showing up.',
    model: model([
      rb(0.26, 0.06, 0.26, [0, 0.03, 0], '#8a6247'),
      cy(0.04, 0.06, 0.16, [0, 0.14, 0], GOLD),
      rb(0.16, 0.16, 0.05, [0, 0.3, 0], GOLD),
      rb(0.035, 0.12, 0.04, [-0.06, 0.43, 0], GOLD),
      rb(0.035, 0.14, 0.04, [-0.02, 0.44, 0], GOLD),
      rb(0.035, 0.14, 0.04, [0.02, 0.44, 0], GOLD),
      rb(0.035, 0.12, 0.04, [0.06, 0.43, 0], GOLD),
      rb(0.04, 0.1, 0.04, [0.11, 0.33, 0], GOLD, { rot: [0, 0, -0.6] })
    ])
  }),

  /* ---- sleepy ---- */
  k('decor', {
    id: 'decor_keepsake_nap_pillow', name: 'Pocket Nap Pillow', rarity: 'uncommon',
    desc: 'A small, very squashed pillow. It has been napped on with great care.',
    model: model([
      rb(0.42, 0.14, 0.32, [0, 0.07, 0], '#b9a7d6'),
      rb(0.3, 0.04, 0.2, [0, 0.15, 0], '#d9ccff'),
      sp(0.03, [-0.2, 0.08, 0.15], CREAM),
      sp(0.03, [0.2, 0.08, 0.15], CREAM),
      sp(0.03, [-0.2, 0.08, -0.15], CREAM),
      sp(0.03, [0.2, 0.08, -0.15], CREAM)
    ])
  }),
  k('lighting', {
    id: 'lighting_keepsake_dream_jar', name: 'Dream Jar Nightlight', rarity: 'rare',
    desc: 'A jar with one soft dream glowing inside. It hums a little at bedtime.',
    model: model([
      cy(0.13, 0.13, 0.24, [0, 0.12, 0], '#d9ccff', { opacity: 0.5 }),
      cy(0.09, 0.11, 0.05, [0, 0.265, 0], '#8a7fb0'),
      sp(0.07, [0, 0.13, 0], '#fff2b8', { emissive: '#ffe58a' }),
      ic(0.02, [0.06, 0.19, 0.03], '#ffffff', { emissive: '#ffffff' }),
      ic(0.02, [-0.05, 0.07, -0.04], '#ffffff', { emissive: '#ffffff' })
    ])
  }),

  /* ---- sporty ---- */
  k('decor', {
    id: 'decor_keepsake_first_lap_ribbon', name: 'First Lap Ribbon', rarity: 'uncommon',
    desc: 'A ribbon on a tiny stand. It says "You started", which is the hard part.',
    model: model([
      rb(0.22, 0.04, 0.16, [0, 0.02, 0], '#8a6247'),
      cy(0.012, 0.012, 0.34, [0, 0.21, -0.02], '#8a6247'),
      cy(0.09, 0.09, 0.03, [0, 0.36, 0.01], '#e76f6f', { rot: [HALF_PI, 0, 0] }),
      cy(0.055, 0.055, 0.035, [0, 0.36, 0.015], GOLD, { rot: [HALF_PI, 0, 0] }),
      bx(0.045, 0.16, 0.015, [-0.04, 0.22, 0.01], '#e76f6f', { rot: [0, 0, 0.18] }),
      bx(0.045, 0.16, 0.015, [0.04, 0.22, 0.01], '#e76f6f', { rot: [0, 0, -0.18] })
    ])
  }),
  k('decor', {
    id: 'decor_keepsake_teammate_trophy', name: 'Teammate Trophy', rarity: 'rare',
    desc: 'A cup with two handles, because nobody wins a day alone.',
    model: model([
      rb(0.24, 0.07, 0.24, [0, 0.035, 0], '#4f6d8f'),
      cy(0.03, 0.06, 0.12, [0, 0.13, 0], GOLD),
      cy(0.13, 0.07, 0.2, [0, 0.29, 0], GOLD),
      tr(0.06, 0.015, [-0.15, 0.3, 0], GOLD),
      tr(0.06, 0.015, [0.15, 0.3, 0], GOLD),
      ic(0.04, [0, 0.43, 0], '#ffffff', { emissive: '#fff2b8' })
    ])
  }),

  /* ---- bookish ---- */
  k('decor', {
    id: 'decor_keepsake_bookmark_stand', name: 'Pressed-Leaf Bookmark', rarity: 'uncommon',
    desc: 'A leaf pressed flat inside a favorite chapter, displayed on a stand.',
    model: model([
      rb(0.2, 0.04, 0.14, [0, 0.02, 0], '#6b4a3a'),
      bx(0.12, 0.34, 0.015, [0, 0.21, 0], CREAM, { rot: [-0.15, 0, 0] }),
      cn(0.04, 0.14, [0, 0.24, 0.02], '#d98a4a', { rot: [-0.15, 0, 0], scale: [1, 1, 0.2] }),
      bx(0.008, 0.1, 0.008, [0, 0.14, 0.03], '#8a6247', { rot: [-0.15, 0, 0] }),
      sp(0.02, [0, 0.4, -0.03], '#e76f6f')
    ])
  }),
  k('decor', {
    id: 'decor_keepsake_borrowed_books', name: 'Stack of Lent Books', rarity: 'rare',
    desc: 'Lent with a note: "No hurry. The best parts are underlined."',
    model: model([
      rb(0.36, 0.08, 0.26, [0, 0.04, 0], '#4f6d8f'),
      rb(0.33, 0.07, 0.24, [0.01, 0.115, 0], '#8a9a5b', { rot: [0, 0.18, 0] }),
      rb(0.3, 0.07, 0.22, [-0.01, 0.185, 0], '#c9705a', { rot: [0, -0.12, 0] }),
      bx(0.03, 0.2, 0.012, [0.08, 0.2, 0.11], GOLD),
      rb(0.14, 0.01, 0.1, [-0.02, 0.225, 0], CREAM, { rot: [0, 0.3, 0] }),
      tr(0.035, 0.008, [0.1, 0.235, -0.04], '#3d2f2a', { rot: [HALF_PI, 0, 0] }),
      tr(0.035, 0.008, [0.03, 0.235, -0.04], '#3d2f2a', { rot: [HALF_PI, 0, 0] })
    ])
  }),

  /* ---- grumpy ---- */
  k('decor', {
    id: 'decor_keepsake_mended_mug', name: 'Mended Mug', rarity: 'uncommon',
    desc: 'Cracked once, fixed with gold. Works better now. Do not make a fuss.',
    model: model([
      cy(0.12, 0.1, 0.2, [0, 0.1, 0], '#8a9a5b'),
      tr(0.06, 0.018, [0.15, 0.1, 0], '#8a9a5b'),
      cy(0.1, 0.1, 0.01, [0, 0.195, 0], '#6b4a3a'),
      bx(0.012, 0.16, 0.012, [-0.03, 0.1, 0.108], GOLD, { rot: [0, 0, 0.35] }),
      bx(0.012, 0.08, 0.012, [0.02, 0.13, 0.11], GOLD, { rot: [0, 0, -0.7] })
    ])
  }),
  k('decor', {
    id: 'decor_keepsake_thank_you_jar', name: 'Jar of Thank-You Notes', rarity: 'rare',
    desc: 'Every note you ever earned, folded small. Kept on a high shelf. No reason.',
    model: model([
      cy(0.15, 0.15, 0.3, [0, 0.15, 0], '#e3efe0', { opacity: 0.55 }),
      cy(0.13, 0.13, 0.04, [0, 0.32, 0], '#8a6247'),
      rb(0.09, 0.05, 0.06, [0.03, 0.05, 0.02], CREAM, { rot: [0, 0.5, 0.2] }),
      rb(0.09, 0.05, 0.06, [-0.04, 0.1, -0.02], '#f9c6d8', { rot: [0.2, -0.4, 0] }),
      rb(0.09, 0.05, 0.06, [0.02, 0.16, -0.03], '#fff2b8', { rot: [0, 0.9, -0.2] }),
      rb(0.09, 0.05, 0.06, [-0.02, 0.21, 0.03], '#cfeef5', { rot: [-0.2, 0.2, 0.1] }),
      bx(0.1, 0.07, 0.008, [0, 0.16, 0.152], CREAM)
    ])
  }),

  /* ---- dreamy ---- */
  k('decor', {
    id: 'decor_keepsake_petal_poem', name: 'Petal Poem Frame', rarity: 'uncommon',
    desc: 'One petal, one tiny poem, framed. It is about you, of course.',
    model: model([
      rb(0.3, 0.36, 0.04, [0, 0.2, 0], '#c3b1e1', { rot: [-0.14, 0, 0] }),
      bx(0.23, 0.29, 0.01, [0, 0.2, 0.024], CREAM, { rot: [-0.14, 0, 0] }),
      sp(0.05, [0, 0.26, 0.035], '#f7a8c4', { scale: [1, 1.4, 0.2], rot: [-0.14, 0, 0.4] }),
      bx(0.14, 0.012, 0.004, [0, 0.16, 0.045], '#8a7fb0', { rot: [-0.14, 0, 0] }),
      bx(0.1, 0.012, 0.004, [0, 0.12, 0.05], '#8a7fb0', { rot: [-0.14, 0, 0] }),
      bx(0.04, 0.2, 0.03, [0, 0.11, -0.08], '#8a7fb0', { rot: [0.5, 0, 0] })
    ])
  }),
  k('lighting', {
    id: 'lighting_keepsake_bottled_starlight', name: 'Bottle of Starlight', rarity: 'rare',
    desc: 'Starlight caught on a clear night, corked, and labeled with your name.',
    model: model([
      sp(0.14, [0, 0.14, 0], '#cfd8ff', { opacity: 0.5 }),
      cy(0.045, 0.06, 0.1, [0, 0.3, 0], '#cfd8ff', { opacity: 0.5 }),
      cy(0.05, 0.045, 0.05, [0, 0.37, 0], WOOD),
      ic(0.04, [0.02, 0.15, 0.02], '#fff2b8', { emissive: GOLD }),
      ic(0.022, [-0.05, 0.1, -0.03], '#ffffff', { emissive: '#ffffff' }),
      ic(0.022, [0.05, 0.2, -0.04], '#ffffff', { emissive: '#ffffff' }),
      bx(0.09, 0.05, 0.008, [0, 0.1, 0.135], CREAM)
    ])
  }),

  /* ---- fancy ---- */
  k('decor', {
    id: 'decor_keepsake_monogram_teacup', name: 'Monogrammed Teacup', rarity: 'uncommon',
    desc: 'A porcelain cup with your initial in gold. Pinkies up, darling.',
    model: model([
      cy(0.16, 0.16, 0.02, [0, 0.01, 0], '#f7e1f0'),
      tr(0.15, 0.01, [0, 0.022, 0], GOLD, { rot: [HALF_PI, 0, 0] }),
      cy(0.11, 0.07, 0.13, [0, 0.09, 0], '#fffaf5'),
      tr(0.045, 0.014, [0.13, 0.1, 0], '#fffaf5'),
      tr(0.108, 0.008, [0, 0.152, 0], GOLD, { rot: [HALF_PI, 0, 0] }),
      cy(0.095, 0.095, 0.01, [0, 0.14, 0], '#c98a5a'),
      bx(0.04, 0.05, 0.008, [0, 0.09, 0.094], GOLD)
    ])
  }),
  k('decor', {
    id: 'decor_keepsake_ribbon_hatbox', name: 'Silk Ribbon Hatbox', rarity: 'rare',
    desc: 'A round box tied with lantern silk. What is inside? Good taste, mostly.',
    model: model([
      cy(0.2, 0.2, 0.18, [0, 0.09, 0], '#a8d5e2'),
      cy(0.215, 0.215, 0.05, [0, 0.2, 0], '#f7e1f0'),
      bx(0.44, 0.012, 0.05, [0, 0.228, 0], '#f28bb0'),
      bx(0.05, 0.012, 0.44, [0, 0.228, 0], '#f28bb0'),
      sp(0.05, [-0.05, 0.26, 0], '#f28bb0', { scale: [1.3, 0.7, 0.8] }),
      sp(0.05, [0.05, 0.26, 0], '#f28bb0', { scale: [1.3, 0.7, 0.8] }),
      sp(0.03, [0, 0.26, 0], '#e8456f')
    ])
  }),

  /* ---- shy ---- */
  k('decor', {
    id: 'decor_keepsake_lucky_pebbles', name: 'Lucky Pebble Dish', rarity: 'uncommon',
    desc: 'Three pebbles picked for you, one at a time, over many quiet walks.',
    model: model([
      cy(0.17, 0.12, 0.05, [0, 0.025, 0], '#d9a27a'),
      dd(0.05, [-0.05, 0.075, 0.02], '#9fb4c7'),
      dd(0.045, [0.05, 0.07, 0.03], '#f4d6bd'),
      dd(0.04, [0.01, 0.07, -0.06], '#b9a7d6'),
      sp(0.012, [0.05, 0.11, 0.03], '#ffffff', { emissive: '#ffffff' })
    ])
  }),
  k('decor', {
    id: 'decor_keepsake_clay_friend', name: 'Tiny Clay Friend', rarity: 'rare',
    desc: 'A slightly wobbly clay figure of you, waving. The smile came out just right.',
    model: model([
      cy(0.12, 0.13, 0.03, [0, 0.015, 0], '#b58a6a'),
      sp(0.09, [0, 0.12, 0], '#e0a27a', { scale: [1, 1.15, 0.95] }),
      sp(0.085, [0, 0.27, 0], '#e8b48e'),
      sp(0.03, [-0.11, 0.14, 0], '#e0a27a'),
      sp(0.03, [0.12, 0.22, 0], '#e0a27a'),
      sp(0.012, [-0.03, 0.285, 0.075], '#3d2f2a'),
      sp(0.012, [0.03, 0.285, 0.075], '#3d2f2a'),
      tr(0.025, 0.006, [0, 0.25, 0.075], '#8a4a3a', { rot: [0.2, 0, Math.PI] })
    ])
  }),

  /* ---- birthdays ---- */
  k('decor', {
    id: 'decor_birthday_cake_slice', name: 'Slice of Birthday Cake', rarity: 'rare',
    desc: 'The corner piece with the most frosting, saved from a neighbor\'s party.',
    model: model([
      cy(0.17, 0.17, 0.015, [0, 0.008, 0], '#fffaf5'),
      rb(0.2, 0.06, 0.14, [0, 0.05, 0], '#f4d6a0'),
      rb(0.2, 0.02, 0.14, [0, 0.09, 0], '#f7a8c4'),
      rb(0.2, 0.06, 0.14, [0, 0.13, 0], '#f4d6a0'),
      rb(0.21, 0.025, 0.15, [0, 0.172, 0], '#fffaf5'),
      sp(0.03, [-0.05, 0.2, 0.02], '#e8456f'),
      cy(0.01, 0.01, 0.09, [0.05, 0.23, -0.01], '#8fd3c7'),
      cn(0.015, 0.035, [0.05, 0.29, -0.01], GOLD, { emissive: '#ffb84a' })
    ])
  }),
  k('decor', {
    id: 'decor_birthday_balloons', name: 'Party Balloon Bunch', rarity: 'rare',
    desc: 'Three balloons tied to a pebble. They bob about whenever someone cheers.',
    model: model([
      dd(0.07, [0, 0.05, 0], '#9fb4c7'),
      cy(0.006, 0.006, 0.62, [0, 0.36, 0], '#8a7f76'),
      cy(0.006, 0.006, 0.52, [-0.07, 0.31, 0.02], '#8a7f76', { rot: [0, 0, 0.27] }),
      cy(0.006, 0.006, 0.52, [0.07, 0.31, -0.02], '#8a7f76', { rot: [0, 0, -0.27] }),
      sp(0.13, [0, 0.8, 0], '#f28bb0', { scale: [1, 1.15, 1] }),
      sp(0.12, [-0.17, 0.66, 0.03], GOLD, { scale: [1, 1.15, 1] }),
      sp(0.12, [0.17, 0.66, -0.03], '#8fd3c7', { scale: [1, 1.15, 1] })
    ])
  }),
  k('decor', {
    id: 'decor_birthday_party_hats', name: 'Stack of Party Hats', rarity: 'rare',
    desc: 'Spare hats from the party, stacked up and ready for the next good excuse.',
    model: model([
      cn(0.13, 0.3, [0, 0.15, 0], '#c3b1e1'),
      tr(0.1, 0.014, [0, 0.07, 0], GOLD, { rot: [HALF_PI, 0, 0] }),
      cn(0.115, 0.26, [0, 0.27, 0], '#8fd3c7'),
      tr(0.085, 0.012, [0, 0.21, 0], '#ffffff', { rot: [HALF_PI, 0, 0] }),
      cn(0.1, 0.22, [0, 0.38, 0], '#f28bb0'),
      sp(0.03, [0, 0.5, 0], GOLD)
    ])
  })
];

const WEARABLES: ItemDef[] = [
  wear('accessory', 'necklace', 'sunshine_necklace', 'Sunshine Necklace', '#ffd166', '#f4a259', 'plain', 'epic', 'A little sun on a string, from a best friend who cheers the loudest.'),
  wear('accessory', 'scarf', 'dozy_cloud_scarf', 'Dozy Cloud Scarf', '#d9ccff', '#ffffff', 'dots', 'epic', 'Knitted between naps by a best friend. Extremely soft, slightly uneven.'),
  wear('hat', 'headband', 'captain_headband', 'Team Captain Headband', '#e76f6f', '#ffffff', 'stripes', 'epic', 'A best friend voted you captain. The vote was one to zero, and loud.'),
  wear('accessory', 'glasses', 'reading_buddy_glasses', 'Reading Buddy Glasses', '#6b4a3a', '#ffcf3f', 'plain', 'epic', 'Round frames from a best friend. Good for footnotes and fond looks.'),
  wear('accessory', 'bowtie', 'bow_on_top_bowtie', 'Bow-on-Top Bowtie', '#8a9a5b', '#e8d3a8', 'checker', 'epic', 'Tied by a best friend who insists it is nothing special. It is.'),
  wear('accessory', 'flower', 'wishflower_pin', 'Wishflower Pin', '#c3b1e1', '#f7a8c4', 'flowers', 'epic', 'A flower that never wilts, picked from a best friend\'s daydream.'),
  wear('hat', 'beret', 'soiree_beret', 'Soiree Beret', '#a8d5e2', '#f7e1f0', 'plain', 'epic', 'Hand-finished by a best friend with impeccable taste. It suits you.'),
  wear('accessory', 'scarf', 'thank_you_scarf', 'Hand-Knit Thank-You Scarf', '#ffc2a8', '#fdf6e9', 'hearts', 'epic', 'Every stitch is a thank-you a best friend was too shy to say out loud.')
];

/** Every keepsake item (16 friendship pieces to place, 8 to wear, 3 birthday pieces). */
export const KEEPSAKES: ItemDef[] = [...PLACEABLES, ...WEARABLES];

/** The keepsake a villager of each personality gives at friendship tier 1, 2 and 3. */
export const FRIENDSHIP_KEEPSAKES: Record<Personality, [ItemId, ItemId, ItemId]> = {
  cheerful: ['decor_keepsake_confetti_jar', 'decor_keepsake_high_five_trophy', 'outfit_keepsake_sunshine_necklace'],
  sleepy: ['decor_keepsake_nap_pillow', 'lighting_keepsake_dream_jar', 'outfit_keepsake_dozy_cloud_scarf'],
  sporty: ['decor_keepsake_first_lap_ribbon', 'decor_keepsake_teammate_trophy', 'outfit_keepsake_captain_headband'],
  bookish: ['decor_keepsake_bookmark_stand', 'decor_keepsake_borrowed_books', 'outfit_keepsake_reading_buddy_glasses'],
  grumpy: ['decor_keepsake_mended_mug', 'decor_keepsake_thank_you_jar', 'outfit_keepsake_bow_on_top_bowtie'],
  dreamy: ['decor_keepsake_petal_poem', 'lighting_keepsake_bottled_starlight', 'outfit_keepsake_wishflower_pin'],
  fancy: ['decor_keepsake_monogram_teacup', 'decor_keepsake_ribbon_hatbox', 'outfit_keepsake_soiree_beret'],
  shy: ['decor_keepsake_lucky_pebbles', 'decor_keepsake_clay_friend', 'outfit_keepsake_thank_you_scarf']
};

/** Keepsakes from a birthday party; a villager gives a different one each year. */
export const BIRTHDAY_KEEPSAKES: ItemId[] = ['decor_birthday_cake_slice', 'decor_birthday_balloons', 'decor_birthday_party_hats'];
