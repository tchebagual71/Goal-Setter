/** Collectibles found at daily tool spots (bugs, fish, dig spots, flowers). OWNER: content agent. */
import type { ItemDef, ModelSpec, Rarity, SpotKind } from '../../core/types';
import { bloom, bug, fish, FIND_MODELS } from '../itemModels';
import type { Source } from './make';

function c(id: string, spot: SpotKind, name: string, rarity: Rarity, stars: number, desc: string, m: ModelSpec, sources: Source[] = []): ItemDef {
  return {
    id, name, category: 'collectible', rarity, description: desc, price: 0, unlockStars: stars, sources, spot, model: m,
    iconColor: m.parts[0]?.color ?? '#cccccc'
  };
}

export const COLLECTIBLES: ItemDef[] = [
  /* ---- bugs (net) ---- */
  c('collectible_dewdrop_ladybird', 'bug', 'Dewdrop Ladybird', 'common', 3, 'A tiny red beetle that carries a single dewdrop like a treasure.', bug({ kind: 'beetle', body: '#e76f6f', wing: '#3d474d', head: '#3d474d' })),
  c('collectible_buttercup_moth', 'bug', 'Buttercup Moth', 'common', 3, 'A fuzzy yellow moth that naps in buttercups.', bug({ kind: 'moth', body: '#ffd166', wing: '#fff3d6', head: '#e8b54a' })),
  c('collectible_clover_hopper', 'bug', 'Clover Hopper', 'common', 5, 'A green hopper that only jumps when you are not looking.', bug({ kind: 'hopper', body: '#8fd17e', wing: '#c6ecb4' })),
  c('collectible_lantern_firefly', 'bug', 'Lantern Firefly', 'uncommon', 20, 'Its glow is the color of a reading lamp. Very studious.', FIND_MODELS.lantern_firefly, ['drop']),
  c('collectible_velvet_bumblebee', 'bug', 'Velvet Bumblebee', 'uncommon', 10, 'Round, fuzzy and always humming a hopeful tune.', bug({ kind: 'bee', body: '#ffcf3f', wing: '#f4fbff', head: '#4a4038' })),
  c('collectible_mossback_beetle', 'bug', 'Mossback Beetle', 'rare', 45, 'A slow beetle with a tiny garden growing on its shell.', bug({ kind: 'beetle', body: '#6f8f4a', wing: '#a8dc92', head: '#4f6d3a' }), ['drop']),
  c('collectible_aurora_butterfly', 'bug', 'Aurora Butterfly', 'epic', 100, 'Wings that ripple through every color of a winter sky.', FIND_MODELS.aurora_butterfly, ['drop']),

  /* ---- fish (rod) ---- */
  c('collectible_pebble_minnow', 'fish', 'Pebble Minnow', 'common', 15, 'A speckled little fish that looks exactly like a lucky pebble.', fish({ body: '#b9b2a6', fin: '#9aa5ad', size: 0.85, mark: '#8a857c' })),
  c('collectible_puddle_guppy', 'fish', 'Sunny Guppy', 'common', 15, 'Bright orange and absolutely convinced it is a goldfish.', fish({ body: '#f4a259', fin: '#ffd166', size: 0.85, mark: '#fff3d6' })),
  c('collectible_blush_carp', 'fish', 'Blush Carp', 'common', 18, 'A pink carp that blushes deeper when complimented.', fish({ body: '#f7a8c4', fin: '#fbd3dd', mark: '#f28bb0' })),
  c('collectible_tidepool_puffer', 'fish', 'Tidepool Puffer', 'uncommon', 25, 'Puffs up when proud. It is proud a lot.', FIND_MODELS.tidepool_puffer),
  c('collectible_lantern_eel', 'fish', 'Lantern Eel', 'rare', 70, 'A gentle eel with a soft glow at the tip of its tail.', FIND_MODELS.lantern_eel, ['drop']),
  c('collectible_frost_trout', 'fish', 'Frost Trout', 'uncommon', 100, 'A silvery trout with snowflake freckles.', fish({ body: '#c3e3ea', fin: '#9fc4d6', size: 1.1, mark: '#ffffff' })),
  c('collectible_starfin_koi', 'fish', 'Starfin Koi', 'legendary', 190, 'A koi whose fins scatter glitter like a shooting star.', FIND_MODELS.starfin_koi, ['drop']),

  /* ---- dig spots (shovel) ---- */
  c('collectible_spiral_fossil', 'dig', 'Spiral Shell Fossil', 'common', 30, 'An ancient spiral shell, still curled up from a very long nap.', FIND_MODELS.spiral_fossil),
  c('collectible_button_trinket', 'dig', 'Lost Brass Button', 'common', 30, 'A shiny button from a coat that had grand adventures.', FIND_MODELS.button_trinket),
  c('collectible_teacup_shard', 'dig', 'Painted Teacup Shard', 'common', 32, 'A piece of an old teacup with a tiny painted bird.', FIND_MODELS.teacup_shard),
  c('collectible_sleepy_geode', 'dig', 'Sleepy Geode', 'uncommon', 35, 'Plain outside, sparkly inside. Like a quiet friend.', FIND_MODELS.sleepy_geode, ['drop']),
  c('collectible_amber_drop', 'dig', 'Honey Amber', 'rare', 60, 'A golden drop of amber with a tiny leaf caught inside.', FIND_MODELS.amber_drop, ['drop']),
  c('collectible_sun_tablet', 'dig', 'Sunburst Tablet', 'epic', 145, 'A clay tablet carved with a sun. Archaeologists say it means "good job".', FIND_MODELS.sun_tablet, ['drop']),

  /* ---- thirsty flowers (watering can) ---- */
  c('collectible_morning_bell', 'flower', 'Morning Bell', 'common', 6, 'A blue bell-shaped bloom that rings in the sunrise (silently).', bloom({ petal: '#8fc9e8', core: '#ffe08a', shape: 'bell' })),
  c('collectible_peach_poppy', 'flower', 'Peach Poppy', 'common', 6, 'A fluffy poppy the color of a perfect peach.', bloom({ petal: '#ffb596', core: '#4a4038', shape: 'open' })),
  c('collectible_sugar_clover', 'flower', 'Sugar Clover', 'common', 8, 'A pink clover bloom that smells faintly of candy.', bloom({ petal: '#fbd3ee', core: '#f28bb0', leaf: '#8fd17e', shape: 'puff' })),
  c('collectible_lemon_lily', 'flower', 'Lemon Lily', 'uncommon', 12, 'A bright yellow lily that perks up any mood.', bloom({ petal: '#ffd95e', core: '#e07a3a', shape: 'lily' })),
  c('collectible_snowdrop_star', 'flower', 'Snowdrop Star', 'uncommon', 100, 'A star-shaped bloom that blossoms only in the cold.', bloom({ petal: '#f7fbff', core: '#c3e3ea', leaf: '#5f9e8a', shape: 'star' }), ['drop']),
  c('collectible_ember_bloom', 'flower', 'Ember Bloom', 'rare', 140, 'A desert flower whose petals stay warm to the touch.', bloom({ petal: '#f28b6b', core: '#ffcf3f', leaf: '#7fae6a', shape: 'lily', glow: '#5a2a10' }), ['drop']),
  c('collectible_moonpetal', 'flower', 'Moonpetal', 'epic', 190, 'Opens only under the moon and glows a gentle silver.', bloom({ petal: '#e9e3fb', core: '#ffe08a', leaf: '#8fbfa8', shape: 'open', glow: '#4a4480', stand: '#9a8fd0' }), ['drop'])
];
