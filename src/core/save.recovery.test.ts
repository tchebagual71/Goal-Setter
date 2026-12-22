/** Migrations, journal precedence, full storage and backup limits. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetSaveSystemForTests,
  buildSaveFile,
  getStorageStatus,
  importSaveJson,
  isSaveFile,
  listBackups,
  loadGame,
  MAX_BACKUP_BYTES,
  markDirty,
  registerSlice,
  resetGame,
  restoreBackup,
  saveNow,
  setSaveNoticeListener,
  syncFromDisk,
  type SaveNotice
} from './save';
import { __resetNativePlatformForTests, installNativePlatform } from './platform';
import { pack } from './save-codec';
import type { SaveFile } from './types';

interface Todo {
  items: string[];
  blob?: string;
}
let todo: Todo = { items: [] };
let hydratedWith: number[] = [];
const steps: number[] = [];

/** Version 3 of a slice that began as `{ text: "a,b" }` (v1) and then `{ list: [...] }` (v2). */
registerSlice<Todo>({
  key: 'quests',
  version: 3,
  migrations: [
    {
      from: 1,
      up: (d) => {
        steps.push(1);
        const old = d as { text?: string; list?: string[] };
        if (typeof old.text !== 'string') throw new Error('no text');
        old.list = old.text.split(',');
        delete old.text;
        return old;
      }
    },
    {
      from: 2,
      up: (d) => {
        steps.push(2);
        return { items: (d as { list: string[] }).list };
      }
    }
  ],
  serialize: () => ({ ...todo }),
  hydrate: (d, version) => {
    hydratedWith.push(version);
    todo = { ...d };
  },
  reset: () => {
    todo = { items: [] };
  },
  validate: (d) => Array.isArray((d as Todo).items)
});

type Stored = SaveFile & { rev?: number; writer?: string; base?: number };

function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('tidy-isles', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('saves');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('saves', mode);
      const r = run(tx.objectStore('saves'));
      tx.oncomplete = () => {
        db.close();
        resolve(r.result);
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}
const put = (key: string, value: unknown) => store('readwrite', (s) => s.put(value, key));
const get = (key: string) => store<unknown>('readonly', (s) => s.get(key) as IDBRequest<unknown>);
const keys = async (prefix: string) => ((await store('readonly', (s) => s.getAllKeys())) as string[]).filter((k) => k.startsWith(prefix));

const T0 = 1_750_000_000_000;
function save(version: number, data: unknown, extra: Partial<Stored> = {}): Stored {
  return { game: 'tidy-isles', version: 1, savedAt: T0, slices: { quests: { version, data } }, ...extra };
}
const v3 = (item: string, extra: Partial<Stored> = {}) => save(3, { items: [item] }, extra);
const journal = (file: unknown) => localStorage.setItem('tidy-isles-journal', JSON.stringify(file));
const reboot = () => {
  __resetSaveSystemForTests();
  todo = { items: ['stale memory'] };
};

let notices: SaveNotice[] = [];

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  __resetSaveSystemForTests();
  localStorage.clear();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('tidy-isles');
    req.onsuccess = req.onerror = () => resolve();
  });
  todo = { items: [] };
  steps.length = 0;
  hydratedWith = [];
  notices = [];
  setSaveNoticeListener((n) => notices.push(n));
});

