import { L, lang, far, U } from '../core/lang';
import { BARREL, holds, inches, wide, type Size } from '../size';
import { big, h, num, svg, type Kid } from './dom';

/** 1.02 with its unit in words, or 0.41–1.02 when the line has several sizes */
function across(s: Size): [string, string] {
  const a = s.od[0], b = s.od[s.od.length - 1], m = b >= 1000, f = (x: number) => (m ? (x / 1000).toFixed(2).replace(/0$/, '') : String(Math.round(x / 10)));
  return [f(a) === f(b) ? f(b) : `${f(a)}–${f(b)}`, m ? L('متر عرضًا', 'metres wide') : L('سم عرضًا', 'cm wide')];
}
const span = (s: Size) => { const v = s.unit === 'in' ? s.v : s.v.map((x) => Math.round(x / 25.4)), a = v[0], b = v[v.length - 1]; return a === b ? `${a}` : `${a}–${b}`; };
/** length, diameter, width: what everybody asks for first */
export const stats = (km: number, s: Size | null): Kid[] => [
  h('div', null, h('b', null, num(Math.round(far(km) * 10) / 10)), U('كم طولًا', 'km long')),
  s && h('div', null, h('b', null, span(s)), L('عقدة قطرًا', 'inches in diameter')),
  s && h('div', null, h('b', null, across(s)[0]), across(s)[1]),
];

