/**
 * Save system: a registry of persistable slices, autosaved to IndexedDB, with JSON export/import.
 * OWNER: lead (src/core).
 *
 * Data-safety rules (this holds a person's real to-do list):
 *  - A failed READ is never treated as "no save": boot stops with SaveLoadError and nothing is written.
 *  - Every write carries a revision checked inside the write transaction, so two tabs can't silently
 *    overwrite each other; tabs re-sync through a BroadcastChannel.
 *  - On pagehide the state is journaled synchronously to localStorage and recovered on the next boot.
 *    A journal only wins over the IndexedDB save when it was built on top of it (see `chooseSource`).
 *  - Unreadable saves are quarantined (never overwritten blindly); imports are all-or-nothing.
 *  - Rotating backups before every import/reset/restore plus one automatic backup per day, gzipped and capped.
 *  - Data from a newer version of the game (file or slice) is refused, and nothing is written.
 *  - A failed write is retried, backups make room for the live save if storage is full, and the player is told once.
 *  - While the game is on screen the live save is written by a worker that is sent only what changed (see "the save
 *    worker" below): same record, same revision check, without the copy of the whole save on the main thread.
 *
 * Each module registers its slice once at import time via `registerSlice` and calls `markDirty()`
 * (or uses `persistStore` which subscribes a zustand store) whenever its persisted state changes.
 */
import { COMPACTORS } from './compact';
import { E2E_SELF_CHECKS, scoped } from './e2e';
import { bus } from './events';
import { canMirrorSave, exportTextFile, mirrorSave, onAppPause, onAppResume, readSaveMirror, requestPersistentStorage, storageEstimate } from './platform';
import { gunzip, gzip, isPacked, pack, unpack } from './save-codec';
import { canonicalJson, diff } from './save-delta';
import type { WriteReply, WriteRequest } from './save-writer';
import { SAVE_VERSION, type SaveFile } from './types';

/** One step of a slice's migration path: turns data stored by version `from` into the shape of version `from + 1`. */
export interface SliceMigration {
  from: number;
  /** Gets its own copy of the stored data (free to mutate it) and returns the upgraded data. Throw to refuse. */
  up: (data: unknown) => unknown;
}

export interface SliceDef<T> {
  /** Unique key, e.g. 'quests', 'progression'. */
  key: string;
  /** Bump when the slice's data shape changes. Data stored by a higher version is refused. */
  version: number;
  /**
   * Opt-in upgrade path, oldest step first, without gaps, ending at `version - 1`. With it, `validate` and `hydrate`
   * only ever see data in the current shape. Without it, `hydrate` gets the stored data and its version as is.
   */
  migrations?: readonly SliceMigration[];
  /** Snapshot persisted data (must be structured-clone/JSON safe). */
  serialize: () => T;
  /** Replace in-memory state with loaded data. */
  hydrate: (data: T, version: number) => void;
  /** Reset to a fresh-game state. */
  reset: () => void;
  /** Optional validation for imports; return false to reject. */
  validate?: (data: unknown) => boolean;
}

const slices = new Map<string, SliceDef<unknown>>();
let dirty = false;
/** Changed since the native shell was last handed a copy (see the pause handler at the end of this file). */
let mirrorStale = true;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let loaded = false;
let suspend = 0;

const DB_NAME = scoped('tidy-isles');
const STORE = 'saves';
const KEY = 'main';
const LEGACY_BACKUP_KEY = 'backup';
const BACKUP_PREFIX = 'backup:';
const AUTO_PREFIX = 'auto:';
const CORRUPT_PREFIX = 'corrupt:';
const MAX_BACKUPS = 5;
const MAX_AUTO_BACKUPS = 3;
const MAX_CORRUPT = 3;
/** All backups together. The newest manual and the newest daily backup are kept even above it. */
export const MAX_BACKUP_BYTES = 12 * 1024 * 1024;
const JOURNAL_KEY = scoped('tidy-isles-journal');
/** Journals longer than this are packed (localStorage holds about 5 million characters per site). */
const JOURNAL_PLAIN_MAX = 2_400_000;
const LEGACY_FALLBACK_KEY = scoped('tidy-isles-fallback');
const CHANNEL = scoped('tidy-isles-save');
/** Short debounce: a person's to-do list must hit disk almost immediately. */
const AUTOSAVE_DELAY_MS = 150;
/** Waits between attempts after a failed write (the last one repeats). */
const RETRY_DELAYS_MS = [2_000, 10_000, 60_000];
/** Slices a save is worthless without. */
const REQUIRED_SLICES = ['quests', 'progression'];

export function registerSlice<T>(def: SliceDef<T>): void {
  const steps = def.migrations ?? [];
  steps.forEach((m, i) => {
    if (m.from !== def.version - steps.length + i) {
      throw new Error(`Slice "${def.key}": migrations must be ordered, without gaps, and end at version ${def.version - 1}.`);
    }
  });
  // HMR re-registration replaces the old definition.
  slices.delete(def.key);
  slices.set(def.key, def as SliceDef<unknown>);
}

export function getRegisteredSliceKeys(): string[] {
  return [...slices.keys()];
}

/** Mark persisted state as changed; schedules a debounced autosave. No-op until the save is loaded. */
export function markDirty(): void {
  if (!loaded || frozen || suspend > 0) return;
  dirty = true;
  mirrorStale = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void saveNow();
  }, AUTOSAVE_DELAY_MS);
}

/**
 * Convenience: subscribe a zustand-like store so any change marks the save dirty.
 * `select` picks the persisted portion; only reference changes mark dirty.
 */
export function persistStore<S, P>(
  store: { getState: () => S; subscribe: (l: (s: S, prev: S) => void) => () => void },
  select: (s: S) => P
): () => void {
  return store.subscribe((s, prev) => {
    if (select(s) !== select(prev)) markDirty();
  });
}

/** Run `fn` without triggering autosaves (used while hydrating). */
export function withoutAutosave(fn: () => void): void {
  suspend++;
  try {
    fn();
  } finally {
    suspend--;
  }
}

