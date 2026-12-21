/**
 * Avatar customization data: palettes, labels and pure sanitizers. OWNER: avatar.
 * Kept free of React/three so it can be unit tested and shared by the store and the DOM pickers.
 */
import { AVATAR_STYLES, type AvatarLook, type AvatarStyle, type EquippedOutfit, type OutfitSlot } from '../core/types';

export type HairStyle = AvatarStyle<'hair'>;

export const OUTFIT_SLOTS: readonly OutfitSlot[] = ['hat', 'top', 'bottom', 'shoes', 'accessory'];

export const NAME_MAX = 16;

/** Eight inclusive skin tones, light to deep. */
export const SKIN_TONES: readonly { color: string; label: string }[] = [
  { color: '#ffe3cc', label: 'Porcelain' },
  { color: '#f6d0b1', label: 'Peach' },
  { color: '#eab48f', label: 'Sand' },
  { color: '#d89c74', label: 'Honey' },
  { color: '#c0835a', label: 'Caramel' },
  { color: '#a36843', label: 'Cinnamon' },
  { color: '#7f4d31', label: 'Cocoa' },
  { color: '#5a3522', label: 'Espresso' }
];

export const HAIR_COLORS: readonly { color: string; label: string }[] = [
  { color: '#2f2622', label: 'Ink' },
  { color: '#6b4a3a', label: 'Chestnut' },
  { color: '#a3673f', label: 'Auburn' },
  { color: '#e2b86c', label: 'Honey blonde' },
  { color: '#f3e2b0', label: 'Platinum' },
  { color: '#c9503f', label: 'Ginger' },
  { color: '#f39cc0', label: 'Bubblegum' },
  { color: '#86cfc1', label: 'Mint' },
  { color: '#86a3e6', label: 'Periwinkle' },
  { color: '#b9a0e2', label: 'Lilac' }
];

export const EYE_COLORS: readonly { color: string; label: string }[] = [
  { color: '#3b2f2a', label: 'Cocoa' },
  { color: '#25324f', label: 'Midnight' },
  { color: '#3a6a46', label: 'Fern' },
  { color: '#7a5a32', label: 'Hazel' },
  { color: '#5b4a90', label: 'Violet' },
  { color: '#1f1f22', label: 'Onyx' }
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
  wavy: 'Wavy'
};

export const SLOT_LABELS: Record<OutfitSlot, { one: string; many: string }> = {
  hat: { one: 'hat', many: 'Hats' },
  top: { one: 'top', many: 'Tops' },
  bottom: { one: 'bottom', many: 'Bottoms' },
  shoes: { one: 'shoes', many: 'Shoes' },
  accessory: { one: 'accessory', many: 'Accessories' }
};

export const DEFAULT_LOOK: AvatarLook = {
  name: 'Islander',
  skin: SKIN_TONES[1].color,
  hairStyle: 'bob',
  hairColor: HAIR_COLORS[1].color,
  eyeColor: EYE_COLORS[0].color,
  blush: true
};

export const EMPTY_OUTFIT: EquippedOutfit = { hat: null, top: null, bottom: null, shoes: null, accessory: null };

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(x: unknown): x is string {
  return typeof x === 'string' && HEX.test(x);
}

export function isHairStyle(x: unknown): x is HairStyle {
  return typeof x === 'string' && (AVATAR_STYLES.hair as readonly string[]).includes(x);
}

export function isOutfitSlot(x: unknown): x is OutfitSlot {
  return typeof x === 'string' && (OUTFIT_SLOTS as readonly string[]).includes(x);
}

/** Trim and clamp a player name. Returns null when nothing usable is left. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) return null;
  return [...collapsed].slice(0, NAME_MAX).join('').trim();
}

/** Merge an untrusted patch onto a valid look, keeping previous values for anything invalid. */
export function sanitizeLook(patch: unknown, base: AvatarLook = DEFAULT_LOOK): AvatarLook {
  if (!patch || typeof patch !== 'object') return { ...base };
  const p = patch as Record<string, unknown>;
  return {
    name: cleanName(p.name) ?? base.name,
    skin: isHexColor(p.skin) ? p.skin : base.skin,
    hairStyle: isHairStyle(p.hairStyle) ? p.hairStyle : base.hairStyle,
    hairColor: isHexColor(p.hairColor) ? p.hairColor : base.hairColor,
    eyeColor: isHexColor(p.eyeColor) ? p.eyeColor : base.eyeColor,
    blush: typeof p.blush === 'boolean' ? p.blush : base.blush
  };
}

/** Darken (amount > 0) or lighten (amount < 0) a hex color. */
export function shade(hex: string, amount: number): string {
  if (!isHexColor(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = amount >= 0 ? c * (1 - amount) : c + (255 - c) * -amount;
    return Math.max(0, Math.min(255, Math.round(v)));
  });
  return `#${ch.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
