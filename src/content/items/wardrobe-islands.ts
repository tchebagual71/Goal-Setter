/** Wardrobe sets themed on the eight islands. Every piece unlocks with (or just after) its island. OWNER: content agent. */
import {
  ball, belt, bloom, body, box, brim, buttons, collar, cone, dome, drape, facing, FEET, FLAT, foot, gem, HAND, hips, jacket, leaf, legs, onStick, orb,
  pill, ring, shaft, skirt, sleeve, sole, sparkle, stick, strap, tube, type WardrobeSetDef
} from './wardrobe-model';

const Q = Math.PI / 2;

const SPROUT: WardrobeSetDef = {
  id: 'set_sprout_morning', name: 'Sprout Morning', blurb: 'Fresh-start clothes for Sprout Cove mornings.', islandId: 'sprout-cove',
  rows: [
    {
      kind: 'top', key: 'seedling_pocket_shirt', name: 'Seedling Pocket Shirt', desc: 'A soft collared shirt with one brave seedling peeking out of the pocket.',
      like: 'tee', color: '#fbf3df', accent: '#9bd77a', rarity: 'common', price: 70, stars: 0, sources: ['shop', 'gift'],
      model: {
        dye: { main: 'Shirt', accent: 'Collar and pocket' },
        parts: [body('main'), ...sleeve('elbow', 'main', 'accent'), collar('accent'), ...buttons(3, 'white', 0.485, 0.06),
          box(0.07, 0.06, 0.018, 'accent', [0.085, 0.43, 0.138], { r: [-0.1, 0.45, 0] }),
          leaf(0.03, 'leaf', [0.07, 0.485, 0.143], [0, 0, 0.6]), leaf(0.03, 'leaf', [0.1, 0.485, 0.135], [0, 0, -0.6])]
      }
    },
    {
      kind: 'bottom', key: 'rolled_garden_trousers', name: 'Rolled Garden Trousers', desc: 'Rolled at the ankle, ready for dewy grass and small beginnings.',
      like: 'pants', color: '#c9a877', accent: '#efe1c6', rarity: 'common', price: 75, stars: 1,
      model: {
        dye: { main: 'Trousers', accent: 'Rolled cuffs' },
        parts: [hips('main'), ...legs(0.078, 0.074, 0.165, 'main'), tube(0.083, 0.083, 0.04, 'accent', [0, -0.155, 0], FEET, 12),
          belt(0.187, 0.335, 0.022, '#8a6247', 0.88), box(0.035, 0.03, 0.015, 'gold', [0, 0.335, 0.168])]
      }
    },
    {
      kind: 'shoes', key: 'clover_clogs', name: 'Clover Clogs', desc: 'Chunky garden clogs with a lucky clover on each toe.',
      like: 'slippers', color: '#7cc26b', accent: '#fdf6e9', rarity: 'common', price: 65, stars: 0,
      model: {
        dye: { main: 'Clogs', accent: 'Soles' },
        parts: [foot('main', [1.08, 0.72, 1.36]), sole('accent', 0.03),
          ball(0.016, '#4f9d4a', [0.014, -0.187, 0.075], FEET), ball(0.016, '#4f9d4a', [-0.014, -0.187, 0.075], FEET), ball(0.016, '#4f9d4a', [0, -0.18, 0.055], FEET)]
      }
    },
    {
      kind: 'headwear', key: 'seedling_cap', name: 'Little Seedling Cap', desc: 'A round felt cap with a sprout on top. It grows on you.',
      like: 'beanie', color: '#a9794f', accent: '#f2d38a', rarity: 'common', price: 85, stars: 2, sources: ['shop', 'gift'],
      model: {
        hair: 'flatten', dye: { main: 'Cap', accent: 'Band' },
        parts: [dome(0.288, 'main', [0, 0.085, -0.025], { s: [1, 0.92, 1] }), tube(0.291, 0.293, 0.045, 'accent', [0, 0.09, -0.025], {}, 20),
          tube(0.012, 0.016, 0.1, 'leaf', [0, 0.385, -0.025], {}, 8), leaf(0.07, 'leaf', [0.06, 0.45, -0.025], [0, 0, -1.05]), leaf(0.07, 'leaf', [-0.06, 0.45, -0.025], [0, 0, 1.05])]
      }
    },
    {
      kind: 'bag', key: 'seed_satchel', name: 'Seed Satchel', desc: 'A cross-body bag for seeds, snacks and today\'s very short list.',
      like: 'backpack', color: '#d9a566', accent: '#7cc26b', rarity: 'common', price: 95, stars: 3,
      model: {
        dye: { main: 'Bag', accent: 'Flap' },
        parts: [strap('main'), box(0.15, 0.12, 0.065, 'main', [0.165, 0.285, 0.115], { r: [0, 0.8, 0] }),
          box(0.158, 0.06, 0.074, 'accent', [0.166, 0.322, 0.116], { r: [0, 0.8, 0] }), ball(0.014, 'gold', [0.194, 0.296, 0.143])]
      }
    },
    {
      kind: 'held', key: 'dandelion_puff', name: 'Dandelion Puff', desc: 'One good breath, one hundred tiny wishes. Refills itself, somehow.',
      like: 'flower', color: '#ffffff', accent: '#f4efe4', rarity: 'common', price: 45, stars: 4, sources: ['shop', 'gift'],
      model: {
        dye: { main: 'Puff', accent: 'Seeds' },
        parts: [stick(-0.08, 0.26, 0.009, 'leaf'), part8(onStick(0.3)), ball(0.02, '#c9a877', onStick(0.27), HAND),
          gem(0.105, 'accent', onStick(0.3), { ...HAND, r: [0.5, 0.3, 0.2] }), gem(0.105, 'accent', onStick(0.3), { ...HAND, r: [-0.4, 1, 0.9] }), leaf(0.06, 'leaf', onStick(0.02, 0.04), [0, 0, -0.5], HAND)]
      }
    }
  ]
};
function part8(pos: [number, number, number]) {
  return { shape: 'ico' as const, size: [0.092, 1], mat: 'main' as const, anchor: 'handR' as const, pos };
}

