/** Wardrobe sets themed on seasons and on moods: home, garden, rain, parties, dress-up, everyday and head wraps. OWNER: content agent. */
import {
  ball, belt, bloom, body, box, brim, buttons, ALONG, collar, cone, dome, facing, FEET, FLAT, foot, gem, HAND, hips, hoodEdge, wrapHem, jacket, leaf, legs, onStick, orb,
  pill, ring, shaft, skirt, sleeve, sole, sparkle, stick, strap, tube, wrapHood, type V3, type WardrobeSetDef, type WearablePart
} from './wardrobe-model';

const Q = Math.PI / 2;
/** Evenly spaced angles around a circle. */
const around = (n: number, offset = 0): number[] => Array.from({ length: n }, (_, i) => offset + (i / n) * Math.PI * 2);
const fluff = (r: number, mat: WearablePart['mat'], pos: V3, at?: WearablePart['anchor'], sym?: boolean): WearablePart => ({ shape: 'ico', size: [r, 1], mat, pos, ...(at ? { anchor: at } : {}), ...(sym ? { sym } : {}) });

/* ------------------------------------------------------------------ */
/* Seasons                                                             */
/* ------------------------------------------------------------------ */

const SPRING: WardrobeSetDef = {
  id: 'set_first_bloom', name: 'First Bloom', blurb: 'Light layers for the first properly warm day.', season: 'spring',
  rows: [
    {
      kind: 'headwear', key: 'tulip_bonnet', name: 'Upside-Down Tulip Hat', desc: 'A tulip that tipped over, liked it there and stayed.',
      like: 'beanie', color: '#f28b8b', accent: '#7cc26b', rarity: 'uncommon', price: 180, stars: 5,
      model: {
        hair: 'flatten', dye: { main: 'Petals', accent: 'Stem' },
        parts: [dome(0.285, 'main', [0, 0.1, -0.03], { s: [1, 1, 1] }), ...around(6).map((a) => leaf(0.175, 'main', [Math.sin(a) * 0.235, 0.215, Math.cos(a) * 0.235 - 0.03], facing(a, -0.48), { s: [0.82, 1, 0.24] })), tube(0.014, 0.02, 0.1, 'accent', [0, 0.42, -0.03], { r: [0, 0, -0.2] }, 8), leaf(0.06, 'accent', [0.05, 0.41, -0.03], [0, 0, -1.1])]
      }
    },
    {
      kind: 'outerwear', key: 'cropped_spring_jacket', name: 'April Cropped Jacket', desc: 'Short, bright and just warm enough for a maybe-cloud.',
      like: 'cardigan', color: '#ffd88a', accent: '#fff8ea', rarity: 'common', price: 140, stars: 6,
      model: { dye: { main: 'Jacket', accent: 'Shirt' }, parts: [body('accent'), ...sleeve('long', 'main', '#f2a65a'), tube(0.135, 0.196, 0.13, 'main', [0, 0.465, 0], { s: [1, 1, 0.9] }, 20), box(0.05, 0.13, 0.02, 'accent', [0, 0.462, 0.152], { r: [-0.4, 0, 0] }), ring(0.082, 0.024, 'main', [0, 0.565, 0], { r: FLAT }), belt(0.198, 0.402, 0.022, '#f2a65a')] }
    },
    {
      kind: 'bottom', key: 'puddle_jump_capris', name: 'Hopscotch Capris', desc: 'Cropped for hopping. Chalk dust washes right out.',
      like: 'leggings', color: '#8cc9b5', accent: '#fff8ea', rarity: 'common', price: 90, stars: 3,
      model: { dye: { main: 'Capris', accent: 'Side stripe' }, parts: [hips('main'), ...legs(0.072, 0.07, 0.14, 'main', 'accent'), box(0.014, 0.12, 0.028, 'accent', [0.07, -0.065, 0], FEET)] }
    },
    {
      kind: 'held', key: 'daffodil_bunch', name: 'Bunch of Daffodils', desc: 'Picked with permission and a thank-you to the hill.',
      like: 'flower', color: '#ffe066', accent: '#f4a259', rarity: 'common', price: 75, stars: 4, sources: ['shop'],
      model: {
        dye: { main: 'Petals', accent: 'Centers' },
        parts: [cone(0.07, 0.2, '#fdf6e9', onStick(0.04), { ...HAND, r: [0, 0, 0.58 + Math.PI] }, 10), ...([[0.2, 0, 0.04], [0.17, 0.06, 0.02], [0.17, -0.06, 0.03]] as const).flatMap(([t, s, f]) => bloom(0.052, 'main', 'accent', onStick(t, s, f), 'handR', [1.1, 0, 0])), leaf(0.08, 'leaf', onStick(0.14, 0.08, -0.03), [0, 0, 0], HAND)]
      }
    },
    {
      kind: 'neckwear', key: 'petal_ruff', name: 'Petal Ruff', desc: 'A ring of soft petals, so your face is the flower.',
      like: 'scarf', color: '#ffc2d9', accent: '#fff1a8', rarity: 'uncommon', price: 200, stars: 9,
      model: { dye: { main: 'Petals', accent: 'Inner ring' }, parts: [...around(11).map((a) => ball(0.075, 'main', [Math.sin(a) * 0.16, 0.548, Math.cos(a) * 0.15], { s: [0.78, 0.3, 1], r: facing(a, 0.45) })), tube(0.105, 0.12, 0.035, 'accent', [0, 0.572, 0])] }
    }
  ]
};

