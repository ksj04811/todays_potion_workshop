import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  root: 'web',
  base: '/todays_potion_workshop/',
  envDir: resolve('.'),
  publicDir: 'public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: { input: { main: resolve('web/index.html'), privacy: resolve('web/privacy.html') } },
  },
});
