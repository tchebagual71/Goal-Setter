/**
 * What the game asks of the browser as an installed app, apart from the service worker itself (see pwa.ts):
 * the install prompt, the app icon badge and local notifications.
 *
 * There is no server. Notifications are shown by this page (through its service worker when there is one),
 * so they can only fire while the app is open or still alive in the background. Every API here is feature
 * detected and every call is safe where the API is missing (iOS Safari in a tab, desktop Firefox, tests).
 */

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
  if (justInstalled || isStandalone()) return 'installed';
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
  return typeof navigator !== 'undefined' && typeof (navigator as BadgeNavigator).setAppBadge === 'function';
}

/** Show a count on the app icon; zero (or less) clears it. Does nothing where badges are not supported. */
export function setAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as BadgeNavigator;
  try {
    const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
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
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
  const p = Notification.permission;
  return p === 'granted' || p === 'denied' ? p : 'default';
}

/** Ask the browser for permission. Call only from the player's own tap on the Settings toggle. */
export async function requestNotificationPermission(): Promise<NotifyPermission> {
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