describe('slice migrations', () => {
  it('runs the steps in order on load, and hydrate only sees the current shape', async () => {
    await put('main', save(1, { text: 'milk,bread' }, { rev: 4 }));
    await loadGame();
    expect(steps).toEqual([1, 2]);
    expect(hydratedWith).toEqual([3]);
    expect(todo.items).toEqual(['milk', 'bread']);
    // The next write stores the new version.
    await saveNow();
    expect((await get('main')) as Stored).toMatchObject({ rev: 5, slices: { quests: { version: 3, data: { items: ['milk', 'bread'] } } } });
  });

  it('runs them on import too, and starts at the right step', async () => {
    await loadGame();
    await importSaveJson(JSON.stringify(save(2, { list: ['tea'] })));
    expect(steps).toEqual([2]);
    expect(todo.items).toEqual(['tea']);
  });

  it('a failed migration keeps the original bytes, writes nothing over the save, and can be retried', async () => {
    const original = save(1, { oops: 42 }, { rev: 7 });
    await put('main', original);
    for (let i = 0; i < 2; i++) {
      __resetSaveSystemForTests();
      await expect(loadGame()).rejects.toMatchObject({ reason: 'migration-failed' });
    }
    expect(await get('main')).toEqual(original);
    const kept = await keys('corrupt:');
    expect(kept).toHaveLength(1);
    expect(await get(kept[0]!)).toEqual(original);
  });

  it('a failed migration in an import changes nothing', async () => {
    await loadGame();
    todo.items = ['mine'];
    await expect(importSaveJson(JSON.stringify(save(1, { oops: 1 })))).rejects.toThrow(/nothing was changed/);
    expect(todo.items).toEqual(['mine']);
  });

  it('refuses a slice from a newer version without writing: at boot, on import, and from another tab', async () => {
    const newer = save(4, { future: true }, { rev: 9 });
    await put('main', newer);
    await expect(loadGame()).rejects.toMatchObject({ reason: 'newer-version' });
    expect(await get('main')).toEqual(newer);
    expect(await keys('')).toEqual(['main']);

    await put('main', v3('mine', { rev: 1 }));
    reboot();
    await loadGame();
    await expect(importSaveJson(JSON.stringify(newer))).rejects.toThrow(/newer version/);
    await put('main', newer);
    expect(await syncFromDisk()).toBe(false);
    todo.items.push('typed in the old tab');
    markDirty();
    await saveNow();
    expect(await get('main')).toEqual(newer);
    expect(todo.items).toEqual(['mine', 'typed in the old tab']);
    expect(notices.map((n) => n.kind)).toEqual(['newer-version']);
  });

  it('a path with a gap is rejected when the slice registers', () => {
    const def = { key: 'gap', serialize: () => ({}), hydrate: () => undefined, reset: () => undefined };
    expect(() => registerSlice({ ...def, version: 4, migrations: [{ from: 1, up: (d) => d }, { from: 3, up: (d) => d }] })).toThrow(/without gaps/);
    expect(() => registerSlice({ ...def, version: 4, migrations: [{ from: 2, up: (d) => d }] })).toThrow(/without gaps/);
  });

  it('carries slices it does not know along instead of dropping them', async () => {
    const file = v3('a', { rev: 1 });
    file.slices['seasons'] = { version: 2, data: { stamps: [1, 2] } };
    await put('main', file);
    await loadGame();
    await saveNow();
    expect(((await get('main')) as Stored).slices['seasons']).toEqual({ version: 2, data: { stamps: [1, 2] } });
    await resetGame();
    expect(buildSaveFile().slices['seasons']).toBeUndefined();
  });
});

