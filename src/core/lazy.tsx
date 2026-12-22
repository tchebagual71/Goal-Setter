/**
 * Code-splitting helper. OWNER: lead (src/core).
 * `lazyComponent` wraps a dynamic import in React.lazy + Suspense and registers the loader so
 * `prefetchLazyComponents()` can warm every split chunk while the browser is idle after the first frame:
 * startup parses less JavaScript, yet opening a panel never waits on the network (and the PWA service worker
 * precaches every chunk, so this all works offline).
 */
import { ErrorBoundary } from './ErrorBoundary';
import { lazy, Suspense, type ComponentType, type JSX } from 'react';

const loaders: (() => Promise<unknown>)[] = [];

export function lazyComponent<P extends object>(load: () => Promise<ComponentType<P>>): (props: P) => JSX.Element {
  loaders.push(load);
  // A chunk can fail to load once (flaky network, a deploy swapped the files): retry before giving up.
  const loadWithRetry = () => load().catch(() => new Promise<ComponentType<P>>((res, rej) => setTimeout(() => load().then(res, rej), 600)));
  const L = lazy(() => loadWithRetry().then((C) => ({ default: C })));
  function LazyComponent(props: P) {
    return (
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <L {...props} />
        </Suspense>
      </ErrorBoundary>
    );
  }
  return LazyComponent;
}

/**
 * Register data that nothing on the first frame needs (more item models, dialogue): it is fetched with the panels
 * once the game is idle. Whoever uses it must cope with it not being there yet.
 */
export function loadWhenIdle(load: () => Promise<unknown>): void {
  if (prefetched) void load().catch(() => undefined);
  else loaders.push(load);
}

let prefetched = false;
/** Fetch every registered chunk once the app is idle (only the first call does anything). */
export function prefetchLazyComponents(): void {
  if (prefetched || typeof window === 'undefined') return;
  prefetched = true;
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  const whenIdle = (fn: () => void) => (ric ? ric(fn, { timeout: 4000 }) : setTimeout(fn, 1500));
  // One at a time: parsing a dozen chunks in one go is a visible hitch on a phone.
  const next = (i: number): void => {
    const load = loaders[i];
    if (load) whenIdle(() => void load().catch(() => undefined).then(() => next(i + 1)));
  };
  next(0);
}
