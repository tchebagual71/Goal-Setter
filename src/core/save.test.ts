import { describe, expect, it, beforeEach } from 'vitest';
import { __resetSaveSystemForTests, buildSaveFile, exportSaveJson, importSaveJson, isSaveFile, loadGame, registerSlice, saveNow } from './save';

let counter = { n: 0 };

registerSlice<{ n: number }>({
  key: 'test-counter',
  version: 1,
  serialize: () => ({ ...counter }),
  hydrate: (d) => {
    counter = { n: d.n };
  },
  reset: () => {
    counter = { n: 0 };
  }
});

describe('save system', () => {
  beforeEach(() => __resetSaveSystemForTests());

  it('starts fresh, persists, and reloads', async () => {
    const first = await loadGame();
    expect(first.fresh).toBe(true);
    counter.n = 7;
    await saveNow();
    counter.n = 0;
    __resetSaveSystemForTests();
    const second = await loadGame();
    expect(second.fresh).toBe(false);
    expect(counter.n).toBe(7);
  });

  it('exports and imports JSON', async () => {
    await loadGame();
    counter.n = 42;
    const json = exportSaveJson();
    expect(isSaveFile(JSON.parse(json))).toBe(true);
    counter.n = 1;
    await importSaveJson(json);
    expect(counter.n).toBe(42);
    expect(buildSaveFile().slices['test-counter'].data).toEqual({ n: 42 });
  });

  it('rejects invalid imports', async () => {
    await loadGame();
    await expect(importSaveJson('nope')).rejects.toThrow();
    await expect(importSaveJson('{"game":"other"}')).rejects.toThrow();
  });
});
