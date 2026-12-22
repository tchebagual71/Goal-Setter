# Performance: measuring it and keeping it

The harness is `e2e/perf/`. It drives a production build in headless Chromium at a phone viewport (Pixel 7) and
writes `perf-results/perf.json` (everything) and `perf-results/perf.md` (the table). Limits are in
`e2e/perf/budgets.ts`, the committed baseline in `e2e/perf/baseline.json`.

## 1. Running it

| Command | What | Takes |
|---|---|---|
| `npm run perf` | one pass over everything that is counted, CPU slowed 4× | a minute or so on a quiet machine |
| `npm run perf:full` | every island and panel, CPU 1×, 4× and 6×, medians of three | about ten minutes |
| `npm run perf:soak` | laps of all islands and panels, looking for what is left behind | five minutes and warm-up |

Build first (`npm run build`). `PERF_DIST`, `PERF_PORT` (4425) and `PERF_OUT` point a run at another build, port and
output folder; `PERF_SOAK_MS` sets the length of the soak.

## 2. Counts and timings

- **Counts** (kilobytes, requests, draw calls, triangles, textures, writes, timers, nodes left behind) are the same on every
  machine. They are always judged, and a run fails when one is over budget.
- **Timings** depend on the machine and on what else it does. They are listed, with the load average during the run,
  and judged only with `PERF_TIMINGS=1`. Use that on a quiet machine: load below the number of CPUs, nothing else running.

Headless Chromium draws WebGL in software. Frame rates and the time from a tap to the next frame therefore say nothing about a
phone; the script time per frame and the main-thread work per tap do carry over, roughly. GPU cost, heat, battery and touch latency
need a real device.

A metric is over budget when it passes its absolute limit, or when it is worse than the baseline by more than its
allowed drift. A rule may carry `known`: a problem written down and not fixed. It is reported and does not fail
as long as it gets no worse. Remove the word when it is fixed.

## 3. The baseline

```bash
npm run build
PERF_UPDATE_BASELINE=1 npm run perf        # stores the counts of this run, keeps the other entries
PERF_UPDATE_BASELINE=1 npm run perf:soak
PERF_UPDATE_BASELINE=1 PERF_TIMINGS=1 npm run perf:full   # timings too: quiet machine only
```

Renew it when a change is meant to cost something, in the same commit, and say why. Never renew it to make a run pass.

## 4. What is measured

- **`load.*`, `reload4x.*`**: transfer and requests until the world is on screen, first interface and world frames, long tasks; then a
  repeat visit with the service worker and a saved game.
- **`scene.*`**: `renderer.info` on the heaviest island, decorated, for a player with two years of history.
- **`frame.*`**: frame times and script per frame walking at noon and at night, idle, and behind a panel.
- **`rest.*`, `hidden.*`**: saves and timers while nothing happens and while the tab is hidden. Both should be close to nothing.
- **`tap.*`, `travel.*`**: main-thread work between a tap and the frame that answers it; the longest freeze while sailing.
- **`save.*`**: size of a heavy save, main-thread cost of an autosave, and what one finished task sends to the worker.
- **`soak.*`**: growth of heap, DOM nodes, listeners and GPU resources per lap, after the caches are warm.

`?e2e=perf` is the test mode without the save system's own self-checks, which would otherwise be measured too.
`src/core/three/PerfProbe.tsx` reads the renderer; it is only mounted in test mode.

## 5. Rules that keep it fast

- **A renderer that comes and goes must not draw shared objects.** three.js leaves a listener on every material,
  geometry and texture a renderer has drawn. A preview that uses the world's materials is kept alive by them, with its canvas and
  page nodes, after it is closed. Clone what it draws and dispose of the clones (`MaterialKit` in `src/avatar/rig.ts`).
- **Replace state, never change it in place.** The save system finds what changed by identity (`src/core/save-delta.ts`).
  A change inside the same object is not seen until the app leaves the screen, and test mode reports it.
- **Nothing runs while hidden.** Stop intervals and loops in `onAppPause`, start them in `onAppResume` (`src/core/platform.ts`).
- **Frame code allocates nothing** and does not touch React state.
- **Reading layout after writing styles** forces the browser to lay the page out at once. Read first, or wait a frame.
- **Heavy panels load on first use** (`src/core/lazy.tsx`), and anything they build is spread over several frames.
