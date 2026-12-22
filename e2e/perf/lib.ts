/** Measuring tools for the performance harness (e2e/perf/perf.spec.ts). What is measured and why: docs/PERF.md. */
import type { CDPSession, Page } from '@playwright/test';
import { gzipSync } from 'node:zlib';
import { heavySave, ISLANDS } from './heavy-save';

export { ISLANDS };

/** Nominal frame time of the headless display. */
export const FRAME_MS = 1000 / 60;

/* ---------------- in-page recorder ---------------- */

interface PerfRecorder {
  longTasks: [start: number, duration: number][];
  frames: number[];
  sampling: boolean;
  last: number;
  /** Everything posted to a worker (the save worker is the only one). */
  posts: unknown[];
  /** Timer callbacks that ran, by where they were set. */
  timers: Record<string, number>;
}
declare global {
  interface Window {
    __perf?: PerfRecorder;
  }
}

/** Installs the recorder before any page script runs: long tasks from the start, frame deltas on demand. */
export async function installRecorder(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const rec: PerfRecorder = { longTasks: [], frames: [], sampling: false, last: 0, posts: [], timers: {} };
    window.__perf = rec;
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) rec.longTasks.push([e.startTime, e.duration]);
      }).observe({ type: 'longtask', buffered: true });
    } catch {
      /* no long task timing here */
    }
    if (typeof Worker !== 'undefined') {
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
        // Kept by reference (snapshots are immutable), and only the last few: no cost while timing.
        rec.posts.push(args[0]);
        if (rec.posts.length > 20) rec.posts.shift();
        return Reflect.apply(post, this, args) as void;
      };
    }
    for (const kind of ['setTimeout', 'setInterval'] as const) {
      const original = window[kind].bind(window) as (fn: () => void, ms?: number) => number;
      (window as unknown as Record<string, unknown>)[kind] = (fn: (...a: unknown[]) => void, ms?: number, ...args: unknown[]) => {
        const from = `${kind} ${ms ?? 0} ms ${(new Error().stack ?? '').split('\n')[2]?.trim().replace(/^at |https?:\/\/[^/]*\/(assets\/)?/g, '') ?? ''}`;
        return original(() => {
          rec.timers[from] = (rec.timers[from] ?? 0) + 1;
          fn(...args);
        }, ms);
      };
    }
    const tick = (t: number) => {
      if (rec.sampling && rec.last > 0) rec.frames.push(t - rec.last);
      rec.last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

export interface Cpu {
  cdp: CDPSession;
  throttle: (rate: number) => Promise<void>;
  /** Cumulative main-thread seconds by kind. */
  metrics: () => Promise<Record<string, number>>;
  gc: () => Promise<void>;
  heapUsed: () => Promise<number>;
  domCounters: () => Promise<{ documents: number; nodes: number; jsEventListeners: number }>;
}

export async function cpu(page: Page): Promise<Cpu> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.enable');
  return {
    cdp,
    throttle: async (rate) => {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    },
    metrics: async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value])),
    gc: async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      await cdp.send('HeapProfiler.collectGarbage');
    },
    heapUsed: async () => (await cdp.send('Runtime.getHeapUsage')).usedSize,
    domCounters: async () => cdp.send('Memory.getDOMCounters')
  };
}

/* ---------------- statistics ---------------- */

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[i]!;
}
export const median = (xs: number[]) => quantile([...xs].sort((a, b) => a - b), 0.5);
export const round = (x: number, digits = 1) => Math.round(x * 10 ** digits) / 10 ** digits;

export interface FrameStats {
  frames: number;
  seconds: number;
  fps: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  /** Display frames that were missed (a 50 ms frame on a 60 Hz display is two dropped frames). */
  dropped: number;
  droppedPct: number;
  /** Main-thread time per rendered frame, all of it and by kind (ms). The GPU side is not in these. */
  taskMs: number;
  scriptMs: number;
  layoutStyleMs: number;
}

