/**
 * Save system: a registry of persistable slices, autosaved to IndexedDB, with JSON export/import.
 * OWNER: lead (src/core).
 *
 * Data-safety rules (this holds a person's real to-do list):
 *  - A failed READ is never treated as "no save": boot stops with SaveLoadError and nothing is written.
 *  - Every write carries a revision checked inside the write transaction, so two tabs can't silently
 *    overwrite each other; tabs re-sync through a BroadcastChannel.
 *  - On pagehide the state is journaled synchronously to localStorage and recovered on the next boot.
 *  - Unreadable saves are quarantined (never overwritten blindly); imports are all-or-nothing.
 *  - Rotating backups before every import/reset/restore plus one automatic backup per day.
 *
 * Each module registers its slice once at import time via `registerSlice` and calls `markDirty()`
 * (or uses `persistStore` which subscribes a zustand store) whenever its persisted state changes.
 */
import { bus } from './events';
import { SAVE_VERSION, type SaveFile } from './types';

export interface SliceDef<T> {
  /** Unique key, e.g. 'quests', 'progression'. */
  key: string;
  /** Bump when the slice's data shape changes; `migrate` receives the old version. */
  version: number;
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
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let loaded = false;
let suspend = 0;

const DB_NAME = 'tidy-isles';
const STORE = 'saves';
const KEY = 'main';
const LEGACY_BACKUP_KEY = 'backup';
const BACKUP_PREFIX = 'backup:';
const AUTO_PREFIX = 'auto:';
const CORRUPT_PREFIX = 'corrupt:';
const MAX_BACKUPS = 5;
const MAX_AUTO_BACKUPS = 3;
const MAX_CORRUPT = 3;
const JOURNAL_KEY = 'tidy-isles-journal';
const LEGACY_FALLBACK_KEY = 'tidy-isles-fallback';
const CHANNEL = 'tidy-isles-save';
/** Short debounce: a person's to-do list must hit disk almost immediately. */
const AUTOSAVE_DELAY_MS = 150;

export function registerSlice<T>(def: SliceDef<T>): void {
  if (slices.has(def.key)) {
    // HMR re-registration replaces the old definition.
    slices.delete(def.key);
  }
  slices.set(def.key, def as SliceDef<unknown>);
}

export function getRegisteredSliceKeys(): string[] {
  return [...slices.keys()];
}

/** Mark persisted state as changed; schedules a debounced autosave. No-op until the save is loaded. */
export function markDirty(): void {
  if (!loaded || suspend > 0) return;
  dirty = true;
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

export function buildSaveFile(): SaveFile {
  const out: SaveFile = { game: 'tidy-isles', version: SAVE_VERSION, savedAt: Date.now(), slices: {} };
  for (const s of slices.values()) {
    out.slices[s.key] = { version: s.version, data: s.serialize() };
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

/**
 * Apply a save file to all registered slices. Slices missing from the file are reset.
 * Returns the keys of slices whose data was present but rejected (they are reset).
 */
export function applySaveFile(file: SaveFile): string[] {
  const failed: string[] = [];
  withoutAutosave(() => {
    for (const s of slices.values()) {
      const entry = file.slices[s.key];
      if (!entry) {
        s.reset();
        continue;
      }
      if (!isPlainObject(entry) || !sliceAccepts(s, entry.data)) {
        failed.push(s.key);
        s.reset();
        continue;
      }
      try {
        s.hydrate(entry.data, typeof entry.version === 'number' ? entry.version : 1);
      } catch (err) {
        console.error(`[save] hydrate failed for slice "${s.key}"`, err);
        failed.push(s.key);
        s.reset();
      }
    }
  });
  return failed;
}

/** Thrown by loadGame when the save could not be read. Nothing has been written; retrying is safe. */
export class SaveLoadError extends Error {
  readonly reason: 'read-failed' | 'newer-version';
  constructor(reason: 'read-failed' | 'newer-version', message: string) {
    super(message);
    this.name = 'SaveLoadError';
    this.reason = reason;
  }
}

type StoredSave = SaveFile & { rev?: number };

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

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, done: (value: T) => void, tx: IDBTransaction) => void): Promise<T> {
  const attempt = async (): Promise<T> => {
    const db = await openDb();
    return new Promise<T>((resolve, reject) => {
      let result: T | undefined;
      let tx: IDBTransaction;
      try {
        tx = db.transaction(STORE, mode);
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      tx.oncomplete = () => resolve(result as T);
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
      run(tx.objectStore(STORE), (v) => (result = v), tx);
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

async function pruneKeys(prefix: string, keep: number): Promise<void> {
  const keys = (await idbKeys()).filter((k) => k.startsWith(prefix)).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - keep))) await idbDelete(k);
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/* ---------------- revisions & cross-tab sync ---------------- */

/** Revision of the save this tab's state is based on. */
let knownRev = 0;
let channel: BroadcastChannel | null = null;
let syncing = false;

type WriteResult = { ok: true } | { ok: false; current: StoredSave };

/** Write the main save only if nobody else wrote a newer revision since we last read. */
function putMainChecked(file: SaveFile): Promise<WriteResult> {
  return withStore<WriteResult>('readwrite', (store, done) => {
    const req = store.get(KEY);
    req.onsuccess = () => {
      const cur = req.result as StoredSave | undefined;
      const curRev = cur && typeof cur.rev === 'number' ? cur.rev : 0;
      if (cur && isSaveFile(cur) && curRev > knownRev) {
        done({ ok: false, current: cur });
        return;
      }
      const next: StoredSave = { ...file, rev: Math.max(knownRev, curRev) + 1 };
      store.put(next, KEY);
      knownRev = next.rev ?? knownRev + 1;
      done({ ok: true });
    };
  });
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

/** Replace in-memory state with a newer save from disk (written by another tab). */
function adoptFromDisk(file: StoredSave): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  dirty = false;
  knownRev = typeof file.rev === 'number' ? file.rev : knownRev;
  applySaveFile(file);
  withoutAutosave(() => bus.emit('save:imported', {}));
  onExternalSync?.();
}

/** If another tab saved a newer revision, adopt it. Safe to call any time after load. */
export async function syncFromDisk(): Promise<boolean> {
  if (!loaded || syncing) return false;
  syncing = true;
  try {
    const cur = await idbGet<StoredSave>(KEY);
    const rev = cur && typeof cur.rev === 'number' ? cur.rev : 0;
    if (cur && isSaveFile(cur) && rev > knownRev) {
      adoptFromDisk(cur);
      return true;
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

function writeJournal(): void {
  if (!loaded || typeof localStorage === 'undefined') return;
  try {
    const file: StoredSave = { ...buildSaveFile(), rev: knownRev + 1 };
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(file));
  } catch {
    /* quota or unavailable: the IndexedDB write below is still attempted */
  }
}

function clearJournal(): void {
  try {
    localStorage.removeItem(JOURNAL_KEY);
  } catch {
    /* ignore */
  }
}

function readLocal(key: string): StoredSave | undefined {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    if (!raw) return undefined;
    const parsed: unknown = JSON.parse(raw);
    return isSaveFile(parsed) ? (parsed as StoredSave) : undefined;
  } catch {
    return undefined;
  }
}

/* ---------------- public lifecycle ---------------- */

let lastWrite: Promise<void> = Promise.resolve();

export async function saveNow(): Promise<void> {
  if (!loaded) return;
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  dirty = false;
  lastWrite = lastWrite
    .catch(() => undefined)
    .then(async () => {
      const file = buildSaveFile();
      const res = await putMainChecked(file);
      if (res.ok) {
        if (!dirty) clearJournal();
        notifyOtherTabs();
        bus.emit('save:written', { at: file.savedAt });
      } else {
        // Another tab saved first. Its state wins; this tab re-syncs instead of overwriting it.
        adoptFromDisk(res.current);
      }
    })
    .catch((err) => {
      console.error('[save] write failed', err);
      dirty = true;
      writeJournal();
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

async function quarantine(raw: unknown): Promise<void> {
  try {
    await idbPut(`${CORRUPT_PREFIX}${new Date().toISOString()}`, raw);
    await pruneKeys(CORRUPT_PREFIX, MAX_CORRUPT);
  } catch {
    /* best-effort */
  }
}

async function autoBackup(file: StoredSave): Promise<void> {
  try {
    const d = new Date(file.savedAt || Date.now());
    const key = `${AUTO_PREFIX}${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await idbPut(key, file);
    await pruneKeys(AUTO_PREFIX, MAX_AUTO_BACKUPS);
  } catch {
    /* best-effort */
  }
}

function requestPersistentStorage(): void {
  try {
    void navigator.storage?.persist?.().catch(() => undefined);
  } catch {
    /* unsupported */
  }
}

/**
 * Load the save (or start fresh). Must be called once at boot after all slices registered.
 * Throws SaveLoadError (and writes NOTHING) if the save exists but cannot be read.
 */
export async function loadGame(): Promise<{ fresh: boolean }> {
  let disk: StoredSave | undefined;
  let readFailed = false;
  try {
    disk = await readMainWithRetry();
  } catch (err) {
    console.warn('[save] IndexedDB read failed', err);
    readFailed = true;
  }

  const journal = readLocal(JOURNAL_KEY);
  const legacy = readLocal(LEGACY_FALLBACK_KEY);

  const diskValid = !!disk && isSaveFile(disk);
  if (disk && !diskValid) await quarantine(disk);

  let file: StoredSave | undefined = diskValid ? disk : undefined;
  let fromJournal = false;
  if (journal) {
    const jr = journal.rev ?? 0;
    const dr = file?.rev ?? 0;
    if (!file || jr > dr || (jr === dr && journal.savedAt > file.savedAt)) {
      file = journal;
      fromJournal = true;
    }
  }
  if (!file && legacy) {
    file = legacy;
    fromJournal = true;
  }

  if (!file && readFailed) {
    throw new SaveLoadError('read-failed', 'Your save could not be read from this device’s storage.');
  }
  if (file && file.version > SAVE_VERSION) {
    throw new SaveLoadError('newer-version', 'This save was made by a newer version of Tidy Isles.');
  }

  const fresh = !file;
  knownRev = diskValid && disk ? (disk.rev ?? 0) : 0;
  if (!file) {
    withoutAutosave(() => {
      for (const s of slices.values()) s.reset();
    });
  } else {
    const failed = applySaveFile(file);
    if (failed.length > 0) await quarantine(file);
    else if (!readFailed) await autoBackup(file);
  }
  loaded = true;
  attachChannel();
  requestPersistentStorage();
  bus.emit('save:loaded', { fresh });
  if (!readFailed && (fresh || fromJournal)) await saveNow();
  return { fresh };
}

export function isLoaded(): boolean {
  return loaded;
}

export function hasPendingChanges(): boolean {
  return dirty;
}

/** Serialize the current game as pretty JSON. */
export function exportSaveJson(): string {
  return JSON.stringify(buildSaveFile(), null, 2);
}

/** Trigger a browser download of the save. */
export function downloadSave(): void {
  const blob = new Blob([exportSaveJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  a.href = url;
  a.download = `tidy-isles-save-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------------- backups ---------------- */

export interface BackupInfo {
  id: string;
  savedAt: number;
  kind: 'manual' | 'auto';
}

let lastBackupStamp = 0;

async function writeBackup(): Promise<void> {
  try {
    // Strictly increasing, zero-padded stamps: keys stay sortable and two quick backups never collide.
    const stamp = (lastBackupStamp = Math.max(Date.now(), lastBackupStamp + 1));
    await idbPut(`${BACKUP_PREFIX}${String(stamp).padStart(15, '0')}`, { ...buildSaveFile(), savedAt: stamp });
    await pruneKeys(BACKUP_PREFIX, MAX_BACKUPS);
  } catch {
    /* backup is best-effort */
  }
}

/** Backups available to restore, newest first (taken before imports/resets/restores, plus one per day). */
export async function listBackups(): Promise<BackupInfo[]> {
  const out: BackupInfo[] = [];
  let keys: string[] = [];
  try {
    keys = await idbKeys();
  } catch {
    return out;
  }
  for (const k of keys) {
    const kind = k.startsWith(BACKUP_PREFIX) || k === LEGACY_BACKUP_KEY ? 'manual' : k.startsWith(AUTO_PREFIX) ? 'auto' : null;
    if (!kind) continue;
    const f = await idbGet<SaveFile>(k).catch(() => undefined);
    if (f && isSaveFile(f)) out.push({ id: k, savedAt: f.savedAt, kind });
  }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}

/** Validate a whole file before touching any state. Throws a friendly Error. */
function assertImportable(parsed: unknown): asserts parsed is SaveFile {
  if (!isSaveFile(parsed)) throw new Error('That file is not a Tidy Isles save.');
  if (parsed.version > SAVE_VERSION) throw new Error('That save is from a newer version of Tidy Isles.');
  if (!isPlainObject(parsed.slices)) throw new Error('That save file is damaged (no data inside).');
  for (const required of ['quests', 'progression']) {
    if (slices.has(required) && !isPlainObject(parsed.slices[required])) {
      throw new Error('That save file is incomplete, so nothing was changed.');
    }
  }
  for (const s of slices.values()) {
    const entry: unknown = parsed.slices[s.key];
    if (entry === undefined) continue;
    if (!isPlainObject(entry) || !sliceAccepts(s, entry.data)) {
      throw new Error('That save file is damaged, so nothing was changed.');
    }
  }
}

/** Apply a whole file or nothing: on any slice failure the previous state is put back. */
function applyAllOrNothing(file: SaveFile): void {
  const before = buildSaveFile();
  const failed = applySaveFile(file);
  if (failed.length > 0) {
    applySaveFile(before);
    throw new Error('That save file could not be loaded, so nothing was changed.');
  }
}

/** Import a JSON save string. Keeps a backup of the previous save. Throws a friendly Error on invalid input. */
export async function importSaveJson(json: string): Promise<void> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('That file is not a valid save (could not read JSON).');
  }
  assertImportable(parsed);
  await writeBackup();
  applyAllOrNothing(parsed);
  // Listeners may fix up state (free unlocks, obstacles); emit first so the written save includes it.
  bus.emit('save:imported', {});
  await saveNow();
}

/** Wipe everything and start a fresh game (previous save kept as a backup). */
export async function resetGame(): Promise<void> {
  await writeBackup();
  withoutAutosave(() => {
    for (const s of slices.values()) s.reset();
  });
  // Listeners grant the fresh-game starter items; emit first so the written save already contains them.
  bus.emit('save:reset', {});
  await saveNow();
}

/**
 * Restore a backup (the newest one by default). The current state is backed up first, and the
 * restored backup is kept, so a restore can itself be undone. Returns false if there is none.
 */
export async function restoreBackup(id?: string): Promise<boolean> {
  const target = id ?? (await listBackups())[0]?.id;
  if (!target) return false;
  const backup = await idbGet<SaveFile>(target).catch(() => undefined);
  if (!backup || !isSaveFile(backup)) return false;
  try {
    assertImportable(backup);
  } catch {
    return false;
  }
  await writeBackup();
  try {
    applyAllOrNothing(backup);
  } catch {
    return false;
  }
  bus.emit('save:imported', {});
  await saveNow();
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
  try {
    channel?.close();
  } catch {
    /* ignore */
  }
  channel = null;
  closeDb();
}

if (typeof window !== 'undefined') {
  const flush = () => {
    if (!loaded) return;
    if (dirty || saveTimer) {
      // Synchronous journal first: an async IndexedDB write may not commit before the page dies.
      writeJournal();
      void saveNow();
    }
  };
  window.addEventListener('pagehide', flush);
  window.addEventListener('beforeunload', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
    else void syncFromDisk();
  });
  window.addEventListener('focus', () => void syncFromDisk());
}