const SUMMER: WardrobeSetDef = {
  id: 'set_long_sunny_days', name: 'Long Sunny Days', blurb: 'Beach-bag favorites that sell while the sun is high.', season: 'summer',
  rows: [
    {
      kind: 'headwear', key: 'sun_visor', name: 'Lemonade Visor', desc: 'All of the shade, none of the hat hair.',
      like: 'cap', color: '#ffe066', accent: '#ffffff', rarity: 'common', price: 65, stars: 1,
      model: { hair: 'show', dye: { main: 'Peak', accent: 'Band' }, parts: [tube(0.29, 0.293, 0.055, 'accent', [0, 0.115, -0.02], {}, 24), brim(0.27, 0.018, 'main', [0, 0.115, 0.13], { r: [0.24, 0, 0], s: [1, 1, 0.95] }), ball(0.03, '#8fd17e', [0, 0.12, 0.272], { s: [1, 1, 0.4] })] }
    },
    {
      kind: 'onepiece', key: 'melon_sundress', name: 'Melon Slice Sundress', desc: 'Juicy pink with a rind-green hem. Seeds sold on.',
      like: 'dress', color: '#f47c7c', accent: '#6fbf73', rarity: 'uncommon', price: 230, stars: 5,
      model: {
        dye: { main: 'Melon', accent: 'Rind' },
        parts: [body('main'), box(0.03, 0.09, 0.02, 'accent', [0.075, 0.545, 0.06], { r: [-0.6, 0, -0.3], sym: true }), skirt(0.172, 0.282, 0.36, 0.14, 'main'), skirt(0.283, 0.29, 0.142, 0.122, '#fdf6e9'), skirt(0.291, 0.3, 0.123, 0.098, 'accent'),
          ...[[-0.09, 0.27], [0.02, 0.22], [0.11, 0.28], [-0.03, 0.31]].map(([x, y]) => ball(0.013, 'dark', [x!, y!, Math.sqrt(Math.max(0.01, (0.191 + (0.352 - y!) * 0.43) ** 2 - x! * x!)) * 0.92], { s: [0.8, 1.4, 0.5] }))]
      }
    },
    {
      kind: 'bottom', key: 'splash_swim_shorts', name: 'Cannonball Swim Shorts', desc: 'Quick-drying and extremely proud of the splash.',
      like: 'shorts', color: '#4fb0cf', accent: '#ffd166', rarity: 'common', price: 80, stars: 2,
      model: { dye: { main: 'Shorts', accent: 'Cord and hem' }, parts: [hips('main'), ...legs(0.082, 0.092, 0.115, 'main', 'accent'), belt(0.188, 0.337, 0.022, 'accent', 0.88), pill(0.007, 0.05, 'accent', [0.015, 0.305, 0.172], { r: [0, 0, 0.3] }), pill(0.007, 0.05, 'accent', [-0.015, 0.305, 0.172], { r: [0, 0, -0.3] })] }
    },
    {
      kind: 'shoes', key: 'citrus_flip_flops', name: 'Citrus Flip-Flops', desc: 'Flip. Flop. The official sound of nothing urgent.',
      like: 'sandals', color: '#f7a440', accent: '#fff3c4', rarity: 'common', price: 50, stars: 0,
      model: { dye: { main: 'Soles', accent: 'Straps' }, parts: [foot('skin', [0.8, 0.5, 1.12]), sole('main', 0.03), pill(0.01, 0.055, 'accent', [0.026, -0.2, 0.055], { ...FEET, r: [1.2, 0.5, 0] }), pill(0.01, 0.055, 'accent', [-0.026, -0.2, 0.055], { ...FEET, r: [1.2, -0.5, 0] }), ball(0.014, 'accent', [0, -0.205, 0.088], FEET)] }
    },
    {
      kind: 'glasses', key: 'sunburst_shades', name: 'Sunburst Shades', desc: 'Two tiny suns for your face. Outlook: excellent.',
      like: 'sunglasses', color: '#ffcf3f', accent: '#5a4a66', rarity: 'uncommon', price: 150, stars: 8, sources: ['shop'],
      model: {
        dye: { main: 'Rays', accent: 'Lenses' },
        parts: [tube(0.07, 0.07, 0.012, 'main', [0.092, -0.018, 0.246], { at: 'head', r: [Q, 0, -0.34], sym: true }, 6), tube(0.07, 0.07, 0.011, 'main', [0.092, -0.018, 0.246], { at: 'head', r: [Q, Math.PI / 6, -0.34], sym: true }, 3), tube(0.047, 0.047, 0.02, 'accent', [0.093, -0.018, 0.249], { at: 'head', r: [Q, 0, -0.34], sym: true }, 14),
          pill(0.007, 0.04, 'main', [0, -0.01, 0.27], { at: 'head', r: [0, 0, Q] }), tube(0.006, 0.006, 0.19, 'main', [0.215, -0.015, 0.12], { at: 'head', r: [Q, 0, 0], sym: true }, 6)]
      }
    },
    {
      kind: 'trinket', key: 'duck_pool_ring', name: 'Duck Pool Ring', desc: 'Technically swimwear. Emotionally, a very good friend.',
      like: 'backpack', color: '#ffd84f', accent: '#f4914a', rarity: 'rare', price: 330, stars: 15,
      model: { dye: { main: 'Duck', accent: 'Beak' }, parts: [ring(0.245, 0.062, 'main', [0, 0.3, 0], { r: FLAT }), ball(0.075, 'main', [0, 0.4, 0.3]), cone(0.03, 0.05, 'accent', [0, 0.395, 0.383], { r: [Q, 0, 0], s: [1.3, 1, 0.6] }, 8), ball(0.012, 'dark', [0.035, 0.425, 0.36], { sym: true }), leaf(0.07, 'main', [0, 0.38, -0.31], [-0.7, 0, 0], { s: [0.8, 1, 0.4] })] }
    }
  ]
};

const AUTUMN: WardrobeSetDef = {
  id: 'set_leaf_pile', name: 'Leaf Pile', blurb: 'Crunchy-colored layers for cider weather.', season: 'autumn',
  rows: [
    {
      kind: 'headwear', key: 'maple_leaf_crown', name: 'Golden Leaf Crown', desc: 'Woven from leaves that volunteered.',
      like: 'flowerCrown', color: '#e2803a', accent: '#d9b13f', rarity: 'uncommon', price: 170, stars: 4,
      model: { hair: 'show', dye: { main: 'Orange leaves', accent: 'Gold leaves' }, parts: [tube(0.284, 0.287, 0.022, '#8a6247', [0, 0.14, -0.03], {}, 20), ...around(10).map((a, i) => leaf(0.075, i % 2 ? 'accent' : 'main', [Math.sin(a) * 0.292, 0.185, Math.cos(a) * 0.292 - 0.03], facing(a, i % 2 ? 0.45 : 0.15), { s: [0.6, 1, 0.22] })), ball(0.024, '#c9455a', [0.06, 0.155, 0.268]), ball(0.02, '#c9455a', [0.095, 0.165, 0.256])] }
    },
    {
      kind: 'outerwear', key: 'corduroy_chore_jacket', name: 'Cider House Jacket', desc: 'Corduroy with elbow patches and an apple in one pocket.',
      like: 'cardigan', color: '#b5673c', accent: '#f3e2c2', rarity: 'uncommon', price: 260, stars: 9,
      model: { dye: { main: 'Corduroy', accent: 'Lining and shirt' }, parts: [body('accent'), jacket('main', 0.5), ...sleeve('long', 'main', 'accent'), skirt(0.192, 0.2, 0.335, 0.28, 'main'), box(0.075, 0.045, 0.022, 'accent', [0.07, 0.535, 0.115], { r: [-0.5, 0.35, -0.5], sym: true }), box(0.062, 0.055, 0.018, 'main', [0.105, 0.36, 0.145], { r: [0, 0.6, 0], sym: true }), ball(0.024, '#c9455a', [0.105, 0.395, 0.147]), ball(0.04, 'accent', [0.04, -0.085, -0.01], { at: 'armL', sym: true, s: [0.75, 1, 0.8] })] }
    },
    {
      kind: 'bottom', key: 'harvest_plaid_kilt', name: 'Harvest Plaid Wrap', desc: 'A pleated plaid wrap with a big brass pin.',
      like: 'skirt', color: '#8a3f3a', accent: '#e2b86c', pattern: 'checker', rarity: 'uncommon', price: 175, stars: 7,
      model: { dye: { main: 'Plaid', accent: 'Checks' }, parts: [hips('main'), skirt(0.184, 0.226, 0.34, 0.16, 'main', 12), box(0.11, 0.17, 0.018, 'main', [0.06, 0.25, 0.187], { r: [-0.2, 0.18, 0] }), pill(0.008, 0.05, 'gold', [0.1, 0.2, 0.2]), belt(0.197, 0.346, 0.028, '#6f4b3a')] }
    },
    {
      kind: 'shoes', key: 'crunch_leaf_boots', name: 'Leaf-Crunch Boots', desc: 'Lace-ups tuned for maximum crunch per step.',
      like: 'boots', color: '#a8562f', accent: '#f0cf8a', rarity: 'common', price: 125, stars: 3,
      model: { dye: { main: 'Leather', accent: 'Laces and lining' }, parts: [foot('main'), sole('#5a3a28', 0.03), shaft(0.069, 0.071, 0.12, 'main'), tube(0.074, 0.071, 0.024, 'accent', [0, -0.112, 0], FEET, 12), ...[-0.14, -0.163, -0.186].map((y) => pill(0.006, 0.034, 'accent', [0, y, 0.069], { ...FEET, r: [0, 0, Q] }))] }
    },
    {
      kind: 'held', key: 'pocket_pumpkin', name: 'Pocket Pumpkin', desc: 'Small, round and very reassuring to hold.',
      like: 'necklace', color: '#f28c38', accent: '#6f8f4a', rarity: 'common', price: 100, stars: 2,
      model: { dye: { main: 'Pumpkin', accent: 'Stem' }, parts: [ball(0.075, 'main', [0, -0.035, 0.055], { ...HAND, s: [1, 0.8, 1] }), ...around(6).map((a) => ball(0.045, 'main', [Math.sin(a) * 0.045, -0.035, 0.055 + Math.cos(a) * 0.045], { ...HAND, s: [0.9, 1.25, 0.9] })), tube(0.01, 0.016, 0.045, 'accent', [0, 0.04, 0.055], { ...HAND, r: [0.2, 0, 0.2] }, 6), leaf(0.035, 'accent', [0.03, 0.03, 0.06], [0.9, 0, -1.2], HAND)] }
    }
  ]
};

