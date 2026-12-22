import type { LineSet } from './layers/lines';
import type { Store } from './store';

export type RGB = [number, number, number];
export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
/** colour belongs to the data: oil burns amber, gas burns blue, condensate is straw */
export const SUBC: RGB[] = [[255, 158, 38], [84, 168, 255], [212, 242, 100]];
export const LIFEC: RGB[] = [[74, 214, 160], [255, 205, 82], [196, 160, 255], [240, 112, 92], [140, 136, 130]];
export const QUALC: RGB[] = [[74, 214, 160], [255, 205, 82], [240, 112, 92]];
export const YEARS = [1880, 1960, 1975, 1990, 2005, 2015, 2027];
export const YEARC: RGB[] = [[122, 92, 255], [70, 146, 255], [58, 206, 190], [150, 222, 96], [255, 200, 64], [255, 110, 64]];

export type ColorBy = 'sub' | 'life' | 'qual' | 'year' | 'each';
export interface Look {
  subs: boolean[]; life: boolean[]; colorBy: ColorBy; country: string | null; only: Set<number> | null;
  /** 0..1, how strongly pipelines show under the current lens */ dim: number;
  year: number | null; future: boolean; hot: number;
  /** on the black map nothing has to give way to the ground: planned and idle lines may be as plain as the rest */ dark: boolean;
}
const HUES: RGB[] = Array.from({ length: 24 }, (_, i) => { const h = (i * 137.5) % 360, f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (0.64 - 0.34 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; });

export function colorOf(s: Store, i: number, by: ColorBy): RGB {
  const p = s.pipes;
  if (by === 'life') return LIFEC[+p.l[i]];
  if (by === 'qual') return QUALC[+p.q[i]];
  if (by === 'year') { const y = p.y[i]; if (!y) return [150, 158, 156]; let k = 0; while (k < 5 && y >= YEARS[k + 1]) k++; return YEARC[k]; }
  if (by === 'each') return HUES[(i * 7919) % 24];
  return SUBC[+p.s[i]];
}
export function visible(s: Store, i: number, k: Look): boolean {
  if (k.only) return k.only.has(i);   // lines asked for by name show whatever else is switched off
  const p = s.pipes, l = +p.l[i];
  if (!k.subs[+p.s[i]] || !k.life[l]) return false;
  if (k.future && l !== 1 && l !== 2) return false;
  if (k.year !== null) { const y = p.y[i]; if (!y || y > k.year || l === 2) return false; }
  return true;
}
/** Writes one style texel per pipeline; the geometry never changes. */
export function restyle(s: Store, sets: LineSet[], k: Look) {
  const p = s.pipes, ci = k.country ? p.cc.indexOf(k.country) : -1;
  for (let i = 0; i < p.km.length; i++) {
    const l = +p.l[i], on = visible(s, i, k), ghost = (k.future && k.subs[+p.s[i]] && l === 0) || (k.only && k.subs[+p.s[i]] && k.life[l]);
    let a = on ? (k.dark ? [1, 1, 0.92, 0.78, 0.62] : [1, 0.95, 0.8, 0.6, 0.42])[l] * (p.q[i] === '2' ? 0.8 : 1) : ghost ? 0.13 : 0, w = 0.45 + (p.w[i] / 100) * 1.05;
    if (on && ci >= 0 && !p.c[i].includes(ci)) a *= 0.16;
    if (on && k.year !== null) { const age = k.year - p.y[i]; if (age < 3) w *= 1.7 - age * 0.2; }
    if (k.only && on) w *= 1.5;
    a *= k.dim;
    if (i === k.hot) { a = 1; w = Math.max(3.4, w * 2.4); }
    const c = i === k.hot && k.colorBy === 'sub' ? SUBC[+p.s[i]] : colorOf(s, i, k.colorBy), pat = l === 1 ? 3 : l === 2 ? 1 : l > 2 ? 2 : 0;
    for (const L of sets) L.set(i, c, a, w, pat, l === 0 && on && a > 0.3 ? 1 : 0);
  }
  for (const L of sets) L.raise(k.hot);
}
