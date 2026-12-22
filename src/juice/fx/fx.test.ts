import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSettings } from '../../core/settings';
import { confettiAt, sparkleAt } from './confetti';
import { haptic, HAPTIC_PATTERNS } from './haptics';
import { popKeyframes, screenPop } from './screenPop';

afterEach(() => {
  useSettings.getState().update({ haptics: true, motionPreference: 'full' });
});

describe('haptics', () => {
  it('vibrates with the named pattern when enabled', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    useSettings.getState().update({ haptics: true });
    haptic('success');
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERNS.success);
  });

  it('respects the haptics setting', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    useSettings.getState().update({ haptics: false });
    haptic('big');
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe('screen pop & confetti', () => {
  it('builds a spring that settles back to scale(1)', () => {
    const k = popKeyframes(1);
    expect(k[0].transform).toBe('scale(1)');
    expect(k[k.length - 1].transform).toBe('scale(1)');
    // a tiny squeeze first (the held beat), then the spring
    expect(k[1].transform).toBe('scale(0.9880)');
    expect(k[2].transform).toBe('scale(1.0400)');
  });

  it('skips the pop under reduced motion', () => {
    const root = document.createElement('div');
    root.id = 'root';
    const animate = vi.fn();
    Object.defineProperty(root, 'animate', { value: animate });
    document.body.appendChild(root);
    useSettings.getState().update({ motionPreference: 'reduced' });
    screenPop(1);
    expect(animate).not.toHaveBeenCalled();
    useSettings.getState().update({ motionPreference: 'full' });
    screenPop(1);
    expect(animate).toHaveBeenCalledTimes(1);
    root.remove();
  });

  it('confetti no-ops safely without a 2D canvas', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(() => confettiAt(10, 10, 50)).not.toThrow();
    expect(() => sparkleAt(10, 10)).not.toThrow();
    spy.mockRestore();
  });
});