/** Slices in the loaded save that this version does not know: carried along untouched, never dropped. */
let foreign: SaveFile['slices'] = {};

export function buildSaveFile(): SaveFile {
  const out: SaveFile = { game: 'tidy-isles', version: SAVE_VERSION, savedAt: Date.now(), slices: { ...foreign } };
  for (const s of slices.values()) {
    const data = s.serialize();
    out.slices[s.key] = { version: s.version, data: COMPACTORS[s.key]?.(data) ?? data };
  }
  return out;
}

export function isSaveFile(x: unknown): x is SaveFile {
  if (!x || typeof x !== 'object') return false;
  const f = x as Partial<SaveFile>;
  return f.game === 'tidy-isles' && typeof f.version === 'number' && !!f.slices && typeof f.slices === 'object';
}

function isPlainObject(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}

function sliceAccepts(s: SliceDef<unknown>, data: unknown): boolean {
  return isPlainObject(data) && (!s.validate || s.validate(data));
}

type Prepared =
  | { kind: 'reset'; slice: SliceDef<unknown> }
  | { kind: 'hydrate'; slice: SliceDef<unknown>; data: unknown; version: number }
  | { kind: 'failed'; slice: SliceDef<unknown>; reason: 'newer' | 'migration' | 'shape' };

/** Upgrade stored slice data to the current version. Throws if there is no path or a step fails. */
function migrate(s: SliceDef<unknown>, steps: readonly SliceMigration[], stored: unknown, version: number): unknown {
  if (version === s.version) return stored;
  const first = steps.findIndex((m) => m.from === version);
  if (first < 0) throw new Error(`No migration from version ${version}`);
  let data: unknown = structuredClone(stored);
  for (const m of steps.slice(first)) data = m.up(data);
  return data;
}

function prepareSlice(s: SliceDef<unknown>, entry: unknown): Prepared {
  if (entry === undefined || entry === null) return { kind: 'reset', slice: s };
  if (!isPlainObject(entry)) return { kind: 'failed', slice: s, reason: 'shape' };
  const version = typeof entry.version === 'number' ? entry.version : 1;
  if (version > s.version) return { kind: 'failed', slice: s, reason: 'newer' };
  let data = entry.data;
  if (s.migrations) {
    try {
      data = migrate(s, s.migrations, data, version);
    } catch (err) {
      console.error(`[save] migration failed for slice "${s.key}"`, err);
      return { kind: 'failed', slice: s, reason: 'migration' };
    }
  }
  if (!sliceAccepts(s, data)) return { kind: 'failed', slice: s, reason: 'shape' };
  return { kind: 'hydrate', slice: s, data, version: s.migrations ? s.version : version };
}

/** Migrate and validate every slice of a file. Touches no state. */
function prepareFile(file: SaveFile): Prepared[] {
  return [...slices.values()].map((s) => prepareSlice(s, file.slices[s.key]));
}

/** True if the file, or any slice this version knows, was written by a newer version. */
function isFromNewerVersion(file: SaveFile): boolean {
  if (file.version > SAVE_VERSION) return true;
  for (const s of slices.values()) {
    const entry: unknown = file.slices[s.key];
    if (isPlainObject(entry) && typeof entry.version === 'number' && entry.version > s.version) return true;
  }
  return false;
}

function applyPrepared(file: SaveFile, prepared: Prepared[]): string[] {
  const failed: string[] = [];
  foreign = {};
  for (const [key, entry] of Object.entries(file.slices)) {
    if (!slices.has(key) && isPlainObject(entry)) foreign[key] = entry;
  }
  withoutAutosave(() => {
    for (const p of prepared) {
      const s = p.slice;
      if (p.kind === 'hydrate') {
        try {
          s.hydrate(p.data, p.version);
          continue;
        } catch (err) {
          console.error(`[save] hydrate failed for slice "${s.key}"`, err);
        }
      }
      if (p.kind !== 'reset') failed.push(s.key);
      s.reset();
    }
  });
  return failed;
}

/**
 * Apply a save file to all registered slices. Slices missing from the file are reset.
 * Returns the keys of slices whose data was present but rejected (they are reset).
 */
export function applySaveFile(file: SaveFile): string[] {
  return applyPrepared(file, prepareFile(file));
}

function resetAllSlices(): void {
  foreign = {};
  withoutAutosave(() => {
    for (const s of slices.values()) s.reset();
  });
}

export type SaveLoadReason = 'read-failed' | 'newer-version' | 'migration-failed';

/** Thrown by loadGame when the save could not be read. The save has not been touched; retrying is safe. */
export class SaveLoadError extends Error {
  readonly reason: SaveLoadReason;
  constructor(reason: SaveLoadReason, message: string) {
    super(message);
    this.name = 'SaveLoadError';
    this.reason = reason;
  }
}

/* ---------------- telling the player ---------------- */

export interface SaveNotice {
  kind: 'storage-full' | 'write-failed' | 'backup-failed' | 'newer-version' | 'damaged-part' | 'recovered';
  /** A kind sentence or two saying what happened and what helps. */
  message: string;
  /** What to offer next to it. */
  action: 'export' | 'reload' | null;
}

let onNotice: ((n: SaveNotice) => void) | null = null;
let heldNotices: SaveNotice[] = [];

/** The UI shows these to the player. Notices raised before anyone listens are delivered on subscription. */
export function setSaveNoticeListener(fn: ((n: SaveNotice) => void) | null): void {
  onNotice = fn;
  if (fn) for (const n of heldNotices.splice(0)) fn(n);
}

function notify(n: SaveNotice): void {
  if (onNotice) onNotice(n);
  else heldNotices.push(n);
}

/** `rev` counts writes, `writer` is the tab that wrote it, `base` (journal only) the revision it was built on. */
type StoredSave = SaveFile & { rev?: number; writer?: string; base?: number };

const TAB_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/* ---------------- IndexedDB (one kept-open connection) ---------------- */

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  const p = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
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