const WINTER: WardrobeSetDef = {
  id: 'set_first_snow', name: 'First Snow', blurb: 'For snow days, sledding and coming back in for cocoa.', season: 'winter',
  rows: [
    {
      kind: 'headwear', key: 'snow_hood', name: 'Snow Fluff Hood', desc: 'A snug hood edged with fluff. You are the marshmallow now.',
      like: 'hood', color: '#8fb8dc', accent: '#ffffff', rarity: 'uncommon', price: 200, stars: 5,
      model: { hair: 'hide', dye: { main: 'Hood', accent: 'Fluff' }, parts: [...wrapHood('main'), hoodEdge('accent', 0.042), tube(0.15, 0.225, 0.11, 'main', [0, -0.245, -0.03], { s: [1, 1, 0.95] }), fluff(0.045, 'accent', [0, 0.3, -0.12])] }
    },
    {
      kind: 'top', key: 'snowflake_turtleneck', name: 'Quiet Snow Turtleneck', desc: 'Ribbed, roomy and as hushed as fresh snow.',
      like: 'sweater', color: '#e4ecf5', accent: '#7f9fd1', rarity: 'common', price: 150, stars: 1,
      model: { dye: { main: 'Knit', accent: 'Snowflake and ribbing' }, parts: [body('main', 1.03), ...sleeve('long', 'main', 'accent'), tube(0.092, 0.1, 0.06, 'main', [0, 0.572, 0]), belt(0.198, 0.322, 0.034, 'accent'), ...[0, Math.PI / 3, -Math.PI / 3].map((a) => pill(0.008, 0.075, 'accent', [0, 0.435, 0.156], { r: [-0.12, 0, a] }))] }
    },
    {
      kind: 'bottom', key: 'sledding_bibs', name: 'Sledding Snow Pants', desc: 'Padded in exactly the place that finds the hill.',
      like: 'cargo', color: '#46557f', accent: '#ffcf6b', rarity: 'common', price: 160, stars: 3,
      model: { dye: { main: 'Snow pants', accent: 'Stripe and patches' }, parts: [hips('main'), ...legs(0.086, 0.086, 0.2, 'main'), ring(0.082, 0.014, 'main', [0, -0.07, 0], { ...FEET, r: FLAT }), tube(0.09, 0.09, 0.026, 'accent', [0, -0.145, 0], FEET, 12), belt(0.19, 0.335, 0.03, 'accent', 0.88), box(0.06, 0.05, 0.044, 'accent', [0, -0.1, 0.082], FEET)] }
    },
    {
      kind: 'held', key: 'cocoa_mug', name: 'Marshmallow Cocoa Mug', desc: 'Never empty, never too hot, always one marshmallow extra.',
      like: 'necklace', color: '#d9655f', accent: '#fdf6e9', rarity: 'common', price: 110, stars: 0,
      model: { dye: { main: 'Mug', accent: 'Stripe' }, parts: [tube(0.056, 0.05, 0.095, 'main', [0, 0.005, 0.075], HAND, 14), tube(0.057, 0.055, 0.02, 'accent', [0, 0.005, 0.075], HAND, 14), tube(0.047, 0.047, 0.006, '#6b4032', [0, 0.053, 0.075], HAND, 14), box(0.028, 0.022, 0.028, 'white', [-0.015, 0.06, 0.085], { ...HAND, r: [0.2, 0.4, 0] }), box(0.028, 0.022, 0.028, 'white', [0.018, 0.06, 0.065], { ...HAND, r: [0, -0.3, 0.2] }), ring(0.028, 0.009, 'main', [-0.068, 0.005, 0.075], HAND)] }
    },
    {
      kind: 'neckwear', key: 'chunky_snow_cowl', name: 'Chunky Snow Cowl', desc: 'Two loops of very big yarn. Winter has been notified.',
      like: 'scarf', color: '#c7a6dd', accent: '#f4efe4', rarity: 'uncommon', price: 180, stars: 6,
      model: { dye: { main: 'Upper loop', accent: 'Lower loop' }, parts: [ring(0.112, 0.045, 'main', [0, 0.578, 0], { r: [Q + 0.08, 0, 0] }), ring(0.135, 0.045, 'accent', [0, 0.52, 0.012], { r: [Q - 0.12, 0, 0] })] }
    }
  ]
};

/* ------------------------------------------------------------------ */
/* Moods and occasions                                                 */
/* ------------------------------------------------------------------ */

const SLOW_MORNING: WardrobeSetDef = {
  id: 'set_slow_morning', name: 'Slow Morning', blurb: 'Soft things for days that start after breakfast.',
  rows: [
    {
      kind: 'top', key: 'button_pajama_top', name: 'Button Pajama Top', desc: 'Piped edges, one pocket, zero plans before ten.',
      like: 'cardigan', color: '#a9c8ea', accent: '#ffffff', pattern: 'stripes', rarity: 'common', price: 70, stars: 0, sources: ['shop', 'gift'],
      model: { dye: { main: 'Pajama', accent: 'Stripes and piping' }, parts: [body('main', 1.02), skirt(0.187, 0.2, 0.335, 0.262, 'main'), ...sleeve('long', 'main', 'accent'), collar('accent', 0.08), ...buttons(4, 'accent', 0.485, 0.05, 0, 0.152), box(0.055, 0.05, 0.014, 'accent', [0.085, 0.42, 0.142], { r: [-0.05, 0.45, 0] })] }
    },
    {
      kind: 'bottom', key: 'drowsy_pajama_pants', name: 'Drowsy Pajama Pants', desc: 'Loose, sleepy and long enough to scuff the floor.',
      like: 'pants', color: '#a9c8ea', accent: '#ffffff', pattern: 'stripes', rarity: 'common', price: 65, stars: 0,
      model: { dye: { main: 'Pajama', accent: 'Stripes and tie' }, parts: [hips('main'), ...legs(0.079, 0.09, 0.215, 'main'), ball(0.015, 'accent', [0, 0.325, 0.168]), leaf(0.032, 'accent', [0.026, 0.312, 0.17], [0, 0, 1.2]), leaf(0.032, 'accent', [-0.026, 0.312, 0.17], [0, 0, -1.2])] }
    },
    {
      kind: 'outerwear', key: 'cloud_dressing_gown', name: 'Cloud Bathrobe', desc: 'Plush to the knees. Pairs well with a second cup of tea.',
      like: 'kimono', color: '#f7dfe6', accent: '#e8a9bd', rarity: 'uncommon', price: 200, stars: 8, sources: ['shop', 'gift'],
      model: { dye: { main: 'Robe', accent: 'Collar and tie' }, parts: [body('main', 1.05), ...sleeve('long', 'main'), tube(0.08, 0.08, 0.04, 'accent', [0, -0.152, 0], { at: 'armL', sym: true }, 12), skirt(0.193, 0.242, 0.34, 0.12, 'main'), belt(0.196, 0.36, 0.036, 'accent'), box(0.042, 0.19, 0.028, 'accent', [0.045, 0.485, 0.128], { r: [-0.42, 0.1, -0.42], sym: true }), pill(0.013, 0.09, 'accent', [0.06, 0.29, 0.196], { r: [-0.2, 0, 0.12] }), pill(0.013, 0.07, 'accent', [0.03, 0.3, 0.196], { r: [-0.2, 0, -0.12] })] }
    },
    {
      kind: 'headwear', key: 'droopy_nightcap', name: 'Droopy Nightcap', desc: 'Long, floppy and already halfway to a nap.',
      like: 'beanie', color: '#7f8fd6', accent: '#ffe9a8', pattern: 'stars', rarity: 'common', price: 95, stars: 7,
      model: { hair: 'flatten', dye: { main: 'Cap', accent: 'Stars and pom-pom' }, parts: [dome(0.288, 'main', [0, 0.085, -0.025], { s: [1, 0.9, 1] }), cone(0.2, 0.26, 'main', [0.12, 0.35, -0.04], { r: [0, 0, -0.85] }, 14), pill(0.055, 0.12, 'main', [0.29, 0.31, -0.05], { r: [0, 0, 0.35] }), fluff(0.06, 'accent', [0.335, 0.2, -0.05]), tube(0.295, 0.297, 0.05, 'accent', [0, 0.095, -0.025], {}, 20)] }
    },
    {
      kind: 'shoes', key: 'snail_slippers', name: 'Snail Slippers', desc: 'For arriving at the kettle in your own good time.',
      like: 'slippers', color: '#f3dcb0', accent: '#5fa89c', rarity: 'uncommon', price: 130, stars: 9, sources: ['shop', 'drop'],
      model: { dye: { main: 'Snail', accent: 'Shell' }, parts: [foot('main', [1.02, 0.6, 1.62]), sole('#fdf6e9', 0.014), ...([[0.05, 'accent', 0], [0.034, 'main', 0.02], [0.019, 'accent', 0.036]] as const).map(([r, mat, up]) => tube(r * 0.8, r, 0.024, mat, [0, -0.196 + up * 0.8, 0.088 + up * 0.6], { ...FEET, r: [0.64, 0, 0] }, 12)), pill(0.007, 0.03, 'main', [0.022, -0.2, 0.138], { ...FEET, r: [0.35, 0, -0.35] }), pill(0.007, 0.03, 'main', [-0.022, -0.2, 0.138], { ...FEET, r: [0.35, 0, 0.35] })] }
    },
    {
      kind: 'glasses', key: 'sleep_mask', name: 'Moonlight Sleep Mask', desc: 'Pushed up on your forehead, for naps on standby.',
      like: 'sunglasses', color: '#6f6fb8', accent: '#ffe9a8', rarity: 'common', price: 75, stars: 6, sources: ['shop', 'gift'],
      model: { dye: { main: 'Mask', accent: 'Lashes and edge' }, parts: [ball(0.075, 'main', [0.07, 0.115, 0.238], { at: 'head', r: [-0.4, 0.3, 0], s: [1.15, 0.72, 0.4], sym: true }), ring(0.03, 0.006, 'accent', [0.075, 0.12, 0.27], { at: 'head', r: [-0.4, 0.3, Math.PI], sym: true }, Math.PI), tube(0.29, 0.29, 0.022, 'accent', [0, 0.115, -0.03], { at: 'head' }, 24)] }
    },
    {
      kind: 'held', key: 'bedtime_bear', name: 'Patches the Nap Bear', desc: 'A well-loved plush bear. Expert listener, terrible at chess.',
      like: 'flower', color: '#c99a6b', accent: '#f3dcb0', rarity: 'uncommon', price: 190, stars: 11, sources: ['shop', 'gift'],
      model: { dye: { main: 'Fur', accent: 'Muzzle and tummy' }, parts: [ball(0.06, 'main', [-0.02, -0.12, 0.06], { ...HAND, s: [1, 1.15, 0.9] }), ball(0.055, 'main', [-0.02, -0.03, 0.065], HAND), ball(0.022, 'main', [0.022, 0.012, 0.06], HAND), ball(0.022, 'main', [-0.062, 0.012, 0.06], HAND), ball(0.026, 'accent', [-0.02, -0.04, 0.11], { ...HAND, s: [1, 0.8, 0.6] }), ball(0.036, 'accent', [-0.02, -0.12, 0.098], { ...HAND, s: [1, 1.15, 0.5] }), ball(0.007, 'dark', [-0.002, -0.02, 0.115], HAND), ball(0.007, 'dark', [-0.038, -0.02, 0.115], HAND), ball(0.024, 'main', [0.025, -0.17, 0.08], HAND), ball(0.024, 'main', [-0.065, -0.17, 0.08], HAND)] }
    }
  ]
};

