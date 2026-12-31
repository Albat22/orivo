import type { App } from '../app';
import { L, lang, nm, nm2 } from '../core/lang';
import { KEYS, M3, givesOf, holdsOf, size, stateOf, type Ground, type Kind, type Name2, type Pool, type Rock, type Src, type Tank, type Tie } from '../ground';
import { SECTIONS } from '../sections';
import { commas, latlon, pipeRow, refs, type Card } from './cards';
import { big, copy, fig, fold, h, icon, ltr, n1, num, svg, type Kid } from './dom';
import { give } from './export';

const under = { 'text-decoration': 'underline', 'text-underline-offset': '3px' };
const color = (x: Tank | Pool) => SECTIONS[KEYS['holds' in x ? 'tank' : 'pool']].cls['holds' in x ? { crude: 0, mixed: 0, products: 1, lpg: 2 }[x.holds] : { oil: 0, gas: 1, both: 2 }[x.gives]].c;
const from = (g: Ground, k: Src): Kid => { const l = refs(k, g.f.src); return l.length ? h('span.from', null, commas(l)) : null; };
const none = () => h('span.none', null, L('غير معلن', 'Not published'));
const bbl = (v: number) => fig(big(v)), m3 = (v: number) => `${big(v * M3)} ${L('م³', 'm³')}`, deep = (d: number[]) => `${d.map((x) => num(Math.round(x))).join('–')} ${L('م', 'm')}`;
const ROLE = { built: ['بناها', 'Built by'], designed: ['صمّمها', 'Designed by'], supplied: ['جهّزها', 'Supplied by'], repaired: ['أعاد تأهيلها', 'Repaired by'], expanded: ['وسّعها', 'Expanded by'] } as const;
const two = (p: Name2) => L(p[0], p[1]);

export const groundCard = (app: App, g: Ground, t: Kind, id: string): Card => (t === 'tank' ? tankCard(app, g, g.tank(id)!) : poolCard(app, g, g.pool(id)!));
const crumb = (app: App, t: Kind) => h('button', { onclick: () => app.open('ground:' + t), style: under }, t === 'tank' ? L('خزانات النفط', 'Oil tanks') : L('الحقول الأرضية', 'Reservoirs'));
/** a term and its value; without one the card says that nobody published it */
const row = (k: string, v: Kid, s: Kid = null): Kid => [h('dt', null, k), h('dd', null, v || none(), s && h('small', null, s))];
const maybe = (k: string, v: Kid, s: Kid = null): Kid => (v ? row(k, v, s) : null);

function pipesOf(app: App, g: Ground, x: Tank | Pool): Kid {
  const st = app.store, way = (d: Tie[1]) => ({ in: L('يصبّ هنا', 'Comes in'), out: L('يخرج من هنا', 'Goes out'), both: L('يدخل ويخرج', 'In and out'), '': '' })[d], seen = x.pipes.filter((p) => st.has(p[0]));
  return [
    h('h3', null, L('الأنابيب المتصلة', 'Connected pipelines')),
    seen.length > 0 && h('div.list', null, seen.map(([i, d, guess, s]) => { const r = pipeRow(app, i), say = h('small', null, way(d), guess ? [way(d) && ' · ', h('i.guess', { title: L('المصدر لا يذكر هذا الاتصال', 'No source states this link') }, L('استنتاج من المسار', 'Read off the route'))] : null); r.querySelector('span')!.append(say); return s.length ? [r, h('p.fine.under', null, from(g, s))] : r; })),
    x.more?.map(([ar, en, s]) => h('p.fine', null, L(ar, en), ' ', from(g, s), ' ', L('ليس على الخريطة.', 'Not on the map.'))),
    !seen.length && !x.more?.length && h('p', null, L('لم نجد مصدرًا يسمّي أنبوبًا متصلًا به.', 'We found no source that names a pipeline connected to it.')),
  ];
}
const facts = (g: Ground, x: Tank | Pool): Kid => x.facts?.length ? [h('h3', null, L('معلومات أخرى', 'Also known')), h('ul.facts', null, x.facts.map(([ar, en, s]) => h('li', null, L(ar, en), ' ', from(g, s))))] : null;
const place = (x: Tank | Pool): Kid => row(L('الموقع', 'Location'), x.at && copy(latlon(x.at[0], x.at[1])), x.rough ? L('تقريبي: المعروف هو المدينة أو الحقل فقط.', 'Approximate: only the town or the field is known.') : null);
const acts = (app: App, x: Tank | Pool) => { const l = x.pipes.map((p) => p[0]).filter((i) => app.store.has(i)); return [
  l.length > 0 && h('button.main', { onclick: () => { app.look.only = new Set(l); app.apply(); app.fitAll(l); } }, icon('pipe', 18), L('أظهر أنابيبه', 'Show its pipelines')),
  x.site !== undefined && app.store.hasSite(x.site) && h('button', { onclick: () => app.select({ t: 'fac', i: x.site! }) }, L('بيانات الموقع', 'About the site'))]; };

