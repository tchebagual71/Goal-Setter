/**
 * Performance harness. Runs on a production build in headless Chromium at a phone viewport, with the CPU slowed
 * through the DevTools protocol, and writes perf-results/perf.json and perf-results/perf.md.
 * The last test compares the run with e2e/perf/baseline.json under the budgets of e2e/perf/budgets.ts.
 *
 *   npm run perf         # about a minute: one pass over everything that is counted, CPU 4×
 *   npm run perf:full    # about ten minutes: every island and panel, CPU 1×, 4× and 6×, medians of three
 *   npm run perf:soak    # the leak hunt: five minutes of travel and panels (PERF_SOAK_MS changes that)
 *
 * Build first: all three measure dist/. Counts (bytes, draw calls, writes, leaks) fail the run when they are over
 * budget; timings are only judged with PERF_TIMINGS=1, on a quiet machine. PERF_UPDATE_BASELINE=1 stores the run's
 * counts in the baseline (and its timings too, together with PERF_TIMINGS=1). See docs/PERF.md.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { loadavg } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, isTiming, type Verdict } from './budgets';
import {
  activity,
  becomeHeavyPlayer,
  boot,
  clearOverlays,
  cpu,
  freeze,
  installRecorder,
  ISLANDS,
  longTasks,
  median,
  renderInfo,
  round,
  sampleFrames,
  tapLatency,
  transferUntil,
  travelTo,
  walkAround,
  type Cpu,
  type Tap
} from './lib';
import { table } from './report';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.env.PERF_OUT ?? join(HERE, '..', '..', 'perf-results'));
const BASELINE = join(HERE, 'baseline.json');
const SOAK_MS = Number(process.env.PERF_SOAK_MS ?? 300_000);
const SOAK = !!process.env.PERF_SOAK;
const FULL = !!process.env.PERF_FULL;
/** Timings are worth judging (and storing) only when nothing else runs on the machine. */
const TIMINGS = !!process.env.PERF_TIMINGS;
const REPS = Number(process.env.PERF_REPS ?? (FULL ? 3 : 1));
const THROTTLES = FULL ? [4, 6] : [4];
/** The load average (1 min) beside every group of timings: above the number of CPUs they say little. */
test.afterEach(({}, info) => note(`load after "${info.title}"`, round(loadavg()[0]!)));

/**
 * Results are kept in a file as they arrive, not in memory: after a failed test Playwright starts a new worker, and
 * the remaining tests and the report must still see what was measured before.
 */
const PARTIAL = join(OUT, 'partial.json');
interface Results {
  /** Flat metric name → value: what the baseline stores and the budgets judge. */
  metrics: Record<string, number>;
  /** Everything else worth reading in the JSON. */
  detail: Record<string, unknown>;
}
const read = (): Results => (existsSync(PARTIAL) ? (JSON.parse(readFileSync(PARTIAL, 'utf8')) as Results) : { metrics: {}, detail: {} });
const write = (r: Results) => {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(PARTIAL, JSON.stringify(r));
};
const put = (name: string, value: number) => {
  const r = read();
  r.metrics[name] = value;
  write(r);
};
const note = (name: string, value: unknown) => {
  const r = read();
  r.detail[name] = value;
  write(r);
};

async function marks(page: Page): Promise<{ ui: number; world: number; fcp: number }> {
  return page.evaluate(() => {
    const at = (name: string) => performance.getEntriesByName(name)[0]?.startTime ?? 0;
    return { ui: at('tidy:ui-frame'), world: at('tidy:world-frame'), fcp: at('first-contentful-paint') };
  });
}

async function coldLoad(page: Page, c: Cpu, rate: number) {
  await c.throttle(rate);
  await boot(page);
  await page.waitForFunction(() => performance.getEntriesByName('tidy:world-frame').length > 0, undefined, { timeout: 120_000 });
  const m = await marks(page);
  const lt = await longTasks(page, 0, m.world);
  const main = await c.metrics();
  await c.throttle(1);
  return { ...m, lt, scriptMs: (main.ScriptDuration ?? 0) * 1000, taskMs: (main.TaskDuration ?? 0) * 1000 };
}

