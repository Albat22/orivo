// The tanks and reservoirs of Iraq, as published.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadJson } from '../app/src/core/pack.ts';

globalThis.fetch = async (u) => new Response(await readFile(new URL('../' + u, import.meta.url)));
test('every tank and reservoir has two names, sources, and lines that exist', async () => {
  const G = await loadJson('sec-ground'), P = await loadJson('pipes'), AR = /[\u0600-\u06ff]/, ids = new Set();
  const cited = (k, at) => { assert.ok(k.length, `${at}: no source`); for (const x of k) assert.match(G.src[x]?.[1] ?? '', /^https?:/, `${at}: ${x}`); };
  assert.ok(G.tanks.length > 40 && G.pools.length > 40);
  for (const x of [...G.tanks, ...G.pools]) {
    assert.ok(!ids.has(x.id) && AR.test(x.ar) && x.en && !AR.test(x.en), x.id); ids.add(x.id);
    for (const k of ['y', 'n', 'cap', 'op', 'found', 'first', 'res', 'all', 'gas']) if (x[k]) cited(x[k].at(-1), `${x.id} ${k}`);
    for (const k of ['mk', 'grp', 'facts', 'more']) for (const r of x[k] ?? []) cited(r.at(-1), `${x.id} ${k}`);
    for (const r of x.rocks ?? []) cited(r.src, `${x.id} ${r.en}`);
    for (const [i, d, guess, s] of x.pipes) { assert.ok(i < P.km.length && ['in', 'out', 'both', ''].includes(d), `${x.id}: ${i}`); if (!guess) cited(s, `${x.id}: line ${i}`); }
  }
  for (const [k, list] of [['og_tanks', G.tanks], ['og_pools', G.pools]]) assert.equal(G.layers[k].items.length, list.filter((x) => x.at).length);
});
