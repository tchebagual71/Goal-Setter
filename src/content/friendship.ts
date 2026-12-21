/**
 * Friendship milestones and birthdays: the tiers, which keepsake belongs to which villager, the lines that
 * go with them, and their validator (called by `validateContent`). OWNER: villagers (content entries).
 */
import { PERSONALITIES, type ContentPack, type ItemId, type Personality, type VillagerDef, type VillagerId } from '../core/types';
import { UNIVERSAL_TOKENS } from './dialogue';
import { BIRTHDAY_LINES, type BirthdayLines } from './dialogue/birthdays';
import { FRIENDSHIP_LINES, type FriendshipLines } from './dialogue/friendship';
import { BIRTHDAY_KEEPSAKES, FRIENDSHIP_KEEPSAKES } from './items';

export type { BirthdayLines, FriendshipLines };

export interface FriendshipTier {
  /** Key of this tier's line set in `FriendshipLines`. */
  id: 'friend' | 'close' | 'best';
  /** Hearts (0..10) at which the tier is reached. */
  hearts: number;
  /** "You are now ... with Pemmi": reads after "now". */
  name: string;
}

/** The three friendship milestones, lowest first. The last one is the "best friend" tier. */
export const FRIENDSHIP_TIERS: readonly FriendshipTier[] = [
  { id: 'friend', hearts: 3, name: 'Friends' },
  { id: 'close', hearts: 6, name: 'Close friends' },
  { id: 'best', hearts: 10, name: 'Best friends' }
];

/** Lines per friendship tier that a villager needs at the very least. */
export const MIN_FRIENDSHIP_LINES = 3;
/** Same limit as every dialogue line: it has to fit the dialogue box and a celebration card. */
export const SOCIAL_LINE_MAX = 140;

export interface SocialContent {
  friendship: Record<VillagerId, FriendshipLines>;
  birthdays: Record<VillagerId, BirthdayLines>;
  /** Keepsake per personality for tier 1, 2 and 3. */
  keepsakes: Record<Personality, [ItemId, ItemId, ItemId]>;
  birthdayKeepsakes: ItemId[];
}

export const SOCIAL: SocialContent = {
  friendship: FRIENDSHIP_LINES,
  birthdays: BIRTHDAY_LINES,
  keepsakes: FRIENDSHIP_KEEPSAKES,
  birthdayKeepsakes: BIRTHDAY_KEEPSAKES
};

/** Ids of every item that is only ever handed over as a friendship or birthday keepsake. */
export function keepsakeItemIds(social: SocialContent = SOCIAL): Set<ItemId> {
  return new Set<ItemId>([...Object.values(social.keepsakes).flat(), ...social.birthdayKeepsakes]);
}

export function friendshipLines(id: VillagerId): FriendshipLines | undefined {
  return SOCIAL.friendship[id];
}
export function birthdayLines(id: VillagerId): BirthdayLines | undefined {
  return SOCIAL.birthdays[id];
}
/** The keepsake a villager gives at a tier (0-based index into FRIENDSHIP_TIERS). */
export function friendshipKeepsake(def: Pick<VillagerDef, 'personality'>, tier: number): ItemId | undefined {
  return SOCIAL.keepsakes[def.personality]?.[tier];
}

function checkLine(where: string, text: unknown, extraTokens: readonly string[], problems: string[]): text is string {
  if (typeof text !== 'string' || !text.trim()) {
    problems.push(`${where}: missing text`);
    return false;
  }
  if (text.length > SOCIAL_LINE_MAX) problems.push(`${where}: text must be 1-${SOCIAL_LINE_MAX} chars (${text.length})`);
  const allowed = new Set<string>([...UNIVERSAL_TOKENS, ...extraTokens]);
  for (const m of text.matchAll(/\{([^}]*)\}/g)) {
    const tok = m[1] ?? '';
    if (!allowed.has(tok)) problems.push(`${where}: token {${tok}} not available here`);
  }
  if (/[{}]/.test(text.replace(/\{\w+\}/g, ''))) problems.push(`${where}: unbalanced braces`);
  return true;
}