describe('local copies never bring back older data', () => {
  it('a journal from before another tab’s save loses, even when it was written later; it is kept as a backup', async () => {
    // Both tabs were at revision 5. B saved revision 6; then A was closed with a pending change.
    await put('main', v3('from B', { rev: 6, writer: 'B', savedAt: T0 + 1000 }));
    journal(v3('from A', { rev: 6, base: 5, writer: 'A', savedAt: T0 + 2000 }));
    await loadGame();
    expect(todo.items).toEqual(['from B']);
    expect(localStorage.getItem('tidy-isles-journal')).toBeNull();

    const kept = (await listBackups()).find((b) => b.kind === 'manual')!;
    expect(await restoreBackup(kept.id)).toBe(true);
    expect(todo.items).toEqual(['from A']);
  });

  it('an old journal left behind is dropped without a trace', async () => {
    await put('main', v3('new', { rev: 9, writer: 'B', savedAt: T0 + 5000 }));
    journal(v3('ancient', { rev: 3, base: 2, writer: 'A' }));
    await loadGame();
    expect(todo.items).toEqual(['new']);
    expect((await listBackups()).filter((b) => b.kind === 'manual')).toEqual([]);
  });

  it('a journal without the new fields (older version) follows the same rule', async () => {
    await put('main', v3('disk', { rev: 6 }));
    journal(v3('behind', { rev: 6, savedAt: T0 - 1 }));
    await loadGame();
    expect(todo.items).toEqual(['disk']);
    reboot();
    journal(v3('continues', { rev: 8 }));
    await loadGame();
    expect(todo.items).toEqual(['continues']);
  });

  it('changes made while a write was still under way survive the page closing', async () => {
    // The write (revision 6) landed; the same tab's journal was written after it had started.
    await put('main', v3('first', { rev: 6, writer: 'A', savedAt: T0 }));
    journal(v3('first and second', { rev: 6, base: 5, writer: 'A', savedAt: T0 + 40 }));
    await loadGame();
    expect(todo.items).toEqual(['first and second']);
  });

  it('closing the page during a write leaves a journal behind', async () => {
    await loadGame();
    todo.items = ['just typed'];
    const writing = saveNow();
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem('tidy-isles-journal')).toContain('just typed');
    await writing;
    await saveNow();
    expect(localStorage.getItem('tidy-isles-journal')).toBeNull();
  });

  it('a packed journal is read back', async () => {
    await put('main', v3('disk', { rev: 2 }));
    journal(pack(v3('packed', { rev: 3, base: 2 })));
    await loadGame();
    expect(todo.items).toEqual(['packed']);
  });

  it('a big save is journaled in the packed form', async () => {
    await loadGame();
    todo.blob = 'long text '.repeat(150_000);
    (todo as Todo & { again?: string }).again = todo.blob;
    markDirty();
    window.dispatchEvent(new Event('pagehide'));
    const raw = localStorage.getItem('tidy-isles-journal')!;
    expect(raw.length).toBeLessThan(1_600_000);
    expect(JSON.parse(raw)).toMatchObject({ packed: 1 });
  });

  it('the legacy fallback never replaces a readable save, however recent it claims to be', async () => {
    await put('main', v3('disk', { rev: 6 }));
    localStorage.setItem('tidy-isles-fallback', JSON.stringify(v3('fallback', { savedAt: T0 + 9e9 })));
    await loadGame();
    expect(todo.items).toEqual(['disk']);
    expect(localStorage.getItem('tidy-isles-fallback')).toBeNull();
    expect((await listBackups()).filter((b) => b.kind === 'manual')).toHaveLength(1);
  });

  it('a failed read never falls back to a local copy, and leaves it in place', async () => {
    await put('main', v3('newer on disk', { rev: 6 }));
    journal(v3('older journal', { rev: 3, base: 2 }));
    localStorage.setItem('tidy-isles-fallback', JSON.stringify(v3('older fallback')));
    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new DOMException('blocked', 'UnknownError');
    });
    await expect(loadGame()).rejects.toMatchObject({ reason: 'read-failed' });
    open.mockRestore();
    reboot();
    await loadGame();
    expect(todo.items).toEqual(['newer on disk']);
  });

  it('a damaged main save is set aside and the most recent copy comes back', async () => {
    await put('main', v3('yesterday', { rev: 3 }));
    await loadGame();
    await listBackups();
    await put('main', { garbage: true });
    localStorage.setItem('tidy-isles-fallback', JSON.stringify(v3('years ago', { savedAt: T0 - 9e9 })));
    reboot();
    expect((await loadGame()).fresh).toBe(false);
    expect(todo.items).toEqual(['yesterday']);
    expect(notices.map((n) => n.kind)).toEqual(['recovered']);
    expect(await get((await keys('corrupt:'))[0]!)).toEqual({ garbage: true });
  });
});

