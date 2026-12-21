/** Tiny DOM helpers: no framework, no innerHTML for data. */
export type Kid = Node | string | number | null | undefined | false | Kid[];
export function h<K extends keyof HTMLElementTagNameMap>(tag: K | `${K}.${string}`, props: Record<string, any> | null = null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t) as any;
  if (cls.length) e.className = cls.join(' ');
  for (const k in props ?? {}) {
    const v = props![k];
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const s in v) e.style.setProperty(s, v[s]);
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  put(e, kids);
  return e;
}
export function put(e: Element | DocumentFragment, kids: Kid[]) { for (const k of kids) { if (Array.isArray(k)) put(e, k); else if (k !== null && k !== undefined && k !== false) e.append(k instanceof Node ? k : String(k)); } }
export const fill = (e: Element, ...kids: Kid[]) => { const f = document.createDocumentFragment(); put(f, kids); e.replaceChildren(f); };
export const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector(q) as T;

const NF = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }), N1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
export const num = (v: number) => (Math.abs(v) < 100 && v % 1 ? N1.format(v) : NF.format(v));
export const n1 = (v: number) => N1.format(v);
/** large numbers the way they are said: 1.38 مليون */
export const big = (v: number) => (v >= 1e9 ? `${N1.format(v / 1e9)} مليار` : v >= 1e6 ? `${(v / 1e6).toFixed(2).replace(/\.?0+$/, '')} مليون` : v >= 1e4 ? `${NF.format(v / 1e3)} ألف` : NF.format(v));
export const ltr = (s: Kid) => h('bdi', { dir: 'ltr' }, s);
export const link = (t: string, u?: string) => (u && /^https?:/.test(u) ? h('a', { href: u, target: '_blank', rel: 'noopener' }, h('bdi', null, t)) : h('bdi', null, t));

/** only <b> survives from the curated notes */
export const rich = (s: string): Kid[] => s.split(/(<b>.*?<\/b>)/).map((p) => (p.startsWith('<b>') ? h('b', null, p.slice(3, -4)) : p.replace(/<[^>]+>/g, '')));

/** drawn as lines; what follows a bar is filled */
const P: Record<string, string> = {
  dark: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18|M12 3a9 9 0 0 1 0 18z',
  pipe: 'M5 7h7a7 7 0 0 1 7 7v5M5 14h6a1 1 0 0 1 1 1v4M5 5v11M10 19h11',
  net: 'M3 7h5l4 10h9M8 7h13M3 17h5', flares: 'M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.500 2-4.500 0 1.500.5 2.500 1.500 3C10.500 9 11 6 12 3z', exports: 'M4 15c4-9 12-9 16-3M20 12l.5-4M20 12l-4-.5M4 15a1.500 1.500 0 1 0 .1 0', time: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2', prod: 'M4 21h16M6 21v-7h3v7M11 21V4h3v17M16 21v-11h3v11', next: 'M4 12h2M9 12h2M14 12h7M17 8l4 4-4 4',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M16 16l5 5', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', home: 'M4 11l8-7 8 7M6 10v10h12V10', tilt: 'M3 17l9 4 9-4-9-4zM12 13V4M9 7l3-3 3 3', layers: 'M3 12l9 5 9-5M3 8l9 5 9-5-9-5zM3 16l9 5 9-5', menu: 'M4 7h16M4 12h16M4 17h16',
  share: 'M12 15V4M8 7l4-4 4 4M5 12v8h14v-8', save: 'M6 4h12v17l-6-4-6 4z', fly: 'M3 13l18-9-6 17-4-7z', play: 'M7 4l13 8-13 8z', pause: 'M7 5v14M17 5v14', poster: 'M5 3h14v18H5zM5 15l4-4 4 4 2-2 4 4', compare: 'M12 3v18M4 8h5M4 12h5M4 16h5M15 8h5M15 12h5M15 16h5', back: 'M9 5l7 7-7 7', building: 'M5 21V5l8-2v18M13 9l6 2v10M3 21h18M8 8h2M8 12h2M8 16h2', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8v.1', tour: 'M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12M12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4', iraq: 'M9 3l6 3 1 4 5 5v3l-4 3h-5L3 12l4-3z', more: 'M5 12h.1M12 12h.1M19 12h.1',
};
export function icon(n: string, s = 20): SVGSVGElement {
  const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(e.namespaceURI!, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: s, height: s, fill: 'none', stroke: 'currentColor', 'stroke-width': n === 'more' ? 2.6 : 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) e.setAttribute(k, String(v));
  const [line, solid] = (P[n] ?? '').split('|'); p.setAttribute('d', line); e.append(p);
  if (solid) { const f = p.cloneNode() as SVGPathElement; f.setAttribute('d', solid); f.setAttribute('fill', 'currentColor'); f.setAttribute('stroke', 'none'); e.append(f); }
  return e as SVGSVGElement;
}
export const svg = (tag: string, a: Record<string, any>, ...kids: (Node | string)[]) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e as SVGElement; };
/** Arabic-aware folding for search */
export const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u064b-\u065f\u0670\u0640\u0300-\u036f]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىی]/g, 'ي').replace(/ک/g, 'ك').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
