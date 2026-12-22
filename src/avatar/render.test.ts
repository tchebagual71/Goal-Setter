import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../content', async () => {
  const f = await import('./test-fixtures');
  const { getWearableModel } = await import('../content/items');
  return { getItem: (id: string) => f.FIXTURE_ITEMS[id], getWearableModel };
});
import { toonMaterial } from '../core/three/toon';
import { AVATAR_STYLES, type OutfitPattern } from '../core/types';
import { animDuration, blendPose, blinkAmount, POSE_KEYS, REST_POSE, targetPose, type Pose } from './anim';
import {
  ACCESSORY_BUILDERS,
  accessoryParts,
  BOTTOM_BUILDERS,
  bottomParts,
  expandParts,
  HAIR_BUILDERS,
  hairParts,
  HAT_BUILDERS,
  HAT_HAIR_MODE,
  hatHairMode,
  hatParts,
  SHOE_BUILDERS,
  shoeParts,
  STYLE_TABLES,
  TOP_BUILDERS,
  topParts
} from './parts';
import { __resetPatternCacheForTests, drawPattern, OUTFIT_PATTERNS, patternKey, patternMaterial, patternTexture, type PatternCtx } from './patterns';
import { HAT_ICONS, OUTFIT_ICON_TABLES } from './OutfitIcon';
import { DEFAULT_LOOK, EMPTY_OUTFIT, HAIR_LABELS } from './looks';
import { EYES, MOUTH } from './face';
import { eyesFor, mouthFor } from './Avatar';
import { EMOTES, motionOf } from './emotes';
import { hairParts as hairFor } from './hair';
import { AvatarRig, hairModeFor } from './rig';
import { outfitVisual } from './wear';
import { LOOK_OPTIONS } from '../core/types';

const sig = (parts: { geo: { uuid: string }; pos?: number[] }[]) => parts.map((p) => `${p.geo.uuid}@${(p.pos ?? []).join(',')}`).join('|');

describe('style coverage', () => {
  it('every AVATAR_STYLES key has a builder in each table (and nothing extra)', () => {
    for (const slot of Object.keys(AVATAR_STYLES) as (keyof typeof AVATAR_STYLES)[]) {
      expect(Object.keys(STYLE_TABLES[slot]).sort()).toEqual([...AVATAR_STYLES[slot]].sort());
    }
    expect(Object.keys(HAT_HAIR_MODE).sort()).toEqual([...AVATAR_STYLES.hat].sort());
    expect(Object.keys(HAIR_LABELS).sort()).toEqual([...AVATAR_STYLES.hair].sort());
  });

  it('every outfit style has an icon drawing', () => {
    for (const slot of ['hat', 'top', 'bottom', 'shoes', 'accessory'] as const) {
      expect(Object.keys(OUTFIT_ICON_TABLES[slot]).sort()).toEqual([...AVATAR_STYLES[slot]].sort());
    }
    expect(HAT_ICONS.none).toBeTypeOf('function');
  });

  it('builders produce parts and each style is geometrically distinct', () => {
    const tables = [HAIR_BUILDERS, HAT_BUILDERS, TOP_BUILDERS, BOTTOM_BUILDERS, SHOE_BUILDERS, ACCESSORY_BUILDERS] as const;
    for (const table of tables) {
      const seen = new Set<string>();
      for (const [style, build] of Object.entries(table)) {
        const parts = build();
        if (style === 'bald' || (style === 'none' && (table === HAT_BUILDERS || table === ACCESSORY_BUILDERS))) {
          expect(parts).toEqual([]);
          continue;
        }
        expect(parts.length, style).toBeGreaterThan(0);
        const s = sig(parts);
        expect(seen.has(s), `${style} duplicates another style`).toBe(false);
        seen.add(s);
      }
    }
  });

  it('unknown styles fall back gracefully', () => {
    expect(hairParts('mohawk')).toBe(HAIR_BUILDERS.bob());
    expect(hatParts('sombrero')).toEqual([]);
    expect(topParts('tuxedo')).toBe(TOP_BUILDERS.tee());
    expect(bottomParts('kilt')).toBe(BOTTOM_BUILDERS.shorts());
    expect(shoeParts('skates')).toBe(SHOE_BUILDERS.sneakers());
    expect(shoeParts(null).length).toBeGreaterThan(0);
    expect(accessoryParts('jetpack')).toEqual([]);
    expect(hatHairMode('sombrero')).toBe('show');
    expect(hatHairMode('hood')).toBe('hide');
    expect(hatHairMode('beanie')).toBe('flatten');
  });

  it('symmetric parts mirror across x and swap L/R anchors', () => {
    const out = expandParts(topParts('tee'), 'torso');
    const left = out.filter((p) => p.anchor === 'armL');
    const right = out.filter((p) => p.anchor === 'armR');
    expect(left.length).toBeGreaterThan(0);
    expect(right.length).toBe(left.length);
    const bow = expandParts(hatParts('catEars'), 'head').filter((p) => p.mat === 'main' && p.pos[1] > 0.25);
    expect(bow[0].pos[0]).toBeCloseTo(-bow[1].pos[0]);
    expect(bow[0].rot[2]).toBeCloseTo(-bow[1].rot[2]);
  });
});