const GREEN_THUMB: WardrobeSetDef = {
  id: 'set_green_thumb', name: 'Green Thumb', blurb: 'Sturdy, muddy-knee clothes for people who talk to plants.',
  rows: [
    {
      kind: 'onepiece', key: 'potting_shed_dungarees', name: 'Potting Shed Dungarees', desc: 'Knee patches, deep pockets and soil from three seasons.',
      like: 'overalls', color: '#5f8f7a', accent: '#f2c9a0', rarity: 'uncommon', price: 210, stars: 9, ownLegs: true,
      model: { dye: { main: 'Dungarees', accent: 'Shirt and patches' }, parts: [body('accent'), ...sleeve('elbow', 'accent'), hips('main'), belt(0.188, 0.35, 0.05, 'main', 0.88), box(0.19, 0.15, 0.035, 'main', [0, 0.425, 0.138], { r: [-0.12, 0, 0] }), box(0.032, 0.17, 0.018, 'main', [0.07, 0.505, 0.113], { r: [-0.55, 0, 0], sym: true }), ...legs(0.082, 0.082, 0.19, 'main'), tube(0.087, 0.087, 0.03, 'accent', [0, -0.18, 0], FEET, 12), tube(0.036, 0.036, 0.044, 'accent', [0, -0.095, 0.078], { ...FEET, r: FLAT }, 6), box(0.1, 0.06, 0.014, 'main', [0, 0.415, 0.162], { r: [-0.12, 0, 0] })] }
    },
    {
      kind: 'headwear', key: 'beekeeper_brim', name: 'Wide Garden Brim', desc: 'A generous straw brim with a daisy chain around the crown.',
      like: 'strawHat', color: '#ecd28e', accent: '#ffffff', rarity: 'uncommon', price: 180, stars: 13,
      model: { hair: 'flatten', dye: { main: 'Straw', accent: 'Daisies' }, parts: [tube(0.27, 0.5, 0.075, 'main', [0, 0.185, -0.025], {}, 24), dome(0.225, 'main', [0, 0.2, -0.025], { s: [1, 0.9, 1] }), tube(0.228, 0.232, 0.03, 'leaf', [0, 0.235, -0.025], {}, 18), ...[-0.9, 0, 0.9].flatMap((a) => bloom(0.042, 'accent', 'gold', [Math.sin(a) * 0.235, 0.25, Math.cos(a) * 0.235 - 0.02], undefined, [Q - 0.2, 0, 0]))] }
    },
    {
      kind: 'trinket', key: 'garden_gloves', name: 'Thorn-Proof Gloves', desc: 'Tough palms, floral cuffs. Roses respect them.',
      like: 'necklace', color: '#8cc97a', accent: '#f7a8c4', rarity: 'common', price: 80, stars: 8, sources: ['shop', 'gift'],
      model: { dye: { main: 'Gloves', accent: 'Cuffs' }, parts: [ball(0.066, 'main', [0, -0.202, 0], { at: 'armL', sym: true }), ball(0.024, 'main', [-0.03, -0.2, 0.052], { at: 'armL', sym: true }), tube(0.06, 0.076, 0.05, 'accent', [0, -0.148, 0], { at: 'armL', sym: true, r: [Math.PI, 0, 0] }, 12)] }
    },
    {
      kind: 'held', key: 'lucky_trowel', name: 'Lucky Trowel', desc: 'Finds a worm every time. The worm is fine, thank you.',
      like: 'flower', color: '#d98f4e', accent: '#b8c4c9', rarity: 'common', price: 70, stars: 7,
      model: { dye: { main: 'Handle', accent: 'Blade' }, parts: [tube(0.017, 0.021, 0.12, 'main', [0, 0, 0.05], { ...HAND, r: FLAT }, 10), tube(0.008, 0.008, 0.05, 'accent', [0, 0, 0.13], { ...HAND, r: FLAT }, 8), leaf(0.075, 'accent', [0, 0, 0.21], [Q, 0, 0], { ...HAND, s: [0.6, 1, 0.22] }), ball(0.022, 'main', [0, 0, -0.012], HAND)] }
    },
    {
      kind: 'bag', key: 'seedling_tool_belt', name: 'Seedling Tool Belt', desc: 'Twine, snips and one passenger who needs sun by noon.',
      like: 'backpack', color: '#a9713c', accent: '#d97a5a', rarity: 'uncommon', price: 170, stars: 14,
      model: { dye: { main: 'Leather', accent: 'Flower pot' }, parts: [belt(0.202, 0.325, 0.032, 'main'), box(0.026, 0.036, 0.016, 'gold', [0, 0.325, 0.184]), box(0.075, 0.08, 0.045, 'main', [0.13, 0.29, 0.155], { r: [0, 0.65, 0] }), tube(0.036, 0.026, 0.05, 'accent', [-0.13, 0.31, 0.16], {}, 10), leaf(0.034, 'leaf', [-0.115, 0.36, 0.16], [0, 0, -0.6]), leaf(0.034, 'leaf', [-0.145, 0.36, 0.16], [0, 0, 0.6]), pill(0.01, 0.06, '#e76f6f', [0.12, 0.345, 0.16]), pill(0.01, 0.05, '#b8c4c9', [0.15, 0.34, 0.14])] }
    },
    {
      kind: 'shoes', key: 'muddy_wellies', name: 'Muddy Path Boots', desc: 'Tall and splash-proof. The mud is part of the design.',
      like: 'rainBoots', color: '#4f7f6a', accent: '#8a6247', rarity: 'common', price: 105, stars: 10,
      model: { dye: { main: 'Boots', accent: 'Mud line' }, parts: [foot('main', [1.02, 0.66, 1.36]), sole('#5a3a28', 0.026), tube(0.074, 0.076, 0.035, 'accent', [0, -0.225, 0.012], { ...FEET, s: [0.98, 1, 1.28] }, 9), shaft(0.08, 0.074, 0.165, 'main'), tube(0.083, 0.083, 0.016, 'white', [0, -0.076, 0], FEET, 12), box(0.024, 0.045, 0.012, 'white', [0.08, -0.105, 0], { ...FEET, r: [0, Q, 0] })] }
    }
  ]
};

