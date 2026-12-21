import { describe, expect, it } from 'vitest';
import { clampToHomeFloor, HOME_DOOR_X, homeCameraFit, homeCameraTarget, homeDoorFront, homeFloorRect, insideHomeFloor, isHomeExitTap, stepInHome } from './home';

const ROOM = { minX: -3, maxX: 2, minZ: -5, maxZ: 0 };
const BIG = { minX: -5, maxX: 4, minZ: -9, maxZ: 0 };

describe('home interior space', () => {
  it('maps the decor cells to a floor rectangle with the door on the front wall', () => {
    const r = homeFloorRect(ROOM);
    expect(r).toEqual({ minX: -3.5, maxX: 2.5, minZ: -5.5, maxZ: 0.5 });
    expect((r.minX + r.maxX) / 2).toBeCloseTo(HOME_DOOR_X);
    expect(insideHomeFloor(ROOM, 0, -2)).toBe(true);
    expect(insideHomeFloor(ROOM, 3, -2)).toBe(false);
    expect(isHomeExitTap(HOME_DOOR_X, 0.3)).toBe(true);
    expect(isHomeExitTap(2, 0.3)).toBe(false);
    expect(isHomeExitTap(HOME_DOOR_X, -2)).toBe(false);
  });

  it('keeps a walker inside the walls', () => {
    const c = clampToHomeFloor(ROOM, 99, -99, 0.35);
    expect(c.x).toBeCloseTo(2.15);
    expect(c.z).toBeCloseTo(-5.15);
    let x = 0;
    let z = -2;
    for (let i = 0; i < 200; i++) {
      const s = stepInHome(ROOM, [], x, z, 0.1, 0.07);
      x = s.x;
      z = s.z;
    }
    expect(x).toBeCloseTo(2.15);
    expect(z).toBeCloseTo(0.15);
    expect(stepInHome(ROOM, [], x, z, 0.1, 0).blocked).toBe(true);
    expect(stepInHome(ROOM, [], 0, -2, 0.1, 0).blocked).toBe(false);
  });

  it('slides around furniture and never ends up inside it', () => {
    const chair = { x: 0, z: -3, r: 0.5 };
    let x = 0.1;
    let z = -1;
    for (let i = 0; i < 80; i++) {
      const s = stepInHome(ROOM, [chair], x, z, 0, -0.06);
      x = s.x;
      z = s.z;
      expect(Math.hypot(x - chair.x, z - chair.z)).toBeGreaterThanOrEqual(chair.r + 0.35 - 1e-6);
    }
    expect(z).toBeLessThan(-3.5);
    // Wedged between furniture and a wall: the wall always wins.
    const corner = stepInHome(ROOM, [{ x: 2, z: -5, r: 0.6 }], 2, -4.2, 0.2, -0.3);
    expect(insideHomeFloor(ROOM, corner.x, corner.z, 0.34)).toBe(true);
  });

  it('frames the room: the camera never pulls back past the fit and stays on the floor', () => {
    expect(homeCameraFit(BIG, 1.6)).toBeGreaterThan(homeCameraFit(ROOM, 1.6));
    expect(homeCameraFit(ROOM, 0.46)).toBeGreaterThan(homeCameraFit(ROOM, 1.6));
    const far = homeCameraFit(ROOM, 0.46);
    const t = homeCameraTarget(ROOM, 2.2, -5, far, 0.46);
    expect(t.x).toBeCloseTo(-0.5);
    const near = homeCameraTarget(BIG, 4, -4, 12, 0.46);
    expect(near.x).toBeGreaterThan(-0.5);
    expect(near.x).toBeLessThanOrEqual(4);
  });

  it('puts the door front south of the plot', () => {
    const d = homeDoorFront({ x: 3, z: 13 });
    expect(d.x).toBe(3);
    expect(d.z).toBeGreaterThan(13);
  });
});