export function frameStats(deltas: number[], before: Record<string, number>, after: Record<string, number>): FrameStats {
  const sorted = [...deltas].sort((a, b) => a - b);
  const total = deltas.reduce((a, b) => a + b, 0);
  const dropped = deltas.reduce((n, d) => n + Math.max(0, Math.round(d / FRAME_MS) - 1), 0);
  const per = (key: string) => (deltas.length ? (((after[key] ?? 0) - (before[key] ?? 0)) * 1000) / deltas.length : 0);
  return {
    frames: deltas.length,
    seconds: round(total / 1000, 2),
    fps: round(total > 0 ? (deltas.length * 1000) / total : 0),
    p50: round(quantile(sorted, 0.5)),
    p95: round(quantile(sorted, 0.95)),
    p99: round(quantile(sorted, 0.99)),
    max: round(sorted[sorted.length - 1] ?? 0),
    dropped,
    droppedPct: round(deltas.length + dropped > 0 ? (dropped * 100) / (deltas.length + dropped) : 0),
    taskMs: round(per('TaskDuration'), 2),
    scriptMs: round(per('ScriptDuration'), 2),
    layoutStyleMs: round(per('LayoutDuration') + per('RecalcStyleDuration'), 2)
  };
}

/** Record frame deltas while `during` runs. */
export async function sampleFrames(page: Page, c: Cpu, during: () => Promise<void>): Promise<FrameStats> {
  await page.evaluate(() => {
    const r = window.__perf!;
    r.frames = [];
    r.sampling = true;
  });
  const before = await c.metrics();
  await during();
  const after = await c.metrics();
  const deltas = await page.evaluate(() => {
    const r = window.__perf!;
    r.sampling = false;
    return r.frames;
  });
  return frameStats(deltas, before, after);
}

export interface LongTasks {
  count: number;
  totalMs: number;
  maxMs: number;
  /** Total blocking time: what each long task spent beyond 50 ms. */
  tbtMs: number;
}

export async function longTasks(page: Page, sinceMs = 0, untilMs = Number.POSITIVE_INFINITY): Promise<LongTasks> {
  const all = await page.evaluate(() => window.__perf?.longTasks ?? []);
  const xs = all.filter(([start]) => start >= sinceMs && start <= untilMs).map(([, d]) => d);
  return {
    count: xs.length,
    totalMs: round(xs.reduce((a, b) => a + b, 0)),
    maxMs: round(Math.max(0, ...xs)),
    tbtMs: round(xs.reduce((a, d) => a + Math.max(0, d - 50), 0))
  };
}

/* ---------------- the game ---------------- */

export interface RenderInfo {
  /** Frames the renderer has drawn since it was created. */
  frame: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  dpr: number;
  peakCalls: number;
}

type Tidy = {
  renderInfo?: () => RenderInfo;
  resetRenderPeak?: () => void;
  textureList?: () => { name: string; width: number; height: number; users: number }[];
  exportSaveJson: () => string;
  importSaveJson: (json: string) => Promise<void>;
  saveNow: () => Promise<void>;
  setFrozenTime: (ms: number | null) => void;
  walkTo: (x: number, z: number) => void;
  islandLayout: (id: string) => { playerSpawn: { x: number; z: number }; plaza: { x: number; z: number }; dock: { x: number; z: number }; shop: { x: number; z: number }; decorArea: { minX: number; maxX: number; minZ: number; maxZ: number } };
  world: { getState: () => { travelTo: (id: string) => boolean; traveling: boolean; currentIsland: string } };
  progress: { setState: (p: Record<string, unknown>) => void; getState: () => { inventory: Record<string, number>; placeItem: (id: string, place: string, x: number, z: number, rot: number) => unknown; placed: unknown[] } };
  ui: { getState: () => { closeAll: () => void; panel: string | null } };
  settings: { getState: () => { update: (p: Record<string, unknown>) => void } };
  quests: { getState: () => { tasks: { id: string; status: string }[]; completions: unknown[] } };
};

/** `?e2e=perf`: the test hooks, without the self-checks that only test mode runs (src/core/e2e.ts). */
export async function boot(page: Page, path = '/?e2e=perf'): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => Boolean(window.__tidy) && Boolean(document.querySelector('.ui-root')));
}

