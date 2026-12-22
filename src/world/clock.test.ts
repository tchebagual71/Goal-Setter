import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});

function show(visible: boolean): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: visible ? 'visible' : 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('world clock', () => {
  it('has no timer while the app is hidden, and catches up on the way back', async () => {
    vi.useFakeTimers();
    vi.resetModules();
    const { startClock } = await import('./clock');
    startClock();
    expect(vi.getTimerCount()).toBe(1);
    show(false);
    expect(vi.getTimerCount()).toBe(0);
    show(true);
    show(true);
    expect(vi.getTimerCount()).toBe(1);
  });
});
