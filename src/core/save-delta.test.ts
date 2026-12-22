/** The patch between two snapshots (what the save worker is sent) rebuilds the new snapshot exactly. */
import { describe, expect, it } from 'vitest';
import { compactQuests } from './compact';
import { mulberry32 } from './rng';
import { applyPatch, canonicalJson, diff, type Patch } from './save-delta';

/** What crossing to the worker does to a value. */
const post = <T>(v: T): T => structuredClone(v);
const json = (v: unknown): unknown => JSON.parse(JSON.stringify(v));

/** The worker's side: its own copy of `prev`, patched. */
function roundTrip(prev: unknown, next: unknown): { result: unknown; patch: Patch } {
  const patch = diff(prev, next);
  return { result: applyPatch(post(prev), post(patch)), patch };
}

interface Task {
  id: string;
  title: string;
  done: boolean;
  subtasks: { id: string; done: boolean }[];
}
interface State {
  version: number;
  savedAt: number;
  slices: Record<string, { version: number; data: { tasks: Task[]; counts: Record<string, number>; streak: { current: number }; note?: string } }>;
}

const task = (i: number): Task => ({ id: `t${i}`, title: `Task ${i}`, done: false, subtasks: [{ id: `s${i}`, done: false }] });
const initial = (n: number): State => ({
  version: 1,
  savedAt: 1,
  slices: { quests: { version: 1, data: { tasks: Array.from({ length: n }, (_, i) => task(i)), counts: { home: 0 }, streak: { current: 0 } } } }
});

