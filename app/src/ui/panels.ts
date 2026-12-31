import type { App } from '../app';
import { L, byName, nm, tr, far, U } from '../core/lang';
import { linesPanel } from './list';
import { showGrid } from './show';
import { GROUPS, SECTIONS } from '../sections';
import type { Card } from './cards';
import { commas, compRow, refs, rgb } from './cards';
import { SUBC } from '../style';
import { groundPanel } from './ground';
import { workPanel } from './work';
import { groundOf } from '../ground';
import { tabOf } from '../work';
import { fig, big, fold, h, icon, kms, link, ltr, n1, num, pct, rich, type Kid } from './dom';

export async function panelFor(app: App, p: string): Promise<Card> {
  const [k, a] = p.split(':'), st = app.store;
  if (k === 'layers') return layers(app);
  if (k === 'lines') return linesPanel(app);
  if (k === 'compare') return compare(app, a || 'IRQ');
  if (k === 'poster') return (await import('./poster')).poster(app);
  if (k === 'about') return about(app);
  if (k === 'saved') return saved(app);
  if (k === 'work') return workPanel(app, await st.work(), tabOf(p)!);
  if (k === 'ground') return groundPanel(app, await st.ground(), groundOf(p)!);
  if (k === 'companies') {
    const T = st.content.comp.types, box = h('div'), q = h('input', { type: 'search', class: 'field', placeholder: L('اسم الشركة', 'Company name'), 'aria-label': L('ابحث في الشركات', 'Search the companies') });
    const draw = () => { const s = fold(q.value); box.replaceChildren(...Object.keys(T).map((t) => { const l = st.content.comp.list.filter((c) => c.ty === t && (!s || fold(`${c.ar} ${c.en} ${c.ab ?? ''}`).includes(s))); return l.length ? h('section', null, h('h3', null, nm(T[t])), h('div.list', null, l.map((c) => compRow(app, c)))) : ''; }).filter(Boolean) as Node[]); if (!box.childNodes.length) box.append(h('p', { style: { 'margin-top': '16px' } }, L('لا توجد شركة بهذا الاسم.', 'No company by that name.'))); };
    q.addEventListener('input', draw); draw();
    return { kind: L('دليل', 'Directory'), title: L(`${st.content.comp.list.length} شركة في نفط وغاز المنطقة`, `${st.content.comp.list.length} companies in the region’s oil and gas`), body: [q, box, h('p.fine', null, L(`روجعت المعلومات في ${tr(st.content.comp.date)}. الأسماء ملك أصحابها ولا يعني ذكرها أي شراكة.`, `Reviewed in ${tr(st.content.comp.date)}. Names belong to their owners; mentioning them implies no partnership.`))] };
  }
  // the Iraq file
  const I = st.content.iraq, c = st.country.get('IRQ')!, G: [string, string[]][] = [[L('خطوط التصدير والنقل', 'Export and trunk lines'), ['pipe', 'route', 'project']], [L('الحقول', 'Fields'), ['field']], [L('الغاز', 'Gas'), ['gas']], [L('المصافي', 'Refineries'), ['refinery']]];
  return {
    kind: L('ملف', 'File'), color: rgb(SUBC[0]), title: L('العراق: النفط والغاز', 'Iraq: oil and gas'), en: L('Iraq', 'العراق'),
    acts: [h('button.main', { onclick: () => app.open('work') }, icon('pipe', 18), L('شركات الأنابيب', 'Pipeline companies')), h('button', { onclick: () => app.open('ground:tank') }, icon('tank', 18), L('خزانات النفط', 'Oil tanks')), h('button', { onclick: () => app.open('ground:pool') }, icon('pool', 18), L('الحقول الأرضية', 'Reservoirs')), h('button', { onclick: () => { app.setCountry('IRQ'); app.open('lines'); } }, icon('rows', 18), L('كل الخطوط', 'All lines'))],
    body: [
      h('div.lead', null, h('div', null, h('b', null, num(Math.round(far(c.km.oil)))), U('كم خطوط نفط عاملة', 'km of oil lines in use')), h('div', null, h('b', null, num(Math.round(far(c.km.gas)))), U('كم خطوط غاز عاملة', 'km of gas lines in use')), h('div', null, h('b', null, n1(c.fl[10])), L('مليار م³ غاز محروق 2025', 'billion m³ of gas flared in 2025'))),
      h('dl', null, I.facts.map((f) => [h('dt', null, tr(f.k)), h('dd', null, rich(tr(f.v)), h('small', null, commas(refs(f.s, I.src))))])),
      G.map(([t, ks]) => [h('h3', null, t), h('div.list', null, I.items.filter((i) => ks.includes(i.kind)).map((i) => h('button', { onclick: () => app.select({ t: 'iraq', id: i.id }) }, h('i', { style: { '--c': rgb(SUBC[i.kind === 'gas' ? 1 : 0]) } }), h('span', null, nm(i)), h('em', null, i.p?.length ? L(`${i.p.length} مقطع`, `${i.p.length} ${i.p.length > 1 ? 'parts' : 'part'}`) : ''))))]),
      h('h3', null, L('محطات في التاريخ', 'Moments in its history')), h('dl', null, I.events.map(([d, t, s]) => [h('dt', null, ltr(tr(d))), h('dd', null, tr(t), h('small', null, commas(refs(s, I.src))))])),
    ],
  };
}