const BLOSSOM: WardrobeSetDef = {
  id: 'set_orchard_petal', name: 'Orchard Petal', blurb: 'Petal layers and fruit-picking favorites from Blossom Key.', islandId: 'blossom-key',
  rows: [
    {
      kind: 'onepiece', key: 'petal_tier_dress', name: 'Petal Tier Dress', desc: 'Three swishy tiers, like a blossom that decided to dance.',
      like: 'dress', color: '#f9c6d8', accent: '#fff3f7', rarity: 'uncommon', price: 260, stars: 12,
      model: {
        dye: { main: 'Dress', accent: 'Middle tier and sash' },
        parts: [body('main'), ...sleeve('puff', 'main', 'accent'), skirt(0.175, 0.225, 0.36, 0.255, 'main'), skirt(0.2, 0.265, 0.285, 0.175, 'accent'),
          skirt(0.235, 0.305, 0.205, 0.1, 'main'), belt(0.182, 0.36, 0.035, 'accent'), ...bloom(0.045, 'accent', 'gold', [0.07, 0.365, 0.16])]
      }
    },
    {
      kind: 'top', key: 'orchard_smock', name: 'Orchard Picker Smock', desc: 'A roomy smock with a pouch that somehow always holds one more peach.',
      like: 'apron', color: '#f4a88a', accent: '#fff3d6', rarity: 'common', price: 110, stars: 10,
      model: {
        dye: { main: 'Smock', accent: 'Yoke and pouch' },
        parts: [body('main', 1.04), skirt(0.187, 0.24, 0.34, 0.2, 'main'), ...sleeve('elbow', 'main', 'accent'), tube(0.095, 0.17, 0.09, 'accent', [0, 0.54, 0], { s: [1, 1, 0.9] }),
          box(0.22, 0.1, 0.045, 'accent', [0, 0.31, 0.175], { r: [-0.1, 0, 0] }), ball(0.034, '#f28b6b', [-0.05, 0.37, 0.175]), ball(0.034, '#f7b267', [0.02, 0.372, 0.18])]
      }
    },
    {
      kind: 'headwear', key: 'petal_kerchief', name: 'Petal Kerchief', desc: 'A folded kerchief tied at the back, dotted with fallen petals.',
      like: 'headband', color: '#f28bb0', accent: '#ffffff', pattern: 'dots', rarity: 'common', price: 70, stars: 11,
      model: {
        hair: 'flatten', dye: { main: 'Kerchief', accent: 'Dots' },
        parts: [dome(0.29, 'main', [0, 0.085, -0.045], { r: [-0.3, 0, 0], s: [1, 0.86, 1] }), leaf(0.09, 'main', [0.05, -0.02, -0.315], [0.3, 0, 2.6]), leaf(0.09, 'main', [-0.05, -0.02, -0.315], [0.3, 0, -2.6]),
          ball(0.035, 'main', [0, 0.05, -0.315])]
      }
    },
    {
      kind: 'shoes', key: 'blossom_buckle_shoes', name: 'Blossom Buckle Shoes', desc: 'Round-toed strap shoes with a petal where the buckle should be.',
      like: 'loafers', color: '#d9688f', accent: '#ffe3ee', rarity: 'uncommon', price: 150, stars: 13,
      model: {
        dye: { main: 'Shoes', accent: 'Blossoms' },
        parts: [foot('main', [0.95, 0.55, 1.3]), sole('dark'), tube(0.064, 0.066, 0.02, 'main', [0, -0.178, 0.004], FEET, 12),
          tube(0.026, 0.02, 0.012, 'accent', [0, -0.19, 0.066], { ...FEET, r: [0.6, 0, 0] }, 5), ball(0.009, 'gold', [0, -0.182, 0.072], FEET)]
      }
    },
    {
      kind: 'held', key: 'orchard_basket', name: 'Orchard Fruit Basket', desc: 'Packed with sunny fruit. Sharing is most of the fun.',
      like: 'backpack', color: '#c98f55', accent: '#f28b6b', rarity: 'uncommon', price: 160, stars: 14,
      model: {
        dye: { main: 'Basket', accent: 'Fruit' },
        parts: [ring(0.075, 0.009, 'main', [-0.02, -0.055, 0.02], { ...HAND, r: [0, 0.4, 0] }, Math.PI), tube(0.09, 0.065, 0.085, 'main', [-0.02, -0.1, 0.02], HAND, 12), tube(0.095, 0.095, 0.016, '#a9713c', [-0.02, -0.06, 0.02], HAND, 12),
          ball(0.036, 'accent', [-0.055, -0.045, 0.03], HAND), ball(0.034, '#f7c667', [0.015, -0.045, 0.045], HAND), ball(0.034, 'accent', [-0.01, -0.045, -0.02], HAND), leaf(0.03, 'leaf', [-0.05, -0.008, 0.03], [0, 0, 0.8], HAND)]
      }
    },
    {
      kind: 'back', key: 'petal_capelet', name: 'Petal Capelet', desc: 'A shoulder-length capelet cut like five overlapping petals.',
      like: 'cape', color: '#ffd9e6', accent: '#f28bb0', rarity: 'rare', price: 340, stars: 18, sources: ['shop', 'drop'],
      model: {
        dye: { main: 'Petals', accent: 'Clasp' },
        parts: [tube(0.1, 0.2, 0.1, 'main', [0, 0.53, -0.015], { s: [1, 1, 0.92] }),
          ...[-1.15, -0.58, 0, 0.58, 1.15].map((a) => leaf(0.13, 'main', [Math.sin(a) * 0.19, 0.43, -Math.cos(a) * 0.165], facing(Math.PI - a, -0.2), { s: [0.68, 1, 0.16] })),
          ...bloom(0.034, 'accent', 'gold', [0, 0.525, 0.155])]
      }
    },
    {
      kind: 'trinket', key: 'cherry_twig_pin', name: 'Cherry Twig Hairpin', desc: 'Two glossy cherries on a twig. Please do not snack on the pin.',
      like: 'flower', color: '#d9455f', accent: '#7cc26b', rarity: 'common', price: 55, stars: 10, sources: ['shop', 'gift'],
      model: {
        dye: { main: 'Cherries', accent: 'Leaves' },
        parts: [ball(0.036, 'main', [0.285, 0.07, 0.085], { at: 'head' }), ball(0.034, 'main', [0.275, 0.055, 0.145], { at: 'head' }), tube(0.006, 0.006, 0.08, '#8a6247', [0.272, 0.125, 0.1], { at: 'head', r: [0.35, 0, 0.2] }, 6),
          leaf(0.05, 'accent', [0.255, 0.175, 0.125], [0.9, 0, -0.5], { at: 'head' }), leaf(0.05, 'accent', [0.265, 0.17, 0.055], [-0.9, 0, -0.5], { at: 'head' })]
      }
    }
  ]
};

