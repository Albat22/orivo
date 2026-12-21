import type { App } from '../app';
import { GROUPS, SECTIONS } from '../sections';
import type { Card } from './cards';
import { compRow, refs, rgb } from './cards';
import { SUBC, YEARC } from '../style';
import { workPanel } from './work';
import { tabOf } from '../work';
import { big, h, icon, link, ltr, n1, num, rich, type Kid, fold } from './dom';

export async function panelFor(app: App, p: string): Promise<Card> {
  const [k, a] = p.split(':'), st = app.store;
  if (k === 'layers') return layers(app);
  if (k === 'compare') return compare(app, a || 'IRQ');
  if (k === 'poster') return (await import('./poster')).poster(app);
  if (k === 'about') return about(app);
  if (k === 'saved') return saved(app);
  if (k === 'work') return workPanel(app, await st.work(), tabOf(p)!);
  if (k === 'companies') {
    const T = st.content.comp.types, box = h('div'), q = h('input', { type: 'search', placeholder: 'اسم الشركة', style: { width: '100%', background: 'var(--ink2)', border: '1px solid var(--line)', 'border-radius': '8px', padding: '9px 12px' }, 'aria-label': 'ابحث في الشركات' });
    const draw = () => { const s = fold(q.value); box.replaceChildren(...Object.keys(T).map((t) => { const l = st.content.comp.list.filter((c) => c.ty === t && (!s || fold(`${c.ar} ${c.en} ${c.ab ?? ''}`).includes(s))); return l.length ? h('section', null, h('h3', null, T[t].ar), h('div.list', null, l.map((c) => compRow(app, c)))) : ''; }).filter(Boolean) as Node[]); if (!box.childNodes.length) box.append(h('p', { style: { 'margin-top': '16px' } }, 'لا توجد شركة بهذا الاسم.')); };
    q.addEventListener('input', draw); draw();
    return { kind: 'دليل', title: `${st.content.comp.list.length} شركة في نفط وغاز المنطقة`, body: [q, box, h('p.fine', null, `روجعت المعلومات في ${st.content.comp.date}. الأسماء ملك أصحابها ولا يعني ذكرها أي شراكة.`)] };
  }
  // the Iraq file
  const I = st.content.iraq, c = st.country.get('IRQ')!, G: [string, string[]][] = [['خطوط التصدير والنقل', ['pipe', 'route', 'project']], ['الحقول', ['field']], ['الغاز', ['gas']], ['المصافي', ['refinery']]];
  return {
    kind: 'ملف', color: rgb(SUBC[0]), title: 'العراق: النفط والغاز', en: 'Iraq',
    acts: [h('button.main', { onclick: () => app.open('work') }, icon('pipe', 18), 'شركات الأنابيب')],
    body: [
      h('div.lead', null, h('div', null, h('b', null, num(c.km.oil)), 'كم خطوط نفط عاملة'), h('div', null, h('b', null, num(c.km.gas)), 'كم خطوط غاز عاملة'), h('div', null, h('b', null, n1(c.fl[10])), 'مليار م³ غاز محروق 2025')),
      h('dl', null, I.facts.map((f) => [h('dt', null, f.k), h('dd', null, rich(f.v), h('small', null, refs(f.s, I.src).flatMap((r, i) => (i ? ['، ', r] : [r]))))])),
      G.map(([t, ks]) => [h('h3', null, t), h('div.list', null, I.items.filter((i) => ks.includes(i.kind)).map((i) => h('button', { onclick: () => app.select({ t: 'iraq', id: i.id }) }, h('i', { style: { '--c': rgb(SUBC[i.kind === 'gas' ? 1 : 0]) } }), h('span', null, i.ar), h('em', null, i.p?.length ? `${i.p.length} مقطع` : ''))))]),
      h('h3', null, 'محطات في التاريخ'), h('dl', null, I.events.map(([d, t, s]) => [h('dt', null, ltr(d)), h('dd', null, t, h('small', null, refs(s, I.src).flatMap((r, i) => (i ? ['، ', r] : [r]))))])),
    ],
  };
}

