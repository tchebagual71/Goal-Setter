/** Number that counts up to its value by writing textContent from RAF (no per-frame React state). */
import { useEffect, useRef } from 'react';
import { getSettings } from '../../core/settings';
import { playSfx } from '../audio/sfx';
import { semi } from '../audio/synth';

export interface CountUpProps {
  value: number;
  /** Tick sound while counting. (The reward cards count silently: the pieces landing on the HUD are the sound of a payout.) */
  tick?: 'coin' | 'star';
  prefix?: string;
  className?: string;
}

export function CountUp({ value, tick, prefix = '', className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    const to = value;
    const write = (v: number) => {
      shown.current = v;
      el.textContent = `${prefix}${v}`;
    };
    if (from === to) {
      write(to);
      return;
    }
    const reduced = getSettings().reducedMotion;
    if (reduced || typeof requestAnimationFrame !== 'function') {
      write(to);
      if (tick) playSfx(tick, { volume: 0.7 });
      return;
    }
    const dur = Math.min(950, 280 + Math.abs(to - from) * 10);
    const start = performance.now();
    let raf = 0;
    let lastTick = 0;
    let ticks = 0;
    const step = (t: number) => {
      // a frame's timestamp can be a hair earlier than the moment the count was started
      const k = Math.min(1, Math.max(0, (t - start) / dur));
      const eased = 1 - Math.pow(1 - k, 3);
      const v = Math.round(from + (to - from) * eased);
      if (v !== shown.current) {
        write(v);
        if (tick && t - lastTick > (tick === 'coin' ? 62 : 140)) {
          lastTick = t;
          playSfx(tick, { pitch: semi(Math.min(12, ticks * 0.6)), volume: 0.65 });
          ticks++;
        }
      }
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, tick, prefix]);

  return <span ref={ref} className={className} />;
}
