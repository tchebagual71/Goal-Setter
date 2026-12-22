/**
 * What the game asks of the device it runs on. OWNER: lead (src/core).
 *
 * Everything outside the page itself goes through this file: haptics, local notifications, the app icon badge,
 * installing, keeping storage, handing a file to the player, and being told when the app goes to the background
 * and comes back. Game code never touches `navigator.vibrate`, `Notification`, `navigator.storage` or
 * `visibilitychange` directly.
 *
 * There are two implementations:
 *  - the web one, in this file. Every API is feature detected and every call is safe where it is missing
 *    (iOS Safari in a tab, desktop Firefox, tests). There is no server: a web notification can only be shown while
 *    the page is open or still alive in the background.
 *  - a native shell (the iPhone app, docs/IOS.md), which calls `installNativePlatform()` once at boot with the parts
 *    it does better: real haptics, notifications scheduled with the system, the share sheet, a copy of the save
 *    in the app's Documents folder. Whatever it leaves out stays on the web implementation.
 */

/* ---------------- the seam for a native shell ---------------- */

/** The kinds of touch feedback the game uses. A native shell maps them to the system's own (docs/IOS.md). */
export type HapticKind = 'tick' | 'select' | 'success' | 'big' | 'error';

export type FileExportOutcome = 'downloaded' | 'shared' | 'cancelled' | 'failed';

export interface ScheduledNotification extends AppNotification {
  /** When to show it (epoch ms). */
  at: number;
}

/**
 * What a native shell can take over. Every member is optional. Nothing here may throw: catch inside and return the
 * "did not happen" value, so the game behaves exactly as it does in a browser without that feature.
 */
export interface NativePlatform {
  /** Play the system's haptic for this kind. Return false if it could not be played. */
  haptic?: (kind: HapticKind) => boolean;
  notifications?: {
    /** Current permission, without asking (keep it cached; refresh it on resume). */
    permission: () => NotifyPermission;
    request: () => Promise<NotifyPermission>;
    show: (n: AppNotification) => Promise<boolean>;
    /** Hand a notification to the system for later: it fires even when the app is closed. Same tag replaces. */
    schedule: (n: ScheduledNotification) => Promise<boolean>;
    cancel: (tag: string) => Promise<void>;
  };
  /** Show a count on the app icon; zero clears it. */
  setBadge?: (count: number) => void;
  /** Give the player a file: on iPhone, write it and open the share sheet. */
  exportFile?: (name: string, text: string, mime: string) => Promise<FileExportOutcome>;
  /**
   * Keep a copy of the save somewhere that outlives the web view's storage (the app's Documents folder).
   * Called with the whole save as JSON when the app goes to the background after changes.
   */
  mirrorSave?: (json: string) => Promise<void>;
  /** The copy `mirrorSave` kept, or null. Read at boot only when the web view's storage holds no save. */
  readSaveMirror?: () => Promise<string | null>;
  /** True once storage cannot be evicted by the system (always, for an app's own container). */
  storagePersisted?: () => Promise<boolean>;
}

let native: NativePlatform | null = null;

/**
 * Called once by the native shell, before the game boots (see docs/IOS.md for the Capacitor implementation).
 * Until then, and on the web for ever, everything below uses the browser.
 */
export function installNativePlatform(impl: NativePlatform): void {
  native = impl;
  notifyInstall();
}

/** True inside the native app. */
export function isNativeApp(): boolean {
  return native !== null;
}

/** Test helper. */
export function __resetNativePlatformForTests(): void {
  native = null;
}

/* ---------------- app lifecycle ---------------- */

const pauseListeners = new Set<() => void>();
const resumeListeners = new Set<() => void>();
let lifecycleAttached = false;

function emit(listeners: Set<() => void>): void {
  for (const l of [...listeners]) {
    try {
      l();
    } catch (err) {
      console.error('[platform] lifecycle listener failed', err);
    }
  }
}

function attachLifecycle(): void {
  if (lifecycleAttached || typeof window === 'undefined' || typeof document === 'undefined') return;
  lifecycleAttached = true;
  document.addEventListener('visibilitychange', () => emit(document.visibilityState === 'hidden' ? pauseListeners : resumeListeners));
  // The last event a page is sure to get (also when it goes into the back/forward cache)...
  window.addEventListener('pagehide', () => emit(pauseListeners));
  // ...and the one it gets when it comes back out of that cache without a reload.
  window.addEventListener('pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted) emit(resumeListeners);
  });
}

/**
 * The app is leaving the screen: the tab was hidden, the phone locked, another app came to the front, or the page
 * is being closed. This can be the last code that runs, so listeners must finish synchronously what must not be
 * lost. May fire more than once before the next resume.
 */
export function onAppPause(listener: () => void): () => void {
  attachLifecycle();
  pauseListeners.add(listener);
  return () => {
    pauseListeners.delete(listener);
  };
}

/** The app is on screen again. */
export function onAppResume(listener: () => void): () => void {
  attachLifecycle();
  resumeListeners.add(listener);
  return () => {
    resumeListeners.delete(listener);
  };
}