const PEBBLE: WardrobeSetDef = {
  id: 'set_tidewalker', name: 'Tidewalker', blurb: 'Salt-air layers for long walks on Pebble Shoals.', islandId: 'pebble-shoals',
  rows: [
    {
      kind: 'top', key: 'wide_collar_blouse', name: 'Salt Breeze Blouse', desc: 'A breezy blouse with a big square collar that flaps like a tiny flag.',
      like: 'tee', color: '#fdf6e9', accent: '#4f8fb5', rarity: 'uncommon', price: 170, stars: 25,
      model: {
        dye: { main: 'Blouse', accent: 'Collar and knot' },
        parts: [body('main'), ...sleeve('elbow', 'main', 'accent'), tube(0.09, 0.185, 0.05, 'accent', [0, 0.535, 0], { s: [1, 1, 0.9], r: [0, Math.PI / 4, 0] }, 4),
          box(0.2, 0.12, 0.018, 'accent', [0, 0.475, -0.14], { r: [0.2, 0, 0] }), ball(0.024, 'accent', [0, 0.475, 0.143]), leaf(0.05, 'accent', [0.025, 0.43, 0.158], [0, 0, 0.4]), leaf(0.05, 'accent', [-0.025, 0.43, 0.158], [0, 0, -0.4])]
      }
    },
    {
      kind: 'bottom', key: 'wave_culottes', name: 'Rolling Wave Culottes', desc: 'Wide, floaty legs with a foamy hem. High tide friendly.',
      like: 'cargo', color: '#5fb0c9', accent: '#e8f7f7', rarity: 'common', price: 105, stars: 26,
      model: { dye: { main: 'Culottes', accent: 'Foam hem' }, parts: [hips('main'), ...legs(0.08, 0.108, 0.155, 'main'), tube(0.107, 0.112, 0.026, 'accent', [0, -0.147, 0], FEET, 14), belt(0.188, 0.338, 0.02, 'accent', 0.88)] }
    },
    {
      kind: 'bottom', key: 'tide_wrap_skirt', name: 'Tide Wrap Skirt', desc: 'A long wrap with a side knot, soft as a towel fresh off the line.',
      like: 'skirt', color: '#f2a07b', accent: '#fff0d9', rarity: 'uncommon', price: 165, stars: 28,
      model: {
        dye: { main: 'Wrap', accent: 'Hem' },
        parts: [hips('main'), skirt(0.185, 0.235, 0.34, 0.09, 'main'), skirt(0.235, 0.241, 0.105, 0.08, 'accent'), box(0.12, 0.23, 0.02, 'main', [0.075, 0.225, 0.196], { r: [-0.17, 0.2, 0.12] }), ball(0.03, 'main', [0.12, 0.335, 0.135]), leaf(0.06, 'main', [0.165, 0.305, 0.13], [0, 0.4, 0.7]), leaf(0.06, 'main', [0.135, 0.285, 0.16], [0, 0.2, 0.1])]
      }
    },
    {
      kind: 'shoes', key: 'rope_sole_shoes', name: 'Rope-Sole Shoes', desc: 'Woven soles that remember every beach you have ever walked.',
      like: 'loafers', color: '#6fa8c9', accent: '#e2c48f', rarity: 'common', price: 95, stars: 25,
      model: { dye: { main: 'Canvas', accent: 'Rope' }, parts: [foot('main', [0.92, 0.55, 1.3]), sole('accent', 0.036), tube(0.075, 0.075, 0.01, '#c9a565', [0, -0.254, 0.022], { ...FEET, s: [0.98, 1, 1.36] }, 12), tube(0.064, 0.066, 0.018, 'accent', [0, -0.165, 0], FEET, 12)] }
    },
    {
      kind: 'held', key: 'shell_pail', name: 'Shell-Hunting Pail', desc: 'A small tin pail with a very serious collection inside.',
      like: 'backpack', color: '#7fcbd1', accent: '#ffd6c2', rarity: 'common', price: 90, stars: 29,
      model: {
        dye: { main: 'Pail', accent: 'Shells' },
        parts: [ring(0.07, 0.006, '#d5dde0', [0, -0.05, 0.02], { ...HAND, r: [0, 0.4, 0] }, Math.PI), tube(0.078, 0.056, 0.11, 'main', [0, -0.105, 0.02], HAND, 14), tube(0.082, 0.082, 0.014, 'white', [0, -0.053, 0.02], HAND, 14),
          cone(0.035, 0.07, 'accent', [-0.03, -0.035, 0.03], { ...HAND, r: [0.4, 0, 0.6] }, 7), cone(0.03, 0.06, '#f7f0e0', [0.035, -0.035, 0.035], { ...HAND, r: [0.5, 0, -0.6] }, 7), gem(0.024, '#f5b7a5', [0, -0.04, -0.02], HAND)]
      }
    },
    {
      kind: 'glasses', key: 'tidepool_goggles', name: 'Tide Pool Goggles', desc: 'For peering at crabs without making things awkward.',
      like: 'sunglasses', color: '#ffb43b', accent: '#3f7f8f', rarity: 'uncommon', price: 145, stars: 30,
      model: {
        dye: { main: 'Frame', accent: 'Strap' },
        parts: [ring(0.057, 0.014, 'main', [0.09, -0.015, 0.25], { at: 'head', r: [0, 0.34, 0], s: [1.08, 0.92, 1.2], sym: true }), tube(0.055, 0.055, 0.02, 'glass', [0.091, -0.015, 0.246], { at: 'head', r: [Q, 0, -0.34], s: [1.08, 1, 0.9], sym: true }, 14),
          box(0.05, 0.022, 0.02, 'main', [0, -0.01, 0.262], { at: 'head' }), tube(0.283, 0.283, 0.028, 'accent', [0, -0.012, -0.032], { at: 'head' }, 24)]
      }
    },
    {
      kind: 'trinket', key: 'starfish_clip', name: 'Starfish Clip', desc: 'A friendly felt starfish that holds on tight in the wind.',
      like: 'flower', color: '#f28b6b', accent: '#ffe0b8', rarity: 'common', price: 60, stars: 27, sources: ['shop', 'gift'],
      model: {
        dye: { main: 'Starfish', accent: 'Spots' },
        parts: [...[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2;
          return leaf(0.042, 'main', [0.262, 0.115 + Math.cos(a) * 0.036, 0.075 + Math.sin(a) * 0.036], [a, 0, 0], { at: 'head', s: [0.4, 1, 0.5] });
        }), ball(0.02, 'accent', [0.277, 0.115, 0.075], { at: 'head', s: [0.5, 1, 1] })]
      }
    }
  ]
};

