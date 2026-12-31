// Drives the published site in a real browser. Needs Playwright: node tests/e2e.mjs [part …]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { serve } from '../tools/serve.mjs';
import { distKm } from '../app/src/core/geo.ts';
const { chromium } = await import('playwright').catch(() => createRequire('/')('playwright'));

const srv = await serve(), base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const make = browser.newContext.bind(browser); browser.newContext = (o) => make({ locale: 'ar-IQ', ...o });   // the page follows the language of the device
const BASRA = '#v=47.6,30.6,2350,0.60,0.00', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** `calm`: for the parts that look at the panels and not at the picture. Without a graphics card drawing a million kilometres of line takes most of the time, so the lines are not drawn there */
const calm = (p) => p.waitForFunction(() => window.ORIVO?.ready, null, { timeout: 40000 }).then(() => p.evaluate(() => { ORIVO.scene.objects.splice(0); ORIVO.scene.quality = 0.25; ORIVO.scene.resize(); }));
async function open(hash = BASRA, { base: at = base, still = false, asIs = false, ...opt } = {}) {
  const ctx = opt.ctx ?? await browser.newContext({ viewport: { width: 1000, height: 640 }, ...opt }), p = await ctx.newPage(), bad = [];
  p.on('pageerror', (e) => bad.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) bad.push(m.text()); });
  p.on('response', (r) => { if (r.url().startsWith(at) && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  // most parts are about the whole world; `start` and `region` are about what a visitor meets
  if (/v=/.test(hash) && !/[&#]r=/.test(hash) && !asIs) hash += '&r=all';
  await p.goto(at + hash); await p.waitForFunction(() => window.ORIVO && !document.body.classList.contains('booting'), null, { timeout: 40000 });
  await p.evaluate(() => { ORIVO.scene.quality = 0.5; ORIVO.scene.resize(); }); if (still) await calm(p);
  return { p, ctx, bad, js: (f, a) => p.evaluate(f, a), until: (f, a, timeout = 25000) => p.waitForFunction(f, a, { timeout }) };
}
const parts = {
  async intro() {
    const t = Date.now(), { p, bad, js, until } = await open('');
    await until(() => !document.querySelector('#intro'));
    assert.ok(await js(() => ORIVO.scene.cam.range < 6000), 'the view ends over the Gulf'); await until(() => /^#v=/.test(location.hash));
    assert.deepEqual(bad, []); return `${Date.now() - t} ms`;
  },
  async skip() {
    // the way in can be cut short, and a link does not show it at all
    const ctx = await browser.newContext({ viewport: { width: 700, height: 460 } }), p = await ctx.newPage(), bad = []; p.on('pageerror', (e) => bad.push(e.message));
    await p.goto(base); await p.waitForSelector('#intro .skip', { state: 'attached', timeout: 40000 }); await p.mouse.click(300, 200);
    await p.waitForFunction(() => !document.querySelector('#intro') && document.body.classList.contains('named') && !document.body.classList.contains('booting'), null, { timeout: 15000 });
    await p.waitForFunction(() => !ORIVO.scene.cam.goal && ORIVO.scene.cam.range < 6000 && ORIVO.scene.labels.opacity === 1, null, { timeout: 25000 });
    assert.ok(await p.evaluate(() => document.querySelector('.brand svg').getBoundingClientRect().width > 40), 'the name stands at the top');
    const two = await open(BASRA, { ctx }); assert.equal(await two.js(() => document.querySelector('#count')), null); assert.deepEqual([...bad, ...two.bad], []);
  },
  async start() {
    // a visitor meets the pipelines and the names of places and nothing else; oil and gas each have a small switch at the foot
    const { p, bad, js, until } = await open('', { reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await until(() => ORIVO.ready);
    const see = () => js(() => { const { atlas: a, store: s } = ORIVO, n = [0, 0, 0]; for (let i = 0; i < s.pipes.km.length; i++) n[s.pipes.s[i]] += +a.coarse.isShown(i); return [n.map((v) => v > 0), a.fac.some((d) => d.goal > 0) || !!a.wells?.some((d) => d.goal > 0), a.sc.labels.sources.world.length > 0]; }), key = (k) => p.click(`#fuel [data-k=${k}]`);
    assert.deepEqual(await see(), [[true, true, true], false, true]); assert.ok(await js(() => document.querySelector('#fuel').getBoundingClientRect().top > innerHeight * 0.7 && !document.querySelector('#lens').offsetHeight), 'the switches are at the foot and nothing lies over the top of the map');
    await key('gas'); assert.deepEqual((await see())[0], [true, false, true]); await until(() => /&n=101/.test(location.hash)); const hash = await js(() => location.hash);
    await key('oil'); assert.deepEqual((await see())[0], [false, false, false]); await key('gas'); assert.deepEqual((await see())[0], [false, true, false]); await key('oil'); assert.deepEqual((await see())[0], [true, true, true]);
    const two = await open(hash); assert.deepEqual(await two.js(() => [ORIVO.app.look.subs, ORIVO.app.kinds.some(Boolean)]), [[true, false, true], false], 'a link keeps the switches');
    const old = await open('#v=46.600,31.600,2350,0.62,0.00&f=10000000001110&n=001'); assert.deepEqual(await old.js(() => [ORIVO.app.look.subs.every(Boolean), ORIVO.app.look.lines, ORIVO.app.kinds.some(Boolean)]), [true, true, false], 'an address left by the version with wells opens the new start');
    assert.deepEqual([...bad, ...two.bad, ...old.bad], []);
  },
  async region() {
    // the atlas opens with Iraq alone and asks for nothing of the rest; the Gulf, Europe or everything is one choice away
    const asked = [], ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    ctx.on('request', (r) => { const m = /data\/([\w-]+)\.z/.exec(r.url()); if (m) asked.push(m[1]); });
    const { p, bad, js, until } = await open('', { ctx }); await until(() => ORIVO.ready); const HEAVY = ['pipes', 'net0', 'net1', 'fac', 'places', 'lines1'];
    assert.deepEqual(HEAVY.filter((n) => asked.includes(n)), [], 'nothing of the world is loaded'); assert.ok(HEAVY.every((n) => asked.includes(n + '-irq')), asked.join());
    const lands = () => js(() => { const s = ORIVO.store, P = s.pipes, n = new Set(); let k = 0; for (let i = 0; i < P.km.length; i++) if (s.has(i)) { k++; for (const c of P.c[i]) n.add(P.cc[c]); } return [k, [...n]]; });
    const irq = await lands(); assert.ok(irq[1].includes('IRQ') && !irq[1].includes('USA') && !irq[1].includes('ARE')); assert.match(await js(() => location.hash || ORIVO.app.hash()), /r=irq/);
    const pick = async (id) => { await p.tap('#fuel .region'); await p.waitForSelector('#pop[data-p=region] .regions'); assert.ok(!/أخف|أثقل/.test(await p.textContent('#pop'))); await p.tap(`.regions [data-r=${id}]`); await until((r) => ORIVO.store.region.id === r && !ORIVO.app.coming && !document.querySelector('#pop'), id); };
    await pick('gulf'); const gulf = await lands(); assert.ok(['SAU', 'KWT', 'ARE', 'QAT', 'BHR', 'OMN'].every((c) => gulf[1].includes(c)) && !gulf[1].includes('DEU')); assert.match(await p.textContent('#fuel .region'), /الخليج/);
    await until(() => !ORIVO.scene.cam.goal && ORIVO.scene.cam.lat < 28 && ORIVO.atlas.fine); assert.ok(await js(() => { let n = 0; for (let i = 0; i < ORIVO.store.pipes.km.length; i++) n += +ORIVO.atlas.fine.isShown(i) && !ORIVO.store.has(i); return n === 0; }));
    // the address keeps the choice, also over a reload
    await until(() => /r=gulf/.test(location.hash)); await p.reload(); await until(() => window.ORIVO?.ready); assert.equal(await js(() => ORIVO.store.region.id), 'gulf');
    await pick('eur'); const eur = await lands(); assert.ok(eur[1].includes('DEU') && eur[1].includes('ITA') && !eur[1].includes('KWT')); assert.ok(!HEAVY.some((n) => asked.includes(n) && n !== 'places' && n !== 'lines1'));
    // the file of Iraq brings Iraq back, a country outside offers its lines, and the search can go on in the whole world
    await js(() => ORIVO.app.open('iraq')); await until(() => ORIVO.store.region.id === 'irq' && ORIVO.app.panel === 'iraq'); await js(() => ORIVO.app.close()); await sleep(300);
    await js(() => ORIVO.app.select({ t: 'country', id: 'SAU' })); await until(() => document.querySelector('#bring')); await js(() => document.querySelector('#bring').click()); await until(() => ORIVO.store.region.id === 'gulf' && ORIVO.app.sel?.id === 'SAU' && !document.querySelector('#bring'));
    await js(() => { ORIVO.app.close(); }); await pick('all'); const all = await lands(); assert.ok(all[0] > 26000 && all[1].includes('USA')); await until(() => ORIVO.atlas.fine);
    // two choices in quick succession: the last one stands
    await js(() => { ORIVO.app.setRegion('eur'); ORIVO.app.setRegion('irq'); }); await until(() => ORIVO.store.region.id === 'irq' && !ORIVO.app.coming); await sleep(1500); assert.deepEqual(await lands(), irq);
    // an old address keeps what it showed
    const c2 = await browser.newContext({ viewport: { width: 700, height: 460 } }), old = await open('#v=-95.00,35.00,3000,0.40,0.00', { ctx: c2, asIs: true }); assert.equal(await old.js(() => ORIVO.store.region.id), 'all');
    assert.deepEqual([...bad, ...old.bad], []); return `${irq[0]} / ${gulf[0]} / ${eur[0]} / ${all[0]}`;
  },
  async world() {
    // the page speaks the visitor's language, and distances can be read in miles
    const see = async (o, hash = '') => { const c = await browser.newContext({ viewport: { width: 1000, height: 640 }, reducedMotion: 'reduce', ...o }), t = await open(hash, { ctx: c }); return { ...t, lang: await t.js(() => [document.documentElement.lang, document.documentElement.dir, document.querySelector('#lens h1').textContent]) }; };
    const de = await see({ locale: 'de-DE', timezoneId: 'Europe/Berlin' }); assert.deepEqual(de.lang.slice(0, 2), ['en', 'ltr']); assert.match(de.lang[2], /Iraq/);
    const bgd = await see({ locale: 'en-US', timezoneId: 'Asia/Baghdad' }); assert.equal(bgd.lang[0], 'ar', 'an English phone in Baghdad');
    const km = () => de.js(() => parseFloat(document.querySelector('#lens .say b').textContent.replace(/,/g, ''))), was = await km(), unit = () => de.js(() => document.querySelector('#lens').textContent);
    await de.js(() => ORIVO.ui.measureIn(true)); assert.ok(/ mi/.test(await unit())); await de.p.reload(); await de.until(() => window.ORIVO?.ready); assert.ok(/ mi/.test(await unit()), 'the choice is kept'); assert.ok(Math.abs((await km()) / was - 0.62) < 0.04);
    assert.deepEqual([...de.bad, ...bgd.bad], []);
  },
  async show() {
    // what the map shows: the refineries go, everything but the lines goes, and the choice stays
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 720 } }), { p, bad, js, until } = await open('#v=47.70,30.45,70,0.00,0.00', { ctx, still: true });
    const press = () => js(() => {
      const { app, scene, store } = ORIVO, F = store.fac, c = scene.cam, i = [...F.k].findIndex((k, i) => k === '1' && Math.hypot(F.xy[i * 2] - 47.7, F.xy[i * 2 + 1] - 30.45) < 0.2), lon = F.xy[i * 2], lat = F.xy[i * 2 + 1], [x, y] = c.project(lon, lat, c.groundAt(lon, lat));
      app.select(null); c.onTap(x, y, 'mouse'); const s = app.sel; app.select(null); return s?.t === 'fac' && s.i === i;
    });
    assert.equal(await press(), true, 'a refinery opens when it is touched');
    await p.click('#eye'); await p.click('#pop .kinds button:has-text("المصافي")'); await until(() => ORIVO.app.kinds[1] === false && /&f=/.test(location.hash)); assert.equal(await press(), false, 'a hidden one does not');
    await p.reload(); await calm(p); assert.deepEqual(await js(() => [ORIVO.app.kinds.filter((v) => !v).length, document.querySelector('#eye').classList.contains('some')]), [1, true], 'still hidden after a reload, and the button says so');
    const two = await open('#v=47.70,30.45,70,0.00,0.00&f=0000000000011', { ctx }); assert.deepEqual(await two.js(() => [ORIVO.app.kinds.some(Boolean), ORIVO.app.show.lines]), [false, true], 'a link shows its own choice, and one from before still has its lines');
    await two.p.close(); await p.bringToFront(); await p.click('#eye'); await p.click('#pop button:has-text("الخطوط فقط")'); assert.deepEqual(await js(() => [ORIVO.app.kinds.some(Boolean), ORIVO.app.show.names]), [false, false]);
    await until(() => ![...ORIVO.scene.labels.live.values()].some((v) => v.on)); await p.click('#pop button:has-text("أظهر الكل")'); assert.equal(await js(() => ORIVO.app.kinds.every(Boolean) && ORIVO.app.show.names), true);
    await until(() => ORIVO.app.secs.has('og_tanks') && ORIVO.app.secs.has('og_pools')); for (const t of ['خزانات النفط', 'الحقول الأرضية']) await p.click(`#pop .kinds button:has-text("${t}")`); assert.equal(await js(() => ORIVO.app.secs.size), 0, 'the tanks and the reservoirs have switches of their own');
    // only the tanks and their lines: everything else steps aside, the link says so, and a second press brings it all back
    const lit = () => js(() => { const k = ORIVO.app.look, P = ORIVO.store.pipes; return [k.base?.size ?? 0, [...ORIVO.app.secs].join(), ORIVO.app.kinds.some(Boolean), k.base ? [...k.base].every((i) => ORIVO.store.held.ofLine(i).some((x) => x.t === 'tank')) : null]; });
    await p.click('#pop button:has-text("الخزانات وأنابيبها فقط")'); await until(() => ORIVO.app.about === 'tank' && /&o=tanks/.test(location.hash)); const got = await lit(); assert.ok(got[0] > 20); assert.deepEqual(got.slice(1), ['og_tanks', false, true]);
    await p.click('#pop button:has-text("الحقول الأرضية وأنابيبها فقط")'); await until(() => ORIVO.app.about === 'pool' && /&o=pools/.test(location.hash)); assert.equal((await lit())[1], 'og_pools', 'from one straight to the other');
    await p.click('#pop button:has-text("الحقول الأرضية وأنابيبها فقط")'); assert.deepEqual(await lit(), [0, '', true, null], 'what was there is back');
    await js(() => { ORIVO.scene.cam.stop?.(); ORIVO.scene.cam.set({ lon: 47.7, lat: 30.45, range: 70, tilt: 0, heading: 0 }); }); await calm(p);
    await p.click('#eye'); await until(() => !document.querySelector('#pop')); assert.equal(await press(), true, 'and it is back'); assert.deepEqual([...bad, ...two.bad], []);
  },
  async size() {
    // length, diameter and width of a line, what is said when nobody published them, and the files
    const { p, bad, js, until } = await open(BASRA, { viewport: { width: 1300, height: 760 }, acceptDownloads: true, still: true });
    const pick = async (test) => { const i = await js((t) => { const { store, app } = ORIVO, P = store.pipes, f = new Function('P', 'i', 'irq', 'return ' + t), irq = P.cc.indexOf('IRQ'), i = P.km.findIndex((_, i) => f(P, i, irq)); if (i >= 0) app.select({ t: 'pipe', i }, false); return i; }, test); assert.ok(i >= 0, test); await until((i) => ORIVO.app.sel?.i === i && document.querySelector('#files') && document.querySelector('#sheet h2').textContent === ORIVO.store.name(i), i); return [i, await p.textContent('#size'), await p.textContent('#body')]; };
    const [, a] = await pick('/^Kirkuk-Ceyhan/.test(P.e[i] ?? P.n[i]) && P.din[i]'); for (const t of ['كم طولًا', '40–46', 'عقدة قطرًا', '1.02–1.17', 'متر عرضًا']) assert.ok(a.includes(t), `${t}: ${a}`);
    const [i, b] = await pick('P.c[i].includes(irq) && P.din[i]?.length === 1 && P.din[i][0] === 42 && P.km[i] > 200'); assert.ok(b.includes('42') && b.includes('1.07'), b); assert.equal(await js(() => document.querySelectorAll('figure.size ellipse').length), 3, 'the pipe is drawn beside a person');
    const get = async (t) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`#files button:has-text("${t}")`)]); return readFile(await d.path()); };
    const geo = JSON.parse(await get('GeoJSON')), km = await js((i) => ORIVO.store.pipes.km[i], i), long = geo.features[0].geometry.coordinates.reduce((s, l) => s + l.slice(1).reduce((s, q, k) => s + distKm(...l[k], ...q), 0), 0); assert.ok(Math.abs(long / km - 1) < 0.03, `${long} km in the file, ${km} on the map`);
    const kml = String(await get('Google Earth')); assert.ok(/^<\?xml/.test(kml) && kml.match(/<LineString>/g).length === geo.features[0].geometry.coordinates.length); const png = await get('المقاسات'); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1080]);
    const [, , c] = await pick('/Haditha.Aqaba/.test(P.e[i] + P.n[i])'); assert.ok(/القطر غير معلن/.test(c) && /تقدير منّا/.test(c), c.slice(0, 300)); assert.ok(await js(() => document.querySelector('figure.size circle[stroke-dasharray]')), 'an estimate is only dashed');
    const [j, d, e] = await pick('P.len[i] && P.c[i].includes(irq) && P.len[i] > 100'); const [said, drawn] = await js((j) => [ORIVO.store.pipes.len[j], ORIVO.store.pipes.km[j]], j); assert.ok(d.startsWith(String(Math.round(said))) || d.startsWith(said.toLocaleString('en')), d); assert.ok(e.includes('المرسوم على الخريطة') && said !== drawn);
    await p.keyboard.press('Escape'); await p.selectOption('#fuel select', 'dia'); await until(() => document.querySelectorAll('#lens .keys span').length === 6 && /b=dia/.test(location.hash)); assert.deepEqual(bad, []);
  },
  async english() {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 720 }, reducedMotion: 'reduce' }), { p, bad, js, until } = await open(BASRA, { ctx, still: true }); assert.equal(await js(() => document.dir), 'rtl');
    await p.click('#lang'); await until(() => document.dir === 'ltr' && document.documentElement.lang === 'en' && /network/.test(document.querySelector('#lens h1')?.textContent)); assert.match(await p.title(), /Orivo/);
    await until(() => { const l = [...ORIVO.scene.labels.live.values()].filter((v) => v.on).map((v) => v.l.t); return l.includes('Baghdad') && !l.some((t) => /[\u0600-\u06ff]/.test(t)); });
    // no Arabic is left on any of these screens; under a title the name in the other language is meant to be there
    const left = await js(async () => {
      const { app } = ORIVO, out = [], look = (at) => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode; if (/[\u0600-\u06ff]/.test(n.data) && !n.parentElement.closest('noscript,script,.defs,[lang=ar],#lang,.alt,.en,small bdi') && !/العربية/.test(n.data)) out.push(`${at}: ${n.data.trim().slice(0, 40)}`); } };
      for (const l of ['flares', 'exports', 'prod', 'time', 'next', 'net']) { await app.setLens(l, false); await new Promise((r) => setTimeout(r, 60)); look(l); }
      app.setShow({ lines: false }); look('wells'); app.setShow({ lines: true });
      for (const q of ['iraq', 'work:make', 'work:care', 'lines', 'companies', 'compare', 'layers', 'about', 'menu']) { app.open(q); await new Promise((r) => setTimeout(r, 250)); look(q); }
      for (const s of [{ t: 'country', id: 'IRQ' }, { t: 'company', id: 'jindal-saw' }, { t: 'company', id: 'boc' }, { t: 'dest', i: 0 }, { t: 'spot', lon: 47.78, lat: 30.5 }]) { app.select(s, false); await new Promise((r) => setTimeout(r, 250)); look(s.t); } app.select(null); return out;
    });
    assert.deepEqual(left, []);
    await p.fill('.find input', 'rumaila'); await p.keyboard.press('Enter'); await until(() => /Rumaila/.test(document.querySelector('#sheet:not([hidden]) h2')?.textContent ?? '')); await p.keyboard.press('Escape');
    await p.reload(); await calm(p); assert.equal(await js(() => document.dir), 'ltr', 'the choice is kept');
    const two = await open(BASRA + '&lang=ar', { ctx }); assert.deepEqual(await two.js(() => [document.dir, localStorage.getItem('orivo.lang')]), ['rtl', 'en'], 'a link brings its own language');
    await two.p.close(); await p.bringToFront(); await p.click('#lang'); await until(() => document.dir === 'rtl' && /شبكة/.test(document.querySelector('#lens h1')?.textContent)); assert.deepEqual([...bad, ...two.bad], []);
  },
  async ruler() {
    // distances, a spot with its coordinates, and where I am
    const { p, bad, js, until } = await open('#v=46.00,32.00,900,0.00,0.00', { viewport: { width: 1000, height: 560 }, still: true, geolocation: { longitude: 44.4, latitude: 33.3 }, permissions: ['geolocation'] });
    const far = (...q) => js((q) => q.map(([x, y]) => ORIVO.scene.cam.pick(x, y)), q).then((g) => Math.round(g.slice(1).reduce((s, b, k) => s + distKm(...g[k], ...b), 0))), says = (v) => until((v) => document.querySelector('#ruler b')?.textContent.replace(/,/g, '') === String(v), v), A = [200, 140], B = [420, 300], C = [380, 120];
    await p.click('#measure'); await p.mouse.click(...A); await sleep(400); await p.mouse.click(...B); const one = await far(A, B); assert.ok(one > 50, `${one} km`); await says(one); await sleep(400); await p.mouse.click(...C); await says(await far(A, B, C));
    await p.click('#ruler button >> nth=0'); await says(one); await p.click('#ruler button >> nth=1'); await says(0); await p.keyboard.press('Escape'); await until(() => !document.querySelector('#ruler') && !ORIVO.app.sel);
    await p.mouse.click(...A, { button: 'right' }); await until(() => ORIVO.app.sel?.t === 'spot' && document.querySelector('#sheet:not([hidden]) h2')); assert.match(await p.textContent('#body'), /3\d\.\d{5}, 4\d\.\d{5}/); assert.ok(await js(() => /s=spot\./.test(ORIVO.app.hash())));
    await p.keyboard.press('Escape'); await p.fill('.find input', '30.5, 47.8'); await p.keyboard.press('Enter'); await until(() => ORIVO.app.sel?.t === 'spot' && Math.abs(ORIVO.app.sel.lon - 47.8) < 1e-6 && Math.abs(ORIVO.app.sel.lat - 30.5) < 1e-6);
    await p.keyboard.press('Escape'); await p.click('#me'); await until(() => ORIVO.app.sel?.me && Math.abs(ORIVO.app.sel.lon - 44.4) < 1e-6 && document.querySelector('#ink .me')); assert.equal(await js(() => /spot|44\.4000,33/.test(ORIVO.app.hash())), false, 'where somebody stands does not get into the link'); assert.deepEqual(bad, []);
  },
  async lines() {
    // every line in one list, and as a table
    const { p, bad, js, until } = await open(BASRA, { viewport: { width: 1300, height: 760 }, acceptDownloads: true, still: true });
    await p.click('#top nav button:has-text("الخطوط")'); await until(() => document.querySelectorAll('#body .list button').length === 40); const row = () => js(() => [...document.querySelectorAll('#body .list button')].map((b) => [b.querySelector('span bdi').textContent, parseFloat(b.querySelector('em').textContent.replace(/,/g, ''))]));
    const falls = (l) => l.every((x, i) => !i || x[1] <= l[i - 1][1]); let l = await row(); assert.ok(l[0][1] > 10000 && falls(l), JSON.stringify(l.slice(0, 4))); await p.click('#body button.wide'); assert.equal((await row()).length, 80);
    await p.click('#body .chips button:has-text("الأعرض")'); l = await row(); assert.equal(l[0][1], 78, JSON.stringify(l[0]));   // the loading lines of Kharg
    await p.click('#sheet button:has-text("العراق فقط")'); await until(() => /خطوط العراق/.test(document.querySelector('#sheet h2').textContent) && document.querySelector('#body .list button')); await p.fill('#body input', 'جيهان'); l = await row(); assert.ok(l.length > 0 && l.every((x) => /جيهان/.test(x[0]) || x), 'filtered by name');
    await p.fill('#body input', ''); await p.click('#body .chips button:has-text("الأطول")'); const n = await js(() => +document.querySelector('#body .fine').textContent.match(/[\d,]+/)[0].replace(/,/g, '')); assert.ok(n > 400, `${n} lines of Iraq`);
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#sheet button:has-text("Excel")')]), t = String(await readFile(await d.path())), r = t.trim().split('\n'); assert.equal(t.charCodeAt(0), 0xfeff, 'Excel reads the Arabic'); assert.equal(r.length, n + 2); assert.ok(/الطول، كم/.test(r[0]) && /OpenStreetMap/.test(r[n + 1]));
    const name = (await row())[0][0]; await p.click('#body .list button >> nth=0'); await until((n) => document.querySelector('#files') && document.querySelector('#sheet h2').textContent === n, name); assert.deepEqual(bad, []);
  },
  async lenses() {
    const { p, bad, js, until } = await open(), seen = new Set([await p.textContent('#lens h1')]);
    for (const l of ['المشاعل', 'الصادرات', 'الإنتاج', 'الزمن', 'القادم']) { await p.click(`#dock button:has-text("${l}")`); await until((n) => !n.includes(document.querySelector('#lens h1').textContent), [...seen]); seen.add(await p.textContent('#lens h1')); }
    assert.equal(seen.size, 6);
    await p.click('#dock button:has-text("الشبكة")');
    const km = await p.textContent('#lens .say b'); await p.click('#lens .legend button:first-child'); assert.notEqual(await p.textContent('#lens .say b'), km, 'the total follows the filters');
    assert.deepEqual(bad, []);
  },
  async panels() {
    const { p, bad, until } = await open(BASRA, { viewport: { width: 1600, height: 640 } });
    for (const t of ['ملف العراق', 'خزانات النفط', 'الحقول الأرضية', 'الشركات', 'مقارنة', 'الطبقات', 'المصادر']) { await p.click(`#top nav button:has-text("${t}")`); await until(() => document.querySelector('#sheet:not([hidden]) #body')?.textContent.length > 60); }
    await p.setViewportSize({ width: 1100, height: 640 }); await p.click('.menu'); await until(() => /الشركات/.test(document.querySelector('#sheet:not([hidden]) #body')?.textContent));
    await p.keyboard.press('Escape'); await until(() => document.querySelector('#sheet').hidden);
    await p.fill('.find input', 'الرميله'); await p.keyboard.press('Enter'); await until(() => /الرميلة/.test(document.querySelector('#sheet:not([hidden]) h2')?.textContent ?? ''));
    assert.deepEqual(bad, []);
  },
  async link() {
    const { p, ctx, bad, js, until } = await open('#v=43,35,900,0.5,0&l=flares&h=3.0');
    assert.deepEqual(await js(() => [ORIVO.app.lens, ORIVO.scene.hourGoal]), ['flares', 3]);
    await js(() => { const s = ORIVO.store.pipes; ORIVO.app.setLens('net', false); ORIVO.app.select({ t: 'pipe', i: Number(Object.keys(s.g)[5]) }); });
    await until(() => document.querySelector('#sheet:not([hidden]) h2')); const h2 = await p.textContent('#sheet h2'), hash = await js(() => ORIVO.app.hash()), two = await open(hash, { ctx });
    await two.until((t) => document.querySelector('#sheet:not([hidden]) h2')?.textContent === t, h2);
    assert.deepEqual([...bad, ...two.bad], []);
  },
  async flight() {
    const { bad, js, until } = await open('#v=43.6,35,200,0.7,0', { viewport: { width: 560, height: 360 } });
    await js(() => { const { app, store } = ORIVO, i = Number(Object.keys(store.pipes.n).find((k) => /كركوك/.test(store.pipes.n[k]) && store.pipes.km[k] > 150)); app.select({ t: 'pipe', i }, true); app.fly(i); });
    await until(() => ORIVO.app.flight?.s > 8, null, 40000);
    const a = await js(() => [ORIVO.scene.cam.lon, ORIVO.scene.cam.lat, ...ORIVO.app.flight.at(ORIVO.app.flight.s)]); assert.ok(Math.hypot(a[0] - a[2], a[1] - a[3]) < 0.2, 'the camera stays over the line');
    assert.deepEqual(bad, []);
  },
  async tiles() {
    // imagery and terrain come from public servers: each tile is asked for once
    const ctx = await browser.newContext({ viewport: { width: 700, height: 440 } }), n = new Map();
    ctx.on('request', (r) => { if (!r.url().startsWith(base)) n.set(r.url(), (n.get(r.url()) ?? 0) + 1); });
    const { js, until } = await open('#v=47.82,30.5,38,0.75,0.4', { ctx });
    await until(() => ORIVO.scene.terrain.stream.pending === 0); await js(() => new Promise((r) => setTimeout(r, 4000)));
    const twice = [...n.values()].filter((v) => v > 1).length; assert.ok(n.size < 400 && twice <= 3, `${n.size} tiles, ${twice} asked for twice`); return `${n.size} tiles`;
  },
  async crew() {
    // the companies behind the pipelines of Iraq: the section, a company, a line, and the way back
    const { p, ctx, bad, js, until } = await open(BASRA, { viewport: { width: 1360, height: 580 } }), h2 = () => p.textContent('#sheet h2'), lit = () => js(() => ORIVO.app.look.only?.size ?? 0);
    await p.click('#top nav button:has-text("شركات الأنابيب")'); await until(() => document.querySelectorAll('.tabs button').length === 4 && ORIVO.app.look.only);
    const size = {}; for (const t of ['build', 'care', 'check', 'make']) { await p.click(`.tabs button:nth-child(${['make', 'build', 'care', 'check'].indexOf(t) + 1})`); await until((k) => ORIVO.app.panel === 'work:' + k && document.querySelector('.tabs [aria-selected=true] em'), t); size[t] = await lit(); assert.ok(await js(() => ORIVO.atlas.notes.length), t); }
    assert.ok(size.care > size.build && size.build > size.make && size.make > size.check && size.check > 0, JSON.stringify(size));
    assert.ok(await js(() => /معمل الأنابيب العراقي/.test(ORIVO.atlas.notes.map((n) => n.t).join())), 'the mill of Khor al-Zubair is named on the map');
    // the makers stand under how firmly the sources tie them to Iraq, those in Iraq first; each with its sources
    const mk = await js(() => { const w = ORIVO.store.crew, l = w.list('make'); return [l.length, l.filter((x) => x.mill?.tie === 'home').every((x) => x.c === 'IRQ'), l.every((x) => x.mill && x.s?.length), document.querySelectorAll('.makers button').length, document.querySelectorAll('.makers').length]; }); assert.ok(mk[0] >= 20 && mk[1] && mk[2] && mk[3] === mk[0] && mk[4] === 5, mk.join());
    await p.click('.tabs button:nth-child(4)'); await until(() => document.querySelectorAll('.makers.plain').length === 3); const ins = await js(() => { const l = ORIVO.store.crew.list('check'); return [l.length, l.every((x) => x.insp && x.s?.length), l.filter((x) => x.insp?.g === 'base').every((x) => x.c === 'IRQ'), document.querySelectorAll('.makers button').length]; }); assert.ok(ins[0] >= 20 && ins[1] && ins[2] && ins[3] === ins[0], ins.join()); await p.click('.tabs button:nth-child(1)'); await until(() => document.querySelectorAll('.makers').length === 5);
    // one company: only its own lines stay lit; one of its lines: the card tells who made it, and the rest stays lit
    const firm = await p.textContent('.makers button b >> nth=0'); await p.click('.makers button >> nth=0'); await until((n) => n.startsWith(document.querySelector('#sheet h2')?.textContent), firm);
    const own = await lit(); assert.ok(own > 0 && own < size.make, `${own} lines of one company`);
    await p.click('#body .list button >> nth=0'); await until(() => document.querySelector('.crew dl')); assert.ok(firm.startsWith(await p.textContent('.crew .who button >> nth=0'))); assert.equal(await lit(), own);
    await p.click('.crew h3 button'); await until(() => ORIVO.app.panel === 'work:build' && ORIVO.app.look.only); assert.equal(await lit(), size.build);
    await p.keyboard.press('Escape'); await until(() => document.querySelector('#sheet').hidden); assert.deepEqual([await lit(), await js(() => ORIVO.atlas.notes.length)], [0, 0], 'closing gives the whole network back');
    // search finds the section and a company that is only in this file; a link opens both again
    await p.fill('.find input', 'صيانة انابيب'); await p.keyboard.press('Enter'); await until(() => ORIVO.app.panel === 'work:care' && ORIVO.app.look.only);
    const tab = await open(await js(() => ORIVO.app.hash()), { ctx }); await tab.until(() => ORIVO.app.look.only && document.querySelector('.tabs button:nth-child(3)[aria-selected=true]'));
    await js(() => { ORIVO.app.select({ t: 'company', id: 'jindal-saw' }); }); await until(() => /جندال/.test(document.querySelector('#sheet h2')?.textContent)); const t = await h2(), two = await open(await js(() => ORIVO.app.hash()), { ctx }); await two.until((n) => document.querySelector('#sheet:not([hidden]) h2')?.textContent === n, t);
    assert.deepEqual([...bad, ...tab.bad, ...two.bad], []); return JSON.stringify(size);
  },
  async leave() {
    // production, once left, stays left: every way in which it used to come back by itself
    const START = '#v=47.600,30.600,900,0.60,0.00', slow = await browser.newContext({ viewport: { width: 1000, height: 640 }, serviceWorkers: 'block' });
    await slow.route('**/data/prod.z*', async (r) => { await new Promise((w) => setTimeout(w, 2500)); await r.continue(); });
    const { p, ctx, bad, js, until } = await open(START, { ctx: slow }), at = () => js(() => { const { app, atlas, scene } = ORIVO, c = scene.cam; return [app.lens, atlas.cols?.goal ?? 0, !!app.sel, +c.lon.toFixed(1), Math.round(c.range), +c.tilt.toFixed(2)]; });
    const rest = () => until(() => !ORIVO.scene.cam.goal), press = (l) => p.click(`#dock [data-l=${l}]`), first = ['net', 0, false, 47.6, 900, 0.6];
    await press('prod'); await press('net'); await sleep(3200); await rest(); assert.deepEqual(await at(), first, 'left before the data came: the columns do not rise later');
    await press('prod'); await rest(); await until(() => ORIVO.atlas.cols?.goal);
    const name = () => { const N = new Set(ORIVO.atlas.notes.map((n) => n.t)); for (const v of ORIVO.scene.labels.live.values()) if (v.on && v.a > 0.6 && N.has(v.l.t)) { const x = (v.r[0] + v.r[2]) / 2, y = (v.r[1] + v.r[3]) / 2; if (document.elementFromPoint(x, y)?.tagName === 'CANVAS') return [x, y, v.l.t]; } return null; };
    await until(name); const [x, y, t] = await js(name), inside = await at();
    await p.mouse.move(x - 50, y + 40); await p.mouse.move(x, y, { steps: 3 }); await sleep(900); assert.deepEqual(await at(), inside, 'passing over a name opens nothing');
    await p.mouse.click(x, y); await until((n) => document.querySelector('#sheet:not([hidden]) h2')?.textContent === n, t); await p.goBack(); await until(() => document.querySelector('#sheet').hidden); assert.deepEqual(await at(), inside, 'Back closes the card and stays in production');
    await p.click('#lens .rank button:nth-child(1)'); await until(() => ORIVO.scene.cam.goal && !document.querySelector('#sheet').hidden); await js(() => document.querySelector('#sheet .x').click()); await rest(); assert.deepEqual(await at(), inside, 'a card closed on the way comes back');
    await p.goBack(); await until(() => ORIVO.app.lens === 'net'); await rest(); assert.deepEqual(await at(), first, 'and the next Back leaves production');
    await js(() => ORIVO.ui.tour()); await js(() => { for (let i = 0; i < 3; i++) document.querySelector('.story [aria-label="التالي"]').click(); }); assert.equal((await at())[0], 'prod');
    await js(() => document.querySelector('.story [aria-label="أنهِ الجولة"]').click()); await rest(); await sleep(1500); assert.deepEqual([await js(() => ORIVO.app.tour), ...(await at())], [null, ...first], 'an ended tour stays ended');
    await press('prod'); await rest(); await until(() => /l=prod/.test(location.hash)); await p.reload(); await until(() => window.ORIVO && !document.body.classList.contains('booting')); assert.equal((await at())[0], 'net', 'a reload does not walk into production');
    assert.deepEqual(bad, []); await ctx.close();
  },
  async dark() {
    // the black map: lines far clearer than on the picture of the ground, no imagery asked for, and the choice is kept
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 }, serviceWorkers: 'block' }), asked = [];
    ctx.on('request', (r) => { if (/gibs|eox/.test(r.url())) asked.push(r.url()); });
    const { p, bad, js, until } = await open('#v=47.600,30.600,600,0.50,0.00', { ctx });
    await until(() => ORIVO.ready);
    // contrast of the middle of each working line with the same spot of ground without the line, as WCAG counts it
    const contrast = () => js(async () => {
      const { scene, atlas, store } = ORIVO, { cam, gl } = scene; scene.paused = true; scene.quality = 1; scene.resize();
      for (let i = 0; i < 25; i++) { scene.frame(0.2, performance.now()); await new Promise((r) => setTimeout(r, 15)); }
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, set = atlas.fine, P = set.pts, C = [], objects = scene.objects.splice(0);
      const shot = () => { const a = new Uint8Array(W * H * 4); scene.frame(1e-4, performance.now()); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      const on = shot(); set.alpha = 0; const off = shot(); set.alpha = 1; scene.objects.push(...objects);
      const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), lum = (a, i) => 0.2126 * lin(a[i]) + 0.7152 * lin(a[i + 1]) + 0.0722 * lin(a[i + 2]) + 0.05, deg = 180 / Math.PI;
      for (const ch of set.chunks) for (let i = ch.first * 4, e = (ch.first + ch.n) * 4; i < e; i += 4) {
        const f = P[i + 3] >> 2; if (P[i + 2] < 0 || P[i + 6] <= P[i + 2] || P[i + 3] !== P[i + 7] || store.pipes.l[f] !== '0' || !set.isShown(f)) continue;
        const x = ch.lon + ((P[i] + P[i + 4]) / 2) * deg, y = ch.lat + ((P[i + 1] + P[i + 5]) / 2) * deg; if (Math.abs(x - cam.lon) > 5 || Math.abs(y - cam.lat) > 5) continue;
        const q = cam.project(x, y, cam.groundAt(x, y)); if (q[2] < 0 || q[0] < 4 || q[1] < 4 || q[0] > cam.w - 4 || q[1] > cam.h - 4) continue;
        let best = 12, k = -1;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = ((H - 1 - Math.round(q[1] * scene.dpr) + dy) * W + Math.round(q[0] * scene.dpr) + dx) * 4, d = Math.abs(on[j] - off[j]) + Math.abs(on[j + 1] - off[j + 1]) + Math.abs(on[j + 2] - off[j + 2]); if (d > best) { best = d; k = j; } }
        if (k >= 0) { const a = lum(on, k), g = lum(off, k); C.push(Math.max(a, g) / Math.min(a, g)); }
      }
      scene.paused = false; C.sort((a, b) => a - b); return [C.length, C[C.length >> 3], C[C.length >> 1]].map((v) => +v.toFixed(1));
    });
    const day = await contrast(), sun = () => js(() => getComputedStyle(document.querySelector('#dock .sun')).display !== 'none');
    assert.equal(await sun(), true);
    await p.click('#dark'); await until(() => ORIVO.scene.dark === 1 && /&m=dark/.test(location.hash)); await sleep(400); asked.length = 0;
    const black = await contrast();
    assert.ok(day[0] > 500 && black[0] > 500, 'enough lines to judge'); assert.ok(black[1] >= 7 && black[2] > day[2] * 3, `contrast ${day} by day, ${black} on black`);
    assert.equal(await sun(), false, 'no sun to set'); assert.equal(asked.length, 0, 'no pictures of the ground');
    await p.reload(); await until(() => window.ORIVO && !document.body.classList.contains('booting')); assert.equal(await js(() => ORIVO.scene.dark), 1, 'still black after a reload');
    await p.click('#dark'); await until(() => ORIVO.scene.dark === 0 && !/m=dark/.test(location.hash)); assert.deepEqual([await sun(), await js(() => localStorage.getItem('orivo.dark'))], [true, null]);
    const two = await open('#v=47.600,30.600,600,0.50,0.00&m=dark', { ctx }); assert.deepEqual(await two.js(() => [ORIVO.app.look.dark, localStorage.getItem('orivo.dark')]), [true, null], 'a shared link shows it without changing the choice');
    assert.deepEqual([...bad, ...two.bad], []); await ctx.close(); return `contrast ${day[2]} → ${black[2]}`;
  },
  async joins() {
    // a picked line lies where the data says, in one piece and above all the others: no cuts at its bends, nor at 30° north, where its points change chunk
    const { bad, js, until } = await open('#v=46.05,32.5,330,0.00,0.00&m=dark', { viewport: { width: 900, height: 620 } }), seen = []; await until(() => ORIVO.ready);
    for (const [pid, lon, lat, range] of [['P0575', 46.05, 32.5, 330], ['P0576', 48.425, 30, 12]]) {
      const [n, cut] = await js(async ([pid, lon, lat, range]) => {
        const { app, scene, store } = ORIVO, { cam, gl } = scene, i = +Object.keys(store.pipes.g).find((k) => store.pipes.g[k].some((g) => store.pipes.pid[g] === pid));
        app.select({ t: 'pipe', i }, false); scene.paused = true; scene.quality = 1; scene.resize(); cam.set({ lon, lat, range, tilt: 0, heading: 0 });
        for (let k = 0; k < 25; k++) { scene.frame(0.2, performance.now()); await new Promise((r) => setTimeout(r, 15)); }
        const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4), objects = scene.objects.splice(0), names = scene.labels.draw; scene.labels.draw = () => {};
        scene.frame(1e-4, performance.now()); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); scene.objects.push(...objects); scene.labels.draw = names;
        let n = 0, cut = 0;
        for (const path of store.paths(i)) for (let k = 1; k < path.length; k++) {
          const [a, b] = [path[k - 1], path[k]].map(([x, y]) => cam.project(x, y, cam.groundAt(x, y))), m = Math.min(4000, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
          for (let s = 0; s < m; s++) {
            const x = Math.round((a[0] + ((b[0] - a[0]) * s) / m) * scene.dpr), y = Math.round((a[1] + ((b[1] - a[1]) * s) / m) * scene.dpr); if (x < 3 || y < 3 || x > W - 4 || y > H - 4) continue;
            n++; if (px[((H - 1 - y) * W + x) * 4] < 200) cut++;   // the oil colour is full red, a cut or a gas line above it is not
          }
        }
        return [n, cut];
      }, [pid, lon, lat, range]);
      assert.ok(n > 300 && cut < n * 0.01, `${pid}: ${cut} of ${n} points along the line are covered or cut`); seen.push(`${cut}/${n}`);
    }
    // the card gives a line one highest point, whatever detail the view has loaded
    const told = []; for (const range of [9000, 60]) {
      await js((range) => { ORIVO.app.select(null); ORIVO.scene.paused = false; ORIVO.scene.cam.set({ lon: 46.05, lat: 32.4, range }); }, range); await until(() => !ORIVO.scene.terrain.stream.pending);
      await js(() => { const P = ORIVO.store.pipes; ORIVO.app.select({ t: 'pipe', i: +Object.keys(P.g).find((k) => P.g[k].some((g) => P.pid[g] === 'P0575')) }, false); });
      await until(() => /أعلى/.test(document.querySelector('#at')?.textContent ?? '')); told.push(await js(() => document.querySelector('#at').textContent.match(/\d+/)[0]));
    }
    assert.equal(told[0], told[1]); assert.deepEqual(bad, []); return `${seen.join(' ')} · ${told[0]} m`;
  },
  async phone() {
    const { p, bad, js, until } = await open(BASRA, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    assert.equal(await js(() => document.documentElement.scrollWidth), 390, 'nothing sticks out');
    await p.click('.menu'); await until(() => document.querySelector('#sheet:not([hidden])'));
    await p.click('#sheet .x'); await until(() => document.querySelector('#sheet').hidden);
    await js(() => ORIVO.app.select({ t: 'country', id: 'IRQ' })); await until(() => document.querySelector('#sheet:not([hidden]) h2')?.textContent.includes('العراق'));
    assert.deepEqual(bad, []);
  },
  async offline() {
    const { p, ctx, bad, until } = await open(BASRA, { reducedMotion: 'reduce' });
    // one visit is enough: the worker is told what the page had loaded before it took charge
    await until(() => ORIVO.ready); await until(async () => { const [k] = await caches.keys(), had = (await (await caches.open(k)).keys()).map((r) => r.url); return ['pipes', 'geo', 'content', 'net0', 'net1', 'dem', 'places', 'work'].every((f) => had.some((u) => u.includes(`/data/${f}.z?v=`))); });
    await ctx.setOffline(true); await p.reload(); await until(() => window.ORIVO && !document.body.classList.contains('booting'));
    await p.evaluate(() => ORIVO.app.open('work')); await until(() => document.querySelectorAll('.tabs button').length === 4);
    assert.deepEqual(bad, []);
    // English has not been here yet, so it cannot open; the atlas says so and stays as it was
    await p.click('#lang'); await until(() => /تعذّر تحميل اللغة/.test(document.body.textContent)); assert.equal(await p.evaluate(() => document.documentElement.lang), 'ar');
  },
  async upgrade() {
    // a returning visitor still has the worker and the stored data of the first release: the new page must not read them, and the new worker clears them away
    const instead = { '/sw.js': `self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
      self.addEventListener('fetch', (e) => e.respondWith(caches.open('orivo-first').then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request))));` };
    const s = await serve(0, instead), at = `http://localhost:${s.address().port}/`, ctx = await browser.newContext({ viewport: { width: 500, height: 360 }, reducedMotion: 'reduce' }), was = await ctx.newPage();
    await was.goto(at + 'icons/icon-192.png');
    await was.evaluate(async () => {
      await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; const c = await caches.open('orivo-first');
      for (const f of ['pipes', 'geo', 'content', 'net0', 'net1', 'pipes-more', 'work']) await c.put(`/data/${f}.z`, new Response('an earlier release'));
    });
    delete instead['/sw.js']; await was.reload(); assert.ok(await was.evaluate(() => !!navigator.serviceWorker.controller), 'the first worker is in charge'); await was.close();
    const { bad, until, js } = await open(BASRA, { ctx, base: at }); await until(() => ORIVO.ready); await js(() => ORIVO.store.more());
    await until(async () => { const k = await caches.keys(); return k.length === 1 && k[0] !== 'orivo-first'; }); assert.deepEqual(bad, []); s.close();
  },
};
let fail = 0;
for (const n of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts)) {
  const t = Date.now(); try { const r = await parts[n](); console.log('ok  ', n, r ?? '', `(${Math.round((Date.now() - t) / 1000)} s)`); } catch (e) { fail++; console.log('FAIL', n, e.message.slice(0, 700)); }
  await Promise.all(browser.contexts().map((c) => c.close()));   // a page left open keeps drawing and slows the parts after it
}
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