/** For a native shell whose own pause/resume events are more dependable than the web view's. */
export function emitAppPause(): void {
  emit(pauseListeners);
}
export function emitAppResume(): void {
  emit(resumeListeners);
}

/** Is the game on screen right now? */
export function isAppActive(): boolean {
  return typeof document === 'undefined' || document.visibilityState === 'visible';
}

/* ---------------- haptics ---------------- */

/** Can this device give touch feedback at all? (No iOS browser can; the iPhone app can.) */
export function hapticsSupported(): boolean {
  if (native?.haptic) return true;
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/**
 * Touch feedback. `pattern` is what the web plays (ms on, off, on, …); a native shell plays its own haptic for
 * `kind`. Returns whether anything was played. Settings and throttling are the caller's business (src/juice).
 */
export function playHaptic(kind: HapticKind, pattern: number | number[]): boolean {
  try {
    if (native?.haptic) return native.haptic(kind);
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    return navigator.vibrate(pattern);
  } catch {
    // Some browsers throw when vibration is blocked by policy.
    return false;
  }
}

/* ---------------- storage ---------------- */

/** Ask the browser not to evict this origin's storage under pressure. Resolves to whether it is persistent now. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (native?.storagePersisted) return await native.storagePersisted();
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/** Bytes used and available, or null where the browser does not say. */
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    return typeof usage === 'number' && typeof quota === 'number' ? { usage, quota } : null;
  } catch {
    return null;
  }
}

/** Does the shell keep its own copy of the save (see `NativePlatform.mirrorSave`)? */
export function canMirrorSave(): boolean {
  return typeof native?.mirrorSave === 'function';
}

/** Hand the shell the save to keep. Does nothing on the web. Never rejects. */
export async function mirrorSave(json: string): Promise<void> {
  try {
    await native?.mirrorSave?.(json);
  } catch (err) {
    console.warn('[platform] the save copy could not be stored', err);
  }
}

/** The shell's copy of the save, or null (always on the web). Never rejects. */
export async function readSaveMirror(): Promise<string | null> {
  try {
    return (await native?.readSaveMirror?.()) ?? null;
  } catch (err) {
    console.warn('[platform] the save copy could not be read', err);
    return null;
  }
}

/* ---------------- files ---------------- */

/** Give the player a text file to keep: a download in a browser, the share sheet in the native app. */
export async function exportTextFile(name: string, text: string, mime = 'application/json'): Promise<FileExportOutcome> {
  try {
    if (native?.exportFile) return await native.exportFile(name, text, mime);
    if (typeof document === 'undefined') return 'failed';
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/* ---------------- installing ---------------- */

/** Chromium's install prompt event (not in lib.dom). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * - `installed`: running as an installed app (nothing to offer).
 * - `prompt`: the browser handed us its install prompt; a button can open it.
 * - `ios`: iPhone / iPad Safari: installing is "Share → Add to Home Screen", there is no prompt to open.
 * - `manual`: no prompt available (yet); the browser's own menu may still offer it.
 */
export type InstallState = 'installed' | 'prompt' | 'ios' | 'manual';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let justInstalled = false;
const installListeners = new Set<() => void>();

function notifyInstall(): void {
  for (const l of [...installListeners]) l();
}

/** True when the game runs as an installed app (home screen icon / its own window). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(display-mode: standalone)').matches : false;
  const ios = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mq || ios;
}

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with a touch screen). */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

export function installState(): InstallState {
  if (native || justInstalled || isStandalone()) return 'installed';
  if (deferredPrompt) return 'prompt';
  if (isIOS()) return 'ios';
  return 'manual';
}

/** Subscribe to install state changes (the prompt arriving, the app getting installed). */
export function onInstallChange(listener: () => void): () => void {
  installListeners.add(listener);
  return () => {
    installListeners.delete(listener);
  };
}

/** Open the browser's install prompt (only from a tap). */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const ev = deferredPrompt;
  if (!ev) return 'unavailable';
  // The event can be used once.
  deferredPrompt = null;
  try {
    await ev.prompt();
    const choice = await ev.userChoice;
    if (choice.outcome === 'accepted') justInstalled = true;
    notifyInstall();
    return choice.outcome;
  } catch {
    notifyInstall();
    return 'unavailable';
  }
}

let installCaptureAttached = false;
/** Hold on to `beforeinstallprompt` so Settings can offer "Install app" later (idempotent). */
export function captureInstallPrompt(): void {
  if (installCaptureAttached || typeof window === 'undefined') return;
  installCaptureAttached = true;
  window.addEventListener('beforeinstallprompt', (e) => {
    // Keep the browser's own mini-infobar away; the offer lives in Settings, where the player looks for it.
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notifyInstall();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    justInstalled = true;
    notifyInstall();
  });
}

// The prompt event can arrive before any component mounts, so listen from module load.
captureInstallPrompt();

/** Test helper. */
export function __resetInstallForTests(): void {
  deferredPrompt = null;
  justInstalled = false;
}

/* ---------------- app icon badge ---------------- */

type BadgeNavigator = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

export function badgeSupported(): boolean {
  if (native?.setBadge) return true;
  return typeof navigator !== 'undefined' && typeof (navigator as BadgeNavigator).setAppBadge === 'function';
}

/** Show a count on the app icon; zero (or less) clears it. Does nothing where badges are not supported. */
export function setAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as BadgeNavigator;
  try {
    const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    if (native?.setBadge) {
      native.setBadge(n);
      return;
    }
    if (n > 0) {
      if (typeof nav.setAppBadge === 'function') void nav.setAppBadge(n).catch(() => undefined);
    } else if (typeof nav.clearAppBadge === 'function') void nav.clearAppBadge().catch(() => undefined);
    else if (typeof nav.setAppBadge === 'function') void nav.setAppBadge(0).catch(() => undefined);
  } catch {
    /* badges are a nicety: never let one break the game */
  }
}