function layers(app: App): Card {
  const sw = (t: string, on: boolean, f: () => void) => h('button.switch', { role: 'switch', 'aria-checked': String(on), onclick: f }, t);
  const out: Kid[] = [];
  for (const g in GROUPS) {
    out.push(h('h3', null, nm(GROUPS[g])));
    if (g === 'oil') out.push(showGrid(app));
    for (const k in SECTIONS) { const s = SECTIONS[k]; if (s.group !== g) continue; const on = app.secs.has(k); out.push(sw(nm(s), on, () => app.toggleSec(k)), on && s.cls.length > 1 && h('div.sub', null, s.cls.map((c) => h('span', null, h('i', { style: { '--c': c.c } }), nm(c))))); }
  }
  return { kind: L('الطبقات', 'Layers'), title: L('ماذا يظهر على الخريطة', 'What the map shows'), body: [sw(L('خريطة سوداء، الخطوط فيها أوضح', 'Black map, where the lines stand out'), app.look.dark, () => { app.setDark(!app.look.dark); keepDark(app.look.dark); }), h('p', { style: { 'margin-top': '14px' } }, L('طبقات الكهرباء والمياه والبحر والنقل تغطي العراق والخليج وجواره فقط.', 'The power, water, sea and transport layers cover only Iraq, the Gulf and their neighbours.')), out] };
}

function compare(app: App, a: string): Card {
  const st = app.store, cs = st.geo.countries.filter((c) => c.km.oil || c.km.gas || c.po || c.pg).sort((x, y) => byName(nm(x), nm(y)));
  let A = a, B = a === 'SAU' ? 'IRQ' : 'SAU';
  const box = h('div'), pick = (v: string, f: (v: string) => void, l: string) => h('select', { 'aria-label': l, onchange: (e: Event) => { f((e.target as HTMLSelectElement).value); draw(); } }, cs.map((c) => h('option', { value: c.a3, selected: c.a3 === v }, nm(c))));
  const draw = () => {
    const x = st.country.get(A)!, y = st.country.get(B)!, r = (t: string, f: (c: typeof x) => number, u: (v: number) => string) => { const p = f(x) || 0, q = f(y) || 0, m = Math.max(p, q); return m ? h('div.pair', null, h('p', null, t), h('div', null, h('b', null, p ? u(p) : '—'), h('b', null, q ? u(q) : '—')), h('div', null, h('i', { style: { '--v': `${(p / m) * 100}%` } }), h('i', { style: { '--v': `${(q / m) * 100}%` } }))) : ''; };
    const last = 2015 + 10;
    box.replaceChildren(...([r(L('إنتاج النفط، برميل/يوم', 'Oil output, barrels/day'), (c) => c.po, big), r(L('إنتاج الغاز، مليار م³/سنة', 'Gas output, billion m³/year'), (c) => c.pg / 1000, n1), r(L(`حرق الغاز ${last}، مليار م³`, `Gas flared in ${last}, billion m³`), (c) => c.fl?.[10], n1), r(U('خطوط نفط عاملة، كم', 'Oil lines in use, km'), (c) => Math.round(far(c.km.oil || 0)), num), r(U('خطوط غاز عاملة، كم', 'Gas lines in use, km'), (c) => Math.round(far(c.km.gas || 0)), num), r(U('خطوط متوقفة أو مستقبلية، كم', 'Idle or future lines, km'), (c) => Math.round(far((c.km.oil_inactive ?? 0) + (c.km.gas_inactive ?? 0))), num), r(L('غاز محروق لكل برميل نفط منتج، م³', 'Gas flared per barrel of oil produced, m³'), (c) => (c.po > 1000 ? ((c.fl?.[10] ?? 0) * 1e9) / (c.po * 365) : 0), n1), r(L('تصدير الغاز المسال، مليون طن/سنة', 'LNG exports, million t/year'), (c) => c.lng?.export ?? 0, n1)].filter(Boolean) as Node[]));
  };
  draw();
  return { kind: L('مقارنة', 'Compare'), title: L('بلدان وجهًا لوجه', 'Two countries, face to face'), body: [h('div.vs', null, pick(A, (v) => (A = v), L('البلد الأول', 'First country')), pick(B, (v) => (B = v), L('البلد الثاني', 'Second country'))), box, h('p.fine', null, L('الإنتاج مجموع الحقول المسجلة لدى Global Energy Monitor، وقد يقل عن الرقم الرسمي. الأطوال مما في الخريطة.', 'Output adds up the fields recorded by Global Energy Monitor and may be below the official figure. Lengths are those on the map.'))] };
}

