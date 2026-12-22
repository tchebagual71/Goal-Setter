import { describe, expect, it } from 'vitest';
// Load the world the way the app does (barrel first): the world, progression, avatar and villager modules import
// each other, and only this order initialises them all.
import '../index';
import { CONTENT } from '../../content';
import { DecalBuilder } from '../../core/three/decals';
import { occludes } from '../../core/three/occlusionFade';
import { CAMERA_PITCH, stageFraction, stageShift } from '../camera';
import { getIslandData } from '../gen/island';
import { poolLevel } from './GroundDecals';
import { bakeGroundDecals } from './groundDecals';

describe('occlusion test (landmarks never hide the player)', () => {
  const eye = { x: 0, y: 20, z: 17 };
  const player = { x: 0, y: 0, z: 0 };
  it('a tall landmark between the camera and the player occludes', () => {
    expect(occludes(eye, player, { x: 0, y: 0, z: 2.5, radius: 1.8, height: 6 })).toBe(true);
  });
  it('one behind, beside, or too short to reach the sight line does not', () => {
    expect(occludes(eye, player, { x: 0, y: 0, z: -3, radius: 1.8, height: 6 })).toBe(false);
    expect(occludes(eye, player, { x: 6, y: 0, z: 2.5, radius: 1.8, height: 6 })).toBe(false);
    expect(occludes(eye, player, { x: 0, y: 0, z: 6, radius: 1, height: 1.2 })).toBe(false);
  });
});

describe('ground decals', () => {
  it('pools are off by day and fully on at night', () => {
    expect(poolLevel(0)).toBe(0);
    expect(poolLevel(0.3)).toBe(0);
    expect(poolLevel(1)).toBe(1);
    expect(poolLevel(0.55)).toBeGreaterThan(0);
    expect(poolLevel(0.55)).toBeLessThan(1);
  });
  it('a builder merges every blob into one geometry', () => {
    const b = new DecalBuilder();
    b.add(0, 0, 1, 1, 0, '#000000', 0.3, () => 0).add(4, 2, 2, 1, 0.5, '#000000', 0.3, () => 1, 0.05, true);
    expect(b.count).toBeGreaterThan(0);
    const g = b.build();
    expect(g.index).not.toBeNull();
    expect(g.getAttribute('color').itemSize).toBe(4);
    expect(g.getAttribute('position').count).toBeGreaterThan(20);
  });
  it('every island bakes one small shadow mesh and one pool mesh', () => {
    for (const island of CONTENT.islands) {
      const baked = bakeGroundDecals(getIslandData(island.id), 3);
      expect(baked.shadows.getAttribute('position').count, island.id).toBeGreaterThan(0);
      // The whole decal layer stays a small fraction of a 70–120k triangle scene.
      expect(baked.triangles, island.id).toBeLessThan(5200);
    }
  });
});

describe('celebration staging', () => {
  it('needs no shift when the card ends well above the avatar', () => {
    expect(stageFraction(200, 844)).toBe(0);
    expect(stageFraction(0, 844)).toBe(0);
  });
  it('slides the avatar below a tall card, within a cap', () => {
    const f = stageFraction(420, 844);
    expect(f).toBeGreaterThan(0.1);
    expect(f).toBeLessThanOrEqual(0.3);
    expect(stageFraction(800, 844)).toBe(0.3);
  });
  it('the shift grows with distance and fraction', () => {
    expect(stageShift(30, CAMERA_PITCH, 0.2)).toBeGreaterThan(stageShift(20, CAMERA_PITCH, 0.2));
    expect(stageShift(30, CAMERA_PITCH, 0)).toBe(0);
    expect(stageShift(30, CAMERA_PITCH, 0.2)).toBeGreaterThan(3);
    expect(stageShift(30, CAMERA_PITCH, 0.2)).toBeLessThan(6);
  });
});