function tankCard(app: App, g: Ground, x: Tank): Card {
  const mk = x.mk ?? [];
  return {
    kind: [crumb(app, 'tank'), ' · ', holdsOf(x.holds), stateOf(x.st) && ` · ${stateOf(x.st)}`], color: color(x), title: nm(x), en: nm2(x), acts: acts(app, x),
    body: [
      (x.cap || x.n || x.y) && h('div.lead', null, x.cap && h('div', null, h('b', null, bbl(x.cap[0])), L(`برميل، أي ${m3(x.cap[0])}`, `barrels, or ${m3(x.cap[0])}`)), x.n && h('div', null, h('b', null, num(x.n[0])), x.n[0] === 1 ? L('خزان', 'tank') : L('خزان', 'tanks')), x.y && h('div', null, h('b', null, String(x.y[0])), L('دخل الخدمة', 'in service since'))),
      x.grp?.length ? farm(x) : null,
      h('dl', null,
        mk.length ? mk.map(([ar, en, r, y, what, s], i) => [h('dt', null, i && mk[i - 1][2] === r ? '' : L(ROLE[r][0], ROLE[r][1])), h('dd', null, h('b', null, L(ar, en)), y ? ` (${y})` : '', h('small', null, what ? [L(what[0], what[1]), ' '] : null, from(g, s)))]) : row(L('بناها', 'Built by'), null),
        row(L('سنة التشغيل', 'In service'), x.y && String(x.y[0]), x.y && from(g, x.y[1])), row(L('عدد الخزانات', 'Tanks'), x.n && num(x.n[0]), x.n && from(g, x.n[1])),
        row(L('السعة', 'Capacity'), x.cap && [big(x.cap[0]), L(' برميل', ' barrels')], x.cap && from(g, x.cap[1])),
        x.grp?.map(([n, v, d, hh, y, s]) => maybe(L('خزانات بقياس واحد', 'Tanks of one size'), [n ? L(`${n} × `, `${n} × `) : '', [v && `${num(Math.round(v))} ${L('م³', 'm³')}`, d && L(`قطر ${n1(d)} م`, `${n1(d)} m across`), hh && L(`ارتفاع ${n1(hh)} م`, `${n1(hh)} m high`), y && String(y)].filter(Boolean).join(L('، ', ', '))], from(g, s))),
        row(L('المشغّل', 'Operator'), x.op && L(x.op[0], x.op[1]), x.op && from(g, x.op[2])), place(x)),
      pipesOf(app, g, x), facts(g, x),
    ],
  };
}

