/** Failure paths: a person's to-do list must survive read errors, other tabs, bad imports and restores. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetSaveSystemForTests,
  buildSaveFile,
  importSaveJson,
  listBackups,
  loadGame,
  registerSlice,
  resetGame,
  restoreBackup,
  SaveLoadError,
  saveNow,
  setExternalSyncListener,
  syncFromDisk
} from './save';

let state = { n: 0 };

registerSlice<{ n: number }>({
  key: 'safety',
  version: 1,
  serialize: () => ({ ...state }),
  hydrate: (d) => {
    state = { n: d.n };
  },
  reset: () => {
    state = { n: 0 };
  },
  validate: (d) => typeof (d as { n?: unknown }).n === 'number'
});

function wipeDb(): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase('tidy-isles');
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

describe('save safety', () => {
  beforeEach(async () => {
    __resetSaveSystemForTests();
    localStorage.clear();
    await wipeDb();
    state = { n: 0 };
  });

  it('a failed read at boot never overwrites the existing save', async () => {
    await loadGame();
    state.n = 9;
    await saveNow();
    __resetSaveSystemForTests();
    state = { n: 0 };

    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new DOMException('blocked', 'UnknownError');
    });
    await expect(loadGame()).rejects.toBeInstanceOf(SaveLoadError);
    open.mockRestore();

    __resetSaveSystemForTests();
    const again = await loadGame();
    expect(again.fresh).toBe(false);
    expect(state.n).toBe(9);
  });

  it('refuses to load a save from a newer version, and leaves it alone', async () => {
    await loadGame();
    state.n = 3;
    await saveNow();
    const file = { ...buildSaveFile(), version: 999, rev: 50 };
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('tidy-isles');
      req.onsuccess = () => {
        const tx = req.result.transaction('saves', 'readwrite');
        tx.objectStore('saves').put(file, 'main');
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
    __resetSaveSystemForTests();
    await expect(loadGame()).rejects.toMatchObject({ reason: 'newer-version' });
  });

  it('recovers changes journaled at page close that never reached IndexedDB', async () => {
    await loadGame();
    state.n = 1;
    await saveNow();
    const journal = { ...buildSaveFile(), rev: 999, savedAt: Date.now() + 1000 };
    journal.slices['safety']!.data = { n: 77 };
    localStorage.setItem('tidy-isles-journal', JSON.stringify(journal));
    __resetSaveSystemForTests();
    state = { n: 0 };
    await loadGame();
    expect(state.n).toBe(77);
  });

  it('a second tab cannot overwrite a newer save: it adopts it instead', async () => {
    await loadGame();
    state.n = 1;
    await saveNow();

    // "Tab B": a second copy of the save module with its own state, sharing the same IndexedDB.
    vi.resetModules();
    const other = await import('./save');
    let otherState = { n: 0 };
    other.registerSlice<{ n: number }>({
      key: 'safety',
      version: 1,
      serialize: () => ({ ...otherState }),
      hydrate: (d) => {
        otherState = { n: d.n };
      },
      reset: () => {
        otherState = { n: 0 };
      }
    });
    await other.loadGame();
    expect(otherState.n).toBe(1);
    otherState.n = 50;
    await other.saveNow();

    // Tab A is now stale. Its next save must not clobber B's.
    let synced = 0;
    setExternalSyncListener(() => synced++);
    state.n = 2;
    await saveNow();
    expect(state.n).toBe(50);
    expect(synced).toBe(1);
    setExternalSyncListener(null);

    otherState.n = 60;
    await other.saveNow();
    expect(await syncFromDisk()).toBe(true);
    expect(state.n).toBe(60);
    other.__resetSaveSystemForTests();
  });

  it('a damaged import changes nothing', async () => {
    await loadGame();
    state.n = 5;
    await saveNow();
    const bad = buildSaveFile();
    (bad.slices['safety'] as { data: unknown }).data = [];
    await expect(importSaveJson(JSON.stringify(bad))).rejects.toThrow();
    const bad2 = buildSaveFile();
    (bad2.slices['safety'] as { data: unknown }).data = { n: 'lots' };
    await expect(importSaveJson(JSON.stringify(bad2))).rejects.toThrow();
    expect(state.n).toBe(5);
  });

  it('reset keeps a backup, restore brings it back, and the restore can be undone', async () => {
    await loadGame();
    state.n = 12;
    await saveNow();
    await resetGame();
    expect(state.n).toBe(0);
    state.n = 4;
    await saveNow();

    const backups = await listBackups();
    const manual = backups.filter((b) => b.kind === 'manual');
    expect(manual.length).toBe(1);
    expect(await restoreBackup(manual[0]!.id)).toBe(true);
    expect(state.n).toBe(12);

    // The pre-restore island (n=4) is the newest backup now.
    const after = (await listBackups()).filter((b) => b.kind === 'manual');
    expect(after.length).toBe(2);
    expect(await restoreBackup(after[0]!.id)).toBe(true);
    expect(state.n).toBe(4);
  });

  it('keeps only the newest few manual backups', async () => {
    await loadGame();
    for (let i = 1; i <= 8; i++) {
      state.n = i;
      await resetGame();
    }
    const manual = (await listBackups()).filter((b) => b.kind === 'manual');
    expect(manual.length).toBe(5);
  });
});
