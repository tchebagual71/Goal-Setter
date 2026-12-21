/**
 * Code-splitting helper. OWNER: lead (src/core).
 * `lazyComponent` wraps a dynamic import in React.lazy + Suspense and registers the loader so
 * `prefetchLazyComponents()` can warm every split chunk while the browser is idle after the first frame:
 * startup parses less JavaScript, yet opening a panel never waits on the network (and the PWA service worker
 * precaches every chunk, so this all works offline).
 */
import { lazy, Suspense, type ComponentType, type JSX } from 'react';

const loaders: (() => Promise<unknown>)[] = [];

export function lazyComponent<P extends object>(load: () => Promise<ComponentType<P>>): (props: P) => JSX.Element {
  loaders.push(load);
  const L = lazy(() => load().then((C) => ({ default: C })));
  function LazyComponent(props: P) {
    return (
      <Suspense fallback={null}>
        <L {...props} />
      </Suspense>
    );
  }
  return LazyComponent;
}

let prefetched = false;
/** Fetch every registered chunk once the app is idle (only the first call does anything). */
export function prefetchLazyComponents(): void {
  if (prefetched || typeof window === 'undefined') return;
  prefetched = true;
  const run = () => {
    for (const load of loaders) void load().catch(() => undefined);
  };
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(run, { timeout: 4000 });
  else setTimeout(run, 1500);
}
