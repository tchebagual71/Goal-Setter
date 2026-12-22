/**
 * Performance budgets (docs/CONTRACTS.md §9). A metric is over budget when it exceeds its absolute limit, or when it
 * is worse than the committed baseline by more than the allowed drift. Counts are exact, so they get little room;
 * timings on a shared machine with software WebGL are noisy, so they get a lot, and they are only judged when the run
 * was made for that (PERF_TIMINGS=1 on a quiet machine).
 */
export interface Budget {
  /** Metric names this rule covers. The first rule that matches wins. */
  match: RegExp;
  /** Absolute limit, whatever the baseline says. */
  max?: number;
  /** Allowed drift from the baseline: over when value > baseline × factor + slack. */
  drift?: { factor: number; slack: number };
  /**
   * A problem that is known, written down and not yet fixed: over the absolute limit, the metric is reported as
   * `known` instead of failing, as long as it is no worse than the baseline allows. Says what and whose. Delete the
   * line's `known` when it is fixed; never add one for a new problem.
   */
  known?: string;
  why: string;
}

export const BUDGETS: Budget[] = [
  // Download: what a first visit fetches before the world is on screen (gzip, as a static host sends it).
  { match: /^load\.js\.gzip\.kB$/, max: 760, drift: { factor: 1.05, slack: 5 }, why: 'first-load JavaScript' },
  { match: /^load\.total\.gzip\.kB$/, max: 800, drift: { factor: 1.05, slack: 5 }, why: 'first-load transfer' },
  { match: /^load\.(js\.kB|css\.gzip\.kB|requests)$/, drift: { factor: 1.1, slack: 3 }, why: 'first-load size' },
  // Cold start on a slow phone (CPU 4×) and a very slow one (6×).
  { match: /^load\.cpu4x\.uiFrame\.ms$/, max: 4000, drift: { factor: 1.5, slack: 200 }, why: 'interface on screen, slow phone' },
  { match: /^load\.cpu4x\.worldFrame\.ms$/, max: 9000, drift: { factor: 1.5, slack: 300 }, why: 'world on screen, slow phone' },
  { match: /^load\.cpu6x\.worldFrame\.ms$/, max: 14000, drift: { factor: 1.5, slack: 400 }, why: 'world on screen, very slow phone' },
  { match: /^(re)?load\..*\.ms$/, drift: { factor: 1.6, slack: 300 }, why: 'start-up time' },
  { match: /^load\..*\.longTasks$/, drift: { factor: 1.5, slack: 4 }, why: 'start-up long tasks' },
  // The scene itself: exact numbers from renderer.info on the heaviest island.
  { match: /^scene\.drawCalls$/, max: 260, drift: { factor: 1.1, slack: 5 }, why: 'draw calls on the heaviest island' },
  { match: /^scene\.triangles$/, max: 400_000, drift: { factor: 1.15, slack: 2000 }, why: 'triangles on the heaviest island' },
  { match: /^scene\.(geometries|textures|programs)$/, drift: { factor: 1.15, slack: 4 }, why: 'GPU resources alive' },
  { match: /^scene\.textureBytes\.MB$/, max: 48, drift: { factor: 1.2, slack: 1 }, why: 'texture memory' },
  { match: /^scene\.largestTexture\.px$/, max: 2048, why: 'largest texture side' },
  // Frame cost. With software WebGL the frame time is mostly rasterising on the CPU, and the main thread spends
  // most of each frame waiting for that; neither says much about a phone's GPU. The script time per frame is the
  // part that carries over, so that is what has a hard limit: it must leave most of the frame to the GPU.
  { match: /^frame\..*\.cpu1x\.script\.ms$/, max: 4, drift: { factor: 1.5, slack: 1 }, why: 'script per frame' },
  { match: /^frame\..*\.cpu4x\.script\.ms$/, max: 16.7, drift: { factor: 1.5, slack: 2 }, why: 'script per frame, slow phone: must fit a 60 Hz frame' },
  { match: /^frame\..*\.cpu6x\.script\.ms$/, max: 33.3, drift: { factor: 1.5, slack: 3 }, why: 'script per frame, very slow phone: must fit a 30 Hz frame' },
  { match: /^frame\.idle\.rendered\.fps$/, max: 34, why: 'standing still, the world draws at about 30 fps' },
  { match: /^frame\.covered\.rendered\.fps$/, max: 34, why: 'behind a panel, the world draws at about 30 fps' },
  { match: /^rest\.saves\.per10s$/, max: 0, why: 'standing still: nothing to save' },
  { match: /^rest\.timers\.perSecond$/, max: 30, why: 'timers while standing still' },
  { match: /^hidden\.timers\.per10s$/, max: 0, drift: { factor: 1, slack: 1 }, why: 'timers that keep firing while hidden' },
  { match: /^hidden\.saves$/, max: 0, why: 'saves while hidden with nothing changed' },
  { match: /^frame\.idle\.script\.msPerSecond$/, max: 150, drift: { factor: 1.5, slack: 20 }, why: 'script share while standing still' },
  // Taps, CPU 4×: the main-thread work between the touch and the frame that answers it. (The elapsed time is
  // reported too, but with software WebGL it mostly counts frames that take 70 ms each.)
  { match: /^tap\.cpu4x\.(openQuickAdd|openMenu)\.work\.ms$/, max: 100, drift: { factor: 1.6, slack: 15 }, why: 'work to open a sheet, slow phone' },
  { match: /^tap\.cpu4x\.openPanel\.median\.work\.ms$/, max: 150, drift: { factor: 1.6, slack: 20 }, why: 'work to open a panel, slow phone' },
  { match: /^tap\.cpu4x\.openPanel\.slowest\.work\.ms$/, max: 300, drift: { factor: 1.6, slack: 40 }, why: 'work to open the slowest panel, slow phone' },
  { match: /^tap\.cpu4x\.openPanel\.firstTime\.slowest\.work\.ms$/, max: 600, drift: { factor: 1.6, slack: 80 }, why: 'slowest first opening (code load included), slow phone' },
  { match: /^tap\.cpu4x\.(completeTask|addTask)\.work\.ms$/, max: 250, drift: { factor: 1.6, slack: 40 }, why: 'work to answer a completed or added task, slow phone' },
  { match: /^travel\.cpu4x\.longestTask\.ms$/, max: 600, drift: { factor: 1.6, slack: 80 }, why: 'longest freeze while sailing, slow phone' },
  // Saving two years of history.
  { match: /^save\.size\.kB$/, max: 6000, drift: { factor: 1.1, slack: 50 }, why: 'heavy save size' },
  { match: /^save\.cpu1x\.mainThread\.ms$/, max: 8, drift: { factor: 1.6, slack: 2 }, why: 'main-thread cost of an autosave' },
  { match: /^save\.cpu4x\.mainThread\.ms$/, max: 25, drift: { factor: 1.6, slack: 5 }, why: 'main-thread cost of an autosave, slow phone' },
  { match: /^save\.oneTask\.writes$/, max: 4, why: 'writes for one finished task' },
  { match: /^save\.oneTask\.sent\.kB$/, max: 60, drift: { factor: 1.3, slack: 5 }, why: 'data copied off the main thread for one finished task' },
  { match: /^save\.oneTask\.wholeCopies$/, max: 0, why: 'whole copies of the save for one finished task' },
  // Leaks: after the caches are warm, more laps must not mean more of anything.
  { match: /^soak\.geometries\.growthPerLap$/, max: 1, drift: { factor: 1, slack: 1 }, why: 'geometries kept per lap' },
  { match: /^soak\.(textures|programs)\.growthPerLap$/, max: 1, why: 'textures and shader programs kept per lap' },
  { match: /^soak\.heap\.growthPerLap\.kB$/, max: 400, drift: { factor: 1.5, slack: 200 }, why: 'JS heap growth per lap of all islands and panels' },
  { match: /^soak\.domNodes\.growthPerLap$/, max: 25, drift: { factor: 1.2, slack: 50 }, why: 'DOM nodes (attached or detached) kept per lap' },
  { match: /^soak\.listeners\.growthPerLap$/, max: 15, drift: { factor: 1.2, slack: 5 }, why: 'event listeners kept per lap' },
  { match: /^soak\.heap\.start\.MB$/, max: 160, drift: { factor: 1.3, slack: 8 }, why: 'JS heap with every island and panel loaded' }
];

