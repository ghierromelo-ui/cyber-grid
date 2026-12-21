import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the build works from any static host or a Capacitor webview.
// minify is off so the published bundle stays readable.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { minify: false, sourcemap: false, assetsInlineLimit: 0 },
});
