import type { App } from '../app';
import { L, U, far, nm, nm2, tr } from '../core/lang';
import { lifeOf, type Srcs } from '../store';
import { TABS, tabName, type Firm, type Part, type Insp, type Mill, type Tab, type Tie, type Work } from '../work';
import { commas, pipeRow, refs, type Card } from './cards';
import { h, icon, kms, ltr, num, svg, type Kid } from './dom';
import { give } from './export';

const under = { 'text-decoration': 'underline', 'text-underline-offset': '3px' };
const km = (v: number) => kms(Math.round(v));
/** source links in one quiet line; `own` holds what only a certain line has: its page at GEM, its way at OpenStreetMap */
const from = (keys: string[], S: Srcs, own: Srcs = {}): Kid => {
  const l = refs(keys, { ...S, ...own }).filter((a) => a !== null), names = l.map((a) => a.textContent);
  l.forEach((a, i) => { const n = names.slice(0, i).filter((t) => t === names[i]).length; if (n) a.append(` ${n + 1}`); });   // two pages of one site
  return l.length ? h('span.from', null, commas(l)) : null;
};
export const toWork = (app: App, t: Tab, text: string) => h('button', { onclick: () => app.open('work:' + t), style: under }, text);

// ---------------------------------------------------------------- drawings: a pipe seen from its side, cut at both ends
const W = 150, H = 74;
function art(id: string): SVGElement {
  const Y = 40, R = 17, X0 = 15, X1 = 135, ln = (d: string, o: Record<string, any> = {}) => svg('path', { d, fill: 'none', stroke: 'var(--gyp)', 'stroke-width': 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o });
  const pipe = (x0 = X0, x1 = X1, y = Y, r = R, fill = 'url(#steel)') => [
    svg('path', { d: `M${x0} ${y - r}H${x1}A${r * 0.36} ${r} 0 0 1 ${x1} ${y + r}H${x0}A${r * 0.36} ${r} 0 0 1 ${x0} ${y - r}Z`, fill, stroke: 'var(--dim)', 'stroke-width': 1 }),
    svg('ellipse', { cx: x1, cy: y, rx: r * 0.36, ry: r, fill: 'var(--ink)', stroke: 'var(--mut)', 'stroke-width': 1.2 }), svg('ellipse', { cx: x1, cy: y, rx: r * 0.27, ry: r * 0.8, fill: 'var(--ink2)', stroke: 'var(--dim)', 'stroke-width': 0.8 })];
  const ground = (y: number) => [ln(`M4 ${y}H146`, { stroke: 'var(--mut)' }), ...[14, 38, 62, 92, 118, 136].map((x) => ln(`M${x} ${y}l-5 5`, { stroke: 'var(--dim)', 'stroke-width': 1 }))];
  const A: Record<string, () => Element[]> = {
    smls: () => pipe(),
    erw: () => [...pipe(), ln(`M${X0} ${Y - 9}H${X1}`, { 'stroke-width': 1 })],
    lsaw: () => [...pipe(), ln(`M${X0} ${Y - 7}H${X1}`, { 'stroke-width': 3.2, stroke: 'var(--mut)' }), ln(`M${X0} ${Y - 7}H${X1}`, { 'stroke-width': 3.2, 'stroke-dasharray': '1.6 2.4', 'stroke-linecap': 'butt' })],
    ssaw: () => [...pipe(), ...[22, 46, 70, 94].map((x) => ln(`M${x} ${Y - R}C${x + 13} ${Y - 11} ${x + 19} ${Y + 9} ${x + 21} ${Y + R}`, { 'stroke-width': 2 }))],
    walk: () => [...ground(36), ...pipe(12, 138, 57, 8), ln('M112 36V22h13l-3 4 3 4h-13'), ln('M58 36l5-9 5 9M63 27v-9M63 20l-5 5M63 20l6 4'), svg('circle', { cx: 63, cy: 14.5, r: 2.8, fill: 'var(--gyp)' }), ln('M20 9h12m-6 0l5-5m-5 5l5 5M20 9l-4-3m4 3l-4 3', { 'stroke-width': 1.1 }), ln('M40 9H100', { 'stroke-dasharray': '2 5', stroke: 'var(--mut)' })],
    cp: () => [...ground(20), ...pipe(12, 138, 38, 9), svg('rect', { x: 62, y: 56, width: 34, height: 12, rx: 2, fill: 'var(--gyp)' }), ln('M40 47V62H62', { 'stroke-width': 1.1 }), ...[70, 79, 88].map((x) => ln(`M${x} 54l${(79 - x) * -0.5} -5`, { 'stroke-width': 1.1, stroke: 'var(--mut)' })), svg('circle', { cx: 40, cy: 47, r: 2, fill: 'var(--gyp)' })],
    pig: () => [...pipe(X0, X1, Y, R, 'var(--ink2)'), svg('path', { d: `M${X0 + 8} ${Y - R}H${X1 - 8}M${X0 + 8} ${Y + R}H${X1 - 8}`, stroke: 'var(--mut)', 'stroke-width': 2.4 }), svg('g', { class: 'pig' }, svg('rect', { x: 58, y: Y - 7, width: 30, height: 14, rx: 7, fill: 'var(--gyp)' }), ln(`M62 ${Y - 14}V${Y + 14}M84 ${Y - 14}V${Y + 14}`, { 'stroke-width': 3.4 }), ln(`M94 ${Y}h9m-4-4l4 4-4 4`, { 'stroke-width': 1.2 }))],
    fix: () => [...pipe(), svg('rect', { x: 54, y: Y - R - 4, width: 42, height: 2 * R + 8, rx: 3, fill: 'var(--ink3)', stroke: 'var(--gyp)', 'stroke-width': 1.4 }), ln(`M54 ${Y}H96`, { 'stroke-width': 1 }), ...[62, 75, 88].flatMap((x) => [svg('circle', { cx: x, cy: Y - 6, r: 2.2, fill: 'var(--gyp)' }), svg('circle', { cx: x, cy: Y + 6, r: 2.2, fill: 'var(--gyp)' })])],
  };
  return svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, svg('defs', {}, svg('linearGradient', { id: 'steel', x1: 0, y1: 0, x2: 0, y2: 1 }, ...[['0', 'var(--line)'], ['.28', 'var(--dim)'], ['.6', 'var(--line)'], ['1', 'var(--ink2)']].map(([o, c]) => svg('stop', { offset: o, style: `stop-color:${c}` })))), ...(A[id] ?? A.smls)());
}
/** what the outside diameter tells: small pipes are mostly seamless or electric-welded, above 24 inches the seam is laid by submerged arc. Between 16 and 24 inches every way is in use, so nothing can be told */
const HOW: Record<string, [string, string]> = { smls: ['بلا لحام', 'Seamless'], erw: ['لحام كهربائي', 'Electric-welded'], lsaw: ['قوس مغمور، درزة طولية', 'Submerged arc, straight seam'], ssaw: ['قوس مغمور، درزة حلزونية', 'Submerged arc, spiral seam'], grp: ['ألياف زجاجية', 'Glass fibre'] };
const howBySize = (d: [number, number] | null) => (!d ? null : d[0] > 24.5 ? ['lsaw', 'ssaw'] : d[1] < 15.5 ? ['smls', 'erw'] : []);
/** the same in a few words, for lines outside Iraq */
export const madeOf = (d: [number, number] | null): Kid => { const k = howBySize(d); return k?.length ? [k[0] === 'smls' ? L('بلا لحام أو بلحام كهربائي', 'Seamless or electric-welded') : L('لحام بالقوس المغمور، بدرزة طولية أو حلزونية', 'Submerged-arc welded, with a straight or a spiral seam'), h('small', null, L('الغالب بهذا القطر، والمصدر لا يذكرها.', 'The usual way at this diameter; the source does not say.'))] : null; };