export async function freeze(page: Page, hour: number): Promise<void> {
  await page.evaluate((h) => {
    const d = new Date();
    d.setHours(h, 0, 0, 0);
    (window.__tidy as unknown as Tidy).setFrozenTime(d.getTime());
  }, hour);
}

/** What the game does by itself in `ms`: timers that fire and saves that are written. */
export async function activity(page: Page, ms: number): Promise<{ ms: number; timers: number; from: Record<string, number>; writes: number }> {
  return page.evaluate(async (wait) => {
    const t = window.__tidy as unknown as { saveStats?: { writes: number } };
    const rec = window.__perf!;
    const w0 = t.saveStats?.writes ?? 0;
    const t0 = performance.now();
    rec.timers = {};
    await new Promise((r) => setTimeout(r, wait));
    // Not the timer this waits on itself.
    const from = Object.fromEntries(Object.entries(rec.timers).filter(([k]) => !k.startsWith(`setTimeout ${wait} ms`)));
    return { ms: performance.now() - t0, timers: Object.values(from).reduce((a, b) => a + b, 0), from, writes: (t.saveStats?.writes ?? 0) - w0 };
  }, ms);
}

export async function renderInfo(page: Page): Promise<RenderInfo> {
  await page.waitForFunction(() => typeof (window.__tidy as { renderInfo?: unknown }).renderInfo === 'function');
  return page.evaluate(() => (window.__tidy as unknown as Tidy).renderInfo!());
}

/** Put away whatever card is on top (celebrations, the welcome card), then every panel. */
export async function clearOverlays(page: Page): Promise<void> {
  for (let i = 0; i < 12; i++) {
    const cel = page.getByTestId('celebration-dismiss');
    const welcome = page.getByTestId('welcome-close');
    if ((await cel.count()) > 0) await cel.click({ timeout: 3000 }).catch(() => undefined);
    else if ((await welcome.count()) > 0) await welcome.click({ timeout: 3000 }).catch(() => undefined);
    else break;
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => (window.__tidy as unknown as Tidy).ui.getState().closeAll());
}

/**
 * A long-time player: two years of history, every island open, the home island decorated. Returns the size of the
 * save in characters of JSON.
 */
export async function becomeHeavyPlayer(page: Page): Promise<{ saveChars: number; placed: number; completions: number }> {
  await boot(page);
  await freeze(page, 12);
  const skip = page.getByTestId('onboarding-skip');
  if ((await skip.count()) > 0) await skip.click();
  const exported = await page.evaluate(() => (window.__tidy as unknown as Tidy).exportSaveJson());
  const json = heavySave(exported);
  await page.evaluate((j) => (window.__tidy as unknown as Tidy).importSaveJson(j), json);
  await clearOverlays(page);
  // Decorate: every free cell of the decor area, row by row, until the pieces run out.
  const placed = await page.evaluate(() => {
    const t = window.__tidy as unknown as Tidy;
    const items = ['plant_pocket_shrub', 'furniture_sprout_stool', 'furniture_sprout_table'];
    // Straight into the bag: an import keeps only what the catalog says a player can own.
    t.progress.setState({ inventory: { ...t.progress.getState().inventory, ...Object.fromEntries(items.map((id) => [id, 40])) } });
    const a = t.islandLayout('sprout-cove').decorArea;
    let n = 0;
    for (let z = a.minZ; z <= a.maxZ; z++) {
      for (let x = a.minX; x <= a.maxX; x++) {
        if (n < 60 && t.progress.getState().placeItem(items[(x + z * 7 + 700) % items.length]!, 'sprout-cove', x, z, 0)) n++;
      }
    }
    return n;
  });
  await page.evaluate(() => (window.__tidy as unknown as Tidy).saveNow());
  const sizes = await page.evaluate(() => {
    const t = window.__tidy as unknown as Tidy;
    return { saveChars: t.exportSaveJson().length, completions: t.quests.getState().completions.length };
  });
  await clearOverlays(page);
  return { ...sizes, placed };
}