function closeDb(): void {
  const p = dbPromise;
  dbPromise = null;
  void p?.then((db) => db.close()).catch(() => undefined);
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, done: (value: T) => void, fail: (err: unknown) => void) => void): Promise<T> {
  const attempt = async (): Promise<T> => {
    const db = await openDb();
    return new Promise<T>((resolve, reject) => {
      let result: T | undefined;
      let failure: unknown;
      let tx: IDBTransaction;
      try {
        tx = db.transaction(STORE, mode);
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      tx.oncomplete = () => resolve(result as T);
      tx.onerror = () => reject(failure ?? tx.error ?? new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('IndexedDB transaction aborted'));
      // For errors thrown inside a request callback: the browser would only report a nameless abort.
      const fail = (err: unknown) => {
        failure = err;
        tx.abort();
      };
      run(tx.objectStore(STORE), (v) => (result = v), fail);
    });
  };
  try {
    return await attempt();
  } catch (err) {
    // The connection may have been closed under us (storage pressure, version change): reopen once.
    if (err instanceof DOMException && err.name === 'InvalidStateError') {
      closeDb();
      return attempt();
    }
    throw err;
  }
}

function idbGet<T>(key: string): Promise<T | undefined> {
  return withStore<T | undefined>('readonly', (store, done) => {
    const req = store.get(key);
    req.onsuccess = () => done(req.result as T | undefined);
  });
}

function idbPut(key: string, value: unknown): Promise<void> {
  return withStore<void>('readwrite', (store) => {
    store.put(value, key);
  });
}

function idbDelete(key: string): Promise<void> {
  return withStore<void>('readwrite', (store) => {
    store.delete(key);
  });
}

function idbKeys(): Promise<string[]> {
  return withStore<string[]>('readonly', (store, done) => {
    const req = store.getAllKeys();
    req.onsuccess = () => done(req.result.filter((k): k is string => typeof k === 'string'));
  });
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/* ---------------- revisions & cross-tab sync ---------------- */

/** Revision of the save this tab's state is based on. */
let knownRev = 0;
let channel: BroadcastChannel | null = null;
let syncing = false;
/** Set when a newer version of the game wrote the save: this tab must never write again. */
let frozen = false;

type WriteResult = { ok: true; rev: number } | { ok: false; current: StoredSave };

/** Write the main save only if nobody else wrote a newer revision since we last read. */
async function putMainChecked(file: SaveFile): Promise<WriteResult> {
  const res = await withStore<WriteResult>('readwrite', (store, done, fail) => {
    const req = store.get(KEY);
    req.onsuccess = () => {
      const cur = req.result as StoredSave | undefined;
      const curRev = cur && typeof cur.rev === 'number' ? cur.rev : 0;
      // Newer, but written by this tab: a worker write whose answer never arrived (it was given up on, or the page
      // slept). It is an earlier snapshot of the same state, so it is continued, not adopted.
      if (cur && isSaveFile(cur) && curRev > knownRev && cur.writer !== TAB_ID) {
        done({ ok: false, current: cur });
        return;
      }
      const rev = Math.max(knownRev, curRev) + 1;
      const next: StoredSave = { ...file, rev, writer: TAB_ID };
      try {
        const t0 = clock();
        store.put(next, KEY);
        costMs += clock() - t0;
        done({ ok: true, rev });
      } catch (err) {
        fail(err);
      }
    };
  });
  // Only once the transaction has committed: an aborted write must not count as a revision we have seen.
  if (res.ok) knownRev = res.rev;
  return res;
}

/**
 * What saving costs the main thread, for the performance harness (e2e/perf) and for anyone profiling. Only the
 * synchronous work is counted: building the snapshot, and copying it (or the patch) to IndexedDB or the worker.
 */
export const saveStats = { writes: 0, viaWorker: 0, lastMainThreadMs: 0, maxMainThreadMs: 0 };
let costMs = 0;
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/* ---------------- the save worker ---------------- */

/**
 * `store.put` copies the whole save on the thread that calls it: 60 ms for two years of history on a fast machine,
 * a quarter of a second on a slow phone, 150 ms after every completed task. So while the game is visible the write
 * is done by src/core/save-worker.ts, which keeps the previous snapshot and is sent a patch (save-delta.ts).
 *
 * The patch relies on stores never changing an object in place. Four things keep that from ever costing data:
 *  - a write made while the page is hidden or closing, or for an import, reset or restore, goes the long way, whole;
 *  - whenever the game leaves the screen after patched writes, the save is stored once more, whole (`settleSave`), so
 *    a change a patch could have missed survives as well;
 *  - in test mode (`?e2e`, so in the whole Playwright suite) and in development every patch is proven: the worker's
 *    copy must equal the snapshot, or the write falls back and the mismatch is logged as an error (which fails the suite);
 *  - any failure or doubt (no Worker, a timeout, an error) falls back to the direct write for that save.
 */
const VERIFY_PATCHES = E2E_SELF_CHECKS || import.meta.env.DEV;
const WORKER_TIMEOUT_MS = 15_000;
let worker: Worker | null = null;
/** Set when workers are missing or have failed twice: every write is direct from then on. */
let workerOff = false;
let workerFailures = 0;
/** The snapshot the worker's copy equals; null when it has none (or may be out of step). */
let sent: SaveFile | null = null;
/** True while the record on disk was last written from a patch, not from a whole snapshot. */
let patchedOnDisk = false;
let requestId = 0;
const waiting = new Map<number, (reply: WriteReply | null) => void>();

function dropWorker(): void {
  sent = null;
  try {
    worker?.terminate();
  } catch {
    /* already gone */
  }
  worker = null;
  for (const settle of [...waiting.values()]) settle(null);
  waiting.clear();
}

function getWorker(): Worker | null {
  if (worker || workerOff) return worker;
  if (typeof Worker === 'undefined' || typeof window === 'undefined') {
    workerOff = true;
    return null;
  }
  try {
    const w = new Worker(new URL('./save-worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<WriteReply>) => {
      const settle = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      settle?.(e.data);
    };
    // Blocked by a policy, not found after a deploy, or crashed: whoever waits writes directly instead.
    w.onerror = w.onmessageerror = () => {
      if (worker === w) dropWorker();
    };
    worker = w;
  } catch {
    workerOff = true;
  }
  return worker;
}

/**
 * Give the worker its first whole snapshot while the splash is still up. Copying it is the one expensive message, and
 * without this it would be sent with the first save: usually the first task completed that day, under its celebration.
 */
function primeWorker(): void {
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
  const w = getWorker();
  if (!w) return;
  const file = buildSaveFile();
  try {
    w.postMessage({ id: ++requestId, db: DB_NAME, store: STORE, key: KEY, tab: TAB_ID, knownRev, full: file, prime: true } satisfies WriteRequest);
    sent = file;
  } catch {
    // Something in the snapshot cannot be copied: the first save finds out and says so.
    sent = null;
  }
}

/** Null when the worker did not take the write: the caller then writes directly. Throws only for full storage. */
async function putMainInWorker(file: SaveFile): Promise<WriteResult | null> {
  // Hidden: the journal has just been written whole, and the page may be killed. Write the plain, proven way.
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return null;
  const w = getWorker();
  if (!w) return null;
  const id = ++requestId;
  const base = sent;
  const t0 = clock();
  const request: WriteRequest = { id, db: DB_NAME, store: STORE, key: KEY, tab: TAB_ID, knownRev, ...(base ? { patch: diff(base, file) } : { full: file }) };
  if (VERIFY_PATCHES) request.check = canonicalJson(file);
  let reply: WriteReply | null;
  try {
    reply = await new Promise<WriteReply | null>((resolve) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        resolve(null);
      }, WORKER_TIMEOUT_MS);
      waiting.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      w.postMessage(request);
      sent = file;
      costMs += clock() - t0;
    });
  } catch {
    // Something in the snapshot cannot be copied. The direct write reports it the way it always has.
    waiting.delete(id);
    sent = null;
    return null;
  }
  if (reply?.kind === 'written') {
    saveStats.viaWorker++;
    workerFailures = 0;
    knownRev = reply.rev;
    patchedOnDisk = base !== null;
    return { ok: true, rev: reply.rev };
  }
  if (reply?.kind === 'behind' && isSaveFile(reply.current)) {
    const current = reply.current as StoredSave;
    // Our own unacknowledged write: the direct write knows how to continue it.
    return current.writer === TAB_ID ? null : { ok: false, current };
  }
  sent = null;
  if (reply?.kind === 'failed' && reply.name === 'QuotaExceededError') throw new DOMException(reply.message, 'QuotaExceededError');
  if (reply?.kind === 'mismatch') {
    console.error('[save] a store changed saved data in place: the patched copy differs from the snapshot. Written whole instead.');
    return null;
  }
  console.warn('[save] the save worker did not write', reply ?? '(it did not start, or did not answer in time)');
  if (!reply) dropWorker();
  if (++workerFailures >= 2) {
    workerOff = true;
    dropWorker();
  }
  return null;
}