const PUDDLE_DAY: WardrobeSetDef = {
  id: 'set_puddle_day', name: 'Puddle Day', blurb: 'Because rain is just the island watering you, too.',
  rows: [
    {
      kind: 'headwear', key: 'drizzle_brim_hat', name: 'Drizzle Brim Hat', desc: 'Short in front, long in back, dry in the middle.',
      like: 'bucketHat', color: '#ffc83d', accent: '#4f6d8f', rarity: 'common', price: 100, stars: 15,
      model: { hair: 'flatten', dye: { main: 'Hat', accent: 'Lining' }, parts: [dome(0.27, 'main', [0, 0.13, -0.03], { s: [1, 0.95, 1] }), tube(0.25, 0.37, 0.075, 'main', [0, 0.132, -0.06], { r: [-0.14, 0, 0], s: [1, 1, 1.12] }, 20), tube(0.277, 0.281, 0.024, 'accent', [0, 0.182, -0.033], {}, 20)] }
    },
    {
      kind: 'outerwear', key: 'cloudburst_cape_coat', name: 'Cloudburst Swing Coat', desc: 'A swishy A-line raincoat with a proper storm flap.',
      like: 'raincoat', color: '#5fb8a8', accent: '#fff0c9', rarity: 'uncommon', price: 260, stars: 21,
      model: { dye: { main: 'Coat', accent: 'Toggles and lining' }, parts: [body('main', 1.04), ...sleeve('long', 'main', 'accent'), skirt(0.18, 0.285, 0.38, 0.13, 'main'), tube(0.095, 0.2, 0.09, 'main', [0, 0.515, 0], { s: [1, 1, 0.92] }), ...[0.45, 0.385, 0.32].map((y, i) => pill(0.012, 0.035, 'accent', [0, y, 0.168 + i * 0.012], { r: [0, 0, Q] })), ring(0.1, 0.042, 'accent', [0, 0.57, -0.075], { r: [1.15, 0, 0] })] }
    },
    {
      kind: 'onepiece', key: 'splash_bib_waders', name: 'Splash Bib Waders', desc: 'One piece, two boots, all the puddles.',
      like: 'overalls', color: '#e8874f', accent: '#fdf6e9', rarity: 'uncommon', price: 230, stars: 23, ownLegs: true,
      model: { dye: { main: 'Waders', accent: 'Shirt and straps' }, parts: [body('accent'), ...sleeve('long', 'accent'), hips('main'), tube(0.172, 0.19, 0.15, 'main', [0, 0.4, 0], { s: [1, 1, 0.89] }, 20), ...legs(0.088, 0.092, 0.2, 'main'), box(0.026, 0.13, 0.016, 'dark', [0.075, 0.51, 0.108], { r: [-0.6, 0, 0], sym: true }), box(0.09, 0.07, 0.018, 'main', [0, 0.41, 0.16], { r: [-0.08, 0, 0] }), box(0.095, 0.02, 0.02, 'accent', [0, 0.45, 0.158], { r: [-0.08, 0, 0] })] }
    },
    {
      kind: 'shoes', key: 'froggy_galoshes', name: 'Hoppy Frog Boots', desc: 'Two frogs, one per foot. They have opinions about puddles.',
      like: 'rainBoots', color: '#7fc96a', accent: '#ffffff', rarity: 'uncommon', price: 165, stars: 19, sources: ['shop', 'drop'],
      model: { dye: { main: 'Frogs', accent: 'Eyes' }, parts: [foot('main', [1.05, 0.68, 1.36]), sole('dark'), shaft(0.078, 0.074, 0.13, 'main'), ball(0.023, 'accent', [0.026, -0.18, 0.082], FEET), ball(0.023, 'accent', [-0.026, -0.18, 0.082], FEET), ball(0.011, 'dark', [0.028, -0.178, 0.101], FEET), ball(0.011, 'dark', [-0.028, -0.178, 0.101], FEET)] }
    },
    {
      kind: 'held', key: 'clear_dome_umbrella', name: 'Bubble Umbrella', desc: 'See-through, so you can wave at the rain.',
      like: 'necklace', color: '#7fb8e8', accent: '#ffffff', rarity: 'rare', price: 350, stars: 24, sources: ['shop', 'drop'],
      model: { dye: { main: 'Trim and tip', accent: 'Handle' }, parts: [stick(-0.09, 1.12, 0.009, 'accent', 0.3, 0.05), dome(0.32, 'glass', onStick(0.84, 0, 0.05, 0.3), { ...ALONG(0.3), s: [1, 0.85, 1] }), tube(0.322, 0.322, 0.018, 'main', onStick(0.845, 0, 0.05, 0.3), ALONG(0.3), 24), ball(0.02, 'main', onStick(1.13, 0, 0.05, 0.3), HAND), ring(0.025, 0.009, 'main', onStick(-0.09, 0.025, 0.05, 0.3), { ...HAND, r: [0, 0, Math.PI + 0.3] }, Math.PI)] }
    },
    {
      kind: 'neckwear', key: 'raindrop_pendant', name: 'Raindrop Pendant', desc: 'The first drop of a storm, politely asked to stay.',
      like: 'necklace', color: '#6fc3ea', accent: '#e8eef2', rarity: 'uncommon', price: 150, stars: 17,
      model: { dye: { main: 'Raindrop', accent: 'Chain' }, parts: [ring(0.108, 0.006, 'accent', [0, 0.545, 0.028], { r: [Q - 0.55, 0, 0] }), ball(0.026, 'main', [0, 0.462, 0.156]), cone(0.021, 0.045, 'main', [0, 0.492, 0.152])] }
    }
  ]
};

