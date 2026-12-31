import { D2R, clamp, distKm, norm, smooth, toEcef } from './core/geo';
import { L as say, lang, nm } from './core/lang';
import { coords, loadPack } from './core/pack';
import type { Camera } from './globe/camera';
import { ICON_IDS, type PointSet } from './layers/points';
import type { Label } from './layers/labels';
import { KEYS } from './ground';
import { LineSet, type Paths } from './layers/lines';
import type { Drawn, Scene } from './scene';
import { SECTIONS } from './sections';
import { FKIND, type Store } from './store';
import { SUBC, hex, restyle, type Look } from './style';

export type Sel =
  | { t: 'pipe'; i: number } | { t: 'fac'; i: number } | { t: 'flare'; i: number } | { t: 'prod'; i: number } | { t: 'country'; id: string } | { t: 'sec'; key: string; i: number }
  | { t: 'company'; id: string } | { t: 'iraq'; id: string } | { t: 'tank'; id: string } | { t: 'pool'; id: string } | { t: 'dest'; i: number }
  /** any point of the ground; `me`: where the person stands */
  | { t: 'spot'; lon: number; lat: number; me?: 1 };
export const FACC: Record<string, string> = { field: '#f2c987', refinery: '#ff9a6b', terminal: '#9fdcd6', spm: '#9fdcd6', lng: '#8fc6ff', gasplant: '#8fc6ff', oilsite: '#e6c9a0', platform: '#d8d4c8', port: '#d8d4c8', petrochem: '#e8a9c6' };
/** a field or a well of oil and gas together */
const BOTH: [number, number, number] = [244, 239, 228];
const LEVELS = [6000, 4200, 3000, 2200, 1600, 1150, 820, 600, 430, 310, 220, 160, 115, 82, 60, 43, 31, 22, 16, 11, 8, 6];

/** Turns the data into map layers and answers "what is under this point". */
export class Atlas {
  borders!: LineSet; detail: LineSet | null = null; coarse!: LineSet; fine: LineSet | null = null;
  private outline: LineSet | null = null; private shape: LineSet | null = null;
  /** one set of symbols per kind of site, so that each kind fades in and out by itself */
  fac: Drawn[] = []; flames: Drawn | null = null; cols: Drawn | null = null; arcs: Drawn | null = null; wells: Drawn[] | null = null; wellN = [0, 0, 0];
  private facData!: Float32Array; private colIdx: number[] = []; prodList: any[] = [];
  secs = new Map<string, { line?: LineSet; pts?: Drawn; xy?: Float32Array; idx?: number[] }>();
  private rings: { n: Uint32Array; xy: Float64Array; c: Uint16Array; bb: Float32Array; at: Uint32Array } | null = null;
  flareYear = 10; look!: Look;
  constructor(private sc: Scene, private st: Store) {}