/** The live save, through the worker when that is possible, otherwise directly. */
async function putMain(file: SaveFile, whole: boolean): Promise<WriteResult> {
  const viaWorker = whole ? null : await putMainInWorker(file);
  if (viaWorker) return viaWorker;
  const res = await putMainChecked(file);
  if (res.ok) patchedOnDisk = false;
  return res;
}

/**
 * Store the state once more, whole, over this tab's own last write. Same revision, nobody is told: for every other
 * tab nothing has happened. If another tab has written since, its save stays.
 */
async function settleSave(): Promise<void> {
  if (!loaded || frozen || !patchedOnDisk) return;
  const file = buildSaveFile();
  await withStore<void>('readwrite', (store, _done, fail) => {
    const req = store.get(KEY);
    req.onsuccess = () => {
      const cur = req.result as StoredSave | undefined;
      if (!cur || cur.rev !== knownRev || cur.writer !== TAB_ID) return;
      try {
        store.put({ ...file, rev: knownRev, writer: TAB_ID } satisfies StoredSave, KEY);
      } catch (err) {
        fail(err);
      }
    };
  });
  patchedOnDisk = false;
}

function notifyOtherTabs(): void {
  try {
    channel?.postMessage({ rev: knownRev });
  } catch {
    /* channel closed */
  }
}

let onExternalSync: (() => void) | null = null;
/** Called after this tab adopted a newer save written by another tab (UI may show a gentle notice). */
export function setExternalSyncListener(fn: (() => void) | null): void {
  onExternalSync = fn;
}

/** Stop writing for good: the save on disk is one this version cannot understand. */
function freeze(): void {
  if (frozen) return;
  const unsaved = dirty;
  frozen = true;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  dirty = false;
  // Adds a backup next to the newer save; does not touch it.
  if (unsaved) void writeBackup();
  notify({
    kind: 'newer-version',
    message: 'A newer Tidy Isles is open in another tab. Please reload this one so your changes keep saving.',
    action: 'reload'
  });
}

/** Replace in-memory state with a newer save from disk (written by another tab). */
function adoptFromDisk(file: StoredSave): void {
  const prepared = prepareFile(file);
  if (isFromNewerVersion(file) || prepared.some((p) => p.kind === 'failed')) {
    freeze();
    return;
  }
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  dirty = false;
  knownRev = typeof file.rev === 'number' ? file.rev : knownRev;
  applyPrepared(file, prepared);
  withoutAutosave(() => bus.emit('save:imported', {}));
  onExternalSync?.();
}

/** If another tab saved a newer revision, adopt it. Safe to call any time after load. */
export async function syncFromDisk(): Promise<boolean> {
  if (!loaded || frozen || syncing) return false;
  syncing = true;
  try {
    const cur = await idbGet<StoredSave>(KEY);
    const rev = cur && typeof cur.rev === 'number' ? cur.rev : 0;
    // This tab's own write whose answer is still on its way from the worker is not news: adopting it would throw away
    // what the player did since.
    if (cur && isSaveFile(cur) && rev > knownRev && cur.writer !== TAB_ID) {
      adoptFromDisk(cur);
      return !frozen;
    }
    return false;
  } catch {
    return false;
  } finally {
    syncing = false;
  }
}

