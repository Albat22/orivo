// A plain static server for the published site: node tools/serve.mjs [port]
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
/** `instead` replaces single files, by path: the tests use it to play an earlier release */
export const serve = (port = 0, instead = {}) => new Promise((ok) => {
  const s = createServer((q, r) => {
    let p = q.url.split('?')[0]; try { p = posix.normalize(decodeURIComponent(p).replaceAll('\\', '/')); } catch { r.writeHead(400).end(); return; } if (p.endsWith('/')) p += 'index.html';
    if (p in instead) { r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(instead[p]); return; }
    try { const f = resolve(ROOT, '.' + p), at = relative(ROOT, f).split(sep), z = statSync(f); if (!f.startsWith(resolve(ROOT) + sep) || !z.isFile() || /^(\.git|node_modules)/i.test(at[0])) throw 0; r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'application/octet-stream', 'content-length': z.size, 'cache-control': 'no-cache' }); createReadStream(f).pipe(r); }
    catch { r.writeHead(404).end(); }
  }).listen(port, '127.0.0.1', () => ok(s));
});
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await serve(Number(process.argv[2] ?? 8300)); console.log(`http://localhost:${s.address().port}/`); }