/** Depends on how fast the machine is and on what else it is doing. Everything else is a count. */
export const isTiming = (name: string): boolean => /\.(ms|msPerSecond|pct|fps|longTasks)$/.test(name);

export interface Verdict {
  name: string;
  value: number;
  baseline: number | null;
  /** The number the value must not exceed (the stricter of the absolute limit and the drift limit), if any. */
  limit: number | null;
  status: 'ok' | 'over' | 'known' | 'info' | 'unjudged';
  why: string;
}

/** `timings`: judge timings as well as counts. Otherwise they are listed with their limit, and cannot fail. */
export function check(metrics: Record<string, number>, baseline: Record<string, number> | null, timings: boolean): Verdict[] {
  return Object.entries(metrics).map(([name, value]) => {
    const v = judge(name, value, baseline);
    return !timings && isTiming(name) && v.status !== 'info' ? { ...v, status: 'unjudged' as const } : v;
  });
}

function judge(name: string, value: number, baseline: Record<string, number> | null): Verdict {
  const rule = BUDGETS.find((b) => b.match.test(name));
  const base = baseline?.[name] ?? null;
  if (!rule) return { name, value, baseline: base, limit: null, status: 'info', why: '' };
  const drift = rule.drift && base !== null ? Math.round((base * rule.drift.factor + rule.drift.slack) * 10) / 10 : null;
  if (rule.known && rule.max !== undefined && value > rule.max) {
    // Known and not yet fixed: it may stay as bad as the baseline says, and not get worse.
    const worse = drift === null || value > drift;
    return { name, value, baseline: base, limit: worse ? (drift ?? rule.max) : rule.max, status: worse ? 'over' : 'known', why: `${rule.why}. Known: ${rule.known}` };
  }
  const limits = [rule.max, drift].filter((n): n is number => n !== undefined && n !== null);
  const limit = limits.length ? Math.min(...limits) : null;
  return { name, value, baseline: base, limit, status: limit === null ? 'info' : value > limit ? 'over' : 'ok', why: rule.why };
}
