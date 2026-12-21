/** Springy "screen pop": scales #root with the Web Animations API. Disabled under reduced motion. */
import { getSettings } from '../../core/settings';

let current: Animation | null = null;

/** Spring keyframes for a given strength (0..1+). Exported for tests. */
export function popKeyframes(strength: number): Keyframe[] {
  const s = Math.min(1.5, Math.max(0, strength));
  const a = 0.04 * s;
  return [
    { transform: 'scale(1)' },
    { transform: `scale(${(1 + a).toFixed(4)})`, offset: 0.18 },
    { transform: `scale(${(1 - a * 0.45).toFixed(4)})`, offset: 0.42 },
    { transform: `scale(${(1 + a * 0.2).toFixed(4)})`, offset: 0.66 },
    { transform: `scale(${(1 - a * 0.06).toFixed(4)})`, offset: 0.84 },
    { transform: 'scale(1)' }
  ];
}

export function screenPop(strength = 1): void {
  if (getSettings().reducedMotion) return;
  if (typeof document === 'undefined') return;
  const root = document.getElementById('root');
  if (!root || typeof root.animate !== 'function') return;
  try {
    current?.cancel();
    current = root.animate(popKeyframes(strength), { duration: 520 + 120 * Math.min(1.5, strength), easing: 'ease-out' });
    current.onfinish = () => {
      current = null;
    };
  } catch {
    current = null;
  }
}