describe('storage limits', () => {
  /** Real browsers throw this from `put` or abort the transaction with it. */
  const full = () => new DOMException('full', 'QuotaExceededError');

  it('says so once when storage is full, keeps the change in the journal, and recovers by itself', async () => {
    await loadGame();
    const realPut = IDBObjectStore.prototype.put;
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw full();
    });
    for (const item of ['one', 'two', 'three']) {
      todo.items.push(item);
      await saveNow();
    }
    expect(notices.map((n) => n.kind)).toEqual(['storage-full']);
    expect(notices[0]).toMatchObject({ action: 'export' });
    expect(localStorage.getItem('tidy-isles-journal')).toContain('three');

    spy.mockImplementation(realPut);
    await saveNow();
    expect(((await get('main')) as Stored).slices.quests!.data).toEqual({ items: ['one', 'two', 'three'] });
    expect(localStorage.getItem('tidy-isles-journal')).toBeNull();
    expect(notices).toHaveLength(1);
  });

  it('gives up old backups before giving up on the live save', async () => {
    await loadGame();
    for (const n of ['1', '2', '3']) {
      todo.items = [n];
      await resetGame();
    }
    expect(await keys('backup:')).toHaveLength(3);
    const realPut = IDBObjectStore.prototype.put;
    let failures = 1;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      if (failures-- > 0) throw full();
      return realPut.apply(this, args);
    });
    todo.items = ['kept'];
    await saveNow();
    expect(((await get('main')) as Stored).slices.quests!.data).toEqual({ items: ['kept'] });
    expect(await keys('backup:')).toHaveLength(1);
    expect(notices).toEqual([]);
  });

  it('an ordinary failed write is retried quietly before anyone is bothered', async () => {
    await loadGame();
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('hiccup', 'UnknownError');
    });
    await saveNow();
    expect(notices).toEqual([]);
    await saveNow();
    expect(notices.map((n) => n.kind)).toEqual(['write-failed']);
    spy.mockRestore();
  });

  it('never resets or imports when the promised backup cannot be made', async () => {
    await loadGame();
    todo.items = ['precious'];
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw full();
    });
    await resetGame();
    expect(todo.items).toEqual(['precious']);
    expect(notices.map((n) => n.kind)).toEqual(['backup-failed']);
    await expect(importSaveJson(JSON.stringify(v3('other')))).rejects.toThrow(/nothing was changed/);
    expect(todo.items).toEqual(['precious']);
  });

  it('stores backups compressed, and compresses the ones older versions left behind', async () => {
    await put('main', v3('x'.repeat(50_000), { rev: 1 }));
    await put('backup:000001700000000', v3('old backup'));
    await loadGame();
    expect(await listBackups()).toHaveLength(2);
    for (const k of [...(await keys('backup:')), ...(await keys('auto:'))]) {
      const raw = (await get(k)) as { data: Uint8Array };
      expect(isSaveFile(raw)).toBe(false);
      expect(raw.data.byteLength).toBeLessThan(1000);
    }
    expect(await restoreBackup('backup:000001700000000')).toBe(true);
    expect(todo.items).toEqual(['old backup']);
  });

  it('keeps all backups together under the byte cap, dropping the oldest first', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const big = 'x'.repeat(Math.ceil(MAX_BACKUP_BYTES / 3));
    for (let i = 1; i <= 4; i++) await put(`backup:00000170000000${i}`, v3(big, { savedAt: T0 + i }));
    await put('main', v3('small', { rev: 1, savedAt: T0 + 10 }));
    await loadGame();
    await listBackups();
    expect(await keys('backup:')).toEqual(['backup:000001700000003', 'backup:000001700000004']);
    expect(await keys('auto:')).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('only calls storage nearly full when it is', async () => {
    const estimate = vi.fn();
    vi.stubGlobal('navigator', { storage: { estimate } });
    const GB = 1024 ** 3;
    estimate.mockResolvedValue({ usage: 0.02 * GB, quota: 10 * GB });
    expect((await getStorageStatus())?.nearFull).toBe(false);
    estimate.mockResolvedValue({ usage: 9.99 * GB, quota: 10 * GB });
    expect((await getStorageStatus())?.nearFull).toBe(true);
    estimate.mockRejectedValue(new Error('no'));
    expect(await getStorageStatus()).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe('the copy a native shell keeps outside the web view', () => {
  const shell = (copy: string | null | Error) =>
    installNativePlatform({ readSaveMirror: () => (copy instanceof Error ? Promise.reject(copy) : Promise.resolve(copy)) });
  afterEach(() => __resetNativePlatformForTests());

  it('brings the island back when the web storage is empty, and says so', async () => {
    shell(JSON.stringify(v3('from the copy')));
    expect(await loadGame()).toEqual({ fresh: false });
    expect(todo.items).toEqual(['from the copy']);
    expect(notices.map((n) => n.kind)).toEqual(['recovered']);
    expect((await get('main')) as Stored).toMatchObject({ slices: { quests: { data: { items: ['from the copy'] } } } });
  });

  it('never outranks a save that is there', async () => {
    await put('main', v3('the save', { rev: 2 }));
    shell(JSON.stringify(v3('a later copy', { savedAt: T0 + 1000 })));
    await loadGame();
    expect(todo.items).toEqual(['the save']);
  });

  it('a missing, damaged or unreadable copy is a new game, not an error', async () => {
    for (const copy of [null, '{broken', new Error('no file')]) {
      __resetSaveSystemForTests();
      await store('readwrite', (s) => s.clear());
      shell(copy);
      expect(await loadGame()).toEqual({ fresh: true });
    }
  });

  it('a copy from a newer version is left alone', async () => {
    shell(JSON.stringify(save(9, { items: ['tomorrow'] })));
    await expect(loadGame()).rejects.toMatchObject({ reason: 'newer-version' });
  });
});
