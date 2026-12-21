/**
 * Save system: a registry of persistable slices, autosaved to IndexedDB, with JSON export/import.
 * OWNER: lead (src/core).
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
const BACKUP_KEY = 'backup';
const AUTOSAVE_DELAY_MS = 600;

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

/** Apply a save file to all registered slices. Slices missing from the file are reset. */
export function applySaveFile(file: SaveFile): void {
  withoutAutosave(() => {
    for (const s of slices.values()) {
      const entry = file.slices[s.key];
      if (entry && (!s.validate || s.validate(entry.data))) {
        try {
          s.hydrate(entry.data, entry.version);
        } catch (err) {
          console.error(`[save] hydrate failed for slice "${s.key}", resetting`, err);
          s.reset();
        }
      } else {
        s.reset();
      }
    }
  });
}

/* ---------------- IndexedDB ---------------- */

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function idbPut(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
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
  const file = buildSaveFile();
  lastWrite = lastWrite
    .catch(() => undefined)
    .then(() => idbPut(KEY, file))
    .then(() => bus.emit('save:written', { at: file.savedAt }))
    .catch((err) => {
      console.error('[save] write failed', err);
      try {
        localStorage.setItem('tidy-isles-fallback', JSON.stringify(file));
      } catch {
        /* storage full or unavailable; nothing else we can do */
      }
    });
  return lastWrite;
}

/** Load the save (or start fresh). Must be called once at boot after all slices registered. */
export async function loadGame(): Promise<{ fresh: boolean }> {
  let file: SaveFile | undefined;
  try {
    file = await idbGet<SaveFile>(KEY);
  } catch (err) {
    console.warn('[save] IndexedDB read failed, trying fallback', err);
  }
  if (!file) {
    try {
      const raw = localStorage.getItem('tidy-isles-fallback');
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isSaveFile(parsed)) file = parsed;
      }
    } catch {
      /* ignore */
    }
  }
  const fresh = !file || !isSaveFile(file);
  if (fresh) {
    withoutAutosave(() => {
      for (const s of slices.values()) s.reset();
    });
  } else {
    applySaveFile(file as SaveFile);
  }
  loaded = true;
  bus.emit('save:loaded', { fresh });
  if (fresh) await saveNow();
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

/** Import a JSON save string. Keeps a backup of the previous save. Throws a friendly Error on invalid input. */
export async function importSaveJson(json: string): Promise<void> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('That file is not a valid save (could not read JSON).');
  }
  if (!isSaveFile(parsed)) throw new Error('That file is not a Tidy Isles save.');
  if (parsed.version > SAVE_VERSION) throw new Error('That save is from a newer version of Tidy Isles.');
  try {
    await idbPut(BACKUP_KEY, buildSaveFile());
  } catch {
    /* backup is best-effort */
  }
  applySaveFile(parsed);
  // Listeners may fix up state (free unlocks, obstacles); emit first so the written save includes it.
  bus.emit('save:imported', {});
  await saveNow();
}

/** Wipe everything and start a fresh game (previous save kept as backup). */
export async function resetGame(): Promise<void> {
  try {
    await idbPut(BACKUP_KEY, buildSaveFile());
  } catch {
    /* best-effort */
  }
  withoutAutosave(() => {
    for (const s of slices.values()) s.reset();
  });
  // Listeners grant the fresh-game starter items; emit first so the written save already contains them.
  bus.emit('save:reset', {});
  await saveNow();
}

/** Restore the backup written before the last import/reset. Returns false if none. */
export async function restoreBackup(): Promise<boolean> {
  const backup = await idbGet<SaveFile>(BACKUP_KEY).catch(() => undefined);
  if (!backup || !isSaveFile(backup)) return false;
  applySaveFile(backup);
  bus.emit('save:imported', {});
  await saveNow();
  await idbDelete(BACKUP_KEY).catch(() => undefined);
  return true;
}

/** Test helper: forget loaded state (does not touch IndexedDB). */
export function __resetSaveSystemForTests(): void {
  loaded = false;
  dirty = false;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
}

if (typeof window !== 'undefined') {
  const flush = () => {
    if (dirty) void saveNow();
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}
