/** Collectibles found at daily tool spots (bugs, fish, dig spots, flowers). OWNER: content agent. */
import type { ItemDef, ModelSpec, Rarity, SpotKind } from '../../core/types';
import { cn, cp, cy, dd, ic, model, rb, sp, tr } from '../models';
import type { Source } from './make';

function c(id: string, spot: SpotKind, name: string, rarity: Rarity, stars: number, desc: string, m: ModelSpec, sources: Source[] = []): ItemDef {
  return {
    id, name, category: 'collectible', rarity, description: desc, price: 0, unlockStars: stars, sources, spot, model: m,
    iconColor: m.parts[0]?.color ?? '#cccccc'
  };
}

/** A small display stand shared by all collectibles so they can be placed like trophies. */
const stand = (color: string) => cy(0.16, 0.18, 0.06, [0, 0.03, 0], color);

function bug(body: string, wing: string, extra?: string): ModelSpec {
  return model([
    sp(0.08, [0, 0.16, 0], body, { scale: [1, 0.8, 1.3] }),
    sp(0.05, [0, 0.17, 0.11], extra ?? body),
    sp(0.06, [0.06, 0.2, -0.02], wing, { scale: [1, 0.3, 1.4], opacity: 0.85 }),
    sp(0.06, [-0.06, 0.2, -0.02], wing, { scale: [1, 0.3, 1.4], opacity: 0.85 }),
    stand('#d9b38c')
  ]);
}

function fish(body: string, fin: string, size = 1): ModelSpec {
  return model([
    sp(0.1 * size, [0, 0.2, 0], body, { scale: [1.6, 1, 0.6] }),
    cn(0.07 * size, 0.12 * size, [-0.2 * size, 0.2, 0], fin, { rot: [0, 0, Math.PI / 2] }),
    cn(0.03 * size, 0.08 * size, [0, 0.29 * size, 0], fin),
    sp(0.015, [0.11 * size, 0.23, 0.05], '#2f2a2a'),
    stand('#8fc9e8')
  ]);
}

function bloom(petal: string, center: string, leaf = '#6fbf73'): ModelSpec {
  return model([
    cy(0.012, 0.012, 0.3, [0, 0.2, 0], leaf),
    sp(0.06, [0.06, 0.36, 0], petal, { scale: [1, 0.4, 1] }),
    sp(0.06, [-0.06, 0.36, 0], petal, { scale: [1, 0.4, 1] }),
    sp(0.06, [0, 0.36, 0.06], petal, { scale: [1, 0.4, 1] }),
    sp(0.06, [0, 0.36, -0.06], petal, { scale: [1, 0.4, 1] }),
    sp(0.04, [0, 0.38, 0], center),
    stand('#d98b62')
  ]);
}