describe('save delta', () => {
  it('sends nothing when nothing changed', () => {
    const a = initial(50);
    expect(diff(a, a)).toEqual([]);
    // New wrappers around the same data, as buildSaveFile makes on every save.
    const b = { ...a, slices: { quests: { ...a.slices.quests! } } };
    expect(diff(a, b)).toEqual([]);
  });

  it('rebuilds every kind of immutable change', () => {
    const rnd = mulberry32(7);
    let state = initial(40);
    let made = 40;
    for (let step = 0; step < 400; step++) {
      const q = state.slices.quests!.data;
      const tasks = q.tasks;
      const at = Math.floor(rnd() * tasks.length);
      const kind = Math.floor(rnd() * 9);
      let data: typeof q;
      if (kind === 0) data = { ...q, tasks: [...tasks, task(made++)] };
      else if (kind === 1 && tasks.length > 1) data = { ...q, tasks: tasks.filter((_, i) => i !== at) };
      else if (kind === 2) data = { ...q, tasks: tasks.map((t, i) => (i === at ? { ...t, done: !t.done } : t)) };
      else if (kind === 3) data = { ...q, tasks: [...tasks].reverse() };
      else if (kind === 4) data = { ...q, tasks: [task(made++), ...tasks] };
      else if (kind === 5) data = { ...q, counts: { ...q.counts, [`k${Math.floor(rnd() * 5)}`]: step } };
      else if (kind === 6) data = { ...q, streak: { current: step } };
      else if (kind === 7) {
        const { note: _note, ...rest } = q;
        data = rnd() < 0.5 ? { ...rest, note: `n${step}` } : rest;
      } else data = { ...q, tasks: tasks.map((t, i) => (i === at ? { ...t, subtasks: [...t.subtasks, { id: `x${step}`, done: true }] } : t)) };
      const next: State = { ...state, savedAt: step + 2, slices: { ...state.slices, quests: { version: 1, data } } };
      const { result } = roundTrip(state, next);
      expect(canonicalJson(result)).toBe(canonicalJson(next));
      expect(result).toEqual(json(next));
      state = next;
    }
  });

  it('keeps a chain of patches in step with the snapshots (the worker never sees a whole one again)', () => {
    let state = initial(10);
    let mirror: unknown = post(state);
    for (let step = 0; step < 50; step++) {
      const q = state.slices.quests!.data;
      const next: State = {
        ...state,
        savedAt: step,
        slices: { quests: { version: 1, data: { ...q, tasks: [...q.tasks.slice(step % 3), task(100 + step)], counts: { ...q.counts, home: step } } } }
      };
      mirror = applyPatch(mirror, post(diff(state, next)));
      state = next;
    }
    expect(mirror).toEqual(json(state));
  });

  it('handles replaced roots, type changes and slices that come and go', () => {
    for (const [a, b] of [
      [{ a: 1 }, [1, 2]],
      [[1, 2], { a: 1 }],
      [{ a: { b: [1] } }, { a: { b: { c: 1 } } }],
      [{ a: [1, 2, 3] }, { a: [3, 2, 1, 0] }],
      [{ a: 1, b: 2 }, { b: 2 }],
      [{ s: { x: { v: 1 } } }, { s: { x: { v: 1 }, y: { v: 2 } } }],
      [{ a: null }, { a: { b: null } }],
      [[], [{ a: 1 }]],
      [{ list: [{ id: 1 }] }, { list: [] }]
    ] as const) {
      expect(roundTrip(a, b).result).toEqual(b);
    }
  });

  it('is small for one completed task in two years of history', () => {
    const tasks = Array.from({ length: 12_000 }, (_, i) => task(i));
    const before = { slices: { quests: { version: 1, data: { tasks, counts: { home: 1 } } } } };
    const after = { slices: { quests: { version: 1, data: { tasks: tasks.map((t, i) => (i === 6000 ? { ...t, done: true } : t)), counts: { home: 2 } } } } };
    const { patch, result } = roundTrip(before, after);
    expect(result).toEqual(after);
    const sentObjects = patch.flatMap((op) => ('add' in op ? op.add : 'v' in op ? [op.v] : []));
    expect(sentObjects).toHaveLength(2);
    expect(JSON.stringify(sentObjects).length).toBeLessThan(200);
  });

  it('refuses a patch that does not fit the copy', () => {
    const kept = { id: 2 };
    const patch = diff({ list: [{ id: 1 }, kept] }, { list: [kept] });
    expect(() => applyPatch({ list: [] }, post(patch))).toThrow();
    expect(() => applyPatch({ list: 3 }, post(patch))).toThrow();
    expect(() => applyPatch(null, post(diff({ a: { b: 1 } }, { a: { b: 2 } })))).toThrow();
  });

  it('keeps two places apart that started out as one shared object', () => {
    const none = { n: 0 };
    const a = { home: none, work: none };
    const b = { home: { n: 1 }, work: none };
    let mirror: unknown = post(a);
    mirror = applyPatch(mirror, post(diff(a, b)));
    expect(mirror).toEqual({ home: { n: 1 }, work: { n: 0 } });
    // The same for an object that arrives twice in one patch.
    const twice = { ...b, x: none, y: none };
    const later = { ...twice, x: { n: 7 } };
    mirror = applyPatch(mirror, post(diff(b, twice)));
    mirror = applyPatch(mirror, post(diff(twice, later)));
    expect(mirror).toEqual({ home: { n: 1 }, work: { n: 0 }, x: { n: 7 }, y: { n: 0 } });
  });

  it('leaves the copy it started from untouched', () => {
    const a = { s: { list: [1, 2], o: { v: 1 } } };
    const copy = post(a);
    applyPatch(copy, diff(a, { s: { list: [2], o: { v: 2 } } }));
    expect(copy).toEqual(a);
  });

  it('never drops a value it cannot compare by key, or a key with a special name', () => {
    const at = (ms: number) => ({ when: new Date(ms) });
    expect(roundTrip(at(1), at(2)).result).toEqual(at(2));
    const named = (n: number) => JSON.parse(`{"counts":{"__proto__":${n},"constructor":${n}}}`) as { counts: object };
    const { result } = roundTrip(JSON.parse('{"counts":{}}'), named(3));
    expect(JSON.stringify(result)).toBe(JSON.stringify(named(3)));
    expect(JSON.stringify(roundTrip(named(3), named(4)).result)).toBe(JSON.stringify(named(4)));
  });

  it('compaction hands out the same slimmed record every time, so it is not sent again', () => {
    const done = (i: number) => ({ id: `t${i}`, title: `T${i}`, status: 'done', goalId: null });
    const completions = Array.from({ length: 300 }, (_, i) => ({ id: `c${i}`, taskId: `t${i}`, spawnedTaskId: null, spawnedFingerprint: 'x'.repeat(40) }));
    const data = { tasks: completions.map((_, i) => done(i)), goals: [], completions };
    const first = compactQuests(data) as typeof data;
    const second = compactQuests({ ...data }) as typeof data;
    expect(first.completions[0]).not.toHaveProperty('spawnedFingerprint');
    expect(second.completions.every((c, i) => c === first.completions[i])).toBe(true);
    expect(diff({ data: first }, { data: second })).toEqual([]);
  });
});
