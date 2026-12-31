import { coords, loadJson, loadPack, loadRaw, varints, type Pack } from './core/pack';
import { distKm } from './core/geo';
import { L, lang, list, nm } from './core/lang';
import { REGIONS, type Region, type RegionId } from './regions';
import { Ground, type GroundFile } from './ground';
import { Work, type WorkFile } from './work';

/** Everything the map knows, in the compact shape the build script wrote. Heavy detail files load on first use. */
export interface Pipes {
  cc: string[]; s: string; l: string; q: string; src: string; off: string; km: number[]; /** published length, where the route is only drawn between two ends and differs from it */ len: Record<string, number>; y: number[]; w: number[]; c: number[][];
  ck: Record<string, number[]>; bb: [number, number, number, number][]; n: Record<string, string>; e: Record<string, string>; g: Record<string, number[]>; pid: string[];
  /** published diameters, small to large: nominal inches, or millimetres where the source gives those */
  din: Record<string, number[]>; dmm: Record<string, number[]>;
  /** the share of all length whose diameter is published, in per cent */ sized: number;
}
export interface Gem { trk: string; pid: string; n: string; sg?: string; st: string; fuel?: string; alt?: string; cap?: string; boed?: number; bcm?: number; dia?: string; len?: number; own?: string; par?: string; y?: string; from?: string; to?: string; ctry?: string; acc?: string; wiki?: string; upd?: string; fsrc?: string; stop?: string; cost?: string; /** a page with a figure GEM lacks or has wrong */ also?: [string, string] }
export interface PipesMore { gem: Gem[]; t: Record<string, Record<string, string>>; w: Record<string, number[]>; wn: Record<string, number>; co: Record<string, [string, number]>; nogeo: any[] }
export interface Fac { k: string; s: string; /** what a field gives: 1 oil, 2 gas, 3 both, 0 not a field */ f: string; st: string; xy: number[]; a: number[]; n: string[]; e: Record<string, string>; p: Record<string, number> }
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
  region: Region = REGIONS.irq;
  /** production is shown for every country, whatever the region: the tour does that */ wide = false;
  /** the file of this region; a line or a site it leaves out keeps its number there and is blank */
  private file(n: string, r = this.region) { return r.id === 'all' ? n : `${n}-${r.id}`; }
  async enter(id: RegionId, still = () => true): Promise<boolean> {
    const r = REGIONS[id], [pipes, net] = await Promise.all([loadJson<Pipes>(this.file('pipes', r)), loadPack(this.file('net0', r))]);
    if (!still()) return false;
    this.region = r; this.pipes = pipes; this.net = netOf(net); this.full = null; this.fac = null; this.crew = null; return true;
  }
  /** whether a line or a site is in the region */
  has(i: number) { return this.pipes.l[i] < '9'; }
  hasSite(i: number) { return !!this.fac && this.fac.k[i] !== '-'; }
  holds(a3: string) { return this.wide || !this.region.cc.size || this.region.cc.has(a3); }
  /** the figures of a region of several countries, added up */
  get whole(): Country | null {
    const r = this.region; if (!r.cc.size) return null; if (r.cc.size === 1) return this.country.get([...r.cc][0])!;
    const all = this.geo.countries.filter((c) => r.cc.has(c.a3)), sum = (f: (c: Country) => number) => all.reduce((s, c) => s + (f(c) || 0), 0);
    return { a3: '', ar: r.ar, en: r.of, at: [r.view.lon, r.view.lat], r: 1, km: {}, n: {}, po: sum((c) => c.po), pg: sum((c) => c.pg), fl: this.geo.flareYears.map((_, i) => sum((c) => c.fl[i])) };
  }
  async boot(id: RegionId) {
    const [geo, content] = await Promise.all([loadJson<Geo>('geo'), loadJson<Content>('content'), this.enter(id)]);
    this.geo = geo; this.content = content;
    for (const c of geo.countries) { c.km ??= {}; c.n ??= {}; c.fl ??= []; c.po ??= 0; c.pg ??= 0; }
    for (const c of geo.countries) this.country.set(c.a3, c);
  }
  more = () => loadJson<PipesMore>(this.file('pipes-more'));
  facMore = () => loadJson<{ t: Record<string, any>; g: Record<string, any[]>; o: Record<string, string>; r: Record<string, number[][]>; src: string }>(this.file('fac-more'));
  prod = () => loadJson<{ src: string; f: [number, number, number, number, Unit[]][] }>('prod');
  section = (n: string) => loadJson<Section>('sec-' + n);
  /** the companies behind the pipelines of Iraq; `crew` is there once they have loaded */
  crew: Work | null = null;
  async work() { const f = await loadJson<WorkFile>('work'); return (this.crew ??= new Work(f, this)); }
  /** the tanks and reservoirs of Iraq; `held` is there once they have loaded */
  held: Ground | null = null;
  async ground() { const f = await loadJson<GroundFile>('sec-ground'); return (this.held ??= new Ground(f)); }
  company(id: string): Company | undefined { return this.crew?.firms.get(id) ?? this.content.comp.list.find((c) => c.id === id); }
  companyType(ty: string) { return this.content.comp.types[ty] ?? this.crew!.f.types[ty]; }
  async loadFull(): Promise<Net> { const r = this.region; if (this.full) return this.full; const p = await loadPack(this.file('net1')); return r === this.region ? (this.full ??= netOf(p)) : this.loadFull(); }
  async loadFac(): Promise<Fac> { const r = this.region; if (this.fac) return this.fac; const f = await loadJson<Fac>(this.file('fac')); return r === this.region ? (this.fac ??= f) : this.loadFac(); }
  async loadFlares(): Promise<Flares> {
    if (this.flares) return this.flares;
    const [p, more] = await Promise.all([loadPack('flares'), loadJson('flares-more')]), n = p.n[0], d = varints(p.xy as Uint8Array, n * 2), xy = new Float64Array(n * 2);
    for (let i = 0, x = 0, y = 0; i < n * 2; i += 2) { x += d[i]; y += d[i + 1]; xy[i] = x / 1e4; xy[i + 1] = y / 1e4; }
    const m = Float32Array.from(varints(p.v as Uint8Array, n * 11), (v) => v / 10);   // one block of n per year, Mm³
    return (this.flares = { n, xy, v: m, c: p.c as Uint8Array, name: p.name as Uint16Array, op: p.op as Uint16Array, more });
  }
  private drilled: Promise<{ n: number; xy: Float64Array; s: Uint8Array; r: Uint8Array }> | null = null;
  wells() { return (this.drilled ??= this.readWells().catch((e) => { this.drilled = null; throw e; })); }
  private async readWells() { const p = await loadPack('wells'), n = p.n[0], d = varints(p.xy as Uint8Array, n * 2), xy = new Float64Array(n * 2); for (let i = 0, x = 0, y = 0; i < n * 2; i += 2) { x += d[i]; y += d[i + 1]; xy[i] = x / 1e5; xy[i + 1] = y / 1e5; } return { n, xy, s: p.s as Uint8Array, r: p.r as Uint8Array }; }
  /** Iraq alone comes with its own small places, rivers and coasts; the other regions with those of the whole Gulf */
  private near(n: string) { return this.region.id === 'irq' ? n + '-irq' : n; }
  shores = () => loadPack(this.near('lines1'));
  places = () => loadRaw(this.near('places'));
  /** English names of the places, line for line; '' where there is none */
  placesEn = async () => new TextDecoder().decode(await loadRaw(this.near('places-en'))).split('\n');

  /** a line's name in the language on screen, and the one it goes by in the other */
  name(i: number) { const p = this.pipes; return (lang === 'en' && p.e[i]) || p.n[i] || L(`${subOf(p.s[i])} بلا اسم`, `Unnamed ${subOf(p.s[i]).toLowerCase()}`); }
  alt(i: number) { const p = this.pipes; return lang === 'en' ? (p.e[i] ? p.n[i] : '') : p.e[i]; }
  site(i: number) { const F = this.fac!; return (lang === 'en' && F.e[i]) || F.n[i]; }
  siteAlt(i: number) { const F = this.fac!; return lang === 'en' ? (F.e[i] ? F.n[i] : '') : F.e[i]; }
  countries(i: number) { return this.pipes.c[i].map((c) => this.pipes.cc[c]); }
  land(a3: string) { const c = this.country.get(a3); return a3 === 'SEA' ? L('في البحر', 'At sea') : c ? nm(c) : a3; }
  /** km of the feature inside one country, or its whole length */
  /** how long the pipe is: as published where the map has no real route, else as measured on the map */
  long(i: number, a3: string | null = null) { const p = this.pipes, v = p.len[i]; return v === undefined ? this.kmIn(i, a3) : a3 ? Math.round((v * this.kmIn(i, a3) * 10) / (p.km[i] || 1)) / 10 : v; }
  kmIn(i: number, a3: string | null) {
    const p = this.pipes;
    if (!a3) return p.km[i];
    const c = p.cc.indexOf(a3), k = p.c[i].indexOf(c);
    return k < 0 ? 0 : (p.ck[i]?.[k] ?? p.km[i]);
  }
  /** km that count for the country, or for the region: of a line that goes on beyond it, the part inside */
  inside(i: number, a3: string | null) {
    const p = this.pipes, r = this.region.cc; if (a3 || !r.size || !p.c[i].length) return this.kmIn(i, a3);
    if (p.c[i].length === 1) return r.has(p.cc[p.c[i][0]]) || p.cc[p.c[i][0]] === 'SEA' ? p.km[i] : 0;
    return p.c[i].reduce((s, c, k) => s + (r.has(p.cc[c]) ? p.ck[i]?.[k] ?? 0 : 0), 0);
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
  /** sites within `km` of a point, the nearest first */
  nearSites(lon: number, lat: number, km: number): { i: number; d: number }[] {
    const F = this.fac, out: { i: number; d: number }[] = []; if (!F) return out;
    for (let i = 0; i < F.k.length; i++) { if (F.k[i] === '-' || Math.abs(F.xy[i * 2 + 1] - lat) > km / 100) continue; const d = distKm(lon, lat, F.xy[i * 2], F.xy[i * 2 + 1]); if (d < km) out.push({ i, d }); }
    return out.sort((a, b) => a.d - b.d);
  }
  nearestFac(lon: number, lat: number, km: number) { return this.nearSites(lon, lat, km)[0] ?? null; }
  /** lines that pass within `km` of a point, the nearest first */
  nearPipes(lon: number, lat: number, km: number, ok: (i: number) => boolean): { i: number; d: number }[] {
    const net = this.full ?? this.net, B = this.pipes.bb, cy = 111.2, cx = cy * Math.max(0.05, Math.cos((lat * Math.PI) / 180)), bx = km / cx, by = km / cy, best = new Map<number, number>(), pass = new Map<number, boolean>();
    for (let k = 0, o = 0; k < net.n.length; o += net.n[k++]) {
      const f = net.f[k], b = B[f];
      let go = pass.get(f); if (go === undefined) pass.set(f, (go = lon > b[0] - bx && lon < b[2] + bx && lat > b[1] - by && lat < b[3] + by && ok(f)));
      if (!go) continue;
      let m = best.get(f) ?? km * km;
      for (let j = 1; j < net.n[k]; j++) {
        const x = (net.xy[(o + j - 1) * 2] - lon) * cx, y = (net.xy[(o + j - 1) * 2 + 1] - lat) * cy, u = (net.xy[(o + j) * 2] - lon) * cx - x, v = (net.xy[(o + j) * 2 + 1] - lat) * cy - y, t = Math.min(1, Math.max(0, -(x * u + y * v) / (u * u + v * v || 1))), d = (x + u * t) ** 2 + (y + v * t) ** 2;
        if (d < m) m = d;
      }
      if (m < km * km) best.set(f, m);
    }
    return [...best].map(([i, d]) => ({ i, d: Math.sqrt(d) })).sort((a, b) => a.d - b.d);
  }
}
/** what a line carries, its state, how well its route is known, and the kinds of sites: in the language on screen */
export const subOf = list([['خط نفط', 'Oil line'], ['خط غاز', 'Gas line'], ['خط مكثفات', 'Condensate line']]);
export const lifeOf = list([['عامل', 'Operating'], ['قيد الإنشاء', 'Under construction'], ['مقترح', 'Proposed'], ['متوقف', 'Idle'], ['مهجور', 'Abandoned']]);
export const qualOf = list([['مسار دقيق', 'Exact route'], ['مسار تقريبي', 'Approximate route'], ['مسار تخطيطي (خط بين نقطتين)', 'Schematic route (a line between two points)']]);
export const kindOf = list([['حقل', 'Field'], ['مصفاة', 'Refinery'], ['مرفأ نفطي', 'Oil terminal'], ['عوامة تحميل', 'Loading buoy'], ['محطة غاز مسال', 'LNG terminal'], ['معمل أو محطة غاز', 'Gas plant or station'], ['منشأة نفطية', 'Oil facility'], ['منصة بحرية', 'Offshore platform'], ['ميناء', 'Port'], ['مجمع بتروكيماويات', 'Petrochemical complex']]);
export const kindsOf = list([['الحقول', 'Fields'], ['المصافي', 'Refineries'], ['المرافئ النفطية', 'Oil terminals'], ['عوامات التحميل', 'Loading buoys'], ['محطات الغاز المسال', 'LNG terminals'], ['معامل ومحطات الغاز', 'Gas plants and stations'], ['المنشآت والمستودعات', 'Oil facilities and depots'], ['المنصات البحرية', 'Offshore platforms'], ['الموانئ', 'Ports'], ['البتروكيماويات', 'Petrochemicals']]);
