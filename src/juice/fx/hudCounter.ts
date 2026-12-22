/**
 * For the HUD: a number that juice counts for you.
 *
 *   const ref = useHudCounter('coins', coins, formatCompact);
 *   <span ref={ref} className="hud-pill__n" aria-hidden="true" />      // no children: juice writes the text
 *
 * The span then holds the old value while reward pieces are in the air, climbs as each one lands, counts up
 * gently on its own for changes that have no payout (and under reduced motion), and falls straight back on a
 * purchase or an undo. Text is written from requestAnimationFrame, so counting causes no React commits.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { registerHudCounter, setHudCounterValue, type CounterKind } from './payout';

export function useHudCounter(kind: CounterKind, value: number, format?: (n: number) => string): RefObject<HTMLSpanElement | null> {
  const ref = useRef<HTMLSpanElement | null>(null);
  const live = useRef({ value, format });

  useEffect(() => {
    live.current.value = value;
    live.current.format = format;
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    return registerHudCounter(kind, el, live.current.value, (n) => (live.current.format ?? String)(n));
  }, [kind]);

  useEffect(() => {
    setHudCounterValue(kind, value);
  }, [kind, value]);

  return ref;
}