/** the mouth of the widest pipe a maker made for Iraq, all at one scale; dashed when no source gives a size */
function ring(m: Mill): SVGElement {
  const r = m.od ? Math.max(4, (m.od / 56) * 18) : 9, y = 38 - r;
  return svg('svg', { viewBox: '0 0 40 40', class: 'ring', 'aria-hidden': 'true' }, svg('circle', { cx: 20, cy: y, r, fill: m.od ? 'var(--ink3)' : 'none', stroke: m.od ? 'var(--gyp)' : 'var(--dim)', 'stroke-width': m.od ? 2 : 1.3, ...(m.od ? {} : { 'stroke-dasharray': '3 3' }) }), m.od ? (() => { const t = svg('text', { x: 20, y: r > 9 ? y + 4 : y - r - 4, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--gyp)' }); t.textContent = String(m.od) + '″'; return t; })() : svg('path', { d: `M12 38.500H28`, stroke: 'var(--rule)' }));
}

// ---------------------------------------------------------------- the panel
const VERB: Record<Tab, [string, string]> = { make: ['الصنع', 'Making'], build: ['المدّ', 'Laying'], care: ['التشغيل والصيانة', 'Running and upkeep'], check: ['الفحص', 'Inspection'] };
export function workPanel(app: App, w: Work, t: Tab): Card {
  const all = w.built, F = w.f, c = Object.fromEntries(TABS.map((x) => [x, w.cover(x)])) as Record<Tab, [number, number]>, firms = w.list(t), on = firms.filter((x) => w.linesOf(x.id, t).length), off = firms.filter((x) => !w.linesOf(x.id, t).length);
  const say: Record<Tab, string> = {
    make: L(`نعرف من صنع أنابيب ${km(c.make[0])}. الأخبار تذكر المقاول عادةً ولا تذكر المصنع، لذلك يبقى أكثر الشبكة بلا اسم.`, `We know who made the pipes of ${km(c.make[0])}. News usually names the contractor and not the mill, so most of the network stays without a name.`),
    build: L(`المصادر تسمّي من مدّ ${km(c.build[0])}، ونستنتجه في ${km(c.build[1])}.`, `Sources name who laid ${km(c.build[0])}; for ${km(c.build[1])} we infer it.`),
    care: L(`الشركة التي تشغّل الخط هي التي تصونه عادةً. المصادر تسمّيها في ${km(c.care[0])}، ونستنتجها من مهامها في ${km(c.care[1])}.`, `The company that runs a line usually maintains it too. Sources name it for ${km(c.care[0])}; for ${km(c.care[1])} we infer it from the company’s duties.`),
    check: L('يُفحص اللحام عند مدّ الخط، ثم يُفحص الأنبوب من الداخل بكرات ذكية وهو يعمل. قلّما تُعلن هذه الأعمال، وأكثر ما هنا من مواقع الشركات نفسها.', 'Welds are inspected while a line is laid; later, smart pigs inspect the pipe from inside while it runs. This work is seldom announced, and most of what is here comes from the companies’ own websites.'),
  };
  const line = (x: Firm) => { const l = w.linesOf(x.id, t), v = w.kmOf(x.id, t); return h('button', { onclick: () => app.select({ t: 'company', id: x.id }, !l.length) }, h('span', null, w.who(x.id), h('small', null, tr(x.did![t]!))), h('em', null, v ? km(v) : '', h('small', null, app.store.land(x.c)))); };
  // the makers stand under what the source says of them: in Iraq, for a line it names, for Iraq in general, only approved, only announced
  const TIE: [Tie, string, string][] = [['home', L('مصانع داخل العراق', 'Plants in Iraq'), ''], ['line', L('صنعت لخط معروف في العراق', 'Made pipe for a known line in Iraq'), ''], ['iraq', L('وردت أنابيب إلى العراق', 'Supplied pipes to Iraq'), L('المصدر لا يسمّي الخط.', 'The source does not name the line.')], ['approved', L('مؤهلة للتوريد', 'Approved to supply'), L('لدى جهة عراقية، ولم نجد شحنة معلنة.', 'By an Iraqi body; we found no announced delivery.')], ['plan', L('معامل أُعلنت ولم نجد خبر افتتاحها', 'Announced plants with no news of an opening'), '']];
  const maker = (x: Firm) => { const m = x.mill!, l = w.linesOf(x.id, 'make'), v = w.kmOf(x.id, 'make'); return h('button', { onclick: () => app.select({ t: 'company', id: x.id }, !l.length) }, ring(m), h('span', null, h('b', null, w.who(x.id)), h('small.where', null, [x.city && nm(x.city), app.store.land(x.c)].filter(Boolean).join(L('، ', ', '))), h('small', null, tr(x.did!.make!)), h('small.how1', null, [m.job === 'coat' ? L('تغليف', 'Coating') : m.job === 'trade' ? L('تجارة وتوريد', 'Trading') : null, ...(m.how ?? []).map((k) => L(...(HOW[k] ?? [k, k])))].filter(Boolean).map((k) => h('i', null, k)))), h('em', null, v ? km(v) : '')); };
  // the inspectors: those with work on Iraqi pipes first
  const WAY: Record<string, [string, string]> = { rt: ['أشعة', 'Radiography'], ut: ['موجات فوق الصوتية', 'Ultrasound'], paut: ['مصفوفة طورية', 'Phased array'], pig: ['كرات الفحص', 'Pigs'], third: ['طرف ثالث', 'Third party'], lab: ['مختبر ومعايرة', 'Laboratory'] };
  const GRP: [Insp['g'], string, string][] = [['job', L('فحصت أنابيب في العراق', 'Inspected pipes in Iraq'), ''], ['base', L('شركات فحص عراقية', 'Iraqi inspection companies'), L('لم نجد خط أنابيب معلنًا باسمها.', 'We found no pipeline announced under their names.')], ['world', L('شركات عالمية تعمل في العراق', 'World companies at work in Iraq'), '']];
  const inspector = (x: Firm) => { const v = w.kmOf(x.id, 'check'); return h('button', { onclick: () => app.select({ t: 'company', id: x.id }, !v) }, h('span', null, h('b', null, w.who(x.id)), h('small.where', null, [x.city && nm(x.city), app.store.land(x.c)].filter(Boolean).join(L('، ', ', '))), h('small', null, tr(x.did!.check!)), h('small.how1', null, x.insp!.how.map((k) => h('i', null, L(...WAY[k]))))), h('em', null, v ? km(v) : '')); };
  const inspectors = t === 'check' && GRP.map(([k, title, say]) => { const l = firms.filter((x) => x.insp?.g === k); return l.length > 0 && [h('h3', null, title, ' ', h('small.n', null, String(l.length))), say && h('p.fine', null, say), h('div.list.makers.plain', null, l.map(inspector))]; });
  const makers = t === 'make' && TIE.map(([k, title, say]) => { const l = firms.filter((x) => x.mill?.tie === k); return l.length > 0 && [h('h3', null, title, ' ', h('small.n', null, String(l.length))), say && h('p.fine', null, say), h('div.list.makers', null, l.map(maker))]; });
  const table = () => { const q = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; give(`orivo-iraq-pipe-${t === 'make' ? 'makers' : 'inspectors'}.csv`, new Blob(['\ufeff', [[L('الشركة', 'Company'), L('الاسم الآخر', 'Other name'), L('البلد', 'Country'), L('المدينة', 'City'), L('القسم', 'Section'), t === 'make' ? L('ماذا صنعت', 'What it made') : L('ماذا تفحص', 'What it inspects'), L('الموقع', 'Website'), L('المصادر', 'Sources')], ...(t === 'make' ? TIE : GRP).flatMap(([k, title]) => firms.filter((x) => (t === 'make' ? x.mill?.tie : x.insp?.g) === k).map((x) => [nm(x), nm2(x), app.store.land(x.c), x.city ? nm(x.city) : '', title, tr(x.did![t]!), x.web, (x.s ?? []).map((s) => F.src[s]?.[1]).filter(Boolean).join(' ')]))].map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })); };
  const news = F.news.filter((n) => n[0] === t);
  return {
    kind: [h('button', { onclick: () => app.open('iraq'), style: under }, L('ملف العراق', 'Iraq file')), L(' · أنابيب النفط والغاز', ' · oil and gas pipelines')], title: L('شركات الأنابيب في العراق', 'Pipeline companies in Iraq'),
    body: [
      h('div.tabs', { role: 'tablist', 'aria-label': L('ماذا عملت الشركة', 'What the company did') }, TABS.map((x) => h('button', { role: 'tab', 'aria-selected': String(x === t), onclick: () => x !== t && app.workTab(x) }, h('span', null, tabName(x)), h('em', null, h('b', null, num(Math.round(far(c[x][0] + c[x][1])))), U(` كم · ${w.list(x).length} شركة`, ` km · ${w.list(x).length} companies`)), h('i', { style: { '--a': `${(c[x][0] / all) * 100}%`, '--b': `${((c[x][0] + c[x][1]) / all) * 100}%` } })))),
      h('p.fine', { style: { 'margin-top': '10px' } }, L(`كل شريط من ${km(all)}، أي كل ما بُني أو يُبنى في العراق هنا. الخافت منه استنتاج من مهام الشركة.`, `Each bar stands for ${km(all)}: everything built or being built in Iraq on this map. The faint part is inferred from the company’s duties.`)),
      h('p.said', null, say[t]),
      makers || inspectors ? [makers || inspectors, h('div.acts', { style: { 'margin-top': '16px' } }, h('button', { onclick: table }, icon('down', 18), t === 'make' ? L('جدول Excel بالصنّاع', 'Spreadsheet of the makers') : L('جدول Excel بشركات الفحص', 'Spreadsheet of the inspectors')))] : h('div.list.firms', null, on.map(line)),
      !makers && !inspectors && off.length > 0 && [h('h3', null, L('أعمال لم يُذكر خطها', 'Work whose line is not named')), h('div.list.firms', null, off.map(line))],
      (t === 'make' || t === 'care') && [h('h3', null, t === 'make' ? L('كيف يُصنع الأنبوب', 'How a pipe is made') : L('كيف يُصان الأنبوب', 'How a pipe is looked after')), h('div.how', null, F.guide[t].map(([id, title, text]) => h('figure', null, art(id), h('figcaption', null, h('b', null, tr(title)), tr(text))))), h('p.fine', null, L('المصدر: ', 'Source: '), from(F.guideSrc[t], F.src))],
      news.length > 0 && [h('h3', null, t === 'care' ? L('أعمال صيانة معلنة', 'Announced maintenance') : L('مناقصات', 'Tenders')), h('dl', null, news.map(([, d, x, s]) => [h('dt', null, d ? ltr(tr(d)) : L('دون تاريخ', 'Undated')), h('dd', null, tr(x), h('small', null, from(s, F.src)))]))],
      h('p.fine', null, L('«غير معلن» على بطاقة الخط تعني أننا لم نجد مصدرًا منشورًا. روجعت المعلومات في ', '“Not disclosed” on a line’s card means we found no published source. Last reviewed on '), ltr(F.date), '.'),
    ],
  };
}

// ---------------------------------------------------------------- on the card of a line
export interface Facts { gem?: string; wiki?: string; way?: number; /** smallest and largest diameter, in inches */ inch?: [number, number] | null }
/** who made, laid, runs, maintains and inspects this line; null when it is not one of Iraq's */
export function crewOf(app: App, w: Work, i: number, x: Facts): Kid {
  const r = w.row(i); if (!r) return null;
  const S = w.f.src, life = +app.store.pipes.l[i], own: Srcs = { ...(x.wiki ? { gem: [`Global Energy Monitor — ${x.gem}`, x.wiki] as [string, string] } : {}), ...(x.way ? { osm: [`OpenStreetMap — way ${x.way}`, `https://www.openstreetmap.org/way/${x.way}`] as [string, string] } : {}) };
  let guess = false;
  const who = (p: Part[]) => p.map(([id, note, s, g]) => { const f = w.firms.get(id); if (g) guess = true; return h('div.who', null, f ? h('button', { onclick: () => app.select({ t: 'company', id }) }, w.who(id)) : tr(id), g ? h('i', { title: L('المصدر لا يسمّي هذا الخط', 'The source does not name this line') }, L('استنتاج', 'Inferred')) : null, (note || s.length > 0) && h('small', null, note ? tr(note) : null, note ? ' ' : null, from(s, S, own))); });
  const row = (k: string, p: Part[] | undefined, none: Kid) => [h('dt', null, k), h('dd', null, p?.length ? who(p) : h('span.none', null, none))];
  const how = r.how ? [r.how[0]] : howBySize(x.inch ?? null), care = Array.isArray(r.care) ? r.care : null, off = life > 2, plan = life === 2, soon = life === 1;
  const known = r.make?.length || r.build?.length || r.run?.length;
  return h('section.crew', null,
    h('h3', null, L('الشركات وراء الخط', 'The companies behind it'), toWork(app, 'build', L('كل الشركات', 'All companies'))),
    plan && h('p', null, known ? L('خط مقترح لم يُبنَ بعد.', 'A proposed line, not built yet.') : L('خط مقترح. لم تُعلن الشركات التي ستصنعه أو تنفّذه.', 'A proposed line. The companies that will make or lay it have not been announced.')),
    (!plan || known) && h('dl', null,
      (!plan || r.make?.length) && row(L('صانع الأنابيب', 'Pipe maker'), r.make, L('غير معلن', 'Not disclosed')),
      how && !plan && [h('dt', null, L('طريقة الصنع', 'How it was made')), h('dd', null, how.length > 0 && h('div.types', null, how.map((k) => h('figure', null, art(k), h('figcaption', null, L(...HOW[k]))))), h('small', null, r.how ? from(r.how[1], S, own) : [how.length ? L('الغالب بهذا القطر، والمصدر لا يذكرها. ', 'The usual way at this diameter; the source does not say. ') : L('كل الطرق ممكنة بهذا القطر، والمصدر لا يذكرها. ', 'Every way is possible at this diameter; the source does not say. '), from(w.f.guideSrc.make, S)]))],
      (!plan || r.build?.length) && row(L('المنفّذ', 'Laid by'), r.build, L('غير معلن', 'Not disclosed')),
      r.care === 'run' && !off && !soon && !plan ? row(L('المشغّل والصيانة', 'Run and maintained by'), r.run, L('غير معلن', 'Not disclosed'))
        : [(!plan || r.run?.length) && row(off ? L('آخر مشغّل', 'Last operator') : soon || plan ? L('سيشغّله', 'Will be run by') : L('المشغّل', 'Operator'), r.run, L('غير معلن', 'Not disclosed')), !plan && row(L('الصيانة', 'Maintenance'), care ?? undefined, soon ? L('لم يبدأ تشغيله بعد.', 'Not in service yet.') : off ? L(`${lifeOf(life)}، ولا صيانة معلنة.`, `${lifeOf(life)}; no maintenance announced.`) : r.run?.length ? L('على المشغّل عادةً. لم نجد من يسمّي شركة صيانة لهذا الخط.', 'Usually the operator’s job. We found nobody naming a maintenance company for this line.') : L('غير معلن', 'Not disclosed'))],
      r.differ && [h('dt'), h('dd', null, h('small', null, L('المصادر تختلف في المشغّل.', 'Sources differ on the operator.')))],
      r.check?.length ? row(L('الفحص', 'Inspection'), r.check, null) : null,
      r.log?.length ? [h('dt', null, L('سجل الخط', 'History')), h('dd', null, r.log.slice().reverse().map(([d, t, s]) => h('div.who', null, h('b', null, ltr(tr(d))), h('small', null, tr(t), ' ', from(s, S, own)))))] : null),
    r.note && h('p.note', null, tr(r.note[0]), r.note[1].length > 0 && [' ', from(r.note[1], S, own)]),
    guess && h('p.fine', null, L('«استنتاج»: الشركة معروفة من مهامها أو من موقع الخط، والمصدر لا يسمّي هذا الخط.', '“Inferred”: the company is known from its duties or from where the line runs; the source does not name this line.')));
}

// ---------------------------------------------------------------- on the card of a company
export function firmOf(app: App, w: Work, f: Firm): Kid {
  const t = TABS.filter((x) => f.did?.[x]); if (!t.length) return null;
  return [
    h('h3', null, L('عملها في أنابيب العراق', 'Its work on Iraq’s pipelines')), h('dl', null, t.map((x) => [h('dt', null, L(...VERB[x])), h('dd', null, tr(f.did![x]!))])),
    t.map((x) => { const l = w.linesOf(f.id, x).sort((a, b) => w.km(b) - w.km(a)), g = l.filter((i) => w.guessed(f.id, x, i)).length; return l.length > 0 && [h('h3', null, `${{ make: L('خطوط صنعت أنابيبها', 'Lines whose pipes it made'), build: L('خطوط نفّذتها', 'Lines it laid'), care: L('خطوط تشغّلها أو تصونها', 'Lines it runs or maintains'), check: L('خطوط فحصتها', 'Lines it inspected') }[x]} (${l.length})`), g > 0 && h('p.fine', { style: { margin: '-2px 0 8px' } }, x === 'check' ? L(`${g === l.length ? 'الربط' : 'بعض الربط'} بالخط استنتاج من المكان والقطر أو الطول، فالمصدر لا يسمّيه.`, `${g === l.length ? 'Tied' : 'Partly tied'} to the line by its place and its size or length; the source does not name it.`) : g === l.length ? L('استنتاج من مهامها، فالمصادر لا تسمّي هذه الخطوط.', 'Inferred from its duties; the sources do not name these lines.') : L(`${g} منها استنتاج من مهامها، فالمصادر لا تسمّيها.`, `${g} of them inferred from its duties; the sources do not name them.`)), h('div.list', null, l.slice(0, 14).map((i) => pipeRow(app, i, w.km(i) ? 'IRQ' : null))), l.length > 14 && h('p.fine', null, L(`و${l.length - 14} غيرها، كلها مضاءة على الخريطة بزر «أظهر خطوطها فقط».`, `And ${l.length - 14} more, all lit on the map by “Show only its lines”.`))]; }),
    f.s?.length ? h('div.srcs', null, L('مصادر العمل في العراق: ', 'Sources for its work in Iraq: '), from(f.s, w.f.src)) : null,
  ];
}