const MOSSY: WardrobeSetDef = {
  id: 'set_mossy_ramble', name: 'Mossy Ramble', blurb: 'Soft forest layers that smell faintly of rain and bark.', islandId: 'mossy-hollow',
  rows: [
    {
      kind: 'headwear', key: 'toadstool_cap', name: 'Toadstool Cap', desc: 'A plump spotted cap. Small beetles may ask to sit under it.',
      like: 'bucketHat', color: '#d9574f', accent: '#fff6e6', rarity: 'uncommon', price: 230, stars: 45, sources: ['shop', 'drop'],
      model: {
        hair: 'flatten', dye: { main: 'Cap', accent: 'Spots' },
        parts: [dome(0.39, 'main', [0, 0.13, -0.025], { s: [1, 0.72, 1] }), tube(0.39, 0.27, 0.05, 'accent', [0, 0.108, -0.025], {}, 20),
          ...([[0.2, 0.15], [0.5, 1.05], [1.6, 0.8], [2.7, 1.1], [3.7, 0.75], [4.6, 1.1], [5.7, 0.8]] as const).map(([yaw, down], i) =>
            // On the dome's surface: `down` is the angle from the top.
            ball(i % 2 ? 0.045 : 0.058, 'accent', [Math.sin(yaw) * Math.sin(down) * 0.388, 0.13 + Math.cos(down) * 0.279, Math.cos(yaw) * Math.sin(down) * 0.388 - 0.025], { s: [1, 1, 0.35], r: facing(yaw, down - Math.PI / 2) }))]
      }
    },
    {
      kind: 'outerwear', key: 'fern_poncho', name: 'Fern Edge Poncho', desc: 'A woolly poncho with a scalloped fern hem. Hugs from every side.',
      like: 'cardigan', color: '#6f9e5c', accent: '#c9dd9a', rarity: 'uncommon', price: 250, stars: 47,
      model: {
        dye: { main: 'Poncho', accent: 'Fern hem' },
        parts: [body('accent'), ...sleeve('long', 'accent'), tube(0.205, 0.3, 0.19, 'main', [0, 0.445, 0], { s: [1, 1, 0.8] }, 20), tube(0.09, 0.205, 0.045, 'main', [0, 0.56, 0], { s: [1, 1, 0.8] }, 20), ring(0.09, 0.028, 'accent', [0, 0.575, 0], { r: FLAT }),
          ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; return leaf(0.062, 'accent', [Math.sin(a) * 0.297, 0.35, Math.cos(a) * 0.238], facing(a, -0.45), { s: [1.1, 0.9, 0.2] }); })]
      }
    },
    {
      kind: 'top', key: 'bark_stitch_tunic', name: 'Bark Stitch Tunic', desc: 'Long, sturdy and stitched like tree rings. Ages beautifully.',
      like: 'vest', color: '#a9794f', accent: '#e7d2a8', rarity: 'common', price: 130, stars: 45,
      model: {
        dye: { main: 'Tunic', accent: 'Lacing and hem' },
        parts: [body('main', 1.02), ...sleeve('long', 'main', 'accent'), skirt(0.187, 0.232, 0.34, 0.185, 'main'), skirt(0.232, 0.238, 0.2, 0.175, 'accent'), belt(0.189, 0.355, 0.03, '#6f4b3a'),
          ...[0.5, 0.455, 0.41].map((y, i) => box(0.06, 0.012, 0.012, 'accent', [0, y, 0.135 + i * 0.008], { r: [0, 0, i % 2 ? 0.5 : -0.5] }))]
      }
    },
    {
      kind: 'bottom', key: 'leaf_layer_skirt', name: 'Leaf Layer Skirt', desc: 'Overlapping felt leaves that rustle politely when you turn.',
      like: 'skirt', color: '#8fbf6a', accent: '#5f9150', rarity: 'uncommon', price: 190, stars: 49,
      model: {
        dye: { main: 'Leaves', accent: 'Underskirt' },
        parts: [hips('accent'), skirt(0.182, 0.24, 0.335, 0.175, 'accent'), ...Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return leaf(0.1, 'main', [Math.sin(a) * 0.215, 0.255, Math.cos(a) * 0.2], facing(a, -0.34), { s: [0.72, 1, 0.2] });
        })]
      }
    },
    {
      kind: 'shoes', key: 'moss_ankle_boots', name: 'Moss-Top Boots', desc: 'Ankle boots with a mossy cuff. Quiet enough to meet a deer.',
      like: 'boots', color: '#8a6247', accent: '#8fbf6a', rarity: 'common', price: 135, stars: 46,
      model: {
        dye: { main: 'Boots', accent: 'Moss cuff' },
        parts: [foot('main'), sole('dark'), shaft(0.068, 0.07, 0.09, 'main'), { shape: 'ico', size: [0.05, 1], mat: 'accent', anchor: 'legL', pos: [0.035, -0.14, 0.02], sym: true }, { shape: 'ico', size: [0.05, 1], mat: 'accent', anchor: 'legL', pos: [-0.035, -0.14, 0.02], sym: true }, tube(0.076, 0.078, 0.04, 'accent', [0, -0.142, 0], FEET, 10)]
      }
    },
    {
      kind: 'bag', key: 'acorn_backpack', name: 'Acorn Backpack', desc: 'A giant acorn with straps. Squirrels are visibly impressed.',
      like: 'backpack', color: '#c08a4e', accent: '#7a5337', rarity: 'uncommon', price: 240, stars: 50, sources: ['shop', 'drop'],
      model: {
        dye: { main: 'Acorn', accent: 'Cap and straps' },
        parts: [orb(0.125, 'main', [0, 0.39, -0.245], { s: [1, 1.12, 0.85] }), dome(0.142, 'accent', [0, 0.43, -0.245], { s: [1, 0.8, 0.92] }), tube(0.142, 0.13, 0.022, 'accent', [0, 0.422, -0.245], { s: [1, 1, 0.92] }), tube(0.012, 0.018, 0.05, 'accent', [0, 0.56, -0.245], {}, 8),
          box(0.032, 0.17, 0.016, 'accent', [0.09, 0.47, 0.135], { r: [-0.35, 0, 0], sym: true })]
      }
    },
    {
      kind: 'held', key: 'firefly_jar', name: 'Firefly Night Jar', desc: 'Three fireflies who asked for the window seat. The lid is open.',
      like: 'necklace', color: '#8a6247', accent: '#ffe873', rarity: 'rare', price: 320, stars: 53,
      model: {
        dye: { main: 'Lid ring', accent: 'Fireflies' },
        parts: [ring(0.05, 0.005, 'main', [0, -0.03, 0.02], HAND, Math.PI), tube(0.052, 0.052, 0.02, 'main', [0, -0.04, 0.02], HAND, 12), pill(0.062, 0.04, 'glass', [0, -0.112, 0.02], HAND), tube(0.05, 0.044, 0.016, '#9ccfc0', [0, -0.172, 0.02], HAND, 12),
          ball(0.021, 'accent', [-0.024, -0.095, 0.035], HAND), ball(0.021, 'accent', [0.026, -0.12, 0.025], HAND), ball(0.018, 'accent', [-0.005, -0.145, 0.03], HAND)]
      }
    }
  ]
};

