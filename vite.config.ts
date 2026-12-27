import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';

/** Builds the service worker, and tells it which files the app is made of. */
const serviceWorker = (): Plugin => {
  const fileName = 'service-worker.js';
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    buildStart() {
      this.emitFile({ type: 'chunk', id: 'src/offline/serviceWorker.ts', fileName });
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const { [fileName]: worker, 'index.html': page, ...others } = bundle;
        if (worker?.type !== 'chunk' || page?.type !== 'asset') throw new Error('The app has no service worker or page');
        const files = Object.keys(others).sort();
        // The names of all other files change along with their contents.
        const version = createHash('sha256').update(page.source).update(files.join()).digest('hex').slice(0, 8);
        worker.code = worker.code
          .replaceAll('__FILES__', JSON.stringify(files))
          .replaceAll('__VERSION__', JSON.stringify(version));
      },
    },
  };
};

export default defineConfig({
  plugins: [react(), serviceWorker()],
  // It looks for its .wasm file next to itself, so the development server mustn't move it.
  optimizeDeps: { exclude: ['onnxruntime-web'] },
});
