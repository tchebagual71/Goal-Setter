/**
 * Avatar customization data: palettes, labels, sanitizers and the randomizer. OWNER: avatar.
 * Kept free of React/three so it can be unit tested and shared by the store and the DOM pickers.
 */
import { AVATAR_STYLES, LOOK_OPTIONS, WEAR_SLOTS, type AvatarLook, type AvatarStyle, type EquippedOutfit, type LookOptionKey, type WearSlot } from '../core/types';

export type HairStyle = AvatarStyle<'hair'>;

export const NAME_MAX = 16;

export interface PaletteColor {
  color: string;
  label: string;
}

/** Sixteen skin tones, light to deep, across cool, neutral and warm undertones. */
export const SKIN_TONES: readonly PaletteColor[] = [
  { color: '#ffeee2', label: 'Ivory' },
  { color: '#ffe3cc', label: 'Porcelain' },
  { color: '#fbd9c5', label: 'Rose' },
  { color: '#f6d0b1', label: 'Peach' },
  { color: '#f0c39c', label: 'Apricot' },
  { color: '#eab48f', label: 'Sand' },
  { color: '#e0ab7a', label: 'Golden' },
  { color: '#d89c74', label: 'Honey' },
  { color: '#c98f62', label: 'Amber' },
  { color: '#c0835a', label: 'Caramel' },
  { color: '#ad7350', label: 'Almond' },
  { color: '#a36843', label: 'Cinnamon' },
  { color: '#8f583b', label: 'Chestnut' },
  { color: '#7f4d31', label: 'Cocoa' },
  { color: '#69402b', label: 'Mahogany' },
  { color: '#5a3522', label: 'Espresso' },
  { color: '#4e3024', label: 'Umber' },
  { color: '#412a22', label: 'Ebony' }
];

export const HAIR_COLORS: readonly PaletteColor[] = [
  { color: '#2f2622', label: 'Ink' },
  { color: '#4a332a', label: 'Dark brown' },
  { color: '#6b4a3a', label: 'Chestnut' },
  { color: '#a3673f', label: 'Auburn' },
  { color: '#c9503f', label: 'Ginger' },
  { color: '#c79257', label: 'Caramel' },
  { color: '#e2b86c', label: 'Honey blonde' },
  { color: '#f3e2b0', label: 'Platinum' },
  { color: '#a9a5a3', label: 'Silver' },
  { color: '#f1eeea', label: 'White' },
  { color: '#f39cc0', label: 'Bubblegum' },
  { color: '#d6496b', label: 'Berry' },
  { color: '#b9a0e2', label: 'Lilac' },
  { color: '#86a3e6', label: 'Periwinkle' },
  { color: '#3f6fae', label: 'Ocean' },
  { color: '#86cfc1', label: 'Mint' },
  { color: '#5f9a5a', label: 'Moss' }
];

export const EYE_COLORS: readonly PaletteColor[] = [
  { color: '#3b2f2a', label: 'Cocoa' },
  { color: '#6e452b', label: 'Chestnut' },
  { color: '#a8722f', label: 'Amber' },
  { color: '#7a5a32', label: 'Hazel' },
  { color: '#3a6a46', label: 'Fern' },
  { color: '#3f8f86', label: 'Lagoon' },
  { color: '#4a86c5', label: 'Sky' },
  { color: '#25324f', label: 'Midnight' },
  { color: '#77808c', label: 'Slate' },
  { color: '#5b4a90', label: 'Violet' },
  { color: '#b0506e', label: 'Rosewood' },
  { color: '#1f1f22', label: 'Onyx' }
];

export const BLUSH_COLORS: readonly PaletteColor[] = [
  { color: '#ff9fb4', label: 'Pink' },
  { color: '#ff9c7a', label: 'Coral' },
  { color: '#e8737f', label: 'Rose' },
  { color: '#c25b6b', label: 'Berry' },
  { color: '#d98a5b', label: 'Terracotta' },
  { color: '#c79be8', label: 'Lilac' }
];

/** Fabric colours for covered styles; also the dye pots for clothes. */
export const FABRIC_COLORS: readonly PaletteColor[] = [
  { color: '#fdf6e9', label: 'Cream' },
  { color: '#ffd166', label: 'Lemon' },
  { color: '#f4a259', label: 'Tangerine' },
  { color: '#e76f6f', label: 'Coral red' },
  { color: '#f7a8c4', label: 'Pink' },
  { color: '#a5476b', label: 'Berry' },
  { color: '#c3b1e1', label: 'Lilac' },
  { color: '#5a4fb0', label: 'Violet' },
  { color: '#3d5a8c', label: 'Navy' },
  { color: '#8fc9e8', label: 'Sky' },
  { color: '#5cc6c6', label: 'Lagoon' },
  { color: '#9bd77a', label: 'Sprout' },
  { color: '#5f8f56', label: 'Forest' },
  { color: '#b98b5e', label: 'Biscuit' },
  { color: '#6f4b3a', label: 'Cocoa' },
  { color: '#9aa3ab', label: 'Pebble' },
  { color: '#454553', label: 'Charcoal' }
];