/* ---------------- notifications ---------------- */

export type NotifyPermission = 'unsupported' | 'default' | 'granted' | 'denied';

export function notificationPermission(): NotifyPermission {
  if (native?.notifications) return native.notifications.permission();
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  const p = Notification.permission;
  return p === 'granted' || p === 'denied' ? p : 'default';
}

/** Ask the browser for permission. Call only from the player's own tap on the Settings toggle. */
export async function requestNotificationPermission(): Promise<NotifyPermission> {
  if (native?.notifications) {
    try {
      return await native.notifications.request();
    } catch {
      return native.notifications.permission();
    }
  }
  if (notificationPermission() === 'unsupported') return 'unsupported';
  try {
    await new Promise<void>((resolve) => {
      // Old Safari takes a callback and returns nothing; everyone else returns a promise.
      const maybe = Notification.requestPermission(() => resolve()) as Promise<NotificationPermission> | undefined;
      if (maybe && typeof maybe.then === 'function') maybe.then(() => resolve(), () => resolve());
    });
  } catch {
    /* treated as "not granted" below */
  }
  return notificationPermission();
}

/** Message the service worker posts to the page when a notification is tapped. */
export const NOTIFICATION_OPEN_MESSAGE = 'tidy:notification-open';

export interface AppNotification {
  title: string;
  body: string;
  /** Same tag replaces the earlier notification instead of stacking. */
  tag: string;
}

const openListeners = new Set<() => void>();

/** Called when the player taps one of our notifications (the app has been focused already). */
export function onNotificationOpen(listener: () => void): () => void {
  openListeners.add(listener);
  attachOpenChannel();
  return () => {
    openListeners.delete(listener);
  };
}

function emitOpen(): void {
  for (const l of [...openListeners]) l();
}

/** For a native shell: the player tapped one of our notifications. */
export function emitNotificationOpen(): void {
  emitOpen();
}

let openChannelAttached = false;
function attachOpenChannel(): void {
  if (openChannelAttached || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  openChannelAttached = true;
  try {
    navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
      const data = e.data as { type?: unknown } | null;
      if (data && data.type === NOTIFICATION_OPEN_MESSAGE) emitOpen();
    });
  } catch {
    /* no service worker messaging here */
  }
}

/**
 * Show a local notification. Returns false (and does nothing) without permission or support.
 * Goes through the service worker when one is active (required on Android, and its click handler can focus
 * the app); otherwise falls back to a page notification.
 */
export async function showAppNotification(n: AppNotification): Promise<boolean> {
  if (notificationPermission() !== 'granted') return false;
  if (native?.notifications) {
    try {
      return await native.notifications.show(n);
    } catch {
      return false;
    }
  }
  const options: NotificationOptions = { body: n.body, tag: n.tag, icon: './icon-192.png', badge: './icon-192.png' };
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(n.title, options);
        return true;
      }
    }
  } catch {
    /* fall through to a page notification */
  }
  try {
    const note = new Notification(n.title, options);
    note.onclick = () => {
      try {
        window.focus();
      } catch {
        /* focusing is best effort */
      }
      note.close();
      emitOpen();
    };
    return true;
  } catch {
    // Android Chrome throws here without a service worker: nothing to show, nothing broken.
    return false;
  }
}

/**
 * Can a notification be handed to the system for later, so that it arrives with the app closed? Only the native
 * app can: the web has no way to do this without a push server.
 */
export function canScheduleNotifications(): boolean {
  return typeof native?.notifications?.schedule === 'function';
}

/** Schedule a notification with the system. False (and nothing scheduled) on the web or without permission. */
export async function scheduleAppNotification(n: ScheduledNotification): Promise<boolean> {
  if (!native?.notifications || notificationPermission() !== 'granted') return false;
  try {
    return await native.notifications.schedule(n);
  } catch {
    return false;
  }
}

/** Take back a scheduled notification (the task was done, moved or deleted). */
export async function cancelAppNotification(tag: string): Promise<void> {
  try {
    await native?.notifications?.cancel(tag);
  } catch {
    /* nothing was scheduled, or it has fired already */
  }
}