  async base() {
    const p = await loadPack('lines0');
    this.borders = new LineSet(this.sc.lines, { n: p.n, xy: coords(p, p.scale[0]), f: p.k }, 5, 1.2);
    this.setDark(false);
    this.borders.glow = 0; this.borders.flow = 0; this.borders.edge = 0.45;
    this.sc.under.push(this.borders);
    this.coarse = new LineSet(this.sc.lines, this.st.net as Paths, this.st.pipes.km.length, 1.5);
    this.sc.over.push(this.coarse);
    this.placeLabels();
  }
  /** heavier layers, one after another once the map is on screen */
  async rest(step: () => Promise<void>) {
    const turn = ++this.turn, gone = () => turn !== this.turn;   // another region was chosen meanwhile
    const T = (n: string, f: () => void) => { performance.mark(n); f(); performance.measure('orivo:' + n, n); };
    if (!this.fac.length) { await this.sites(); await step(); }
    const f = await this.st.loadFull(); await step(); if (gone()) return;
    T('fine', () => { this.fine = new LineSet(this.sc.lines, f as Paths, this.st.pipes.km.length, 1); });
    this.fine!.visible = false; this.sc.over.push(this.fine!); T('style', () => this.apply(this.look)); await step();
    if (gone() || this.nearAt === this.st.region.id || (this.nearAt && this.nearAt !== 'irq' && this.st.region.id !== 'irq')) return;
    const at = this.st.region.id, d = await this.st.shores(); if (gone()) return;
    if (this.detail) { this.sc.under.splice(this.sc.under.indexOf(this.detail), 1); this.detail.dispose(); }
    this.detail = new LineSet(this.sc.lines, { n: d.n, xy: coords(d, d.scale[0]), f: d.k }, 5, 1);
    this.detail.glow = 0; this.detail.flow = 0; this.detail.edge = 0; this.detail.alpha = 0;
    this.setDark(this.look.dark);
    this.sc.under.push(this.detail); await step();
    const raw = await this.st.places(), en = await this.english(); if (gone()) return; this.raw = raw; this.nearAt = at; T('places', () => this.buildPlaces(en));
  }
  private turn = 0;
  /** the region whose small places and rivers are on the map */ private nearAt = '';
  /** after the store has entered another region: its lines at once, the rest through rest() */
  swap() {
    this.turn++; const o = this.sc.over, c = new LineSet(this.sc.lines, this.st.net as Paths, this.st.pipes.km.length, 1.5);
    o[o.indexOf(this.coarse)] = c; this.coarse.dispose(); this.coarse = c;
    if (this.fine) { o.splice(o.indexOf(this.fine), 1); this.fine.dispose(); this.fine = null; }
    for (const d of [...this.fac, ...(this.wells ?? []), this.cols, this.flames]) if (d) { this.sc.objects.splice(this.sc.objects.indexOf(d), 1); this.sc.points.dispose(d.set); }
    this.fac = []; this.facN = []; this.wells = null; this.cols = this.flames = null; this.facL = null; for (const l of ['wells', 'cols', 'flames']) this.forget(l);
    this.apply(this.look);
  }
  /** fields, refineries and the rest */
  async sites() { await this.st.loadFac(); if (!this.fac.length) this.buildFac(); }
  private raw: Uint8Array | null = null;
  private english = () => (lang === 'en' ? this.st.placesEn() : null);
  /** every name on the map again, in the language on screen */
  async relabel() {
    const en = this.raw && (await this.english());
    this.facL = null; this.placeLabels(); if (this.raw) this.buildPlaces(en);
    this.sc.labels.reset();
  }
  /** names of places and lines of borders can be switched off */
  private names = true; private edges = true;
  setNames(on: boolean) { if (on === this.names) return; this.names = on; this.placeLabels(); }
  setEdges(on: boolean) { if (on === this.edges) return; this.edges = on; if (this.look) this.setDark(this.look.dark); }
  /** 1: the coast as lines; 0: from far away the black map draws its shore itself, cleaner than thousands of tiny segments */
  private shore = 1;
  private coast(k: number) { const on = this.look?.dark; this.shore = k; this.borders?.set(4, on ? [126, 164, 176] : [170, 210, 206], on ? 0.6 * k : 0.32, on ? 0.85 : 0.7); }
  /** the ground's own lines step back on the black map; rivers lose the blue that would pass for gas */
  setDark(on: boolean) {
    const e = this.edges ? 1 : 0;
    this.borders?.set(0, [240, 232, 212], e * (on ? 0.46 : 0.6), 1, 3); this.coast(this.shore);
    const d = this.detail; if (!d) return;
    d.set(1, [220, 215, 200], e * (on ? 0.2 : 0.28), 0.7, 1); for (const i of [2, 3]) on ? d.set(i, [92, 104, 108], 0.55, 0.7) : d.set(i, [96, 160, 190], 0.5, 0.8);
    d.set(0, [240, 232, 212], e * (on ? 0.55 : 0.7), 1.1, 3); d.set(4, on ? [126, 164, 176] : [170, 210, 206], on ? 0.6 : 0.35, on ? 0.85 : 0.7);
  }
  apply(k: Look) { this.look = k; restyle(this.st, this.fine ? [this.coarse, this.fine] : [this.coarse], k); }

  /** level of detail that depends on the distance; called every frame */
  tick() {
    const r = this.sc.cam.range, near = !!this.fine && r < 1500; let w = 0.72 + 0.75 * (1 - smooth(Math.log(60), Math.log(7000), Math.log(r)));
    w *= 1 + 0.25 * this.sc.dark;
    if (this.fine) this.fine.visible = near;
    this.coarse.visible = !near;
    for (const l of [this.coarse, this.fine]) if (l) { l.width = w; l.glow = 1 - 0.55 * smooth(2500, 12000, r); l.flow = r < 7000 ? 1 : 0; l.join = near ? 0 : 2; }
    this.borders.width = r > 8000 ? 0.8 : 1;
    if (this.detail) { this.detail.alpha = 1 - smooth(800, 1500, r); this.borders.alpha = 1 - (this.look.dark ? 0.3 : 0.75) * this.detail.alpha; }
    const k = this.look.dark ? 1 - smooth(2000, 3200, r) : 1; if (k !== this.shore && (k % 1 === 0 || Math.abs(k - this.shore) > 0.04)) this.coast(k);
    for (const s of this.secs.values()) if (s.line) { s.line.width = w; s.line.join = near ? 0 : 1e9; }
  }

