/**
 * What changed between two snapshots of a save, by identity. OWNER: src/core. Used by save.ts and save-writer.ts.
 *
 * The stores are immutable: a change makes a new object and leaves everything it did not touch as it was. So two
 * snapshots share almost all of their objects, and "which parts are new" can be answered by comparing references,
 * without reading the data. The patch carries only the new parts; the save worker applies it to its own copy of the
 * previous snapshot and writes the result. For two years of history that is a few hundred bytes instead of 4 MB.
 *
 * `applyPatch(clone(prev), diff(prev, next))` is deep-equal to `next` whenever every object reachable from both
 * snapshots holds the same data in both (that is: nothing was changed in place). save.ts checks exactly that
 * equality on every write in test mode and in development, see `VERIFY_PATCHES` there.
 *
 * Objects are compared key by key, recursively. Arrays are not entered: each element of the new array is either
 * an element of the old one (sent as its old index) or new (sent whole). A removed, added, moved or replaced task is
 * therefore one small entry, whatever the length of the list.
 */
export type Path = (string | number)[];

export type Op =
  /** Put `v` at `p`. */
  | { p: Path; v: unknown }
  /** Remove the key at `p`. */
  | { p: Path; del: true }
  /** The array at `p` becomes: for each `from[i]`, the old element at that index, or (for -1) the next one of `add`. */
  | { p: Path; from: Int32Array; add: unknown[] };

export type Patch = Op[];

type Obj = Record<string, unknown>;
const isObject = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
/** Compared key by key. Anything else (a Date, a Map: not allowed in a save, but never silently dropped) is sent whole. */
const isPlain = (x: unknown): x is Obj => {
  if (!isObject(x)) return false;
  const proto: unknown = Object.getPrototypeOf(x);
  return proto === Object.prototype || proto === null;
};

function diffArray(prev: unknown[], next: unknown[], path: Path, ops: Patch): void {
  const from = new Int32Array(next.length);
  const add: unknown[] = [];
  let same = prev.length === next.length;
  let where: Map<unknown, number> | null = null;
  for (let i = 0; i < next.length; i++) {
    const v = next[i];
    if (i < prev.length && prev[i] === v) {
      from[i] = i;
      continue;
    }
    same = false;
    let at = -1;
    if (typeof v === 'object' && v !== null) {
      if (!where) {
        where = new Map();
        for (let j = 0; j < prev.length; j++) {
          const o = prev[j];
          if (typeof o === 'object' && o !== null) where.set(o, j);
        }
      }
      at = where.get(v) ?? -1;
    }
    from[i] = at;
    if (at < 0) add.push(v);
  }
  if (!same) ops.push({ p: path, from, add });
}

function walk(prev: unknown, next: unknown, path: Path, ops: Patch): void {
  if (prev === next) return;
  if (Array.isArray(prev) && Array.isArray(next)) {
    diffArray(prev, next, path, ops);
    return;
  }
  if (isPlain(prev) && isPlain(next)) {
    for (const key of Object.keys(next)) {
      if (Object.hasOwn(prev, key)) walk(prev[key], next[key], [...path, key], ops);
      else ops.push({ p: [...path, key], v: next[key] });
    }
    for (const key of Object.keys(prev)) if (!Object.hasOwn(next, key)) ops.push({ p: [...path, key], del: true });
    return;
  }
  ops.push({ p: path, v: next });
}

/** The patch that turns `prev` into `next`. Reads no data it does not have to; never changes either. */
export function diff(prev: unknown, next: unknown): Patch {
  const ops: Patch = [];
  walk(prev, next, [], ops);
  return ops;
}

/** `holder[key] = v`, also for the one name an assignment would swallow (a category somebody called "__proto__"). */
function put(holder: Obj, key: string | number, v: unknown): void {
  if (key === '__proto__') Object.defineProperty(holder, key, { value: v, enumerable: true, configurable: true, writable: true });
  else holder[key] = v;
}

/**
 * Applies a patch and returns the new root. Throws if the patch does not fit.
 *
 * Neither `root` nor anything in it is changed: the objects along each path are copied first. That is not a nicety.
 * Copying to the worker keeps shared references shared, so one default object used in two places is one object there
 * too, and changing it in place for the first would change the second as well.
 */
export function applyPatch(root: unknown, patch: Patch): unknown {
  const mine = new Set<unknown>();
  const own = (x: unknown): Obj => {
    if (!isObject(x)) throw new Error('Patch path leaves the save');
    if (mine.has(x)) return x;
    const copy = { ...x };
    mine.add(copy);
    return copy;
  };
  let out = root;
  for (const op of patch) {
    if (op.p.length === 0) {
      if ('v' in op) out = op.v;
      else if ('from' in op) out = rebuild(out, op.from, op.add);
      else throw new Error('Patch removes the root');
      continue;
    }
    let holder = own(out);
    out = holder;
    for (let i = 0; i < op.p.length - 1; i++) {
      const next = own(holder[op.p[i]!]);
      put(holder, op.p[i]!, next);
      holder = next;
    }
    const key = op.p[op.p.length - 1]!;
    if ('del' in op) delete holder[key];
    else put(holder, key, 'from' in op ? rebuild(holder[key], op.from, op.add) : op.v);
  }
  return out;
}

function rebuild(old: unknown, from: Int32Array, add: unknown[]): unknown[] {
  if (!Array.isArray(old)) throw new Error('Patch rebuilds something that is not a list');
  const out = new Array<unknown>(from.length);
  let k = 0;
  for (let i = 0; i < from.length; i++) {
    const at = from[i]!;
    if (at >= 0) {
      if (at >= old.length) throw new Error('Patch refers to a missing element');
      out[i] = old[at];
    } else {
      if (k >= add.length) throw new Error('Patch is short of new elements');
      out[i] = add[k++];
    }
  }
  return out;
}

/** JSON with object keys in sorted order: equal data gives equal text, whatever order the keys were added in. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => (isObject(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
}