function attachChannel(): void {
  if (channel || typeof BroadcastChannel === 'undefined') return;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e: MessageEvent) => {
      const rev = isPlainObject(e.data) && typeof e.data.rev === 'number' ? e.data.rev : 0;
      if (rev > knownRev) void syncFromDisk();
    };
  } catch {
    channel = null;
  }
}

/* ---------------- synchronous journal (survives reload/close mid-write) ---------------- */

/** True while the journal in localStorage is this tab's own, or one it has taken over: only then may it be cleared. */
let ownsJournal = false;

function writeJournal(): void {
  if (!loaded || frozen || typeof localStorage === 'undefined') return;
  const file: StoredSave = { ...buildSaveFile(), rev: knownRev + 1, base: knownRev, writer: TAB_ID };
  const attempts = [() => JSON.stringify(file), () => JSON.stringify(pack(file))];
  for (const text of attempts) {
    try {
      const json = text();
      if (text === attempts[0] && json.length > JOURNAL_PLAIN_MAX) continue;
      localStorage.setItem(JOURNAL_KEY, json);
      ownsJournal = true;
      return;
    } catch {
      /* quota or unavailable: try the smaller form; the IndexedDB write is still attempted */
    }
  }
}

function clearJournal(): void {
  if (!ownsJournal) return;
  removeLocal(JOURNAL_KEY);
  ownsJournal = false;
}

function removeLocal(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function readLocal(key: string): StoredSave | undefined {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    if (!raw) return undefined;
    const parsed: unknown = JSON.parse(raw);
    const file = isPacked(parsed) ? unpack(parsed) : parsed;
    return isSaveFile(file) ? (file as StoredSave) : undefined;
  } catch {
    return undefined;
  }
}

function parseSave(json: string | null): StoredSave | undefined {
  try {
    const file: unknown = json ? JSON.parse(json) : undefined;
    return isSaveFile(file) ? file : undefined;
  } catch {
    return undefined;
  }
}

/* ---------------- public lifecycle ---------------- */

let lastWrite: Promise<void> = Promise.resolve();
/** Writes that have started and not yet committed: until then the journal must cover them. */
let writesInFlight = 0;
let failedWrites = 0;
let toldAboutFailure = false;

function isQuotaError(err: unknown): boolean {
  return err instanceof Error || err instanceof DOMException ? err.name === 'QuotaExceededError' : false;
}

async function writeMain(whole: boolean): Promise<void> {
  if (frozen) return;
  const t0 = clock();
  const file = buildSaveFile();
  costMs = clock() - t0;
  let res: WriteResult;
  try {
    res = await putMain(file, whole);
  } catch (err) {
    if (!isQuotaError(err)) throw err;
    // The live save matters more than old copies of it.
    await makeRoom();
    res = await putMain(file, whole);
  }
  failedWrites = 0;
  toldAboutFailure = false;
  saveStats.writes++;
  saveStats.lastMainThreadMs = costMs;
  saveStats.maxMainThreadMs = Math.max(saveStats.maxMainThreadMs, costMs);
  if (res.ok) {
    // Not while another write is queued: the journal may hold changes that only that one will store.
    if (!dirty && writesInFlight <= 1) clearJournal();
    notifyOtherTabs();
    bus.emit('save:written', { at: file.savedAt });
  } else {
    // Another tab saved first. Its state wins; this tab re-syncs instead of overwriting it.
    adoptFromDisk(res.current);
  }
}

function onWriteFailed(err: unknown): void {
  console.error('[save] write failed', err);
  dirty = true;
  writeJournal();
  failedWrites++;
  const full = isQuotaError(err);
  // Retry on a new connection: this one may be what is broken (Safari loses it in the background).
  if (!full) closeDb();
  // A single hiccup is retried quietly. Full storage will not fix itself, so say so straight away; once.
  if (!toldAboutFailure && (full || failedWrites > 1)) {
    toldAboutFailure = true;
    notify(
      full
        ? {
            kind: 'storage-full',
            message: 'This device is out of storage, so your latest changes can’t be saved yet. Free up a little space, and export a copy to be safe.',
            action: 'export'
          }
        : {
            kind: 'write-failed',
            message: 'Your latest changes couldn’t be saved just now. Tidy Isles keeps trying; you can export a copy to be safe.',
            action: 'export'
          }
    );
  }
  if (!saveTimer) {
    saveTimer = setTimeout(
      () => {
        saveTimer = null;
        void saveNow();
      },
      RETRY_DELAYS_MS[Math.min(failedWrites, RETRY_DELAYS_MS.length) - 1]
    );
  }
}

export function saveNow(): Promise<void> {
  return queueWrite(false);
}

/** `whole`: write everything directly, without the worker (the page is closing, or the state was replaced). */
async function queueWrite(whole: boolean): Promise<void> {
  if (!loaded || frozen) return;
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  dirty = false;
  writesInFlight++;
  lastWrite = lastWrite
    .then(() => writeMain(whole))
    .catch(onWriteFailed)
    .finally(() => {
      writesInFlight = Math.max(0, writesInFlight - 1);
    });
  return lastWrite;
}

async function readMainWithRetry(): Promise<StoredSave | undefined> {
  let lastErr: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      return await idbGet<StoredSave>(KEY);
    } catch (err) {
      lastErr = err;
      closeDb();
      await sleep(120 * (i + 1));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('IndexedDB read failed');
}

/** Keep an unreadable save exactly as it was found. False if it could not be stored. */
async function quarantine(raw: unknown): Promise<boolean> {
  const put = async () => {
    const kept = (await idbKeys()).filter((k) => k.startsWith(CORRUPT_PREFIX)).sort();
    const newest = kept.length > 0 ? await idbGet<unknown>(kept[kept.length - 1]!) : undefined;
    // Retrying a boot must not fill the quarantine with copies of the same record.
    if (newest !== undefined && JSON.stringify(newest) === JSON.stringify(raw)) return;
    await idbPut(`${CORRUPT_PREFIX}${new Date().toISOString()}`, raw);
    for (const k of kept.slice(0, Math.max(0, kept.length + 1 - MAX_CORRUPT))) await idbDelete(k);
  };
  try {
    try {
      await put();
    } catch (err) {
      if (!isQuotaError(err)) throw err;
      await makeRoom();
      await put();
    }
    return true;
  } catch {
    return false;
  }
}

