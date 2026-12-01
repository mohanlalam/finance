import { defineConfig, type UserConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

import { VitePWA } from 'vite-plugin-pwa';
import { compression } from 'vite-plugin-compression2';

// https://vitejs.dev/config/
export default defineConfig(({ command }): UserConfig => ({
  plugins: [
    react(),
    command === 'build' && compression({ algorithms: ['brotliCompress'], exclude: [/\.(br)$/, /\.(gz)$/] }),
    command === 'build' && compression({ algorithms: ['gzip'], exclude: [/\.(br)$/, /\.(gz)$/] }),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // Precache only critical-path assets; non-critical feature chunks are
        // runtime-cached on first navigation so the SW install doesn't balloon.
        globPatterns: [
          '**/*.{css,html,ico,woff2}',
          'assets/vendor-react-*.js',
          'assets/index-*.js',
          'assets/MainApp-*.js',
          'assets/AppShell-*.js',
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.host === 'api.mfapi.in',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'amfi-api-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 24 * 60 * 60, // 1 day
              },
              networkTimeoutSeconds: 5,
            },
          },
          {
            urlPattern: ({ url }) => url.host === 'api.gold-api.com',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'gold-api-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 15 * 60, // 15 minutes
              },
              networkTimeoutSeconds: 4,
            },
          },
        ],
      },
      manifest: {
        name: 'Family Wealth Tracker',
        short_name: 'WealthTracker',
        description: 'Secure and modern Family Portfolio Tracker and Wealth Dashboard.',
        theme_color: '#080c14',
        background_color: '#080c14',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    }),
    {
      name: 'yahoo-finance-proxy',
      configureServer(server) {
        server.middlewares.use('/api/yahoo', async (req, res) => {
          try {
            const reqUrl = (req as { url?: string }).url || '';
            if (!reqUrl.startsWith('/v8/finance/chart/')) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Only /v8/finance/chart/ requests are permitted in dev proxy' }));
              return;
            }
            const targetUrl = `https://query1.finance.yahoo.com${reqUrl}`;
            const response = await fetch(targetUrl, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'application/json',
              },
            });
            res.statusCode = response.status;
            res.setHeader('Content-Type', 'application/json');
            const data = await response.text();
            res.end(data);
          } catch (e: unknown) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
          }
        });
      },
    } as Plugin
  ].filter(Boolean),
  base: command === 'serve' ? '/' : '/finance/',
  build: {
    target: 'es2020',           // ~10-15% smaller output; modern mobile supports all ES2020 features
    cssMinify: true,            // deduplicate CSS selectors across chunks
    reportCompressedSize: false, // skip gzip sizing step to speed up builds
    chunkSizeWarningLimit: 250, // feature-ai is ~230 kB (lazy-loaded on demand)
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') && !id.includes('react-router') && !id.includes('react-window')) {
              return 'vendor-react';
            }
            if (id.includes('react-router') || id.includes('@remix-run/router')) {
              return 'vendor-router';
            }
            if (id.includes('react-window')) {
              return 'vendor-virtualize';
            }
            if (id.includes('swr') || id.includes('idb-keyval')) {
              return 'vendor-utils';
            }
          }
          // Feature chunks — keep heavy infrequently-used modules isolated so
          // they are not pulled into the main bundle on cold load.
          if (
            id.includes('SmartImportModal') ||
            id.includes('smart-import') ||
            id.includes('imageEnhancer') ||
            id.includes('BatchQuarantineReview') ||
            id.includes('entityDisambiguationService') ||
            id.includes('evidenceHeatmapService')
          ) {
            return 'feature-import';
          }
          if (
            id.includes('PortfolioAssistant') ||
            id.includes('assistantEngine') ||
            id.includes('wealthStrategistEngine') ||
            id.includes('domains/ai')
          ) {
            return 'feature-ai';
          }
          if (id.includes('ExportPanel') || id.includes('backupSchema') || id.includes('backupValidator')) {
            return 'feature-export';
          }
          if (
            id.includes('TaxHarvestingView') ||
            id.includes('taxHarvesting') ||
            id.includes('capitalGains') ||
            id.includes('financialYear')
          ) {
            return 'feature-tax';
          }
        }
      }
    }
  },
}));