function layers(app: App): Card {
  const sw = (t: string, on: boolean, f: () => void) => h('button.switch', { role: 'switch', 'aria-checked': String(on), onclick: f }, t);
  const out: Kid[] = [];
  for (const g in GROUPS) {
    out.push(h('h3', null, GROUPS[g]));
    if (g === 'oil') out.push(sw('الحقول والمصافي والمنشآت', app.fac, () => app.setFac(!app.fac)), sw('الآبار (تظهر عند الاقتراب)', app.wells, () => app.setWells(!app.wells)));
    for (const k in SECTIONS) { const s = SECTIONS[k]; if (s.group !== g) continue; const on = app.secs.has(k); out.push(sw(s.ar, on, () => app.toggleSec(k)), on && s.cls.length > 1 && h('div.sub', null, s.cls.map((c) => h('span', null, h('i', { style: { '--c': c.c } }), c.ar)))); }
  }
  return { kind: 'الطبقات', title: 'ماذا يظهر على الخريطة', body: [sw('خريطة سوداء، الخطوط فيها أوضح', app.look.dark, () => { app.setDark(!app.look.dark); keepDark(app.look.dark); }), h('p', { style: { 'margin-top': '14px' } }, 'طبقات الكهرباء والمياه والبحر والنقل تغطي العراق والخليج وجواره فقط.'), out] };
}

function compare(app: App, a: string): Card {
  const st = app.store, cs = st.geo.countries.filter((c) => c.km.oil || c.km.gas || c.po || c.pg).sort((x, y) => x.ar.localeCompare(y.ar, 'ar'));
  let A = a, B = a === 'SAU' ? 'IRQ' : 'SAU';
  const box = h('div'), pick = (v: string, f: (v: string) => void, l: string) => h('select', { 'aria-label': l, onchange: (e: Event) => { f((e.target as HTMLSelectElement).value); draw(); } }, cs.map((c) => h('option', { value: c.a3, selected: c.a3 === v }, c.ar)));
  const draw = () => {
    const x = st.country.get(A)!, y = st.country.get(B)!, r = (t: string, f: (c: typeof x) => number, u: (v: number) => string) => { const p = f(x) || 0, q = f(y) || 0, m = Math.max(p, q); return m ? h('div.pair', null, h('p', null, t), h('div', null, h('b', null, p ? u(p) : '—'), h('b', null, q ? u(q) : '—')), h('div', null, h('i', { style: { '--v': `${(p / m) * 100}%` } }), h('i', { style: { '--v': `${(q / m) * 100}%` } }))) : ''; };
    const last = 2015 + 10;
    box.replaceChildren(...([r('إنتاج النفط، برميل/يوم', (c) => c.po, big), r('إنتاج الغاز، مليار م³/سنة', (c) => c.pg / 1000, n1), r(`حرق الغاز ${last}، مليار م³`, (c) => c.fl?.[10], n1), r('خطوط نفط عاملة، كم', (c) => c.km.oil, num), r('خطوط غاز عاملة، كم', (c) => c.km.gas, num), r('خطوط متوقفة أو مستقبلية، كم', (c) => (c.km.oil_inactive ?? 0) + (c.km.gas_inactive ?? 0), num), r('غاز محروق لكل برميل نفط منتج، م³', (c) => (c.po > 1000 ? ((c.fl?.[10] ?? 0) * 1e9) / (c.po * 365) : 0), n1), r('تصدير الغاز المسال، مليون طن/سنة', (c) => c.lng?.export ?? 0, n1)].filter(Boolean) as Node[]));
  };
  draw();
  return { kind: 'مقارنة', title: 'بلدان وجهًا لوجه', body: [h('div.vs', null, pick(A, (v) => (A = v), 'البلد الأول'), pick(B, (v) => (B = v), 'البلد الثاني')), box, h('p.fine', null, 'الإنتاج مجموع الحقول المسجلة لدى Global Energy Monitor، وقد يقل عن الرقم الرسمي. الأطوال مما في الخريطة.')] };
}

