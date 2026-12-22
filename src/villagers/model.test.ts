import { describe, expect, it } from 'vitest';
import { CONTENT } from '../content';
import { SEASONS_CONTENT } from '../content';
import { AVATAR_STYLES, SPECIES, type Personality } from '../core/types';
import { MANNERS, REST, animLength, blendPose, blinkEyes, strideRate, targetPose, type AnimCtx, type VPose, type VillagerAnim } from './model/anim';
import { blueprint } from './model/blueprint';
import { designFor, pastimesFor } from './model/designs';
import { EYES } from './model/face';
import { VBONES } from './model/rig';

const ANIMS: VillagerAnim[] = ['idle', 'walk', 'hop', 'talk', 'sleep', 'sit', 'wave', 'cheer', 'surprise', 'laugh', 'gift', 'nod', 'garden', 'fish', 'read', 'chat', 'stretch', 'admire'];
const ctx = (p: Personality, o: Partial<AnimCtx> = {}): AnimCtx => ({ time: 3.3, animTime: 0.4, phase: 1.1, manner: MANNERS[p], reduced: false, warmth: 0, hop: 0, lookYaw: 0, lookPitch: 0, ...o });

describe('villager animation (pure pose math)', () => {
  it('every animation gives a finite pose for every personality, at any moment', () => {
    const out = { ...REST };
    for (const p of Object.keys(MANNERS) as Personality[])
      for (const a of ANIMS)
        for (const t of [0, 0.2, 0.9, 2.5, 11.7]) {
          targetPose(a, ctx(p, { time: t * 3, animTime: t, phase: t * 5, hop: a === 'hop' ? 0.5 : 0 }), out);
          for (const [k, v] of Object.entries(out)) expect(Number.isFinite(v), `${a}/${p}/${k}`).toBe(true);
        }
  });

  it('writes into the pose it is given and allocates nothing new', () => {
    const out = { ...REST };
    expect(targetPose('walk', ctx('cheerful'), out)).toBe(out);
  });

  it('personality shows in the idle stance', () => {
    const a = targetPose('idle', ctx('sleepy'), { ...REST });
    const b = targetPose('idle', ctx('sporty'), { ...REST });
    expect(a.lean).toBeGreaterThan(b.lean);
    expect(a.eyes).toBe(EYES.half);
    expect(b.eyes).toBe(EYES.open);
  });

  it('the walk cycle follows the phase: legs swing opposite, and a longer leg takes longer strides', () => {
    const p = targetPose('walk', ctx('cheerful', { phase: Math.PI / 2 }), { ...REST });
    expect(p.legLX).toBeCloseTo(-p.legRX);
    expect(Math.abs(p.legLX)).toBeGreaterThan(0.3);
    expect(strideRate(0.3)).toBeLessThan(strideRate(0.15));
  });

  it('reduced motion calms the body', () => {
    const full = targetPose('cheer', ctx('sporty', { animTime: 0.5 }), { ...REST });
    const calm = targetPose('cheer', ctx('sporty', { animTime: 0.5, reduced: true }), { ...REST });
    expect(Math.abs(calm.hop)).toBeLessThanOrEqual(Math.abs(full.hop));
  });

  it('a warmer friendship waves for longer', () => {
    expect(animLength('wave', 3)).toBeGreaterThan(animLength('wave', 0));
    expect(animLength('idle')).toBe(Infinity);
  });

  it('heads turn toward what they look at', () => {
    const left = targetPose('idle', ctx('cheerful', { lookYaw: 0.8 }), { ...REST });
    const ahead = targetPose('idle', ctx('cheerful'), { ...REST });
    expect(left.headYaw - ahead.headYaw).toBeGreaterThan(0.5);
  });

  it('blending eases toward the target and copies the drawn face', () => {
    const cur: VPose = { ...REST };
    const target: VPose = { ...REST, armLX: 1, eyes: EYES.happy };
    blendPose(cur, target, 1 / 60);
    expect(cur.armLX).toBeGreaterThan(0);
    expect(cur.armLX).toBeLessThan(1);
    expect(cur.eyes).toBe(EYES.happy);
    for (let i = 0; i < 120; i++) blendPose(cur, target, 1 / 60);
    expect(cur.armLX).toBeCloseTo(1, 3);
  });

  it('blinks close open eyes for a moment and leave happy eyes alone', () => {
    expect(blinkEyes(EYES.open, 0.08)).toBe(EYES.closed);
    expect(blinkEyes(EYES.open, 0.01)).toBe(EYES.half);
    expect(blinkEyes(EYES.open, 0.5)).toBe(EYES.open);
    expect(blinkEyes(EYES.happy, 0.08)).toBe(EYES.happy);
  });
});

describe('villager designs', () => {
  const cast = [...CONTENT.villagers, ...SEASONS_CONTENT.visitors.map((v) => ({ ...v, personality: 'cheerful' as Personality }))];

  it('every resident and traveler has a design of their own', () => {
    const seen = new Set<string>();
    for (const ch of cast) {
      const d = designFor(ch);
      const key = JSON.stringify([ch.species, d.top, d.extras, d.build, ch.outfit.hat]);
      expect(seen.has(key), ch.id).toBe(false);
      seen.add(key);
    }
  });

  it('builds a rigged blueprint for everyone, within the triangle budget, weights on known bones', () => {
    for (const ch of cast) {
      for (const party of [false, true]) {
        const bp = blueprint(ch, designFor(ch), { party });
        let tris = 0;
        for (const p of bp.parts) {
          const n = (p.geo.getIndex()?.count ?? p.geo.getAttribute('position').count) / 3;
          tris += n * (p.sym ? 2 : 1);
          if (typeof p.skin === 'string') expect(VBONES).toContain(p.skin);
          const pos = p.geo.getAttribute('position');
          for (let i = 0; i < pos.count; i += 7) expect(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)), ch.id).toBe(true);
        }
        // The old villagers were ~8k triangles in 30-40 draw calls; the new ones must not cost more.
        expect(tris, ch.id).toBeLessThan(9000);
        expect(bp.frame.top).toBeGreaterThan(0.6);
        expect(bp.frame.top).toBeLessThan(1.9);
      }
    }
  });

  it('every species can wear every hat (none draws nothing)', () => {
    const base = CONTENT.villagers[0];
    for (const species of SPECIES) {
      const count = (hat: (typeof AVATAR_STYLES.hat)[number]) => blueprint({ ...base, species, outfit: { ...base.outfit, hat } }, designFor(base)).parts.length;
      const bare = count('none');
      for (const hat of AVATAR_STYLES.hat) if (hat !== 'none') expect(count(hat), `${species} ${hat}`).toBeGreaterThan(bare);
    }
  });

  it('pastimes only include what the design has the props for', () => {
    for (const ch of CONTENT.villagers) {
      const d = designFor(ch);
      const p = pastimesFor(ch);
      if (p.includes('fish')) expect(d.prop).toBe('rod');
      if (p.includes('garden')) expect(d.prop).toBe('can');
      if (p.includes('read')) expect(d.propB).toBe('book');
      expect(p.length).toBeGreaterThan(0);
    }
  });
});