function fakeCtx(): PatternCtx & { calls: string[] } {
  const calls: string[] = [];
  const rec = (name: string) => () => {
    calls.push(name);
  };
  return {
    calls,
    fillStyle: '#000',
    fillRect: rec('fillRect'),
    beginPath: rec('beginPath'),
    arc: rec('arc'),
    fill: rec('fill'),
    moveTo: rec('moveTo'),
    lineTo: rec('lineTo'),
    closePath: rec('closePath'),
    bezierCurveTo: rec('bezierCurveTo'),
    save: rec('save'),
    restore: rec('restore'),
    translate: rec('translate'),
    rotate: rec('rotate')
  };
}

describe('pattern materials', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    __resetPatternCacheForTests();
  });

  it('keys are stable and case-insensitive', () => {
    expect(patternKey('dots', '#AABBCC', '#ffffff')).toBe(patternKey('dots', '#aabbcc', '#FFFFFF'));
    expect(patternKey('dots', '#aabbcc', '#ffffff')).not.toBe(patternKey('stars', '#aabbcc', '#ffffff'));
    expect(patternKey('dots', '#aabbcc', '#ffffff', true)).not.toBe(patternKey('dots', '#aabbcc', '#ffffff'));
  });

  it('plain uses the shared toon material', () => {
    expect(patternMaterial('plain', '#123456', '#ffffff')).toBe(toonMaterial('#123456'));
  });

  it('falls back to a plain toon material without canvas 2D', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(patternTexture('stripes', '#112233', '#ffffff')).toBeNull();
    expect(patternMaterial('stripes', '#112233', '#ffffff')).toBe(toonMaterial('#112233'));
  });

  it('caches textures and materials per pattern+colors', () => {
    const ctx = fakeCtx();
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const a = patternMaterial('hearts', '#f7a8c4', '#ffffff');
    const b = patternMaterial('hearts', '#F7A8C4', '#FFFFFF');
    const c = patternMaterial('hearts', '#f7a8c4', '#000000');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a.map).not.toBeNull();
    expect(a).not.toBe(toonMaterial('#f7a8c4'));
    expect(spy).toHaveBeenCalledTimes(2);
    expect(patternMaterial('hearts', '#f7a8c4', '#ffffff', true)).not.toBe(a);
  });

  it('draws every pattern without throwing', () => {
    for (const p of OUTFIT_PATTERNS as OutfitPattern[]) {
      const ctx = fakeCtx();
      drawPattern(ctx, p, '#ffffff', '#000000', 64);
      expect(ctx.calls[0]).toBe('fillRect');
      if (p !== 'plain') expect(ctx.calls.length).toBeGreaterThan(1);
    }
  });
});

