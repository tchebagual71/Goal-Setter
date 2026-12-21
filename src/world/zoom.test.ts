import { beforeEach, describe, expect, it } from 'vitest';
import { applySaveFile, buildSaveFile } from '../core/save';
import { cycleZoom, setZoomLevel, useWorld } from './store';
import {
  DEFAULT_ZOOM_LEVEL,
  lookHeight,
  nextZoomLevel,
  normalizeZoomLevel,
  PinchTracker,
  stepZoomLevel,
  WHEEL_COOLDOWN_MS,
  WheelStepper,
  ZOOM_DISTANCES,
  ZOOM_LEVELS,
  zoomDistance
} from './zoom';

describe('zoom levels', () => {
  it('has three ordered distances with close as the default', () => {
    expect(ZOOM_LEVELS).toEqual([0, 1, 2]);
    expect(DEFAULT_ZOOM_LEVEL).toBe(0);
    expect(ZOOM_DISTANCES[0]).toBeLessThan(ZOOM_DISTANCES[1] * 0.7);
    expect(ZOOM_DISTANCES[1]).toBeLessThan(ZOOM_DISTANCES[2]);
  });
  it('cycles close → medium → far → close', () => {
    expect(nextZoomLevel(0)).toBe(1);
    expect(nextZoomLevel(1)).toBe(2);
    expect(nextZoomLevel(2)).toBe(0);
  });
  it('steps one level and stops at the ends', () => {
    expect(stepZoomLevel(1, -1)).toBe(0);
    expect(stepZoomLevel(0, -1)).toBe(0);
    expect(stepZoomLevel(1, 1)).toBe(2);
    expect(stepZoomLevel(2, 1)).toBe(2);
  });
  it('normalizes junk from old or damaged saves to the default', () => {
    for (const junk of [undefined, null, 3, -1, 1.5, '1', {}, NaN]) expect(normalizeZoomLevel(junk)).toBe(DEFAULT_ZOOM_LEVEL);
    expect(normalizeZoomLevel(2)).toBe(2);
  });
  it('pulls back on portrait, but close stays close', () => {
    const portrait = 360 / 640;
    for (const l of ZOOM_LEVELS) {
      expect(zoomDistance(l, 16 / 9)).toBe(ZOOM_DISTANCES[l]);
      expect(zoomDistance(l, portrait)).toBeGreaterThan(ZOOM_DISTANCES[l]);
    }
    expect(zoomDistance(0, portrait)).toBeLessThan(ZOOM_DISTANCES[0] * 1.12);
    expect(zoomDistance(0, portrait)).toBeLessThan(zoomDistance(1, portrait) * 0.55);
    expect(zoomDistance(1, portrait)).toBeLessThan(zoomDistance(2, portrait));
  });
  it('looks higher up the character the closer the camera is', () => {
    expect(lookHeight(ZOOM_DISTANCES[0])).toBeGreaterThan(lookHeight(ZOOM_DISTANCES[2]));
    expect(lookHeight(1)).toBe(lookHeight(ZOOM_DISTANCES[0]));
    expect(lookHeight(999)).toBe(lookHeight(ZOOM_DISTANCES[2]));
  });
});

describe('zoom in the world store', () => {
  beforeEach(() => setZoomLevel(DEFAULT_ZOOM_LEVEL));

  it('sets and cycles through the store API', () => {
    const st = useWorld.getState();
    expect(st.zoomLevel).toBe(0);
    expect(st.cycleZoom()).toBe(1);
    expect(cycleZoom()).toBe(2);
    expect(useWorld.getState().zoomLevel).toBe(2);
    expect(cycleZoom()).toBe(0);
    st.setZoomLevel(2);
    expect(useWorld.getState().zoomLevel).toBe(2);
    setZoomLevel(7 as unknown as 0);
    expect(useWorld.getState().zoomLevel).toBe(DEFAULT_ZOOM_LEVEL);
  });

  it('round-trips through the save and defaults old saves to close', () => {
    setZoomLevel(2);
    const file = buildSaveFile();
    setZoomLevel(1);
    applySaveFile(file);
    expect(useWorld.getState().zoomLevel).toBe(2);

    const world = file.slices.world.data as Record<string, unknown>;
    delete world.zoomLevel;
    applySaveFile(file);
    expect(useWorld.getState().zoomLevel).toBe(0);

    setZoomLevel(1);
    world.zoomLevel = 'far';
    applySaveFile(file);
    expect(useWorld.getState().zoomLevel).toBe(0);
  });
});

