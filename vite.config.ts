import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function readAppVersion(): string {
  const versionFile = fileURLToPath(new URL('./src/config/version.ts', import.meta.url));
  const src = readFileSync(versionFile, 'utf-8');
  const match = src.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
  return match ? match[1] : '1.0.0';
}

function qingjiServiceWorkerPlugin(): Plugin {
  const version = readAppVersion();
  const buildId = Date.now().toString(36);

  return {
    name: 'qingji-sw-generator',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = new Set<string>([
        './',
        './index.html',
        './manifest.webmanifest',
        './apple-touch-icon.png',
        './favicon.svg',
        './favicon-32.png',
        './icons/icon-192.png',
        './icons/icon-512.png',
        './icons/icon-maskable-512.png',
      ]);

      for (const fileName of Object.keys(bundle)) {
        if (fileName.endsWith('.map')) continue;
        assets.add(`./${fileName}`);
      }

      const swSource = `/* 轻记 Service Worker v${version} (${buildId}) */
const CACHE_NAME = 'qingji-shell-v${version}-${buildId}';
const PRECACHE_PATHS = ${JSON.stringify(Array.from(assets), null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      const scopeUrl = self.registration.scope;
      const requests = PRECACHE_PATHS.map((p) => new URL(p, scopeUrl).toString());
      return Promise.allSettled(
        requests.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('qingji-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never intercept cross-origin API calls (e.g. api.github.com)
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first with instant offline App Shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const indexFallback = await caches.match(new URL('./index.html', self.registration.scope).toString());
          if (indexFallback) return indexFallback;
          return caches.match(new URL('./', self.registration.scope).toString());
        })
    );
    return;
  }

  // Static assets: cache-first with background revalidation for non-hashed files
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
`;

      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: swSource,
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), qingjiServiceWorkerPlugin()],
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/xlsx')) {
            return 'xlsx-vendor';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'icons-vendor';
          }
          if (id.includes('node_modules/react')) {
            return 'react-vendor';
          }
        },
      },
    },
  },
});