export const COLLECTIBLES: ItemDef[] = [
  /* ---- bugs (net) ---- */
  c('collectible_dewdrop_ladybird', 'bug', 'Dewdrop Ladybird', 'common', 3, 'A tiny red beetle that carries a single dewdrop like a treasure.', bug('#e76f6f', '#f7f3ea', '#3d474d')),
  c('collectible_buttercup_moth', 'bug', 'Buttercup Moth', 'common', 3, 'A fuzzy yellow moth that naps in buttercups.', bug('#ffd166', '#fff3d6')),
  c('collectible_clover_hopper', 'bug', 'Clover Hopper', 'common', 5, 'A green hopper that only jumps when you are not looking.', bug('#8fd17e', '#d6f2c6')),
  c('collectible_lantern_firefly', 'bug', 'Lantern Firefly', 'uncommon', 20, 'Its glow is the color of a reading lamp. Very studious.', model([
    sp(0.07, [0, 0.16, 0], '#5c4a3a', { scale: [1, 0.8, 1.3] }),
    sp(0.06, [0, 0.15, -0.1], '#fff1b8', { emissive: '#ffe066' }),
    sp(0.06, [0.06, 0.2, 0], '#e9f6ff', { scale: [1, 0.3, 1.4], opacity: 0.7 }),
    sp(0.06, [-0.06, 0.2, 0], '#e9f6ff', { scale: [1, 0.3, 1.4], opacity: 0.7 }),
    stand('#d9b38c')
  ]), ['drop']),
  c('collectible_velvet_bumblebee', 'bug', 'Velvet Bumblebee', 'uncommon', 10, 'Round, fuzzy and always humming a hopeful tune.', bug('#ffcf3f', '#f4fbff', '#3d474d')),
  c('collectible_mossback_beetle', 'bug', 'Mossback Beetle', 'rare', 45, 'A slow beetle with a tiny garden growing on its shell.', bug('#6f8f4a', '#9ccf8a', '#4f6d3a'), ['drop']),
  c('collectible_aurora_butterfly', 'bug', 'Aurora Butterfly', 'epic', 100, 'Wings that ripple through every color of a winter sky.', model([
    cp(0.025, 0.14, [0, 0.22, 0], '#3b3a7a', { rot: [Math.PI / 2, 0, 0] }),
    sp(0.11, [0.1, 0.25, 0.02], '#9fd8f0', { scale: [1, 0.15, 1.2], emissive: '#7fc8ff' }),
    sp(0.11, [-0.1, 0.25, 0.02], '#f7c6e8', { scale: [1, 0.15, 1.2], emissive: '#f7a8e0' }),
    sp(0.07, [0.08, 0.24, -0.1], '#c3b1e1', { scale: [1, 0.15, 1.2] }),
    sp(0.07, [-0.08, 0.24, -0.1], '#c3e3b0', { scale: [1, 0.15, 1.2] }),
    stand('#9a8fd0')
  ]), ['drop']),

  /* ---- fish (rod) ---- */
  c('collectible_pebble_minnow', 'fish', 'Pebble Minnow', 'common', 15, 'A speckled little fish that looks exactly like a lucky pebble.', fish('#b9b2a6', '#9aa5ad', 0.8)),
  c('collectible_puddle_guppy', 'fish', 'Sunny Guppy', 'common', 15, 'Bright orange and absolutely convinced it is a goldfish.', fish('#f4a259', '#ffd166', 0.8)),
  c('collectible_blush_carp', 'fish', 'Blush Carp', 'common', 18, 'A pink carp that blushes deeper when complimented.', fish('#f7a8c4', '#fdf6e9')),
  c('collectible_tidepool_puffer', 'fish', 'Tidepool Puffer', 'uncommon', 25, 'Puffs up when proud. It is proud a lot.', model([
    sp(0.13, [0, 0.22, 0], '#ffe3a3'),
    cn(0.02, 0.05, [0, 0.36, 0], '#f4a259'),
    cn(0.02, 0.05, [0.13, 0.25, 0], '#f4a259', { rot: [0, 0, -Math.PI / 2] }),
    cn(0.05, 0.08, [-0.16, 0.22, 0], '#f4a259', { rot: [0, 0, Math.PI / 2] }),
    sp(0.02, [0.1, 0.26, 0.07], '#2f2a2a'),
    stand('#8fc9e8')
  ])),
  c('collectible_lantern_eel', 'fish', 'Lantern Eel', 'rare', 70, 'A gentle eel with a soft glow at the tip of its tail.', model([
    cp(0.04, 0.4, [0, 0.2, 0], '#4f6d8f', { rot: [0, 0, Math.PI / 2] }),
    sp(0.04, [-0.26, 0.2, 0], '#ffcf70', { emissive: '#ffb43b' }),
    sp(0.015, [0.2, 0.22, 0.03], '#ffffff'),
    stand('#8fc9e8')
  ]), ['drop']),
  c('collectible_frost_trout', 'fish', 'Frost Trout', 'uncommon', 100, 'A silvery trout with snowflake freckles.', fish('#c3e3ea', '#a9b7c2', 1.1)),
  c('collectible_starfin_koi', 'fish', 'Starfin Koi', 'legendary', 190, 'A koi whose fins scatter glitter like a shooting star.', model([
    sp(0.12, [0, 0.22, 0], '#fdf6e9', { scale: [1.7, 1, 0.6] }),
    sp(0.05, [0.06, 0.29, 0.05], '#e76f6f', { scale: [1.4, 0.6, 0.6] }),
    cn(0.09, 0.16, [-0.25, 0.22, 0], '#ffcf3f', { rot: [0, 0, Math.PI / 2], emissive: '#ffcf3f' }),
    ic(0.04, [0, 0.36, 0], '#fff4b8', { emissive: '#ffe066' }),
    sp(0.015, [0.15, 0.25, 0.05], '#2f2a2a'),
    stand('#9a8fd0')
  ]), ['drop']),

  /* ---- dig spots (shovel) ---- */
  c('collectible_spiral_fossil', 'dig', 'Spiral Shell Fossil', 'common', 30, 'An ancient spiral shell, still curled up from a very long nap.', model([
    tr(0.1, 0.04, [0, 0.22, 0], '#e3d6bf'),
    tr(0.05, 0.03, [0.03, 0.22, 0.02], '#d2c3a8'),
    sp(0.03, [0.04, 0.22, 0.03], '#c4b394'),
    stand('#a9a39b')
  ])),
  c('collectible_button_trinket', 'dig', 'Lost Brass Button', 'common', 30, 'A shiny button from a coat that had grand adventures.', model([
    cy(0.1, 0.1, 0.03, [0, 0.2, 0], '#e8b54a', { rot: [Math.PI / 2, 0, 0] }),
    sp(0.015, [0.03, 0.2, 0.02], '#8a6247'),
    sp(0.015, [-0.03, 0.2, 0.02], '#8a6247'),
    stand('#a9a39b')
  ])),
  c('collectible_teacup_shard', 'dig', 'Painted Teacup Shard', 'common', 32, 'A piece of an old teacup with a tiny painted bird.', model([
    dd(0.1, [0, 0.18, 0], '#fdf6e9', { scale: [1.2, 0.4, 1] }),
    sp(0.03, [0.02, 0.22, 0.03], '#6cc3d5'),
    stand('#a9a39b')
  ])),
  c('collectible_sleepy_geode', 'dig', 'Sleepy Geode', 'uncommon', 35, 'Plain outside, sparkly inside. Like a quiet friend.', model([
    dd(0.12, [0, 0.18, 0], '#9aa594'),
    ic(0.07, [0, 0.22, 0.06], '#c3b1e1', { emissive: '#a08ae0' }),
    stand('#a9a39b')
  ]), ['drop']),
  c('collectible_amber_drop', 'dig', 'Honey Amber', 'rare', 60, 'A golden drop of amber with a tiny leaf caught inside.', model([
    sp(0.09, [0, 0.18, 0], '#ffb43b', { scale: [1, 1.3, 0.8], opacity: 0.85, emissive: '#b86a1a' }),
    cn(0.02, 0.05, [0, 0.18, 0.02], '#6f9f4a', { rot: [0, 0, 0.8] }),
    stand('#a9a39b')
  ]), ['drop']),
  c('collectible_sun_tablet', 'dig', 'Sunburst Tablet', 'epic', 145, 'A clay tablet carved with a sun. Archaeologists say it means "good job".', model([
    rb(0.22, 0.28, 0.05, [0, 0.2, 0], '#d98b62'),
    cy(0.06, 0.06, 0.02, [0, 0.22, 0.03], '#ffcf3f', { rot: [Math.PI / 2, 0, 0] }),
    tr(0.08, 0.008, [0, 0.22, 0.03], '#ffcf3f'),
    stand('#c97b5a')
  ]), ['drop']),

  /* ---- thirsty flowers (watering can) ---- */
  c('collectible_morning_bell', 'flower', 'Morning Bell', 'common', 6, 'A blue bell-shaped bloom that rings in the sunrise (silently).', bloom('#8fc9e8', '#ffffff')),
  c('collectible_peach_poppy', 'flower', 'Peach Poppy', 'common', 6, 'A fluffy poppy the color of a perfect peach.', bloom('#ffc2a8', '#3d474d')),
  c('collectible_sugar_clover', 'flower', 'Sugar Clover', 'common', 8, 'A pink clover bloom that smells faintly of candy.', bloom('#f7c6e8', '#f28bb0', '#8fd17e')),
  c('collectible_lemon_lily', 'flower', 'Lemon Lily', 'uncommon', 12, 'A bright yellow lily that perks up any mood.', bloom('#ffe08a', '#f4a259')),
  c('collectible_snowdrop_star', 'flower', 'Snowdrop Star', 'uncommon', 100, 'A star-shaped bloom that blossoms only in the cold.', bloom('#f7fbff', '#c3e3ea', '#5f9e8a'), ['drop']),
  c('collectible_ember_bloom', 'flower', 'Ember Bloom', 'rare', 140, 'A desert flower whose petals stay warm to the touch.', bloom('#f28b6b', '#ffcf3f', '#7fae6a'), ['drop']),
  c('collectible_moonpetal', 'flower', 'Moonpetal', 'epic', 190, 'Opens only under the moon and glows a gentle silver.', model([
    cy(0.012, 0.012, 0.3, [0, 0.2, 0], '#8fbfa8'),
    sp(0.07, [0.06, 0.37, 0], '#e9e3fb', { scale: [1, 0.4, 1], emissive: '#b8b0f0' }),
    sp(0.07, [-0.06, 0.37, 0], '#e9e3fb', { scale: [1, 0.4, 1], emissive: '#b8b0f0' }),
    sp(0.07, [0, 0.37, 0.06], '#e9e3fb', { scale: [1, 0.4, 1], emissive: '#b8b0f0' }),
    sp(0.07, [0, 0.37, -0.06], '#e9e3fb', { scale: [1, 0.4, 1], emissive: '#b8b0f0' }),
    sp(0.04, [0, 0.39, 0], '#ffcf3f', { emissive: '#ffcf3f' }),
    stand('#9a8fd0')
  ]), ['drop'])
];
