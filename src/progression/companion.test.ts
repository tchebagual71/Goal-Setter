import { describe, expect, it } from 'vitest';
import { COMPANIONS, defaultCompanion, earnedCompanions, followingCompanion, isEarned, migrateCompanionV1, needText, newCompanions, progressOf, sanitizeCompanion, type CompanionState } from './companion';

const st = (p: Partial<CompanionState> = {}): CompanionState => ({ ...defaultCompanion(), ...p });

describe('companion rules', () => {
  it('nobody follows a brand-new player; five finished tasks bring the first sprite', () => {
    expect(earnedCompanions(progressOf(4, st()))).toEqual([]);
    expect(followingCompanion(st(), progressOf(4, st()))).toBeNull();
    expect(earnedCompanions(progressOf(5, st()))).toEqual(['sprig']);
    expect(followingCompanion(st(), progressOf(5, st()))).toBe('sprig');
  });

  it('variants come from the best streak ever and from goals built', () => {
    const s = st({ streakBest: 7, goalsBest: 1 });
    expect(earnedCompanions(progressOf(40, s))).toEqual(['sprig', 'pebble', 'bloom', 'ember']);
    expect(earnedCompanions(progressOf(40, st({ streakBest: 21, goalsBest: 3 })))).toEqual(COMPANIONS.map((c) => c.id));
  });

  it('every variant is earned by real work only (tasks, streak days or goals) and each need is reachable', () => {
    for (const c of COMPANIONS) {
      expect(['tasks', 'streak', 'goals']).toContain(c.need.kind);
      expect(c.need.count).toBeGreaterThan(0);
      expect(isEarned(c, { tasks: 0, streak: 0, goals: 0 })).toBe(false);
    }
  });

  it('follows the chosen one, falls back when the choice is not earned, and rests when asked', () => {
    const p = progressOf(10, st({ streakBest: 3 }));
    expect(followingCompanion(st({ streakBest: 3, active: 'bloom' }), p)).toBe('bloom');
    expect(followingCompanion(st({ streakBest: 3, active: 'comet' }), p)).toBe('sprig');
    expect(followingCompanion(st({ streakBest: 3, active: 'bloom', resting: true }), p)).toBeNull();
  });

  it('introduces each earned variant once', () => {
    const p = progressOf(10, st({ streakBest: 3 }));
    expect(newCompanions(st({ streakBest: 3 }), p)).toEqual(['sprig', 'bloom']);
    expect(newCompanions(st({ streakBest: 3, seen: ['sprig'] }), p)).toEqual(['bloom']);
    expect(newCompanions(st({ streakBest: 3, seen: ['sprig', 'bloom'] }), p)).toEqual([]);
  });

  it('says how far along a variant is, never past its need', () => {
    const ember = COMPANIONS.find((c) => c.id === 'ember')!;
    expect(needText(ember, { tasks: 0, streak: 2, goals: 0 })).toBe('Reach a 7-day streak (2 of 7)');
    expect(needText(ember, { tasks: 0, streak: 30, goals: 0 })).toContain('(7 of 7)');
  });

  it('cleans up stored data', () => {
    expect(sanitizeCompanion(undefined)).toEqual(defaultCompanion());
    expect(sanitizeCompanion({ streakBest: 4.7, goalsBest: -2, active: 'dragon', resting: 'yes', seen: ['sprig', 'sprig', 'x', 3] })).toEqual({ streakBest: 4, goalsBest: 0, active: null, resting: false, seen: ['sprig'] });
  });
});

describe('saves from before the companion', () => {
  it('adds the companion and counts landmarks already built as goals', () => {
    const old = { coins: 12, stars: 40, landmarks: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], home: { tasksBest: 30, wall: 0, floor: 0 } };
    const up = migrateCompanionV1(old) as typeof old & { companion: CompanionState };
    expect(up.coins).toBe(12);
    expect(up.landmarks).toHaveLength(3);
    expect(up.companion).toEqual({ ...defaultCompanion(), goalsBest: 3 });
    // A long-time player meets the task and goal sprites straight away, with nothing to redo.
    expect(earnedCompanions(progressOf(up.home.tasksBest, up.companion))).toEqual(['sprig', 'pebble', 'cloud']);
  });

  it('leaves newer data and junk alone', () => {
    const cur = { companion: st({ streakBest: 9 }) };
    expect(migrateCompanionV1(cur)).toBe(cur);
    expect(migrateCompanionV1(null)).toBeNull();
    expect((migrateCompanionV1({}) as { companion: CompanionState }).companion.goalsBest).toBe(0);
  });
});
