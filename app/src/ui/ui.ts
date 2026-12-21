import { distKm } from '../core/geo';
import { LENSES, type App, type LensId } from '../app';
import { LIFE_AR, SUB_AR, FKIND, FKIND_AR } from '../store';
import { LIFEC, QUALC, SUBC, YEARC, YEARS, type ColorBy } from '../style';
import { cardFor, pipeRow, rgb, yearBars, type Card } from './cards';
import { backSteps } from './back';
import { keepDark, panelFor, savedList, setSaved } from './panels';
import { $, big, fill, fold, h, icon, n1, num, type Kid } from './dom';

const SHARE_BASE = () => location.href.split('#')[0];
export class UI {
  private seq = 0; private toastT = 0; private tipT = 0; private index: { t: string; s: string | [string, number, number]; f: string; w: number; go: () => void }[] | null = null; private idxAt = '';
  constructor(private app: App) {
    this.top(); this.dock(); this.tools(); this.lens(); this.hover(); this.keys(); this.credit();
    app.scene.terrain.stream.onSource = () => this.credit();
    app.on((w) => {
      if (w === 'lens') { this.lens(); this.dockState(); if (app.sel?.t === 'flare' || app.sel?.t === 'country' || app.panel === 'lens') this.sheet(true); }
      if (w === 'sel') { this.sheet(); this.story(); }
      if (w === 'panel') this.sheet(true);
      if (w === 'year') this.yearNow();
      if (w === 'flight') { this.flightBtn(); this.story(); }
      if (w === 'fly') (document.querySelector('#profile') as any)?.follow?.();
      if (w === 'tour') this.story();
      if (w === 'dark') { this.darkNow(); if (app.panel === 'layers') this.sheet(true); }
      if (w === 'fail') this.toast('تعذّر تحميل هذه الطبقة. تحقق من الاتصال.');
    });
    let t = 0;
    app.scene.onFrame.push(() => { const n = performance.now(); if (n - t > 900 && !app.scene.cam.moving && !document.body.classList.contains('booting')) { t = n; const x = app.hash(); if (x !== location.hash) history.replaceState(history.state, '', x); } });
    addEventListener('resize', () => this.layout()); this.darkNow();
  }
  // ---- header
  private top() {
    const a = this.app, open = (p: string) => () => (a.panel?.split(':')[0] === p ? a.close() : a.open(p));
    const nav = h('nav', { 'aria-label': 'الأدلة' }, ([['iraq', 'ملف العراق'], ['work', 'شركات الأنابيب'], ['companies', 'الشركات'], ['compare', 'مقارنة'], ['layers', 'الطبقات'], ['poster', 'ملصق'], ['about', 'المصادر']] as const).map(([p, t]) => h('button', { 'data-p': p, onclick: open(p) }, t)));
    const input = h('input', { type: 'search', placeholder: 'ابحث عن خط أو حقل أو بلد أو مدينة', 'aria-label': 'بحث', autocomplete: 'off', enterkeyhint: 'search' }), hits = h('div.hits', { hidden: true });
    const find = h('div.find', { role: 'search' }, h('label', null, icon('search', 18), input), hits);
    const done = () => { hits.hidden = true; input.value = ''; input.blur(); document.body.classList.remove('finding'); };
    let on = 0, res: any[] = [];
    const draw = () => { res = this.search(input.value); on = 0; hits.hidden = !input.value.trim(); fill(hits, res.length ? res.map((r, i) => h('button', { class: i ? '' : 'on', onclick: () => { done(); r.go(); } }, h('b', null, h('bdi', null, r.t)), h('span', null, r.s))) : h('p', null, 'لا توجد نتيجة. جرّب اسمًا أقصر أو بالإنجليزية.')); };
    input.addEventListener('focus', () => { document.body.classList.add('finding'); draw(); });
    input.addEventListener('input', draw);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); done(); }
      if (e.key === 'Enter' && res[on]) { const r = res[on]; done(); r.go(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : res.length - 1)) % (res.length || 1); [...hits.children].forEach((c, i) => c.classList.toggle('on', i === on)); hits.children[on]?.scrollIntoView({ block: 'nearest' }); }
    });
    document.addEventListener('pointerdown', (e) => { if (!find.contains(e.target as Node) && document.body.classList.contains('finding')) done(); });
    const menu = h('button.icon.menu.only-phone', { 'aria-label': 'القائمة', onclick: () => (a.panel === 'menu' ? a.close() : a.open('menu')) }, icon('menu'));
    fill($('#top'), h('button.brand', { onclick: () => a.home(), title: 'عودة إلى البداية' }, 'أوريفو'), nav, find, menu);
  }
  private search(q: string) {
    const f = fold(q), a = this.app, st = a.store; if (!f) return [];
    const stamp = `${!!st.fac}${!!st.crew}${a.atlas.searchPlaces.length}`;
    if (!this.index || this.idxAt !== stamp) {
      const x: NonNullable<typeof this.index> = [], P = st.pipes, add = (t: string, s: string | [string, number, number], alt: string, w: number, go: () => void) => t && x.push({ t, s, f: fold(`${t} ${alt}`), w, go });
      for (const c of st.geo.countries) add(c.ar, 'بلد', c.en, 60, () => a.select({ t: 'country', id: c.a3 }, false, true));
      for (const i of st.content.iraq.items) add(i.ar, 'ملف العراق', i.en, 50, () => a.select({ t: 'iraq', id: i.id }, false, true));
      for (const c of new Set([...st.content.comp.list.map((c) => st.company(c.id)!), ...(st.crew?.firms.values() ?? [])])) add(c.ar, 'شركة', `${c.en} ${c.ab ?? ''}`, 40, () => a.select({ t: 'company', id: c.id }, false, true));
      for (const [t, k, alt] of [['شركات الأنابيب في العراق', 'build', 'pipeline companies'], ['من صنع أنابيب العراق', 'make', 'مصانع معامل صناعة الأنابيب pipe mills'], ['صيانة أنابيب العراق', 'care', 'تشغيل تصليح maintenance'], ['فحص أنابيب العراق', 'check', 'inspection pigging']]) add(t, 'ملف العراق', alt, 52, () => a.open('work:' + k));
      for (const [t, e, lon, lat] of st.geo.places) add(t, 'مدينة', e, 45, () => { a.close(); a.scene.cam.flyTo({ lon, lat, range: 120, tilt: 0.8 }); });
      const seen = new Set<string>();
      for (const k in P.n) { const i = +k, t = P.n[k], id = t + P.c[i][0]; if (seen.has(id)) continue; seen.add(id); add(t, `${SUB_AR[P.s[i]]} · ${st.ar(st.countries(i)[0] ?? '')}`, P.e[k] ?? '', Math.min(30, 6 + P.km[i] / 60), () => a.select({ t: 'pipe', i }, false, true)); }
      if (st.fac) st.fac.n.forEach((t, i) => add(t, /^محطة/.test(t) && FKIND[+st.fac!.k[i]] === 'field' ? 'محطة' : FKIND_AR[+st.fac!.k[i]], st.fac!.e[i] ?? '', 14 + Math.min(20, (st.fac!.p[i] ?? 0) / 10) + (FKIND[+st.fac!.k[i]] === 'refinery' ? 8 : 0), () => a.select({ t: 'fac', i }, false, true)));
      const PK = ['مدينة', 'بلدة', 'قرية', 'حي', 'حي', 'حي', 'مسطح مائي', 'منطقة', 'جبال', 'وادٍ', 'جزيرة', 'قمة'];
      for (const p of a.atlas.searchPlaces) add(p.t, [PK[p.kind] ?? 'مكان', p.lon, p.lat], '', 12 - p.r * 0.5, () => { a.close(); a.scene.cam.flyTo({ lon: p.lon, lat: p.lat, range: p.kind === 0 ? 60 : p.kind < 6 ? 22 : 90, tilt: 0.85 }); });
      this.index = x; this.idxAt = stamp;
    }
    const w = f.split(' '), out: { r: any; k: number }[] = [];
    for (const r of this.index) { if (!w.every((p) => r.f.includes(p))) continue; const at = r.f.indexOf(f); out.push({ r, k: r.w + (at === 0 ? 40 : at > 0 && r.f[at - 1] === ' ' ? 22 : 0) + (r.f === f || r.f.startsWith(f + ' ') ? 25 : 0) - r.f.length * 0.08 }); }
    // places that share a name are told apart by the nearest city, and only three of them are listed
    const seen = new Map<string, number>(), list: { t: string; s: string; go: () => void }[] = [];
    for (const { r } of out.sort((x, y) => y.k - x.k)) {
      let s = r.s;
      if (typeof s !== 'string') {
        const n = (seen.get(r.t) ?? 0) + 1; seen.set(r.t, n); if (n > 3) continue;
        let best = '', d = 160; for (const [t, , lon, lat] of st.geo.places) { const k = distKm(s[1], s[2], lon, lat); if (k < d) { d = k; best = t; } }
        s = best && best !== r.t ? `${s[0]} قرب ${best}` : s[0];
      }
      if (list.push({ t: r.t, s, go: r.go }) === 10) break;
    }
    return list;
  }

  // ---- the lens column
  private lens() {
    const a = this.app, st = a.store, el = $('#lens'), T = a.totals(), c = a.country ? st.country.get(a.country)! : null, g = st.geo;
    const scope = c && a.lens !== 'exports' && h('button.scope', { onclick: () => a.setCountry(null), 'aria-label': `إلغاء تحديد ${c.ar}` }, c.ar, icon('close', 14));
    const out = a.lens !== 'net' && h('button.out', { onclick: () => a.setLens('net') }, icon('back', 15), 'الشبكة');
    const subs = (km = true) => h('div.legend', null, ['نفط', 'غاز', 'مكثفات'].map((n, i) => h('button', { 'aria-pressed': String(a.look.subs[i]), onclick: () => a.toggleSub(i), title: a.look.subs[i] ? `أخفِ خطوط ${n}` : `أظهر خطوط ${n}` }, h('i', { style: { '--c': rgb(SUBC[i]) } }), h('span', null, n), h('em', null, km ? `${big(T.sub[i])} كم` : ''))));
    const top = (rows: { t: string; v: number; s: string; go?: () => void; c?: string }[]) => { const m = Math.max(...rows.map((r) => r.v), 1e-9); return h('div.rank.long', null, rows.map((r) => h('button', { onclick: r.go }, h('span', null, h('bdi', null, r.t)), h('em', null, r.s), h('i', { style: { '--v': `${(r.v / m) * 100}%`, '--c': r.c ?? '' } })))); };
    let k: Kid[] = [];
    if (a.lens === 'net') {
      const by = a.look.colorBy, B: [ColorBy, string][] = [['sub', 'المادة'], ['life', 'الحالة'], ['qual', 'دقة المسار'], ['year', 'سنة التشغيل'], ['each', 'لون لكل خط']];
      const keys = by === 'life' ? LIFE_AR.map((t, i) => [t, LIFEC[i]]) : by === 'qual' ? ['دقيق', 'تقريبي', 'تخطيطي'].map((t, i) => [t, QUALC[i]]) : by === 'year' ? [...YEARC.map((x, i) => [i ? (i === 5 ? 'بعد 2015' : `${YEARS[i]}–${YEARS[i + 1]}`) : 'قبل 1960', x]), ['غير معروفة', [150, 158, 156]]] : [];
      k = [
        h('h1', null, c ? `شبكة ${c.ar}` : 'شبكة النفط والغاز'),
        h('p.say', null, h('b', null, `${big(T.km)} كم`), ` من الخطوط${c ? '' : [` في ${T.countries} دولة`]}. اضغط أي خط لتعرف من يشغّله وإلى أين يصل.`),
        subs(),
        h('div.chips.long', { role: 'group', 'aria-label': 'حالة الخط' }, LIFE_AR.map((t, i) => h('button', { 'aria-pressed': String(a.look.life[i]), onclick: () => a.toggleLife(i) }, t))),
        h('label.by.long', null, 'لوّن الخطوط حسب', h('select', { onchange: (e: Event) => { a.look.colorBy = (e.target as HTMLSelectElement).value as ColorBy; a.apply(); this.lens(); } }, B.map(([v, t]) => h('option', { value: v, selected: v === by }, t)))),
        keys.length > 0 && h('div.keys.long', null, keys.map(([t, x]: any) => h('span', null, h('i', { style: { '--c': rgb(x) } }), t))),
      ];
    } else if (a.lens === 'flares') {
      const y = a.flareYear, v = c ? c.fl ?? [] : g.flareWorld, r = g.countries.filter((x) => x.fl?.[y] > 0).sort((p, q) => q.fl[y] - p.fl[y]);
      k = [h('h1', null, c ? `مشاعل ${c.ar}` : 'مشاعل لا تنطفئ'),
        h('p.say', null, h('b', null, `${n1(v[y] ?? 0)} مليار م³`), ` من الغاز أُحرقت في ${2015 + y}${c ? '' : ' حول العالم'}.`, !c && r[0] && [' أكثرها في ', r[0].ar, '، والعراق في المرتبة ', r.findIndex((x) => x.a3 === 'IRQ') + 1, '.']),
        yearBars(v.length ? v : [0], y, (i) => a.setFlareYear(i)), top(r.slice(0, 7).map((x) => ({ t: x.ar, v: x.fl[y], s: n1(x.fl[y]), go: () => a.select({ t: 'country', id: x.a3 }), c: '#ff9a4a' }))), h('p.fine.long', null, 'الارتفاع واللهب بقدر الكمية. تقديرات البنك الدولي من رصد الأقمار الصناعية.')];
    } else if (a.lens === 'exports') {
      const e = st.content.exports;
      k = [h('h1', null, 'إلى أين يذهب نفط البصرة'), h('p.say', null, h('b', null, `${big(e.total.bpd)} برميل`), ` غادرت العراق كل يوم في ${e.year}. أكبر سبع وجهات معروفة:`),
        top(e.dest.map((d, i) => ({ t: d.ar, v: d.bpd, s: `${num(d.bpd / 1000)} ألف`, go: () => a.select({ t: 'dest', i }) }))), h('p.fine.long', null, 'الأقواس تصل بين موانئ رمزية وليست مسارات ناقلات. بعض الأرقام تقريبية، وتجد مصدر كل رقم في بطاقته.')];
    } else if (a.lens === 'time') {
      const known = st.pipes.y.reduce((s, y, i) => s + (y ? st.pipes.km[i] : 0), 0) / st.pipes.km.reduce((s, v) => s + v, 0);
      k = [h('h1', null, 'كيف نمت الشبكة'), h('div.year', null, h('button.round', { 'aria-label': a.playing ? 'أوقف' : 'شغّل', onclick: () => a.play() }, icon(a.playing ? 'pause' : 'play', 20)), h('b', { id: 'yr' }, a.year)),
        h('input', { type: 'range', min: 1930, max: 2026, value: String(a.year), id: 'yrs', 'aria-label': 'السنة', oninput: (e: Event) => { a.playing = false; a.setYear(+(e.target as HTMLInputElement).value); } }),
        h('p.say', { id: 'yrkm' }), subs(), h('p.fine.long', null, `سنة التشغيل معروفة لـ${num(known * 100)}٪ من الأطوال، والباقي لا يظهر هنا. الخطوط الأسمك هي الأحدث في سنتها.`)];
    } else if (a.lens === 'prod') {
      const list = h('div.long'), S = a.look.subs;
      st.prod().then((p) => { const v = (f: any) => (S[0] ? f[2] : 0) + (S[1] ? f[3] : 0), l = p.f.map((f, i) => ({ f, i })).filter((x) => !c || x.f[4][0][2] === c.a3).sort((x, y) => v(y.f) - v(x.f)).slice(0, 8); fill(list, l.length ? top(l.map(({ f, i }) => ({ t: f[4][0][1] || f[4][0][0], v: v(f), s: big(v(f)), go: () => a.select({ t: 'prod', i }), c: rgb(SUBC[f[2] >= f[3] ? 0 : 1]) }))) : h('p.fine', null, 'لا توجد حقول منتجة مسجلة هنا.')); });
      k = [h('h1', null, c ? `حقول ${c.ar}` : 'من ينتج النفط والغاز'), h('p.say', null, 'كل عمود حقل، وارتفاعه بقدر إنتاجه اليومي. الغاز محسوب بما يعادله من البراميل.'),
        h('div.legend', null, ['نفط', 'غاز'].map((n, i) => h('button', { 'aria-pressed': String(S[i]), onclick: () => a.toggleSub(i) }, h('i', { style: { '--c': rgb(SUBC[i]) } }), h('span', null, n), h('em', null, c ? (i ? `${n1(c.pg / 1000)} مليار م³/سنة` : `${big(c.po)} ب/ي`) : '')))), list, h('p.fine.long', null, 'أكبر الحقول أولًا، حسب آخر سنة معلنة لدى Global Energy Monitor.')];
    } else {
      const P = st.pipes, ci = c ? P.cc.indexOf(c.a3) : -1, l: number[] = [];
      for (let i = 0; i < P.km.length && l.length < 400; i++) if ((P.l[i] === '1' || P.l[i] === '2') && a.look.subs[+P.s[i]] && (ci < 0 || P.c[i].includes(ci))) l.push(i);
      l.sort((x, y) => P.km[y] - P.km[x]);
      k = [h('h1', null, 'خطوط لم تُفتح بعد'), h('p.say', null, h('b', null, `${num(T.life[1])} كم`), ' قيد الإنشاء و', h('b', null, `${num(T.life[2])} كم`), ` مقترحة${c ? ' في ' + c.ar : ' حول العالم'}. المقترح قد لا يُبنى أبدًا.`), subs(), h('div.list.long', { style: { 'margin-top': '10px' } }, l.slice(0, 8).map((i) => pipeRow(a, i, c?.a3 ?? null)))];
    }
    const y = el.scrollTop;
    fill(el, out, scope, k, h('button.more', { onclick: () => a.open('lens') }, 'تفاصيل وخيارات'));
    el.scrollTop = el.dataset.l === a.lens ? y : 0; el.dataset.l = a.lens;
    if (a.lens === 'time') this.yearNow();
    this.layout();
  }
  private yearNow() {
    const a = this.app, y = document.querySelector('#yr'); if (!y) return;
    y.textContent = String(a.year); const s = $<HTMLInputElement>('#yrs'); s.value = String(a.year); s.style.setProperty('--track', `linear-gradient(to left,var(--gyp) ${((a.year - 1930) / 96) * 100}%,#ffffff40 0)`);
    const P = a.store.pipes; 
    const sub = [0, 0, 0]; for (let i = 0; i < P.km.length; i++) if (P.y[i] && P.y[i] <= a.year && P.l[i] !== '2' && a.look.life[+P.l[i]]) sub[+P.s[i]] += a.country ? a.store.kmIn(i, a.country) : P.km[i];
    document.querySelectorAll('#lens .legend em').forEach((e, i) => { e.textContent = `${big(sub[i])} كم`; });
    fill($('#yrkm'), h('b', null, `${num(sub.reduce((s, v, i) => s + (a.look.subs[i] ? v : 0), 0))} كم`), ' من الخطوط المعروفة السنة.');
  }

  // ---- dock
  private sun!: HTMLInputElement; private sunT!: HTMLElement;
  private dock() {
    const a = this.app;
    this.sun = h('input', { type: 'range', min: 0, max: 24, step: 0.1, 'aria-label': 'ساعة النهار في مركز الخريطة', oninput: () => { a.setHour(+this.sun.value); this.sunNow(); } });
    this.sunT = h('b');
    fill($('#dock'), h('div.lenses', { role: 'group', 'aria-label': 'العدسات' }, LENSES.map((l) => h('button', { 'data-l': l.id, onclick: (e: Event) => this.pickLens(l.id, e.timeStamp) }, icon(l.id, 19), l.ar))), h('div.sun', null, h('label', null, 'الشمس', this.sunT), this.sun));
    this.dockState();
    let last = -1; a.scene.onFrame.push(() => { const x = a.scene.hour; if (Math.abs(x - last) > 0.03 && document.activeElement !== this.sun) { last = x; this.sun.value = String(x); this.sunNow(); } });
  }
  /** pressing the open lens again leaves it; the second half of a double click does not */
  private lensAt = 0;
  private pickLens(l: LensId, t: number) { const a = this.app, again = a.lens === l; if (again && t - this.lensAt < 600) return; this.lensAt = t; a.setLens(again ? 'net' : l); }
  private sunNow() {
    const v = +this.sun.value % 24, H = Math.floor(v), M = Math.floor((v - H) * 6) * 10, day = v > 6 && v < 18;
    this.sunT.textContent = `${String(H).padStart(2, '0')}:${String(M).padStart(2, '0')}`;
    this.sun.setAttribute('aria-valuetext', this.sunT.textContent);
    this.sun.style.setProperty('--thumb', day ? (v > 8 && v < 16 ? '#fff3cf' : '#ffc46b') : '#cfd9f2'); this.sun.style.setProperty('--halo', day ? '#ffcf7a' : '#8fa8e055');
  }
  private dockState() { document.querySelectorAll('#dock [data-l]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.l === this.app.lens))); }

  private tools() {
    const a = this.app, cam = a.scene.cam, b = (n: string, t: string, f: () => void) => h('button', { 'aria-label': t, title: t, onclick: f }, icon(n));
    const north = h('button', { 'aria-label': 'الشمال إلى الأعلى', title: 'الشمال إلى الأعلى', onclick: () => cam.flyTo({ heading: 0 }) }), nd = icon('fly');
    nd.querySelector('path')!.setAttribute('d', 'M12 3l4 9H8zM12 21l-4-9h8z'); nd.querySelector('path')!.setAttribute('fill', 'none'); north.append(nd);
    const dark = b('dark', 'خريطة سوداء', () => this.dark(!a.look.dark)); dark.id = 'dark';
    fill($('#tools'), dark, b('tour', 'جولة سريعة', () => this.tour()), b('tilt', 'إمالة المشهد', () => cam.flyTo({ tilt: cam.tilt > 0.5 ? 0 : 1.05 })), north, h('div.zoom', null, b('plus', 'تقريب', () => cam.zoomBy(0.5)), b('minus', 'إبعاد', () => cam.zoomBy(2))));
    a.scene.onFrame.push(() => { nd.style.transform = `rotate(${-cam.heading}rad)`; });
  }
  /** the choice is kept on this device */
  dark(on: boolean) { this.app.setDark(on); keepDark(on); }
  private darkNow() {
    const on = this.app.look.dark; document.documentElement.classList.toggle('dark', on); $('#dark').setAttribute('aria-pressed', String(on));
    $('meta[name=theme-color]').setAttribute('content', on ? '#000000' : '#0a1a1e'); this.credit(); this.layout();
  }
  private credit() {
    const s = this.app.scene.terrain.stream.source, near = this.app.look.dark ? '' : ` · ${s.credit}`;
    $('#credit').innerHTML = `© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> (ODbL) · <a href="https://globalenergymonitor.org" target="_blank" rel="noopener">Global Energy Monitor</a> (CC BY 4.0) · Natural Earth · NASA · AWS Terrain Tiles${near}`;
  }

  // ---- sheet
  private async sheet(keep = false) {
    const a = this.app, el = $('#sheet'), open = !!(a.sel || a.panel), n = ++this.seq;
    document.body.classList.toggle('sheeted', open);
    document.querySelectorAll('#top [data-p]').forEach((b) => b.setAttribute('aria-pressed', String(a.panel?.split(':')[0] === (b as HTMLElement).dataset.p)));
    if (!open) { el.hidden = true; el.classList.remove('tall'); this.layout(); return; }
    let c: Card;
    try { c = a.sel ? await cardFor(a, a.sel) : a.panel === 'menu' ? this.menu() : a.panel === 'lens' ? this.lensSheet() : await panelFor(a, a.panel!); }
    catch (e) { console.error(e); c = { kind: 'خطأ', title: 'تعذّر تحميل التفاصيل', body: [h('p', null, 'تحقق من الاتصال ثم أعد فتح البطاقة.')] }; }
    if (n !== this.seq) return;
    const y = keep ? el.querySelector('#body')?.scrollTop ?? 0 : 0, was = el.hidden, sel = a.sel;
    const acts = sel ? [...(c.acts ?? []), h('button', { onclick: () => this.save(c.title) }, icon('save', 18), 'حفظ'), h('button', { onclick: () => this.share(c.title) }, icon('share', 18), 'مشاركة')] : c.acts ?? [];
    fill(el, h('header', null, h('div.kind', { style: { '--c': c.color ?? '' } }, c.color && h('i'), h('span', null, c.kind)), h('h2', { tabindex: -1 }, h('bdi', null, c.title)), c.en && h('span.en', null, h('bdi', null, c.en)), h('button.x', { 'aria-label': 'إغلاق', onclick: () => a.close() }, icon('close'))), h('div', { id: 'body' }, acts.some(Boolean) && h('div.acts', null, acts), c.body));
    el.hidden = false; c.mount?.(el);
    if (was) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
    el.querySelector('#body')!.scrollTop = y;
    if (!keep) (el.querySelector('h2') as HTMLElement).focus({ preventScroll: true });
    this.grab(el); this.layout(); this.flightBtn();
  }
  /** on phones the sheet follows the finger: up for the whole card, down to close */
  private grab(el: HTMLElement) {
    const hd = el.querySelector('header')!; let y0 = 0, on = false;
    hd.addEventListener('pointerdown', (e) => { if (!this.app.phone() || (e.target as Element).closest('button')) return; on = true; y0 = e.clientY; hd.setPointerCapture(e.pointerId); });
    hd.addEventListener('pointermove', (e) => { if (on) el.style.transform = `translateY(${Math.max(-30, e.clientY - y0)}px)`; });
    const end = (e: PointerEvent) => { if (!on) return; on = false; el.style.transform = ''; const d = e.clientY - y0; if (d < -30) el.classList.add('tall'); else if (d > 90) el.classList.contains('tall') ? el.classList.remove('tall') : this.app.close(); else if (Math.abs(d) < 6) el.classList.toggle('tall'); setTimeout(() => this.layout(), 420); };
    hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
  }
  private menu(): Card {
    const a = this.app, it = (p: string, i: string, t: string, s: string, f?: () => void) => h('button', { onclick: f ?? (() => a.open(p)) }, icon(i), h('span', null, t, h('small', null, s)), h('em'));
    return { kind: 'القائمة', title: 'استكشف', body: [h('div.list', null, it('iraq', 'iraq', 'ملف العراق', 'الاحتياطي والحقول وخطوط التصدير'), it('work', 'pipe', 'شركات الأنابيب في العراق', 'من صنعها ومدّها ويصونها'), it('companies', 'building', 'الشركات', 'من يملك ويشغّل'), it('compare', 'compare', 'مقارنة', 'بلدان وجهًا لوجه'), it('', 'dark', a.look.dark ? 'خريطة الأرض' : 'خريطة سوداء', a.look.dark ? 'التضاريس وضوء الشمس' : 'الخطوط أوضح، وبيانات أقل', () => { a.close(); this.dark(!a.look.dark); }), it('layers', 'layers', 'الطبقات', 'كهرباء ومياه وموانئ وطرق'), it('', 'tour', 'جولة سريعة', 'ست محطات في دقيقة', () => { a.close(); this.tour(); }), it('poster', 'poster', 'ملصق', 'صورة جاهزة للنشر'), it('saved', 'save', 'محفوظاتك', 'على هذا الجهاز فقط'), it('about', 'info', 'الأرقام والمصادر', 'من أين جاءت البيانات'))] };
  }
  /** the parts of the lens column that do not fit above the map on a phone */
  private lensSheet(): Card {
    const box = h('div'), src = $('#lens');
    const pull = () => { const kids = [...src.querySelectorAll('.long')]; if (kids.length) box.replaceChildren(...kids.map((k) => { k.classList.remove('long'); return k; })); };
    queueMicrotask(pull);
    const off = this.app; void off;
    return { kind: LENSES.find((l) => l.id === this.app.lens)!.ar, title: src.querySelector('h1')?.textContent ?? '', body: [box], mount: () => setTimeout(pull, 30) };
  }
  private save(t: string) { const l = savedList(), x = this.app.hash(); if (l.some((s) => s.t === t)) { this.toast('محفوظ من قبل'); return; } this.toast(setSaved([{ t, h: x }, ...l]) ? 'حُفظ. تجده في «محفوظاتك»' : 'المتصفح يمنع الحفظ هنا'); }
  private async share(t: string) {
    const url = SHARE_BASE() + this.app.hash();
    if (navigator.share && this.app.phone()) { try { await navigator.share({ title: t, url }); return; } catch (e: any) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); this.toast('نُسخ الرابط'); } catch { prompt('انسخ الرابط:', url); }
  }
  toast(t: string) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this.toastT); this.toastT = window.setTimeout(() => e.classList.remove('on'), 2600); }

  // ---- flight and tour
  private flightBtn() { const b = document.querySelector('#sheet .acts .main'), f = this.app.flight; if (b && this.app.sel?.t === 'pipe') fill(b, icon(f && !f.paused ? 'pause' : 'fly', 18), !f ? 'حلّق فوق الخط' : f.paused ? (f.s >= f.path.km ? 'أعد التحليق' : 'أكمل التحليق') : 'أوقف التحليق'); }
  private story() {
    document.querySelector('.story')?.remove(); document.body.classList.toggle('touring', !!this.app.tour);
    const t = this.app.tour; if (!t) { this.layout(); return; }
    const S = this.stops(), s = S[t.i];
    document.body.append(h('section.story', { 'aria-live': 'polite' }, h('h2', null, s.t), h('p', null, s.p), h('div.go', null, h('button.x', { 'aria-label': 'السابق', onclick: () => this.goStop(Math.max(0, t.i - 1)), style: { transform: 'scaleX(1)' } }, icon('back')), h('button.x', { 'aria-label': 'التالي', onclick: () => (t.i < S.length - 1 ? this.goStop(t.i + 1) : this.app.stopTour()), style: { transform: 'scaleX(-1)' } }, icon('back')), h('button.x', { 'aria-label': 'أنهِ الجولة', onclick: () => this.app.stopTour(true) }, icon('close'))), h('div.line', null, h('i', { style: { '--v': `${((t.i + 1) / S.length) * 100}%` } }))));
    this.layout();
  }
  private stops() {
    const a = this.app, cam = a.scene.cam, c = a.store.country.get('IRQ')!, small = a.phone() ? 1.3 : 1, e = a.store.content.exports;
    return [
      { t: 'البصرة، حيث يبدأ كل شيء', p: 'من هنا يخرج معظم نفط العراق عبر أنابيب بحرية إلى موانئ عائمة في الخليج.', go: () => { a.setLens('net', false); a.scene.setHour(16.6); cam.flyTo({ lon: 47.95, lat: 30.1, range: 330 * small, tilt: 1, heading: 0.35 }); } },
      { t: 'خط كركوك – جيهان', p: '970 كم من حقول كركوك إلى البحر المتوسط، يعبر الجبال بين العراق وتركيا.', go: () => { a.setLens('net', false); cam.flyTo({ lon: 41.2, lat: 36.7, range: 900 * small, tilt: 1, heading: -0.9 }); } },
      { t: 'ليل الجنوب لا يظلم', p: `أحرق العراق ${n1(c.fl[10])} مليار متر مكعب من الغاز في 2025. كل شعلة هنا موقع رصدته الأقمار الصناعية.`, go: () => { a.flareYear = 10; a.setLens('flares', false); a.scene.setHour(22); cam.flyTo({ lon: 47.4, lat: 30.7, range: 420 * small, tilt: 1.05, heading: 0.2 }); } },
      { t: 'عمالقة الإنتاج', p: 'أعلى الأعمدة في الخليج: الغوار نفطًا، وبارس الجنوبي وحقل الشمال غازًا.', go: () => { a.setLens('prod', false); a.scene.setHour(17); cam.flyTo({ lon: 50.3, lat: 26.6, range: 1900 * small, tilt: 1.05, heading: 0.3 }); } },
      { t: 'إلى الصين والهند', p: `${big(e.total.bpd)} برميل في اليوم غادرت العراق في ${e.year}، وأكثر من نصفها ذهب إلى بلدين.`, go: () => { a.setLens('exports', false); a.scene.setHour(15.5); cam.flyTo({ lon: 78, lat: 20, range: 10800 * small, tilt: 0.35, heading: 0 }); } },
      { t: 'جرّب بنفسك', p: 'حرّك الشمس، واضغط أي خط، ثم حلّق على طوله.', go: () => { a.setLens('net', false); a.scene.setHour(16.6); cam.flyTo({ lon: 46.6, lat: 31.6, range: 2350 * small, tilt: 0.62, heading: 0 }); } },
    ];
  }
  tour() { this.app.startTour(); this.goStop(0); }
  private goStop(i: number) {
    const a = this.app, S = this.stops();
    if (a.tour) clearTimeout(a.tour.timer);   // or the stop being left would still move the tour on
    a.tour = null; S[i].go();
    a.tour = { i, timer: window.setTimeout(() => (i < S.length - 1 ? this.goStop(i + 1) : a.stopTour()), 10500) }; this.story();
  }

  // ---- pointer and keys
  private hover() {
    const a = this.app, tip = $('#tip'), map = $('#map');
    a.scene.cam.onHover = (x, y) => {
      clearTimeout(this.tipT);
      tip.hidden = true;
      this.tipT = window.setTimeout(() => {
        const s = a.atlas.at(x, y, false), st = a.store; map.classList.toggle('hot', !!s && s.t !== 'country'); if (!s || s.t === 'country') return;
        const [t, u] = s.t === 'pipe' ? [st.name(s.i), `${SUB_AR[st.pipes.s[s.i]]} · ${LIFE_AR[+st.pipes.l[s.i]]} · ${num(st.pipes.km[s.i])} كم`] : s.t === 'fac' ? [st.fac!.n[s.i] || FKIND_AR[+st.fac!.k[s.i]], FKIND_AR[+st.fac!.k[s.i]]] : s.t === 'flare' ? ['مشعل غاز', `${n1(st.flares!.v[a.flareYear * st.flares!.n + s.i])} مليون م³ في ${2015 + a.flareYear}`] : s.t === 'prod' ? [a.atlas.prodList[s.i][4][0][1] || a.atlas.prodList[s.i][4][0][0], `${big(a.atlas.prodList[s.i][2] + a.atlas.prodList[s.i][3])} مكافئ برميل/يوم`] : ['', ''];
        if (!t) return;
        fill(tip, h('bdi', null, t), u && h('small', null, u)); tip.hidden = false;
        const w = tip.offsetWidth, q = tip.offsetHeight; tip.style.transform = `translate(${Math.min(innerWidth - w - 8, Math.max(8, x + 14))}px,${y + q + 24 > innerHeight ? y - q - 12 : y + 16}px)`;
      }, 45);
    };
    map.addEventListener('pointerleave', () => { clearTimeout(this.tipT); tip.hidden = true; });
    map.addEventListener('pointerdown', () => { clearTimeout(this.tipT); tip.hidden = true; });
    a.scene.cam.onUser = () => { if (a.tour) a.stopTour(); };
  }
  private keys() {
    addEventListener('keydown', (e) => {
      if ((e.target as Element).matches('input,select,textarea')) return;
      if (e.key === '/') { e.preventDefault(); $<HTMLInputElement>('.find input').focus(); }
      if (e.key === 'Escape') this.app.back();
    });
  }
  /** once the page has restored its address */
  steps() { backSteps(this.app); }
  /** tells the camera and the labels which part of the screen is free */
  layout() {
    const a = this.app, cam = a.scene.cam, ph = a.phone(), sheet = $('#sheet'), open = !sheet.hidden, W = innerWidth, H = innerHeight;
    if (ph) cam.offsetGoal = [0, open ? Math.min(0.55, sheet.offsetHeight / H * 0.95) : -0.06]; else cam.offsetGoal = [open ? -408 / W : a.tour ? 0 : -0.13, a.tour ? 0.08 : 0.03];
    const r = (q: string) => { const e = document.querySelector(q); if (!e) return []; const b = e.getBoundingClientRect(); return b.width && getComputedStyle(e).visibility !== 'hidden' ? [[b.left, b.top, b.right, b.bottom]] : []; };
    a.scene.labels.blocked = [...r('#lens'), ...r('#dock'), ...r('#tools'), ...r('.story'), ...r('.find'), ...(open ? r('#sheet') : []), [0, 0, W, ph ? 58 : 66]];
  }
}
