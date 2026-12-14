import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    'PORT environment variable is required but was not provided.',
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;

if (!basePath) {
  throw new Error(
    'BASE_PATH environment variable is required but was not provided.',
  );
}

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    runtimeErrorOverlay({
      // This overlay turns browser events without an Error payload (for
      // example, failed image/resource events) into a synthetic fatal modal.
      // Keep real JavaScript Error objects visible, but ignore that placeholder.
      filter: (error) => error.message !== '(unknown runtime error)',
    }),
    ...(process.env.NODE_ENV !== 'production' &&
    process.env.REPL_ID !== undefined
      ? [
          await import('@replit/vite-plugin-cartographer').then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, '..'),
            }),
          ),
          await import('@replit/vite-plugin-dev-banner').then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@assets': path.resolve(
        import.meta.dirname,
        '..',
        '..',
        'attached_assets',
      ),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: ['pptx-browser', 'pptx-browser/animation'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        systemControlBar: path.resolve(import.meta.dirname, 'system-control-bar.html'),
        desktopDrawingOverlay: path.resolve(import.meta.dirname, 'desktop-drawing-overlay.html'),
        scientificBrowser: path.resolve(import.meta.dirname, 'scientific-browser.html'),
        assistantProfileCleaner: path.resolve(import.meta.dirname, 'assistant-profile-cleaner.html'),
      },
      output: {
        manualChunks(id) {
          const moduleId = id.replaceAll('\\', '/');
          if (
            moduleId.includes('/node_modules/.pnpm/tesseract.js@')
            || moduleId.includes('/node_modules/.pnpm/idb-keyval@')
            || moduleId.includes('/node_modules/.pnpm/wasm-feature-detect@')
            || moduleId.includes('/node_modules/.pnpm/zlibjs@')
          ) {
            return 'calculator-scan-ocr';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
