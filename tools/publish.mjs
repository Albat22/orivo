// Copies the build to the repository root, which is what GitHub Pages serves.
import { cpSync, readdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), at = (p) => new URL(p, root);
rmSync(at('assets/'), { recursive: true, force: true });
cpSync(at('dist/'), at('./'), { recursive: true });
// the service worker lists this build's files, and its cache name changes only when one of them does
const assets = readdirSync(at('assets/')).sort(), h = createHash('sha1');
for (const f of ['index.html', ...assets.map((a) => 'assets/' + a), ...readdirSync(at('data/')).sort().map((d) => 'data/' + d)]) h.update(f).update(readFileSync(at(f)));
const sw = readFileSync(at('tools/sw.template.js'), 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 10)).replace('__ASSETS__', JSON.stringify(assets.map((a) => 'assets/' + a)));
writeFileSync(at('sw.js'), sw);
console.log('published', assets.length, 'assets');