function about(app: App): Card {
  const g = app.store.geo, s = g.stats, km = (o: any) => Object.values(o).reduce((a: number, b: any) => a + (b.km ?? b), 0) as number, v = g.versions;
  const lic: [string, string, string, string][] = [
    ['OpenStreetMap', 'https://www.openstreetmap.org/copyright', `المسارات والمنشآت والطبقات الإضافية (${v.osm})`, 'ODbL 1.0'], ['Global Energy Monitor', 'https://globalenergymonitor.org/', `الخطوط (نفط ${v.goit}، غاز ${v.ggit}) والحقول (${v.goget})`, 'CC BY 4.0'], ['Natural Earth', 'https://www.naturalearthdata.com/', 'الحدود والسواحل والأنهار', 'ملكية عامة'], ['NASA GIBS', 'https://www.earthdata.nasa.gov/', 'صور Blue Marble وأضواء الليل Black Marble', 'ملكية عامة'], ['EOxCloudless 2016', 'https://cloudless.eox.at', 'صور الأقمار الصناعية القريبة', 'CC BY 4.0'], ['AWS Terrain Tiles', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'التضاريس', 'حسب المصدر'], ['World Bank GFMR', 'https://www.worldbank.org/en/programs/gasflaringreduction', 'حرق الغاز 2015–2025', 'راجع شروط البنك قبل الاستخدام التجاري'], ['WRI Global Power Plant Database', 'https://datasets.wri.org/dataset/globalpowerplantdatabase', '150 محطة كهرباء', 'CC BY 4.0'],
  ];
  const w = app.store.crew?.f; if (w) lic.push(['صفحات شركات وأخبار', '', `الشركات وراء خطوط العراق: ${Object.keys(w.src).length} مصدرًا، كل واحد بجانب معلومته`, 'ملخصاتنا، مع رابط المصدر']);
  return {
    kind: 'عن الأطلس', title: 'الأرقام والمصادر',
    body: [
      h('div.lead', null, h('div', null, h('b', null, big(km(s.by_substance_all))), 'كم من الخطوط'), h('div', null, h('b', null, num(app.store.pipes.km.length)), 'خط ومقطع'), h('div', null, h('b', null, num(app.store.pipes.cc.filter((c) => c !== 'SEA').length)), 'دولة')),
      h('p.note', null, 'البيانات ناقصة بطبيعتها: تأتي من مصادر مفتوحة قد يفوتها خط أو يتأخر تحديثها. لا تعتمد عليها في الحفر أو الملاحة أو قرارات السلامة.'),
      h('h3', null, 'دقة المسارات'), h('dl', null, ([['accurate', 'مسار دقيق'], ['approx', 'مسار تقريبي'], ['schematic', 'خط بين نقطتين']] as const).map(([k, t]) => [h('dt', null, t), h('dd', null, `${num(km(s.by_route_quality_km[k]))} كم`)])),
      h('h3', null, 'المصادر والتراخيص'), h('dl', null, lic.map(([n, u, d, l]) => [h('dt', null, link(n, u)), h('dd', null, d, h('small', null, h('bdi', null, l)))])),
      h('h3', null, 'التحكم'), h('dl', null, [['اسحب', 'تحريك الخريطة'], ['عجلة أو إصبعان', 'تقريب وإبعاد'], ['زر أيمن أو Shift + سحب', 'تدوير وإمالة'], ['إصبعان لأعلى وأسفل', 'إمالة على الهاتف'], ['/', 'البحث'], ['Esc أو زر الرجوع', 'خطوة إلى الوراء']].map(([a, b]) => [h('dt', null, a), h('dd', null, b)])),
      h('p.fine', null, `بُنيت البيانات في ${s.generated_utc.slice(0, 10)}.`),
    ],
  };
}

export const savedList = (): { t: string; h: string }[] => { try { return JSON.parse(localStorage.getItem('orivo.saved') ?? '[]'); } catch { return []; } };
export const setSaved = (l: { t: string; h: string }[]) => { try { localStorage.setItem('orivo.saved', JSON.stringify(l.slice(0, 60))); return true; } catch { return false; } };
export const keepDark = (on: boolean) => { try { on ? localStorage.setItem('orivo.dark', '1') : localStorage.removeItem('orivo.dark'); } catch { /* private window: the choice lasts for this visit */ } };
export const keptDark = () => { try { return localStorage.getItem('orivo.dark') === '1'; } catch { return false; } };
function saved(app: App): Card {
  const l = savedList();
  return {
    kind: 'محفوظاتك', title: l.length ? 'أماكن حفظتها' : 'لم تحفظ شيئًا بعد',
    body: [!l.length && h('p', null, 'افتح أي خط أو حقل واضغط «حفظ»، أو احفظ المشهد الحالي من هنا. تبقى المحفوظات على هذا الجهاز فقط.'), h('div.acts', { style: { 'margin-top': '14px' } }, h('button', { onclick: () => { setSaved([{ t: `مشهد ${new Date().toLocaleDateString('ar-IQ-u-nu-latn')}`, h: app.hash().replace(/&p=saved/, '') }, ...l]); app.emit('panel'); } }, icon('save', 18), 'احفظ هذا المشهد')),
      h('div.list', null, l.map((x, i) => h('div.row', { style: { 'grid-template-columns': '1fr auto' } }, h('button', { style: { border: 0, padding: 0, display: 'block' }, onclick: () => app.restore(x.h) }, h('span', null, x.t)), h('button', { 'aria-label': `احذف ${x.t}`, style: { border: 0, padding: '4px', width: 'auto', color: 'var(--mut)' }, onclick: () => { setSaved(l.filter((_, j) => j !== i)); app.emit('panel'); } }, icon('close', 16)))))],
  };
}
void YEARC;