const LANTERN: WardrobeSetDef = {
  id: 'set_harbor_evening', name: 'Harbor Evening', blurb: 'Dockside tailoring that looks best by lantern light.', islandId: 'lantern-bay',
  rows: [
    {
      kind: 'outerwear', key: 'harbor_peacoat', name: 'Harbor Watch Coat', desc: 'Double-breasted and wind-proof. The lighthouse approves.',
      like: 'raincoat', color: '#3f5878', accent: '#ffcf6b', rarity: 'uncommon', price: 290, stars: 70,
      model: {
        dye: { main: 'Coat', accent: 'Buttons' },
        parts: [body('main', 1.05), ...sleeve('long', 'main'), skirt(0.194, 0.235, 0.34, 0.185, 'main'), box(0.08, 0.075, 0.022, 'main', [0.06, 0.525, 0.13], { r: [-0.5, 0.3, -0.5], sym: true }),
          ...buttons(3, 'accent', 0.46, 0.065, 0.045, 0.156), ...buttons(3, 'accent', 0.46, 0.065, -0.045, 0.156), tube(0.1, 0.12, 0.05, 'main', [0, 0.56, 0], { s: [1, 1, 0.95] })]
      }
    },
    {
      kind: 'top', key: 'festival_knot_jacket', name: 'Dockhand Knot Jacket', desc: 'A light jacket closed with three hand-tied rope knots.',
      like: 'kimono', color: '#c9574f', accent: '#ffe0a3', rarity: 'uncommon', price: 230, stars: 72,
      model: {
        dye: { main: 'Jacket', accent: 'Rope knots and cuffs' },
        parts: [body('main', 1.02), ...sleeve('bell', 'main', 'accent'), skirt(0.187, 0.21, 0.34, 0.235, 'main'), box(0.018, 0.27, 0.014, 'accent', [0, 0.39, 0.156], { r: [-0.1, 0, 0] }),
          ...[0.49, 0.42, 0.35].map((y, i) => pill(0.011, 0.06, 'accent', [0, y, 0.145 + i * 0.013], { r: [0, 0, Q] })), tube(0.075, 0.1, 0.045, 'accent', [0, 0.565, 0])]
      }
    },
    {
      kind: 'bottom', key: 'pleated_harbor_trousers', name: 'Pleated Harbor Trousers', desc: 'Crisp pleats, deep pockets and a rope belt with stories.',
      like: 'pants', color: '#e9dcc0', accent: '#c98f55', rarity: 'common', price: 140, stars: 71,
      model: {
        dye: { main: 'Trousers', accent: 'Rope belt' },
        parts: [hips('main'), ...legs(0.084, 0.08, 0.205, 'main'), tube(0.008, 0.008, 0.19, 'main', [0.012, -0.1, 0.083], FEET, 4), belt(0.189, 0.336, 0.024, 'accent', 0.88), ball(0.022, 'accent', [0.03, 0.336, 0.17]), pill(0.009, 0.07, 'accent', [0.045, 0.29, 0.178], { r: [0, 0, 0.2] })]
      }
    },
    {
      kind: 'headwear', key: 'dock_captain_cap', name: 'Little Ferry Cap', desc: 'Peaked, polished and fully licensed to steer a rowboat.',
      like: 'cap', color: '#fbf6ea', accent: '#3f5878', rarity: 'uncommon', price: 195, stars: 74,
      model: {
        hair: 'flatten', dye: { main: 'Crown', accent: 'Band and peak' },
        parts: [tube(0.3, 0.27, 0.085, 'main', [0, 0.255, -0.03], { r: [0.08, 0, 0] }, 20), tube(0.277, 0.29, 0.085, 'accent', [0, 0.17, -0.025], {}, 20), brim(0.21, 0.02, 'accent', [0, 0.135, 0.17], { r: [0.3, 0, 0], s: [1, 1, 0.85] }),
          ball(0.026, 'gold', [0, 0.18, 0.262], { s: [1, 1, 0.5] }), pill(0.008, 0.16, 'gold', [0, 0.145, 0.268], { r: [0, 0, Q] })]
      }
    },
    {
      kind: 'shoes', key: 'deck_shoes', name: 'Quiet Deck Shoes', desc: 'Laced deck shoes that never squeak at the wrong moment.',
      like: 'loafers', color: '#b5713f', accent: '#fdf6e9', rarity: 'common', price: 125, stars: 70,
      model: {
        dye: { main: 'Leather', accent: 'Laces' },
        parts: [foot('main', [0.92, 0.55, 1.34]), sole('white', 0.026), tube(0.066, 0.068, 0.018, 'accent', [0, -0.188, 0], FEET, 12), pill(0.006, 0.04, 'accent', [0, -0.194, 0.062], { ...FEET, r: [0, 0, Q] }), pill(0.006, 0.035, 'accent', [0, -0.203, 0.08], { ...FEET, r: [0, 0, Q] })]
      }
    },
    {
      kind: 'held', key: 'paper_lantern', name: 'Hand Paper Lantern', desc: 'A round paper lantern for walking friends home.',
      like: 'necklace', color: '#ffb35c', accent: '#8a4b3a', rarity: 'rare', price: 360, stars: 78, sources: ['shop', 'drop'],
      model: {
        dye: { main: 'Paper', accent: 'Frame' },
        parts: [tube(0.007, 0.007, 0.15, 'accent', [0, 0, 0.055], { ...HAND, r: FLAT }, 6), tube(0.004, 0.004, 0.05, 'accent', [0, -0.025, 0.12], HAND, 6), orb(0.082, 'main', [0, -0.13, 0.12], { ...HAND, s: [1, 1.05, 1] }), tube(0.04, 0.045, 0.02, 'accent', [0, -0.05, 0.12], HAND, 12),
          tube(0.045, 0.04, 0.02, 'accent', [0, -0.212, 0.12], HAND, 12), tube(0.083, 0.083, 0.006, 'accent', [0, -0.13, 0.12], HAND, 18), pill(0.01, 0.03, '#d9455f', [0, -0.245, 0.12], HAND)]
      }
    },
    {
      kind: 'neckwear', key: 'knotted_neckerchief', name: 'Knotted Neckerchief', desc: 'A jaunty square of cotton, tied with a sailor\'s shrug.',
      like: 'scarf', color: '#e76f6f', accent: '#ffffff', pattern: 'dots', rarity: 'common', price: 80, stars: 73, sources: ['shop', 'gift'],
      model: {
        dye: { main: 'Cloth', accent: 'Dots' },
        parts: [tube(0.09, 0.145, 0.055, 'main', [0, 0.553, 0.005], { s: [1, 1, 0.95] }), ball(0.027, 'main', [0, 0.52, 0.148]), leaf(0.055, 'main', [0.035, 0.475, 0.163], [0, 0, 0.55]), leaf(0.055, 'main', [-0.035, 0.475, 0.163], [0, 0, -0.55]),
          cone(0.1, 0.12, 'main', [0, 0.49, -0.14], { r: [Math.PI + 0.12, 0, 0], s: [1.2, 1, 0.25] }, 4)]
      }
    }
  ]
};

