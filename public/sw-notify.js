/*
 * Tidy Isles — notification taps (imported into the generated service worker, see vite.config.ts).
 * A tap focuses the open game and asks it to show the quest log; if no window is left, it opens one there.
 * This file never shows a notification by itself: with no server there is nothing to wake it up.
 */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const client = windows.find((c) => c.url.startsWith(self.registration.scope)) || windows[0];
      if (client) {
        try {
          await client.focus();
        } catch (e) {
          /* focusing is best effort */
        }
        client.postMessage({ type: 'tidy:notification-open' });
        return;
      }
      await self.clients.openWindow(new URL('./?quests=1', self.registration.scope).href);
    })()
  );
});
