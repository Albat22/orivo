import { coords, loadJson, loadPack, loadRaw, varints, type Pack } from './core/pack';
import { distKm } from './core/geo';
import { Work, type WorkFile } from './work';

/** Everything the map knows, in the compact shape the build script wrote. Heavy detail files load on first use. */
export interface Pipes {
  cc: string[]; s: string; l: string; q: string; src: string; off: string; km: number[]; y: number[]; w: number[]; c: number[][];
  ck: Record<string, number[]>; bb: [number, number, number, number][]; n: Record<string, string>; e: Record<string, string>; g: Record<string, number[]>; pid: string[];
}
export interface Gem { trk: string; pid: string; n: string; sg?: string; st: string; fuel?: string; alt?: string; cap?: string; boed?: number; bcm?: number; dia?: string; len?: number; own?: string; par?: string; y?: string; from?: string; to?: string; ctry?: string; acc?: string; wiki?: string; upd?: string; fsrc?: string; stop?: string; cost?: string }
export interface PipesMore { gem: Gem[]; t: Record<string, Record<string, string>>; w: Record<string, number[]>; wn: Record<string, number>; co: Record<string, [string, number]>; nogeo: any[] }
export interface Fac { k: string; s: string; st: string; xy: number[]; a: number[]; n: string[]; e: Record<string, string>; p: Record<string, number> }
export interface Country { a3: string; ar: string; en: string; at: [number, number]; r: number; km: Record<string, number>; n: Record<string, number>; po: number; pg: number; fl: number[]; lng?: Record<string, number> }
export interface Geo { countries: Country[]; places: [string, string, number, number, number, number][]; seas: [string, string, number, number, number][]; admin: [string, string, number, number, string][]; stats: any; versions: Record<string, string>; flareWorld: number[]; flareYears: number[] }
export interface Company { id: string; ar: string; en: string; ab?: string; ty: string; own?: string; c: string; city?: { ar: string; en: string }; hq?: [number, number]; web?: string; about?: string; cc?: string[]; src?: [string, string][]; p?: number[]; f?: number[] }
export interface Net { n: Uint32Array; xy: Float64Array; f: Uint32Array; d: Int8Array }
export type Srcs = Record<string, [string, string]>;
export interface IraqItem { id: string; kind: string; ar: string; en: string; link: any; gov?: string[]; rows: [string, string, string[]][]; p?: number[]; f?: number[] }
export interface Content {
  iraq: { src: Srcs; facts: { k: string; v: string; s: string[] }[]; items: IraqItem[]; events: [string, string, string[]][] };
  own: { src: Srcs; rules: any[] }; comp: { date: string; types: Record<string, { ar: string; en: string; color: string }>; x: Record<string, [number, number]>; list: Company[] };
  exports: { year: number; origin: { ar: string; en: string; lon: number; lat: number }; total: { bbl: number; bpd: number; ar: string; src: string; url: string }; dest: { a3: string; ar: string; hub: string; lon: number; lat: number; bpd: number; how: string; src: string; url: string }[]; note?: any };
}
export type Unit = [string, string, string, string, string, number, string, number, string, string, string];
export interface Flares { n: number; xy: Float64Array; v: Float32Array; c: Uint8Array; name: Uint16Array; op: Uint16Array; more: { cc: string[]; names: string[]; ar: string[]; ops: string[]; src: string } }
export type SecItem = { c: number; a?: number[]; g?: number; x?: number; y?: number; p?: any };
export interface Section { sc: number; layers: Record<string, { items: SecItem[] }>; labels: any[]; pr: any[]; time: string }

export const SUBS = ['oil', 'gas', 'condensate'] as const;
export const LIFE = ['active', 'construction', 'proposed', 'disused', 'abandoned'] as const;
export const FKIND = ['field', 'refinery', 'terminal', 'spm', 'lng', 'gasplant', 'oilsite', 'platform', 'port', 'petrochem'] as const;

const cum = (a: ArrayLike<number>) => { const o = new Uint32Array(a.length); for (let i = 0, s = 0; i < a.length; i++) { s = (s + a[i]) >>> 0; o[i] = s; } return o; };
export function netOf(p: Pack): Net { return { n: p.n as Uint32Array, xy: coords(p, p.scale[0]), f: cum(p.f), d: p.d as Int8Array }; }