describe('pinch tracker', () => {
  it('a single finger is never a gesture', () => {
    const p = new PinchTracker();
    p.down(1, 100, 100, true);
    expect(p.move(1, 300, 300)).toBe(0);
    expect(p.gesture).toBe(false);
    expect(p.up(1)).toBe(false);
    expect(p.count).toBe(0);
  });

  it('spreading two fingers steps one level closer, once per gesture', () => {
    const p = new PinchTracker();
    p.down(1, 100, 100, true);
    p.down(2, 200, 100);
    expect(p.gesture).toBe(true);
    expect(p.move(2, 210, 100)).toBe(0); // below the threshold
    expect(p.move(2, 260, 100)).toBe(-1);
    expect(p.move(2, 400, 100)).toBe(0); // no second step, however far the fingers go
    expect(p.move(2, 120, 100)).toBe(0); // ...or back
  });

  it('closing two fingers steps one level farther', () => {
    const p = new PinchTracker();
    p.down(1, 100, 100, true);
    p.down(2, 300, 100);
    expect(p.move(1, 180, 100)).toBe(1);
  });

  it('ignores tiny pinches even when the ratio is large', () => {
    const p = new PinchTracker();
    p.down(1, 100, 100, true);
    p.down(2, 110, 100);
    expect(p.move(2, 125, 100)).toBe(0);
  });

  it('taints both fingers until all are up, then is fully reset', () => {
    const p = new PinchTracker();
    p.down(1, 100, 100, true);
    p.down(2, 200, 100);
    expect(p.up(1)).toBe(true);
    expect(p.gesture).toBe(true);
    expect(p.move(2, 500, 100)).toBe(0); // one finger left: no zoom
    expect(p.up(2)).toBe(true);
    expect(p.gesture).toBe(false);
    expect(p.count).toBe(0);
    // The next gesture works again.
    p.down(3, 100, 100, true);
    expect(p.up(3)).toBe(false);
    p.down(4, 100, 100, true);
    p.down(5, 200, 100);
    expect(p.move(5, 300, 100)).toBe(-1);
  });

  it('pointercancel for both fingers (up without a move) leaves nothing stuck', () => {
    const p = new PinchTracker();
    p.down(1, 100, 100, true);
    p.down(2, 200, 100);
    p.up(2);
    p.up(1);
    expect(p.count).toBe(0);
    expect(p.gesture).toBe(false);
    expect(p.up(1)).toBe(false); // duplicate / unknown ids are harmless
    expect(p.move(9, 0, 0)).toBe(0);
  });

  it('drops stale touches when a new primary touch lands (a missed pointerup)', () => {
    const p = new PinchTracker();
    p.down(1, 100, 100, true);
    // pointerup for 1 never arrives; the next lone finger must not look like a pinch.
    p.down(2, 300, 300, true);
    expect(p.count).toBe(1);
    expect(p.gesture).toBe(false);
    expect(p.move(2, 10, 10)).toBe(0);
    expect(p.up(2)).toBe(false);
  });

  it('reset() clears a gesture in progress (blur / hidden tab)', () => {
    const p = new PinchTracker();
    p.down(1, 100, 100, true);
    p.down(2, 200, 100);
    p.reset();
    expect(p.count).toBe(0);
    expect(p.gesture).toBe(false);
    expect(p.move(2, 400, 100)).toBe(0);
  });

  it('a third finger does not restart or break the pinch', () => {
    const p = new PinchTracker();
    p.down(1, 100, 100, true);
    p.down(2, 200, 100);
    p.down(3, 300, 300);
    expect(p.move(2, 400, 100)).toBe(0); // three fingers: not a pinch
    p.up(3);
    expect(p.move(2, 420, 100)).toBe(-1);
    p.up(1);
    p.up(2);
    expect(p.gesture).toBe(false);
  });
});

describe('wheel stepper', () => {
  it('one mouse-wheel notch is one step, in the right direction', () => {
    const w = new WheelStepper();
    expect(w.push(100, 0)).toBe(1);
    expect(w.push(-100, 1000)).toBe(-1);
  });
  it('a smooth trackpad stream steps once per cooldown', () => {
    const w = new WheelStepper();
    let steps = 0;
    for (let t = 0; t < WHEEL_COOLDOWN_MS; t += 16) steps += Math.abs(w.push(12, t));
    expect(steps).toBe(1);
  });
  it('small jitters and direction changes do not step', () => {
    const w = new WheelStepper();
    expect(w.push(15, 0)).toBe(0);
    expect(w.push(-15, 10)).toBe(0);
    expect(w.push(15, 20)).toBe(0);
    expect(w.push(15, 2000)).toBe(0); // old travel is forgotten after a pause
  });
});

import { CAMERA_PITCH, CAMERA_PITCH_CLOSE, pitchForDistance } from './camera';

describe('camera pitch', () => {
  it('is lower up close and the classic angle from medium outward', () => {
    expect(pitchForDistance(10)).toBeCloseTo(CAMERA_PITCH_CLOSE);
    expect(pitchForDistance(26)).toBeCloseTo(CAMERA_PITCH);
    expect(pitchForDistance(40)).toBeCloseTo(CAMERA_PITCH);
    expect(pitchForDistance(20)).toBeGreaterThan(CAMERA_PITCH_CLOSE);
    expect(pitchForDistance(20)).toBeLessThan(CAMERA_PITCH);
  });
});
