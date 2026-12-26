import { defineConfig, type UserConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// The website (index.html) and the game (play/index.html) build together for
// GitHub Pages. A relative base keeps it working from any folder, such as
// username.github.io/cyber-grid/, or inside a Capacitor webview.
// minify is off so the published bundle stays readable.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    minify: false, sourcemap: false, assetsInlineLimit: 0,
    rollupOptions: { input: { site: resolve(__dirname, 'index.html'), play: resolve(__dirname, 'play/index.html') } },
  },
  // Tests never talk to the live Supabase project.
  test: { env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } },
} as UserConfig);
