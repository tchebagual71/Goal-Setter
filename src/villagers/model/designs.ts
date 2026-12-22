/**
 * Who wears what: one design per villager and visitor, so each has their own silhouette, outfit and things to do.
 * OWNER: villagers. Unknown characters get a design from their personality.
 */
import type { Personality } from '../../core/types';
import type { VillagerAnim } from './anim';
import type { Character, Design, TopStyle } from './blueprint';

const FALLBACK_TOP: Record<Personality, TopStyle> = { cheerful: 'tee', sleepy: 'sweater', sporty: 'tank', bookish: 'vest', grumpy: 'overalls', dreamy: 'dress', fancy: 'coat', shy: 'hoodie' };

const DESIGNS: Record<string, Design> = {
  /* Sprout Cove */
  v_pemmi: { top: 'tank', trim: '#fffaf2', build: { scale: 0.94 }, extras: [{ kind: 'whistle' }], propB: 'clipboard', prop: 'can' },
  v_rufflo: { top: 'none', build: { girth: 1.16, belly: 0.9, scale: 1.02 }, extras: [{ kind: 'scarf', stripe: '#fffaf2' }], prop: 'rod' },
  v_dashka: { top: 'tank', trim: '#fffaf2', pants: '#3f4f73', build: { girth: 0.9, belly: 0.15, legLen: 0.175, chest: 1.08 }, extras: [{ kind: 'whistle' }], prop: 'rod' },
  /* Blossom Key */
  v_quimby: { top: 'dress', trim: '#fffaf2', build: { girth: 0.92, belly: 0.3, scale: 0.98 }, earRest: [0, 0, 0.25, 1.25], extras: [{ kind: 'necklace', color: '#c3b1e1' }], propB: 'book', prop: 'can' },
  v_saffi: { top: 'coat', trim: '#a8d5e2', build: { girth: 0.86, belly: 0.1, legLen: 0.18, scale: 1.05, armR: 0.04 }, tailStyle: 'fluffy', extras: [{ kind: 'necklace' }], prop: 'brush' },
  v_hobnob: { top: 'overalls', trim: '#e8d3a8', build: { scale: 1.14, girth: 1.22, belly: 0.9 }, extras: [{ kind: 'bandana', color: '#c9573f' }], prop: 'can' },
  /* Pebble Shoals */
  v_wendle: { top: 'none', build: { scale: 1.0 }, extras: [{ kind: 'ring', color: '#5cc6c6', stripe: '#fffaf2' }, { kind: 'whistle' }], prop: 'rod' },
  v_coralie: { top: 'dress', trim: '#fffaf2', build: { scale: 0.96 }, extras: [{ kind: 'necklace', color: '#fffaf2' }], prop: 'can' },
  v_ploof: { top: 'hoodie', build: { scale: 0.84 }, extras: [{ kind: 'satchel', color: '#c9a36b' }], prop: 'rod' },
  /* Mossy Hollow */
  v_fennick: { top: 'vest', trim: '#fdf6e9', build: { scale: 1.02 }, extras: [{ kind: 'glasses', round: true }, { kind: 'satchel' }], propB: 'book' },
  v_grizzwold: { top: 'apron', trim: '#d9c9a8', build: { girth: 1.1, belly: 0.75 }, extras: [{ kind: 'belt' }, { kind: 'pencil' }], prop: 'brush' },
  /* Lantern Bay */
  v_tavi: { top: 'coat', trim: '#f2c14e', build: { scale: 1.02 }, extras: [{ kind: 'glasses', round: true, color: '#f2c14e' }], propB: 'clipboard', prop: 'rod' },
  v_zinnow: { top: 'apron', trim: '#fffaf2', build: { girth: 1.18, belly: 1 }, extras: [{ kind: 'bandana', color: '#e8456f' }], prop: 'whisk' },
  v_velvetta: { top: 'dress', trim: '#ffcf3f', build: { scale: 0.8 }, extras: [{ kind: 'cape', color: '#7a2a48', lining: '#ffcf3f' }, { kind: 'necklace' }], prop: 'brush' },
  /* Frostberry Isle */
  v_nubbin: { top: 'sweater', trim: '#fdf6e9', build: { girth: 1.14 }, extras: [{ kind: 'scarf', color: '#fdf6e9', stripe: '#e07a7a' }], propB: 'book' },
  v_aurelo: { top: 'sweater', trim: '#fffaf2', extras: [{ kind: 'scarf', color: '#7fb7c9', stripe: '#fffaf2' }], prop: 'brush' },
  /* Ember Mesa */
  v_pazo: { top: 'vest', trim: '#f3d3a1', pants: '#7a5a48', build: { girth: 1.0, belly: 0.25, legLen: 0.17, chest: 1.1 }, earStyle: 'perky', marks: 'patch', extras: [{ kind: 'bandana', color: '#e9965b' }, { kind: 'pack', color: '#e9965b' }], prop: 'rod' },
  v_ruddle: { top: 'poncho', trim: '#c97b5a', build: { scale: 1.2, girth: 1.16, belly: 0.8 }, extras: [{ kind: 'belt', color: '#7a5a48' }], prop: 'can' },
  /* Starfall Atoll */
  v_selenne: { top: 'robe', trim: '#ffcf3f', build: { girth: 0.9, belly: 0.15, scale: 1.03 }, tailStyle: 'fluffy', extras: [{ kind: 'cape', color: '#5a4fb0', lining: '#ffcf3f' }], propB: 'book' },
  v_orbin: { top: 'coat', trim: '#ffcf3f', build: { scale: 0.98 }, extras: [{ kind: 'glasses', round: true, color: '#ffcf3f' }, { kind: 'scarf', color: '#ffcf3f', stripe: '#e9e3fb' }], propB: 'book' },
  /* Travelers (their pack is added by the seasons module) */
  guest_odalie: { top: 'coat', trim: '#d9a24f', extras: [{ kind: 'glasses', round: true, color: '#d9a24f' }], propB: 'clipboard' },
  guest_tumbo: { top: 'overalls', trim: '#e9d6b4', build: { scale: 1.12, girth: 1.18 }, extras: [{ kind: 'belt' }, { kind: 'pencil' }] },
  guest_fizzle: { top: 'vest', trim: '#fff0dc', extras: [{ kind: 'bowtie', color: '#a8503f' }] },
  guest_marnoo: { top: 'none', extras: [{ kind: 'scarf', color: '#ffd166', stripe: '#e35d4f' }] },
  guest_sorrelle: { top: 'poncho', trim: '#f2a0c0', marks: 'doe', extras: [{ kind: 'satchel', color: '#8a6f4a' }] },
  guest_quillby: { top: 'robe', trim: '#ffd9e0', build: { scale: 0.86 }, extras: [{ kind: 'scarf', color: '#c0455a', stripe: '#ffd9e0' }], propB: 'book' }
};

export function designFor(ch: Pick<Character, 'id' | 'personality'>): Design {
  return DESIGNS[ch.id] ?? { top: FALLBACK_TOP[ch.personality] };
}

/** Scenes anyone can act out; the ones below need the right thing in the villager's hands. */
const ALWAYS: VillagerAnim[] = ['sit', 'chat', 'admire'];

/** The little scenes this villager can act out when left alone (how often is up to the hour and their personality). */
export function pastimesFor(ch: Pick<Character, 'id' | 'personality'>): VillagerAnim[] {
  const d = designFor(ch);
  const out = [...ALWAYS];
  if (d.prop === 'can') out.push('garden');
  if (d.prop === 'rod') out.push('fish');
  if (d.propB === 'book') out.push('read');
  if (ch.personality === 'sporty' || ch.personality === 'cheerful' || ch.personality === 'sleepy') out.push('stretch');
  return out;
}