export interface Paint { ink: string; steel: string[]; line: string; mut: string; gyp: string }
const PAGE: Paint = { ink: 'var(--ink)', steel: ['var(--line)', 'var(--dim)', 'var(--line)', 'var(--ink2)'], line: 'var(--line)', mut: 'var(--mut)', gyp: 'var(--gyp)' };
export const MAN = 1750, ART = { w: 356, h: 118, ground: 100, k: 80 / MAN };
/** The pipe beside a person, at one scale. A line of one size lies there as a pipe, one of several shows an end of each; an estimate is only dashed. */
export function sizeArt(od: number[], color: string, est = false, p: Paint = PAGE): SVGElement {
  const { w, h: H, ground: G, k } = ART, one = !est && od.length === 1, seen = od.length > 4 ? [od[0], od[od.length >> 1], od[od.length - 1]] : od, rs = seen.map((D) => Math.max(9, (D * k) / 2)), man = one ? w - 30 : (w + rs.reduce((s, r) => s + 2 * r + 14, 0) + 20) / 2, all: SVGElement[] = [], id = 'st' + Math.random().toString(36).slice(2, 7);
  const rtl = lang === 'ar', text = (x: number, y: number, t: string, a = 'middle', c = p.mut) => svg('text', { x, y, 'text-anchor': a === 'start' && rtl ? 'end' : a, fill: c, 'font-size': 11.5, 'font-family': "'Readex Pro Variable',sans-serif", direction: rtl ? 'rtl' : 'ltr' }, t);
  const ring = (x: number, D: number) => { const r = Math.max(1.5, (D * k) / 2), cy = G - r; return est ? [svg('circle', { cx: x, cy, r, fill: color, 'fill-opacity': 0.12, stroke: color, 'stroke-width': 1.3, 'stroke-dasharray': '4 3' })] : [svg('circle', { cx: x, cy, r, fill: `url(#${id})`, stroke: p.mut, 'stroke-width': 0.8 }), svg('circle', { cx: x, cy, r: r * 0.86, fill: p.ink }), svg('circle', { cx: x, cy, r: r * 0.86, fill: color, 'fill-opacity': 0.34 })]; };
  all.push(svg('defs', {}, svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, ...['0', '.3', '.62', '1'].map((o, i) => svg('stop', { offset: o, style: `stop-color:${p.steel[i]}` }))), svg('linearGradient', { id: id + 'f' }, svg('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0 }), svg('stop', { offset: 0.35, 'stop-color': '#fff' })), svg('mask', { id: id + 'm', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: w, height: H }, svg('rect', { width: w, height: H, fill: `url(#${id}f)` }))));
  // someone 1.75 m tall
  const y = G - MAN * k, u = (MAN * k) / 84;
  all.push(svg('g', { fill: p.gyp, 'fill-opacity': 0.9, transform: `translate(${man} ${y}) scale(${u})` }, svg('circle', { cx: 0, cy: 6.500, r: 6.200 }), svg('path', { d: 'M-6 15H6a5 5 0 0 1 5 5V44a2.600 2.600 0 0 1-5.200 0V25H5.200V81a3 3 0 0 1-5 2.200V52H-.2V83.200A3 3 0 0 1-5.200 81V25H-5.800V44A2.600 2.600 0 0 1-11 44V20a5 5 0 0 1 5-5z' })));
  if (one) {
    const D = Math.max(3, od[0] * k), r = D / 2, cy = G - r, x1 = w - 112 - r * 0.3, e = Math.max(1, r * 0.3), dim = x1 + e + 16, top = G - D;
    all.push(
      svg('g', { mask: `url(#${id}m)` }, svg('path', { d: `M0 ${top}H${x1}V${G}H0Z`, fill: `url(#${id})` })),
      svg('ellipse', { cx: x1, cy, rx: e, ry: r, fill: `url(#${id})`, stroke: p.mut, 'stroke-width': 0.8 }), svg('ellipse', { cx: x1, cy, rx: e * 0.8, ry: r * 0.86, fill: p.ink }), svg('ellipse', { cx: x1, cy, rx: e * 0.8, ry: r * 0.86, fill: color, 'fill-opacity': 0.42 }),
      svg('path', { d: `M${dim - 4} ${top}h8M${dim} ${top}V${G}M${dim - 4} ${G}h8`, stroke: p.gyp, 'stroke-width': 1.2, fill: 'none' }), text(dim + 9, D > 26 ? cy + 4 : top - 5, wide(od[0]), D > 26 ? 'start' : 'middle', p.gyp));
  } else {
    let x = man - 34;
    for (let i = seen.length - 1; i >= 0; i--) { const D = seen[i], r = rs[i]; x -= r; all.push(...ring(x, D), text(x, G + 14, `${Math.round(D / 25.4 * 10) / 10}″`)); x -= r + 14; }
  }
  all.push(svg('path', { d: `M4 ${G}H${w - 4}`, stroke: p.line, 'stroke-width': 1.2 }), text(man, G + 14, wide(MAN)));
  return svg('svg', { viewBox: `0 0 ${w} ${H}`, role: 'img', 'aria-label': L('الأنبوب بجانب شخص بمقياس واحد', 'The pipe beside a person, at one scale') }, ...all);
}

/** what the three numbers mean: the pipe drawn to scale, and how much of what it carries is inside it. `flow`: barrels a day at the stated capacity */
export function sizeCard(km: number, s: Size | null, near: [number, number] | null, color: string, gas: boolean, flow: number): Kid {
  if (!s) return near
    ? h('figure.size', null, sizeArt(near.map((x) => x * 25.4), color, true), h('figcaption', null, h('b', null, L('القطر غير معلن. ', 'The diameter is not disclosed. ')), L(`الخطوط التي تنقل هذه الكمية يكون قطرها عادةً بين ${near[0]} و${near[1]} عقدة، أي ${wide(near[0] * 25.4)} إلى ${wide(near[1] * 25.4)}.`, `Lines that carry this much are usually ${near[0]} to ${near[1]} inches across, ${wide(near[0] * 25.4)} to ${wide(near[1] * 25.4)}.`), h('small', null, L(`تقدير منّا من ${gas ? '1,701 خط غاز' : '1,088 خط نفط'} معروفة السعة والقطر، وليس رقمًا منشورًا.`, `Our estimate, from ${gas ? '1,701 gas lines' : '1,088 oil lines'} whose capacity and diameter are both known; not a published figure.`))))
    : h('p.note', null, L('القطر والعرض غير معلنين لهذا الخط في المصادر التي نستعملها.', 'The diameter and width of this line are not disclosed in the sources we use.'));
  const one = s.od.length === 1, m3 = one ? holds(s.od[0], km) : 0, full = gas ? m3 : m3 / BARREL, days = flow && one ? m3 / BARREL / flow : 0;
  return h('figure.size', null, sizeArt(s.od, color), h('figcaption', null,
    one ? [gas ? L(`داخله نحو ${big(round(full))} م³. `, `Inside it are about ${big(round(full))} m³. `) : L(`يتسع لنحو ${big(round(full))} برميل وهو ممتلئ. `, `Full, it holds about ${big(round(full))} barrels. `), days >= 0.2 && L(`بسعته المعلنة يقطعه النفط في نحو ${daysAr(days)}. `, `At its stated capacity oil takes about ${days < 1.5 ? `${Math.round(days * 24)} hours` : `${Math.round(days)} days`} from end to end. `), h('small', null, L('حساب منّا من الطول والقطر الخارجي، دون سماكة الجدار.', 'Our sum from the length and the outer diameter, leaving out the wall.'))]
      : L(`في هذا الخط أكثر من مقاس: ${inches(s)} عقدة. الأرقام فوق من الأصغر إلى الأكبر.`, `This line has more than one size: ${inches(s)} inches. The figures above run from the smallest to the largest.`)));
}
const round = (v: number) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
const daysAr = (d: number) => { if (d < 1.5) { const n = Math.round(d * 24); return `${n} ${n >= 3 && n <= 10 ? 'ساعات' : 'ساعة'}`; } const n = Math.round(d); return n === 2 ? 'يومين' : `${n} ${n <= 10 ? 'أيام' : 'يومًا'}`; };