test('cold load', async ({ browser }) => {
  test.skip(SOAK, 'soak only');
  test.setTimeout(600_000);
  for (const rate of THROTTLES) {
    const runs = [];
    for (let i = 0; i < REPS; i++) {
      // A new context every time: empty HTTP cache, no service worker, no save.
      const context = await browser.newContext();
      const page = await context.newPage();
      await installRecorder(page);
      const c = await cpu(page);
      runs.push(await coldLoad(page, c, rate));
      if (rate === THROTTLES[0] && i === 0) {
        const t = await transferUntil(page, runs[0]!.world);
        note('firstLoadFiles', t.files);
        put('load.requests', t.requests);
        put('load.js.kB', round(t.jsBytes / 1000));
        put('load.js.gzip.kB', round(t.jsGzipBytes / 1000));
        put('load.css.gzip.kB', round(t.cssGzipBytes / 1000));
        put('load.total.gzip.kB', round(t.totalGzipBytes / 1000));
      }
      await context.close();
    }
    const k = `load.cpu${rate}x`;
    put(`${k}.firstPaint.ms`, round(median(runs.map((r) => r.fcp)), 0));
    put(`${k}.uiFrame.ms`, round(median(runs.map((r) => r.ui)), 0));
    put(`${k}.worldFrame.ms`, round(median(runs.map((r) => r.world)), 0));
    put(`${k}.longTasks`, median(runs.map((r) => r.lt.count)));
    put(`${k}.longestTask.ms`, round(median(runs.map((r) => r.lt.maxMs)), 0));
    put(`${k}.blocking.ms`, round(median(runs.map((r) => r.lt.tbtMs)), 0));
    put(`${k}.script.ms`, round(median(runs.map((r) => r.scriptMs)), 0));
  }
});

test('repeat visit (service worker, saved game)', async ({ browser }) => {
  test.skip(!FULL, 'full run only');
  test.setTimeout(300_000);
  const context = await browser.newContext();
  const page = await context.newPage();
  await installRecorder(page);
  const c = await cpu(page);
  await boot(page);
  // The first visit installs the service worker and precaches everything.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForFunction(() => caches.keys().then((ks) => ks.length > 0));
  await page.waitForTimeout(3000);
  const runs = [];
  for (let i = 0; i < REPS; i++) runs.push(await coldLoad(page, c, 4));
  put('reload.cpu4x.uiFrame.ms', round(median(runs.map((r) => r.ui)), 0));
  put('reload.cpu4x.worldFrame.ms', round(median(runs.map((r) => r.world)), 0));
  put('reload.cpu4x.blocking.ms', round(median(runs.map((r) => r.lt.tbtMs)), 0));
  await context.close();
});

