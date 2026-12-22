// Drives the published site in a real browser. Needs Playwright: node tests/e2e.mjs [part …]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';
const { chromium } = await import('playwright').catch(() => createRequire('/')('playwright'));

const srv = await serve(), base = `http://localhost:${srv.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const BASRA = '#v=47.6,30.6,2350,0.60,0.00', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(hash = BASRA, { base: at = base, ...opt } = {}) {
  const ctx = opt.ctx ?? await browser.newContext({ viewport: { width: 1000, height: 640 }, ...opt }), p = await ctx.newPage(), bad = [];
  p.on('pageerror', (e) => bad.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) bad.push(m.text()); });
  p.on('response', (r) => { if (r.url().startsWith(at) && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await p.goto(at + hash); await p.waitForFunction(() => window.ORIVO && !document.body.classList.contains('booting'), null, { timeout: 40000 });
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
  async crew() {
    // the companies behind the pipelines of Iraq: the section, a company, a line, and the way back
    const { p, ctx, bad, js, until } = await open(BASRA, { viewport: { width: 1360, height: 580 } }), h2 = () => p.textContent('#sheet h2'), lit = () => js(() => ORIVO.app.look.only?.size ?? 0);
    await p.click('#top nav button:has-text("شركات الأنابيب")'); await until(() => document.querySelectorAll('.tabs button').length === 4 && ORIVO.app.look.only);
    const size = {}; for (const t of ['build', 'care', 'check', 'make']) { await p.click(`.tabs button:nth-child(${['make', 'build', 'care', 'check'].indexOf(t) + 1})`); await until((k) => ORIVO.app.panel === 'work:' + k && document.querySelector('.tabs [aria-selected=true] em'), t); size[t] = await lit(); assert.ok(await js(() => ORIVO.atlas.notes.length), t); }
    assert.ok(size.care > size.build && size.build > size.make && size.make > size.check && size.check > 0, JSON.stringify(size));
    assert.ok(await js(() => /خور الزبير/.test(ORIVO.atlas.notes.map((n) => n.t).join())), 'the mill of Khor al-Zubair is named on the map');
    // one company: only its own lines stay lit; one of its lines: the card tells who made it, and the rest stays lit
    const firm = await p.textContent('.firms button span >> nth=0'); await p.click('.firms button >> nth=0'); await until((n) => n.startsWith(document.querySelector('#sheet h2')?.textContent), firm);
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
    await until(() => ORIVO.ready); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await until(() => window.ORIVO?.ready);   // the second visit goes through the worker and stores the data
    await ctx.setOffline(true); await p.reload(); await until(() => window.ORIVO && !document.body.classList.contains('booting'));
    await p.evaluate(() => ORIVO.app.open('work')); await until(() => document.querySelectorAll('.tabs button').length === 4);
    assert.deepEqual(bad, []);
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
  try { const r = await parts[n](); console.log('ok  ', n, r ?? ''); } catch (e) { fail++; console.log('FAIL', n, e.message.slice(0, 700)); }
  await Promise.all(browser.contexts().map((c) => c.close()));   // a page left open keeps drawing and slows the parts after it
}
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
