/**
 * Lossless encodings for copies of a save. OWNER: src/core. Used only by save.ts.
 *
 *  - gzip (CompressionStream) for backups in IndexedDB: asynchronous, about 10x smaller.
 *  - pack (synchronous) for the localStorage journal: browsers cap localStorage at about 5 million characters, and
 *    a few years of history can be larger than that as plain JSON. It writes every object shape and every
 *    repeated string once, which more than halves a save.
 *
 * The live save ("main") is never encoded, so an older tab or a rolled-back deploy can always read it.
 */

/* ---------------- pack ---------------- */

const REF = 0;
const ARR = 1;
/** Object of shape n is tagged OBJ + n. */
const OBJ = 2;
const MIN_REF_LENGTH = 4;

export interface Packed {
  packed: 1;
  shapes: string[][];
  strings: string[];
  root: unknown;
}

export function isPacked(x: unknown): x is Packed {
  const p = x as Partial<Packed> | null;
  return !!p && typeof p === 'object' && p.packed === 1 && Array.isArray(p.shapes) && Array.isArray(p.strings);
}

/** `value` must be JSON-safe. `unpack(JSON.parse(JSON.stringify(pack(v))))` equals `JSON.parse(JSON.stringify(v))`. */
export function pack(value: unknown): Packed {
  const seen = new Map<string, number>();
  const count = (v: unknown): void => {
    if (typeof v === 'string') seen.set(v, (seen.get(v) ?? 0) + 1);
    else if (Array.isArray(v)) v.forEach(count);
    else if (v && typeof v === 'object') Object.values(v).forEach(count);
  };
  count(value);

  const shapes: string[][] = [];
  const shapeIds = new Map<string, number>();
  const strings: string[] = [];
  const stringIds = new Map<string, number>();
  const encode = (v: unknown): unknown => {
    if (typeof v === 'string') {
      if (v.length < MIN_REF_LENGTH || (seen.get(v) ?? 0) < 2) return v;
      let id = stringIds.get(v);
      if (id === undefined) {
        id = strings.push(v) - 1;
        stringIds.set(v, id);
      }
      return [REF, id];
    }
    if (!v || typeof v !== 'object') return v;
    if (Array.isArray(v)) return [ARR, ...v.map(encode)];
    // JSON drops undefined fields; do the same.
    const entries = Object.entries(v).filter(([, x]) => x !== undefined);
    const keys = entries.map(([k]) => k);
    const shapeKey = JSON.stringify(keys);
    let id = shapeIds.get(shapeKey);
    if (id === undefined) {
      id = shapes.push(keys) - 1;
      shapeIds.set(shapeKey, id);
    }
    return [OBJ + id, ...entries.map(([, x]) => encode(x))];
  };
  const root = encode(value);
  return { packed: 1, shapes, strings, root };
}

/** Throws on damaged input. */
export function unpack(p: Packed): unknown {
  const decode = (v: unknown): unknown => {
    if (!Array.isArray(v)) return v;
    const tag: unknown = v[0];
    if (tag === REF) {
      const s = p.strings[v[1] as number];
      if (typeof s !== 'string') throw new Error('Damaged journal: missing string');
      return s;
    }
    if (tag === ARR) return v.slice(1).map(decode);
    const keys = typeof tag === 'number' ? p.shapes[tag - OBJ] : undefined;
    if (!keys || keys.length !== v.length - 1) throw new Error('Damaged journal: unknown shape');
    return Object.fromEntries(keys.map((k, i) => [k, decode(v[i + 1])]));
  };
  return decode(p.root);
}

/* ---------------- gzip ---------------- */

async function pump(stream: CompressionStream | DecompressionStream, input: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const writer = stream.writable.getWriter();
  // Failures surface through the reader below.
  writer.write(input).catch(() => undefined);
  writer.close().catch(() => undefined);
  const reader = (stream.readable as ReadableStream<Uint8Array>).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

export async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return new TextDecoder().decode(await pump(new DecompressionStream('gzip'), bytes));
}

/** Compressed text, or null where the browser cannot do it (the caller stores the plain save instead). */
export async function gzip(text: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') return null;
  try {
    const bytes = await pump(new CompressionStream('gzip'), new TextEncoder().encode(text));
    // A backup that cannot be read back is worse than none: prove it before relying on it.
    return (await gunzip(bytes)) === text ? bytes : null;
  } catch {
    return null;
  }
}