interface Source {
  file: StoredSave;
  from: 'main' | 'journal' | 'legacy' | 'backup' | 'mirror';
}

/**
 * Which copy to load.
 *
 * With a readable main save, only a journal that continues it may replace it: one built on this revision (or a later
 * one this disk never got), or one the same tab wrote after the main save. Anything else is an older branch (another
 * tab has saved since) and must not come back over the newer save. The legacy fallback never outranks it.
 * Without a main save, the most recent of the remaining copies wins.
 */
function chooseSource(main: StoredSave | undefined, journal: StoredSave | undefined, others: Source[]): Source | undefined {
  if (main) {
    if (journal) {
      const base = journal.base ?? (journal.rev ?? 0) - 1;
      const sameTab = journal.writer !== undefined && journal.writer === main.writer;
      if (base >= (main.rev ?? 0) || (sameTab && journal.savedAt >= main.savedAt)) return { file: journal, from: 'journal' };
    }
    return { file: main, from: 'main' };
  }
  const all: Source[] = journal ? [{ file: journal, from: 'journal' }, ...others] : others;
  return all.sort((a, b) => b.file.savedAt - a.file.savedAt)[0];
}

/** A local copy that was not loaded: if it holds something more recent, keep it as a backup before removing it. */
async function retireLocal(key: string, file: StoredSave | undefined, chosen: StoredSave): Promise<void> {
  if (!file) return;
  const sameTab = file.writer !== undefined && file.writer === chosen.writer;
  if (file.savedAt > chosen.savedAt && !sameTab && !(await writeBackup(file))) return;
  removeLocal(key);
}

/**
 * Load the save (or start fresh). Must be called once at boot after all slices registered.
 * Throws SaveLoadError, leaving the save as it is, if one exists but cannot be read or understood.
 */
export async function loadGame(): Promise<{ fresh: boolean }> {
  let disk: StoredSave | undefined;
  try {
    disk = await readMainWithRetry();
  } catch (err) {
    console.warn('[save] IndexedDB read failed', err);
    // Never fall back to a local copy here: the save we cannot see right now may be newer.
    throw new SaveLoadError('read-failed', 'Your save could not be read from this device’s storage.');
  }

  const main = disk !== undefined && isSaveFile(disk) ? disk : undefined;
  if (disk !== undefined && !main && !(await quarantine(disk))) {
    throw new SaveLoadError('read-failed', 'Your save is damaged and could not be set aside safely.');
  }

  const journal = readLocal(JOURNAL_KEY);
  const legacy = readLocal(LEGACY_FALLBACK_KEY);
  const others: Source[] = [];
  if (!main) {
    if (legacy) others.push({ file: legacy, from: 'legacy' });
    const newest = (await listBackups())[0];
    const backup = newest ? await readBackup(newest.id) : undefined;
    if (backup) others.push({ file: backup, from: 'backup' });
    // The iPhone app only: the system cleared the web view's storage, and the copy in the app's own folder is left.
    const mirror = parseSave(await readSaveMirror());
    if (mirror) others.push({ file: mirror, from: 'mirror' });
  }
  const source = chooseSource(main, journal, others);

  // The main save is checked as well: a newer version's data must not be overwritten by an older journal.
  if ((main && isFromNewerVersion(main)) || (source && isFromNewerVersion(source.file))) {
    throw new SaveLoadError('newer-version', 'This save was made by a newer version of Tidy Isles.');
  }

  knownRev = main?.rev ?? 0;
  if (!source) {
    resetAllSlices();
  } else {
    const { file, from } = source;
    // Before hydrating: a store may keep and change the objects it is given.
    const original = JSON.stringify(file);
    const prepared = prepareFile(file);
    const lost = prepared.find((p) => p.kind === 'failed' && p.reason === 'migration' && REQUIRED_SLICES.includes(p.slice.key));
    if (lost) {
      await quarantine(JSON.parse(original));
      throw new SaveLoadError('migration-failed', 'Your save could not be brought up to date.');
    }
    const failed = applyPrepared(file, prepared);
    if (failed.length > 0) {
      if (!(await quarantine(JSON.parse(original)))) {
        throw new SaveLoadError('read-failed', 'Part of your save is damaged and could not be set aside safely.');
      }
      notify({
        kind: 'damaged-part',
        message: 'A part of your save couldn’t be read, so it starts fresh. Settings → Restore backup can bring back an earlier day.',
        action: null
      });
    }
    if (from === 'backup' || from === 'mirror') {
      notify({ kind: 'recovered', message: from === 'mirror' ? 'Your island was brought back from the copy this app keeps.' : 'Your save was damaged, so your island was brought back from its latest backup.', action: null });
    }
    if (from !== 'journal') await retireLocal(JOURNAL_KEY, journal, file);
    else ownsJournal = true;
    if (from !== 'legacy') await retireLocal(LEGACY_FALLBACK_KEY, legacy, file);
    maintenance = tidyBackups(failed.length === 0 ? { text: original, savedAt: file.savedAt } : null);
  }
  loaded = true;
  attachChannel();
  void requestPersistentStorage();
  const fresh = !source;
  bus.emit('save:loaded', { fresh });
  if (source?.from !== 'main') await queueWrite(true);
  primeWorker();
  return { fresh };
}

export function isLoaded(): boolean {
  return loaded;
}

export function hasPendingChanges(): boolean {
  return dirty;
}

/** Serialize the current game as JSON. */
export function exportSaveJson(): string {
  return JSON.stringify(buildSaveFile());
}

/** Trigger a browser download of the save. */
export function downloadSave(): void {
  downloadJson(exportSaveJson());
}

/**
 * For the boot error screen: download the stored save exactly as it is, without loading it.
 * False if no copy can be read either.
 */
export async function downloadStoredSave(): Promise<boolean> {
  const main = await idbGet<unknown>(KEY).catch(() => undefined);
  const copy = main ?? readLocal(JOURNAL_KEY) ?? readLocal(LEGACY_FALLBACK_KEY);
  if (copy === undefined) return false;
  downloadJson(JSON.stringify(copy));
  return true;
}

