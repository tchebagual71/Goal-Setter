import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../progression', () => ({
  isIslandUnlocked: (id: string) => id === 'sprout-cove' || id === 'blossom-key',
  hasTool: (k: string) => k === 'net',
  useProgress: { getState: () => ({ landmarks: [], home: { tasksBest: 0, wall: 0, floor: 0 } }), subscribe: () => () => undefined },
  isHomeBuilt: () => false,
  homeStage: () => 0,
  homeRoomLevel: () => 0,
  homeRoomArea: () => ({ minX: -3, maxX: 2, minZ: -5, maxZ: 0 }),
  homeProgressText: () => 'Home: 0 of 2 tasks to the next stage',
  landmarkPosition: () => null
}));
vi.mock('../villagers', () => ({
  startTalk: vi.fn(),
  useVillagers: { getState: () => ({ talkingTo: null }) }
}));

import { bus } from '../core/events';
import { setFrozenTime } from '../core/time';
import { ISLAND_IDS } from '../core/types';
import { useUI } from '../core/ui-store';
import { cameraOffset, clampZoom, facingFor, inputToWorld, turnToward, ZOOM_MAX, ZOOM_MIN, zoomFromPinch, zoomFromWheel } from './camera';
import { insideObstacle, ObstacleIndex, registerObstacle, resolveCircle, stepMovement, unregisterObstacle } from './collision';
import { getIslandData } from './gen/island';
import { groundWalkable } from './gen/shape';
import { getIslandLayout, heightAt, isWalkable } from './index';
import { lightingAt } from './lighting';
import { nextSpots } from './spots';
import { ensureSpots, initWorld, interactWith, playerRuntime, setNearby, travelTo, updateNearby, useWorld, walkTo, worldRuntime } from './store';

describe('collision helpers', () => {
  it('pushes a circle out of an obstacle', () => {
    const r = resolveCircle(0.2, 0, 0.35, [{ x: 0, z: 0, r: 1 }]);
    expect(r.hit).toBe(true);
    expect(Math.hypot(r.x, r.z)).toBeCloseTo(1.35, 5);
  });
  it('leaves free circles alone', () => {
    expect(resolveCircle(5, 5, 0.35, [{ x: 0, z: 0, r: 1 }])).toEqual({ x: 5, z: 5, hit: false });
  });
  it('spatial index returns nearby obstacles only', () => {
    const idx = new ObstacleIndex(4);
    const a = { x: 0, z: 0, r: 1 };
    const b = { x: 30, z: 30, r: 1 };
    idx.add(a);
    idx.add(b);
    expect(idx.query(1, 1, 1)).toContain(a);
    expect(idx.query(1, 1, 1)).not.toContain(b);
  });
  it('slides along obstacles instead of stopping dead', () => {
    const d = getIslandData('sprout-cove');
    const p = d.layout.plaza;
    // Walk diagonally into the plaza feature: should still make progress.
    const start = { x: p.x - 2, z: p.z - 0.2 };
    let x = start.x;
    let z = start.z;
    for (let i = 0; i < 60; i++) {
      const r = stepMovement(d, d.obstacles, x, z, 0.08, 0.0);
      x = r.x;
      z = r.z;
    }
    expect(x).toBeGreaterThan(p.x);
    for (const o of d.obstacles) expect(Math.hypot(x - o.x, z - o.z)).toBeGreaterThanOrEqual(o.r + 0.34);
  });
  it('never walks into the sea', () => {
    for (const id of ISLAND_IDS) {
      const d = getIslandData(id);
      let x = d.layout.plaza.x;
      let z = d.layout.plaza.z;
      for (let i = 0; i < 600; i++) {
        const r = stepMovement(d, d.obstacles, x, z, 0.0, -0.15);
        x = r.x;
        z = r.z;
      }
      expect(groundWalkable(d, x, z)).toBe(true);
      expect(heightAt(id, x, z)).toBeGreaterThan(0.15);
    }
  });
  it('registered obstacles block walkability and can be removed', () => {
    const slot = getIslandLayout('sprout-cove').landmarkSlots[0];
    expect(isWalkable('sprout-cove', slot.x, slot.z)).toBe(true);
    registerObstacle('test-lm', 'sprout-cove', slot.x, slot.z, 1.5);
    expect(isWalkable('sprout-cove', slot.x, slot.z)).toBe(false);
    expect(insideObstacle('sprout-cove', slot.x + 1, slot.z)).toBe(true);
    unregisterObstacle('test-lm');
    expect(isWalkable('sprout-cove', slot.x, slot.z)).toBe(true);
  });
  it('water and far points are not walkable', () => {
    expect(isWalkable('sprout-cove', 60, 60)).toBe(false);
    expect(heightAt('sprout-cove', 60, 0)).toBeLessThan(0);
  });
});

