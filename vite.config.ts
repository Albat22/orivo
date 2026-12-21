import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname;
export default defineConfig({
  root: 'app', base: './', publicDir: false,
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  worker: { format: 'es' },
  // in development the data and icons are read from the repository root, where the site is published
  plugins: [{
    name: 'root-files',
    configureServer(s) {
      s.middlewares.use((q, r, next) => {
        const p = decodeURIComponent((q.url ?? '').split('?')[0]);
        const f = join(root, p);
        if (/^\/(data|icons)\/[\w.-]+$|^\/(manifest\.webmanifest|config\.json)$/.test(p) && existsSync(f)) createReadStream(f).pipe(r); else next();
      });
    },
  }],
});
