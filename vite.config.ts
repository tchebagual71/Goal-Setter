import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Tidy Isles',
        short_name: 'Tidy Isles',
        description: 'A cozy island life-sim where your real to-do list is the quest log.',
        theme_color: '#8fd3c7',
        background_color: '#fdf6e9',
        display: 'standalone',
        orientation: 'any',
        // Relative so the game also installs from a subfolder. `id` pins the app's identity to its folder,
        // whatever happens to start_url later.
        id: './',
        start_url: './',
        scope: './',
        categories: ['productivity', 'lifestyle', 'games'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }
        ],
        // Long-press the app icon. Both are handled at boot by src/ui/launch.ts (and the query is removed).
        shortcuts: [
          {
            name: 'Add a task',
            short_name: 'Add task',
            description: 'Open quick-add to put a task in your quest log',
            url: './?add=1',
            icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }]
          },
          {
            name: 'Quest log',
            short_name: 'Quests',
            description: 'Open your quest log',
            url: './?quests=1',
            icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }]
          }
        ],
        // "Share to Tidy Isles" from another app: the shared text arrives as a prefilled quick-add.
        share_target: {
          action: './',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' }
        }
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Notification taps (focus the game, open the quest log): public/sw-notify.js.
        importScripts: ['sw-notify.js']
      }
    })
  ],
  build: {
    target: 'es2022',
    // three.js alone is ~750 kB minified (r3f registers the whole namespace); anything bigger than that is a regression worth a warning.
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks: they download/compile in parallel with the app chunk and stay cached
        // (in the browser and the service worker) across app updates.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 2 },
            { name: 'vendor', test: /node_modules[\\/]/, priority: 1 },
            // Game data grows with every content update and is needed from the first frame (a placed or worn item
            // is looked up synchronously). On its own it downloads next to the code, and a code-only release
            // leaves it cached. Its few helpers from src/core come along (they have to load first anyway).
            { name: 'items', test: /src[\\/]content[\\/]items[\\/]/, priority: 1 },
            { name: 'dialogue', test: /src[\\/]content[\\/](dialogue[\\/]|friendship)/, priority: 1 }
          ]
        }
      }
    }
  }
});