function downloadJson(json: string): void {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // A download in a browser, the share sheet in the native app (src/core/platform.ts).
  void exportTextFile(`tidy-isles-save-${stamp}.json`, json, 'application/json');
}

/* ---------------- backups ---------------- */

export interface BackupInfo {
  id: string;
  savedAt: number;
  kind: 'manual' | 'auto';
}

/** A gzipped SaveFile. Backups made before compression (or where the browser lacks it) are plain SaveFiles. */
interface CompressedBackup {
  format: 'tidy-isles-gzip';
  savedAt: number;
  data: Uint8Array<ArrayBuffer>;
}

function isCompressedBackup(x: unknown): x is CompressedBackup {
  return isPlainObject(x) && x.format === 'tidy-isles-gzip' && typeof x.savedAt === 'number' && ArrayBuffer.isView(x.data);
}

function backupKind(key: string): BackupInfo['kind'] | null {
  if (key.startsWith(BACKUP_PREFIX) || key === LEGACY_BACKUP_KEY) return 'manual';
  return key.startsWith(AUTO_PREFIX) ? 'auto' : null;
}

let lastBackupStamp = 0;
/** Bumped by the test reset: background work started before it must not write any more. */
let epoch = 0;
/** Backup housekeeping started by loadGame. It runs behind the first frame; anything that reads backups waits for it. */
let maintenance: Promise<void> = Promise.resolve();

async function putBackup(key: string, text: string, savedAt: number): Promise<void> {
  const started = epoch;
  const data = await gzip(text);
  if (epoch !== started) return;
  const record: unknown = data ? ({ format: 'tidy-isles-gzip', savedAt, data } satisfies CompressedBackup) : JSON.parse(text);
  try {
    await idbPut(key, record);
  } catch (err) {
    if (!isQuotaError(err)) throw err;
    await makeRoom();
    await idbPut(key, record);
  }
}

async function readBackup(key: string): Promise<StoredSave | undefined> {
  try {
    const raw = await idbGet<unknown>(key);
    const file: unknown = isCompressedBackup(raw) ? JSON.parse(await gunzip(raw.data)) : raw;
    return isSaveFile(file) ? file : undefined;
  } catch {
    return undefined;
  }
}

/** Back up the current state, or the given copy. False if it could not be stored. */
async function writeBackup(file?: SaveFile): Promise<boolean> {
  try {
    // Strictly increasing, zero-padded stamps: keys stay sortable and two quick backups never collide.
    const stamp = (lastBackupStamp = Math.max(Date.now(), lastBackupStamp + 1));
    const copy = file ?? { ...buildSaveFile(), savedAt: stamp };
    const text = JSON.stringify(copy);
    await maintenance;
    await putBackup(`${BACKUP_PREFIX}${String(stamp).padStart(15, '0')}`, text, copy.savedAt);
    await pruneBackups(MAX_BACKUP_BYTES);
    return true;
  } catch (err) {
    console.warn('[save] backup failed', err);
    return false;
  }
}

interface BackupSize {
  id: string;
  kind: BackupInfo['kind'];
  savedAt: number;
  bytes: number;
}

async function measureBackups(): Promise<BackupSize[]> {
  const out: BackupSize[] = [];
  for (const id of await idbKeys()) {
    const kind = backupKind(id);
    if (!kind) continue;
    const raw = await idbGet<unknown>(id);
    if (isCompressedBackup(raw)) out.push({ id, kind, savedAt: raw.savedAt, bytes: raw.data.byteLength });
    else if (isSaveFile(raw)) out.push({ id, kind, savedAt: raw.savedAt, bytes: JSON.stringify(raw).length });
  }
  // Newest first. Keys of one kind sort by the time the backup was made.
  return out.sort((a, b) => (a.id < b.id ? 1 : -1));
}

/** Drop the oldest backups beyond the per-kind counts and the byte cap; the newest of each kind always stays. */
async function pruneBackups(maxBytes: number): Promise<void> {
  const all = await measureBackups();
  const keep: BackupSize[] = [];
  for (const kind of ['manual', 'auto'] as const) {
    keep.push(...all.filter((b) => b.kind === kind).slice(0, kind === 'manual' ? MAX_BACKUPS : MAX_AUTO_BACKUPS));
  }
  let total = keep.reduce((sum, b) => sum + b.bytes, 0);
  const newest = new Set([keep.find((b) => b.kind === 'manual')?.id, keep.find((b) => b.kind === 'auto')?.id]);
  const kept = new Set(keep.map((b) => b.id));
  for (const b of [...keep].sort((x, y) => x.savedAt - y.savedAt)) {
    if (total <= maxBytes) break;
    if (newest.has(b.id)) continue;
    kept.delete(b.id);
    total -= b.bytes;
  }
  for (const b of all) if (!kept.has(b.id)) await idbDelete(b.id);
}

/** Storage is full: give the live save the space of all but the newest backup of each kind. */
async function makeRoom(): Promise<void> {
  try {
    await pruneBackups(0);
  } catch {
    /* best-effort */
  }
}

