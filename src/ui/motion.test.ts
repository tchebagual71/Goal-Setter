/** The pure parts of list motion: FLIP deltas and the swipe gesture's arithmetic. */
import { describe, expect, it } from 'vitest';
import { flipDeltas, SWIPE_COMMIT_MAX_PX, SWIPE_SLOP, swipeAction, swipeIntent, swipeOffset, swipeThreshold } from './motion';
import { dropIndex, edgeScroll } from './reorder';
import { suggestCategory } from './suggest';

describe('flipDeltas', () => {
  it('reports how far each surviving row moved, and which rows are new', () => {
    const before = new Map([
      ['a', 0],
      ['b', 80],
      ['c', 160]
    ]);
    // b was checked off: c closes the gap, d arrives
    const after = new Map([
      ['a', 0],
      ['c', 80],
      ['d', 160]
    ]);
    const { moved, entered } = flipDeltas(before, after);
    expect([...moved]).toEqual([['c', 80]]);
    expect(entered).toEqual(['d']);
  });
  it('ignores sub-pixel shifts', () => {
    expect(flipDeltas(new Map([['a', 10]]), new Map([['a', 10.4]])).moved.size).toBe(0);
  });
});

describe('swipe', () => {
  it('waits inside the slop, then decides once: sideways is a swipe, vertical is a scroll', () => {
    expect(swipeIntent(SWIPE_SLOP - 1, 2)).toBe('pending');
    expect(swipeIntent(SWIPE_SLOP + 4, 3)).toBe('swipe');
    expect(swipeIntent(-(SWIPE_SLOP + 4), 3)).toBe('swipe');
    expect(swipeIntent(4, SWIPE_SLOP + 2)).toBe('scroll');
    // a diagonal is a scroll: sideways has to clearly win
    expect(swipeIntent(20, 18)).toBe('scroll');
  });
  it('commits past a third of the row, within sensible bounds', () => {
    expect(swipeThreshold(320)).toBeCloseTo(108.8);
    expect(swipeThreshold(100)).toBe(72);
    expect(swipeThreshold(1200)).toBe(SWIPE_COMMIT_MAX_PX);
    expect(swipeAction(110, 320)).toBe('done');
    expect(swipeAction(-110, 320)).toBe('later');
    expect(swipeAction(100, 320)).toBeNull();
    expect(swipeAction(-100, 320)).toBeNull();
  });
  it('follows the finger up to the threshold and resists after it', () => {
    expect(swipeOffset(50, 320)).toBe(50);
    expect(swipeOffset(-50, 320)).toBe(-50);
    const past = swipeOffset(208.8, 320);
    expect(past).toBeCloseTo(108.8 + 35);
    expect(Math.abs(swipeOffset(-5000, 320))).toBeLessThanOrEqual(320 * 0.8);
  });
});

describe('suggestCategory', () => {
  it('reads a plain hint from the title', () => {
    expect(suggestCategory('Buy oat milk')).toBe('errands');
    expect(suggestCategory('Book the dentist')).toBe('health');
    expect(suggestCategory('Send invoice to Priya')).toBe('work');
    expect(suggestCategory('Do the laundry')).toBe('home');
    expect(suggestCategory('Read 10 pages')).toBe('learning');
    expect(suggestCategory('Sketch the harbour')).toBe('creative');
  });
  it('says nothing when unsure: too short, no hint, or two readings', () => {
    expect(suggestCategory('')).toBeNull();
    expect(suggestCategory('ab')).toBeNull();
    expect(suggestCategory('Something vague')).toBeNull();
    // "call" (social) and "dentist" (health)
    expect(suggestCategory('Call the dentist')).toBeNull();
  });
  it('matches whole words only', () => {
    expect(suggestCategory('Runway lights')).toBeNull();
    expect(suggestCategory('Breadboard')).toBeNull();
  });
});

describe('drag to reorder', () => {
  const mids = [50, 150, 250, 350];
  it('lands where the middle of the dragged row has passed the middle of its neighbours', () => {
    expect(dropIndex(mids, 1, 150)).toBe(1);
    expect(dropIndex(mids, 1, 249)).toBe(1);
    expect(dropIndex(mids, 1, 251)).toBe(2);
    expect(dropIndex(mids, 1, 9999)).toBe(3);
    expect(dropIndex(mids, 3, -10)).toBe(0);
    expect(dropIndex(mids, 3, 149)).toBe(1);
  });
  it('scrolls only near the edges, faster the closer it is', () => {
    expect(edgeScroll(300, 0, 600)).toBe(0);
    expect(edgeScroll(40, 0, 600)).toBeLessThan(0);
    expect(edgeScroll(0, 0, 600)).toBeLessThan(edgeScroll(40, 0, 600));
    expect(edgeScroll(590, 0, 600)).toBeGreaterThan(0);
  });
});
