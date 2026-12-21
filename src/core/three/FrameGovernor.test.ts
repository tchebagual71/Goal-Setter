import { describe, expect, it } from 'vitest';
import { framePace, IDLE_AFTER_MS, type FramePaceInput } from './FrameGovernor';

const still: FramePaceInput = { covered: false, celebrating: false, playerMoving: false, cameraMoving: false, traveling: false, idleMs: 0 };

describe('framePace', () => {
  it('runs at full rate right after input and until the idle delay has passed', () => {
    expect(framePace(still)).toBe('full');
    expect(framePace({ ...still, idleMs: IDLE_AFTER_MS - 1 })).toBe('full');
  });

  it('drops to the reduced rate once nothing has happened for the idle delay', () => {
    expect(framePace({ ...still, idleMs: IDLE_AFTER_MS })).toBe('reduced');
    expect(framePace({ ...still, idleMs: 60_000 })).toBe('reduced');
  });

  it('returns to full rate the moment input arrives (idle time back to zero)', () => {
    expect(framePace({ ...still, idleMs: 60_000 })).toBe('reduced');
    expect(framePace({ ...still, idleMs: 0 })).toBe('full');
  });

  it('never slows while the player, the camera or an island trip is in motion, however long ago the last input was', () => {
    for (const moving of ['playerMoving', 'cameraMoving', 'traveling'] as const) {
      expect(framePace({ ...still, idleMs: 60_000, [moving]: true }), moving).toBe('full');
    }
  });

  it('never slows during a celebration, even behind a panel', () => {
    expect(framePace({ ...still, idleMs: 60_000, celebrating: true })).toBe('full');
    expect(framePace({ ...still, covered: true, celebrating: true })).toBe('full');
  });

  it('is reduced behind a modal panel, even while the player scrolls it', () => {
    expect(framePace({ ...still, covered: true, idleMs: 0 })).toBe('reduced');
    expect(framePace({ ...still, covered: true, idleMs: 0, cameraMoving: true })).toBe('reduced');
  });

  it('needs every condition to be quiet before slowing down', () => {
    const quiet: FramePaceInput = { ...still, idleMs: IDLE_AFTER_MS + 1 };
    expect(framePace(quiet)).toBe('reduced');
    expect(framePace({ ...quiet, playerMoving: true })).toBe('full');
    expect(framePace({ ...quiet, cameraMoving: true })).toBe('full');
    expect(framePace({ ...quiet, traveling: true })).toBe('full');
    expect(framePace({ ...quiet, celebrating: true })).toBe('full');
    expect(framePace({ ...quiet, idleMs: IDLE_AFTER_MS - 1 })).toBe('full');
  });
});