export const HAIR_LABELS: Record<HairStyle, string> = {
  bob: 'Bob',
  pigtails: 'Pigtails',
  spiky: 'Spiky',
  long: 'Long',
  bun: 'Bun',
  curly: 'Curly',
  short: 'Short',
  ponytail: 'Ponytail',
  buzz: 'Buzz',
  wavy: 'Wavy',
  pixie: 'Pixie',
  sideSweep: 'Swept',
  curtain: 'Curtain',
  undercut: 'Undercut',
  fauxHawk: 'Faux hawk',
  topknot: 'Topknot',
  spaceBuns: 'Two buns',
  halfUp: 'Half up',
  braid: 'Braid',
  twinBraids: 'Two braids',
  boxBraids: 'Box braids',
  cornrows: 'Cornrows',
  locs: 'Locs',
  afro: 'Afro',
  coils: 'Coils',
  puffs: 'Puffs',
  bald: 'Bald',
  headwrap: 'Headwrap',
  hijab: 'Hijab',
  turban: 'Turban'
};

/** Styles whose fabric uses `coverColor` instead of the hair colour. */
export const COVERED_STYLES: readonly HairStyle[] = ['headwrap', 'hijab', 'turban'];
export const isCovered = (h: HairStyle): boolean => COVERED_STYLES.includes(h);

/** Hair picker sections. */
export const HAIR_GROUPS: readonly { label: string; styles: readonly HairStyle[] }[] = [
  { label: 'Short', styles: ['short', 'pixie', 'sideSweep', 'spiky', 'undercut', 'fauxHawk', 'buzz', 'bald'] },
  { label: 'Medium and long', styles: ['bob', 'curtain', 'wavy', 'long', 'halfUp'] },
  { label: 'Tied up', styles: ['ponytail', 'pigtails', 'bun', 'topknot', 'spaceBuns', 'braid', 'twinBraids'] },
  { label: 'Curls, coils and braids', styles: ['curly', 'coils', 'afro', 'puffs', 'boxBraids', 'cornrows', 'locs'] },
  { label: 'Covered', styles: ['headwrap', 'hijab', 'turban'] }
];

type OptionLabels = { [K in LookOptionKey]: Record<(typeof LOOK_OPTIONS)[K][number], string> };
export const LOOK_LABELS: OptionLabels = {
  build: { slim: 'Slim', medium: 'Medium', sturdy: 'Sturdy', round: 'Round' },
  height: { short: 'Short', medium: 'Medium', tall: 'Tall' },
  faceShape: { round: 'Round', oval: 'Oval', heart: 'Heart', square: 'Square', wide: 'Wide' },
  eyeShape: { oval: 'Tall', round: 'Round', bright: 'Bright', almond: 'Almond', cat: 'Upturned', sleepy: 'Sleepy', dot: 'Dots', smiley: 'Smiling' },
  lashes: { none: 'None', short: 'Short', long: 'Long' },
  brows: { soft: 'Soft', straight: 'Straight', arched: 'Arched', thick: 'Thick', thin: 'Thin', bold: 'Bold', worried: 'Gentle', none: 'None' },
  nose: { button: 'Button', round: 'Round', small: 'Tiny', long: 'Long', none: 'None' },
  mouth: { smile: 'Smile', small: 'Little', grin: 'Grin', cat: 'Curvy', smirk: 'Smirk', calm: 'Calm', open: 'Cheery', tongue: 'Cheeky' },
  mark: { none: 'None', beautyMark: 'Beauty mark', bandage: 'Bandage', stars: 'Star stickers', hearts: 'Heart stickers', stripes: 'Face paint', scar: 'Scar', patches: 'Vitiligo' },
  facialHair: { none: 'None', stubble: 'Stubble', moustache: 'Moustache', handlebar: 'Curled', goatee: 'Goatee', shortBeard: 'Short beard', fullBeard: 'Full beard' }
};

export const DEFAULT_LOOK: AvatarLook = {
  name: 'Islander',
  skin: '#f6d0b1',
  build: 'medium',
  height: 'medium',
  faceShape: 'round',
  hairStyle: 'bob',
  hairColor: '#6b4a3a',
  coverColor: '#5cc6c6',
  eyeShape: 'oval',
  eyeColor: '#3b2f2a',
  lashes: 'none',
  brows: 'soft',
  browColor: null,
  nose: 'button',
  mouth: 'smile',
  blush: true,
  blushColor: '#ff9fb4',
  freckles: false,
  mark: 'none',
  facialHair: 'none'
};

export const EMPTY_OUTFIT: EquippedOutfit = Object.fromEntries(WEAR_SLOTS.map((s) => [s, null])) as EquippedOutfit;

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(x: unknown): x is string {
  return typeof x === 'string' && HEX.test(x);
}