test.describe('a long-time player', () => {
  let page: Page;
  let c: Cpu;
  const heaviest = () => (read().detail.heaviestIsland as string | undefined) ?? 'sprout-cove';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(300_000);
    const context = await browser.newContext();
    page = await context.newPage();
    await installRecorder(page);
    c = await cpu(page);
    const heavy = await becomeHeavyPlayer(page);
    note('heavyPlayer', heavy);
    put('save.size.kB', round(heavy.saveChars / 1000, 0));
  });
  test.afterAll(async () => {
    await page.context().close();
  });

  test('scene cost per island', async () => {
    test.skip(SOAK, 'soak only');
    test.setTimeout(600_000);
    const islands: Record<string, unknown> = {};
    let most = -1;
    let heaviest = 'sprout-cove';
    // The decorated home island has been the heaviest one by far; the full run checks that it still is.
    for (const id of FULL ? ISLANDS : ISLANDS.slice(0, 1)) {
      await travelTo(page, id);
      await page.waitForTimeout(1500);
      await clearOverlays(page);
      await page.evaluate(() => (window.__tidy as { resetRenderPeak?: () => void }).resetRenderPeak?.());
      await page.waitForTimeout(1500);
      const info = await renderInfo(page);
      islands[id] = info;
      if (info.calls > most) {
        most = info.calls;
        heaviest = id;
      }
    }
    note('islands', islands);
    note('heaviestIsland', heaviest);
    await travelTo(page, heaviest);
    await page.waitForTimeout(FULL ? 2000 : 0);
    const info = await renderInfo(page);
    put('scene.drawCalls', info.calls);
    put('scene.triangles', info.triangles);
    put('scene.geometries', info.geometries);
    put('scene.textures', info.textures);
    put('scene.programs', info.programs);
    const textures = await page.evaluate(() => (window.__tidy as { textureList?: () => { name: string; width: number; height: number; users: number }[] }).textureList?.() ?? []);
    note('textures', textures.slice(0, 20));
    put('scene.textureBytes.MB', round(textures.reduce((n, t) => n + t.width * t.height * 4, 0) / 1e6, 2));
    put('scene.largestTexture.px', Math.max(0, ...textures.map((t) => Math.max(t.width, t.height))));
  });

  test('frame times walking the heaviest island', async () => {
    test.skip(SOAK, 'soak only');
    test.setTimeout(600_000);
    const island = heaviest();
    await travelTo(page, island);
    await clearOverlays(page);
    const settle = FULL ? 5000 : 2500;
    const sampled = FULL ? 10_000 : 4000;
    for (const [name, hour] of FULL ? ([['noon', 12], ['night', 23]] as const) : ([['noon', 12]] as const)) {
      await freeze(page, hour);
      await page.waitForTimeout(1500);
      for (const rate of FULL ? [1, ...THROTTLES] : THROTTLES) {
        await c.throttle(rate);
        // Let adaptive quality settle at this speed before measuring.
        await walkAround(page, island, settle);
        const stats = await sampleFrames(page, c, () => walkAround(page, island, sampled));
        await c.throttle(1);
        const info = await renderInfo(page);
        const k = `frame.${name}.cpu${rate}x`;
        note(k, { ...stats, dpr: info.dpr, drawCalls: info.calls, triangles: info.triangles });
        put(`${k}.p50.ms`, stats.p50);
        put(`${k}.p95.ms`, stats.p95);
        put(`${k}.p99.ms`, stats.p99);
        put(`${k}.dropped.pct`, stats.droppedPct);
        put(`${k}.mainThread.ms`, stats.taskMs);
        put(`${k}.script.ms`, stats.scriptMs);
      }
    }
    if (!FULL) return;
    await freeze(page, 12);
    // Standing still: the governor should settle at about 30 fps, and the script side should be nearly idle.
    await page.waitForTimeout(6000);
    const f0 = (await renderInfo(page)).frame;
    const idle = await sampleFrames(page, c, () => page.waitForTimeout(5000));
    const f1 = (await renderInfo(page)).frame;
    note('frame.idle', idle);
    put('frame.idle.rendered.fps', round((f1 - f0) / idle.seconds));
    put('frame.idle.script.msPerSecond', round((idle.scriptMs * idle.frames) / idle.seconds, 0));
    // Behind a panel the world is dimmed and should also draw at the reduced rate.
    await page.getByTestId('menu-btn').tap();
    await page.getByTestId('menu-questLog').tap();
    await page.waitForTimeout(1500);
    const p0 = (await renderInfo(page)).frame;
    const covered = await sampleFrames(page, c, () => page.waitForTimeout(4000));
    const p1 = (await renderInfo(page)).frame;
    put('frame.covered.rendered.fps', round((p1 - p0) / covered.seconds));
    await clearOverlays(page);
  });

  test('at rest and hidden: nothing is saved, no timer runs', async () => {
    test.skip(SOAK, 'soak only');
    await clearOverlays(page);
    await page.waitForTimeout(1500);
    // Standing still, nobody touching anything: every write here is battery and flash wear for nothing.
    const rest = await activity(page, FULL ? 10_000 : 3000);
    put('rest.saves.per10s', round((rest.writes * 10_000) / rest.ms));
    put('rest.timers.perSecond', round((rest.timers * 1000) / rest.ms));
    // The browser itself stops animation frames in a hidden page, but not timers. The page is told it is hidden
    // (headless Chromium has no way to really hide one), and whatever timer still fires has not noticed.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(1000);
    const hidden = await activity(page, FULL ? 12_000 : 5500);
    note('hidden.timers', hidden.from);
    put('hidden.timers.per10s', round((hidden.timers * 10_000) / hidden.ms));
    put('hidden.saves', hidden.writes);
    await page.evaluate(() => {
      delete (document as unknown as Record<string, unknown>).visibilityState;
      delete (document as unknown as Record<string, unknown>).hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
  });

  test('tap to response', async () => {
    test.skip(SOAK, 'soak only');
    test.setTimeout(600_000);
    await clearOverlays(page);
    await c.throttle(4);
    const tap = (testId: string) => () => page.getByTestId(testId).first().tap();
    const sel = (testId: string) => `[data-testid="${testId}"]`;

    const add: Tap[] = [];
    const submit: number[] = [];
    for (let i = 0; i < REPS; i++) {
      add.push(await tapLatency(page, c, tap('fab-add'), sel('quickadd-input')));
      const title = `Perf task ${i}`;
      await page.getByTestId('quickadd-input').fill(title);
      const before = await page.evaluate(() => (window.__tidy as unknown as { quests: { getState: () => { tasks: unknown[] } } }).quests.getState().tasks.length);
      const m0 = await c.metrics();
      await page.getByTestId('quickadd-submit').tap();
      await page.waitForFunction((n) => (window.__tidy as unknown as { quests: { getState: () => { tasks: unknown[] } } }).quests.getState().tasks.length > n, before);
      await page.waitForTimeout(400);
      const m1 = await c.metrics();
      submit.push((((m1.ScriptDuration ?? 0) - (m0.ScriptDuration ?? 0)) + ((m1.LayoutDuration ?? 0) - (m0.LayoutDuration ?? 0)) + ((m1.RecalcStyleDuration ?? 0) - (m0.RecalcStyleDuration ?? 0))) * 1000);
      await page.keyboard.press('Escape');
      await clearOverlays(page);
    }
    put('tap.cpu4x.openQuickAdd.ms', median(add.map((t) => t.ms)));
    put('tap.cpu4x.openQuickAdd.work.ms', median(add.map((t) => t.workMs)));
    put('tap.cpu4x.addTask.work.ms', round(median(submit)));

    const panels: [entry: string, panel: string][] = [
      ['questLog', 'questlog-panel'],
      ['goals', 'goals-panel'],
      ['starTree', 'startree-panel'],
      ['villagerQuests', 'vquests-panel'],
      ['shop', 'shop-panel'],
      ['wardrobe', 'wardrobe-panel'],
      ['decorate', 'inventory-panel'],
      ['catalog', 'catalog-panel'],
      ['travel', 'travel-panel'],
      ['seasons', 'panel-seasons'],
      ['stats', 'stats-panel'],
      ['settings', 'settings-panel']
    ];
    // Twice round: the first opening of a panel also loads its code, the second is what every later one costs.
    const menu: Tap[] = [];
    const first: Record<string, Tap> = {};
    const again: Record<string, Tap> = {};
    const some = FULL ? panels : panels.filter(([entry]) => entry === 'questLog' || entry === 'starTree');
    for (const round of [first, again]) {
      for (const [entry, panel] of some) {
        menu.push(await tapLatency(page, c, tap('menu-btn'), sel('menu-sheet')));
        round[entry] = await tapLatency(page, c, tap(`menu-${entry}`), sel(panel));
        await clearOverlays(page);
        await page.waitForTimeout(300);
      }
    }
    note('panelOpen', { first, again });
    const slowest = Object.entries(again).sort((a, b) => b[1].workMs - a[1].workMs)[0]!;
    note('slowestPanel', slowest[0]);
    put('tap.cpu4x.openMenu.ms', median(menu.map((t) => t.ms)));
    put('tap.cpu4x.openMenu.work.ms', median(menu.map((t) => t.workMs)));
    put('tap.cpu4x.openPanel.median.ms', median(Object.values(again).map((t) => t.ms)));
    put('tap.cpu4x.openPanel.median.work.ms', median(Object.values(again).map((t) => t.workMs)));
    put('tap.cpu4x.openPanel.slowest.work.ms', slowest[1].workMs);
    put('tap.cpu4x.openPanel.firstTime.slowest.work.ms', Math.max(...Object.values(first).map((t) => t.workMs)));

    // Complete a task from the quest log: tap the checkbox → the celebration card is on screen.
    const done: Tap[] = [];
    for (let i = 0; i < REPS; i++) {
      await page.getByTestId('menu-btn').tap();
      await page.getByTestId('menu-questLog').tap();
      await page.getByTestId('questlog-panel').waitFor();
      await page.waitForTimeout(500);
      const since = await page.evaluate(() => performance.now());
      done.push(await tapLatency(page, c, () => page.getByTestId('task-check').first().tap(), sel('celebration')));
      await page.waitForTimeout(2500);
      const lt = await longTasks(page, since);
      if (i === 0) put('tap.cpu4x.completeTask.longestTask.ms', lt.maxMs);
      await clearOverlays(page);
      await page.waitForTimeout(300);
    }
    put('tap.cpu4x.completeTask.ms', median(done.map((t) => t.ms)));
    put('tap.cpu4x.completeTask.work.ms', median(done.map((t) => t.workMs)));
    await c.throttle(1);
  });

  test('island travel', async () => {
    test.skip(SOAK, 'soak only');
    test.setTimeout(300_000);
    await clearOverlays(page);
    await c.throttle(4);
    const worst = { ms: 0, total: 0 };
    for (const id of FULL ? ['blossom-key', 'ember-mesa', 'sprout-cove'] : ['ember-mesa', 'sprout-cove']) {
      const since = await page.evaluate(() => performance.now());
      await travelTo(page, id);
      await page.waitForTimeout(1000);
      const lt = await longTasks(page, since);
      worst.ms = Math.max(worst.ms, lt.maxMs);
      worst.total = Math.max(worst.total, lt.tbtMs);
    }
    await c.throttle(1);
    put('travel.cpu4x.longestTask.ms', worst.ms);
    put('travel.cpu4x.blocking.ms', worst.total);
  });

  test('saving a heavy save', async () => {
    test.skip(SOAK, 'soak only');
    test.setTimeout(300_000);
    await clearOverlays(page);
    type SaveHooks = {
      exportSaveJson: () => string;
      saveNow: () => Promise<void>;
      saveStats?: { writes: number; viaWorker: number; lastMainThreadMs: number };
      settings: { getState: () => { update: (p: Record<string, unknown>) => void; settings: { musicVolume: number } } };
      quests: { getState: () => { tasks: { id: string; status: string }[]; updateTask?: (id: string, patch: Record<string, unknown>) => void } };
    };
    const measure = () =>
      page.evaluate(async () => {
        const t = window.__tidy as unknown as SaveHooks;
        const rec = window.__perf!;
        const s0 = performance.now();
        t.exportSaveJson();
        const serialize = performance.now() - s0;
        // A real change, then the write itself.
        const st = t.settings.getState();
        st.update({ musicVolume: st.settings.musicVolume === 0.5 ? 0.51 : 0.5 });
        rec.frames = [];
        rec.sampling = true;
        const w0 = performance.now();
        await t.saveNow();
        const write = performance.now() - w0;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        rec.sampling = false;
        return { serialize, write, longestFrame: Math.max(0, ...rec.frames), mainThread: t.saveStats?.lastMainThreadMs ?? -1, viaWorker: t.saveStats?.viaWorker ?? 0 };
      });
    // The first write after an import sends everything that was imported; it is not what the following ones cost.
    await measure();
    await page.waitForTimeout(400);
    // How much of the save one finished task sends to the save worker, and how often it is written for it.
    const one = await page.evaluate(async () => {
      const t = window.__tidy as unknown as Omit<SaveHooks, 'quests'> & { quests: { getState: () => { tasks: { id: string; status: string }[]; completeTask: (id: string) => void } } };
      const rec = window.__perf!;
      const writes = t.saveStats?.writes ?? 0;
      // Characters of JSON, plus the typed arrays (list orders) at their real size.
      const size = (m: unknown): number => {
        let binary = 0;
        const text = JSON.stringify(m, (_k, v: unknown) => (ArrayBuffer.isView(v) ? ((binary += v.byteLength), 0) : v));
        return text.length + binary;
      };
      rec.posts = [];
      const q = t.quests.getState();
      q.completeTask(q.tasks.find((x) => x.status === 'open')!.id);
      await new Promise((r) => setTimeout(r, 1500));
      return { writes: (t.saveStats?.writes ?? 0) - writes, chars: rec.posts.reduce((n: number, m) => n + size(m), 0), whole: rec.posts.filter((m) => (m as { full?: unknown }).full !== undefined).length };
    });
    note('save.oneTask', one);
    put('save.oneTask.writes', one.writes);
    put('save.oneTask.sent.kB', round(one.chars / 1000));
    put('save.oneTask.wholeCopies', one.whole);
    await clearOverlays(page);
    for (const rate of FULL ? [1, 4] : [4]) {
      await c.throttle(rate);
      const runs = [];
      for (let i = 0; i < (FULL ? 5 : 3); i++) {
        runs.push(await measure());
        await page.waitForTimeout(400);
      }
      await c.throttle(1);
      note(`save.cpu${rate}x`, runs);
      put(`save.cpu${rate}x.serialize.ms`, round(median(runs.map((r) => r.serialize))));
      put(`save.cpu${rate}x.write.ms`, round(median(runs.map((r) => r.write))));
      put(`save.cpu${rate}x.longestFrame.ms`, round(median(runs.map((r) => r.longestFrame))));
      // The synchronous cost of an autosave, measured inside save.ts: the hitch a player can feel.
      if (runs.every((r) => r.mainThread >= 0)) put(`save.cpu${rate}x.mainThread.ms`, round(median(runs.map((r) => r.mainThread)), 2));
    }
  });

  test('memory over a soak of travel and panels', async () => {
    test.skip(!SOAK, 'soak run only');
    test.setTimeout(SOAK_MS + 600_000);
    await clearOverlays(page);
    const sample = async () => {
      await c.gc();
      const info = await renderInfo(page);
      const dom = await c.domCounters();
      return { heapMB: round((await c.heapUsed()) / 1e6, 2), nodes: dom.nodes, listeners: dom.jsEventListeners, geometries: info.geometries, textures: info.textures, programs: info.programs };
    };
    const panels = ['questLog', 'shop', 'wardrobe', 'starTree', 'catalog', 'stats', 'decorate', 'settings', 'travel', 'seasons', 'goals', 'villagerQuests'];
    const lap = async (n: number) => {
      for (const id of ISLANDS) {
        await travelTo(page, id);
        for (let i = 0; i < 2; i++) {
          await page.getByTestId('menu-btn').tap();
          await page.getByTestId(`menu-${panels[(n * 2 + i + ISLANDS.indexOf(id) * 2) % panels.length]!}`).tap();
          await page.waitForTimeout(350);
          await clearOverlays(page);
        }
      }
      await travelTo(page, 'sprout-cove');
      await page.waitForTimeout(500);
    };
    // Two laps to fill every cache (island geometry, panel chunks) before the first reading.
    await lap(0);
    await lap(1);
    const first = await sample();
    const samples = [first];
    const until = Date.now() + SOAK_MS;
    let laps = 0;
    while (Date.now() < until || laps < 2) {
      await lap(laps + 2);
      laps++;
      samples.push(await sample());
    }
    const last = samples[samples.length - 1]!;
    note('soak', { seconds: round(SOAK_MS / 1000, 0), laps, travels: laps * (ISLANDS.length + 1), samples });
    put('soak.heap.start.MB', first.heapMB);
    put('soak.heap.growthPerLap.kB', round(((last.heapMB - first.heapMB) * 1000) / laps, 0));
    put('soak.domNodes.growthPerLap', round((last.nodes - first.nodes) / laps, 1));
    put('soak.listeners.growthPerLap', round((last.listeners - first.listeners) / laps, 1));
    put('soak.geometries.growthPerLap', round((last.geometries - first.geometries) / laps, 1));
    put('soak.textures.growthPerLap', round((last.textures - first.textures) / laps, 1));
    put('soak.programs.growthPerLap', round((last.programs - first.programs) / laps, 1));
  });
});