const PARTY_NIGHT: WardrobeSetDef = {
  id: 'set_party_night', name: 'Party Night', blurb: 'Swish, sparkle and ribbons for any evening worth remembering.',
  rows: [
    {
      kind: 'onepiece', key: 'twirl_ribbon_dress', name: 'Ribbon Twirl Dress', desc: 'Built for spinning. Warranty void if you stand still.',
      like: 'dress', color: '#e76f8f', accent: '#ffe08a', rarity: 'rare', price: 390, stars: 32,
      model: { dye: { main: 'Dress', accent: 'Ribbons' }, parts: [body('main'), ...sleeve('cap', 'accent'), skirt(0.172, 0.33, 0.35, 0.135, 'main', 24), skirt(0.299, 0.311, 0.2, 0.182, 'accent', 24), skirt(0.331, 0.343, 0.15, 0.13, 'accent', 24), belt(0.182, 0.36, 0.034, 'accent'), ball(0.022, 'accent', [0, 0.36, -0.165]), leaf(0.075, 'accent', [0.065, 0.375, -0.175], [0, 0, -1.2], { s: [0.75, 1, 0.3] }), leaf(0.075, 'accent', [-0.065, 0.375, -0.175], [0, 0, 1.2], { s: [0.75, 1, 0.3] })] }
    },
    {
      kind: 'outerwear', key: 'confetti_blazer', name: 'Confetti Blazer', desc: 'Smart from afar, a small celebration up close.',
      like: 'cardigan', color: '#3f3a63', accent: '#ff9fb0', pattern: 'dots', rarity: 'rare', price: 410, stars: 36,
      model: { dye: { main: 'Blazer', accent: 'Confetti and lapels' }, parts: [body('#fdf6e9'), jacket('main', 0.62), ...sleeve('long', 'main', 'accent'), box(0.04, 0.16, 0.018, 'accent', [0.055, 0.485, 0.135], { r: [-0.42, 0.15, -0.35], sym: true }), box(0.045, 0.02, 0.016, '#ffd166', [0.105, 0.445, 0.136], { r: [0, 0.6, 0.15] }), ...buttons(2, 'gold', 0.4, 0.05, 0.03, 0.157)] }
    },
    {
      kind: 'bottom', key: 'swish_evening_trousers', name: 'Swish Evening Trousers', desc: 'Satin stripe, soft drape, excellent at doorways.',
      like: 'pants', color: '#3f3a63', accent: '#c3b1e1', rarity: 'uncommon', price: 200, stars: 34,
      model: { dye: { main: 'Trousers', accent: 'Satin stripe' }, parts: [hips('main'), ...legs(0.078, 0.094, 0.215, 'main'), box(0.012, 0.19, 0.026, 'accent', [0.085, -0.105, 0], { ...FEET, r: [0, 0, 0.08] }), belt(0.189, 0.34, 0.045, 'accent', 0.88)] }
    },
    {
      kind: 'headwear', key: 'party_cone_hat', name: 'Party Cone Hat', desc: 'Worn at a tilt. Every finished list deserves one.',
      like: 'wizard', color: '#7fd1c7', accent: '#ff9fb0', pattern: 'stripes', rarity: 'common', price: 80, stars: 31, sources: ['shop', 'gift'],
      model: { hair: 'show', dye: { main: 'Cone', accent: 'Stripes and tuft' }, parts: [cone(0.115, 0.26, 'main', [0.08, 0.4, -0.01], { r: [0, 0, -0.24] }, 16), tube(0.12, 0.122, 0.02, 'accent', [0.05, 0.28, -0.01], { r: [0, 0, -0.24] }, 16), fluff(0.042, 'accent', [0.113, 0.535, -0.01])] }
    },
    {
      kind: 'held', key: 'star_sparkler', name: 'Everlasting Sparkler', desc: 'Fizzes softly and never quite burns out. Same.',
      like: 'flower', color: '#ffd166', accent: '#ff9fb0', rarity: 'uncommon', price: 210, stars: 38, sources: ['shop', 'drop'],
      model: { dye: { main: 'Sparks', accent: 'Embers' }, parts: [stick(-0.08, 0.28, 0.006, '#8d8794'), ...sparkle(0.075, 'main', onStick(0.32), 'handR'), gem(0.06, 'main', onStick(0.32), { ...HAND, r: [0, 0, 0.78], s: [0.3, 1.3, 0.3] }), gem(0.06, 'main', onStick(0.32), { ...HAND, r: [0, 0, -0.78], s: [0.3, 1.3, 0.3] }), gem(0.016, 'accent', onStick(0.42, 0.05), HAND), gem(0.016, 'accent', onStick(0.38, -0.09), HAND), gem(0.014, 'accent', onStick(0.24, 0.07), HAND)] }
    },
    {
      kind: 'shoes', key: 'dancing_ribbon_shoes', name: 'Dancing Ribbon Shoes', desc: 'Soft soles with ankle ribbons that keep time.',
      like: 'loafers', color: '#e76f8f', accent: '#ffe08a', rarity: 'uncommon', price: 190, stars: 33,
      model: { dye: { main: 'Shoes', accent: 'Ribbons' }, parts: [foot('main', [0.88, 0.5, 1.34]), sole('white', 0.014), tube(0.063, 0.064, 0.014, 'accent', [0, -0.185, 0], { ...FEET, r: [0.35, 0, 0] }, 12), tube(0.063, 0.064, 0.014, 'accent', [0, -0.15, 0], { ...FEET, r: [-0.35, 0, 0] }, 12), leaf(0.032, 'accent', [0.024, -0.12, 0.063], [0, 0, -1.1], FEET), leaf(0.032, 'accent', [-0.024, -0.12, 0.063], [0, 0, 1.1], FEET), ball(0.012, 'accent', [0, -0.122, 0.066], FEET)] }
    }
  ]
};

const DRESS_UP: WardrobeSetDef = {
  id: 'set_dress_up_box', name: 'Dress-Up Box', blurb: 'Costume trunk treasures. Pretending is encouraged.',
  rows: [
    {
      kind: 'headwear', key: 'bumble_antennae', name: 'Bumble Antennae', desc: 'Two bouncy feelers for detecting picnics.',
      like: 'headband', color: '#4a3f45', accent: '#ffcf3f', rarity: 'uncommon', price: 160, stars: 16, sources: ['shop', 'gift'],
      model: { hair: 'show', dye: { main: 'Band', accent: 'Pom-poms' }, parts: [ring(0.285, 0.016, 'main', [0, 0.01, -0.02], { r: [-0.2, 0, 0] }, Math.PI), pill(0.009, 0.13, 'main', [0.125, 0.36, -0.06], { r: [0, 0, -0.35], sym: true }), fluff(0.045, 'accent', [0.155, 0.45, -0.06], undefined, true)] }
    },
    {
      kind: 'back', key: 'bumble_wings', name: 'Bumble Wings', desc: 'Not aerodynamic on paper. Nobody has told them.',
      like: 'wings', color: '#e8f6fb', accent: '#4a3f45', rarity: 'rare', price: 360, stars: 20, sources: ['shop', 'drop'],
      model: { dye: { main: 'Wings', accent: 'Stripe harness' }, parts: [leaf(0.15, 'main', [0.12, 0.08, 0], [0, 0, -0.95], { at: 'wingL', s: [0.68, 1.15, 0.1], sym: true }), leaf(0.1, 'main', [0.09, -0.05, 0], [0, 0, -1.75], { at: 'wingL', s: [0.68, 1.15, 0.1], sym: true }), belt(0.187, 0.42, 0.028, 'accent'), belt(0.19, 0.35, 0.028, '#ffcf3f'), ball(0.05, 'accent', [0, 0.45, -0.155])] }
    },
    {
      kind: 'headwear', key: 'little_dragon_hood', name: 'Little Dragon Hood', desc: 'Horns, spikes and a strict no-fire-indoors policy.',
      like: 'hood', color: '#6fb38a', accent: '#ffd98a', rarity: 'rare', price: 420, stars: 42, sources: ['shop', 'drop'],
      model: { hair: 'hide', dye: { main: 'Scales', accent: 'Horns and spikes' }, parts: [...wrapHood('main'), hoodEdge('main', 0.027), tube(0.15, 0.22, 0.1, 'main', [0, -0.245, -0.03], { s: [1, 1, 0.95] }), cone(0.042, 0.14, 'accent', [0.14, 0.315, 0.0], { r: [-0.25, 0, -0.35], sym: true }, 8), ...([[0.315, -0.1, -0.2], [0.225, -0.24, -0.85], [0.05, -0.365, -1.45]] as const).map(([y, z, r]) => cone(0.05, 0.1, 'accent', [0, y, z], { r: [r, 0, 0], s: [0.45, 1, 1] }, 4)), ball(0.034, 'white', [0.1, 0.225, 0.14], { sym: true }), ball(0.017, 'dark', [0.103, 0.232, 0.167], { sym: true })] }
    },
    {
      kind: 'back', key: 'little_dragon_tail', name: 'Little Dragon Tail', desc: 'Wags when a task gets checked off. Mind the teacups.',
      like: 'cape', color: '#6fb38a', accent: '#ffd98a', rarity: 'uncommon', price: 240, stars: 43,
      model: { dye: { main: 'Scales', accent: 'Spikes' }, parts: [pill(0.075, 0.08, 'main', [0, 0.27, -0.19], { r: [1.15, 0, 0] }), pill(0.052, 0.09, 'main', [0, 0.215, -0.295], { r: [1.35, 0, 0] }), cone(0.045, 0.14, 'main', [0, 0.235, -0.41], { r: [-1.15, 0, 0] }, 10), ...([[0.35, -0.21, -0.5], [0.285, -0.3, -0.35], [0.285, -0.39, -0.2]] as const).map(([y, z, r]) => cone(0.034, 0.065, 'accent', [0, y, z], { r: [r, 0, 0], s: [0.45, 1, 1] }, 4)), belt(0.188, 0.32, 0.024, 'accent')] }
    },
    {
      kind: 'onepiece', key: 'cardboard_rocket', name: 'Cardboard Rocket Suit', desc: 'Mission control is the sofa. Lift-off in three naps.',
      like: 'overalls', color: '#d9b27c', accent: '#e76f6f', rarity: 'rare', price: 400, stars: 37,
      model: { dye: { main: 'Cardboard', accent: 'Fins and stripes' }, parts: [body('white'), ...sleeve('long', 'white', 'accent'), tube(0.185, 0.215, 0.27, 'main', [0, 0.36, 0], { s: [1, 1, 0.95] }, 20), tube(0.194, 0.198, 0.03, 'accent', [0, 0.455, 0], { s: [1, 1, 0.95] }, 20), tube(0.055, 0.055, 0.02, 'accent', [0, 0.36, 0.193], { r: [Q - 0.1, 0, 0] }, 14), tube(0.04, 0.04, 0.028, '#9fd8f0', [0, 0.36, 0.194], { r: [Q - 0.1, 0, 0] }, 14), cone(0.1, 0.2, 'accent', [0, 0.26, -0.235], { s: [0.18, 1, 1] }, 4), cone(0.1, 0.16, 'accent', [0.225, 0.24, -0.02], { s: [1, 1, 0.18], sym: true }, 4)] }
    },
    {
      kind: 'headwear', key: 'raincloud_hat', name: 'Personal Raincloud', desc: 'Cheerful on the inside. Comes with its own weather.',
      like: 'chefHat', color: '#e4ebf5', accent: '#6fc3ea', rarity: 'uncommon', price: 250, stars: 41, sources: ['shop', 'drop'],
      model: { hair: 'flatten', dye: { main: 'Cloud', accent: 'Raindrops' }, parts: [ball(0.17, 'main', [0, 0.33, -0.03], { s: [1.1, 0.85, 1.05] }), ball(0.13, 'main', [0.18, 0.28, -0.02]), ball(0.12, 'main', [-0.185, 0.28, 0]), ball(0.12, 'main', [0.06, 0.27, 0.15]), ball(0.11, 'main', [-0.08, 0.27, 0.14]), ball(0.12, 'main', [0, 0.27, -0.2]), ...([[0.29, 0.1, 0.05], [-0.3, 0.13, 0.02], [0.25, 0.08, -0.15], [-0.24, 0.07, -0.16]] as const).map(([x, y, z]) => ball(0.02, 'accent', [x, y, z], { s: [0.8, 1.6, 0.8] }))] }
    },
    {
      kind: 'glasses', key: 'curly_disguise', name: 'Very Good Disguise', desc: 'Round specs and a curly moustache. Nobody will ever know.',
      like: 'glasses', color: '#4a3f45', accent: '#dff3fb', rarity: 'uncommon', price: 140, stars: 35, sources: ['shop', 'gift'],
      model: { dye: { main: 'Frames and moustache' }, parts: [ring(0.052, 0.009, 'main', [0.088, -0.015, 0.25], { at: 'head', r: [0, 0.34, 0], sym: true }), tube(0.05, 0.05, 0.014, 'glass', [0.088, -0.015, 0.247], { at: 'head', r: [Q, 0, -0.34], sym: true }, 14), pill(0.007, 0.03, 'main', [0, -0.005, 0.268], { at: 'head', r: [0, 0, Q] }), ball(0.03, 'main', [0.032, -0.072, 0.252], { at: 'head', r: [0, 0, -0.25], s: [1.35, 0.6, 0.5], sym: true }), ball(0.015, 'main', [0.08, -0.068, 0.24], { at: 'head', sym: true })] }
    }
  ]
};

