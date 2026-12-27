import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  // APP_URL is injected by the hosted Google AI Studio preview. Its proxy
  // does not reliably forward Vite's HMR WebSocket, so use manual refresh there.
  const isHostedPreview = Boolean(String(process.env.APP_URL || '').trim());
  const disableHmr = process.env.DISABLE_HMR === 'true' || isHostedPreview;

  return {
    plugins: [react(), tailwindcss()],
    // Keep the BG0 browser runtime in Vite's dependency optimizer. Its first
    // import is behind a lazy route, so a stale optimizer cache can otherwise
    // serve a 504 for the dynamically loaded tool after dependency changes.
    optimizeDeps: {
      include: ['@bg0/browser'],
    },
    resolve: {
      alias: {
        '@': path.resolve(projectRoot, '.'),
      },
    },
    server: {
      hmr: !disableHmr,
      // Disable the WebSocket itself as well as the HMR client in hosted preview.
      ws: disableHmr ? (false as const) : undefined,
      // The hosted preview is refreshed manually; avoid running an unused watcher.
      watch: disableHmr ? null : {},
    },
  };
});