const FROST: WardrobeSetDef = {
  id: 'set_frostberry_cabin', name: 'Frostberry Cabin', blurb: 'Everything you need for snow, soup and a good chair by the stove.', islandId: 'frostberry-isle',
  rows: [
    {
      kind: 'top', key: 'berry_yoke_pullover', name: 'Berry Yoke Pullover', desc: 'Hand-knit with a ring of frostberries around the shoulders.',
      like: 'sweater', color: '#f4efe4', accent: '#8f7fc9', rarity: 'uncommon', price: 270, stars: 100,
      model: {
        dye: { main: 'Wool', accent: 'Yoke and cuffs' },
        parts: [body('main', 1.05), ...sleeve('long', 'main', 'accent'), tube(0.105, 0.182, 0.075, 'accent', [0, 0.527, 0], { s: [1, 1, 0.9] }, 20), tube(0.085, 0.09, 0.05, 'main', [0, 0.57, 0]), belt(0.202, 0.322, 0.038, 'accent'),
          ...[-0.75, -0.25, 0.25, 0.75].map((a) => ball(0.017, '#d9455f', [Math.sin(a) * 0.182, 0.492, Math.cos(a) * 0.166]))]
      }
    },
    {
      kind: 'bottom', key: 'quilted_snow_skirt', name: 'Quilted Snow Skirt', desc: 'A puffy skirt over thick tights. Doubles as a small tent.',
      like: 'skirt', color: '#7f9fd1', accent: '#4a4a6a', rarity: 'uncommon', price: 220, stars: 102,
      model: { dye: { main: 'Quilting', accent: 'Tights' }, parts: [hips('main'), ...legs(0.066, 0.064, 0.21, 'accent'), ring(0.19, 0.036, 'main', [0, 0.305, 0], { r: FLAT, s: [1, 0.92, 1] }), ring(0.21, 0.038, 'main', [0, 0.25, 0], { r: FLAT, s: [1, 0.92, 1] }), ring(0.228, 0.038, 'main', [0, 0.195, 0], { r: FLAT, s: [1, 0.92, 1] })] }
    },
    {
      kind: 'headwear', key: 'earflap_hat', name: 'Woolly Earflap Hat', desc: 'Warm flaps, long ties and a tuft on top. Snowball ready.',
      like: 'beanie', color: '#c9665f', accent: '#fdf6e9', rarity: 'uncommon', price: 210, stars: 101,
      model: {
        hair: 'flatten', dye: { main: 'Hat', accent: 'Fleece' },
        parts: [dome(0.29, 'main', [0, 0.08, -0.03], { s: [1, 1.02, 1] }), tube(0.297, 0.3, 0.055, 'accent', [0, 0.105, -0.03], {}, 20), ball(0.1, 'main', [0.268, -0.045, -0.03], { s: [0.42, 1.25, 0.95], sym: true }), ball(0.075, 'accent', [0.29, -0.05, -0.03], { s: [0.42, 1.25, 0.95], sym: true }),
          pill(0.012, 0.09, 'accent', [0.272, -0.21, -0.02], { sym: true }), { shape: 'ico', size: [0.055, 1], mat: 'accent', pos: [0, 0.39, -0.03] }]
      }
    },
    {
      kind: 'trinket', key: 'fluffy_earmuffs', name: 'Snowball Earmuffs', desc: 'Two fluffy snowballs that never melt. Muffles only worries.',
      like: 'flower', color: '#ffffff', accent: '#8f7fc9', rarity: 'common', price: 130, stars: 100, sources: ['shop', 'gift'],
      model: { dye: { main: 'Muffs', accent: 'Band' }, parts: [{ shape: 'ico', size: [0.085, 1], mat: 'main', anchor: 'head', pos: [0.28, -0.02, -0.005], scl: [0.65, 1, 1], sym: true }, ring(0.292, 0.016, 'accent', [0, 0.01, -0.01], { at: 'head' }, Math.PI)] }
    },
    {
      kind: 'shoes', key: 'laced_fur_boots', name: 'Laced Fleece Boots', desc: 'Tall boots with a fleece cuff and proper crunch.',
      like: 'boots', color: '#9a6a4a', accent: '#fdf6e9', rarity: 'uncommon', price: 240, stars: 103,
      model: {
        dye: { main: 'Boots', accent: 'Fleece and laces' },
        parts: [foot('main', [1, 0.66, 1.34]), sole('dark', 0.026), shaft(0.074, 0.072, 0.13, 'main'), pill(0.052, 0.001, 'accent', [0.03, -0.1, 0], FEET), pill(0.052, 0.001, 'accent', [-0.03, -0.1, 0], FEET), ...[-0.15, -0.178].map((y) => pill(0.007, 0.04, 'accent', [0, y, 0.073], { ...FEET, r: [0, 0, Q] }))]
      }
    },
    {
      kind: 'outerwear', key: 'snowdrift_long_coat', name: 'Snowdrift Long Coat', desc: 'An ankle-length coat with a cloud for a collar.',
      like: 'puffer', color: '#5f7fb0', accent: '#ffffff', rarity: 'rare', price: 480, stars: 108, sources: ['shop', 'drop'],
      model: {
        dye: { main: 'Coat', accent: 'Fluffy trim' },
        parts: [body('main', 1.06), ...sleeve('long', 'main'), tube(0.082, 0.082, 0.045, 'accent', [0, -0.155, 0], { at: 'armL', sym: true }, 12), skirt(0.195, 0.262, 0.345, 0.075, 'main'), skirt(0.272, 0.276, 0.105, 0.065, 'accent'), ring(0.115, 0.045, 'accent', [0, 0.56, 0], { r: FLAT }),
          belt(0.197, 0.36, 0.032, 'accent'), box(0.03, 0.2, 0.012, 'accent', [0, 0.225, 0.213], { r: [-0.23, 0, 0] }), ...buttons(2, 'gold', 0.47, 0.055, 0, 0.158)]
      }
    },
    {
      kind: 'held', key: 'frostberry_sprig', name: 'Frostberry Sprig', desc: 'A frosty branch heavy with berries. Smells like fresh air.',
      like: 'flower', color: '#8f7fc9', accent: '#a9d6d2', rarity: 'common', price: 120, stars: 105,
      model: {
        dye: { main: 'Berries', accent: 'Frosted leaves' },
        parts: [stick(-0.08, 0.3, 0.009, '#8a6247'), ...[0.1, 0.17, 0.24].map((t, i) => leaf(0.055, 'accent', onStick(t, i % 2 ? 0.04 : -0.04), [0, 0, i % 2 ? -0.4 : 1.1], HAND)), ...([[0.2, 0.035], [0.26, -0.03], [0.31, 0.015], [0.29, 0.05], [0.14, -0.03]] as const).map(([t, side]) => ball(0.025, 'main', onStick(t, side, 0.02), HAND))]
      }
    }
  ]
};