describe('tool spots', () => {
  it('are deterministic per island and day, and vary by day', () => {
    const a = nextSpots('sprout-cove', '2026-03-01');
    expect(nextSpots('sprout-cove', '2026-03-01')).toEqual(a);
    const days = ['2026-03-02', '2026-03-03', '2026-03-04'].map((d) => JSON.stringify(nextSpots('sprout-cove', d)));
    expect(new Set([JSON.stringify(a), ...days]).size).toBeGreaterThan(1);
  });
  it('are valid on every island over many days', () => {
    for (const id of ISLAND_IDS) {
      const d = getIslandData(id);
      for (let day = 1; day <= 20; day++) {
        const spots = nextSpots(id, `2026-05-${String(day).padStart(2, '0')}`);
        expect(spots.length).toBeGreaterThanOrEqual(2);
        expect(spots.length).toBeLessThanOrEqual(4);
        for (const s of spots) {
          expect(groundWalkable(d, s.stand.x, s.stand.z)).toBe(true);
          expect(isWalkable(id, s.stand.x, s.stand.z)).toBe(true);
          if (s.kind === 'fish') expect(heightAt(id, s.x, s.z)).toBeLessThan(0);
          else expect(groundWalkable(d, s.x, s.z)).toBe(true);
          expect(s.id.startsWith(`${id}:`)).toBe(true);
        }
        expect(new Set(spots.map((s) => s.id)).size).toBe(spots.length);
      }
    }
  });
});

describe('camera math', () => {
  it('keeps a ~50° pitch and never rotates', () => {
    const o = cameraOffset(20);
    expect(o.x).toBe(0);
    expect((Math.atan2(o.y, o.z) * 180) / Math.PI).toBeCloseTo(50, 5);
    expect(Math.hypot(o.y, o.z)).toBeCloseTo(20, 5);
  });
  it('clamps zoom', () => {
    expect(clampZoom(1)).toBe(ZOOM_MIN);
    expect(clampZoom(999)).toBe(ZOOM_MAX);
    expect(zoomFromWheel(25, 100)).toBeGreaterThan(25);
    expect(zoomFromPinch(25, 2)).toBeLessThan(25);
  });
  it('maps screen input to world directions and facing', () => {
    expect(inputToWorld(0, 1)).toEqual({ x: 0, z: -1 });
    expect(facingFor(0, 1)).toBeCloseTo(0);
    expect(facingFor(1, 0)).toBeCloseTo(Math.PI / 2);
    expect(turnToward(3, -3, 0.1)).toBeGreaterThan(3); // short way around through PI
    expect(turnToward(0, 0.05, 0.1)).toBe(0.05);
  });
});

