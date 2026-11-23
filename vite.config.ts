import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The window UI. Loaded from disk by Electron, hence the relative base.
export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react()],
  build: { outDir: '../../dist/renderer', emptyOutDir: true },
  server: { port: 5199, strictPort: true },
});
