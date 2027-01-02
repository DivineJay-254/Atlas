import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          // Kokoro loads lazily and caches through the browser, never precache it.
          globIgnores: ['**/ort-*.wasm', '**/kokoro-*.js', '**/kokoro-vendor-*.js'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          // Offline: the app shell loads from cache, read only API
          // answers fall back to the last good copy, and fonts and
          // images are cached. Writes are never cached. Messages
          // sent offline queue on the device instead, see
          // src/services/offlineQueue.ts.
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /\/api\/(health|skills|atlas\/skills|templates|plugins|providers|beta|cloud\/health)$/,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'atlas-api-readonly',
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 32, maxAgeSeconds: 60 * 60 * 24 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'atlas-fonts',
                expiration: { maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|svg|webp|ico)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'atlas-images',
                expiration: { maxEntries: 64, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Atlas AI Assistant',
          short_name: 'Atlas',
          description:
            'Talk to Atlas on your phone or computer, plan work, and approve each important step.',
          lang: 'en',
          dir: 'ltr',
          categories: ['productivity', 'utilities'],
          prefer_related_applications: false,
          theme_color: '#050714',
          background_color: '#050714',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      // Keep the first load lean. Heavy libraries cache separately,
      // and panels in App.tsx load on demand with React.lazy.
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('kokoro-js') || id.includes('@huggingface') || id.includes('onnxruntime')) return 'kokoro-vendor';
            if (id.includes('firebase') || id.includes('@firebase')) return 'firebase';
            if (id.includes('motion') || id.includes('framer-motion')) return 'motion';
            if (id.includes('lucide-react')) return 'icons';
            if (id.includes('react') || id.includes('scheduler')) return 'react';
            return 'vendor';
          },
        },
      },
    },
    optimizeDeps: {
      // Kokoro loads lazily on first speech, never in the first bundle.
      exclude: ['kokoro-js', '@huggingface/transformers'],
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify. File watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
