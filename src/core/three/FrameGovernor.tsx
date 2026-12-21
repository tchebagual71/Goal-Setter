/**
 * Halves the 3D world's frame rate while a modal panel covers it. OWNER: lead (src/core).
 * The world stays visible (dimmed) behind panel sheets, so it keeps animating, just at ~30 fps; this frees the
 * main thread and GPU for scrolling panels and the wardrobe's own preview canvas, and saves battery.
 * Full rate resumes instantly when the panel closes, while decorating, and during celebrations.
 */
import { useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { bus } from '../events';
import { useUI } from '../ui-store';

/** Read by adaptive quality: while throttled, frame times are not a performance signal. */
export const frameGovernor = { throttled: false };

export function FrameGovernor() {
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);
  const covered = useUI((s) => s.panel !== null && !s.decorating);
  const [celebrations, setCelebrations] = useState(0);
  const celebrating = celebrations > 0;

  useEffect(() => {
    const offStart = bus.on('celebration:start', () => setCelebrations((n) => n + 1));
    const offEnd = bus.on('celebration:end', () => setCelebrations((n) => Math.max(0, n - 1)));
    return () => {
      offStart();
      offEnd();
    };
  }, []);

  const throttle = covered && !celebrating;
  useEffect(() => {
    if (!throttle) return;
    frameGovernor.throttled = true;
    setFrameloop('demand');
    let raf = 0;
    let odd = false;
    const tick = () => {
      odd = !odd;
      if (odd) invalidate();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      frameGovernor.throttled = false;
      setFrameloop('always');
    };
  }, [throttle, setFrameloop, invalidate]);

  return null;
}
