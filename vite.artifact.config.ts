import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// The game alone, for the Claude artifact: play/index.html becomes the
// artifact's index.html in dist-artifact/. Website accounts are left out
// (the artifact signs in with Claude), so no Supabase code is bundled.
export default defineConfig({
  root: resolve(__dirname, 'play'),
  base: './',
  publicDir: false,
  plugins: [react()],
  define: { 'import.meta.env.VITE_SUPABASE_URL': '""', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '""' },
  build: { outDir: resolve(__dirname, 'dist-artifact'), emptyOutDir: true, minify: false, sourcemap: false, assetsInlineLimit: 0 },
});