export class Store {
  pipes!: Pipes; geo!: Geo; content!: Content; net!: Net; full: Net | null = null; fac: Fac | null = null; flares: Flares | null = null;
  country = new Map<string, Country>();
  async boot() {
    const [pipes, geo, content, net] = await Promise.all([loadJson<Pipes>('pipes'), loadJson<Geo>('geo'), loadJson<Content>('content'), loadPack('net0')]);
    this.pipes = pipes; this.geo = geo; this.content = content; this.net = netOf(net);
    for (const c of geo.countries) { c.km ??= {}; c.n ??= {}; c.fl ??= []; c.po ??= 0; c.pg ??= 0; }
    for (const c of geo.countries) this.country.set(c.a3, c);
  }
  more = () => loadJson<PipesMore>('pipes-more');
  facMore = () => loadJson<{ t: Record<string, any>; g: Record<string, any[]>; o: Record<string, string>; r: Record<string, number[][]>; src: string }>('fac-more');
  prod = () => loadJson<{ src: string; f: [number, number, number, number, Unit[]][] }>('prod');
  section = (n: string) => loadJson<Section>('sec-' + n);
  /** the companies behind the pipelines of Iraq; `crew` is there once they have loaded */
  crew: Work | null = null;
  async work() { const f = await loadJson<WorkFile>('work'); return (this.crew ??= new Work(f, this)); }
  company(id: string): Company | undefined { return this.crew?.firms.get(id) ?? this.content.comp.list.find((c) => c.id === id); }
  companyType(ty: string) { return this.content.comp.types[ty] ?? this.crew!.f.types[ty]; }
  async loadFull() { return (this.full ??= netOf(await loadPack('net1'))); }
  async loadFac() { return (this.fac ??= await loadJson<Fac>('fac')); }
  async loadFlares(): Promise<Flares> {
    if (this.flares) return this.flares;
    const [p, more] = await Promise.all([loadPack('flares'), loadJson('flares-more')]), n = p.n[0], d = varints(p.xy as Uint8Array, n * 2), xy = new Float64Array(n * 2);
    for (let i = 0, x = 0, y = 0; i < n * 2; i += 2) { x += d[i]; y += d[i + 1]; xy[i] = x / 1e4; xy[i + 1] = y / 1e4; }
    const m = Float32Array.from(varints(p.v as Uint8Array, n * 11), (v) => v / 10);   // one block of n per year, Mm³
    return (this.flares = { n, xy, v: m, c: p.c as Uint8Array, name: p.name as Uint16Array, op: p.op as Uint16Array, more });
  }
  async wells() { const p = await loadPack('wells'), n = p.n[0], d = varints(p.xy as Uint8Array, n * 2), xy = new Float64Array(n * 2); for (let i = 0, x = 0, y = 0; i < n * 2; i += 2) { x += d[i]; y += d[i + 1]; xy[i] = x / 1e5; xy[i + 1] = y / 1e5; } return { n, xy, s: p.s as Uint8Array }; }
  places = () => loadRaw('places');

  name(i: number) { const p = this.pipes; return p.n[i] ?? `${SUB_AR[p.s[i]]} بلا اسم`; }
  countries(i: number) { return this.pipes.c[i].map((c) => this.pipes.cc[c]); }
  ar(a3: string) { return a3 === 'SEA' ? 'في البحر' : this.country.get(a3)?.ar ?? a3; }
  /** km of the feature inside one country, or its whole length */
  kmIn(i: number, a3: string | null) {
    const p = this.pipes;
    if (!a3) return p.km[i];
    const c = p.cc.indexOf(a3), k = p.c[i].indexOf(c);
    return k < 0 ? 0 : (p.ck[i]?.[k] ?? p.km[i]);
  }
  /** polylines of one feature, from the best network in memory */
  paths(i: number): [number, number][][] {
    const net = this.full ?? this.net, out: [number, number][][] = [];
    let o = 0;
    for (let k = 0; k < net.n.length; k++) { if (net.f[k] === i) { const a: [number, number][] = []; for (let j = 0; j < net.n[k]; j++) a.push([net.xy[(o + j) * 2], net.xy[(o + j) * 2 + 1]]); out.push(a); } o += net.n[k]; }
    return out;
  }
  /** a point about half way along each feature */
  middles(ids: Set<number>): Map<number, [number, number]> {
    const net = this.full ?? this.net, best = new Map<number, [number, number]>();
    for (let k = 0, o = 0; k < net.n.length; o += net.n[k++]) { const f = net.f[k]; if (ids.has(f) && net.n[k] > (best.get(f)?.[0] ?? 1)) best.set(f, [net.n[k], o + (net.n[k] >> 1)]); }
    return new Map([...best].map(([f, [, j]]) => [f, [net.xy[j * 2], net.xy[j * 2 + 1]]]));
  }
  nearestFac(lon: number, lat: number, km: number): { i: number; d: number } | null {
    const F = this.fac; if (!F) return null;
    let best: any = null;
    for (let i = 0; i < F.k.length; i++) { if (Math.abs(F.xy[i * 2 + 1] - lat) > km / 100) continue; const d = distKm(lon, lat, F.xy[i * 2], F.xy[i * 2 + 1]); if (d < km && (!best || d < best.d)) best = { i, d }; }
    return best;
  }
}
export const SUB_AR: Record<string, string> = { 0: 'خط نفط', 1: 'خط غاز', 2: 'خط مكثفات' };
export const LIFE_AR = ['عامل', 'قيد الإنشاء', 'مقترح', 'متوقف', 'مهجور'];
export const QUAL_AR = ['مسار دقيق', 'مسار تقريبي', 'مسار تخطيطي (خط بين نقطتين)'];
export const FKIND_AR = ['حقل', 'مصفاة', 'مرفأ نفطي', 'عوامة تحميل', 'محطة غاز مسال', 'معمل غاز', 'منشأة نفطية', 'منصة بحرية', 'ميناء', 'مجمع بتروكيماويات'];
