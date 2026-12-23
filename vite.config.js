import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const base = '/todays_potion_workshop/';
const publicAsset = /(["'`])\/(?=(?:candlelit|figma-home|figma-brew)\/)/g;

export default defineConfig({
  root: 'web',
  base,
  plugins: [{
    name: 'prefix-public-assets',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\\/]web[\\/].*\.(?:js|jsx)$/.test(id)) return;
      return code.replace(publicAsset, `$1${base}`);
    },
    transformIndexHtml(html) {
      return html.replace(/(data-(?:src|fallback-src)=")\/(?=(?:candlelit|figma-home|figma-brew)\/)/g, `$1${base}`);
    },
  }],
  envDir: resolve('.'),
  publicDir: 'public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: { input: { main: resolve('web/index.html'), privacy: resolve('web/privacy.html') } },
  },
});
