import { L, lang } from './core/lang';
import { num } from './ui/dom';
import type { Gem, Pipes } from './store';

/** The body of a pipe: how wide it is, how much it holds, and what its capacity suggests where nobody published a diameter. */
export interface Size { unit: 'in' | 'mm'; /** as published */ v: number[]; /** outer width in mm */ od: number[] }

/** Up to 12 inches the name of a pipe is smaller than the pipe: a "6 inch" one is 168.3 mm across. From 14 inches on the two agree (ASME B36.10). */
const OUTER: Record<number, number> = { 1: 33.4, 1.5: 48.3, 2: 60.3, 2.5: 73, 3: 88.9, 3.5: 101.6, 4: 114.3, 5: 141.3, 6: 168.3, 8: 219.1, 10: 273, 12: 323.8 };
export function sizeOf(p: Pipes, i: number): Size | null {
  const a = p.din[i], b = p.dmm[i];
  return a ? { unit: 'in', v: a, od: a.map((x) => OUTER[x] ?? x * 25.4) } : b ? { unit: 'mm', v: b, od: b } : null;
}
/** the widest pipe of the line in inches, 0 when unknown: what the map colours by */
export const inchOf = (p: Pipes, i: number) => { const s = sizeOf(p, i); return s ? (s.unit === 'in' ? s.v[s.v.length >> 1] : s.v[s.v.length >> 1] / 25.4) : 0; };

const span = (v: number[], f: (x: number) => string) => (v.length > 3 ? `${f(v[0])}–${f(v[v.length - 1])}` : v.map(f).join(L(' و', ', ')).replace(/, ([^,]+)$/, ' and $1'));
const r1 = (x: number) => String(Math.round(x * 10) / 10);
export const inches = (s: Size) => { const v = s.unit === 'in' ? s.v : [...new Set(s.v.map((x) => Math.round(x / 25.4)))]; return span(v, r1); };
export const mms = (s: Size) => span([...new Set(s.od.map((x) => Math.round(x)))], num);
/** 56 عقدة / 56″ */
export const inchText = (s: Size) => (lang === 'ar' ? `${inches(s)} عقدة` : `${inches(s).replace(' and ', ', ')}″`);
/** metres from one metre up, centimetres below */
export const wide = (mm: number) => (mm >= 1000 ? `${(mm / 1000).toFixed(2).replace(/0$/, '')} ${L('م', 'm')}` : `${r1(mm / 10)} ${L('سم', 'cm')}`);

/** what the line holds when full, in m³; the wall is not published, so its few percent are left in */
export const holds = (od: number, km: number) => (Math.PI / 4) * (od / 1000) ** 2 * km * 1000;
export const BARREL = 0.158987;

/**
 * Diameter from capacity, for lines that have the one and not the other: a power law through every line of the map that has both
 * (1,088 oil and 1,701 gas lines). The two ends hold the middle 80 % of them.
 */
export function guess(g: Gem | undefined, gas: boolean): [number, number] | null {
  const q = gas ? g?.bcm : g?.boed; if (!q) return null;
  const d = gas ? 20.68 * q ** 0.216 : 0.528 * q ** 0.311, [a, b] = gas ? [0.7, 1.36] : [0.75, 1.35], near = (x: number) => Math.max(4, Math.min(56, Math.round(x / 2) * 2));
  return [near(d * a), near(d * b)];
}