/** Problems with the friendship and birthday content for a pack (pushed onto `problems`). */
export function validateSocial(pack: ContentPack, social: SocialContent, problems: string[]): void {
  const items = new Map(pack.items.map((i) => [i.id, i]));
  const villagerIds = new Set(pack.villagers.map((v) => v.id));

  /* ---- tiers ---- */
  let prev = 0;
  for (const t of FRIENDSHIP_TIERS) {
    if (!Number.isInteger(t.hearts) || t.hearts <= prev || t.hearts > 10) problems.push(`friendship tier ${t.id}: hearts must rise and stay within 1-10`);
    prev = t.hearts;
  }

  /* ---- keepsakes ---- */
  const checkKeepsake = (where: string, id: ItemId | undefined): void => {
    const it = id ? items.get(id) : undefined;
    if (!it) {
      problems.push(`${where}: keepsake item ${String(id)} missing`);
      return;
    }
    if (it.price !== 0 || it.sources.length !== 1 || it.sources[0] !== 'quest') problems.push(`${where}: keepsake ${it.id} must have sources ['quest'] and no price`);
    if (it.category !== 'outfit' && !it.model) problems.push(`${where}: keepsake ${it.id} has no model`);
  };
  for (const p of PERSONALITIES) {
    const set = social.keepsakes[p];
    if (!set || set.length !== FRIENDSHIP_TIERS.length) {
      problems.push(`friendship keepsakes for ${p}: need one per tier`);
      continue;
    }
    set.forEach((id, i) => checkKeepsake(`friendship keepsake ${p} tier ${i + 1}`, id));
    if (new Set(set).size !== set.length) problems.push(`friendship keepsakes for ${p}: tiers must give different items`);
  }
  if (social.birthdayKeepsakes.length < 2) problems.push('need at least 2 birthday keepsakes');
  social.birthdayKeepsakes.forEach((id, i) => checkKeepsake(`birthday keepsake ${i + 1}`, id));

  /* ---- lines ---- */
  const seen = new Set<string>();
  const unique = (where: string, text: string): void => {
    if (seen.has(text)) problems.push(`${where}: repeats another friendship or birthday line`);
    seen.add(text);
  };
  for (const v of pack.villagers) {
    const f = social.friendship[v.id];
    if (!f) problems.push(`villager ${v.id}: no friendship lines`);
    else {
      for (const t of FRIENDSHIP_TIERS) {
        const lines = f[t.id] ?? [];
        if (lines.length < MIN_FRIENDSHIP_LINES) problems.push(`villager ${v.id}: ${lines.length} ${t.id} lines (need ${MIN_FRIENDSHIP_LINES})`);
        lines.forEach((text, i) => {
          const w = `friendship line ${v.id}.${t.id}[${i}]`;
          if (checkLine(w, text, [], problems)) unique(w, text);
        });
      }
      if (!Array.isArray(f.gifts) || f.gifts.length !== FRIENDSHIP_TIERS.length) problems.push(`villager ${v.id}: needs one gift line per friendship tier`);
      else {
        f.gifts.forEach((text, i) => {
          const w = `friendship gift line ${v.id}[${i}]`;
          if (!checkLine(w, text, ['item'], problems)) return;
          unique(w, text);
          if (!text.includes('{item}')) problems.push(`${w}: must name the keepsake with {item}`);
        });
      }
    }
    const b = social.birthdays[v.id];
    if (!b) problems.push(`villager ${v.id}: no birthday lines`);
    else {
      for (const key of ['greeting', 'wish', 'party', 'keepsake'] as const) {
        const w = `birthday line ${v.id}.${key}`;
        if (checkLine(w, b[key], key === 'keepsake' ? ['item'] : [], problems)) unique(w, b[key]);
      }
      if (typeof b.keepsake === 'string' && !b.keepsake.includes('{item}')) problems.push(`birthday line ${v.id}.keepsake: must name the keepsake with {item}`);
    }
  }
  for (const id of Object.keys(social.friendship)) if (!villagerIds.has(id)) problems.push(`friendship lines for unknown villager ${id}`);
  for (const id of Object.keys(social.birthdays)) if (!villagerIds.has(id)) problems.push(`birthday lines for unknown villager ${id}`);
}