export async function travelTo(page: Page, id: string): Promise<void> {
  const went = await page.evaluate((island) => {
    const w = (window.__tidy as unknown as Tidy).world.getState();
    return w.currentIsland === island || w.travelTo(island);
  }, id);
  if (!went) throw new Error(`Could not travel to ${id}`);
  await page.waitForFunction((island) => {
    const w = (window.__tidy as unknown as Tidy).world.getState();
    return w.currentIsland === island && !w.traveling;
  }, id, { timeout: 60_000 });
}

/** Walk a loop over the island's main places for `ms`, a new waypoint every 2.5 s. */
export async function walkAround(page: Page, island: string, ms: number): Promise<void> {
  const points = await page.evaluate((id) => {
    const l = (window.__tidy as unknown as Tidy).islandLayout(id);
    return [l.plaza, l.shop, l.playerSpawn, l.dock];
  }, island);
  const until = Date.now() + ms;
  for (let i = 0; Date.now() < until; i++) {
    const p = points[i % points.length]!;
    await page.evaluate(({ x, z }) => (window.__tidy as unknown as Tidy).walkTo(x, z), p);
    await page.waitForTimeout(Math.min(2500, Math.max(0, until - Date.now())));
  }
}

export interface Tap {
  /** From the touch to the frame that shows the result. With software WebGL most of this is waiting for frames. */
  ms: number;
  /** Main-thread script, style and layout time spent in between: the part a real phone also pays. */
  workMs: number;
}

/**
 * Tap → the frame that shows the result. Arms a listener for the next pointerdown, then polls each frame for
 * `selector` (or for it to be gone) and stops the clock on the frame after it matched: that frame has been drawn.
 */
export async function tapLatency(page: Page, c: Cpu, tap: () => Promise<void>, selector: string, gone = false): Promise<Tap> {
  await page.evaluate(
    ({ sel, away }) => {
      const w = window as Window & { __tap?: Promise<number> };
      w.__tap = new Promise<number>((resolve) => {
        window.addEventListener(
          'pointerdown',
          (e) => {
            const t0 = e.timeStamp;
            const poll = () => {
              const hit = document.querySelector(sel) !== null;
              if (hit !== away) requestAnimationFrame((t) => resolve(t - t0));
              else requestAnimationFrame(poll);
            };
            poll();
          },
          { capture: true, once: true }
        );
      });
    },
    { sel: selector, away: gone }
  );
  const before = await c.metrics();
  await tap();
  const ms = round(await page.evaluate(() => (window as Window & { __tap?: Promise<number> }).__tap!));
  const after = await c.metrics();
  const work = ['ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration'].reduce((n, k) => n + ((after[k] ?? 0) - (before[k] ?? 0)) * 1000, 0);
  return { ms, workMs: round(work) };
}

/* ---------------- download size ---------------- */

export interface Transfer {
  requests: number;
  jsRequests: number;
  jsBytes: number;
  jsGzipBytes: number;
  cssGzipBytes: number;
  totalGzipBytes: number;
  files: string[];
}

/** What the page asked for up to `untilMs` (page time), with sizes as a gzipping host would send them. */
export async function transferUntil(page: Page, untilMs: number): Promise<Transfer> {
  const urls = await page.evaluate((until) => {
    const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    return [location.href.split('?')[0]!, ...res.filter((r) => r.startTime <= until && r.initiatorType !== 'fetch').map((r) => r.name)];
  }, untilMs);
  const out: Transfer = { requests: 0, jsRequests: 0, jsBytes: 0, jsGzipBytes: 0, cssGzipBytes: 0, totalGzipBytes: 0, files: [] };
  for (const url of [...new Set(urls)]) {
    const res = await page.request.get(url);
    if (!res.ok()) continue;
    const body = await res.body();
    const gz = gzipSync(body).length;
    const path = new URL(url).pathname;
    out.requests++;
    out.totalGzipBytes += gz;
    out.files.push(path.replace(/^.*\//, '') || 'index.html');
    if (path.endsWith('.js')) {
      out.jsRequests++;
      out.jsBytes += body.length;
      out.jsGzipBytes += gz;
    } else if (path.endsWith('.css')) out.cssGzipBytes += gz;
  }
  return out;
}