describe('animation math', () => {
  const ctx = (over: Partial<{ time: number; animTime: number; phase: number; intensity: number; reduced: boolean }> = {}) => ({
    time: 1,
    animTime: 0.4,
    phase: 1,
    intensity: 1,
    reduced: false,
    ...over
  });

  it('one-shots have finite durations, loops are infinite', () => {
    expect(animDuration('cheer')).toBeCloseTo(1.2);
    expect(animDuration('cheer', 2)).toBeGreaterThan(animDuration('cheer'));
    expect(animDuration('wave')).toBeGreaterThan(1);
    expect(animDuration('walk')).toBe(Infinity);
  });

  it('cheer jumps with arms up; reduced motion jumps lower and never spins', () => {
    const p = targetPose('cheer', ctx(), { ...REST_POSE });
    expect(p.rootY).toBeGreaterThan(0.1);
    expect(p.armLZ).toBeGreaterThan(2);
    expect(p.armRZ).toBeLessThan(-2);
    const r = targetPose('cheer', ctx({ reduced: true, intensity: 2, animTime: 0.8 }), { ...REST_POSE });
    const big = targetPose('cheer', ctx({ intensity: 2, animTime: 0.8 }), { ...REST_POSE });
    expect(r.rootYaw).toBe(0);
    expect(big.rootYaw).toBeGreaterThan(0);
    expect(targetPose('cheer', ctx({ reduced: true }), { ...REST_POSE }).rootY).toBeLessThan(p.rootY);
  });

  it('walk swings legs opposite; run leans more; sit drops the hips', () => {
    const w = targetPose('walk', ctx({ phase: Math.PI / 2 }), { ...REST_POSE });
    expect(Math.sign(w.legLX)).toBe(-Math.sign(w.legRX));
    expect(Math.abs(w.legLX)).toBeGreaterThan(0.3);
    const r = targetPose('run', ctx({ phase: Math.PI / 2 }), { ...REST_POSE });
    expect(r.lean).toBeGreaterThan(w.lean);
    expect(targetPose('sit', ctx(), { ...REST_POSE }).sit).toBe(1);
    expect(targetPose('wave', ctx(), { ...REST_POSE }).armRZ).toBeLessThan(-1.5);
    expect(targetPose('talk', ctx({ animTime: 0.1 }), { ...REST_POSE }).mouth).toBeGreaterThan(0.5);
  });

  it('every emote moves the body, stays finite and settles back before it ends', () => {
    for (const { kind } of EMOTES) {
      const dur = animDuration(motionOf(kind));
      const still = targetPose('idle', ctx(), { ...REST_POSE });
      let most = 0;
      for (let t = 0; t <= Math.min(dur, 5); t += 0.1) {
        const p = targetPose(motionOf(kind), ctx({ animTime: t }), { ...REST_POSE });
        expect(Object.values(p).every(Number.isFinite), kind).toBe(true);
        most = Math.max(most, ...POSE_KEYS.map((k) => Math.abs(p[k] - still[k])));
      }
      expect(most, kind).toBeGreaterThan(0.4);
      if (dur === Infinity || kind === 'cheer') continue;
      const end = targetPose(motionOf(kind), ctx({ animTime: dur }), { ...REST_POSE });
      for (const k of POSE_KEYS) expect(Math.abs(end[k] - still[k]), `${kind} ${k}`).toBeLessThan(0.05);
    }
  });

  it('blending converges smoothly and unwinds spins', () => {
    const cur: Pose = { ...REST_POSE };
    const target: Pose = { ...REST_POSE, armLZ: 2.5 };
    blendPose(cur, target, 1 / 60, false);
    expect(cur.armLZ).toBeGreaterThan(REST_POSE.armLZ);
    expect(cur.armLZ).toBeLessThan(2.5);
    for (let i = 0; i < 120; i++) blendPose(cur, target, 1 / 60, false);
    expect(cur.armLZ).toBeCloseTo(2.5, 2);
    const spun: Pose = { ...REST_POSE, rootYaw: Math.PI * 2 - 0.05 };
    blendPose(spun, REST_POSE, 1 / 60, false);
    expect(Math.abs(spun.rootYaw)).toBeLessThan(0.1);
  });

  it('blink curve closes then reopens', () => {
    expect(blinkAmount(-1)).toBe(0);
    expect(blinkAmount(0.08)).toBeGreaterThan(0.9);
    expect(blinkAmount(0.5)).toBe(0);
  });
});

