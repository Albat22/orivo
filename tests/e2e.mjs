// Drives the published site in a real browser. Needs Playwright: node tests/e2e.mjs [part …]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';
const { chromium } = await import('playwright').catch(() => createRequire('/')('playwright'));

const srv = await serve(), base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const BASRA = '#v=47.6,30.6,2350,0.60,0.00';
async function open(hash = BASRA, opt = {}) {
  const ctx = opt.ctx ?? await browser.newContext({ viewport: { width: 1000, height: 640 }, ...opt }), p = await ctx.newPage(), bad = [];
  p.on('pageerror', (e) => bad.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) bad.push(m.text()); });
  p.on('response', (r) => { if (r.url().startsWith(base) && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await p.goto(base + hash); await p.waitForFunction(() => window.ORIVO && !document.body.classList.contains('booting'), null, { timeout: 40000 });
  await p.evaluate(() => { ORIVO.scene.quality = 0.5; ORIVO.scene.resize(); });
  return { p, ctx, bad, js: (f, a) => p.evaluate(f, a), until: (f, a, timeout = 25000) => p.waitForFunction(f, a, { timeout }) };
}
const parts = {
  async intro() {
    const t = Date.now(), { p, bad, js, until } = await open('');
    await until(() => !document.querySelector('#intro'));
    assert.ok(await js(() => ORIVO.scene.cam.range < 6000), 'the view ends over the Gulf'); await until(() => /^#v=/.test(location.hash));
    assert.deepEqual(bad, []); return `${Date.now() - t} ms`;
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
    const { p, bad, until } = await open(BASRA, { viewport: { width: 1400, height: 640 } });
    for (const t of ['ملف العراق', 'الشركات', 'مقارنة', 'الطبقات', 'المصادر']) { await p.click(`#top nav button:has-text("${t}")`); await until(() => document.querySelector('#sheet:not([hidden]) #body')?.textContent.length > 60); }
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
    await until(() => ORIVO.ready); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await until(() => window.ORIVO?.ready);   // the second visit goes through the worker and stores the data
    await ctx.setOffline(true); await p.reload(); await until(() => window.ORIVO && !document.body.classList.contains('booting'));
    assert.deepEqual(bad, []);
  },
};
let fail = 0;
for (const n of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts)) {
  try { const r = await parts[n](); console.log('ok  ', n, r ?? ''); } catch (e) { fail++; console.log('FAIL', n, e.message.slice(0, 700)); }
}
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