describe('lighting', () => {
  it('is dark at night and bright at noon', () => {
    expect(lightingAt(1).night).toBeCloseTo(1);
    expect(lightingAt(12).night).toBe(0);
    expect(lightingAt(12).sunIntensity).toBeGreaterThan(lightingAt(1).sunIntensity);
    expect(lightingAt(19).night).toBeGreaterThan(0.3);
    for (let h = 0; h < 24; h += 0.5) {
      const l = lightingAt(h);
      expect(l.sky).toMatch(/^#[0-9a-f]{6}$/);
      expect(Math.hypot(...l.sunDir)).toBeCloseTo(1, 5);
    }
  });
});

describe('world store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setFrozenTime(new Date(2026, 5, 10, 12, 0).getTime());
    useWorld.setState({ currentIsland: 'sprout-cove', spots: {}, spotsDay: '', traveling: false, travelPhase: 'idle', travelTarget: null, nearby: null });
    useUI.setState({ panel: null, decorating: false, toasts: [] });
  });

  it('initWorld is idempotent and places the player at spawn', () => {
    initWorld();
    initWorld();
    const s = getIslandLayout('sprout-cove').playerSpawn;
    expect(playerRuntime.x).toBeCloseTo(s.x);
    expect(playerRuntime.z).toBeCloseTo(s.z);
  });

  it('ensureSpots seeds today and resets on day change', () => {
    ensureSpots('sprout-cove');
    const st = useWorld.getState();
    expect(st.spotsDay).toBe('2026-06-10');
    expect(st.spots['sprout-cove']).toEqual(nextSpots('sprout-cove', '2026-06-10'));
    initWorld();
    bus.emit('day:changed', { dayKey: '2026-06-11' });
    expect(useWorld.getState().spots['sprout-cove']).toEqual(nextSpots('sprout-cove', '2026-06-11'));
  });

  it('travels only to unlocked islands and runs the transition', () => {
    const seen: string[] = [];
    const off = bus.on('world:islandChanged', (e) => seen.push(e.to));
    expect(travelTo('pebble-shoals')).toBe(false);
    expect(travelTo('sprout-cove')).toBe(false);
    expect(travelTo('blossom-key')).toBe(true);
    expect(useWorld.getState().traveling).toBe(true);
    expect(travelTo('blossom-key')).toBe(false);
    vi.advanceTimersByTime(800);
    expect(useWorld.getState().currentIsland).toBe('blossom-key');
    expect(seen).toEqual(['blossom-key']);
    const spawn = getIslandLayout('blossom-key').playerSpawn;
    expect(playerRuntime.x).toBeCloseTo(spawn.x);
    vi.advanceTimersByTime(1200);
    expect(useWorld.getState().traveling).toBe(false);
    expect(useWorld.getState().travelPhase).toBe('idle');
    off();
  });

  it('nearby picks the closest target and expires stale offers', () => {
    const d = getIslandData('sprout-cove');
    playerRuntime.x = d.shopFront.x + 0.5;
    playerRuntime.z = d.shopFront.z;
    expect(updateNearby()).toEqual({ kind: 'shop' });
    setNearby({ kind: 'villager', id: 'v_test' }, 0.01);
    expect(updateNearby()).toEqual({ kind: 'villager', id: 'v_test' });
    setNearby(null, 0);
    expect(updateNearby()).toEqual({ kind: 'shop' });
    playerRuntime.x = 999;
    expect(updateNearby()).toBeNull();
  });

  it('interacting with the shop and dock opens panels', () => {
    interactWith({ kind: 'shop' });
    expect(useUI.getState().panel).toBe('shop');
    useUI.getState().closeAll();
    interactWith({ kind: 'dock' });
    expect(useUI.getState().panel).toBe('travel');
  });

  it('tool spots need the right tool', () => {
    ensureSpots('sprout-cove');
    const used: string[] = [];
    const off = bus.on('world:spotUsed', (e) => used.push(e.kind));
    const spots = useWorld.getState().spots['sprout-cove'] ?? [];
    for (const s of spots) interactWith({ kind: 'spot', spotId: s.id, spotKind: s.kind });
    const bugs = spots.filter((s) => s.kind === 'bug').length;
    expect(used.length).toBe(bugs);
    expect(useWorld.getState().spots['sprout-cove']?.length).toBe(spots.length - bugs);
    if (spots.length > bugs) expect(useUI.getState().toasts.some((t) => t.text.includes('find it in the shop'))).toBe(true);
    off();
  });

  it('walkTo fires onArrive immediately when already there', () => {
    let arrived = false;
    walkTo(playerRuntime.x + 0.1, playerRuntime.z, () => (arrived = true));
    expect(arrived).toBe(true);
    walkTo(playerRuntime.x + 5, playerRuntime.z);
    expect(worldRuntime.moveTarget).not.toBeNull();
  });
});
