import { distKm } from './core/geo';
import { L, nm, tr } from './core/lang';
import type { Label } from './layers/labels';
import type { Company, Srcs, Store } from './store';

/** a company id (or plain words when the source gives no name), a note, source keys, and 1 when it is our deduction: the source does not name this line */
export type Part = [who: string, note: string | 0, src: string[], guess: 0 | 1];
export type Tab = 'make' | 'build' | 'care' | 'check';
export interface Row { make?: Part[]; build?: Part[]; run?: Part[]; care?: Part[] | 'run'; check?: Part[]; how?: [string, string[]]; log?: [string, string, string[]][]; note?: [string, string[]]; differ?: 1 }
/** `did`: what the company did for the pipelines of Iraq, in a few words per tab */
/** a maker of pipes: how it makes them, the widest it made for Iraq in inches, and how firmly the source ties it to Iraq */
export type Tie = 'home' | 'line' | 'iraq' | 'approved' | 'plan';
export interface Mill { how?: string[]; od?: number; tie: Tie; since?: string; job?: 'coat' | 'trade' }
/** an inspector: inspected pipes in Iraq, an Iraqi company, or a world company at work in Iraq; and the ways it inspects */
export interface Insp { g: 'job' | 'base' | 'world'; how: string[] }
export interface Firm extends Company { mill?: Mill; insp?: Insp; did?: Partial<Record<Tab, string>>; s?: string[] }
export interface WorkFile {
  date: string; types: Record<string, { ar: string; en: string; color: string }>; co: Firm[]; src: Srcs;
  guide: Record<'make' | 'care', [id: string, title: string, text: string][]>; guideSrc: Record<'make' | 'care', string[]>;
  news: [tab: Tab, date: string, text: string, src: string[]][]; rows: Row[]; at: Record<string, number>;
}
export const TABS: Tab[] = ['make', 'build', 'care', 'check'];
const TABN: Record<Tab, [string, string]> = { make: ['من صنعها', 'Who made them'], build: ['من مدّها', 'Who laid them'], care: ['من يشغّلها ويصونها', 'Who runs them'], check: ['من يفحصها', 'Who inspects them'] };
export const tabName = (t: Tab) => L(...TABN[t]);
export const tabOf = (panel: string | null): Tab | null => { const [k, t] = (panel ?? '').split(':'); return k === 'work' ? (TABS.includes(t as Tab) ? (t as Tab) : 'make') : null; };

/** Who made, laid, runs, maintains and inspects the pipelines of Iraq, looked at from the line, from the company and from the whole. */
export class Work {
  firms = new Map<string, Firm>();
  /** tab → line → 1 when its companies are only deduced */
  lines = Object.fromEntries(TABS.map((t) => [t, new Map()])) as Record<Tab, Map<number, 0 | 1>>;
  private of = new Map<string, Record<Tab, Map<number, 0 | 1>>>();
  /** km in Iraq that are built or being built */
  built = 0;
  constructor(public f: WorkFile, private st: Store) {
    for (const c of st.content.comp.list) this.firms.set(c.id, c);
    for (const c of f.co) this.firms.set(c.id, { ...this.firms.get(c.id), ...c });
    const mark = (m: Map<number, 0 | 1>, i: number, g: 0 | 1) => m.set(i, m.get(i) === 0 ? 0 : g);
    for (const k in f.at) {
      const i = +k; if (!st.has(i)) continue; if (st.pipes.l[i] !== '2') this.built += this.km(i);
      for (const t of TABS) for (const [who, , , g] of this.parts(i, t)) {
        mark(this.lines[t], i, g);
        let o = this.of.get(who); if (!o) this.of.set(who, (o = Object.fromEntries(TABS.map((x) => [x, new Map()])) as Record<Tab, Map<number, 0 | 1>>));
        mark(o[t], i, g);
      }
    }
  }
  row(i: number): Row | undefined { return this.f.rows[this.f.at[i]]; }
  parts(i: number, t: Tab): Part[] { const r = this.row(i); return !r ? [] : t === 'care' ? [...(r.run ?? []), ...(Array.isArray(r.care) ? r.care : [])] : r[t] ?? []; }
  km(i: number) { return this.st.kmIn(i, 'IRQ'); }
  /** the lines of one company, in one tab or in all, the longest first */
  linesOf(id: string, t?: Tab): number[] { const o = this.of.get(id); if (!o) return []; const s = new Set<number>(); for (const x of t ? [t] : TABS) for (const i of o[x].keys()) s.add(i); return [...s].sort((a, b) => this.st.pipes.km[b] - this.st.pipes.km[a]); }
  guessed(id: string, t: Tab, i: number) { return this.of.get(id)?.[t].get(i) === 1; }
  /** km of the lines whose company a source names, and of those where it is only deduced. Planned lines are left out */
  cover(t: Tab) { const s: [number, number] = [0, 0]; for (const [i, g] of this.lines[t]) if (this.st.pipes.l[i] !== '2') s[g] += this.km(i); return s; }
  /** km of one company's lines; a line outside Iraq counts whole */
  kmOf(id: string, t: Tab) { return this.linesOf(id, t).reduce((s, i) => s + (this.km(i) || this.st.pipes.km[i]), 0); }
  list(t: Tab): Firm[] { return this.f.co.filter((c) => c.did?.[t]).map((c) => this.firms.get(c.id)!).sort((a, b) => this.kmOf(b.id, t) - this.kmOf(a.id, t)); }

  /** a company by its id, or the plain words the source used; the short form drops what follows the dash */
  who(id: string) { const f = this.firms.get(id); return f ? nm(f) : tr(id); }
  short(id: string) { return this.who(id).split(' – ')[0]; }

  /** the companies' names, written on their lines */
  labels(t: Tab): Label[] {
    const P = this.st.pipes, by = new Map<string, { id: string | null; l: number[] }>();
    for (const i of this.lines[t].keys()) {
      const r = this.row(i)!, p = t === 'care' && r.run?.length ? r.run : this.parts(i, t), ids = [...new Set(p.map((x) => x[0]))], n = ids.map((x) => this.short(x)), sep = L('، ', ', ');
      const text = n.length > 1 && n.join(sep).length > 36 ? L(`${n[0]} وغيرها`, `${n[0]} and others`) : n.join(sep);
      let o = by.get(text); if (!o) by.set(text, (o = { id: ids.length === 1 && this.firms.has(ids[0]) ? ids[0] : null, l: [] })); o.l.push(i);
    }
    const mid = this.st.middles(new Set([...by.values()].flatMap((o) => o.l.sort((a, b) => P.km[b] - P.km[a]).slice(0, 14)))), out: Label[] = [];
    for (const [text, o] of by) {
      const put: [number, number][] = [];
      for (const i of o.l.slice(0, 14)) {
        const m = mid.get(i); if (!m || put.length > 2 || put.some((q) => distKm(...q, ...m) < 230)) continue;
        put.push(m); out.push({ t: text, lon: m[0], lat: m[1], style: 'firm', pri: -4 - Math.min(3, P.km[i] / 250) + put.length, max: put.length > 1 ? 2600 : P.km[i] > 60 ? 7000 : 1500, sel: o.id ? { t: 'company', id: o.id } : { t: 'pipe', i } });
      }
    }
    if (t === 'make') { const m = this.firms.get('scis'); if (m?.hq) out.push({ t: L('معمل الأنابيب العراقي', 'Iraqi pipe plant'), lon: m.hq[0], lat: m.hq[1], style: 'mill', pri: -8, max: 7000, sel: { t: 'company', id: m.id } }); }
    return out;
  }
}
