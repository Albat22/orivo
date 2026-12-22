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
    const n = f.slice(0, -2), raw = /^places|^dem$/.test(n);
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
test('each region has its own lines, whole and under the same numbers', async () => {
  const REG = JSON.parse(await readFile(new URL('../app/src/regions.json', import.meta.url))), F = await loadJson('fac');
  for (const r in REG) if (REG[r].cc.length) {
    const p = await loadJson('pipes-' + r), f = await loadJson('fac-' + r), g = await loadPack('net1-' + r), cs = REG[r].cc.map((c) => P.cc.indexOf(c)).filter((c) => c >= 0), drawn = new Map(), world = new Map();
    assert.equal(p.km.length, P.km.length); assert.equal(f.k.length, F.k.length);
    P.c.forEach((c, i) => { if (c.some((x) => cs.includes(x))) assert.notEqual(p.l[i], '9', `${r}: ${i}`); });
    for (let i = 0; i < p.km.length; i++) if (p.l[i] !== '9') { assert.equal(p.km[i], P.km[i]); assert.equal(p.n[i], P.n[i]); assert.deepEqual(p.c[i], P.c[i]); } else assert.ok(!p.km[i] && !p.c[i].length && !p.n[i]);
    for (let i = 0; i < f.k.length; i++) if (f.k[i] !== '-') { assert.equal(f.k[i], F.k[i]); assert.equal(f.n[i], F.n[i]); }
    for (const [m, x] of [[drawn, g], [world, N]]) { let k = 0; for (let j = 0; j < x.n.length; j++) { k += x.f[j]; m.set(k, (m.get(k) ?? 0) + x.n[j]); } }
    for (const [i, n] of world) assert.equal(drawn.get(i), p.l[i] === '9' ? undefined : n, `${r}: ${i}`);
  }
  const q = await loadJson('pipes-irq'), s = await loadJson('fac-irq'); for (const it of C.iraq.items) { for (const i of it.p ?? []) assert.notEqual(q.l[i], '9', it.id); for (const i of it.f ?? []) assert.notEqual(s.k[i], '-', it.id); }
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
test('diameters and lengths', () => {
  const n = P.km.length, inch = Object.entries(P.din), mm = Object.entries(P.dmm); assert.ok(inch.length + mm.length > 5000, `${inch.length + mm.length} lines with a diameter`);
  for (const [list, lo, hi] of [[inch, 0.5, 80], [mm, 20, 1700]]) for (const [i, v] of list) { assert.ok(+i < n && v.length && v.every((x, k) => x >= lo && x <= hi && (!k || x > v[k - 1])), `line ${i}: ${v}`); }
  for (const i in P.din) assert.ok(!P.dmm[i], `line ${i} has two units`);
  // the length of the source is used only where the route on the map is not the real one, and only when it says something else
  assert.ok(Object.keys(P.len).length > 1000); for (const i in P.len) assert.ok(P.q[i] !== '0' && P.len[i] > 0 && Math.abs(P.len[i] - P.km[i]) > 1.9, `line ${i}: ${P.len[i]} and ${P.km[i]}`);
  const ceyhan = Object.keys(P.g).find((i) => /^Kirkuk-Ceyhan/.test(P.e[i] ?? P.n[i]) && P.din[i]); assert.deepEqual(P.din[ceyhan], [40, 46]);
});
test('the English version has a text for every Arabic one', async () => {
  const D = await loadJson('en'), W = await loadJson('work'), AR = /[\u0600-\u06ff]/, lost = new Set(), unseen = new Set(['hqNote', 'fd', 'note', 'total']);   // these four are never shown
  const walk = (o, key, top) => {
    if (typeof o === 'string') { if (AR.test(o) && !D[o]) lost.add(o); }
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
      if (top === 'content' && unseen.has(k)) continue; if (!Array.isArray(o) && AR.test(k) && !D[k]) lost.add(k);
      if (k === 'ar' && typeof v === 'string') { if (!o.en) lost.add(v); else assert.ok(!AR.test(o.en), o.en); } else walk(v, k, top);
    }
  };
  walk(C, '', 'content'); walk(W, '', 'work'); assert.deepEqual([...lost], []);
  for (const [ar, en] of Object.entries(D)) assert.ok(en && !AR.test(en), ar);
  for (const [k, list] of [['places', G.places], ['seas', G.seas], ['admin', G.admin]]) for (const x of list) assert.ok(x[1] && !AR.test(x[1]), `${k}: ${x[0]}`);
  for (const c of G.countries) assert.ok(c.en && !AR.test(c.en), c.ar);
});
test('a pipe or an office is not listed as a refinery', async () => {
  const F = await loadJson('fac'), kinds = {}; for (const k of F.k) kinds[k] = (kinds[k] ?? 0) + 1;
  assert.deepEqual(Object.keys(kinds).filter((k) => !/^[0-9-]$/.test(k)), []); assert.ok(kinds['-'] > 0, 'the sites left out keep their place in the list'); assert.equal(F.k.length * 2, F.xy.length);
});
test('Iraq has Arabic names, and keeps the ones its sources use', async () => {
  const F = await loadJson('fac'), M = await loadJson('fac-more'), AR = /[\u0600-\u06ff]/, irq = P.cc.indexOf('IRQ'), n = [0, 0];
  P.c.forEach((c, i) => { if (!c.includes(irq) || !P.n[i]) return; assert.ok(AR.test(P.n[i]), P.n[i]); if (P.g[i]) { assert.ok(P.e[i] && !AR.test(P.e[i]), P.n[i]); n[0]++; } });
  F.n.forEach((t, i) => { if (M.g[i]?.[0].cty !== 'Iraq') return; assert.ok(AR.test(t), t); assert.ok(F.e[i] && !AR.test(F.e[i]), t); n[1]++; });
  assert.ok(n[0] > 150 && n[1] > 50, `${n}`);
  // a part keeps its mark in both languages
  const i = Object.keys(P.e).find((k) => /^Iraq Strategic Pipeline — Pipeline 3/.test(P.e[k])); assert.equal(P.n[i], 'الخط الاستراتيجي العراقي — الخط 3');
});
test('exports add up', () => {
  const s = C.exports.dest.reduce((a, d) => a + d.bpd, 0); assert.ok(s <= C.exports.total.bpd * 1.02, `${s} of ${C.exports.total.bpd}`);
});
