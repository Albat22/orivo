import type { App } from '../app';
import { LIFE_AR, type Srcs } from '../store';
import { inches, TABS, TAB_AR, type Firm, type Part, type Tab, type Work } from '../work';
import { pipeRow, refs, type Card } from './cards';
import { h, ltr, num, svg, type Kid } from './dom';

const under = { 'text-decoration': 'underline', 'text-underline-offset': '3px' };
const km = (v: number) => `${num(Math.round(v))} كم`;
/** source links in one quiet line; `own` holds what only a certain line has: its page at GEM, its way at OpenStreetMap */
const from = (keys: string[], S: Srcs, own: Srcs = {}): Kid => {
  const l = refs(keys, { ...S, ...own }).filter((a) => a !== null), names = l.map((a) => a.textContent);
  l.forEach((a, i) => { const n = names.slice(0, i).filter((t) => t === names[i]).length; if (n) a.append(` ${n + 1}`); });   // two pages of one site
  return l.length ? h('span.from', null, l.flatMap((a, i) => (i ? ['، ', a] : [a]))) : null;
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
const HOW: Record<string, string> = { smls: 'بلا لحام', erw: 'لحام كهربائي', lsaw: 'قوس مغمور، درزة طولية', ssaw: 'قوس مغمور، درزة حلزونية' };
const howBySize = (d: [number, number] | null) => (!d ? null : d[0] > 24 ? ['lsaw', 'ssaw'] : d[1] < 16 ? ['smls', 'erw'] : []);
/** the same in a few words, for lines outside Iraq */
export const madeOf = (gem?: string, tag?: string): Kid => { const k = howBySize(inches(gem, tag)); return k?.length ? [k[0] === 'smls' ? 'بلا لحام أو بلحام كهربائي' : 'لحام بالقوس المغمور، بدرزة طولية أو حلزونية', h('small', null, 'الغالب بهذا القطر، والمصدر لا يذكرها.')] : null; };

// ---------------------------------------------------------------- the panel
const VERB: Record<Tab, string> = { make: 'الصنع', build: 'المدّ', care: 'التشغيل والصيانة', check: 'الفحص' };
export function workPanel(app: App, w: Work, t: Tab): Card {
  const all = w.built, F = w.f, c = Object.fromEntries(TABS.map((x) => [x, w.cover(x)])) as Record<Tab, [number, number]>, firms = w.list(t), on = firms.filter((x) => w.linesOf(x.id, t).length), off = firms.filter((x) => !w.linesOf(x.id, t).length);
  const say: Record<Tab, string> = {
    make: `نعرف من صنع أنابيب ${km(c.make[0])}. الأخبار تذكر المقاول عادةً ولا تذكر المصنع، لذلك يبقى أكثر الشبكة بلا اسم.`,
    build: `المصادر تسمّي من مدّ ${km(c.build[0])}، ونستنتجه في ${km(c.build[1])}.`,
    care: `الشركة التي تشغّل الخط هي التي تصونه عادةً. المصادر تسمّيها في ${km(c.care[0])}، ونستنتجها من مهامها في ${km(c.care[1])}.`,
    check: 'الفحص من داخل الأنبوب أقل الأعمال إعلانًا. هذا كل ما وجدناه، ولم نجد عقدًا معلنًا في 2026.',
  };
  const line = (x: Firm) => { const l = w.linesOf(x.id, t), v = w.kmOf(x.id, t); return h('button', { onclick: () => app.select({ t: 'company', id: x.id }, !l.length) }, h('span', null, x.ar, h('small', null, x.did![t])), h('em', null, v ? km(v) : '', h('small', null, app.store.ar(x.c)))); };
  const news = F.news.filter((n) => n[0] === t);
  return {
    kind: [h('button', { onclick: () => app.open('iraq'), style: under }, 'ملف العراق'), ' · أنابيب النفط والغاز'], title: 'شركات الأنابيب في العراق',
    body: [
      h('div.tabs', { role: 'tablist', 'aria-label': 'ماذا عملت الشركة' }, TABS.map((x) => h('button', { role: 'tab', 'aria-selected': String(x === t), onclick: () => x !== t && app.workTab(x) }, h('span', null, TAB_AR[x]), h('em', null, h('b', null, num(Math.round(c[x][0] + c[x][1]))), ` كم · ${w.list(x).length} شركة`), h('i', { style: { '--a': `${(c[x][0] / all) * 100}%`, '--b': `${((c[x][0] + c[x][1]) / all) * 100}%` } })))),
      h('p.fine', { style: { 'margin-top': '10px' } }, `كل شريط من ${km(all)}، أي كل ما بُني أو يُبنى في العراق هنا. الخافت منه استنتاج من مهام الشركة.`),
      h('p.said', null, say[t]),
      h('div.list.firms', null, on.map(line)),
      off.length > 0 && [h('h3', null, 'أعمال لم يُذكر خطها'), h('div.list.firms', null, off.map(line))],
      (t === 'make' || t === 'care') && [h('h3', null, t === 'make' ? 'كيف يُصنع الأنبوب' : 'كيف يُصان الأنبوب'), h('div.how', null, F.guide[t].map(([id, title, text]) => h('figure', null, art(id), h('figcaption', null, h('b', null, title), text)))), h('p.fine', null, 'المصدر: ', from(F.guideSrc[t], F.src))],
      news.length > 0 && [h('h3', null, t === 'make' ? 'معامل أُعلنت وموردون' : t === 'care' ? 'أعمال صيانة معلنة' : 'مناقصات'), h('dl', null, news.map(([, d, x, s]) => [h('dt', null, d ? ltr(d) : 'دون تاريخ'), h('dd', null, x, h('small', null, from(s, F.src)))]))],
      h('p.fine', null, '«غير معلن» على بطاقة الخط تعني أننا لم نجد مصدرًا منشورًا. روجعت المعلومات في ', ltr(F.date), '.'),
    ],
  };
}

// ---------------------------------------------------------------- on the card of a line
export interface Facts { gem?: string; wiki?: string; way?: number; dia?: string; tag?: string }
/** who made, laid, runs, maintains and inspects this line; null when it is not one of Iraq's */
export function crewOf(app: App, w: Work, i: number, x: Facts): Kid {
  const r = w.row(i); if (!r) return null;
  const S = w.f.src, life = +app.store.pipes.l[i], own: Srcs = { ...(x.wiki ? { gem: [`Global Energy Monitor — ${x.gem}`, x.wiki] as [string, string] } : {}), ...(x.way ? { osm: [`OpenStreetMap — way ${x.way}`, `https://www.openstreetmap.org/way/${x.way}`] as [string, string] } : {}) };
  let guess = false;
  const who = (p: Part[]) => p.map(([id, note, s, g]) => { const f = w.firms.get(id); if (g) guess = true; return h('div.who', null, f ? h('button', { onclick: () => app.select({ t: 'company', id }) }, f.ar) : id, g ? h('i', { title: 'المصدر لا يسمّي هذا الخط' }, 'استنتاج') : null, (note || s.length > 0) && h('small', null, note || null, note ? ' ' : null, from(s, S, own))); });
  const row = (k: string, p: Part[] | undefined, none: Kid) => [h('dt', null, k), h('dd', null, p?.length ? who(p) : h('span.none', null, none))];
  const how = r.how ? [r.how[0]] : howBySize(inches(x.dia, x.tag)), care = Array.isArray(r.care) ? r.care : null, off = life > 2, plan = life === 2, soon = life === 1;
  const known = r.make?.length || r.build?.length || r.run?.length;
  return h('section.crew', null,
    h('h3', null, 'الشركات وراء الخط', toWork(app, 'build', 'كل الشركات')),
    plan && h('p', null, known ? 'خط مقترح لم يُبنَ بعد.' : 'خط مقترح. لم تُعلن الشركات التي ستصنعه أو تنفّذه.'),
    (!plan || known) && h('dl', null,
      (!plan || r.make?.length) && row('صانع الأنابيب', r.make, 'غير معلن'),
      how && !plan && [h('dt', null, 'طريقة الصنع'), h('dd', null, how.length > 0 && h('div.types', null, how.map((k) => h('figure', null, art(k), h('figcaption', null, HOW[k])))), h('small', null, r.how ? from(r.how[1], S, own) : [how.length ? 'الغالب بهذا القطر، والمصدر لا يذكرها. ' : 'كل الطرق ممكنة بهذا القطر، والمصدر لا يذكرها. ', from(w.f.guideSrc.make, S)]))],
      (!plan || r.build?.length) && row('المنفّذ', r.build, 'غير معلن'),
      r.care === 'run' && !off && !soon && !plan ? row('المشغّل والصيانة', r.run, 'غير معلن')
        : [(!plan || r.run?.length) && row(off ? 'آخر مشغّل' : soon || plan ? 'سيشغّله' : 'المشغّل', r.run, 'غير معلن'), !plan && row('الصيانة', care ?? undefined, soon ? 'لم يبدأ تشغيله بعد.' : off ? `${LIFE_AR[life]}، ولا صيانة معلنة.` : r.run?.length ? 'على المشغّل عادةً. لم نجد من يسمّي شركة صيانة لهذا الخط.' : 'غير معلن')],
      r.differ && [h('dt'), h('dd', null, h('small', null, 'المصادر تختلف في المشغّل.'))],
      r.check?.length ? row('الفحص', r.check, null) : null,
      r.log?.length ? [h('dt', null, 'سجل الخط'), h('dd', null, r.log.slice().reverse().map(([d, t, s]) => h('div.who', null, h('b', null, ltr(d)), h('small', null, t, ' ', from(s, S, own)))))] : null),
    r.note && h('p.note', null, r.note[0], r.note[1].length > 0 && [' ', from(r.note[1], S, own)]),
    guess && h('p.fine', null, '«استنتاج»: الشركة معروفة من مهامها أو من موقع الخط، والمصدر لا يسمّي هذا الخط.'));
}

// ---------------------------------------------------------------- on the card of a company
export function firmOf(app: App, w: Work, f: Firm): Kid {
  const t = TABS.filter((x) => f.did?.[x]); if (!t.length) return null;
  return [
    h('h3', null, 'عملها في أنابيب العراق'), h('dl', null, t.map((x) => [h('dt', null, VERB[x]), h('dd', null, f.did![x])])),
    t.map((x) => { const l = w.linesOf(f.id, x).sort((a, b) => w.km(b) - w.km(a)), g = l.filter((i) => w.guessed(f.id, x, i)).length; return l.length > 0 && [h('h3', null, `${{ make: 'خطوط صنعت أنابيبها', build: 'خطوط نفّذتها', care: 'خطوط تشغّلها أو تصونها', check: 'خطوط فحصتها' }[x]} (${l.length})`), g > 0 && h('p.fine', { style: { margin: '-2px 0 8px' } }, g === l.length ? 'استنتاج من مهامها، فالمصادر لا تسمّي هذه الخطوط.' : `${g} منها استنتاج من مهامها، فالمصادر لا تسمّيها.`), h('div.list', null, l.slice(0, 14).map((i) => pipeRow(app, i, w.km(i) ? 'IRQ' : null))), l.length > 14 && h('p.fine', null, `و${l.length - 14} غيرها، كلها مضاءة على الخريطة بزر «أظهر خطوطها فقط».`)]; }),
    f.s?.length ? h('div.srcs', null, 'مصادر العمل في العراق: ', from(f.s, w.f.src)) : null,
  ];
}
