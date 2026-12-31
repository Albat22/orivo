import { groundOf } from '../ground';
import { REGIONS, type RegionId } from '../regions';
import { distKm } from '../core/geo';
import { L, far, keepLang, lang, nm, setLang, type Lang, miles, setMiles } from '../core/lang';
import { FULL, START, LENSES, packShow, type App, type LensId } from '../app';
import { FKIND, kindOf, lifeOf, subOf } from '../store';
import { DIAC, DIAS, LIFEC, NONE, QUALC, SUBC, YEARC, YEARS, type RGB } from '../style';
import { inchText, sizeOf, wide } from '../size';
import { cardFor, pipeRow, rgb, yearBars, type Card } from './cards';
import { backSteps } from './back';
import { Ink } from './ink';
import { keepDark, panelFor, savedList, setSaved } from './panels';
import { colorPick, showGrid } from './show';
import { $, big, bpd, fill, fold, h, icon, kms, n1, num, pct, svg, unit, type Kid } from './dom';

const SHARE_BASE = () => location.href.split('#')[0];
export class UI {
  private seq = 0; private toastT = 0; private tipT = 0; private index: { t: string; s: string | [string, number, number]; f: string; w: number; go: () => void }[] | null = null; private idxAt = '';
  private find: HTMLElement | null = null; private doneFind = () => {}; private compass: HTMLElement | null = null; private ink: Ink;
  constructor(private app: App) {
    this.ink = new Ink(app); this.build(); this.hover(); this.keys();
    document.addEventListener('pointerdown', (e) => { if (!this.find?.contains(e.target as Node) && document.body.classList.contains('finding')) this.doneFind(); });
    document.addEventListener('fullscreenchange', () => document.querySelector('#full')?.setAttribute('aria-pressed', String(!!document.fullscreenElement)));
    let hour = -1; app.scene.onFrame.push(() => {
      const c = app.scene.cam, x = app.scene.hour; if (this.compass) { this.compass.style.transform = `rotate(${-c.heading}rad)`; this.compass.parentElement!.classList.toggle('turned', Math.abs(Math.sin(c.heading / 2)) > 0.02); }
      if (Math.abs(x - hour) > 0.03 && document.activeElement !== this.sun) { hour = x; this.sun.value = String(x); this.sunNow(); }
    });
    app.scene.terrain.stream.onSource = () => { this.credit(); this.layout(); };
    app.on((w) => {
      if (w === 'lens') { this.lens(); this.dockState(); if (app.sel?.t === 'flare' || app.sel?.t === 'country' || app.panel === 'lens') this.sheet(true); }
      if (w === 'sel') { this.sheet(); this.story(); }
      if (w === 'panel') { this.sheet(true); if (app.pop === 'show') this.pop(); }
      if (w === 'year') this.yearNow();
      if (w === 'flight') { this.flightBtn(); this.story(); }
      if (w === 'fly') (document.querySelector('#profile') as any)?.follow?.();
      if (w === 'tour') this.story();
      if (w === 'dark') { this.darkNow(); if (app.panel === 'layers') this.sheet(true); }
      if (w === 'show') { this.pop(); if (app.panel === 'layers') this.sheet(true); }
      if (w === 'wells' && app.lens === 'net') this.lens();
      if (w === 'pop') this.pop();
      if (w === 'region') { this.index = null; this.fuel(); this.pop(); }
      if (w === 'ruler') this.rulerNow();
      if (w === 'fail') this.toast(L('تعذّر تحميل هذه الطبقة. تحقق من الاتصال.', 'This layer could not be loaded. Check the connection.'));
    });
    let t = 0;
    app.scene.onFrame.push(() => { const n = performance.now(); if (n - t > 900 && !app.scene.cam.moving && !document.body.classList.contains('booting')) { t = n; const x = app.hash(); if (x !== location.hash) history.replaceState(history.state, '', x); } });
    addEventListener('resize', () => this.layout());
  }
  /** everything that stands on the page all the time, in the language on screen */
  private build() {
    document.title = L('أوريفو — أطلس النفط والغاز', 'Orivo — Oil and Gas Atlas');
    $('#map canvas').setAttribute('aria-label', L('كرة أرضية تفاعلية. الأسهم للتحريك، زائد وناقص للتقريب، Shift مع الأسهم للتدوير والإمالة.', 'Interactive globe. Arrows move it, plus and minus zoom, Shift with the arrows turns and tilts it.')); $('#sheet').setAttribute('aria-label', L('التفاصيل', 'Details'));
    this.top(); this.dock(); this.tools(); this.lens(); this.darkNow(); this.rulerNow(); this.pop();
  }
  /** Arabic or English, at once and without losing the place. The choice is kept on this device */
  async speak(l: Lang) {
    const a = this.app; try { await setLang(l); } catch { this.toast(L('تعذّر تحميل اللغة الإنكليزية. تحقق من الاتصال.', 'The language could not be loaded.')); return; }
    keepLang(l); this.index = null; this.build(); this.ink.relang(); a.notes(); this.sheet(true); this.story();
    await a.atlas.relabel().catch(() => {});
  }
  /** kilometres or miles, at once and everywhere */
  private measureIn(mi: boolean) { setMiles(mi); this.build(); this.ink.relang(); this.sheet(true); this.toast(mi ? L('المسافات بالميل', 'Distances in miles') : L('المسافات بالكيلومتر', 'Distances in kilometres')); }
  // ---- header
  private top() {
    const a = this.app, open = (p: string) => () => (a.panel?.split(':')[0] === p ? a.close() : a.open(p));
    const nav = h('nav', { 'aria-label': L('الأدلة', 'Guides') }, ([['iraq', L('ملف العراق', 'Iraq file')], ['ground:tank', L('خزانات النفط', 'Oil tanks')], ['ground:pool', L('الحقول الأرضية', 'Reservoirs')], ['work', L('شركات الأنابيب', 'Pipeline companies')], ['lines', L('الخطوط', 'Lines')], ['companies', L('الشركات', 'Companies')], ['compare', L('مقارنة', 'Compare')], ['layers', L('الطبقات', 'Layers')], ['poster', L('ملصق', 'Poster')], ['about', L('المصادر', 'Sources')]] as const).map(([p, t]) => h('button', { 'data-p': p, onclick: open(p) }, t)));
    const input = h('input', { type: 'search', 'aria-label': L('بحث', 'Search'), autocomplete: 'off', enterkeyhint: 'search' }), hits = h('div.hits', { hidden: true });
    const find = h('div.find', { role: 'search' }, h('label', null, icon('search', 18), input), hits);
    // the fullest hint the box has room for, whatever the window and the open card leave it
    const hints = [L('ابحث عن خط أو حقل أو بلد أو مدينة', 'Find a line, field, country or town'), L('ابحث عن خط أو مدينة', 'Find a line or town'), L('بحث', 'Search')], pen = document.createElement('canvas').getContext('2d')!;
    new ResizeObserver(() => { const s = getComputedStyle(input); pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; input.placeholder = hints.find((t) => pen.measureText(t).width + 4 <= input.clientWidth) ?? hints[2]; }).observe(input);
    this.again = () => { if (input.value.trim()) input.dispatchEvent(new Event('input')); };
    const done = () => { hits.hidden = true; input.value = ''; input.blur(); document.body.classList.remove('finding'); };
    let on = 0, res: any[] = [];
    const draw = () => { res = this.search(input.value); on = 0; hits.hidden = !input.value.trim(); fill(hits, res.length ? res.map((r, i) => h('button', { class: i ? '' : 'on', onclick: () => { if (r.stay) { r.go(); return; } done(); r.go(); } }, h('b', null, h('bdi', null, r.t)), h('span', null, r.s))) : h('p', null, L('لا توجد نتيجة. جرّب اسمًا أقصر أو بالإنجليزية.', 'Nothing found. Try a shorter name, or its Arabic one.'))); };
    input.addEventListener('focus', () => { document.body.classList.add('finding'); draw(); });
    input.addEventListener('input', draw);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); done(); }
      if (e.key === 'Enter' && res[on]) { const r = res[on]; if (!r.stay) done(); r.go(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : res.length - 1)) % (res.length || 1); [...hits.children].forEach((c, i) => c.classList.toggle('on', i === on)); hits.children[on]?.scrollIntoView({ block: 'nearest' }); }
    });
    this.find = find; this.doneFind = done;
    const to: Lang = lang === 'ar' ? 'en' : 'ar', word = h('button.icon.word', { id: 'lang', lang: to, 'aria-label': L('English', 'العربية'), title: L('English', 'العربية'), onclick: () => this.speak(to) }, L('EN', 'ع'));
    const menu = h('button.icon.menu.only-phone', { 'aria-label': L('القائمة', 'Menu'), onclick: () => (a.panel === 'menu' ? a.close() : a.open('menu')) }, icon('menu'));
    fill($('#top'), h('button.brand', { onclick: () => a.home(), title: L('عودة إلى البداية', 'Back to the start'), 'aria-label': L('أوريفو', 'Orivo') }, svg('svg', { viewBox: '0 -752 2603 776', style: 'height:.776em', 'aria-hidden': 'true' }, svg('use', { href: '#w-en' }))), nav, find, word, menu);
  }
  /** searches once more for what is in the box */ private again = () => {};
  private search(q: string): { t: string; s: string; go: () => void; stay?: boolean }[] {
    const f = fold(q), a = this.app, st = a.store; if (!f) return [];
    const spot = q.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,،; ]\s*(-?\d{1,3}(?:\.\d+)?)$/), at = spot && { lat: +spot[1], lon: +spot[2] };
    if (at && Math.abs(at.lat) <= 85 && Math.abs(at.lon) <= 180) return [{ t: `${at.lat}, ${at.lon}`, s: L('إحداثيات', 'Coordinates'), go: () => a.select({ t: 'spot', ...at }, false, true) }];
    const stamp = `${!!st.fac}${!!st.crew}${!!st.held}${a.atlas.searchPlaces.length}`;
    if (!this.index || this.idxAt !== stamp) {
      const x: NonNullable<typeof this.index> = [], P = st.pipes, add = (t: string, s: string | [string, number, number], alt: string, w: number, go: () => void) => t && x.push({ t, s, f: fold(`${t} ${alt}`), w, go });
      for (const c of st.geo.countries) add(nm(c), L('بلد', 'Country'), `${c.ar} ${c.en}`, 60, () => a.select({ t: 'country', id: c.a3 }, false, true));
      for (const i of st.content.iraq.items) add(nm(i), L('ملف العراق', 'Iraq file'), `${i.ar} ${i.en ?? ''}`, 50, () => a.select({ t: 'iraq', id: i.id }, false, true));
      for (const c of new Set([...st.content.comp.list.map((c) => st.company(c.id)!), ...(st.crew?.firms.values() ?? [])])) add(nm(c), L('شركة', 'Company'), `${c.ar} ${c.en} ${c.ab ?? ''}`, 40, () => a.select({ t: 'company', id: c.id }, false, true));
      for (const [t, k, alt] of [[L('شركات الأنابيب في العراق', 'Pipeline companies in Iraq'), 'build', 'شركات الأنابيب pipeline companies contractors'], [L('من صنع أنابيب العراق', 'Who made Iraq’s pipes'), 'make', 'مصانع معامل صناعة الأنابيب pipe mills makers'], [L('صيانة أنابيب العراق', 'Maintenance of Iraq’s pipelines'), 'care', 'تشغيل تصليح maintenance operators'], [L('فحص أنابيب العراق', 'Inspection of Iraq’s pipelines'), 'check', 'inspection pigging']]) add(t, L('ملف العراق', 'Iraq file'), alt, 52, () => a.open('work:' + k));
      for (const [t, p, alt] of [[L('قائمة كل الخطوط', 'List of all lines'), 'lines', 'الأطول الأعرض ترتيب longest widest table'], [L('الطبقات', 'Layers'), 'layers', 'إظهار إخفاء show hide layers'], [L('مقارنة بلدين', 'Compare two countries'), 'compare', 'compare'], [L('المصادر', 'Sources'), 'about', 'sources licences']]) add(t, L('صفحة', 'Page'), alt, 30, () => a.open(p));
      for (const [ar, en, lon, lat] of st.geo.places) add(nm({ ar, en }), L('مدينة', 'City'), `${ar} ${en}`, 45, () => { a.close(); a.scene.cam.flyTo({ lon, lat, range: 120, tilt: 0.8 }); });
      for (const [t, k, alt] of [[L('خزانات النفط في العراق', 'Oil tanks in Iraq'), 'tank', 'خزانات مستودعات tank farms depots storage'], [L('الحقول الأرضية في العراق', 'Oil reservoirs in Iraq'), 'pool', 'المكامن مكامن الحقول التكوينات reservoirs formations fields']]) add(t, L('ملف العراق', 'Iraq file'), alt, 52, () => a.open('ground:' + k));
      if (st.held && st.holds('IRQ')) for (const t of ['tank', 'pool'] as const) for (const x of st.held.list(t)) add(nm(x), t === 'tank' ? L('خزانات', 'Tanks') : L('حقل', 'Reservoir'), `${x.ar} ${x.en}`, 38, () => a.select({ t, id: x.id }, false, true));
      const seen = new Set<string>();
      for (const k in P.n) { const i = +k, t = st.name(i), id = t + P.c[i][0]; if (seen.has(id)) continue; seen.add(id); add(t, `${subOf(P.s[i])} · ${st.land(st.countries(i)[0] ?? '')}`, st.alt(i) ?? '', Math.min(30, 6 + P.km[i] / 60), () => a.select({ t: 'pipe', i }, false, true)); }
      if (st.fac) st.fac.n.forEach((t, i) => st.fac!.k[i] !== '-' && add(st.site(i), /^محطة/.test(t) && FKIND[+st.fac!.k[i]] === 'field' ? L('محطة', 'Station') : kindOf(st.fac!.k[i]), st.siteAlt(i) ?? '', 14 + Math.min(20, (st.fac!.p[i] ?? 0) / 10) + (FKIND[+st.fac!.k[i]] === 'refinery' ? 8 : 0), () => a.select({ t: 'fac', i }, false, true)));
      const PK = lang === 'ar' ? ['مدينة', 'بلدة', 'قرية', 'حي', 'حي', 'حي', 'مسطح مائي', 'منطقة', 'جبال', 'وادٍ', 'جزيرة', 'قمة'] : ['City', 'Town', 'Village', 'Quarter', 'Quarter', 'Quarter', 'Water', 'Region', 'Mountains', 'Valley', 'Island', 'Peak'];
      for (const p of a.atlas.searchPlaces) add(p.t, [PK[p.kind] ?? L('مكان', 'Place'), p.lon, p.lat], p.alt ?? '', 12 - p.r * 0.5, () => { a.close(); a.scene.cam.flyTo({ lon: p.lon, lat: p.lat, range: p.kind === 0 ? 60 : p.kind < 6 ? 22 : 90, tilt: 0.85 }); });
      this.index = x; this.idxAt = stamp;
    }
    const w = f.split(' '), out: { r: any; k: number }[] = [];
    for (const r of this.index) { if (!w.every((p) => r.f.includes(p))) continue; const at = r.f.indexOf(f); out.push({ r, k: r.w + (at === 0 ? 40 : at > 0 && r.f[at - 1] === ' ' ? 22 : 0) + (r.f === f || r.f.startsWith(f + ' ') ? 25 : 0) - r.f.length * 0.08 }); }
    // places that share a name are told apart by the nearest city, and only three of them are listed
    const seen = new Map<string, number>(), list: { t: string; s: string; go: () => void; stay?: boolean }[] = [];
    for (const { r } of out.sort((x, y) => y.k - x.k)) {
      let s = r.s;
      if (typeof s !== 'string') {
        const n = (seen.get(r.t) ?? 0) + 1; seen.set(r.t, n); if (n > 3) continue;
        let best = '', d = 160; for (const [ar, en, lon, lat] of st.geo.places) { const k = distKm(s[1], s[2], lon, lat); if (k < d) { d = k; best = nm({ ar, en }); } }
        s = best && best !== r.t ? L(`${s[0]} قرب ${best}`, `${s[0]} near ${best}`) : s[0];
      }
      if (list.push({ t: r.t, s, go: r.go }) === 10) break;
    }
    if (list.length < 10 && st.region.id !== 'all') list.push({ t: L(`ابحث عن «${q.trim()}» في كل الدول`, `Look for “${q.trim()}” in all countries`), s: L('يحمّل خطوط العالم كله', 'Loads the lines of the whole world'), stay: true, go: () => { a.setRegion('all', false).then(async (ok) => { if (!ok) return; await st.loadFac(); this.again(); }); } });
    return list;
  }

  // ---- the lens column
  private lens() {
    const a = this.app, st = a.store, el = $('#lens'), T = a.totals(), c = a.place, g = st.geo, cn = c ? nm(c) : '', by = a.look.colorBy;
    const scope = c && a.country && a.lens !== 'exports' && h('button.scope', { onclick: () => a.setCountry(null), 'aria-label': L(`إلغاء تحديد ${cn}`, `Leave ${cn}`) }, cn, icon('close', 14));
    const out = a.lens !== 'net' && h('button.out', { onclick: () => a.setLens('net') }, icon('back', 15), L('الشبكة', 'Network'));
    const SUB = [L('نفط', 'Oil'), L('غاز', 'Gas'), L('مكثفات', 'Condensate')];
    const subs = () => h(a.lens === 'net' && by !== 'sub' ? 'div.legend.plain' : 'div.legend', null, SUB.map((n, i) => h('button', { 'aria-pressed': String(a.look.subs[i]), onclick: () => a.toggleSub(i), title: a.look.subs[i] ? L(`أخفِ خطوط ${n}`, `Hide ${n.toLowerCase()} lines`) : L(`أظهر خطوط ${n}`, `Show ${n.toLowerCase()} lines`) }, h('i', { style: { '--c': rgb(SUBC[i]) } }), h('span', null, n), h('em', null, `${big(T.sub[i])} ${L('كم', 'km')}`))));
    const top = (rows: { t: string; v: number; s: string; go?: () => void; c?: string }[]) => { const m = Math.max(...rows.map((r) => r.v), 1e-9); return h('div.rank.long', null, rows.map((r) => h('button', { onclick: r.go }, h('span', null, h('bdi', null, r.t)), h('em', null, r.s), h('i', { style: { '--v': `${(r.v / m) * 100}%`, '--c': r.c ?? '' } })))); };
    let k: Kid[] = [];
    if (a.lens === 'net' && !a.lined) {
      k = [
        h('h1', null, c ? L(`آبار وحقول ${cn}`, `Wells and fields of ${cn}`) : L('آبار النفط والغاز', 'Oil and gas wells')),
        h('p.fine.key', null, h('i'), L('حقل فيه نفط وغاز معًا', 'A field with both oil and gas')),
        h('p.fine.long', null, L('الآبار المفردة معروفة للشرق الأوسط وجواره فقط، والحقول للعالم كله. القوائم ناقصة بطبيعتها.', 'Single wells are known for the Middle East and its neighbours only, fields for the whole world. The lists are incomplete by nature.')),
      ];
    } else if (a.lens === 'net') {
      const life = [0, 1, 2, 3, 4].map(lifeOf);
      const keys: [string, RGB][] = by === 'life' ? life.map((t, i) => [t, LIFEC[i]]) : by === 'qual' ? [L('دقيق', 'Exact'), L('تقريبي', 'Approximate'), L('تخطيطي', 'Schematic')].map((t, i) => [t, QUALC[i]]) : by === 'year' ? [...YEARC.map((x, i): [string, RGB] => [i ? (i === 5 ? L('بعد 2015', 'After 2015') : `${YEARS[i]}–${YEARS[i + 1]}`) : L('قبل 1960', 'Before 1960'), x]), [L('غير معروفة', 'Not known'), NONE]]
        : by === 'dia' ? [...DIAC.map((x, i): [string, RGB] => [i === 4 ? L(`${DIAS[4]} عقدة فأكثر`, `${DIAS[4]}″ and wider`) : i ? L(`${DIAS[i]}–${DIAS[i + 1]} عقدة`, `${DIAS[i]}–${DIAS[i + 1]}″`) : L(`أقل من ${DIAS[1]} عقدة`, `Under ${DIAS[1]}″`), x]), [L('غير معلن', 'Not disclosed'), NONE]] : [];
      k = [
        h('h1', null, c ? L(`شبكة ${cn}`, `The network of ${cn}`) : L('شبكة النفط والغاز', 'The oil and gas network')),
        h('p.say', null, h('b', null, `${big(far(T.km))} ${unit()}`), c ? L(' من الخطوط. اضغط أي خط لتعرف قطره وطوله ومن يشغّله.', ' of lines. Touch any line to see its diameter, its length and who runs it.') : L(` من الخطوط في ${T.countries} دولة. اضغط أي خط لتعرف قطره وطوله ومن يشغّله.`, ` of lines in ${T.countries} countries. Touch any line to see its diameter, its length and who runs it.`)),
        subs(),
        h('div.chips.long', { role: 'group', 'aria-label': L('حالة الخط', 'Status of the line') }, life.map((t, i) => h('button', { 'aria-pressed': String(a.look.life[i]), onclick: () => a.toggleLife(i) }, t))),
        keys.length > 0 && h('div.keys', null, keys.map(([t, x]) => h('span', null, h('i', { style: { '--c': rgb(x) } }), t))),
        by === 'dia' && h('p.fine.long', null, L(`القطر معلن لـ${pct(this.sized())} من الأطوال. الخط الذي فيه عدة مقاسات يأخذ لون الأوسط منها.`, `The diameter is published for ${pct(this.sized())} of the length. A line with several sizes takes the colour of the middle one.`)),
      ];
    } else if (a.lens === 'flares') {
      const y = a.flareYear, v = c ? c.fl ?? [] : g.flareWorld, r = g.countries.filter((x) => x.fl?.[y] >= 0.05 && st.holds(x.a3)).sort((p, q) => q.fl[y] - p.fl[y]), iq = r.findIndex((x) => x.a3 === 'IRQ') + 1;
      k = [h('h1', null, c ? L(`مشاعل ${cn}`, `Gas flares of ${cn}`) : L('مشاعل لا تنطفئ', 'Flares that never go out')),
        h('p.say', null, h('b', null, L(`${n1(v[y] ?? 0)} مليار م³`, `${n1(v[y] ?? 0)} billion m³`)), L(` من الغاز أُحرقت في ${2015 + y}${c ? '' : ' حول العالم'}.`, ` of gas burned in ${2015 + y}${c ? '' : ' around the world'}.`), !c && r[0] && L(` أكثرها في ${nm(r[0])}، والعراق في المرتبة ${iq}.`, ` Most of it in ${nm(r[0])}; Iraq comes in at No. ${iq}.`)),
        yearBars(v.length ? v : [0], y, (i) => a.setFlareYear(i)), r.length > 1 && top(r.slice(0, 7).map((x) => ({ t: nm(x), v: x.fl[y], s: n1(x.fl[y]), go: () => a.select({ t: 'country', id: x.a3 }), c: '#ff9a4a' }))), h('p.fine.long', null, L('الارتفاع واللهب بقدر الكمية. تقديرات البنك الدولي من رصد الأقمار الصناعية.', 'Height and flame follow the amount. World Bank estimates from satellite sightings.'))];
    } else if (a.lens === 'exports') {
      const e = st.content.exports;
      k = [h('h1', null, L('إلى أين يذهب نفط البصرة', 'Where Basra’s oil goes')), h('p.say', null, h('b', null, L(`${big(e.total.bpd)} برميل`, `${big(e.total.bpd)} barrels`)), L(` غادرت العراق كل يوم في ${e.year}. أكبر سبع وجهات معروفة:`, ` left Iraq every day in ${e.year}. The seven largest known destinations:`)),
        top(e.dest.map((d, i) => ({ t: nm(d), v: d.bpd, s: big(d.bpd), go: () => a.select({ t: 'dest', i }) }))), h('p.fine.long', null, L('الأقواس تصل بين موانئ رمزية وليست مسارات ناقلات. بعض الأرقام تقريبية، وتجد مصدر كل رقم في بطاقته.', 'The arcs join symbolic ports and are not the routes of tankers. Some figures are approximate; each card names its source.'))];
    } else if (a.lens === 'time') {
      const known = st.pipes.y.reduce((s, y, i) => s + (y ? st.pipes.km[i] : 0), 0) / st.pipes.km.reduce((s, v) => s + v, 0);
      k = [h('h1', null, L('كيف نمت الشبكة', 'How the network grew')), h('div.year', null, h('button.round', { 'aria-label': a.playing ? L('أوقف', 'Pause') : L('شغّل', 'Play'), onclick: () => a.play() }, icon(a.playing ? 'pause' : 'play', 20)), h('b', { id: 'yr' }, a.year)),
        h('input', { type: 'range', min: 1930, max: 2026, value: String(a.year), id: 'yrs', 'aria-label': L('السنة', 'Year'), oninput: (e: Event) => { a.playing = false; a.setYear(+(e.target as HTMLInputElement).value); } }),
        h('p.say', { id: 'yrkm' }), subs(), h('p.fine.long', null, L(`سنة التشغيل معروفة لـ${pct(num(known * 100))} من الأطوال، والباقي لا يظهر هنا. الخطوط الأسمك هي الأحدث في سنتها.`, `The year is known for ${pct(num(known * 100))} of the length; the rest is not shown here. The thicker lines are the newest of their year.`))];
    } else if (a.lens === 'prod') {
      const list = h('div.long'), S = a.look.subs;
      st.prod().then((p) => { const v = (f: any) => (S[0] ? f[2] : 0) + (S[1] ? f[3] : 0), l = p.f.map((f, i) => ({ f, i })).filter((x) => (a.country ? x.f[4][0][2] === a.country : st.holds(x.f[4][0][2]))).sort((x, y) => v(y.f) - v(x.f)).slice(0, 8); fill(list, l.length ? top(l.map(({ f, i }) => ({ t: L(f[4][0][1] || f[4][0][0], f[4][0][0] || f[4][0][1]), v: v(f), s: big(v(f)), go: () => a.select({ t: 'prod', i }), c: rgb(SUBC[f[2] >= f[3] ? 0 : 1]) }))) : h('p.fine', null, L('لا توجد حقول منتجة مسجلة هنا.', 'No producing fields are recorded here.'))); });
      k = [h('h1', null, c ? L(`حقول ${cn}`, `The fields of ${cn}`) : L('من ينتج النفط والغاز', 'Who produces the oil and gas')), h('p.say', null, L('كل عمود حقل، وارتفاعه بقدر إنتاجه اليومي. الغاز محسوب بما يعادله من البراميل.', 'Each column is a field, as tall as its daily output. Gas is counted as the barrels it equals.')),
        h('div.legend', null, SUB.slice(0, 2).map((n, i) => h('button', { 'aria-pressed': String(S[i]), onclick: () => a.toggleSub(i) }, h('i', { style: { '--c': rgb(SUBC[i]) } }), h('span', null, n), h('em', null, c ? (i ? L(`${n1(c.pg / 1000)} مليار م³/سنة`, `${n1(c.pg / 1000)} billion m³/year`) : bpd(c.po)) : '')))), list, h('p.fine.long', null, L('أكبر الحقول أولًا، حسب آخر سنة معلنة لدى Global Energy Monitor.', 'Largest fields first, by the last year published by Global Energy Monitor.'))];
    } else {
      const P = st.pipes, ci = a.country ? P.cc.indexOf(a.country) : -1, l: number[] = [];
      for (let i = 0; i < P.km.length && l.length < 400; i++) if ((P.l[i] === '1' || P.l[i] === '2') && a.look.subs[+P.s[i]] && (ci < 0 || P.c[i].includes(ci))) l.push(i);
      l.sort((x, y) => P.km[y] - P.km[x]);
      k = [h('h1', null, L('خطوط لم تُفتح بعد', 'Lines still to open')), h('p.say', null, h('b', null, kms(T.life[1])), L(' قيد الإنشاء و', ' under construction and '), h('b', null, kms(T.life[2])), L(` مقترحة${c ? ' في ' + cn : ' حول العالم'}. المقترح قد لا يُبنى أبدًا.`, ` proposed${c ? ' in ' + cn : ' around the world'}. What is proposed may never be built.`)), subs(), h('div.list.long', { style: { 'margin-top': '10px' } }, l.slice(0, 8).map((i) => pipeRow(a, i, a.country)))];
    }
    const y = el.scrollTop;
    fill(el, out, scope, k, h('button.more', { onclick: () => a.open('lens') }, L('تفاصيل وخيارات', 'Details and options')));
    el.scrollTop = el.dataset.l === a.lens ? y : 0; el.dataset.l = a.lens;
    if (a.lens === 'time') this.yearNow();
    this.fuel(); this.layout();
  }
  /** the region, oil and gas each with a small switch, and what the colours of the lines stand for, at the foot of the map where the thumb is */
  private fuel() {
    const a = this.app, r = REGIONS[a.coming ?? a.store.region.id]; let el = document.querySelector<HTMLElement>('#fuel');
    if (!el) $('#dock').before((el = h('div', { id: 'fuel', role: 'group' }))); el.setAttribute('aria-label', L('ما يظهر على الخريطة', 'What the map shows'));
    fill(el, h('button.region', { 'aria-haspopup': 'dialog', 'aria-expanded': String(a.pop === 'region'), 'aria-busy': String(!!a.coming), title: L('اختر الدول', 'Choose the countries'), onclick: () => a.setPop(a.pop === 'region' ? null : 'region') }, icon('globe', 17), nm(r)),
      a.lens === 'net' && [L('نفط', 'Oil'), L('غاز', 'Gas')].map((t, i) => { const on = a.look.subs[i], s = on ? L(`أخفِ ال${t}`, `Hide ${t.toLowerCase()}`) : L(`أظهر ال${t}`, `Show ${t.toLowerCase()}`); return h('button', { 'data-k': ['oil', 'gas'][i], 'aria-pressed': String(on), title: s, style: { '--c': rgb(SUBC[i]) }, onclick: () => a.toggleFuel(!!i) }, h('i'), t); }),
      a.lens === 'net' && colorPick(a));
  }
  /** which part of the world is on the map: Iraq, the Gulf, Europe or everything */
  private regions() {
    const a = this.app, now = a.coming ?? a.store.region.id;
    return h('div.regions', null, (Object.keys(REGIONS) as RegionId[]).map((id) => h('button', { 'data-r': id, 'aria-pressed': String(id === now), onclick: () => a.setRegion(id).then((ok) => ok && a.pop === 'region' && a.setPop(null)) }, h('span', null, nm(REGIONS[id]), a.coming === id ? h('small', null, L('يُحمَّل…', 'Loading…')) : REGIONS[id].note && h('small', null, L(...(REGIONS[id].note as [string, string])))))));
  }
  /** the share of the lines on show whose diameter is published */
  private sized() { const a = this.app, P = a.store.pipes, c = a.country; let n = 0, all = 0; for (let i = 0; i < P.km.length; i++) if (a.look.subs[+P.s[i]] && a.look.life[+P.l[i]]) { const v = a.store.inside(i, c); all += v; if (P.din[i] || P.dmm[i]) n += v; } return Math.round((n / (all || 1)) * 100); }
  private yearNow() {
    const a = this.app, y = document.querySelector('#yr'); if (!y) return;
    y.textContent = String(a.year); const s = $<HTMLInputElement>('#yrs'); s.value = String(a.year); s.style.setProperty('--track', `linear-gradient(to ${L('left', 'right')},var(--gyp) ${((a.year - 1930) / 96) * 100}%,#ffffff40 0)`);
    const P = a.store.pipes;
    const sub = [0, 0, 0]; for (let i = 0; i < P.km.length; i++) if (P.y[i] && P.y[i] <= a.year && P.l[i] !== '2' && a.look.life[+P.l[i]]) sub[+P.s[i]] += a.store.inside(i, a.country);
    document.querySelectorAll('#lens .legend em').forEach((e, i) => { e.textContent = `${big(sub[i])} ${L('كم', 'km')}`; });
    fill($('#yrkm'), h('b', null, kms(sub.reduce((s, v, i) => s + (a.look.subs[i] ? v : 0), 0))), L(' من الخطوط المعروفة السنة.', ' of lines whose year is known.'));
  }

  // ---- dock
  private sun!: HTMLInputElement; private sunT!: HTMLElement;
  private dock() {
    const a = this.app;
    this.sun = h('input', { type: 'range', min: 0, max: 24, step: 0.1, 'aria-label': L('ساعة النهار في مركز الخريطة', 'Time of day at the centre of the map'), oninput: () => { a.setHour(+this.sun.value); this.sunNow(); } });
    this.sunT = h('b');
    fill($('#dock'), h('div.lenses', { role: 'group', 'aria-label': L('العدسات', 'Lenses') }, LENSES.map((l) => h('button', { 'data-l': l.id, onclick: (e: Event) => this.pickLens(l.id, e.timeStamp) }, icon(l.id, 19), nm(l)))), h('div.sun', null, h('label', null, L('الشمس', 'Sun'), this.sunT), this.sun));
    this.dockState(); this.sun.value = String(a.scene.hour); this.sunNow();
  }
  /** pressing the open lens again leaves it; the second half of a double click does not */
  private lensAt = 0;
  private pickLens(l: LensId, t: number) { const a = this.app, again = a.lens === l; if (again && t - this.lensAt < 600) return; this.lensAt = t; if (l === 'net') a.setShow({ lines: true }); a.setLens(again ? 'net' : l); }
  private sunNow() {
    const v = +this.sun.value % 24, H = Math.floor(v), M = Math.floor((v - H) * 6) * 10, day = v > 6 && v < 18;
    this.sunT.textContent = `${String(H).padStart(2, '0')}:${String(M).padStart(2, '0')}`;
    this.sun.setAttribute('aria-valuetext', this.sunT.textContent);
    this.sun.style.setProperty('--thumb', day ? (v > 8 && v < 16 ? '#fff3cf' : '#ffc46b') : '#cfd9f2'); this.sun.style.setProperty('--halo', day ? '#ffcf7a' : '#8fa8e055');
  }
  private dockState() { document.querySelectorAll('#dock [data-l]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.l === this.app.lens && this.app.lined))); }

  private tools() {
    const a = this.app, cam = a.scene.cam, b = (n: string, t: string, f: (e: Event) => void, id?: string, cls = '') => h('button', { 'aria-label': t, title: t, onclick: f, id, class: cls || null }, icon(n));
    const N = L('الشمال إلى الأعلى', 'North up'), north = h('button.north', { 'aria-label': N, title: N, onclick: () => cam.flyTo({ heading: 0 }) }), nd = icon('fly');
    nd.querySelector('path')!.setAttribute('d', 'M12 3l4 9H8zM12 21l-4-9h8z'); nd.querySelector('path')!.setAttribute('fill', 'none'); north.append(nd); this.compass = nd as unknown as HTMLElement;
    fill($('#tools'), b('eye', L('إظهار وإخفاء', 'Show and hide'), () => a.setPop(a.pop === 'show' ? null : 'show'), 'eye'), b('dark', L('خريطة سوداء', 'Black map'), () => this.dark(!a.look.dark), 'dark'),
      b('ruler', L('قِس المسافة', 'Measure a distance'), () => a.measure(a.ruler ? null : []), 'measure'), b('me', L('موقعي', 'Where I am'), () => this.me(), 'me'), b('tour', L('جولة سريعة', 'Quick tour'), () => this.tour(), 'tour', 'wide'),
      b('tilt', L('إمالة المشهد', 'Tilt the view'), () => cam.flyTo({ tilt: cam.tilt > 0.5 ? 0 : 1.05 }), 'tilt', 'wide'), document.fullscreenEnabled && b('full', L('ملء الشاشة', 'Full screen'), () => this.full(), 'full', 'wide'), north,
      h('div.zoom', null, b('plus', L('تقريب', 'Zoom in'), () => cam.zoomBy(0.5)), b('minus', L('إبعاد', 'Zoom out'), () => cam.zoomBy(2))));
  }
  private full() { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); }
  /** where the person stands. The answer stays in the page */
  private me() {
    const no = (t: string) => this.toast(t); if (!navigator.geolocation) return no(L('هذا المتصفح لا يعرف الموقع.', 'This browser cannot tell where you are.'));
    no(L('أبحث عن موقعك…', 'Looking for you…'));
    navigator.geolocation.getCurrentPosition((p) => { $('#toast').classList.remove('on'); this.app.select({ t: 'spot', lon: p.coords.longitude, lat: p.coords.latitude, me: 1 }); }, (e) => no(e.code === 1 ? L('لم تسمح للصفحة بمعرفة موقعك.', 'The page is not allowed to know where you are.') : L('تعذّر تحديد موقعك الآن.', 'Your position could not be found just now.')), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }
  private rulerNow() { const a = this.app; document.querySelector('#measure')?.setAttribute('aria-pressed', String(!!a.ruler)); if (a.ruler && a.phone() && (a.sel || a.panel)) a.close(); this.layout(); }
  /** the small window with everything that can be shown or hidden */
  private pop() {
    const a = this.app, t = packShow(a.show);
    const eye = document.querySelector('#eye'), some = a.kinds.some((v, i) => !v && a.show.kinds[i] !== a.kinds[i]) ? false : t !== packShow(START) && t !== packShow({ ...FULL, wells: a.show.wells }); eye?.setAttribute('aria-pressed', String(a.pop === 'show')); document.querySelector('#fuel .region')?.setAttribute('aria-expanded', String(a.pop === 'region')); eye?.classList.toggle('some', some || !!a.about);
    let el = document.querySelector<HTMLElement>('#pop'); if (!a.pop) { el?.remove(); return; }
    const reg = a.pop === 'region', T = reg ? L('أي دول تريد؟', 'Which countries?') : L('ما الذي يظهر على الخريطة', 'What the map shows');
    if (el && el.dataset.p !== a.pop) { el.remove(); el = null; }
    if (!el) { el = h('section', { id: 'pop', role: 'dialog' }); el.dataset.p = a.pop; document.body.append(el); } el.setAttribute('aria-label', T);
    const y = el.lastElementChild?.scrollTop ?? 0; fill(el, h('header', null, h('h2', null, T), h('button.x', { 'aria-label': L('إغلاق', 'Close'), onclick: () => a.setPop(null) }, icon('close'))), h('div.in', null, reg ? this.regions() : [showGrid(a), a.lens === 'net' && colorPick(a)])); el.lastElementChild!.scrollTop = y;
  }
  /** the choice is kept on this device */
  dark(on: boolean) { this.app.setDark(on); keepDark(on); }
  private darkNow() {
    const on = this.app.look.dark; document.documentElement.classList.toggle('dark', on); document.querySelector('#dark')?.setAttribute('aria-pressed', String(on));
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
    document.querySelectorAll('#top [data-p]').forEach((b) => b.setAttribute('aria-pressed', String(((p) => (p.startsWith('ground:') ? groundOf(a.panel) === p.slice(7) : a.panel?.split(':')[0] === p))((b as HTMLElement).dataset.p!))));
    if (!open) { el.hidden = true; el.classList.remove('tall'); this.layout(); return; }
    let c: Card;
    try { c = a.sel ? await cardFor(a, a.sel) : a.panel === 'menu' ? this.menu() : a.panel === 'lens' ? this.lensSheet() : await panelFor(a, a.panel!); }
    catch (e) { console.error(e); c = { kind: L('خطأ', 'Error'), title: L('تعذّر تحميل التفاصيل', 'The details could not be loaded'), body: [h('p', null, L('تحقق من الاتصال ثم أعد فتح البطاقة.', 'Check the connection and open the card again.'))] }; }
    if (n !== this.seq) return;
    const y = keep ? el.querySelector('#body')?.scrollTop ?? 0 : 0, was = el.hidden, sel = a.sel;
    const acts = sel ? [...(c.acts ?? []), h('button', { onclick: () => this.save(c.title) }, icon('save', 18), L('حفظ', 'Save')), h('button', { onclick: () => this.share(c.title) }, icon('share', 18), L('مشاركة', 'Share'))] : c.acts ?? [];
    fill(el, h('header', null, h('div.kind', { style: { '--c': c.color ?? '' } }, c.color && h('i'), h('span', null, c.kind)), h('h2', { tabindex: -1 }, h('bdi', null, c.title)), c.en && h('span.en', null, h('bdi', null, c.en)), h('button.x', { 'aria-label': L('إغلاق', 'Close'), onclick: () => a.close() }, icon('close'))), h('div', { id: 'body' }, acts.some(Boolean) && h('div.acts', null, acts), c.body));
    el.hidden = false; c.mount?.(el);
    if (was) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
    el.querySelector('#body')!.scrollTop = y;
    if (!keep) (el.querySelector('h2') as HTMLElement).focus({ preventScroll: true });
    this.grab(el); this.layout(); this.flightBtn();
  }
  /** on phones the sheet follows the finger: up for the whole card, down to close */
  private grab(el: HTMLElement) {
    const hd = el.querySelector('header')!; let y0 = 0, on = false;
    hd.addEventListener('pointerdown', (e) => { if (!this.app.phone() || this.app.side() || (e.target as Element).closest('button')) return; on = true; y0 = e.clientY; hd.setPointerCapture(e.pointerId); });
    hd.addEventListener('pointermove', (e) => { if (on) el.style.transform = `translateY(${Math.max(-30, e.clientY - y0)}px)`; });
    const end = (e: PointerEvent) => { if (!on) return; on = false; el.style.transform = ''; const d = e.clientY - y0; if (d < -30) el.classList.add('tall'); else if (d > 90) el.classList.contains('tall') ? el.classList.remove('tall') : this.app.close(); else if (Math.abs(d) < 6) el.classList.toggle('tall'); setTimeout(() => this.layout(), 420); };
    hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
  }
  private menu(): Card {
    const a = this.app, cam = a.scene.cam, dark = a.look.dark, it = (p: string, i: string, t: string, s: string, f?: () => void) => h('button', { onclick: f ? () => { a.close(); f(); } : () => a.open(p) }, icon(i), h('span', null, t, h('small', null, s)), h('em')), part = (t: string, ...k: Kid[]) => [h('h3', null, t), h('div.list', null, k)];
    return { kind: L('القائمة', 'Menu'), title: L('استكشف', 'Explore'), body: [
      h('div.list', null, it('iraq', 'iraq', L('ملف العراق', 'Iraq file'), L('الاحتياطي والحقول وخطوط التصدير', 'Reserves, fields and export lines')), it('ground:tank', 'tank', L('خزانات النفط', 'Oil tanks'), L('من بناها ومتى، وكم تسع', 'Who built them, when, and how much they hold')), it('ground:pool', 'pool', L('الحقول الأرضية', 'Reservoirs'), L('من اكتشفها ومتى، وعمق صخورها', 'Who found them, when, and how deep the rocks lie')), it('work', 'pipe', L('شركات الأنابيب في العراق', 'Pipeline companies in Iraq'), L('من صنعها ومدّها ويصونها', 'Who made, laid and maintains them')), it('lines', 'rows', L('قائمة الخطوط', 'List of lines'), L('الأطول والأعرض والأحدث، وجدول للتنزيل', 'Longest, widest, newest, and a table to download')), it('companies', 'building', L('الشركات', 'Companies'), L('من يملك ويشغّل', 'Who owns and runs what')), it('compare', 'compare', L('مقارنة', 'Compare'), L('بلدان وجهًا لوجه', 'Two countries, face to face'))),
      part(L('الخريطة', 'The map'), it('', 'globe', L('الدول', 'Countries'), L('العراق أو الخليج أو أوربا أو الكل', 'Iraq, the Gulf, Europe or all'), () => a.setPop('region')), it('', 'eye', L('إظهار وإخفاء', 'Show and hide'), L('المصافي والحقول والآبار والأسماء', 'Refineries, fields, wells, names'), () => a.setPop('show')), it('', 'dark', dark ? L('خريطة الأرض', 'Map of the earth') : L('خريطة سوداء', 'Black map'), dark ? L('التضاريس وضوء الشمس', 'Terrain and sunlight') : L('الخطوط أوضح، وبيانات أقل', 'Clearer lines, less data'), () => this.dark(!dark)), it('lens', 'net', L('حالة الخطوط وألوانها', 'Status and colours of the lines'), L('عامل ومقترح ومتوقف، ولوّن حسب القطر', 'Working, planned, idle; colour by diameter')), it('layers', 'layers', L('الطبقات', 'Layers'), L('كهرباء ومياه وموانئ وطرق', 'Power, water, ports and roads')), it('', 'tilt', L('إمالة المشهد', 'Tilt the view'), L('من فوق أو من جانب', 'From above or from the side'), () => cam.flyTo({ tilt: cam.tilt > 0.5 ? 0 : 1.05 })), document.fullscreenEnabled && it('', 'full', L('ملء الشاشة', 'Full screen'), L('الخريطة وحدها', 'Nothing but the map'), () => this.full())),
      part(L('أدوات', 'Tools'), it('', 'ruler', L('قِس المسافة', 'Measure a distance'), L('بين أي نقطتين أو أكثر', 'Between any two points or more'), () => a.measure([])), it('', 'me', L('موقعي', 'Where I am'), L('وأقرب أنبوب إليك', 'And the pipeline nearest to you'), () => this.me()), it('', 'tour', L('جولة سريعة', 'Quick tour'), L('ست محطات في دقيقة', 'Six stops in a minute'), () => this.tour()), it('poster', 'poster', L('ملصق', 'Poster'), L('صورة جاهزة للنشر', 'A picture ready to post')), it('saved', 'save', L('محفوظاتك', 'Your saved places'), L('على هذا الجهاز فقط', 'On this device only')), it('', 'ruler', miles ? L('كيلومتر', 'Kilometres') : L('ميل', 'Miles'), miles ? L('اعرض المسافات بالكيلومتر', 'Show distances in kilometres') : L('اعرض المسافات بالميل', 'Show distances in miles'), () => this.measureIn(!miles)), it('', 'globe', L('English', 'العربية'), L('The whole atlas in English', 'الأطلس كله بالعربية'), () => this.speak(L('en', 'ar') as Lang)), it('about', 'info', L('الأرقام والمصادر', 'Figures and sources'), L('من أين جاءت البيانات', 'Where the data comes from')))] };
  }
  /** the parts of the lens column that do not fit above the map on a phone */
  private lensSheet(): Card {
    const box = h('div'), src = $('#lens');
    const pull = () => { const kids = [...src.querySelectorAll('.long')]; if (kids.length) box.replaceChildren(...kids.map((k) => { k.classList.remove('long'); return k; })); };
    queueMicrotask(pull);
    return { kind: nm(LENSES.find((l) => l.id === this.app.lens)!), title: src.querySelector('h1')?.textContent ?? '', body: [box], mount: () => setTimeout(pull, 30) };
  }
  private save(t: string) { const l = savedList(), x = this.app.hash(); if (l.some((s) => s.t === t)) { this.toast(L('محفوظ من قبل', 'Already saved')); return; } this.toast(setSaved([{ t, h: x }, ...l]) ? L('حُفظ. تجده في «محفوظاتك»', 'Saved. It is in “Your saved places”') : L('المتصفح يمنع الحفظ هنا', 'The browser does not allow saving here')); }
  private async share(t: string) {
    const url = SHARE_BASE() + this.app.hash();
    if (navigator.share && this.app.phone()) { try { await navigator.share({ title: t, url }); return; } catch (e: any) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); this.toast(L('نُسخ الرابط', 'Link copied')); } catch { prompt(L('انسخ الرابط:', 'Copy the link:'), url); }
  }
  toast(t: string) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this.toastT); this.toastT = window.setTimeout(() => e.classList.remove('on'), 2600); }

  // ---- flight and tour
  private flightBtn() { const b = document.querySelector('#sheet .acts .main'), f = this.app.flight; if (b && this.app.sel?.t === 'pipe') fill(b, icon(f && !f.paused ? 'pause' : 'fly', 18), !f ? L('حلّق فوق الخط', 'Fly along it') : f.paused ? (f.s >= f.path.km ? L('أعد التحليق', 'Fly again') : L('أكمل التحليق', 'Fly on')) : L('أوقف التحليق', 'Stop flying')); }
  private story() {
    document.querySelector('.story')?.remove(); document.body.classList.toggle('touring', !!this.app.tour);
    const t = this.app.tour; if (!t) { this.layout(); return; }
    const S = this.stops(), s = S[t.i];
    document.body.append(h('section.story', { 'aria-live': 'polite' }, h('h2', null, s.t), h('p', null, s.p), h('div.go', null, h('button.x', { 'aria-label': L('السابق', 'Previous'), onclick: () => this.goStop(Math.max(0, t.i - 1)) }, icon('back')), h('button.x', { 'aria-label': L('التالي', 'Next'), onclick: () => (t.i < S.length - 1 ? this.goStop(t.i + 1) : this.app.stopTour()), style: { transform: 'scaleX(-1)' } }, icon('back')), h('button.x', { 'aria-label': L('أنهِ الجولة', 'End the tour'), onclick: () => this.app.stopTour(true) }, icon('close'))), h('div.line', null, h('i', { style: { '--v': `${((t.i + 1) / S.length) * 100}%` } }))));
    this.layout();
  }
  private stops() {
    const a = this.app, cam = a.scene.cam, c = a.store.country.get('IRQ')!, small = a.phone() ? 1.3 : 1, e = a.store.content.exports;
    return [
      { t: L('البصرة، حيث يبدأ كل شيء', 'Basra, where it all begins'), p: L('من هنا يخرج معظم نفط العراق عبر أنابيب بحرية إلى موانئ عائمة في الخليج.', 'Most of Iraq’s oil leaves from here, through pipes under the sea to floating ports in the Gulf.'), go: () => { a.setLens('net', false); a.scene.setHour(16.6); cam.flyTo({ lon: 47.95, lat: 30.1, range: 330 * small, tilt: 1, heading: 0.35 }); } },
      { t: L('خط كركوك – جيهان', 'The Kirkuk–Ceyhan line'), p: L('970 كم من حقول كركوك إلى البحر المتوسط، يعبر الجبال بين العراق وتركيا.', '970 km from the fields of Kirkuk to the Mediterranean, across the mountains between Iraq and Türkiye.'), go: () => { a.setLens('net', false); cam.flyTo({ lon: 41.2, lat: 36.7, range: 900 * small, tilt: 1, heading: -0.9 }); } },
      { t: L('ليل الجنوب لا يظلم', 'The south has no dark night'), p: L(`أحرق العراق ${n1(c.fl[10])} مليار متر مكعب من الغاز في 2025. كل شعلة هنا موقع رصدته الأقمار الصناعية.`, `Iraq burned ${n1(c.fl[10])} billion cubic metres of gas in 2025. Every flame here is a site seen by satellites.`), go: () => { a.flareYear = 10; a.setLens('flares', false); a.scene.setHour(22); cam.flyTo({ lon: 47.4, lat: 30.7, range: 420 * small, tilt: 1.05, heading: 0.2 }); } },
      { t: L('عمالقة الإنتاج', 'Giants of production'), p: L('أعلى الأعمدة في الخليج: الغوار نفطًا، وبارس الجنوبي وحقل الشمال غازًا.', 'The tallest columns stand in the Gulf: Ghawar for oil, South Pars and the North Field for gas.'), go: () => { a.setLens('prod', false); a.scene.setHour(17); cam.flyTo({ lon: 50.3, lat: 26.6, range: 1900 * small, tilt: 1.05, heading: 0.3 }); } },
      { t: L('إلى الصين والهند', 'To China and India'), p: L(`${big(e.total.bpd)} برميل في اليوم غادرت العراق في ${e.year}، وأكثر من نصفها ذهب إلى بلدين.`, `${big(e.total.bpd)} barrels a day left Iraq in ${e.year}, and more than half went to two countries.`), go: () => { a.setLens('exports', false); a.scene.setHour(15.5); cam.flyTo({ lon: 78, lat: 20, range: 10800 * small, tilt: 0.35, heading: 0 }); } },
      { t: L('جرّب بنفسك', 'Now you'), p: L('حرّك الشمس، واضغط أي خط، ثم حلّق على طوله.', 'Move the sun, touch any line, then fly along it.'), go: () => { a.setLens('net', false); a.scene.setHour(16.6); cam.flyTo(a.homeView); } },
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
        const s = a.atlas.at(x, y, false), st = a.store; map.classList.toggle('hot', !!s && s.t !== 'country' && !a.ruler); if (!s || s.t === 'country' || a.ruler) return;
        let t = '', u = '';
        if (s.t === 'pipe') { const z = sizeOf(st.pipes, s.i); t = st.name(s.i); u = [subOf(st.pipes.s[s.i]), lifeOf(st.pipes.l[s.i]), kms(st.long(s.i)), z && `${inchText(z)} (${z.od.length > 1 ? `${wide(z.od[0])} – ` : ''}${wide(z.od[z.od.length - 1])})`].filter(Boolean).join(' · '); }
        else if (s.t === 'fac') { const k = kindOf(st.fac!.k[s.i]); t = st.site(s.i) || k; u = t === k ? '' : k; }
        else if (s.t === 'flare') { t = L('مشعل غاز', 'Gas flare'); u = L(`${n1(st.flares!.v[a.flareYear * st.flares!.n + s.i])} مليون م³ في ${2015 + a.flareYear}`, `${n1(st.flares!.v[a.flareYear * st.flares!.n + s.i])} million m³ in ${2015 + a.flareYear}`); }
        else if (s.t === 'prod') { const f = a.atlas.prodList[s.i], x = f[4][0]; t = L(x[1] || x[0], x[0] || x[1]); u = L(`${big(f[2] + f[3])} مكافئ برميل/يوم`, `${big(f[2] + f[3])} barrels of oil equivalent/day`); }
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
    const a = this.app, cam = a.scene.cam, ph = a.phone(), side = a.side(), sheet = $('#sheet'), open = !sheet.hidden, W = innerWidth, H = innerHeight, to = lang === 'ar' ? 1 : -1;
    if (ph && !side) cam.offsetGoal = [0, open ? Math.min(0.55, sheet.offsetHeight / H * 0.95) : -0.06]; else cam.offsetGoal = [(open ? -a.sheetW() / W : a.tour ? 0 : -0.13) * to, a.tour ? 0.08 : 0.03];
    const r = (q: string) => { const e = document.querySelector(q); if (!e) return []; const b = e.getBoundingClientRect(); return b.width && getComputedStyle(e).visibility !== 'hidden' ? [[b.left, b.top, b.right, b.bottom]] : []; };
    a.scene.labels.blocked = [...r('#lens'), ...r('#dock'), ...r('#fuel'), ...r('#tools'), ...r('.story'), ...r('#ruler'), ...r('.find'), ...r('#credit'), ...(open ? r('#sheet') : []), [0, 0, W, ph ? 58 : 66]];
  }
}