const EVERYDAY: WardrobeSetDef = {
  id: 'set_everyday_easy', name: 'Everyday Easy', blurb: 'Good basics at friendly prices. They go with everything.',
  rows: [
    {
      kind: 'top', key: 'errand_polo', name: 'Errand Polo', desc: 'Neat collar, two buttons, ready for the post office.',
      like: 'tee', color: '#7fb8a8', accent: '#fdf6e9', rarity: 'common', price: 55, stars: 0,
      model: { dye: { main: 'Polo', accent: 'Collar and cuffs' }, parts: [body('main'), ...sleeve('short', 'main', 'accent'), collar('accent', 0.07), box(0.036, 0.1, 0.012, 'accent', [0, 0.495, 0.13], { r: [-0.35, 0, 0] }), ...buttons(2, 'main', 0.515, 0.035, 0, 0.133)] }
    },
    {
      kind: 'top', key: 'weekend_raglan', name: 'Weekend Raglan', desc: 'Two-tone sleeves and nowhere particular to be.',
      like: 'tee', color: '#fdf6e9', accent: '#e58a5f', rarity: 'common', price: 60, stars: 1, sources: ['shop', 'gift'],
      model: { dye: { main: 'Body', accent: 'Sleeves and yoke' }, parts: [body('main'), ...sleeve('elbow', 'accent'), tube(0.085, 0.148, 0.055, 'accent', [0, 0.55, 0], { s: [1, 1, 0.9] }), ball(0.045, 'accent', [0, 0.43, 0.143], { s: [1, 1, 0.25] }), ball(0.024, 'main', [0, 0.43, 0.151], { s: [1, 1, 0.3] })] }
    },
    {
      kind: 'top', key: 'layered_flannel', name: 'Open Flannel Layer', desc: 'A checked shirt over a plain tee. Instant weekend.',
      like: 'cardigan', color: '#c95f57', accent: '#fdf6e9', pattern: 'checker', rarity: 'common', price: 110, stars: 5,
      model: { dye: { main: 'Flannel', accent: 'Tee and checks' }, parts: [body('accent'), jacket('main', 0.85), ...sleeve('long', 'main'), collar('main', 0.08), box(0.05, 0.05, 0.014, 'main', [0.115, 0.44, 0.132], { r: [0, 0.65, 0], sym: true })] }
    },
    {
      kind: 'bottom', key: 'soft_joggers', name: 'Soft Joggers', desc: 'Technically for jogging. Also excellent at sitting.',
      like: 'pants', color: '#9aa7b5', accent: '#fdf6e9', rarity: 'common', price: 60, stars: 0,
      model: { dye: { main: 'Joggers', accent: 'Drawstring' }, parts: [hips('main'), tube(0.079, 0.086, 0.14, 'main', [0, -0.07, 0], FEET, 12), tube(0.086, 0.06, 0.045, 'main', [0, -0.16, 0], FEET, 12), tube(0.064, 0.064, 0.026, 'main', [0, -0.19, 0], FEET, 12), pill(0.007, 0.055, 'accent', [0.014, 0.3, 0.173], { sym: true })] }
    },
    {
      kind: 'bottom', key: 'patch_pocket_jeans', name: 'Favorite Jeans', desc: 'Broken in just right. The patch has a story.',
      like: 'pants', color: '#5a7fae', accent: '#c9dcf0', rarity: 'common', price: 85, stars: 2,
      model: { dye: { main: 'Denim', accent: 'Turn-ups and patch' }, parts: [hips('main'), ...legs(0.076, 0.071, 0.19, 'main'), tube(0.078, 0.078, 0.032, 'accent', [0, -0.18, 0], FEET, 12), ball(0.013, 'gold', [0, 0.325, 0.167]), box(0.05, 0.05, 0.04, 'accent', [0.012, -0.1, 0.064], { at: 'legL', r: [0, 0.18, 0.2] }), box(0.06, 0.055, 0.012, 'main', [0.08, 0.3, -0.155], { r: [0, 0.4, 0], sym: true })] }
    },
    {
      kind: 'bottom', key: 'long_pleated_skirt', name: 'Long Pleated Skirt', desc: 'Ankle-length pleats with a very satisfying swing.',
      like: 'skirt', color: '#6f8f7a', accent: '#e7d2a8', rarity: 'common', price: 120, stars: 6,
      model: { dye: { main: 'Pleats', accent: 'Waistband' }, parts: [hips('main'), skirt(0.182, 0.25, 0.34, 0.055, 'main', 10), { ...skirt(0.182, 0.25, 0.338, 0.057, 'main', 10), rot: [0, Math.PI / 10, 0] }, belt(0.197, 0.35, 0.03, 'accent')] }
    },
    {
      kind: 'shoes', key: 'high_top_kicks', name: 'High-Top Kicks', desc: 'Ankle hugs and a bouncy step, one pair of each.',
      like: 'sneakers', color: '#e8b54a', accent: '#ffffff', rarity: 'common', price: 95, stars: 4,
      model: { dye: { main: 'Canvas', accent: 'Laces and toe cap' }, parts: [foot('main'), sole('white', 0.026), shaft(0.069, 0.07, 0.1, 'main'), ball(0.05, 'accent', [0, -0.243, 0.088], { ...FEET, s: [1.15, 0.6, 0.62] }), ...[-0.15, -0.178].map((y) => pill(0.007, 0.036, 'accent', [0, y, 0.068], { ...FEET, r: [0, 0, Q] })), ball(0.02, 'accent', [0.068, -0.165, 0], { ...FEET, s: [0.3, 1, 1] })] }
    },
    {
      kind: 'shoes', key: 'canvas_slip_ons', name: 'Checkerboard Slip-Ons', desc: 'On in one second, off in half. Peak efficiency.',
      like: 'sneakers', color: '#fdf6e9', accent: '#4a4a55', pattern: 'checker', rarity: 'common', price: 65, stars: 1,
      model: { dye: { main: 'Canvas', accent: 'Checks' }, parts: [foot('main', [0.95, 0.58, 1.32]), sole('white', 0.034), box(0.05, 0.02, 0.03, 'accent', [0, -0.196, 0.045], { ...FEET, r: [0.35, 0, 0] })] }
    },
    {
      kind: 'bag', key: 'market_tote', name: 'Farmers Market Tote', desc: 'Carries bread, leeks and the smug glow of a good errand.',
      like: 'backpack', color: '#f3e6cd', accent: '#7cc26b', rarity: 'common', price: 75, stars: 3, sources: ['shop', 'gift'],
      model: { dye: { main: 'Canvas', accent: 'Print and leeks' }, parts: [strap('main', 0.01), box(0.17, 0.15, 0.06, 'main', [0.17, 0.26, 0.11], { r: [0, 0.8, 0] }), ball(0.032, 'accent', [0.192, 0.26, 0.134], { r: [0, 0.8, 0], s: [1, 1, 0.3] }), pill(0.014, 0.12, 'accent', [0.17, 0.36, 0.1], { r: [0.1, 0, -0.15] }), pill(0.018, 0.13, '#d99a55', [0.14, 0.35, 0.13], { r: [0.1, 0, 0.12] })] }
    }
  ]
};