/** the tanks of a farm from the side, all at one scale, a person beside them. Only sizes a source gives are drawn */
function farm(x: Tank): Kid {
  const all = x.grp!.filter((q) => q[2] > 0 || (q[1] > 0 && q[3] > 0)).map(([n, v, d, hh]) => { const w = d || Math.sqrt((v / hh) * (4 / Math.PI)); return { n: Math.max(1, n), d: w, h: hh || (v ? v / (Math.PI * w * w / 4) : 0) }; }).filter((q) => q.h > 0 && q.h < 40); if (!all.length) return null;
  const show = all.flatMap((q) => Array.from({ length: Math.min(q.n, Math.ceil(5 / all.length)) }, () => q)), gap = 9, wide = show.reduce((s, q) => s + q.d + gap, 12), k = 356 / wide, H = Math.max(...show.map((q) => q.h)) * k + 26, c = color(x); let at = 10;
  const parts: SVGElement[] = [];
  for (const q of show) { const X = at * k, W = q.d * k, T = H - 8 - q.h * k, e = Math.min(5, W * 0.05); at += q.d + gap;
    parts.push(svg('path', { d: `M${X} ${T}V${H - 8}H${X + W}V${T}`, fill: 'url(#tk)', stroke: 'var(--dim)', 'stroke-width': 0.8 }), svg('ellipse', { cx: X + W / 2, cy: T, rx: W / 2, ry: e, fill: c, 'fill-opacity': 0.55, stroke: c, 'stroke-width': 1 })); for (let i = 1; i < 5; i++) parts.push(svg('path', { d: `M${X} ${T + ((H - 8 - T) * i) / 5}h${W}`, stroke: '#0003', 'stroke-width': 0.7 })); }
  const man = 1.75 * k; parts.push(svg('path', { d: `M${4 * k} ${H - 8}v${-man}`, stroke: 'var(--gyp)', 'stroke-width': Math.max(1.4, man * 0.3), 'stroke-linecap': 'round' }));
  return h('figure.farm', null, svg('svg', { viewBox: `0 0 356 ${H.toFixed(1)}`, role: 'img', 'aria-label': L('الخزانات من الجانب بمقياس واحد', 'The tanks from the side, at one scale') }, svg('defs', {}, svg('linearGradient', { id: 'tk' }, ...[[0, '#5d6866'], [0.3, '#d9d7cb'], [0.62, '#93998f'], [1, '#3c4644']].map(([o, s]) => svg('stop', { offset: o, 'stop-color': s })))), svg('path', { d: `M0 ${H - 7.5}H356`, stroke: 'var(--line)', 'stroke-width': 1.5 }), ...parts),
    h('figcaption', null, L(`الخزانات بمقياسها الحقيقي، وبجانبها إنسان.${show.length < all.reduce((s, q) => s + q.n, 0) ? ' بعضها فقط مرسوم.' : ''}`, `The tanks to scale, with a person beside them.${show.length < all.reduce((s, q) => s + q.n, 0) ? ' Only some are drawn.' : ''}`)));
}

