// Reads the published data with the app's own loader.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { coords, loadJson, loadPack } from '../app/src/core/pack.ts';
import { distKm } from '../app/src/core/geo.ts';

globalThis.fetch = async (u) => new Response(await readFile(new URL('../' + u, import.meta.url)));
let P, G, C, N;
before(async () => { [P, G, C, N] = await Promise.all([loadJson('pipes'), loadJson('geo'), loadJson('content'), loadPack('net1')]); });

test('every file opens', async () => {
  for (const f of await readdir(new URL('../data/', import.meta.url))) if (f.endsWith('.z')) {
    const n = f.slice(0, -2), raw = n === 'places' || n === 'dem';
    if (raw) continue;
    await loadPack(n).catch(async () => { /* not a pack */ const { inflateSync } = await import('node:zlib'); JSON.parse(inflateSync(await readFile(new URL('../data/' + f, import.meta.url))).toString()); });
  }
});
test('pipeline columns have one entry per line', () => {
  const n = P.km.length; assert.ok(n > 10000);
  for (const k of ['s', 'l', 'q', 'src', 'off', 'y', 'w', 'c', 'bb']) assert.equal(P[k].length, n, k);
  assert.match(P.s, /^[012]+$/); assert.match(P.l, /^[0-4]+$/); assert.match(P.q, /^[012]+$/);
  assert.ok(P.y.every((y) => !y || (y > 1850 && y < 2060)));
});
test('drawn geometry matches the lines it belongs to', () => {
  const xy = coords(N, N.scale[0]), len = new Float64Array(P.km.length); let f = 0, o = 0;
  for (let k = 0; k < N.n.length; k++) {
    f += N.f[k]; assert.ok(f < P.km.length);
    for (let j = 0; j < N.n[k]; j++) {
      const x = xy[(o + j) * 2], y = xy[(o + j) * 2 + 1];
      if (Math.abs(x) > 180.01 || Math.abs(y) > 90) assert.fail(`point off the globe: ${x}, ${y}`);
      if (j) len[f] += distKm(xy[(o + j) * 2 - 2], xy[(o + j) * 2 - 1], x, y);
    }
    o += N.n[k];
  }
  // simplification may shorten a line a little, never lose it
  const total = len.reduce((a, b) => a + b), km = P.km.reduce((a, b) => a + b);
  assert.ok(Math.abs(total / km - 1) < 0.02, `${total} km drawn, ${km} km listed`);
  assert.ok(P.km.filter((k, i) => k > 5 && !len[i]).length === 0);
});
test('lengths inside countries never exceed the line', () => {
  for (const i in P.ck) assert.ok(P.ck[i].reduce((a, b) => a + b, 0) <= P.km[i] * 1.03 + 1, `line ${i}`);
});
test('country codes used by lines and content exist', () => {
  const known = new Set([...G.countries.map((c) => c.a3), 'SEA']), lost = new Set(P.cc.filter((c) => !known.has(c)));
  assert.deepEqual([...lost], []);
  for (const d of C.exports.dest) assert.ok(known.has(d.a3), d.a3);
});
test('content links to lines that exist and names its sources', () => {
  const n = P.km.length;
  for (const it of [...C.iraq.items, ...C.comp.list]) for (const i of it.p ?? []) assert.ok(i >= 0 && i < n, `${it.id}: ${i}`);
  for (const it of C.iraq.items) for (const [k, , s] of it.rows) for (const x of s) assert.ok(C.iraq.src[x], `${it.id} / ${k}: ${x}`);
  for (const e of C.iraq.events) for (const x of e[2]) assert.ok(C.iraq.src[x], x);
});
test('exports add up', () => {
  const s = C.exports.dest.reduce((a, d) => a + d.bpd, 0); assert.ok(s <= C.exports.total.bpd * 1.02, `${s} of ${C.exports.total.bpd}`);
});