describe('rig', () => {
  const dressed = { ...EMPTY_OUTFIT, hat: 'outfit_hat_beanie', top: 'outfit_top_tee', bottom: 'outfit_bottom_shorts', shoes: 'outfit_shoes_sneakers', neck: 'outfit_acc_scarf', glasses: 'outfit_acc_glasses', back: 'outfit_acc_pack' };

  it('merges a fully dressed character into a few draws within budget', () => {
    const rig = new AvatarRig();
    rig.dress(DEFAULT_LOOK, dressed);
    const s = rig.stats();
    // One solid mesh, the face, clear lenses; patterns need a canvas, which jsdom lacks.
    expect(s.calls).toBeLessThanOrEqual(3);
    expect(s.triangles).toBeGreaterThan(3000);
    expect(s.triangles).toBeLessThan(11500);
    rig.dispose();
  });

  it('every look option and hair style builds finite geometry with normalized weights', () => {
    const rig = new AvatarRig();
    const looks = [...AVATAR_STYLES.hair.map((hairStyle) => ({ ...DEFAULT_LOOK, hairStyle })), ...Object.entries(LOOK_OPTIONS).flatMap(([k, vs]) => vs.map((v) => ({ ...DEFAULT_LOOK, [k]: v })))];
    for (const look of looks) {
      rig.dress(look, dressed);
      rig.root.traverse((o) => {
        const g = (o as import('three').SkinnedMesh).geometry;
        if (!g) return;
        const p = g.getAttribute('position').array;
        const w = g.getAttribute('skinWeight').array;
        const label = `${look.hairStyle} ${look.build} ${look.faceShape}`;
        expect(p.every(Number.isFinite), label).toBe(true);
        for (let i = 0; i < w.length; i += 4) if (Math.abs(w[i] + w[i + 1] + w[i + 2] + w[i + 3] - 1) > 1e-3) throw new Error(`weights: ${label}`);
      });
      expect(rig.stats().triangles, look.hairStyle).toBeLessThan(17000);
    }
    rig.dispose();
  }, 60_000);

  it('taller looks raise the head; feet stay on the ground when the hips shift', () => {
    const rig = new AvatarRig();
    rig.dress({ ...DEFAULT_LOOK, height: 'short' }, EMPTY_OUTFIT);
    const low = rig.headY;
    rig.dress({ ...DEFAULT_LOOK, height: 'tall' }, EMPTY_OUTFIT);
    expect(rig.headY).toBeGreaterThan(low + 0.05);
    rig.applyPose({ ...REST_POSE, sway: 0.02 }, 0, 1 / 60);
    expect(rig.bones.pelvis.position.x).toBeCloseTo(0.02);
    expect(rig.bones.legL.rotation.z).not.toBe(REST_POSE.legSpread);
    rig.dispose();
  });

  it('hats decide what happens to the hair', () => {
    expect(hairModeFor(null)).toBe('free');
    expect(hairModeFor(outfitVisual('hat', 'outfit_hat_beanie'))).toBe('flatten');
    expect(hairFor('bun', 'hide')).toEqual([]);
    // A hood never uncovers someone who is covered.
    expect(hairFor('hijab', 'hide').length).toBeGreaterThan(0);
    expect(hairFor('bun', 'flatten').length).toBeLessThan(hairFor('bun', 'free').length);
    expect(hairFor('pigtails', 'flatten').some((p) => !p.top)).toBe(true);
  });

  it('picks the drawn expression', () => {
    expect(eyesFor({ squint: 0 }, 0)).toBe(EYES.open);
    expect(eyesFor({ squint: 0 }, 0.4)).toBe(EYES.half);
    expect(eyesFor({ squint: 0 }, 1)).toBe(EYES.closed);
    expect(eyesFor({ squint: 1 }, 1)).toBe(EYES.happy);
    expect(mouthFor({ mouth: 0.1 }, true)).toBe(MOUTH.rest);
    expect(mouthFor({ mouth: 0.5 }, true)).toBe(MOUTH.talk);
    expect(mouthFor({ mouth: 0.9 }, false)).toBe(MOUTH.wide);
  });
});