/** After a load: take today's automatic backup, compress backups stored by older versions, and keep to the limits. */
async function tidyBackups(today: { text: string; savedAt: number } | null): Promise<void> {
  const started = epoch;
  try {
    if (today) {
      const d = new Date(today.savedAt || Date.now());
      const key = `${AUTO_PREFIX}${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      await putBackup(key, today.text, today.savedAt);
    }
    for (const id of await idbKeys()) {
      if (epoch !== started) return;
      if (!backupKind(id)) continue;
      const raw = await idbGet<unknown>(id);
      if (isSaveFile(raw)) await putBackup(id, JSON.stringify(raw), raw.savedAt);
    }
    if (epoch === started) await pruneBackups(MAX_BACKUP_BYTES);
  } catch (err) {
    console.warn('[save] backup housekeeping failed', err);
  }
}

/** Backups available to restore, newest first (taken before imports/resets/restores, plus one per day). */
export async function listBackups(): Promise<BackupInfo[]> {
  try {
    await maintenance;
    const all = await measureBackups();
    return all.map(({ id, savedAt, kind }) => ({ id, savedAt, kind })).sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

/* ---------------- storage space ---------------- */

export interface StorageStatus {
  usage: number;
  quota: number;
  /** True only when there is a real risk of running out soon. */
  nearFull: boolean;
}

/** Below this much free space a save plus its backups may stop fitting. */
const LOW_SPACE_BYTES = 25 * 1024 * 1024;

/** How much room the browser gives this site, or null where it does not say. */
export async function getStorageStatus(): Promise<StorageStatus | null> {
  try {
    const est = await storageEstimate();
    if (!est || !est.quota) return null;
    const { usage, quota } = est;
    return { usage, quota, nearFull: quota - usage < LOW_SPACE_BYTES || usage / quota > 0.95 };
  } catch {
    return null;
  }
}

/* ---------------- import, reset, restore ---------------- */

/** Migrate and validate a whole file before touching any state. Throws a friendly Error. */
function prepareImport(parsed: unknown): { file: SaveFile; prepared: Prepared[] } {
  if (!isSaveFile(parsed)) throw new Error('That file is not a Tidy Isles save.');
  if (!isPlainObject(parsed.slices)) throw new Error('That save file is damaged (no data inside).');
  if (isFromNewerVersion(parsed)) throw new Error('That save is from a newer version of Tidy Isles.');
  for (const required of REQUIRED_SLICES) {
    if (slices.has(required) && !isPlainObject(parsed.slices[required])) {
      throw new Error('That save file is incomplete, so nothing was changed.');
    }
  }
  const prepared = prepareFile(parsed);
  if (prepared.some((p) => p.kind === 'failed' || (p.kind === 'reset' && parsed.slices[p.slice.key] !== undefined))) {
    throw new Error('That save file is damaged, so nothing was changed.');
  }
  return { file: parsed, prepared };
}

/** Apply a whole file or nothing: on any slice failure the previous state is put back. */
function applyAllOrNothing({ file, prepared }: ReturnType<typeof prepareImport>): void {
  const before = buildSaveFile();
  if (applyPrepared(file, prepared).length > 0) {
    applySaveFile(before);
    throw new Error('That save file could not be loaded, so nothing was changed.');
  }
}

const NO_BACKUP = 'A backup of your current island could not be stored, so nothing was changed. Free up a little space or export a copy first.';

/** Before replacing the state: take over what another tab saved meanwhile, then back everything up. */
async function backUpBeforeReplacing(): Promise<boolean> {
  await syncFromDisk();
  return !frozen && (await writeBackup());
}

/** Import a JSON save string. Keeps a backup of the previous save. Throws a friendly Error on invalid input. */
export async function importSaveJson(json: string): Promise<void> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('That file is not a valid save (could not read JSON).');
  }
  const incoming = prepareImport(parsed);
  if (!(await backUpBeforeReplacing())) throw new Error(NO_BACKUP);
  applyAllOrNothing(incoming);
  // Listeners may fix up state (free unlocks, obstacles); emit first so the written save includes it.
  bus.emit('save:imported', {});
  await queueWrite(true);
}

/** Wipe everything and start a fresh game (previous save kept as a backup; without one, nothing is wiped). */
export async function resetGame(): Promise<void> {
  if (!(await backUpBeforeReplacing())) {
    if (!frozen) notify({ kind: 'backup-failed', message: NO_BACKUP, action: 'export' });
    return;
  }
  resetAllSlices();
  // Listeners grant the fresh-game starter items; emit first so the written save already contains them.
  bus.emit('save:reset', {});
  await queueWrite(true);
}

/**
 * Restore a backup (the newest one by default). The current state is backed up first, and the
 * restored backup is kept, so a restore can itself be undone. Returns false if there is none.
 */
export async function restoreBackup(id?: string): Promise<boolean> {
  const target = id ?? (await listBackups())[0]?.id;
  if (!target) return false;
  const backup = await readBackup(target);
  if (!backup) return false;
  try {
    const incoming = prepareImport(backup);
    if (!(await backUpBeforeReplacing())) return false;
    applyAllOrNothing(incoming);
  } catch {
    return false;
  }
  bus.emit('save:imported', {});
  await queueWrite(true);
  return true;
}

/** Test helper: forget loaded state (does not touch IndexedDB). */
export function __resetSaveSystemForTests(): void {
  loaded = false;
  dirty = false;
  knownRev = 0;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  lastWrite = Promise.resolve();
  maintenance = Promise.resolve();
  epoch++;
  frozen = false;
  foreign = {};
  ownsJournal = false;
  writesInFlight = 0;
  failedWrites = 0;
  toldAboutFailure = false;
  heldNotices = [];
  try {
    channel?.close();
  } catch {
    /* ignore */
  }
  channel = null;
  closeDb();
  dropWorker();
  workerOff = false;
  workerFailures = 0;
  patchedOnDisk = false;
}

if (typeof window !== 'undefined') {
  const flush = () => {
    if (!loaded || frozen) return;
    if (dirty || saveTimer || writesInFlight > 0) {
      // Synchronous journal first: an async IndexedDB write may not commit before the page dies.
      writeJournal();
      void queueWrite(true);
    }
  };
  // Leaving the screen in any way (tab hidden, phone locked, app switched, page closed): src/core/platform.ts.
  onAppPause(() => {
    flush();
    // Behind any write that is still running; does nothing if that one was whole.
    if (patchedOnDisk || writesInFlight > 0) lastWrite = lastWrite.then(settleSave).catch((err) => console.warn('[save] settling failed', err));
    // The native app keeps a second copy outside the web view's storage (docs/IOS.md). Nothing to do on the web.
    if (loaded && !frozen && mirrorStale && canMirrorSave()) {
      mirrorStale = false;
      void mirrorSave(exportSaveJson());
    }
  });
  window.addEventListener('beforeunload', flush);
  onAppResume(() => void syncFromDisk());
  window.addEventListener('focus', () => void syncFromDisk());
}
