import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Connect } from 'vite';

// Single source of truth for the version shown in the dashboard: read it from
// package.json at build time so the Login screen always reflects the actual
// release (bumped via `npm version`), instead of a hard-coded literal that
// silently drifts. APP_VERSION env still overrides if explicitly provided.
const { version: pkgVersion } = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf-8')) as {
  version: string;
};

// Middleware to rewrite /tuma/* requests to /index.html for SPA client-side routing.
// Vite's built-in SPA fallback only handles the root; sub-path routes like /tuma/connect
// need explicit rewriting so the dev server returns index.html instead of a 404.
function tumaHistoryFallback(): Connect.NextHandleFunction {
  return (req, _res, next) => {
    if (req.url && req.url.startsWith('/tuma') && !req.url.includes('.')) {
      req.url = '/index.html';
    }
    next();
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    {
      name: 'tuma-spa-fallback',
      configureServer(server) {
        // Run before Vite's internal middleware so /tuma/* paths get rewritten
        server.middlewares.use(tumaHistoryFallback());
      },
    },
    react(),
  ],
  appType: 'spa', // Enable SPA fallback for client-side routing
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || pkgVersion),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  server: {
    port: 2886,
    proxy: {
      '/api': {
        target: 'http://localhost:2785',
        changeOrigin: true,
        secure: false,
      },
      // Proxy the WebSocket (socket.io) transport so the dashboard's real-time
      // chats/sessions streams work against the dev backend.
      '/socket.io': {
        target: 'http://localhost:2785',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