function poolCard(app: App, g: Ground, x: Pool): Card {
  return {
    kind: [crumb(app, 'pool'), ' · ', givesOf(x.gives), stateOf(x.st) && ` · ${stateOf(x.st)}`], color: color(x), title: nm(x), en: nm2(x), acts: acts(app, x),
    body: [
      (x.res || x.all || x.gas || x.found) && h('div.lead', null, x.res ? h('div', null, h('b', null, bbl(x.res[0])), L('برميل قابل للاستخراج', 'barrels recoverable')) : x.all ? h('div', null, h('b', null, bbl(x.all[0])), L('برميل في باطن الأرض', 'barrels in place')) : x.gas && h('div', null, h('b', null, bbl(x.gas[0])), L('م³ من الغاز', 'm³ of gas')), x.found && h('div', null, h('b', null, String(x.found[0] || '—')), L('اكتُشف', 'discovered')), x.rocks.length > 0 && h('div', null, h('b', null, num(x.rocks.length)), L('تكوين منتج', x.rocks.length === 1 ? 'producing formation' : 'producing formations'))),
      log(x),
      h('dl', null,
        row(L('المكتشف', 'Discovered by'), x.found && (x.found[1] || x.found[2]) && [h('b', null, L(x.found[1], x.found[2])), x.found[0] ? ` (${x.found[0]})` : ''], x.found && [x.found[0] && !(x.found[1] || x.found[2]) ? L(`اكتُشف سنة ${x.found[0]}. `, `Found in ${x.found[0]}. `) : null, from(g, x.found[3])]), row(L('أول إنتاج', 'First output'), x.first && String(x.first[0]), x.first && from(g, x.first[1])),
        row(L('المشغّل', 'Operator'), x.op && L(x.op[0], x.op[1]), x.op && from(g, x.op[2])),
        maybe(L('الاحتياطي القابل للاستخراج', 'Recoverable reserves'), x.res && [big(x.res[0]), L(' برميل', ' barrels')], x.res && from(g, x.res[1])), maybe(L('النفط في باطن الأرض', 'Oil in place'), x.all && [big(x.all[0]), L(' برميل', ' barrels')], x.all && from(g, x.all[1])), maybe(L('الغاز', 'Gas'), x.gas && [big(x.gas[0]), L(' م³', ' m³')], x.gas && from(g, x.gas[1])), place(x)),
      x.rocks.length > 0 && [h('h3', null, L('الصخور التي تحمل النفط والغاز', 'The rocks that hold the oil and gas')), x.rocks.map((r) => h('section.rock', null, h('h4', null, nm(r)), h('dl', null,
        maybe(L('العمر', 'Age'), r.age && two(r.age)), maybe(L('نوع الصخر', 'Rock'), r.of && two(r.of)), maybe(L('العمق', 'Depth'), r.d?.length && deep(r.d)), maybe(L('السماكة', 'Thickness'), r.thick && `${n1(r.thick)} ${L('م', 'm')}`),
        maybe(L('المسامية', 'Porosity'), r.por && `${n1(r.por)}${L('٪', '%')}`), maybe(L('النفاذية', 'Permeability'), r.perm && `${num(r.perm)} ${L('ملي دارسي', 'millidarcies')}`), maybe(L('كثافة النفط', 'Oil gravity'), r.api && ltr(`${n1(r.api)}° API`)), maybe(L('الكبريت', 'Sulphur'), r.s && `${n1(r.s)}${L('٪', '%')}`)), from(g, r.src)))],
      pipesOf(app, g, x), facts(g, x),
    ],
  };
}
/** a cut through the field: rock folded into a dome, with the oil caught under its top. The rocks lie at the depths the sources give; the fold is drawn, not measured */
function log(x: Pool): Kid {
  const r = x.rocks.filter((q): q is Rock & { d: number[] } => !!q.d?.length).sort((a, b) => a.d[0] - b.d[0]), known = r.length > 0, rtl = lang === 'ar', W = 356, A = known ? 52 : 12, B = known ? 244 : 344, M = (A + B) / 2, OIL = '#ff9e26', GAS = '#54a8ff', WATER = '#2f6d8f', c = x.gives === 'gas' ? GAS : OIL, X = (v: number) => (rtl ? W - v : v);
  const amp = known ? 34 : 74, half = (B - A) / 2, end = known ? Math.max(...r.map((q) => q.d[q.d.length - 1])) * 1.12 : 1, H = known ? Math.max(220, r.length * 30 + 80) : 196, Y = (m: number) => 16 + (m / end) * (H - 24 - amp);
  /** a bed between two heights at the crest, as far from the middle as `w` */
  const bed = (a: number, b: number, w: number, fill: string, o = 1) => { const f = w / half, s = amp * f * f, l = X(M - w), q = X(M + w); return svg('path', { d: `M${l} ${a + s}Q${X(M)} ${a - s} ${q} ${a + s}V${b + s}Q${X(M)} ${b - s} ${l} ${b + s}Z`, fill, 'fill-opacity': o }); };
  const word = (t: string, px: number, y: number, a: 'start' | 'middle' | 'end', o: Record<string, any> = {}) => { const e = svg('text', { x: X(px), y, 'text-anchor': a, direction: rtl ? 'rtl' : 'ltr', 'font-size': 13, fill: 'var(--gyp)', ...o }); e.textContent = t; return e; };
  const TONE = ['#6b5a45', '#7d6a50', '#5b5148', '#8a7354', '#655747'], id = 'cut-' + x.id, all: SVGElement[] = [], over: SVGElement[] = [];
  for (let k = 0, y = 16 - amp; y < H; k++, y += known ? 21 : 26) all.push(bed(y, y + (known ? 21 : 26) + 0.5, half, TONE[k % 5]));
  if (known) {
    const step = [100, 200, 500, 1000, 2000].find((s) => end / s <= 6) ?? 2000; for (let m = step; m < end; m += step) over.push(svg('path', { d: `M${X(A - 5)} ${Y(m)}H${X(A)}`, stroke: 'var(--mut)', 'stroke-width': 1 }), word(num(m), A - 9, Y(m) + 4, 'end', { 'font-size': 11, fill: 'var(--mut)' }));
    let last = -99; for (const q of r) {
      const a = Y(q.d[0]), b = Math.max(a + 5, q.d.length > 1 ? Y(q.d[1]) : q.thick ? Y(q.d[0] + q.thick) : 0), y = Math.max(last + 18, (a + b) / 2 + 6); last = y;
      all.push(bed(a - 2.5, a, half, '#1d1916'), bed(a, b, half, WATER), bed(a, b, half * 0.62, c)); if (x.gives === 'both') all.push(bed(a, b, half * 0.22, GAS));
      over.push(svg('path', { d: `M${X(M + half * 0.5)} ${(a + b) / 2 + amp * 0.2}L${X(B + 4)} ${y - 4}`, stroke: 'var(--gyp)', 'stroke-opacity': 0.75, fill: 'none', 'stroke-width': 1 }), word(nm(q).replace(/ Formation|^تكوين /g, '').split(/[,،(]/)[0].trim(), B + 8, y, 'start'));
    }
  } else {
    // nothing is published about the depth: only how such a trap works
    const top = 62, level = 132, g = svg('g', { 'clip-path': `url(#${id}-r)` }, svg('rect', { x: 0, y: 0, width: W, height: H, fill: WATER }), svg('rect', { x: 0, y: 0, width: W, height: level, fill: c }), ...(x.gives === 'both' ? [svg('rect', { x: 0, y: 0, width: W, height: 96, fill: GAS })] : []));
    all.push(bed(top - 14, top, half, '#1d1916'), svg('clipPath', { id: id + '-r' }, bed(top, top + 88, half, '#fff')), g);
    if (x.gives === 'both') over.push(word(L('غاز', 'Gas'), M + 34, 88, 'middle', { fill: '#06202f', 'font-weight': 600 })); over.push(word(x.gives === 'gas' ? L('غاز', 'Gas') : L('نفط', 'Oil'), M + 34, 118, 'middle', { fill: '#2b1600', 'font-weight': 600 }), word(L('ماء', 'Water'), M + 34, 146, 'middle'), word(L('صخر كتيم', 'Tight rock'), M + 58, 40, 'middle'));
  }
  const foot = known ? Y(r[r.length - 1].d[0]) + 4 : 110;
  return h('figure.well', null, svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L('مقطع في الحقل', 'A cut through the reservoir') }, svg('clipPath', { id }, svg('rect', { x: Math.min(X(A), X(B)), y: 16, width: B - A, height: H - 24, rx: 4 })), svg('g', { 'clip-path': `url(#${id})` }, ...all), ...over, svg('path', { d: `M${X(M)} 3V${foot}`, stroke: '#f4efe4', 'stroke-width': 3 }), svg('path', { d: `M${X(A - 8)} 16H${X(B + 8)}`, stroke: '#cdbb93', 'stroke-width': 2 })),
    h('figcaption', null, known ? L('العمق بالمتر كما ورد في المصدر، من سطح الأرض أو من مستوى البحر. شكل القبة وتوزيع النفط والغاز والماء فيها رسم توضيحي.', 'Depth in metres as the source gives it, from the surface or from sea level. The dome, and where oil, gas and water sit in it, are only drawn.') : L('رسم توضيحي: لم نجد عمقًا منشورًا لهذا الحقل.', 'A drawing of how it works: we found no published depth for this one.')));
}
/** a small reservoir: rock folded over oil, gas or both, on water */
export const dome = (gives: Pool['gives']) => svg('svg', { viewBox: '0 0 22 16', width: 22, height: 16, 'aria-hidden': 'true' }, svg('path', { d: 'M0 15V10Q11-7 22 10V15Z', fill: '#c9a477' }), svg('path', { d: 'M0 15V13Q11-3 22 13V15Z', fill: '#2f6d8f' }), svg('path', { d: 'M2.700 10.500Q11 0 19.300 10.500Z', fill: gives === 'gas' ? '#54a8ff' : '#ff9e26' }), ...(gives === 'both' ? [svg('path', { d: 'M5.500 7.800Q11 2.700 16.500 7.800Z', fill: '#54a8ff' })] : []));
/** the sign of a thing in a list: a dot for tanks, a small dome for a reservoir */
const sign = (x: Tank | Pool): Kid => ('holds' in x ? h('i.dot', { style: { '--c': color(x) } }) : h('i.dome', { title: givesOf(x.gives) }, dome(x.gives)));