/** the share of the network's length whose diameter is published */
const share = (app: App) => app.store.pipes.sized;
function about(app: App): Card {
  const g = app.store.geo, s = g.stats, km = (o: any) => Object.values(o).reduce((a: number, b: any) => a + (b.km ?? b), 0) as number, v = g.versions;
  const lic: [string, string, string, string][] = [
    ['OpenStreetMap', 'https://www.openstreetmap.org/copyright', L(`المسارات والمنشآت والطبقات الإضافية (${v.osm})`, `Routes, sites and extra layers (${v.osm})`), 'ODbL 1.0'], ['Global Energy Monitor', 'https://globalenergymonitor.org/', L(`الخطوط (نفط ${v.goit}، غاز ${v.ggit}) والحقول (${v.goget})`, `Lines (oil ${v.goit}, gas ${v.ggit}) and fields (${v.goget})`), 'CC BY 4.0'], ['Natural Earth', 'https://www.naturalearthdata.com/', L('الحدود والسواحل والأنهار', 'Borders, coasts and rivers'), L('ملكية عامة', 'Public domain')], ['NASA GIBS', 'https://www.earthdata.nasa.gov/', L('صور Blue Marble وأضواء الليل Black Marble', 'Blue Marble and the night lights of Black Marble'), L('ملكية عامة', 'Public domain')], ['EOxCloudless 2016', 'https://cloudless.eox.at', L('صور الأقمار الصناعية القريبة', 'Satellite pictures from close by'), 'CC BY 4.0'], ['AWS Terrain Tiles', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', L('التضاريس', 'Terrain'), L('حسب المصدر', 'Depends on the source')], ['World Bank GFMR', 'https://www.worldbank.org/en/programs/gasflaringreduction', L('حرق الغاز 2015–2025', 'Gas flaring 2015–2025'), L('راجع شروط البنك قبل الاستخدام التجاري', 'Check the bank’s terms before commercial use')], ['WRI Global Power Plant Database', 'https://datasets.wri.org/dataset/globalpowerplantdatabase', L('150 محطة كهرباء', '150 power stations'), 'CC BY 4.0'],
  ];
  const w = app.store.crew?.f; if (w) lic.push([L('صفحات شركات وأخبار', 'Company pages and news'), '', L(`الشركات وراء خطوط العراق: ${Object.keys(w.src).length} مصدرًا، كل واحد بجانب معلومته`, `The companies behind Iraq’s lines: ${Object.keys(w.src).length} sources, each beside what it says`), L('ملخصاتنا، مع رابط المصدر', 'Our summaries, with a link to the source')]);
  return {
    kind: L('عن الأطلس', 'About the atlas'), title: L('الأرقام والمصادر', 'Figures and sources'),
    body: [
      h('div.lead', null, h('div', null, h('b', null, fig(big(far(km(s.by_substance_all))))), U('كم من الخطوط', 'km of lines')), h('div', null, h('b', null, num(app.store.pipes.km.length)), L('خط ومقطع', 'lines and parts')), h('div', null, h('b', null, num(app.store.pipes.cc.filter((c) => c !== 'SEA').length)), L('دولة', 'countries'))),
      h('p.note', null, L('البيانات ناقصة بطبيعتها: تأتي من مصادر مفتوحة قد يفوتها خط أو يتأخر تحديثها. لا تعتمد عليها في الحفر أو الملاحة أو قرارات السلامة.', 'The data is incomplete by nature: it comes from open sources that may miss a line or lag behind. Do not rely on it for digging, navigation or safety decisions.')),
      h('h3', null, L('المقاسات', 'Sizes')), h('p', null, L(`القطر منشور لـ${pct(share(app))} من أطوال الخطوط. العرض هو القطر الخارجي للأنبوب نفسه حسب مقاسات ASME B36.10، وليس عرض الشارع أو الحرم حوله. ما نحسبه نحن، كالسعة الداخلية والتقدير من الضخ، مكتوب بجانبه أنه حساب.`, `The diameter is published for ${pct(share(app))} of the length of the lines. The width is the outer diameter of the pipe itself by ASME B36.10, not that of the strip of land around it. Whatever we work out ourselves, such as how much a line holds or an estimate from its capacity, says so.`)),
      h('h3', null, L('دقة المسارات', 'How exact the routes are')), h('dl', null, ([['accurate', L('مسار دقيق', 'Exact')], ['approx', L('مسار تقريبي', 'Approximate')], ['schematic', L('خط بين نقطتين', 'A line between two points')]] as const).map(([k, t]) => [h('dt', null, t), h('dd', null, kms(km(s.by_route_quality_km[k])))])),
      h('h3', null, L('المصادر والتراخيص', 'Sources and licences')), h('dl', null, lic.map(([n, u, d, l]) => [h('dt', null, link(n, u)), h('dd', null, d, h('small', null, h('bdi', null, l)))])),
      h('h3', null, L('التحكم', 'Controls')), h('dl', null, [[L('اسحب', 'Drag'), L('تحريك الخريطة', 'Move the map')], [L('عجلة أو إصبعان', 'Wheel or two fingers'), L('تقريب وإبعاد', 'Zoom in and out')], [L('زر أيمن أو Shift + سحب', 'Right button or Shift + drag'), L('تدوير وإمالة', 'Turn and tilt')], [L('إصبعان لأعلى وأسفل', 'Two fingers up or down'), L('إمالة على الهاتف', 'Tilt on a phone')], [L('ضغطة مطوّلة أو زر أيمن', 'Long press or right click'), L('ماذا يوجد في هذه النقطة', 'What is at that point')], ['/', L('البحث', 'Search')], [L('Esc أو زر الرجوع', 'Esc or the Back button'), L('خطوة إلى الوراء', 'One step back')]].map(([a, b]) => [h('dt', null, a), h('dd', null, b)])),
      h('p.fine', null, L(`بُنيت البيانات في ${s.generated_utc.slice(0, 10)}.`, `The data was built on ${s.generated_utc.slice(0, 10)}.`)),
    ],
  };
}

export const savedList = (): { t: string; h: string }[] => { try { return JSON.parse(localStorage.getItem('orivo.saved') ?? '[]'); } catch { return []; } };
export const setSaved = (l: { t: string; h: string }[]) => { try { localStorage.setItem('orivo.saved', JSON.stringify(l.slice(0, 60))); return true; } catch { return false; } };
/** which things are on the map */
export const keepDark = (on: boolean) => { try { on ? localStorage.setItem('orivo.dark', '1') : localStorage.removeItem('orivo.dark'); } catch { /* private window: the choice lasts for this visit */ } };
export const keptDark = () => { try { return localStorage.getItem('orivo.dark') === '1'; } catch { return false; } };
function saved(app: App): Card {
  const l = savedList();
  return {
    kind: L('محفوظاتك', 'Your saved places'), title: l.length ? L('أماكن حفظتها', 'Places you saved') : L('لم تحفظ شيئًا بعد', 'Nothing saved yet'),
    body: [!l.length && h('p', null, L('افتح أي خط أو حقل واضغط «حفظ»، أو احفظ المشهد الحالي من هنا. تبقى المحفوظات على هذا الجهاز فقط.', 'Open any line or field and press “Save”, or save the present view from here. Saved places stay on this device only.')), h('div.acts', { style: { 'margin-top': '14px' } }, h('button', { onclick: () => { setSaved([{ t: L(`مشهد ${new Date().toLocaleDateString('ar-IQ-u-nu-latn')}`, `View of ${new Date().toLocaleDateString('en-GB')}`), h: app.hash().replace(/&p=saved/, '') }, ...l]); app.emit('panel'); } }, icon('save', 18), L('احفظ هذا المشهد', 'Save this view'))),
      h('div.list', null, l.map((x, i) => h('div.row', { style: { 'grid-template-columns': '1fr auto' } }, h('button', { style: { border: 0, padding: 0, display: 'block' }, onclick: () => app.restore(x.h) }, h('span', null, x.t)), h('button', { 'aria-label': L(`احذف ${x.t}`, `Delete ${x.t}`), style: { border: 0, padding: '4px', width: 'auto', color: 'var(--mut)' }, onclick: () => { setSaved(l.filter((_, j) => j !== i)); app.emit('panel'); } }, icon('close', 16)))))],
  };
}
