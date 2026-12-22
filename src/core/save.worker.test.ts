/**
 * The live save written through the worker, and everything that can go wrong on the way. The worker here is the real
 * writer (save-writer.ts) behind a fake `Worker`, so a test can lose an answer, hold a write back or kill it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSaveWriter, type WriteReply, type WriteRequest } from './save-writer';
import type { SaveFile } from './types';

type Stored = SaveFile & { rev: number; writer: string };
type Behaviour =
  | 'ok'
  /** Never starts: blocked by a policy, or the file is gone after a deploy. */
  | 'blocked'
  /** Writes, but the answer is lost and the worker then dies. */
  | 'lost-answer'
  /** Holds every request until `release()`. */
  | 'held';

let behaviour: Behaviour = 'ok';
let requests: WriteRequest[] = [];
let held: (() => void)[] = [];
let alive: FakeWorker[] = [];

class FakeWorker {
  onmessage: ((e: { data: WriteReply }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  private dead = false;
  private write = createSaveWriter();
  private queue: Promise<void> = Promise.resolve();
  constructor() {
    alive.push(this);
    if (behaviour === 'blocked') setTimeout(() => this.onerror?.(), 0);
  }
  postMessage(message: WriteRequest): void {
    const req = structuredClone(message);
    requests.push(req);
    if (behaviour === 'blocked') return;
    const how = behaviour;
    const gate = how === 'held' ? new Promise<void>((r) => held.push(r)) : Promise.resolve();
    this.queue = this.queue.then(() => gate).then(async () => {
      if (this.dead) return;
      const reply = await this.write(req);
      if (this.dead) return;
      if (how === 'lost-answer') this.onerror?.();
      else this.onmessage?.({ data: structuredClone(reply) });
    });
  }
  terminate(): void {
    this.dead = true;
  }
}
const release = () => {
  for (const go of held.splice(0)) go();
};

/** One tab: its own copy of the save system (so its own tab id), with one immutable store in it. */
async function openTab() {
  vi.resetModules();
  const save = await import('./save');
  let state = { items: ['first'] as string[], meta: { count: 0 } };
  const seen: string[][] = [];
  save.registerSlice<typeof state>({
    key: 'quests',
    version: 1,
    serialize: () => state,
    hydrate: (d) => {
      state = d;
      seen.push([...d.items]);
    },
    reset: () => {
      state = { items: ['first'], meta: { count: 0 } };
    },
    validate: (d) => Array.isArray((d as typeof state).items)
  });
  await save.loadGame();
  return {
    save,
    seen,
    items: () => state.items,
    add: (item: string) => {
      state = { ...state, items: [...state.items, item] };
      save.markDirty();
    },
    /** What no store may do: change saved data in place. */
    mutate: () => {
      state.meta.count = 99;
    }
  };
}

function disk(): Promise<Stored> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('tidy-isles', 1);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const get = req.result.transaction('saves').objectStore('saves').get('main');
      get.onsuccess = () => {
        req.result.close();
        resolve(get.result as Stored);
      };
    };
  });
}
const stored = async () => ((await disk()).slices.quests!.data as { items: string[] }).items;

let visibility: DocumentVisibilityState = 'visible';
const JOURNAL = 'tidy-isles-journal';
const tabs: Awaited<ReturnType<typeof openTab>>[] = [];
const tab = async () => {
  const t = await openTab();
  tabs.push(t);
  return t;
};
const hide = () => {
  visibility = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
};
const settled = () => new Promise((r) => setTimeout(r, 60));

beforeEach(async () => {
  behaviour = 'ok';
  requests = [];
  held = [];
  alive = [];
  visibility = 'visible';
  localStorage.clear();
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('tidy-isles', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('saves');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction('saves', 'readwrite');
      tx.objectStore('saves').clear();
      tx.oncomplete = () => {
        req.result.close();
        resolve();
      };
    };
  });
});