// ---------------------------------------------------------------- the section with both lists
let word = '', order: 'size' | 'year' | 'name' = 'size';
export function groundPanel(app: App, g: Ground, t: Kind): Card {
  const all = g.list(t), tanks = g.f.tanks, pools = g.f.pools, year = (x: Tank | Pool) => ('holds' in x ? x.y?.[0] : x.found?.[0]) || 0, key = (x: Tank | Pool) => ('holds' in x ? x.cap?.[0] : x.res?.[0] ?? x.all?.[0]) ?? 0;
  const who = (x: Tank | Pool) => ('holds' in x ? [...new Set((x.mk ?? []).map((m) => L(m[0], m[1])))].slice(0, 2).join(L('، ', ', ')) : x.found ? L(x.found[1], x.found[2]) : '');
  const box = h('div.list'), count = h('p.fine', { 'aria-live': 'polite' });
  const draw = () => {
    const f = fold(word), l = all.filter((x) => !f || fold(`${x.ar} ${x.en} ${'holds' in x ? (x.mk ?? []).map((m) => m[0] + ' ' + m[1]).join(' ') : `${x.found?.[1]} ${x.found?.[2]} ${x.rocks.map((r) => r.ar + ' ' + r.en).join(' ')}`}`).includes(f));
    l.sort((a, b) => (order === 'name' ? nm(a).localeCompare(nm(b), L('ar', 'en')) : order === 'year' ? (year(a) || 9999) - (year(b) || 9999) : key(b) - key(a)) || size(b) - size(a));
    box.replaceChildren(...l.map((x) => h('button', { onclick: () => app.select({ t, id: x.id }) }, sign(x), h('span', null, nm(x), h('small', null, [who(x) || (t === 'tank' ? L('الباني غير معلن', 'Builder not published') : L('المكتشف غير معلن', 'Discoverer not published')), year(x) || null].filter(Boolean).join(L('، ', ', ')))), h('em', null, key(x) ? [big(key(x)), L(' ب', ' bbl')] : ''))));
    count.textContent = l.length ? '' : L('لا شيء بهذا الاسم هنا.', 'Nothing by that name here.');
  };
  const q = h('input', { type: 'search', class: 'field', value: word, placeholder: t === 'tank' ? L('ابحث بالاسم أو الشركة', 'Find by name or company') : L('ابحث بالحقل أو التكوين', 'Find by field or formation'), 'aria-label': L('بحث في القائمة', 'Search the list') }); q.addEventListener('input', () => { word = q.value; draw(); });
  const pick = h('div.chips', { role: 'group', 'aria-label': L('الترتيب', 'Order') }, ([['size', L('الأكبر', 'Largest')], ['year', L('الأقدم', 'Oldest')], ['name', L('الاسم', 'Name')]] as const).map(([k, n]) => h('button', { 'aria-pressed': String(k === order), onclick: (e: Event) => { order = k; for (const b of pick.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(); } }, n)));
  const tab = (k: Kind, name: string, n: number) => h('button', { role: 'tab', 'aria-selected': String(k === t), onclick: () => { if (k !== t) { word = ''; app.groundTab(k); } } }, h('span', null, name), h('em', null, h('b', null, String(n)))), on = app.secs.has(KEYS[t]);
  const known = tanks.filter((x) => x.mk?.length).length; draw();
  return {
    kind: [h('button', { onclick: () => app.open('iraq'), style: under }, L('ملف العراق', 'Iraq file'))], title: t === 'tank' ? L('خزانات النفط في العراق', 'Oil tanks in Iraq') : L('الحقول الأرضية في العراق', 'Reservoirs of Iraq'),
    body: [
      h('div.tabs.pair2', { role: 'tablist', 'aria-label': L('فوق الأرض أو تحتها', 'Above or below the ground') }, tab('tank', L('الخزانات', 'Tanks'), tanks.length), tab('pool', L('الحقول الأرضية', 'Reservoirs'), pools.length)),
      h('p.said', null, t === 'tank' ? L(`من بنى الخزانات ومتى، وكم تسع، وأي أنبوب يصلها. وجدنا اسم الشركة في ${known} من ${tanks.length} موقعًا.`, `Who built the tanks and when, how much they hold, and which pipeline reaches them. We found the company’s name for ${known} of ${tanks.length} places.`) : L('من اكتشف كل حقل ومتى، والصخور التي تحمل نفطه وعمقها، والأنبوب الذي يخرج منه.', 'Who found each field and when, the rocks that hold its oil and how deep they lie, and the pipeline that leaves it.')),
      h('button.switch', { role: 'switch', 'aria-checked': String(on), onclick: () => app.toggleSec(KEYS[t]) }, t === 'tank' ? L('الخزانات على الخريطة', 'Tanks on the map') : L('الحقول الأرضية على الخريطة', 'Reservoirs on the map')),
      q, pick, count, box,
      h('div.acts', { style: { 'margin-top': '16px' } }, h('button', { onclick: () => table(g, t) }, icon('down', 18), L('جدول Excel', 'Spreadsheet'))),
      h('p.fine', null, L('«غير معلن» تعني أننا لم نجد مصدرًا منشورًا. القائمة ناقصة بطبيعتها. جُمعت في ', '“Not published” means we found no published source. The list is incomplete by nature. Collected on '), ltr(g.f.date), '.'),
    ],
  };
}
function table(g: Ground, t: Kind) {
  const q = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }, web = (...k: (Src | undefined)[]) => [...new Set(k.flatMap((x) => x ?? []))].map((k) => g.f.src[k]?.[1]).filter(Boolean).join(' ');
  const rows = t === 'tank' ? [[L('الموقع', 'Place'), L('الاسم الآخر', 'Other name'), L('يخزن', 'Holds'), L('الحالة', 'Status'), L('الشركات', 'Companies'), L('سنة التشغيل', 'In service'), L('عدد الخزانات', 'Tanks'), L('السعة، برميل', 'Capacity, barrels'), L('المشغّل', 'Operator'), L('خط العرض', 'Latitude'), L('خط الطول', 'Longitude'), L('المصادر', 'Sources')], ...g.f.tanks.map((x) => [nm(x), nm2(x), holdsOf(x.holds), stateOf(x.st), (x.mk ?? []).map((m) => `${L(ROLE[m[2]][0], ROLE[m[2]][1])}: ${L(m[0], m[1])}${m[3] ? ` (${m[3]})` : ''}`).join('; '), x.y?.[0], x.n?.[0], x.cap?.[0], x.op && L(x.op[0], x.op[1]), x.at?.[1], x.at?.[0], web(...(x.mk ?? []).map((m) => m[5]), x.y?.[1], x.n?.[1], x.cap?.[1], x.op?.[2])])]
    : [[L('الحقل', 'Field'), L('الاسم الآخر', 'Other name'), L('المادة', 'Gives'), L('الحالة', 'Status'), L('المكتشف', 'Discovered by'), L('سنة الاكتشاف', 'Discovered'), L('أول إنتاج', 'First output'), L('المشغّل', 'Operator'), L('الاحتياطي، برميل', 'Reserves, barrels'), L('التكوينات', 'Formations'), L('خط العرض', 'Latitude'), L('خط الطول', 'Longitude'), L('المصادر', 'Sources')], ...g.f.pools.map((x) => [nm(x), nm2(x), givesOf(x.gives), stateOf(x.st), x.found && L(x.found[1], x.found[2]), x.found?.[0] || '', x.first?.[0], x.op && L(x.op[0], x.op[1]), x.res?.[0], x.rocks.map((r) => nm(r) + (r.d?.length ? ` ${deep(r.d)}` : '')).join('; '), x.at?.[1], x.at?.[0], web(x.found?.[3], x.first?.[1], x.op?.[2], x.res?.[1], ...x.rocks.map((r) => r.src))])];
  give(`orivo-iraq-${t === 'tank' ? 'tanks' : 'reservoirs'}.csv`, new Blob(['\ufeff', rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' }));
}
/** on the card of a line or of a site: the tanks and reservoirs that belong to it */
export function heldBy(app: App, g: Ground | null, l: { t: Kind; id: string }[]): Kid {
  if (!g || !l.length) return null;
  return [h('h3', null, L('خزانات وحقول متصلة', 'Tanks and reservoirs on it')), h('div.list', null, l.map(({ t, id }) => { const x = g.get(t, id)!; return h('button', { onclick: () => app.select({ t, id }) }, sign(x), h('span', null, nm(x)), h('em', null, t === 'tank' ? L('خزانات', 'Tanks') : L('حقل', 'Reservoir'))); }))];
}
