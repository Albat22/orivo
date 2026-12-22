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
test('no pipe is listed twice', () => {
  // a line of OpenStreetMap and one of GEM over the same points are one pipe, whatever each source says about its state
  const xy = coords(N, N.scale[0]), at = new Map(), own = new Map(), both = new Map(); let f = 0, o = 0;
  for (let k = 0; k < N.n.length; k++) {
    f += N.f[k];
    if (P.km[f] > 5) for (const q of new Set(Array.from({ length: N.n[k] }, (_, j) => `${P.s[f]} ${xy[(o + j) * 2].toFixed(4)} ${xy[(o + j) * 2 + 1].toFixed(4)}`))) { own.set(f, (own.get(f) ?? 0) + 1); at.set(q, (at.get(q) ?? new Set()).add(f)); }
    o += N.n[k];
  }
  for (const s of at.values()) for (const a of s) if (P.src[a] === '0') for (const b of s) if (P.src[b] !== '0') both.set(`${a} ${b}`, (both.get(`${a} ${b}`) ?? 0) + 1);
  assert.deepEqual([...both].filter(([k, n]) => { const [a, b] = k.split(' ').map(Number); return n > 2 && n > 0.8 * Math.max(own.get(a), own.get(b)); }).map(([k]) => k), []);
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
test('the companies behind the lines of Iraq', async () => {
  const W = await loadJson('work'), base = new Map(C.comp.list.map((c) => [c.id, c])), firms = new Set([...base.keys(), ...W.co.map((c) => c.id)]), did = new Map(W.co.map((c) => [c.id, c.did])), TAB = { make: 'make', build: 'build', run: 'care', care: 'care', check: 'check' };
  const cited = (keys, at, some = true) => { assert.ok(!some || keys.length, `${at}: no source`); for (const k of keys) assert.ok(k === 'gem' || k === 'osm' || /^https?:/.test(W.src[k]?.[1]), `${at}: ${k}`); };
  // every line that touches Iraq is there, even when nothing is known about it, and the line across Saudi Arabia is shut
  const irq = P.cc.indexOf('IRQ'); P.c.forEach((c, i) => { if (c.includes(irq)) assert.ok(W.rows[W.at[i]], `line ${i}`); });
  for (const i in P.n) if (/العراقي السعودي|IPSA/.test(P.n[i])) assert.equal(P.l[i], '3', `line ${i}`);
  W.rows.forEach((r, k) => {
    for (const f in TAB) for (const [who, , src] of Array.isArray(r[f]) ? r[f] : []) {
      cited(src, `row ${k} ${f}`); if (/^[ -~]+$/.test(who)) assert.ok(firms.has(who) && did.get(who)?.[TAB[f]], `row ${k} ${f}: ${who}`);
    }
    if (r.care === 'run') assert.ok(r.run?.length, `row ${k}: who maintains it?`);
    for (const [d, , src] of r.log ?? []) { assert.match(d, /^\d{4}(-\d\d){0,2}$/); cited(src, `row ${k} log`); }
    if (r.note) cited(r.note[1], `row ${k} note`, false); if (r.how) { assert.ok(W.guide.make.some((g) => g[0] === r.how[0])); cited(r.how[1], `row ${k} how`); }
  });
  for (const c of W.co) { cited(c.s ?? [], c.id); assert.ok(Object.keys(c.did).every((t) => ['make', 'build', 'care', 'check'].includes(t)), c.id); const f = { ...base.get(c.id), ...c }; assert.ok(f.ar && f.en && f.c && (C.comp.types[f.ty] ?? W.types[f.ty]), c.id); assert.ok(G.countries.some((g) => g.a3 === f.c), `${c.id}: ${f.c}`); }
  for (const n of W.news) cited(n[3], n[2]); for (const t in W.guideSrc) cited(W.guideSrc[t], t);
});
test('exports add up', () => {
  const s = C.exports.dest.reduce((a, d) => a + d.bpd, 0); assert.ok(s <= C.exports.total.bpd * 1.02, `${s} of ${C.exports.total.bpd}`);
});
