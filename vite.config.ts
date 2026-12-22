import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

const root = import.meta.dirname, data = join(root, 'data');
export default defineConfig({
  root: 'app', base: './', publicDir: false,
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  worker: { format: 'es' },
  // the page asks for every data file by its content, see dataUrl in app/src/core/pack.ts
  define: { __DATA__: JSON.stringify(Object.fromEntries(readdirSync(data).sort().map((f) => [f, createHash('sha1').update(readFileSync(join(data, f))).digest('hex').slice(0, 8)]))) },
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
