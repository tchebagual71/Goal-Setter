/**
 * The save worker's work: keeps a copy of the last snapshot it was sent, applies the patch for the next one
 * (save-delta.ts) and writes the live save. OWNER: src/core. Run by save-worker.ts, and directly by the unit tests.
 *
 * The write is the same compare-and-swap as `putMainChecked` in save.ts: inside one transaction, read the stored
 * revision, refuse if it is ahead of the tab's, otherwise store the snapshot under the next revision. It refuses even
 * when the newer record is this tab's own: a worker that was given up on must never write over what came after it.
 * This file must stay free of imports that touch `window` or `document`.
 */
import { applyPatch, canonicalJson, type Patch } from './save-delta';

export interface WriteRequest {
  id: number;
  db: string;
  store: string;
  key: string;
  /** The tab that writes: stored as `writer`. */
  tab: string;
  /** Revision the tab's state is based on. */
  knownRev: number;
  /** The whole snapshot (first write, or after anything that could have put the two copies out of step)... */
  full?: unknown;
  /** ...or what changed since the snapshot sent before. */
  patch?: Patch;
  /** Only remember the snapshot, write nothing. */
  prime?: true;
  /** Test mode and development: canonical JSON of the snapshot, to prove the patched copy equals it. */
  check?: string;
}

export type WriteReply =
  | { id: number; kind: 'written'; rev: number }
  | { id: number; kind: 'primed' }
  /** Another tab is ahead: its save, untouched. */
  | { id: number; kind: 'behind'; current: unknown }
  /** The patched copy is not the snapshot the tab holds. Nothing was written. */
  | { id: number; kind: 'mismatch' }
  | { id: number; kind: 'failed'; name: string; message: string };

type Outcome = { kind: 'written'; rev: number } | { kind: 'behind'; current: unknown };

function isSave(x: unknown): x is { rev?: unknown } {
  const f = x as { game?: unknown; slices?: unknown } | null;
  return !!f && typeof f === 'object' && f.game === 'tidy-isles' && !!f.slices && typeof f.slices === 'object';
}

/** One tab's writer. Call it with one request at a time. */
export function createSaveWriter(): (req: WriteRequest) => Promise<WriteReply> {
  let mirror: unknown;
  let hasMirror = false;
  let dbName = '';
  let dbPromise: Promise<IDBDatabase> | null = null;

  function open(name: string, store: string): Promise<IDBDatabase> {
    if (dbPromise && dbName === name) return dbPromise;
    dbName = name;
    const p = new Promise<IDBDatabase>((resolve, reject) => {
      // Same version and upgrade as save.ts: whichever side opens first leaves the same database.
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(store)) req.result.createObjectStore(store);
      };
      req.onsuccess = () => {
        const db = req.result;
        const forget = () => {
          if (dbPromise === p) dbPromise = null;
        };
        db.onclose = forget;
        db.onversionchange = () => {
          db.close();
          forget();
        };
        resolve(db);
      };
      req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
      req.onblocked = () => reject(new Error('IndexedDB open blocked'));
    });
    dbPromise = p;
    p.catch(() => {
      if (dbPromise === p) dbPromise = null;
    });
    return p;
  }

  async function put(req: WriteRequest, snapshot: object): Promise<Outcome> {
    const db = await open(req.db, req.store);
    return new Promise<Outcome>((resolve, reject) => {
      let outcome: Outcome | undefined;
      let failure: unknown;
      const tx = db.transaction(req.store, 'readwrite');
      tx.oncomplete = () => (outcome ? resolve(outcome) : reject(new Error('IndexedDB transaction ended without a result')));
      const fail = () => reject(failure instanceof Error ? failure : (tx.error ?? new Error('IndexedDB transaction failed')));
      tx.onerror = fail;
      tx.onabort = fail;
      const store = tx.objectStore(req.store);
      const get = store.get(req.key);
      get.onsuccess = () => {
        const cur: unknown = get.result;
        const curRev = isSave(cur) && typeof cur.rev === 'number' ? cur.rev : 0;
        if (isSave(cur) && curRev > req.knownRev) {
          outcome = { kind: 'behind', current: cur };
          return;
        }
        const rev = Math.max(req.knownRev, curRev) + 1;
        try {
          store.put({ ...snapshot, rev, writer: req.tab }, req.key);
          outcome = { kind: 'written', rev };
        } catch (err) {
          failure = err;
          tx.abort();
        }
      };
    });
  }

  async function handle(req: WriteRequest): Promise<WriteReply> {
    try {
      if (req.full !== undefined) {
        mirror = req.full;
        hasMirror = true;
      } else if (req.patch && hasMirror) {
        mirror = applyPatch(mirror, req.patch);
      } else {
        throw new Error('A patch arrived before any snapshot');
      }
      if (typeof mirror !== 'object' || mirror === null) throw new Error('The snapshot is not a save');
      if (req.prime) return { id: req.id, kind: 'primed' };
      if (req.check !== undefined && canonicalJson(mirror) !== req.check) {
        hasMirror = false;
        return { id: req.id, kind: 'mismatch' };
      }
      return { id: req.id, ...(await put(req, mirror)) };
    } catch (err) {
      const e = err as { name?: unknown; message?: unknown } | null;
      // The copies may be out of step now: the tab sends a whole snapshot next time (it does so after any failure).
      hasMirror = false;
      // The connection may be what failed (Safari drops it in the background): the next write opens a new one.
      forgetDb();
      return { id: req.id, kind: 'failed', name: typeof e?.name === 'string' ? e.name : 'Error', message: typeof e?.message === 'string' ? e.message : String(err) };
    }
  }

  function forgetDb(): void {
    const p = dbPromise;
    dbPromise = null;
    void p?.then((db) => db.close()).catch(() => undefined);
  }

  return handle;
}