  // ---- labels
  private placeLabels() {
    const L: Label[] = [], g = this.st.geo; if (!this.names) { this.sc.labels.sources.world = L; return; }
    for (const c of g.countries) if (!['ESB', 'WSB', 'USG', 'CNM'].includes(c.a3)) L.push({ t: nm(c), lon: c.at[0], lat: c.at[1], style: c.r <= 2 || ['IRQ', 'SAU', 'IRN', 'TUR'].includes(c.a3) ? 'country' : 'country2', pri: c.r + (c.a3 === 'IRQ' ? -2 : 0), max: c.r <= 2 ? 22000 : c.r <= 3 ? 9500 : c.r <= 4 ? 5200 : 2800, min: c.r <= 3 ? 700 : 260, sel: { t: 'country', id: c.a3 } });
    const once = new Set<string>();
    for (const [ar, en, lon, lat, r] of g.seas) if (!once.has(ar) && once.add(ar)) L.push({ t: nm({ ar, en }), lon, lat, style: 'sea', pri: 3 + r, max: r ? 9000 / r : 20000, min: 500 });
    for (const [ar, en, lon, lat, r, cap] of g.places) L.push({ t: nm({ ar, en }), lon, lat, style: cap ? 'capital' : 'city', pri: 4 + r - (cap ? 1.5 : 0), max: cap ? 4600 : 3400 - r * 550, min: 0 });
    for (const [ar, en, lon, lat] of g.admin) L.push({ t: nm({ ar, en }), lon, lat, style: 'admin', pri: 9, max: 1300, min: 260 });
    this.sc.labels.sources.world = L;
  }
  searchPlaces: { t: string; /** the local name, where another one is shown */ alt?: string; lon: number; lat: number; kind: number; r: number; h: string }[] = [];
  private buildPlaces(en: string[] | null) {
    const b = this.raw!, v = new DataView(b.buffer, b.byteOffset), n = v.getUint32(0, true), names = new TextDecoder().decode(b.subarray(4 + n * 7)).split('\n');
    const cells = new Map<number, Label[]>(), known = new Set(this.st.geo.places.map((p) => p[0])), seas = new Set(this.st.geo.seas.map((p) => p[0]));
    this.searchPlaces = [];
    for (let i = 0, o = 4; i < n; i++, o += 7) {
      const lon = 34 + (v.getUint16(o, true) / 65535) * 26, lat = 22 + (v.getUint16(o + 2, true) / 65535) * 16, kind = b[o + 4], [own, h] = (names[i] ?? '').split('\t'), t = en?.[i] || own;
      if (!t) continue;
      this.searchPlaces.push({ t, alt: t === own ? undefined : own, lon, lat, kind, r: b[o + 5], h });
      if ((kind < 2 && known.has(own)) || seas.has(own)) continue;
      const max = LEVELS[Math.min(21, b[o + 5])], l: Label = { t, sub: kind === 11 && h ? `${Number(h).toLocaleString('en')} ${say('م', 'm')}` : undefined, lon, lat, style: kind === 0 ? 'city' : kind < 6 ? 'place' : kind === 6 ? 'water' : 'nature', pri: 7 + Math.min(kind, 6) * 0.5 + b[o + 5] * 0.1, max: Math.min(max * 0.8, 2400), min: b[o + 6] ? LEVELS[Math.min(21, b[o + 6])] : 0 };
      const c = Math.floor(lat) * 100 + Math.floor(lon); let a = cells.get(c); if (!a) cells.set(c, (a = [])); a.push(l);
    }
    for (const a of cells.values()) a.sort((x, y) => y.max - x.max);
    this.sc.labels.extra = (cam) => {
      const out: Label[] = this.facLabels(cam).concat(this.notes);
      if (cam.range > 2400 || !this.names) return out;
      const deg = clamp((cam.range * (1.1 + cam.tilt * 1.4)) / 111, 0.6, 15);
      for (const [c, a] of cells) {
        const y = Math.floor(c / 100), x = c % 100;
        if (Math.abs(y + 0.5 - cam.lat) > deg + 0.5 || Math.abs(x + 0.5 - cam.lon) > deg * 1.2 + 0.5) continue;
        for (const l of a) { if (l.max < cam.range) break; out.push(l); }
      }
      return out;
    };
  }
  /** the nearest town with a name */
  nearTown(lon: number, lat: number): { t: string; d: number } | null {
    let best: { t: string; d: number } | null = null; const see = (t: string, x: number, y: number, far: number) => { if (Math.abs(y - lat) > 6) return; const d = distKm(lon, lat, x, y) ; if (d < far && (!best || d < best.d)) best = { t, d }; };
    for (const [ar, en, x, y] of this.st.geo.places) see(nm({ ar, en }), x, y, 600);
    for (const p of this.searchPlaces) if (p.kind < 3) see(p.t, p.lon, p.lat, 200);
    return best;
  }
  /** labels the current lens adds: export destinations, big producers, flare sites */
  notes: Label[] = [];
  private facL: Label[] | null = null;
  private facLabels(cam: Camera): Label[] {
    const F = this.st.fac; if (!F || cam.range > 900 || !this.fac.some((f) => f.goal)) return [];
    this.facL ??= Array.from(F.k, (k, i): Label => ({ t: k === '-' ? '' : short(this.st.site(i)), lon: F.xy[i * 2], lat: F.xy[i * 2 + 1], style: 'site', pri: 6 - Math.min(3, F.a[i] / 60) + (+k > 4 ? 2 : 0), max: Math.min(900, 160 + F.a[i] * 6 + (F.p[i] ?? 0) * 3), sel: { t: 'fac', i } }));
    const d = (cam.range * 2) / 111 + 0.3, out: Label[] = [];
    for (const [i, l] of this.facL.entries()) if (l.t && l.max > cam.range && this.fac[this.grp[i]].goal && Math.abs(l.lat - cam.lat) < d && Math.abs(l.lon - cam.lon) < d * 1.3) { const dy = 15 * cam.kmPerPx / 111; out.push({ ...l, lat: l.lat - (cam.tilt < 1 ? dy : 0) * Math.cos(cam.heading) }); }
    return out;
  }

