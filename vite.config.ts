import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // It looks for its .wasm file next to itself, so the development server mustn't move it.
  optimizeDeps: { exclude: ['onnxruntime-web'] },
});