/** "2.1 to 6.4": the load average over the run. */
function loadsOf(detail: Record<string, unknown>): string {
  const xs = Object.entries(detail).filter(([k]) => k.startsWith('load after')).map(([, v]) => v as number);
  return xs.length ? `${Math.min(...xs)} to ${Math.max(...xs)}` : 'unknown';
}

test('report and budgets', async () => {
  const baseline = existsSync(BASELINE) ? (JSON.parse(readFileSync(BASELINE, 'utf8')) as { metrics: Record<string, number> }) : null;
  const { metrics, detail } = read();
  const verdicts: Verdict[] = check(metrics, baseline?.metrics ?? null, TIMINGS);
  const mode = SOAK ? `soak, ${SOAK_MS / 1000} s` : FULL ? 'full' : 'quick';
  const run = { when: new Date().toISOString(), mode, timingsJudged: TIMINGS, loadavg: loadavg().map((x) => round(x)), reps: REPS, metrics, detail, verdicts };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'perf.json'), `${JSON.stringify(run, null, 2)}\n`);
  const text = table(verdicts, { mode, load: Object.values(detail).length ? loadsOf(detail) : '', timings: TIMINGS });
  writeFileSync(join(OUT, 'perf.md'), text);
  console.log(`\n${text}`);
  if (process.env.PERF_UPDATE_BASELINE) {
    // Merged: the three kinds of run each know a part of it. Timings only when they were taken to be kept.
    const kept = Object.entries(metrics).filter(([name]) => TIMINGS || !isTiming(name));
    const merged = Object.fromEntries(Object.entries({ ...baseline?.metrics, ...Object.fromEntries(kept) }).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(BASELINE, `${JSON.stringify({ note: 'Written with PERF_UPDATE_BASELINE=1. See docs/PERF.md.', when: run.when, metrics: merged }, null, 2)}\n`);
    return;
  }
  const failed = verdicts.filter((v) => v.status === 'over');
  expect(failed.map((v) => `${v.name}: ${v.value} is over ${v.limit} (${v.why})`), 'performance budgets').toEqual([]);
});