const GENTLE_WRAPS: WardrobeSetDef = {
  id: 'set_gentle_drape', name: 'Gentle Drape', blurb: 'Head wraps and long, easy layers with beautiful folds.',
  rows: [
    {
      kind: 'headwear', key: 'soft_draped_headscarf', name: 'Soft Draped Headscarf', desc: 'Light, breathable and draped just so, with a hand-rolled edge.',
      like: 'hood', color: '#a9c4b5', accent: '#f0e6d2', rarity: 'common', price: 70, stars: 0, sources: ['shop', 'gift'],
      model: { hair: 'hide', dye: { main: 'Scarf', accent: 'Edge and pin' }, parts: [...wrapHood('main'), hoodEdge('accent'), tube(0.16, 0.235, 0.13, 'main', [0, -0.255, -0.01], { s: [1, 1, 0.95] }, 20), leaf(0.17, 'main', [0.05, -0.31, 0.15], [-0.35, 0.2, 0.7], { s: [0.75, 1, 0.22] }), ball(0.015, 'accent', [0.1, -0.215, 0.165]), leaf(0.15, 'main', [0, -0.36, -0.205], [0.15, 0, 0], { s: [1.1, 1, 0.3] })] }
    },
    {
      kind: 'headwear', key: 'twist_front_wrap', name: 'Twist-Front Wrap', desc: 'Two soft bands meet in a twist. Ready in under a minute.',
      like: 'headband', color: '#d98f6a', accent: '#f7e3c8', rarity: 'common', price: 85, stars: 2, sources: ['shop', 'gift'],
      model: { hair: 'flatten', dye: { main: 'Wrap', accent: 'Twist' }, parts: [orb(0.3, 'main', [0, 0.145, -0.05]), wrapHem('main', -0.034), leaf(0.13, 'main', [0.12, 0.155, 0.208], [-0.45, 0.55, 1.25], { s: [0.5, 1, 0.35] }), leaf(0.13, 'main', [-0.12, 0.155, 0.208], [-0.45, -0.55, -1.25], { s: [0.5, 1, 0.35] }), ball(0.064, 'accent', [0, 0.16, 0.262], { s: [0.75, 1.1, 0.7] })] }
    },
    {
      kind: 'headwear', key: 'high_knot_headwrap', name: 'High Knot Headwrap', desc: 'Bold cloth wound high and tied with a flourish.',
      like: 'chefHat', color: '#7a4a9c', accent: '#ffc84f', pattern: 'flowers', rarity: 'uncommon', price: 170, stars: 12,
      model: { hair: 'flatten', dye: { main: 'Cloth', accent: 'Pattern and knot' }, parts: [orb(0.3, 'main', [0, 0.145, -0.05]), wrapHem('main', -0.034), ball(0.2, 'main', [0, 0.38, -0.05], { s: [1, 0.6, 1] }), leaf(0.12, 'main', [0.09, 0.49, 0.03], [0.2, 0, -0.7], { s: [0.65, 1, 0.35] }), leaf(0.12, 'main', [-0.09, 0.49, 0.03], [0.2, 0, 0.7], { s: [0.65, 1, 0.35] }), ball(0.06, 'accent', [0, 0.41, 0.13], { s: [1, 0.85, 0.8] }), ring(0.19, 0.018, 'accent', [0, 0.375, -0.045], { r: FLAT })] }
    },
    {
      kind: 'headwear', key: 'folded_turban', name: 'Neatly Folded Turban', desc: 'Crisp, overlapping folds, wound with care every morning.',
      like: 'beanie', color: '#3f7f9c', accent: '#e8eef2', rarity: 'common', price: 100, stars: 4,
      model: { hair: 'flatten', dye: { main: 'Turban', accent: 'Inner band' }, parts: [ball(0.26, 'main', [0, 0.215, -0.04], { s: [1.02, 0.7, 1.05] }), ring(0.25, 0.062, 'main', [0, 0.17, -0.03], { r: [Q - 0.22, 0.2, 0] }), ring(0.25, 0.062, 'main', [0, 0.19, -0.03], { r: [Q - 0.22, -0.24, 0] }), ring(0.2, 0.06, 'main', [0, 0.27, -0.045], { r: [Q - 0.1, 0.16, 0] }), orb(0.291, 'main', [0, 0.14, -0.035]), wrapHem('main', -0.022, 0.25), tube(0.292, 0.298, 0.05, 'accent', [0, 0.118, -0.02], { r: [0.08, 0, 0] }, 20)] }
    },
    {
      kind: 'top', key: 'long_breeze_tunic', name: 'Long Breeze Tunic', desc: 'Knee-length with full sleeves and an embroidered front.',
      like: 'kimono', color: '#e9d9c3', accent: '#5f9c94', rarity: 'common', price: 115, stars: 3,
      model: { dye: { main: 'Tunic', accent: 'Embroidery' }, parts: [body('main', 1.02), ...sleeve('long', 'main', 'accent'), skirt(0.182, 0.24, 0.345, 0.12, 'main'), skirt(0.24, 0.244, 0.135, 0.115, 'accent'), box(0.04, 0.17, 0.014, 'accent', [0, 0.47, 0.143], { r: [-0.25, 0, 0] }), ...buttons(3, 'gold', 0.52, 0.05, 0, 0.143), tube(0.075, 0.09, 0.035, 'accent', [0, 0.572, 0])] }
    },
    {
      kind: 'onepiece', key: 'flowing_day_robe', name: 'Flowing Day Robe', desc: 'Loose, floor-length and cool as shade, with wide easy sleeves.',
      like: 'dress', color: '#54627f', accent: '#d9c7a3', rarity: 'uncommon', price: 220, stars: 8,
      model: { dye: { main: 'Robe', accent: 'Borders' }, parts: [body('main', 1.04), ...sleeve('bell', 'main', 'accent'), tube(0.17, 0.278, 0.42, 'main', [0, 0.245, 0], { s: [1, 1, 0.92] }, 22), skirt(0.277, 0.283, 0.052, 0.03, 'accent'), box(0.022, 0.42, 0.014, 'accent', [0, 0.3, 0.198], { r: [-0.235, 0, 0] }), tube(0.076, 0.11, 0.035, 'accent', [0, 0.566, 0])] }
    }
  ]
};

export const THEME_SETS: WardrobeSetDef[] = [EVERYDAY, GENTLE_WRAPS, SLOW_MORNING, GREEN_THUMB, PUDDLE_DAY, PARTY_NIGHT, DRESS_UP, SPRING, SUMMER, AUTUMN, WINTER];