const EMBER: WardrobeSetDef = {
  id: 'set_sunstone_trail', name: 'Sunstone Trail', blurb: 'Light layers and big brims for wandering Ember Mesa.', islandId: 'ember-mesa',
  rows: [
    {
      kind: 'headwear', key: 'canyon_shade_hat', name: 'Canyon Shade Hat', desc: 'A wide felt brim that carries its own patch of shade.',
      like: 'strawHat', color: '#c97b5a', accent: '#f7d98b', rarity: 'uncommon', price: 280, stars: 140,
      model: {
        hair: 'flatten', dye: { main: 'Felt', accent: 'Band' },
        parts: [tube(0.42, 0.44, 0.022, 'main', [0, 0.19, -0.025], { s: [1, 1, 0.94] }, 24), tube(0.44, 0.42, 0.03, 'main', [0, 0.2, -0.025], { s: [1.02, 1, 0.96] }, 24), tube(0.17, 0.225, 0.15, 'main', [0, 0.275, -0.025], {}, 18), ball(0.17, 'main', [0, 0.345, -0.025], { s: [1, 0.4, 1] }),
          tube(0.217, 0.232, 0.04, 'accent', [0, 0.235, -0.025], {}, 18), leaf(0.07, '#7fae6a', [0.215, 0.29, 0.02], [0, 0, -0.3]), gem(0.022, '#58b9c9', [0.232, 0.24, 0.03])]
      }
    },
    {
      kind: 'outerwear', key: 'dune_fringe_jacket', name: 'Dune Fringe Jacket', desc: 'Suede-soft, with a swingy fringe that waves at strangers.',
      like: 'vest', color: '#d08f5a', accent: '#fff0d2', rarity: 'uncommon', price: 310, stars: 142,
      model: {
        dye: { main: 'Jacket', accent: 'Shirt' },
        parts: [body('accent'), ...sleeve('long', 'main'), jacket('main', 0.8), ...Array.from({ length: 7 }, (_, i) => { const a = Math.PI + (i - 3) * 0.33; return leaf(0.058, 'main', [Math.sin(a) * 0.196, 0.425, Math.cos(a) * 0.178], facing(a, -0.12), { s: [0.42, 1, 0.2] }); }), box(0.07, 0.04, 0.02, 'main', [0.075, 0.535, 0.112], { r: [-0.5, 0.4, -0.5], sym: true })]
      }
    },
    {
      kind: 'onepiece', key: 'sunbaked_linen_robe', name: 'Sunbaked Linen Robe', desc: 'Ankle-length linen that catches every breeze off the cliffs.',
      like: 'kimono', color: '#f3dcb0', accent: '#d9764f', rarity: 'rare', price: 420, stars: 144,
      model: {
        dye: { main: 'Linen', accent: 'Sash and borders' },
        parts: [body('main', 1.02), ...sleeve('bell', 'main', 'accent'), skirt(0.185, 0.258, 0.35, 0.05, 'main'), skirt(0.257, 0.264, 0.075, 0.042, 'accent'), belt(0.19, 0.365, 0.06, 'accent'), box(0.045, 0.2, 0.016, 'accent', [0.06, 0.255, 0.198], { r: [-0.22, 0.1, 0.05] }), box(0.03, 0.15, 0.016, 'accent', [0.03, 0.49, 0.132], { r: [-0.42, 0, -0.5], sym: true })]
      }
    },
    {
      kind: 'bottom', key: 'strata_skirt', name: 'Canyon Strata Skirt', desc: 'Banded like the cliffs: every layer took its sweet time.',
      like: 'skirt', color: '#e9965b', accent: '#c4604a', rarity: 'uncommon', price: 230, stars: 141,
      model: { dye: { main: 'Light bands', accent: 'Dark bands' }, parts: [hips('main'), skirt(0.183, 0.2, 0.342, 0.285, 'main'), skirt(0.2, 0.218, 0.285, 0.228, 'accent'), skirt(0.218, 0.236, 0.228, 0.171, '#f7d9a3'), skirt(0.236, 0.254, 0.171, 0.114, 'main'), skirt(0.254, 0.266, 0.114, 0.072, 'accent')] }
    },
    {
      kind: 'shoes', key: 'trail_strap_sandals', name: 'Mesa Strap Sandals', desc: 'Three straps, zero blisters, many miles.',
      like: 'sandals', color: '#9a5a3c', accent: '#58b9c9', rarity: 'common', price: 150, stars: 140,
      model: {
        dye: { main: 'Leather', accent: 'Beads' },
        parts: [foot('skin', [0.82, 0.5, 1.15]), sole('main', 0.024), tube(0.062, 0.066, 0.02, 'main', [0, -0.2, 0.066], { ...FEET, r: [0.5, 0, 0], s: [1, 1, 0.8] }, 12), tube(0.064, 0.064, 0.018, 'main', [0, -0.165, 0], FEET, 12), tube(0.063, 0.063, 0.018, 'main', [0, -0.13, 0], FEET, 12), ball(0.014, 'accent', [0, -0.195, 0.092], FEET), ball(0.012, 'accent', [0.045, -0.165, 0.048], FEET)]
      }
    },
    {
      kind: 'trinket', key: 'cactus_bloom_pin', name: 'Cactus Bloom Pin', desc: 'A tiny felt cactus in full flower. No prickles, promise.',
      like: 'flower', color: '#7fae6a', accent: '#f28bb0', rarity: 'common', price: 110, stars: 143, sources: ['shop', 'gift'],
      model: {
        dye: { main: 'Cactus', accent: 'Bloom' },
        parts: [pill(0.027, 0.05, 'main', [0.268, 0.12, 0.07], { at: 'head' }), pill(0.013, 0.025, 'main', [0.268, 0.13, 0.11], { at: 'head' }), pill(0.013, 0.02, 'main', [0.268, 0.115, 0.031], { at: 'head' }), ...bloom(0.03, 'accent', 'gold', [0.272, 0.182, 0.07], 'head', [0, 0, -0.5])]
      }
    },
    {
      kind: 'bag', key: 'trail_bedroll', name: 'Stargazer Bedroll', desc: 'A rolled blanket for naps, picnics and looking up.',
      like: 'backpack', color: '#d9764f', accent: '#f7d98b', pattern: 'stripes', rarity: 'uncommon', price: 260, stars: 148,
      model: {
        dye: { main: 'Blanket', accent: 'Stripes' },
        parts: [tube(0.085, 0.085, 0.36, 'main', [0, 0.45, -0.24], { r: [0, 0, Q] }, 14), tube(0.055, 0.055, 0.366, '#fff0d2', [0, 0.45, -0.24], { r: [0, 0, Q] }, 12), tube(0.09, 0.09, 0.026, '#7a5337', [0.09, 0.45, -0.24], { r: [0, 0, Q], sym: true }, 14), box(0.03, 0.17, 0.016, '#7a5337', [0.09, 0.47, 0.135], { r: [-0.35, 0, 0], sym: true })]
      }
    }
  ]
};

