import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  __resetNativePlatformForTests,
  canMirrorSave,
  canScheduleNotifications,
  emitAppPause,
  emitAppResume,
  exportTextFile,
  hapticsSupported,
  installNativePlatform,
  installState,
  isNativeApp,
  mirrorSave,
  notificationPermission,
  onAppPause,
  onAppResume,
  playHaptic,
  requestPersistentStorage,
  scheduleAppNotification,
  setAppBadge,
  showAppNotification
} from './platform';

afterEach(() => {
  __resetNativePlatformForTests();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'vibrate');
});

describe('platform: the web implementation', () => {
  it('does nothing, safely, where a feature is missing', async () => {
    expect(isNativeApp()).toBe(false);
    expect(hapticsSupported()).toBe(false);
    expect(playHaptic('tick', 8)).toBe(false);
    expect(canScheduleNotifications()).toBe(false);
    expect(await scheduleAppNotification({ title: 'x', body: 'y', tag: 't', at: Date.now() + 1000 })).toBe(false);
    expect(canMirrorSave()).toBe(false);
    await expect(mirrorSave('{}')).resolves.toBeUndefined();
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('plays the pattern through navigator.vibrate, and survives a browser that throws', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    expect(hapticsSupported()).toBe(true);
    expect(playHaptic('success', [14, 40, 22])).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([14, 40, 22]);
    vibrate.mockImplementation(() => {
      throw new Error('blocked by policy');
    });
    expect(playHaptic('tick', 8)).toBe(false);
  });

  it('reports pause and resume from the page becoming hidden and visible', () => {
    const paused = vi.fn();
    const resumed = vi.fn();
    const offPause = onAppPause(paused);
    const offResume = onAppResume(resumed);
    const state = vi.spyOn(document, 'visibilityState', 'get');

    state.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(paused).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event('pagehide'));
    expect(paused).toHaveBeenCalledTimes(2);

    state.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(resumed).toHaveBeenCalledTimes(1);

    offPause();
    offResume();
    emitAppPause();
    emitAppResume();
    expect(paused).toHaveBeenCalledTimes(2);
    expect(resumed).toHaveBeenCalledTimes(1);
  });

  it('a listener that throws does not stop the others (the save flush must still run)', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const after = vi.fn();
    const off1 = onAppPause(() => {
      throw new Error('boom');
    });
    const off2 = onAppPause(after);
    emitAppPause();
    expect(after).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalled();
    off1();
    off2();
  });

  it('exports a file as a download', async () => {
    const createObjectURL = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    expect(await exportTextFile('save.json', '{"a":1}')).toBe('downloaded');
    expect(click).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });
});

describe('platform: a native shell', () => {
  it('takes over exactly the parts it provides', async () => {
    const haptic = vi.fn(() => true);
    const exportFile = vi.fn(async () => 'shared' as const);
    const saved: string[] = [];
    const setBadge = vi.fn();
    const scheduled: number[] = [];
    installNativePlatform({
      haptic,
      exportFile,
      setBadge,
      mirrorSave: async (json) => void saved.push(json),
      storagePersisted: async () => true,
      notifications: {
        permission: () => 'granted',
        request: async () => 'granted',
        show: async () => true,
        schedule: async (n) => {
          scheduled.push(n.at);
          return true;
        },
        cancel: async () => undefined
      }
    });

    expect(isNativeApp()).toBe(true);
    expect(installState()).toBe('installed');
    expect(playHaptic('success', [14, 40, 22])).toBe(true);
    expect(haptic).toHaveBeenCalledWith('success');
    expect(await exportTextFile('save.json', '{}')).toBe('shared');
    expect(exportFile).toHaveBeenCalledWith('save.json', '{}', 'application/json');
    await mirrorSave('{"v":1}');
    expect(saved).toEqual(['{"v":1}']);
    expect(await requestPersistentStorage()).toBe(true);
    setAppBadge(3);
    expect(setBadge).toHaveBeenCalledWith(3);
    expect(notificationPermission()).toBe('granted');
    expect(await showAppNotification({ title: 'a', body: 'b', tag: 't' })).toBe(true);
    expect(canScheduleNotifications()).toBe(true);
    expect(await scheduleAppNotification({ title: 'a', body: 'b', tag: 't', at: 123 })).toBe(true);
    expect(scheduled).toEqual([123]);
  });

  it('a shell that fails behaves like a browser without the feature', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    installNativePlatform({
      haptic: () => {
        throw new Error('no engine');
      },
      exportFile: () => Promise.reject(new Error('no share sheet')),
      mirrorSave: () => Promise.reject(new Error('disk full')),
      storagePersisted: () => Promise.reject(new Error('x'))
    });
    expect(playHaptic('tick', 8)).toBe(false);
    expect(await exportTextFile('a.json', '{}')).toBe('failed');
    await expect(mirrorSave('{}')).resolves.toBeUndefined();
    expect(await requestPersistentStorage()).toBe(false);
  });
});