  // ---- point layers
  private asked = new Map<string, number>();
  /** the data, or null when the same layer was asked for something else while it was loading: a slow download must not bring back a layer that has been left */
  private async latest<T>(layer: string, data: Promise<T>): Promise<T | null> { const n = this.forget(layer), d = await data; return this.asked.get(layer) === n ? d : null; }
  private forget(layer: string) { const n = (this.asked.get(layer) ?? 0) + 1; this.asked.set(layer, n); return n; }
  /** how far off sites and wells can be seen: from anywhere when they are the subject of the map */
  private reach = 1;
  setReach(far: boolean) { this.reach = far ? 100 : 1; for (const d of [this.fac[0], this.fac[10], this.fac[11], ...(this.wells ?? [])]) if (d) d.reach = this.reach; }
  private add(kind: Drawn['kind'], set: PointSet, goal: number, rate?: number): Drawn { const d: Drawn = { kind, set, alpha: 0, goal, rate }; this.sc.objects.push(d); const ord = { sym: 0, arc: 1, flame: 2, col: 3 }; this.sc.objects.sort((a, b) => ord[a.kind] - ord[b.kind]); return d; }
  /** how many sites of each kind there are */
  facN: number[] = []; /** fields that give oil, gas or both */ fieldN = [0, 0, 0];
  /** the set a site is drawn with: its kind, but fields of gas are 10 and those of both 11 */
  private grp!: Uint8Array;
  private buildFac() {
    const F = this.st.fac!, n = F.k.length, d = new Float32Array(n * 6), by: number[][] = Array.from({ length: 12 }, () => []); this.grp = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (F.k[i] === '-') { d[i * 6 + 4] = -1; continue; }
      const k = FKIND[+F.k[i]], p = F.p[i] ?? 0, far = k === 'field' ? 380 + Math.min(2200, p * 14 + F.a[i] * 5) : { refinery: 1700, lng: 3200, terminal: 1700, gasplant: 700, petrochem: 700, platform: 420, oilsite: 420, port: 420, spm: 420 }[k as string] ?? 500;
      d.set([F.xy[i * 2], F.xy[i * 2 + 1], k === 'field' ? 20 + Math.min(8, p / 25) : 22, ICON_IDS.indexOf(k), far, 0], i * 6); const g = (this.grp[i] = k !== 'field' ? +F.k[i] : [0, 0, 10, 11][+F.f[i]]); by[g].push(i);
    }
    this.facData = d; this.fieldN = [by[0].length, by[10].length, by[11].length]; this.facN = FKIND.map((_, k) => (k ? by[k].length : by[0].length + by[10].length + by[11].length));
    this.fac = by.map((l, k) => {
      const q = new Float32Array(l.length * 6), c = new Uint8Array(l.length * 4), col = k === 0 ? SUBC[0] : k === 10 ? SUBC[1] : k === 11 ? BOTH : hex(FACC[FKIND[k]]);
      l.forEach((i, j) => { q.set(d.subarray(i * 6, i * 6 + 6), j * 6); c.set([...col, F.st[i] === '0' ? 255 : 150], j * 4); });
      return this.add('sym', this.sc.points.symbols(q, c), 0);
    });
    this.setReach(this.reach > 1); this.aim();
  }
  /** which kinds of sites are on the map */
  setFac(on: boolean, kinds: boolean[]) { this.kindsOn = kinds.map((v) => on && v); this.aim(); }
  /** oil and gas can be switched off; what gives both stays as long as one of them is on */
  setSubs(subs: boolean[]) { this.subs = [subs[0], subs[1], subs[0] || subs[1]]; this.aim(); }
  private subs = [true, true, true]; private wellsOn = false;
  private aim() {
    this.fac.forEach((f, k) => (f.goal = +(k === 0 || k > 9 ? this.kindsOn[0] && this.subs[k ? k - 9 : 0] : this.kindsOn[k])));
    this.wells?.forEach((w, k) => (w.goal = +(this.wellsOn && this.subs[k])));
  }
  private kindsOn = FKIND.map(() => true);
  async setWells(on: boolean) {
    this.wellsOn = on; this.forget('wells');
    if (!this.wells && on) {
      const w = await this.latest('wells', this.st.wells()); if (!w) return;
      const all = !this.st.region.cc.size, mine = ['irq', 'gulf', 'eur'].indexOf(this.st.region.id) + 1;
      this.wells = [SUBC[0], SUBC[1], BOTH].map((col, s) => {
        const d: number[] = [], c: number[] = []; for (let i = 0; i < w.n; i++) if (Math.min(w.s[i], 2) === s && (all || w.r[i] === mine)) { d.push(w.xy[i * 2], w.xy[i * 2 + 1], 8, 0, 420, 0); c.push(...col, 235); }
        this.wellN[s] = d.length / 6; return this.add('sym', this.sc.points.symbols(new Float32Array(d), new Uint8Array(c)), 0);
      });
      this.setReach(this.reach > 1);
    }
    this.aim();
  }
  private flareWide = false;
  async setFlames(on: boolean, year = this.flareYear) {
    if (!on) { this.forget('flames'); if (this.flames) this.flames.goal = 0; return; }
    const f = await this.latest('flames', this.st.loadFlares()); if (!f) return; const cc = f.more.cc.map((c) => this.st.holds(c)), wide = this.st.wide;
    if (!this.flames) { this.flareYear = -1; this.flames = this.add('flame', this.sc.points.flames(Float32Array.from(f.xy), new Float32Array(f.n)), 1); }
    if (year !== this.flareYear || wide !== this.flareWide) {
      this.flareYear = year; this.flareWide = wide;
      const gl = this.sc.gl, d = new Float32Array(f.n * 4);
      for (let i = 0; i < f.n; i++) d.set([f.xy[i * 2] * D2R, f.xy[i * 2 + 1] * D2R, cc[f.c[i]] ? f.v[year * f.n + i] : 0, (i * 0.61803) % 1], i * 4);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.flames.set.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
    }
    this.flames.goal = 1;
  }
  async setColumns(on: boolean, subs: boolean[] = [true, true, true]) {
    if (!on) { this.forget('cols'); if (this.cols) this.cols.goal = 0; return; }
    const p = await this.latest('cols', this.st.prod()); if (!p) return;
    this.prodList = p.f;
    const key = subs.join() + this.st.wide;
    if (this.cols && (this.cols as any).key === key) { this.cols.goal = 1; return; }
    if (this.cols) { this.sc.objects.splice(this.sc.objects.indexOf(this.cols), 1); this.sc.points.dispose(this.cols.set); }
    const d: number[] = [], c: number[] = [], K = 1.45e-4; this.colIdx = [];
    p.f.forEach(([lon, lat, oil, gas, u], i) => {
      if (!this.st.holds(u[0][2])) return;
      const o = subs[0] ? oil * K : 0, g = subs[1] ? gas * K : 0;
      if (o + g < 0.4) return;
      if (o > 0.1) { d.push(lon, lat, o, 0, 13, 0); c.push(...SUBC[0], 255); this.colIdx.push(i); }
      if (g > 0.1) { d.push(lon, lat, g, o, 13, 0); c.push(...SUBC[1], 255); this.colIdx.push(i); }
    });
    this.cols = this.add('col', this.sc.points.columns(new Float32Array(d), new Uint8Array(c)), 1, 2.6); (this.cols as any).key = key;
  }
  setArcs(on: boolean) {
    if (on && !this.arcs) {
      const e = this.st.content.exports, m = Math.max(...e.dest.map((d) => d.bpd));
      this.arcs = this.add('arc', this.sc.points.arcs(e.dest.map((d) => ({ from: [e.origin.lon, e.origin.lat], to: [d.lon, d.lat], rgb: SUBC[0], w: 1.2 + 5.5 * (d.bpd / m) }))), 1, 1.5);
    }
    if (this.arcs) { if (on && !this.arcs.goal) this.arcs.alpha = 0; this.arcs.goal = on ? 1 : 0; if (!on) this.arcs.alpha = 0; }
  }
  // ---- section layers
  async setSection(key: string, on: boolean) {
    const def = SECTIONS[key]; let s = this.secs.get(key);
    this.forget(key);
    if (!s && on) {
      const data = await this.latest(key, def.file === 'ground' ? this.st.ground().then(() => this.st.section(def.file)) : this.st.section(def.file)); if (!data) return;
      const items = data.layers[key].items, k = data.sc;
      s = {};
      if (def.line) {
        const n: number[] = [], f: number[] = [], xy: number[] = [];
        items.forEach((it, i) => { const a = it.a!; let x = 0, y = 0; n.push(a.length / 2); f.push(i); for (let j = 0; j < a.length; j += 2) { x += a[j]; y += a[j + 1]; xy.push(x / k, y / k); } });
        s.line = new LineSet(this.sc.lines, { n, f, xy: Float64Array.from(xy) }, items.length, 1);
        items.forEach((it, i) => { const c = def.cls[it.c] ?? def.cls[0]; s!.line!.set(i, hex(c.c), c.o ?? 1, c.w ?? 1, c.pat ?? 0, 0); });
        s.line.glow = key === 'tr_roads' ? 0 : 0.7;
        this.sc.under.push(s.line);
      } else {
        const d = new Float32Array(items.length * 6), c = new Uint8Array(items.length * 4), icon = { pw_plants: 'power', sea_ports: 'port' }[key] ?? 'power';
        items.forEach((it, i) => { const q = def.cls[it.c] ?? def.cls[0], mw = it.p?.mw ?? 0, z = it.p?.z; d.set([it.x! / k, it.y! / k, q.size ?? (z !== undefined ? 23 + 9 * z : 20 + Math.min(8, mw / 300)), ICON_IDS.indexOf(q.icon ?? icon), q.far ?? (z !== undefined ? 4200 : 1100 + Math.min(2600, mw * 2)), 0], i * 6); c.set([...hex(q.c), 255], i * 4); });
        s.xy = d.slice(); s.pts = this.add('sym', this.sc.points.symbols(d, c), 1);
      }
      this.secs.set(key, s);
    }
    if (!s) return;
    if (s.line) s.line.visible = on;
    if (s.pts) s.pts.goal = on ? 1 : 0;
  }

  // ---- countries and shapes
  async loadRings() {
    if (this.rings) return this.rings;
    const p = await loadPack('rings'), xy = coords(p, p.scale[0]), n = p.n as Uint32Array, bb = new Float32Array(n.length * 4), at = new Uint32Array(n.length);
    for (let i = 0, o = 0; i < n.length; i++) { at[i] = o; let a = 999, b = 999, c = -999, d = -999; for (let j = 0; j < n[i]; j++) { const x = xy[(o + j) * 2], y = xy[(o + j) * 2 + 1]; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } bb.set([a, b, c, d], i * 4); o += n[i]; }
    return (this.rings = { n, xy, c: p.c as Uint16Array, bb, at });
  }
  countryAt(lon: number, lat: number): string | null {
    const r = this.rings; if (!r) return null;
    const hits = new Map<number, number>();
    for (let i = 0; i < r.n.length; i++) {
      if (lon < r.bb[i * 4] || lon > r.bb[i * 4 + 2] || lat < r.bb[i * 4 + 1] || lat > r.bb[i * 4 + 3]) continue;
      let inside = false;
      for (let j = 0, k = r.n[i] - 1; j < r.n[i]; k = j++) { const xj = r.xy[(r.at[i] + j) * 2], yj = r.xy[(r.at[i] + j) * 2 + 1], xk = r.xy[(r.at[i] + k) * 2], yk = r.xy[(r.at[i] + k) * 2 + 1]; if (yj > lat !== yk > lat && lon < ((xk - xj) * (lat - yj)) / (yk - yj) + xj) inside = !inside; }
      if (inside) hits.set(r.c[i], (hits.get(r.c[i]) ?? 0) + 1);
    }
    for (const [c, k] of hits) if (k % 2) return this.st.geo.countries[c].a3;
    return null;
  }
  async showCountry(a3: string | null) {
    const n = this.forget('outline');
    if (this.outline) { this.sc.over.splice(this.sc.over.indexOf(this.outline), 1); this.outline.dispose(); this.outline = null; }
    if (!a3) return;
    const r = await this.loadRings(), c = this.st.geo.countries.findIndex((x) => x.a3 === a3), len: number[] = [], xy: number[] = [];
    if (this.asked.get('outline') !== n) return;
    for (let i = 0; i < r.n.length; i++) if (r.c[i] === c) { len.push(r.n[i] + 1); for (let j = 0; j <= r.n[i]; j++) { const q = (r.at[i] + (j % r.n[i])) * 2; xy.push(r.xy[q], r.xy[q + 1]); } }
    this.outline = new LineSet(this.sc.lines, { n: len, xy: Float64Array.from(xy), f: len.map(() => 0) }, 1, 1);
    this.outline.set(0, [250, 240, 214], 0.95, 1.6); this.outline.flow = 0; this.outline.glow = 0.9;
    this.sc.over.unshift(this.outline);
  }
  countryBox(a3: string): [number, number, number, number] | null {
    const r = this.rings; if (!r) return null;
    const c = this.st.geo.countries.findIndex((x) => x.a3 === a3); let best = 0, bb: any = null;
    for (let i = 0; i < r.n.length; i++) if (r.c[i] === c) { const w = (r.bb[i * 4 + 2] - r.bb[i * 4]) * (r.bb[i * 4 + 3] - r.bb[i * 4 + 1]); if (w > best) { best = w; bb = Array.from(r.bb.slice(i * 4, i * 4 + 4)); } }
    return bb;
  }
  showShape(rings: number[][] | null, rgb: [number, number, number] = [255, 225, 160]) {
    if (this.shape) { this.sc.over.splice(this.sc.over.indexOf(this.shape), 1); this.shape.dispose(); this.shape = null; }
    if (!rings?.length) return;
    this.shape = new LineSet(this.sc.lines, { n: rings.map((r) => r.length / 2), xy: Float64Array.from(rings.flat()), f: rings.map(() => 0) }, 1, 1);
    this.shape.set(0, rgb, 1, 1.8); this.shape.flow = 0;
    this.sc.over.push(this.shape);
  }

  // ---- picking
  private nearPt(xy: Float32Array, stride: number, x: number, y: number, px: number, ok: (i: number, d: number) => boolean): { i: number; d: number } | null {
    const cam = this.sc.cam, g = cam.pick(x, y); if (!g) return null;
    const deg = (cam.kmPerPx * px * 4) / 111 + 0.01, cl = Math.max(0.15, Math.cos(g[1] * D2R)); let best: any = null;
    for (let i = 0; i < xy.length / stride; i++) {
      const lon = xy[i * stride], lat = xy[i * stride + 1];
      if (Math.abs(lat - g[1]) > deg || Math.abs(lon - g[0]) > deg / cl) continue;
      const s = cam.project(lon, lat, cam.groundAt(lon, lat)); if (s[2] < 0) continue;
      const d = Math.hypot(s[0] - x, s[1] - y);
      if (d < px && (!best || d < best.d) && ok(i, cam.range)) best = { i, d };
    }
    return best;
  }
  /** what is under a point of the screen. `tight` is for taps while a card is open: only a direct hit counts, so a tap beside something closes the card instead of opening the neighbour */
  at(x: number, y: number, touch: boolean, tight = false): Sel | null {
    const px = (touch ? 22 : 13) * (tight ? 0.6 : 1), pick = this.sc.labels.pick(x, y);
    if (pick?.sel && pick.sel.t !== 'country') return pick.sel;
    for (const [key, s] of this.secs) if (key.startsWith('og_') && s.pts?.goal && s.xy) { const f = this.nearPt(s.xy, 6, x, y, px, (i, r) => s.xy![i * 6 + 4] > r), t = key === KEYS.tank ? 'tank' : 'pool'; if (f && this.st.held) { const x = this.st.held.signed(t, f.i); if (x) return { t, id: x.id }; } }
    if (this.cols?.goal) { const c = this.pickColumn(x, y, px); if (c !== null) return { t: 'prod', i: c }; }
    if (this.fac.some((f) => f.goal)) { const f = this.nearPt(this.facData, 6, x, y, px, (i, r) => this.facData[i * 6 + 4] * (this.grp[i] % 10 < 2 && this.grp[i] !== 1 ? this.reach : 1) > r && this.fac[this.grp[i]].goal > 0); if (f) return { t: 'fac', i: f.i }; }
    if (this.flames?.goal && this.st.flares) { const F = this.st.flares, f = this.nearPt(F.xy as any, 2, x, y - 4, px, (i, r) => { const v = F.v[this.flareYear * F.n + i]; return v > 1 && this.st.holds(F.more.cc[F.c[i]]) && (r < 3500 || v > 40); }); if (f) return { t: 'flare', i: f.i }; }
    for (const [key, s] of this.secs) if (s.pts?.goal && s.xy && !key.startsWith('og_')) { const f = this.nearPt(s.xy, 6, x, y, px, (i, r) => s.xy![i * 6 + 4] > r); if (f) return { t: 'sec', key, i: f.i }; }
    const L = this.fine?.visible ? this.fine : this.coarse, a = L.pick(this.sc.cam, x, y, (touch ? 18 : 8) * (tight ? 0.6 : 1));
    if (a) return { t: 'pipe', i: a.f };
    for (const [key, s] of this.secs) if (s.line?.visible) { const f = s.line.pick(this.sc.cam, x, y, touch ? 16 : 7); if (f) return { t: 'sec', key, i: f.f }; }
    if (pick?.sel) return pick.sel;
    const g = this.sc.cam.pick(x, y);
    if (g && !tight && this.sc.cam.range > 500) { const c = this.countryAt(g[0], g[1]); if (c) return { t: 'country', id: c }; }
    return null;
  }
  private pickColumn(x: number, y: number, px: number): number | null {
    const cam = this.sc.cam; let best: any = null;
    for (const i of new Set(this.colIdx)) {
      const [lon, lat, o, g] = this.prodList[i], h = (o + g) * 1.45e-4; if (h * 6 < cam.kmPerPx * 6) continue;
      const a = cam.project(lon, lat, cam.groundAt(lon, lat)); if (a[2] < 0) continue;
      const b = cam.project(lon, lat, h), ux = b[0] - a[0], uy = b[1] - a[1], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1), d = Math.hypot(a[0] + ux * t - x, a[1] + uy * t - y);
      if (d < px * 0.8 && (!best || d < best.d)) best = { i, d };
    }
    return best ? best.i : null;
  }
  /** only what lies within `km` of a point is drawn, and the last `front` km of it shine */
  revealFrom(lon: number, lat: number, km: number, front = 90) { const u = norm(toEcef(lon, lat)); for (const l of [this.coarse, this.fine]) if (l) { l.revealAt = u; l.reveal = km; l.front = front; } this.sc.points.from = [...u, km]; this.sc.points.front = front; }
}
const short = (t: string) => (t.length > 34 ? t.slice(0, 32) + '…' : t);
/** a pipeline as one continuous walk: its longest chain of parts, joined end to end where they meet */
export function walk(paths: [number, number][][]): { p: [number, number][]; at: number[]; km: number } {
  const L = paths.filter((p) => p.length > 1).map((p) => p.slice()), length = (p: [number, number][]) => { let s = 0; for (let i = 1; i < p.length; i++) s += distKm(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]); return s; };
  L.sort((a, b) => length(b) - length(a));
  let cur = L.shift() ?? [];
  for (let go = true; go && L.length; ) {
    go = false;
    const a = cur[0], b = cur[cur.length - 1]; let best: any = null;
    L.forEach((p, i) => { const s = p[0], e = p[p.length - 1]; for (const [d, end, flip] of [[distKm(...b, ...s), 1, 0], [distKm(...b, ...e), 1, 1], [distKm(...a, ...e), 0, 0], [distKm(...a, ...s), 0, 1]] as [number, number, number][]) if (d < 6 && (!best || d < best.d)) best = { d, i, end, flip }; });
    if (best) { const q = L.splice(best.i, 1)[0]; if (best.flip) q.reverse(); cur = best.end ? cur.concat(q) : q.concat(cur); go = true; }
  }
  const at = [0]; for (let i = 1; i < cur.length; i++) at.push(at[i - 1] + distKm(cur[i - 1][0], cur[i - 1][1], cur[i][0], cur[i][1]));
  return { p: cur, at, km: at[at.length - 1] ?? 0 };
}
/** the place `s` km into a walk */
export function spot({ p, at, km }: ReturnType<typeof walk>, s: number): [number, number] {
  s = clamp(s, 0, km);
  let a = 0, b = at.length - 1; while (b - a > 1) { const m = (a + b) >> 1; at[m] <= s ? (a = m) : (b = m); }
  const t = (s - at[a]) / (at[b] - at[a] || 1); return [p[a][0] + (p[b][0] - p[a][0]) * t, p[a][1] + (p[b][1] - p[a][1]) * t];
}