const STARFALL: WardrobeSetDef = {
  id: 'set_stardrift', name: 'Stardrift', blurb: 'Quiet, shimmering things woven on Starfall Atoll.', islandId: 'starfall-atoll',
  rows: [
    {
      kind: 'onepiece', key: 'stardrift_gown', name: 'Stardrift Gown', desc: 'A floor-length sweep of evening sky, stars included.',
      like: 'dress', color: '#4b4a9c', accent: '#ffe08a', pattern: 'stars', rarity: 'epic', price: 780, stars: 194, sources: ['shop', 'drop'],
      model: {
        dye: { main: 'Sky', accent: 'Stars and sash' },
        parts: [body('main'), ...sleeve('cap', 'main'), skirt(0.172, 0.31, 0.36, 0.03, 'main', 24), skirt(0.2, 0.272, 0.36, 0.17, '#8d86d9'), belt(0.182, 0.37, 0.03, 'accent'), ...sparkle(0.04, 'accent', [0, 0.375, 0.172]), tube(0.09, 0.15, 0.04, '#8d86d9', [0, 0.545, 0], { s: [1, 1, 0.9] })]
      }
    },
    {
      kind: 'top', key: 'comet_tail_tunic', name: 'Comet Tail Tunic', desc: 'One bright comet, streaking shoulder to hem.',
      like: 'cardigan', color: '#8f86d9', accent: '#fff2b8', rarity: 'rare', price: 430, stars: 190,
      model: {
        dye: { main: 'Tunic', accent: 'Comet' },
        parts: [body('main', 1.02), ...sleeve('long', 'main', 'accent'), skirt(0.186, 0.225, 0.34, 0.2, 'main'), ball(0.036, 'accent', [0.075, 0.465, 0.128], { s: [1, 1, 0.5] }),
          pill(0.014, 0.11, 'accent', [0.02, 0.405, 0.153], { r: [0, 0, -0.75], s: [1, 1, 0.6] }), pill(0.009, 0.1, 'accent', [-0.005, 0.44, 0.146], { r: [0, 0, -0.75], s: [1, 1, 0.6] }), pill(0.009, 0.08, 'accent', [0.015, 0.36, 0.162], { r: [0, 0, -0.75], s: [1, 1, 0.6] }), tube(0.08, 0.1, 0.04, 'accent', [0, 0.565, 0])]
      }
    },
    {
      kind: 'headwear', key: 'crescent_circlet', name: 'Crescent Circlet', desc: 'A slim band with a sliver of moon. Glows with quiet pride.',
      like: 'crown', color: '#e9e3fb', accent: '#ffcf3f', rarity: 'rare', price: 460, stars: 192, sources: ['shop', 'level'],
      model: {
        hair: 'show', dye: { main: 'Band', accent: 'Moon' },
        parts: [tube(0.283, 0.287, 0.024, 'main', [0, 0.125, -0.02], { r: [0.06, 0, 0] }, 24), ring(0.055, 0.016, 'accent', [0, 0.2, 0.27], { r: [-0.1, 0, Math.PI + 0.35] }, Math.PI * 1.25), gem(0.022, '#9fd8f0', [0, 0.125, 0.274]), gem(0.016, '#9fd8f0', [0.09, 0.125, 0.258], { sym: true })]
      }
    },
    {
      kind: 'shoes', key: 'crystal_slippers', name: 'Crystal Sand Slippers', desc: 'Dusted with atoll sand that twinkles at every step.',
      like: 'slippers', color: '#b9d9f5', accent: '#e9c9f7', rarity: 'rare', price: 340, stars: 191,
      model: { dye: { main: 'Slippers', accent: 'Crystals' }, parts: [foot('main', [0.92, 0.55, 1.36]), sole('white', 0.028), gem(0.028, 'accent', [0, -0.185, 0.08], { ...FEET, s: [0.7, 1.4, 0.7] }), gem(0.02, 'accent', [0.026, -0.196, 0.072], { ...FEET, r: [0, 0, -0.5] }), gem(0.02, 'accent', [-0.026, -0.196, 0.072], { ...FEET, r: [0, 0, 0.5] })] }
    },
    {
      kind: 'held', key: 'wishing_wand', name: 'Wishing Wand', desc: 'Tap twice, think of one small next step, and off you go.',
      like: 'flower', color: '#ffcf3f', accent: '#c3b1e1', rarity: 'epic', price: 620, stars: 196,
      model: { dye: { main: 'Star', accent: 'Handle' }, parts: [stick(-0.1, 0.27, 0.011, 'accent'), ...[0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * Math.PI * 2; return cone(0.034, 0.075, 'main', onStick(0.34 + Math.cos(a) * 0.045, Math.sin(a) * 0.045), { ...HAND, r: [0, 0, 0.58 + a], s: [1, 1, 0.55] }, 5); }), ball(0.032, 'main', onStick(0.34), { ...HAND, s: [1, 1, 0.7] }), leaf(0.06, 'white', onStick(0.24, 0.04), [0, 0, -0.9], HAND), leaf(0.06, 'white', onStick(0.24, -0.04), [0, 0, 1.6], HAND)] }
    },
    {
      kind: 'back', key: 'galaxy_cloak', name: 'Milky Way Cloak', desc: 'A hooded cloak with a whole small galaxy down the back.',
      like: 'cape', color: '#3b3a7a', accent: '#f7e6ff', pattern: 'stars', rarity: 'legendary', price: 1050, stars: 205, sources: ['shop', 'drop'],
      model: {
        dye: { main: 'Cloak', accent: 'Stars and clasp' },
        parts: [drape(0.17, 0.33, 0.52, 'mainD', [0, -0.27, 0], { at: 'cape' }), tube(0.1, 0.2, 0.085, 'main', [0, 0.535, -0.02], { s: [1, 1, 0.95] }), orb(0.12, 'main', [0, 0.545, -0.13], { s: [1.15, 0.7, 0.7] }), gem(0.03, 'accent', [0, 0.515, 0.163]), pill(0.006, 0.08, 'gold', [0, 0.525, 0.16], { r: [0, 0, Q] })]
      }
    },
    {
      kind: 'trinket', key: 'orbiting_moons', name: 'Pocket Orbit', desc: 'Three little moons that keep you company at ear height.',
      like: 'flower', color: '#ffe08a', accent: '#9fd8f0', rarity: 'epic', price: 560, stars: 200, sources: ['shop', 'drop'],
      model: { dye: { main: 'Ring', accent: 'Moons' }, parts: [ring(0.37, 0.006, 'main', [0, 0.1, -0.02], { at: 'head', r: [Q - 0.22, 0.12, 0] }), ball(0.042, 'accent', [0.365, 0.055, 0.03], { at: 'head' }), ball(0.032, '#f7c6e8', [-0.25, 0.185, 0.23], { at: 'head' }), ball(0.026, 'white', [-0.17, 0.06, -0.33], { at: 'head' })] }
    }
  ]
};

export const ISLAND_SETS: WardrobeSetDef[] = [SPROUT, BLOSSOM, PEBBLE, MOSSY, LANTERN, FROST, EMBER, STARFALL];
