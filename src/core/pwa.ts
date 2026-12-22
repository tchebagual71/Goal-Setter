/**
 * Service worker registration (offline + installable). The install prompt, app icon badge and notification
 * helpers live in ./platform.ts (re-exported here); they are kept apart so they can be imported without the
 * build-time `virtual:pwa-register` module.
 */
import { isNativeApp } from './platform';
import { saveNow } from './save';
import { useUI } from './ui-store';

/**
 * A new version never reloads the page under the player. It waits; they are told once and it applies on the
 * next launch, or right away if they tap Reload in Settings.
 */
let applyUpdate: (() => Promise<void>) | null = null;

export function updateReady(): boolean {
  return applyUpdate !== null;
}

export async function reloadForUpdate(): Promise<void> {
  await saveNow().catch(() => undefined);
  if (applyUpdate) await applyUpdate();
  else window.location.reload();
}

export function registerServiceWorker(): void {
  // The native app carries its files with it; updates come from the App Store (docs/IOS.md).
  if (isNativeApp()) return;
  if (import.meta.env.DEV || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  void import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      immediate: true,
      onNeedRefresh() {
        applyUpdate = () => update(true);
        useUI.getState().toast({ text: 'A fresh version is ready. It will load next time you open Tidy Isles.', tone: 'info', ttlMs: 6000 });
      },
    });
  });
}

export * from './platform';