export function isHairStyle(x: unknown): x is HairStyle {
  return typeof x === 'string' && (AVATAR_STYLES.hair as readonly string[]).includes(x);
}

export function isWearSlot(x: unknown): x is WearSlot {
  return typeof x === 'string' && (WEAR_SLOTS as readonly string[]).includes(x);
}

export function isLookOption<K extends LookOptionKey>(key: K, x: unknown): x is (typeof LOOK_OPTIONS)[K][number] {
  return typeof x === 'string' && (LOOK_OPTIONS[key] as readonly string[]).includes(x);
}

/** Trim and clamp a player name. Returns null when nothing usable is left. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) return null;
  return [...collapsed].slice(0, NAME_MAX).join('').trim();
}

/**
 * Merge an untrusted patch onto a valid look, keeping previous values for anything missing or invalid. This is also
 * the migration for saves from before the full creator: their six fields carry over unchanged and every new
 * field takes the default, which is chosen to match how the old character looked.
 */
export function sanitizeLook(patch: unknown, base: AvatarLook = DEFAULT_LOOK): AvatarLook {
  if (!patch || typeof patch !== 'object') return { ...base };
  const p = patch as Record<string, unknown>;
  const opt = <K extends LookOptionKey>(k: K): AvatarLook[K] => (isLookOption(k, p[k]) ? p[k] : base[k]) as AvatarLook[K];
  const hex = (k: 'skin' | 'hairColor' | 'coverColor' | 'eyeColor' | 'blushColor'): string => (isHexColor(p[k]) ? p[k] : base[k]);
  return {
    name: cleanName(p.name) ?? base.name,
    skin: hex('skin'),
    build: opt('build'),
    height: opt('height'),
    faceShape: opt('faceShape'),
    hairStyle: isHairStyle(p.hairStyle) ? p.hairStyle : base.hairStyle,
    hairColor: hex('hairColor'),
    coverColor: hex('coverColor'),
    eyeShape: opt('eyeShape'),
    eyeColor: hex('eyeColor'),
    lashes: opt('lashes'),
    brows: opt('brows'),
    browColor: p.browColor === null || isHexColor(p.browColor) ? p.browColor : base.browColor,
    nose: opt('nose'),
    mouth: opt('mouth'),
    blush: typeof p.blush === 'boolean' ? p.blush : base.blush,
    blushColor: hex('blushColor'),
    freckles: typeof p.freckles === 'boolean' ? p.freckles : base.freckles,
    mark: opt('mark'),
    facialHair: opt('facialHair')
  };
}

/** A new random look. The name is the player's own and is never touched. */
export function randomLook(current: AvatarLook, rnd: () => number = Math.random): AvatarLook {
  const pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
  const often = <T>(p: number, usual: T, list: readonly T[]): T => (rnd() < p ? usual : pick(list));
  // Mostly natural hair colours, with a bright one now and then.
  const hairColor = rnd() < 0.72 ? pick(HAIR_COLORS.slice(0, 10)).color : pick(HAIR_COLORS.slice(10)).color;
  return {
    name: current.name,
    skin: pick(SKIN_TONES).color,
    build: pick(LOOK_OPTIONS.build),
    height: pick(LOOK_OPTIONS.height),
    faceShape: pick(LOOK_OPTIONS.faceShape),
    hairStyle: pick(AVATAR_STYLES.hair),
    hairColor,
    coverColor: pick(FABRIC_COLORS).color,
    eyeShape: pick(LOOK_OPTIONS.eyeShape),
    eyeColor: pick(EYE_COLORS).color,
    lashes: pick(LOOK_OPTIONS.lashes),
    brows: often(0.2, 'soft', LOOK_OPTIONS.brows.filter((b) => b !== 'none')),
    browColor: null,
    nose: often(0.4, 'button', LOOK_OPTIONS.nose),
    mouth: often(0.3, 'smile', LOOK_OPTIONS.mouth),
    blush: rnd() < 0.6,
    blushColor: pick(BLUSH_COLORS).color,
    freckles: rnd() < 0.25,
    mark: often(0.7, 'none', LOOK_OPTIONS.mark),
    facialHair: often(0.75, 'none', LOOK_OPTIONS.facialHair)
  };
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (ch: number[]): string => `#${ch.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;

/** Darken (amount > 0) or lighten (amount < 0) a hex color. */
export function shade(hex: string, amount: number): string {
  if (!isHexColor(hex)) return hex;
  return toHex(rgb(hex).map((c) => (amount >= 0 ? c * (1 - amount) : c + (255 - c) * -amount)));
}

/** Blend two hex colours, t = 0 → a, 1 → b. */
export function mixHex(a: string, b: string, t: number): string {
  if (!isHexColor(a) || !isHexColor(b)) return a;
  const x = rgb(a);
  const y = rgb(b);
  return toHex(x.map((c, i) => c + (y[i] - c) * t));
}
