/** Outfit pieces for every avatar style key. OWNER: content agent. */
import type { ItemDef, OutfitPattern, OutfitSlot, Rarity, Season } from '../../core/types';
import type { Source } from './make';

interface OutfitRow {
  slot: OutfitSlot;
  style: string;
  key: string;
  name: string;
  color: string;
  accent: string;
  pattern: OutfitPattern;
  rarity: Rarity;
  price: number;
  stars: number;
  sources: Source[];
  desc: string;
  seasons?: Season[];
}

const o = (
  slot: OutfitSlot, style: string, key: string, name: string, color: string, accent: string, pattern: OutfitPattern,
  rarity: Rarity, price: number, stars: number, sources: Source[], desc: string, seasons?: Season[]
): OutfitRow => ({ slot, style, key, name, color, accent, pattern, rarity, price, stars, sources, desc, seasons });

const ROWS: OutfitRow[] = [
  /* ---------------- hats ---------------- */
  o('hat', 'beanie', 'berry_beanie', 'Berry Beanie', '#e07a7a', '#fdf6e9', 'stripes', 'common', 70, 0, ['shop'], 'A slouchy knit beanie in jam red. Ears stay toasty, brain stays busy.'),
  o('hat', 'beanie', 'snowflake_beanie', 'Snowflake Pom Beanie', '#7fb9d6', '#ffffff', 'stars', 'uncommon', 150, 100, ['shop'], 'A frosty blue beanie with a pom-pom that bounces when you cheer.', ['winter']),
  o('hat', 'cap', 'sunny_cap', 'Sunny Cap', '#ffd166', '#f28b6b', 'plain', 'common', 60, 1, ['shop'], 'A bright ball cap for errands, adventures and errand-adventures.'),
  o('hat', 'cap', 'regatta_cap', 'Regatta Cap', '#4f6d8f', '#fdf6e9', 'checker', 'uncommon', 140, 73, ['shop'], 'A navy captain-style cap for steering your day.'),
  o('hat', 'strawHat', 'meadow_straw_hat', 'Meadow Straw Hat', '#f2d38a', '#e76f6f', 'plain', 'common', 90, 3, ['shop', 'gift'], 'A wide straw hat with a ribbon. Smells like sunshine.', ['spring', 'summer']),
  o('hat', 'flowerCrown', 'blossom_crown', 'Blossom Crown', '#f7a8c4', '#8cc97a', 'flowers', 'uncommon', 180, 10, ['shop', 'gift'], 'Woven from orchard blossoms. Wear it to feel extra springy.', ['spring']),
  o('hat', 'beret', 'artist_beret', 'Painter Beret', '#c3b1e1', '#3b3a7a', 'plain', 'uncommon', 160, 20, ['shop'], 'For creative tasks and dramatic thinking poses.'),
  o('hat', 'bucketHat', 'tidepool_bucket_hat', 'Tidepool Bucket Hat', '#5cc6c6', '#fbe9bd', 'dots', 'common', 110, 25, ['shop'], 'A floppy bucket hat dotted like sea foam.'),
  o('hat', 'wizard', 'stargazer_wizard_hat', 'Stargazer Hat', '#5a4fb0', '#ffcf3f', 'stars', 'epic', 760, 160, ['shop', 'drop'], 'A tall pointy hat sprinkled with stars. Grants +10 to feeling magical.'),
  o('hat', 'crown', 'tiny_gold_crown', 'Tiny Gold Crown', '#ffcf3f', '#e76f6f', 'plain', 'legendary', 1100, 190, ['shop', 'drop'], 'For royalty of the to-do list. You earned every gem.'),
  o('hat', 'bow', 'polka_bow', 'Polka Bow', '#f28bb0', '#ffffff', 'dots', 'common', 65, 5, ['shop', 'gift'], 'A big polka-dot bow that wiggles when you walk.'),
  o('hat', 'headband', 'sporty_headband', 'Sporty Sweatband', '#8fd17e', '#ffffff', 'stripes', 'common', 55, 8, ['shop'], 'For workouts, walks and wiping away happy effort.'),
  o('hat', 'bunnyEars', 'fluffy_bunny_ears', 'Fluffy Bunny Ears', '#fdf6e9', '#f7c6e8', 'plain', 'rare', 380, 40, ['shop', 'drop', 'level'], 'Soft, floppy and very good at hearing compliments.'),
  o('hat', 'catEars', 'kitten_ears', 'Kitten Ears', '#3d474d', '#f7a8c4', 'plain', 'rare', 360, 55, ['shop', 'drop', 'level'], 'Pointy ears with pink insides. Curiosity included.'),
  o('hat', 'chefHat', 'puffy_chef_hat', 'Puffy Chef Hat', '#ffffff', '#e8e8e8', 'plain', 'uncommon', 170, 15, ['shop'], 'Tall, puffy and ready for meal-prep missions.'),
  o('hat', 'topHat', 'velvet_top_hat', 'Velvet Top Hat', '#6a3d5a', '#ffcf3f', 'plain', 'rare', 480, 84, ['shop'], 'A dapper top hat for very fancy errands.'),
  o('hat', 'hood', 'forest_hood', 'Woodland Hood', '#6daf5c', '#8a6247', 'plain', 'uncommon', 200, 46, ['shop'], 'A mossy hood with a leaf stitched on the point.', ['autumn']),

  /* ---------------- tops ---------------- */
  o('top', 'tee', 'sprout_tee', 'Sprout Tee', '#9bd77a', '#ffffff', 'plain', 'common', 0, 0, ['starter'], 'A soft green tee with a tiny sprout on the pocket. Where every story starts.'),
  o('top', 'tee', 'sailor_stripe_tee', 'Sailor Stripe Tee', '#fdf6e9', '#4f6d8f', 'stripes', 'common', 80, 2, ['shop'], 'Classic stripes that go with absolutely everything.'),
  o('top', 'hoodie', 'cloud_hoodie', 'Cloud Hoodie', '#b5d8f0', '#ffffff', 'plain', 'common', 130, 4, ['shop'], 'Fluffy as a cloud. Pockets big enough for snacks.'),
  o('top', 'hoodie', 'heart_hoodie', 'Sweetheart Hoodie', '#f9c6d8', '#e76f6f', 'hearts', 'uncommon', 220, 18, ['shop', 'gift'], 'Covered in tiny hearts, because you deserve kindness too.'),
  o('top', 'sweater', 'oat_sweater', 'Oatmeal Sweater', '#efe1c6', '#b98b5e', 'plain', 'common', 120, 6, ['shop'], 'A chunky, cozy sweater. Like a hug with sleeves.', ['autumn', 'winter']),
  o('top', 'sweater', 'starry_sweater', 'Starry Night Sweater', '#3b3a7a', '#ffcf3f', 'stars', 'rare', 420, 120, ['shop', 'drop'], 'A deep blue knit with stars you can count to fall asleep.'),
  o('top', 'overalls', 'garden_overalls', 'Garden Overalls', '#8fc9e8', '#ffd166', 'plain', 'common', 140, 7, ['shop'], 'Denim overalls with a pocket for seeds and good intentions.'),
  o('top', 'dress', 'picnic_dress', 'Gingham Picnic Dress', '#f28b8b', '#ffffff', 'checker', 'uncommon', 240, 12, ['shop'], 'A twirly gingham dress for sunny days and sandwiches.'),
  o('top', 'dress', 'wildflower_dress', 'Wildflower Dress', '#fff3d6', '#f7a8c4', 'flowers', 'rare', 380, 30, ['shop', 'gift'], 'A meadow you can wear. Bees will want your autograph.', ['spring', 'summer']),
  o('top', 'raincoat', 'puddle_raincoat', 'Puddle Raincoat', '#ffd166', '#3d474d', 'plain', 'uncommon', 210, 22, ['shop'], 'A glossy yellow raincoat. Rain clouds are just extra sparkle.'),
  o('top', 'kimono', 'lantern_robe', 'Lantern Wrap Robe', '#d65f5f', '#ffb43b', 'flowers', 'rare', 460, 77, ['shop'], 'A flowing wrap top patterned with harbor-lantern blooms.'),
  o('top', 'vest', 'explorer_vest', 'Explorer Vest', '#a6c46b', '#8a6247', 'plain', 'uncommon', 190, 48, ['shop'], 'So many pockets. One is just for found pebbles.'),
  o('top', 'tank', 'surf_tank', 'Surf Tank', '#5cc6c6', '#fbe9bd', 'stripes', 'common', 75, 26, ['shop'], 'A breezy tank top for beach days and big stretches.', ['summer']),
  o('top', 'cardigan', 'library_cardigan', 'Library Cardigan', '#c9a6d9', '#fdf6e9', 'dots', 'uncommon', 200, 35, ['shop'], 'A button-up cardigan that smells faintly of old books.'),
  o('top', 'puffer', 'frostberry_puffer', 'Frostberry Puffer', '#c3b1e1', '#ffffff', 'plain', 'rare', 440, 104, ['shop'], 'A puffy jacket so warm you could nap in a snowbank.', ['autumn', 'winter']),
  o('top', 'apron', 'baker_apron', 'Baker Apron', '#fdf6e9', '#f28b6b', 'hearts', 'common', 90, 9, ['shop', 'gift'], 'For cooking, crafting and getting gloriously messy.'),

  /* ---------------- bottoms ---------------- */
  o('bottom', 'shorts', 'comfy_shorts', 'Comfy Shorts', '#8fc9e8', '#ffffff', 'plain', 'common', 0, 0, ['starter'], 'Soft blue shorts made for wandering.'),
  o('bottom', 'shorts', 'beach_stripe_shorts', 'Beach Stripe Shorts', '#f28b6b', '#ffffff', 'stripes', 'common', 70, 27, ['shop'], 'Striped like a beach towel. Sand sold separately.', ['summer']),
  o('bottom', 'pants', 'everyday_pants', 'Everyday Pants', '#5c6b73', '#3d474d', 'plain', 'common', 80, 1, ['shop'], 'Reliable pants for reliable progress.'),
  o('bottom', 'pants', 'picnic_check_pants', 'Picnic Check Pants', '#f4efe4', '#e07a7a', 'checker', 'uncommon', 170, 14, ['shop'], 'Bold checks for bold to-do lists.'),
  o('bottom', 'skirt', 'tulip_skirt', 'Tulip Skirt', '#f7a8c4', '#ffffff', 'plain', 'common', 90, 3, ['shop'], 'A flared skirt that spins beautifully after each task.'),
  o('bottom', 'skirt', 'confetti_skirt', 'Confetti Dot Skirt', '#fff3d6', '#5cc6c6', 'dots', 'uncommon', 180, 24, ['shop', 'gift'], 'Sprinkled with dots like party confetti. Every day is a celebration.'),
  o('bottom', 'leggings', 'stretchy_leggings', 'Stretchy Leggings', '#3b3a7a', '#c3b1e1', 'stars', 'uncommon', 160, 16, ['shop'], 'Starry leggings for yoga, jogging or extreme lounging.'),
  o('bottom', 'cargo', 'trail_cargo', 'Trail Cargo Pants', '#a6c46b', '#6f4b3a', 'plain', 'uncommon', 190, 45, ['shop'], 'Pockets for maps, snacks and tiny pinecones.'),

  /* ---------------- shoes ---------------- */
  o('shoes', 'sneakers', 'canvas_sneakers', 'Canvas Sneakers', '#fdf6e9', '#e76f6f', 'plain', 'common', 0, 0, ['starter'], 'Comfy canvas sneakers, ready for your first steps.'),
  o('shoes', 'sneakers', 'star_runner_sneakers', 'Star Runner Sneakers', '#5a4fb0', '#ffcf3f', 'stars', 'rare', 360, 60, ['shop', 'drop', 'level'], 'Speedy sneakers with star stitching. Zoom zoom!'),
  o('shoes', 'boots', 'hiking_boots', 'Trail Boots', '#8a6247', '#e8b54a', 'plain', 'common', 120, 10, ['shop'], 'Sturdy boots for long walks and longer chats.'),
  o('shoes', 'boots', 'fluffy_snow_boots', 'Fluffy Snow Boots', '#f4efe4', '#c3b1e1', 'dots', 'uncommon', 230, 102, ['shop'], 'Fleece-lined boots that crunch happily in the snow.', ['winter']),
  o('shoes', 'sandals', 'shell_sandals', 'Shell Sandals', '#ffd6c2', '#5cc6c6', 'plain', 'common', 70, 25, ['shop'], 'Breezy sandals with a tiny shell charm.', ['spring', 'summer']),
  o('shoes', 'slippers', 'bunny_slippers', 'Cozy Slippers', '#fdf6e9', '#f7a8c4', 'hearts', 'common', 80, 4, ['shop', 'gift'], 'Fuzzy slippers for a slow, gentle morning.'),
  o('shoes', 'slippers', 'mesa_moccasins', 'Sunset Moccasins', '#e9965b', '#f3d3a1', 'checker', 'uncommon', 180, 141, ['shop'], 'Soft moccasins stitched in sunset colors.'),
  o('shoes', 'rainBoots', 'frog_rain_boots', 'Lily Pad Rain Boots', '#8fd17e', '#ffffff', 'dots', 'common', 110, 12, ['shop'], 'Green boots made for splashing in every puddle.'),
  o('shoes', 'loafers', 'library_loafers', 'Penny Loafers', '#6f4b3a', '#e8b54a', 'plain', 'uncommon', 210, 50, ['shop'], 'Polished loafers for scholarly strolls.'),

  /* ---------------- accessories ---------------- */
  o('accessory', 'glasses', 'round_glasses', 'Round Reading Glasses', '#8a6247', '#dff3fb', 'plain', 'common', 90, 2, ['shop'], 'Round frames that make every plan look extra thoughtful.'),
  o('accessory', 'sunglasses', 'heart_sunglasses', 'Heart Sunglasses', '#f28bb0', '#3d474d', 'hearts', 'uncommon', 160, 28, ['shop', 'gift'], 'Heart-shaped shades for seeing the bright side.', ['summer']),
  o('accessory', 'scarf', 'cozy_scarf', 'Cozy Knit Scarf', '#e07a7a', '#fdf6e9', 'stripes', 'common', 85, 6, ['shop'], 'A long striped scarf, perfect for brisk walks.', ['autumn', 'winter']),
  o('accessory', 'scarf', 'aurora_scarf', 'Aurora Scarf', '#9fd8f0', '#c3b1e1', 'stars', 'rare', 340, 106, ['shop', 'drop'], 'Shimmers in shifting colors like northern lights.'),
  o('accessory', 'backpack', 'adventure_backpack', 'Adventure Backpack', '#f4a259', '#8a6247', 'plain', 'uncommon', 200, 15, ['shop'], 'Room for snacks, maps and a very small blanket.'),
  o('accessory', 'flower', 'hair_daisy', 'Hair Daisy', '#ffffff', '#ffd166', 'flowers', 'common', 45, 0, ['shop', 'gift'], 'A fresh daisy to tuck behind your ear.'),
  o('accessory', 'bowtie', 'dapper_bowtie', 'Dapper Bowtie', '#e76f6f', '#ffffff', 'dots', 'common', 75, 11, ['shop'], 'Instantly makes any outfit 30% more charming.'),
  o('accessory', 'necklace', 'seaglass_necklace', 'Sea Glass Necklace', '#9fdcd6', '#e8b54a', 'plain', 'rare', 320, 33, ['shop', 'drop', 'level'], 'A pendant of frosted sea glass found at the perfect low tide.'),
  o('accessory', 'wings', 'pixie_wings', 'Pixie Wings', '#f7c6e8', '#a7d8f0', 'plain', 'epic', 820, 150, ['shop', 'drop'], 'Shimmery wings that flutter whenever you finish a task.'),
  o('accessory', 'wings', 'starlight_wings', 'Starlight Wings', '#e9e3fb', '#ffcf3f', 'stars', 'legendary', 1200, 200, ['shop', 'drop'], 'Wings woven from starlight. Rumored to appear only for steady hearts.'),
  o('accessory', 'cape', 'hero_cape', 'Everyday Hero Cape', '#e76f6f', '#ffcf3f', 'stars', 'epic', 680, 90, ['shop', 'drop'], 'For heroic feats like laundry, emails and drinking water.')
];

const SLOT_WORD: Record<OutfitSlot, string> = { hat: 'hat', top: 'top', bottom: 'bottom', shoes: 'shoes', accessory: 'acc' };

export const OUTFITS: ItemDef[] = ROWS.map((r) => {
  const def: ItemDef = {
    id: `outfit_${SLOT_WORD[r.slot]}_${r.key}`,
    name: r.name,
    category: 'outfit',
    rarity: r.rarity,
    description: r.desc,
    price: r.price,
    unlockStars: r.stars,
    sources: r.sources,
    outfit: { slot: r.slot, style: r.style, color: r.color, accent: r.accent, pattern: r.pattern },
    iconColor: r.color
  };
  if (r.seasons) def.seasons = r.seasons;
  return def;
});

export const STARTER_OUTFIT = {
  top: 'outfit_top_sprout_tee',
  bottom: 'outfit_bottom_comfy_shorts',
  shoes: 'outfit_shoes_canvas_sneakers'
} as const;