afterEach(async () => {
  release();
  await settled();
  for (const t of tabs.splice(0)) t.save.__resetSaveSystemForTests();
  // A "killed" tab still finishes its last write here: let it, before the next test clears the disk.
  await settled();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('saving through the worker', () => {
  it('sends the whole save once, at boot, then only what changed, and stores the same record a direct write would', async () => {
    const t = await tab();
    t.add('second');
    await t.save.saveNow();
    t.add('third');
    await t.save.saveNow();
    expect(requests.map((r) => (r.prime ? 'prime' : r.full !== undefined ? 'whole' : 'patch'))).toEqual(['prime', 'patch', 'patch']);
    const viaWorker = await disk();
    expect(t.save.saveStats.viaWorker).toBe(2);
    hide();
    t.add('x');
    await t.save.saveNow();
    const direct = await disk();
    expect(requests).toHaveLength(3);
    expect(Object.keys(viaWorker).sort()).toEqual(Object.keys(direct).sort());
    expect(viaWorker.writer).toBe(direct.writer);
    expect(viaWorker.slices.quests).toEqual({ version: 1, data: { items: ['first', 'second', 'third'], meta: { count: 0 } } });
    expect(direct.rev).toBe(viaWorker.rev + 1);
  });

  it('writes directly when the worker cannot start, and soon stops trying', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    behaviour = 'blocked';
    const t = await tab();
    for (const item of ['a', 'b', 'c', 'd']) {
      t.add(item);
      await t.save.saveNow();
      expect((await stored()).at(-1)).toBe(item);
    }
    // At boot and for the first saves at most, not for every one.
    expect(alive.length).toBeLessThanOrEqual(3);
    expect(localStorage.getItem(JOURNAL)).toBeNull();
  });

  it('keeps what the player did after a write whose answer was lost', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    behaviour = 'lost-answer';
    const t = await tab();
    t.add('a');
    const write = t.save.saveNow();
    t.add('b');
    await write;
    // The record on disk is ahead of what the tab knew, but it is the tab's own.
    expect(t.items()).toEqual(['first', 'a', 'b']);
    await t.save.saveNow();
    expect(await stored()).toEqual(['first', 'a', 'b']);
    expect(t.seen).toEqual([]);
  });

  it('does not take its own unanswered write for news from another tab', async () => {
    const t = await tab();
    t.add('a');
    behaviour = 'held';
    const worker = () => alive[0]!;
    const write = t.save.saveNow();
    await settled();
    const deliver = worker().onmessage!;
    const late: { data: WriteReply }[] = [];
    worker().onmessage = (e) => late.push(e);
    behaviour = 'ok';
    release();
    await settled();
    expect(await stored()).toEqual(['first', 'a']);
    t.add('b');
    expect(await t.save.syncFromDisk()).toBe(false);
    expect(t.items()).toEqual(['first', 'a', 'b']);
    worker().onmessage = deliver;
    late.forEach((e) => deliver(e));
    await write;
    await t.save.saveNow();
  });

  it('keeps the journal until the last queued write has landed', async () => {
    const t = await tab();
    t.add('a');
    behaviour = 'held';
    const first = t.save.saveNow();
    await settled();
    t.add('b');
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem(JOURNAL)).toContain('"b"');
    const removed = vi.spyOn(Storage.prototype, 'removeItem');
    const { saveStats } = t.save;
    const before = saveStats.writes;
    const clearedAfter: number[] = [];
    removed.mockImplementation(() => void clearedAfter.push(saveStats.writes - before));
    behaviour = 'ok';
    release();
    await first;
    await settled();
    // Two writes were on their way; the first one landing must not take the journal with it.
    expect(clearedAfter).toEqual([2]);
    expect(await stored()).toEqual(['first', 'a', 'b']);
  });

  it('recovers from the journal when the page is killed with a write in flight', async () => {
    const t = await tab();
    t.add('a');
    await t.save.saveNow();
    behaviour = 'held';
    t.add('b');
    void t.save.saveNow();
    await settled();
    t.add('c');
    window.dispatchEvent(new Event('pagehide'));
    // Killed: the worker and everything queued behind it are gone.
    for (const w of alive) w.terminate();
    expect(await stored()).toEqual(['first', 'a']);
    behaviour = 'ok';
    const again = await tab();
    expect(again.items()).toEqual(['first', 'a', 'b', 'c']);
    expect(await stored()).toEqual(['first', 'a', 'b', 'c']);
  });

  it('goes the long way when the page closes, even if it still counts as visible', async () => {
    const t = await tab();
    t.add('a');
    window.dispatchEvent(new Event('pagehide'));
    await settled();
    expect(requests.filter((r) => !r.prime)).toHaveLength(0);
    expect(await stored()).toEqual(['first', 'a']);
  });

  it('never overwrites a newer save of another tab', async () => {
    const a = await tab();
    a.add('from a');
    await a.save.saveNow();
    const b = await tab();
    b.add('from b');
    await b.save.saveNow();
    a.add('late');
    await a.save.saveNow();
    expect(a.items()).toEqual(['first', 'from a', 'from b']);
    expect(await stored()).toEqual(['first', 'from a', 'from b']);
    // And it is back in step afterwards.
    a.add('next');
    await a.save.saveNow();
    expect(await stored()).toEqual(['first', 'from a', 'from b', 'next']);
  });

  it('import, reset and restore store the whole new state, and patches carry on from there', async () => {
    const t = await tab();
    t.add('mine');
    await t.save.saveNow();
    const exported = JSON.parse(t.save.exportSaveJson()) as SaveFile;
    exported.slices.quests = { version: 1, data: { items: ['imported'], meta: { count: 5 } } };
    const sent = requests.length;
    await t.save.importSaveJson(JSON.stringify(exported));
    expect(requests).toHaveLength(sent);
    expect(await stored()).toEqual(['imported']);
    t.add('after import');
    await t.save.saveNow();
    expect(await stored()).toEqual(['imported', 'after import']);
    await t.save.resetGame();
    expect(await stored()).toEqual(['first']);
    const newest = (await t.save.listBackups())[0]!;
    expect(await t.save.restoreBackup(newest.id)).toBe(true);
    expect(await stored()).toEqual(['imported', 'after import']);
    t.add('after restore');
    await t.save.saveNow();
    expect(await stored()).toEqual(['imported', 'after import', 'after restore']);
  });

  it('catches a store that changes saved data in place (test mode and development)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const t = await tab();
    t.add('a');
    await t.save.saveNow();
    t.mutate();
    t.add('b');
    await t.save.saveNow();
    expect(error).toHaveBeenCalledWith(expect.stringContaining('in place'));
    expect((await disk()).slices.quests!.data).toEqual({ items: ['first', 'a', 'b'], meta: { count: 99 } });
  });

  it('stores such a change anyway in production, when the game leaves the screen, without a new revision', async () => {
    vi.stubEnv('DEV', false);
    const t = await tab();
    t.add('a');
    await t.save.saveNow();
    t.mutate();
    t.add('b');
    await t.save.saveNow();
    const before = await disk();
    expect((before.slices.quests!.data as { meta: unknown }).meta).toEqual({ count: 0 });
    hide();
    await settled();
    const after = await disk();
    expect((after.slices.quests!.data as { meta: unknown }).meta).toEqual({ count: 99 });
    expect(after.rev).toBe(before.rev);
  });

  it('makes room and tells the player when the worker runs out of storage', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const t = await tab();
    const notices: string[] = [];
    t.save.setSaveNoticeListener((n) => notices.push(n.kind));
    t.add('a');
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await t.save.saveNow();
    expect(notices).toEqual(['storage-full']);
    expect(localStorage.getItem(JOURNAL)).toContain('"a"');
    vi.mocked(IDBObjectStore.prototype.put).mockRestore();
    await t.save.saveNow();
    expect(await stored()).toEqual(['first', 'a']);
    expect(localStorage.getItem(JOURNAL)).toBeNull();
  });
});
