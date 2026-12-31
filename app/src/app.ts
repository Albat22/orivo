import { KEYS, groundOf, type Kind } from './ground';
import { bearing, clamp, distKm, wrapLon } from './core/geo';
import { L, lang, nm } from './core/lang';
import { Atlas, spot, walk, type Sel } from './atlas';
import type { Scene } from './scene';
import { FKIND, type Store } from './store';
import { REGIONS, regionIn, type RegionId } from './regions';
import { SECTIONS } from './sections';
import { visible, type ColorBy, type Look } from './style';
import type { View } from './globe/camera';
import type { Label } from './layers/labels';
import { tabOf, type Tab } from './work';

export type LensId = 'net' | 'flares' | 'exports' | 'time' | 'prod' | 'next';
export const LENSES: { id: LensId; ar: string; en: string }[] = [
  { id: 'net', ar: 'الشبكة', en: 'Network' }, { id: 'flares', ar: 'المشاعل', en: 'Flares' }, { id: 'exports', ar: 'الصادرات', en: 'Exports' }, { id: 'prod', ar: 'الإنتاج', en: 'Production' }, { id: 'time', ar: 'الزمن', en: 'Timeline' }, { id: 'next', ar: 'القادم', en: 'Upcoming' },
];
export interface Saved { t: string; h: string }
/** what is on the map besides the lines: every kind of site by itself, wells, names, borders */
export interface Show { kinds: boolean[]; wells: boolean; names: boolean; edges: boolean; lines: boolean }
export const FULL: Show = { kinds: FKIND.map(() => true), wells: false, names: true, edges: true, lines: true }, BARE: Show = { kinds: FKIND.map(() => false), wells: false, names: false, edges: true, lines: true };
/** what the atlas opens with: the pipelines and the names of places, nothing else */
export const START: Show = { ...FULL, kinds: BARE.kinds };
export const packShow = (s: Show) => [...s.kinds, s.wells, s.names, s.edges].map(Number).join('') + (s.lines ? '' : 'x');   // links from before the lines could be hidden have 13 signs
export const unpackShow = (t: string | null): Show | null => { if (!t || !/^[01]{13}x?$/.test(t)) return null; const b = [...t].map((x) => x === '1'); return { kinds: b.slice(0, 10), wells: b[10], names: b[11], edges: b[12], lines: b.length < 14 }; };
/** these lenses have a subject of their own: sites step aside in them, and those asked for there are asked for only there */
const QUIET = ['flares', 'prod', 'exports'];
const same = (a: View, b: View) => distKm(a.lon, a.lat, b.lon, b.lat) < b.range * 0.03 && Math.abs(Math.log(a.range / b.range)) < 0.05 && Math.abs(a.tilt - b.tilt) < 0.05 && Math.abs(Math.sin((a.heading - b.heading) / 2)) < 0.03;

/** Application state and the actions that change it. The UI modules listen through `on`. */
export class App {
  lens: LensId = 'net'; sel: Sel | null = null; panel: string | null = null; country: string | null = null;
  secs = new Set<string>(); show: Show = { ...START }; private extra = BARE.kinds; private extraWells = false; flareYear = 10; year = 2026; playing = false; flight: Flight | null = null;
  look: Look = { lines: true, subs: [true, true, true], life: [true, true, true, false, false], colorBy: 'sub', country: null, only: null, base: null, dim: 1, year: null, future: false, hot: -1, dark: false };
  private subs: ((what: string) => void)[] = []; private userHour: number | null = null; private restyleAt = 0;
  /** moves the app made by itself: where each began and where it goes. Leaving a lens, or closing a card on the way to it, undoes them */
  private trip: { from: View; to: View } | null = null; private lensTrip: { from: View; to: View } | null = null;
  /** where the map rests: the whole region in view */
  get homeView(): View { const v = REGIONS[this.store.region.id].view; return { ...v, range: v.range * (this.phone() ? 1.35 : 1) }; }
  /** the country or the region the figures are about; null: the whole world */
  get place() { return this.country ? this.store.country.get(this.country)! : this.store.whole; }
  /** the region that is on its way */
  coming: RegionId | null = null; private goes = 0;
  /** loads another part of the world and shows it. `move`: the map goes there */
  async setRegion(id: RegionId, move = true): Promise<boolean> {
    const n = ++this.goes, st = this.store, still = () => n === this.goes;
    if (id !== st.region.id) {
      this.coming = id; this.emit('region');
      const ok = await st.enter(id, still).catch(() => null);
      if (!still()) return false;
      this.coming = null; if (!ok) { this.emit('region'); this.emit('fail'); return false; }
      const a = this.atlas; this.stopTour(); this.drop(); if (this.country && !st.holds(this.country)) { this.country = null; a.showCountry(null); }
      if (!st.holds('IRQ')) this.onlyHeld(null);
      a.swap(); this.apply(); a.setFac(true, this.kinds); this.drill(); this.subject(); this.notes();
      this.emit('region'); this.emit('lens'); this.emit('sel');
      a.rest(() => new Promise((r) => setTimeout(r, 30))).then(() => still() && this.emit('show')).catch(() => still() && this.emit('fail'));
    } else if (this.coming) { this.coming = null; this.emit('region'); }
    if (move) { if (this.country) this.setCountry(null); this.lensTrip = null; this.scene.cam.flyTo(this.homeView); }
    return true;
  }
  /** the region something can be shown in, when it is not this one */
  private away(s: Sel): RegionId | null {
    const st = this.store, now = st.region.id; if (now === 'all') return null;
    if (s.t === 'pipe') return st.has(s.i) ? null : 'all';
    if (s.t === 'fac') return !st.fac || st.hasSite(s.i) ? null : 'all';
    return (s.t === 'iraq' && now !== 'irq') || ((s.t === 'tank' || s.t === 'pool') && !st.holds('IRQ')) ? 'irq' : null;
  }
  /** what the lens is about, as far as it has to be drawn for the region */
  private subject() {
    const a = this.atlas, l = this.lens, lost = () => { if (this.lens === l) this.emit('fail'); }; this.store.wide = !!this.tourFrom;
    a.setFlames(l === 'flares', this.flareYear).catch(lost); a.setColumns(l === 'prod', this.look.subs).catch(lost);
  }
  phone = () => innerWidth <= 920 || innerHeight <= 560;
  /** a phone on its side: there the card stands beside the map, as on a desk */
  side = () => innerWidth >= 700 && innerHeight <= 560;

  constructor(public scene: Scene, public store: Store, public atlas: Atlas) {
    const cam = scene.cam;
    cam.onHold = (x, y) => { const g = cam.pick(x, y); if (g && !this.ruler) this.select({ t: 'spot', lon: g[0], lat: g[1] }, true); };
    cam.onTap = (x, y, kind) => {
      if (this.pop) return this.setPop(null);
      if (this.ruler) { const g = cam.pick(x, y); if (g) this.mark(g); return; }
      const s = atlas.at(x, y, kind !== 'mouse', !!(this.sel || this.panel)); s ? this.select(s, true) : this.close();
    };
    scene.onFrame.push((dt) => { atlas.tick(); this.step(dt); });
  }
  on(f: (what: string) => void) { this.subs.push(f); }
  emit(what: string) { for (const f of this.subs) f(what); }

  apply() {
    const l = this.lens, k = this.look;
    k.lines = this.lined; this.atlas.setSubs(k.subs); this.atlas.setReach(!k.lines);
    k.country = this.country; k.future = l === 'next'; k.year = l === 'time' ? this.year : null;
    k.dim = k.only ? 1 : { net: 1, flares: 0.2, exports: 0.34, time: 1, prod: 0.22, next: 1 }[l];
    k.hot = this.sel?.t === 'pipe' ? this.sel.i : -1;
    if (k.hot >= 0 && k.dim < 1) k.dim *= 1;
    this.atlas.apply(k);
  }
  /** whether the pipelines are on the map. Hidden at the start, they still show in the lenses and stops that are about them */
  get lined() { return this.show.lines || this.lens !== 'net' || !!this.tourFrom; }
  /** the black map: relief and coast only, so that the lines stand out. `now` skips the fade */
  setDark(on: boolean, now = false) {
    this.look.dark = on; this.scene.darkGoal = +on; if (now) this.scene.dark = +on;
    this.atlas.setDark(on); this.apply(); this.emit('dark');
  }
  /** forgets the open card and what it put on the map */
  private drop() { this.stopFlight(); this.sel = null; this.panel = null; this.trip = null; this.look.only = null; this.atlas.showShape(null); this.notes(); }
  async setLens(l: LensId, move = true) {
    const was = this.lens, here = this.rest;
    this.stopTour(); this.drop(); this.playing = false;
    this.lens = l;
    if (l !== 'time') this.year = 2026;
    this.apply();
    const a = this.atlas, cam = this.scene.cam, small = this.phone() ? 1.35 : 1;
    this.extra = BARE.kinds; this.extraWells = false; a.setFac(true, this.kinds); this.drill();
    this.scene.terrain.glowGoal = l === 'flares' ? 0.16 : 1;
    a.setArcs(l === 'exports'); this.subject(); this.notes();
    // flares are a night subject; the light comes back when the lens is left
    if (l === 'flares' && was !== 'flares') { this.userHour = this.scene.hourGoal; if (this.scene.hourGoal > 5 && this.scene.hourGoal < 19.5) this.scene.setHour(21.2); }
    else if (was === 'flares' && l !== 'flares' && this.userHour !== null) { this.scene.setHour(this.userHour); this.userHour = null; }
    this.emit('lens');
    // exports and production have a view of their own. Leaving gives back the view they were entered from, unless the map was moved meanwhile
    const t = this.lensTrip, put = !!t && (same(here, t.to) || (was === 'exports' && here.range > 6000)); this.lensTrip = null;
    if (!move) return;
    const go = (from: View, to: View) => { this.lensTrip = { from, to }; cam.flyTo(to); };
    if (l === 'exports') go(put ? t!.from : here, { lon: 74, lat: 22, range: 11500 * small, tilt: 0.32, heading: 0 });
    else if (l === 'prod') { const from = put ? t!.from : here; go(from, { ...from, tilt: 0.95, range: clamp(from.range, 1500, 3600) }); }
    else if (put) cam.flyTo(t!.from);
    else if (was === 'exports' && !t) this.country ? this.focus(this.country) : cam.flyTo(this.homeView);
    else if (was === 'prod') cam.flyTo({ ...here, tilt: Math.min(here.tilt, t?.from.tilt ?? this.homeView.tilt) });
  }
  /** the view the map rests at, or will once the card's own flight is undone */
  private get rest(): View { const cam = this.scene.cam, t = this.trip; return cam.goal ? (cam.goal === t?.to ? t.from : cam.goal) : cam.view; }
  notes() {
    const l = this.lens, st = this.store, t = tabOf(this.panel), n: Label[] = t && st.crew ? st.crew.labels(t) : [];
    if (st.held && st.holds('IRQ')) for (const k of ['tank', 'pool'] as const) if (this.secs.has(KEYS[k])) n.push(...st.held.labels(k));
    if (l === 'exports') {
      const e = st.content.exports;
      n.push({ t: nm(e.origin), lon: e.origin.lon, lat: e.origin.lat, style: 'value', pri: -9, max: 30000 });
      e.dest.forEach((d, i) => n.push({ t: nm(d), sub: `${Math.round(d.bpd / 1000)}${L(' ألف ب/ي', 'k b/d')}`, lon: d.lon, lat: d.lat, style: 'value', pri: -8, max: 30000, sel: { t: 'dest', i } }));
    }
    this.atlas.notes = n;
    if (l === 'prod') st.prod().then((p) => {
      if (this.lens !== 'prod' || this.atlas.notes !== n || n.length) return;   // left meanwhile, or the names belong to an open section
      const S = this.look.subs, v = (f: any) => (S[0] ? f[2] : 0) + (S[1] ? f[3] : 0);
      const top = p.f.map((f, i) => ({ f, i })).filter((x) => v(x.f) > (st.wide || !st.region.cc.size ? 90000 : 20000) && st.holds(x.f[4][0][2])).sort((a, b) => v(b.f) - v(a.f)).slice(0, 260);
      this.atlas.notes = top.map(({ f, i }, k) => ({ t: L(f[4][0][1] || f[4][0][0], f[4][0][0] || f[4][0][1]), lon: f[0], lat: f[1], style: 'site', pri: -5 + k * 0.05, max: k < 10 ? 9000 : k < 50 ? 4200 : 2200, sel: { t: 'prod', i } }));
    });
  }

  /** opens the card of something and, unless it was touched on the map, goes there. `keep`: the place itself was asked for (a search result), so closing the card does not call the camera back */
  select(s: Sel | null, fromMap = false, keep = false) {
    const far = s && this.away(s); if (far) { this.setRegion(far, false).then((ok) => ok && !(s.t === 'pipe' && !this.store.has(s.i)) && this.select(s, fromMap, keep)); return; }
    this.stopTour();
    if (this.flight && !(s?.t === 'pipe' && s.i === this.flight.pipe)) this.stopFlight();
    // lines lit by name stay lit while one of them, or something beside them, is looked at. A company opened from the companies section keeps its own
    const k = this.look, own = s?.t === 'company' && tabOf(this.panel) ? this.store.crew?.linesOf(s.id) : null;
    const g = s?.t === 'tank' || s?.t === 'pool' ? this.store.held?.get(s.t, s.id) : null;
    if (own?.length) k.only = new Set(own); else if (g) k.only = g.pipes.length ? new Set(g.pipes.map((p) => p[0])) : null; else if (!s || s.t === 'company' || s.t === 'iraq' || s.t === 'country' || (s.t === 'pipe' && !k.only?.has(s.i))) k.only = null;
    if (s?.t === 'tank' || s?.t === 'pool') { if (!this.secs.has(KEYS[s.t])) this.toggleSec(KEYS[s.t]); }
    this.sel = s; this.panel = null; this.notes();
    if (s?.t === 'country' && this.store.holds(s.id)) this.setCountry(s.id, false);
    this.atlas.showShape(null);
    this.apply(); this.emit('sel');
    if (s && !fromMap) this.goto(s, () => keep || this.sel === s, !keep);
  }
  /** `move`: the map may go to what the panel is about. A link brings its own view */
  open(p: string | null, move = true) {
    if (p && /^(iraq|work|ground)/.test(p) && !this.store.holds('IRQ')) { this.setRegion('irq', false).then((ok) => ok && this.open(p, move)); return; }
    this.stopTour(); this.stopFlight(); this.sel = null; this.panel = p; this.look.only = null; this.atlas.showShape(null); this.notes(); this.apply(); this.emit('sel'); this.work(move); this.ground(move); }
  /** the section of tanks and reservoirs: the open tab puts its layer on the map */
  async ground(move = false) {
    const p = this.panel, t = groundOf(p); if (!t) return;
    const g = await this.store.ground().catch(() => null); if (!g || this.panel !== p) return;
    if (!this.secs.has(KEYS[t])) this.toggleSec(KEYS[t]);
    if (move) this.focus('IRQ', () => this.panel === p);
  }
  groundTab(t: Kind) { this.panel = 'ground:' + t; this.ground(); this.emit('panel'); }
  /** the tab of the companies section that was open last */
  tab: Tab = 'make';
  /** the companies section: the open tab lights its lines on the map and writes the names on them */
  async work(move = false) {
    const p = this.panel, t = tabOf(p); if (!t) return; this.tab = t;
    const w = await this.store.work().catch(() => null); if (!w || this.panel !== p) return;
    this.look.only = new Set(w.lines[t].keys()); this.apply(); this.notes();
    if (move) this.focus('IRQ', () => this.panel === p);
  }
  workTab(t: Tab) { this.panel = 'work:' + t; this.work(); this.emit('panel'); }
  close() {
    if (!this.sel && !this.panel) return;
    const cam = this.scene.cam, t = this.trip, way = t && (cam.goal ?? cam.cut) === t.to;
    this.drop(); this.apply(); this.emit('sel');
    if (way) cam.flyTo(t.from);
  }
  /** how many steps in we are, and one step out: tour or card, then lens, then country */
  get depth() { return +!!this.pop + +!!this.ruler + this.inside; }
  private get inside() { return this.tour ? 1 : +!!(this.sel || this.panel) + +(this.lens !== 'net') + +!!this.country; }
  back(): boolean {
    if (this.pop) this.setPop(null); else if (this.ruler) this.measure(null); else if (this.tour) this.stopTour(true); else if (this.sel || this.panel) this.close(); else if (this.lens !== 'net') this.setLens('net'); else if (this.country) this.setCountry(null); else return false;
    return true;
  }
  setCountry(a3: string | null, move = true) {
    this.country = a3; this.apply(); this.atlas.showCountry(a3); this.emit('lens');
    if (a3 && move) this.focus(a3);
  }
  async focus(a3: string, still = () => this.country === a3, undo = true) { await this.atlas.loadRings(); const b = still() && this.atlas.countryBox(a3); if (b) this.fit(b, a3 === 'IRQ' ? 0.45 : 0.3, undo); }
  /** the width of a card that stands at the side; the same numbers are in styles.css */
  sheetW() { return this.side() ? Math.min(innerWidth * 0.47, 400) : 408; }
  /** frames a lon/lat box in the free part of the screen */
  fit(b: [number, number, number, number], tilt = 0.35, undo = true, max = 9000) {
    const cam = this.scene.cam, lon = (b[0] + b[2]) / 2, lat = (b[1] + b[3]) / 2, w = distKm(b[0], lat, b[2], lat), hh = distKm(lon, b[1], lon, b[3]);
    const free = this.side() ? [1 - this.sheetW() / innerWidth, 0.72] : this.phone() ? [1, 0.45] : [(innerWidth - 420) / innerWidth, 0.78], half = 1 / cam.fy;
    const r = Math.max(hh / 2 / (half * free[1]), w / 2 / (half * cam.aspect * free[0])) * 1.18;
    return this.travel({ lon, lat, range: clamp(r, 14, max), tilt: this.tiltFor(r, tilt), heading: 0 }, undo);
  }
  /** a flight on behalf of the open card; closing the card on the way undoes it */
  travel(to: Partial<View>, undo = true) { const cam = this.scene.cam, from = this.rest, p = cam.flyTo(to); this.trip = undo ? { from, to: cam.goal! } : null; return p; }
  private tiltFor(r: number, t: number) { return r > 5000 ? 0.1 : r < 200 ? Math.max(t, 0.75) : t; }
  /** `still` is asked again when the data arrives: the card may be gone by then */
  private goto(s: Sel, still: () => boolean, undo: boolean) {
    const st = this.store, cam = this.scene.cam, at = (lon: number, lat: number, range: number, tilt = 0.85) => this.travel({ lon, lat, range, tilt }, undo);
    if (s.t === 'pipe') this.fit(st.pipes.bb[s.i], 0.5, undo);
    else if (s.t === 'country') this.focus(s.id, still, undo);
    else if (s.t === 'spot') at(s.lon, s.lat, s.me ? 160 : Math.min(cam.range, 400), 0.6);
    else if (s.t === 'fac' && st.fac) { const a = st.fac.a[s.i]; at(st.fac.xy[s.i * 2], st.fac.xy[s.i * 2 + 1], clamp(Math.sqrt(a) * 9, 14, 160)); }
    else if (s.t === 'flare' && st.flares) at(st.flares.xy[s.i * 2], st.flares.xy[s.i * 2 + 1], Math.min(cam.range, 170));
    else if (s.t === 'prod') st.prod().then((p) => still() && at(p.f[s.i][0], p.f[s.i][1], Math.min(this.rest.range, 1600), 0.95));
    else if (s.t === 'dest') { const e = st.content.exports, d = e.dest[s.i], m = distKm(e.origin.lon, e.origin.lat, d.lon, d.lat); this.travel({ lon: wrapLon(e.origin.lon + wrapLon(d.lon - e.origin.lon) / 2), lat: (d.lat + e.origin.lat) / 2 * 0.8, range: clamp(m * 2, 3500, 15000), tilt: 0.3, heading: 0 }, undo); }
    else if (s.t === 'tank' || s.t === 'pool') st.ground().then((g) => { const x = g.get(s.t, s.id); if (x?.at && still()) at(x.at[0], x.at[1], s.t === 'tank' ? 22 : 130, s.t === 'tank' ? 0.95 : 0.7); });
    else if (s.t === 'iraq') {
      const it = st.content.iraq.items.find((x) => x.id === s.id)!;
      if (it.p?.length) this.fitAll(it.p, undo); else if (it.f?.length) st.loadFac().then((F) => still() && at(F.xy[it.f![0] * 2], F.xy[it.f![0] * 2 + 1], 90));
    } else if (s.t === 'company') { const c = st.company(s.id)!, l = (this.look.only ? [...this.look.only] : c.p?.length ? c.p : st.crew?.linesOf(s.id) ?? []).filter((i) => st.has(i)); if (l.length) this.fitAll(l, undo); else if (c.hq) at(c.hq[0], c.hq[1], 400, 0.4); }
  }
  fitAll(ids: number[], undo = true) {
    const b: [number, number, number, number] = [180, 90, -180, -90];
    for (const i of ids) { const q = this.store.pipes.bb[i]; b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[3]); }
    return this.fit(b, 0.45, undo);
  }
  home() { this.close(); if (this.lens !== 'net') this.setLens('net', false); if (this.country) this.setCountry(null); this.scene.cam.flyTo(this.homeView); }
  setHour(h: number) { this.userHour = null; this.scene.setHour(h); }
  setFlareYear(i: number) { this.flareYear = i; if (this.lens === 'flares') this.atlas.setFlames(true, i); this.emit('lens'); }
  toggleSub(i: number) { const s = this.look.subs; s[i] = !s[i]; this.apply(); if (this.lens === 'prod') { this.atlas.setColumns(true, s); this.notes(); } this.emit('lens'); }
  /** the two switches in front: condensate is a liquid and goes with the oil */
  toggleFuel(gas: boolean) { const s = this.look.subs, on = !s[+gas]; s[+gas] = on; if (!gas) s[2] = on; this.apply(); this.emit('lens'); }
  toggleLife(i: number) { this.look.life[i] = !this.look.life[i]; this.apply(); this.emit('lens'); }
  setYear(y: number) { this.year = y; const now = performance.now(); if (now - this.restyleAt > 60 || !this.playing) { this.restyleAt = now; this.apply(); } this.emit('year'); }
  /** what the map is all about for now, the tanks or the reservoirs, and what was on it before */
  about: Kind | null = null; private before: { show: Show; secs: string[] } | null = null;
  /** leaves only the tanks, or only the reservoirs, and the lines that feed or drain them on the map; null brings back what was there. `move`: the map goes to them */
  async onlyHeld(t: Kind | null, move = true) {
    if (t === this.about) return;
    const layers = (l: string[]) => { for (const k of new Set([...l, ...this.secs])) if (l.includes(k) !== this.secs.has(k)) this.toggleSec(k); };
    if (!t) { const b = this.before ?? { show: START, secs: [] }; this.freeLines(); layers(b.secs); this.setShow({ ...b.show }); return; }
    const g = await this.store.ground().catch(() => null); if (!g) return this.emit('fail'); if (t === this.about) return;
    if (!this.about) this.before = { show: { ...this.show }, secs: [...this.secs] };
    this.about = t; layers([KEYS[t]]); this.look.base = new Set(g.list(t).flatMap((x) => x.pipes.map((p) => p[0])));
    this.setShow({ kinds: BARE.kinds, wells: false, lines: true }); this.apply(); this.emit('lens'); this.emit('show');
    if (move) { if (this.phone()) this.setPop(null); this.focus('IRQ', () => this.about === t); }
  }
  /** all lines may show again; the rest stays as it is */
  freeLines() { if (!this.about) return; this.about = null; this.look.base = null; this.before = null; this.apply(); this.emit('lens'); this.emit('show'); }
  toggleSec(k: string) { const on = !this.secs.has(k); on ? this.secs.add(k) : this.secs.delete(k); this.atlas.setSection(k, on).then(() => this.notes()).catch(() => { this.secs.delete(k); this.emit('panel'); this.emit('fail'); }); this.emit('panel'); }
  /** the kinds of sites on the map under this lens */
  get kinds() { return QUIET.includes(this.lens) ? this.extra : this.show.kinds; }
  toggleKind(k: number) { const n = this.kinds.map((v, i) => (i === k ? !v : v)); if (QUIET.includes(this.lens)) this.extra = n; else this.show.kinds = n; this.atlas.setFac(true, n); this.emit('show'); }
  setShow(s: Partial<Show>) {
    const n = (this.show = { ...this.show, ...s }), a = this.atlas, lines = s.lines !== undefined && s.lines !== this.look.lines; if (s.kinds) this.extra = s.kinds; if (s.wells !== undefined) this.extraWells = s.wells;
    a.setFac(true, this.kinds); a.setNames(n.names); a.setEdges(n.edges); this.drill();
    if (lines) { this.apply(); this.emit('lens'); } this.emit('show');
  }
  get wells() { return QUIET.includes(this.lens) ? this.extraWells : this.show.wells; }
  drill() { return this.atlas.setWells(this.wells).then(() => this.emit('wells')).catch(() => { this.show.wells = this.extraWells = false; this.emit('show'); this.emit('fail'); }); }
  setColor(b: ColorBy) { this.look.colorBy = b; this.apply(); this.emit('lens'); }
  /** the small window that is open over the map, if any */
  pop: string | null = null;
  setPop(p: string | null) { if (p === this.pop) return; this.pop = p; this.emit('pop'); }

  // ---- measuring on the ground
  ruler: [number, number][] | null = null;
  measure(from: [number, number][] | null) { this.setPop(null); this.ruler = from; this.emit('ruler'); }
  mark(p: [number, number]) { this.ruler?.push(p); this.emit('ruler'); }
  unmark() { this.ruler?.pop(); this.emit('ruler'); }

  /** km by substance and by status for what is switched on right now */
  totals() {
    const p = this.store.pipes, k = this.look, sub = [0, 0, 0], life = [0, 0, 0, 0, 0], cc = this.country, seen = new Set<number>(); let n = 0;
    const ci = cc ? p.cc.indexOf(cc) : -1, sea = p.cc.indexOf('SEA'), open: Look = { ...k, lines: true, subs: [true, true, true], life: k.life };
    for (let i = 0; i < p.km.length; i++) {
      if (cc && !p.c[i].includes(ci)) continue;
      if (p.l[i] === '9') continue; const km = this.store.inside(i, cc);
      if (k.subs[+p.s[i]]) life[+p.l[i]] += km;
      if (visible(this.store, i, open)) { sub[+p.s[i]] += km; if (k.subs[+p.s[i]]) { n++; for (const c of p.c[i]) if (c !== sea) seen.add(c); } }
    }
    return { sub, life, n, countries: seen.size, km: sub.reduce((a, v, i) => a + (k.subs[i] ? v : 0), 0) };
  }

  // ---- things that move by themselves
  private step(dt: number) {
    if (this.playing) {
      this.yearF += dt * 7;
      if (this.yearF >= 2026) { this.playing = false; this.setYear(2026); this.emit('lens'); } else if (Math.floor(this.yearF) !== this.year) this.setYear(Math.floor(this.yearF));
    }
    this.flight?.step(dt);
  }
  private yearF = 2026;
  play() { this.playing = !this.playing; if (this.playing) { this.yearF = this.year >= 2025 ? 1935 : this.year; this.setYear(Math.floor(this.yearF)); } this.emit('lens'); }

  fly(pipe: number) { if (this.flight) { this.flight.toggle(); return; } this.flight = new Flight(this, pipe); if (!this.flight.path.km) { this.flight = null; return; } this.flight.begin(); this.emit('flight'); }
  stopFlight() { if (!this.flight) return; this.flight = null; this.scene.cam.follow = null; this.emit('flight'); }
  tour: { i: number; timer: number } | null = null; private tourFrom: { view: View; hour: number } | null = null;
  startTour() { this.close(); this.onlyHeld(null); this.tourFrom = { view: this.rest, hour: this.scene.hourGoal }; this.store.wide = true; this.apply(); }
  /** `undo` puts the map back as it was before the tour; without it (the map was touched) you stay where the tour brought you */
  stopTour(undo = false) {
    if (!this.tour) return;
    clearTimeout(this.tour.timer); this.tour = null; this.emit('tour');
    const f = this.tourFrom; this.tourFrom = null; if (this.store.wide) { this.subject(); this.notes(); } this.apply();
    if (undo && f) { this.setLens('net', false); this.scene.setHour(f.hour); this.scene.cam.flyTo(f.view); }
  }

  // ---- the address keeps the view, so any link opens what its sender saw
  hash() {
    const c = this.scene.cam.view, q: string[] = [`v=${c.lon.toFixed(3)},${c.lat.toFixed(3)},${c.range.toFixed(c.range < 50 ? 1 : 0)},${c.tilt.toFixed(2)},${c.heading.toFixed(2)}`, `r=${this.store.region.id}`];
    if (this.lens !== 'net') q.push('l=' + this.lens);
    if (this.country) q.push('c=' + this.country);
    if (Math.abs(this.scene.hourGoal - 16.6) > 0.05) q.push('h=' + this.scene.hourGoal.toFixed(1));
    if (this.look.dark) q.push('m=dark');
    if (this.look.colorBy !== 'sub') q.push('b=' + this.look.colorBy);
    if (packShow(this.show) !== packShow(FULL)) q.push('f=' + packShow(this.show));
    if (!this.look.subs.every(Boolean)) q.push('n=' + this.look.subs.map(Number).join(''));
    if (lang !== 'ar') q.push('lang=' + lang);
    if (this.secs.size) q.push('x=' + [...this.secs].join(','));
    if (this.about) q.push(`o=${this.about}s`);
    const s = this.sel;
    if (s?.t === 'spot') { if (!s.me) q.push(`s=spot.${s.lon.toFixed(4)},${s.lat.toFixed(4)}`); }   // where somebody stands is nobody else's business
    else if (s && s.t !== 'sec' && s.t !== 'country') { const g = s.t === 'pipe' ? this.store.pipes.g[s.i]?.[0] : undefined; q.push(`s=${s.t}.${g !== undefined ? this.store.pipes.pid[g] : 'id' in s ? s.id : s.i}`); }
    if (this.panel) q.push('p=' + this.panel);
    return '#' + q.join('&');
  }
  /** `again`: the same person coming back to a page they left. The place is kept, but production and exports, which take over the view, are not reopened by themselves */
  async restore(hash: string, again = false): Promise<boolean> {
    const q = new URLSearchParams(hash.replace(/^#/, '')), v = q.get('v')?.split(',').map(Number);
    if (!v || v.length < 5 || v.some((n) => !Number.isFinite(n))) return false;
    const reg = regionIn(hash); if (reg !== this.store.region.id && !(await this.setRegion(reg, false))) return false;
    const view = { lon: v[0], lat: v[1], range: v[2], tilt: v[3], heading: v[4] }, l = LENSES.find((x) => x.id === q.get('l'))?.id ?? 'net';
    if (again && (l === 'prod' || l === 'exports')) { q.delete('s'); q.delete('p'); this.scene.cam.set(l === 'prod' ? { ...view, tilt: Math.min(view.tilt, this.homeView.tilt) } : this.homeView); }
    else { this.scene.cam.set(view); if (l !== this.lens) this.setLens(l, false); }
    if (q.get('f') === '10000000001110') { q.set('f', packShow(START)); q.delete('n'); }   // for a day the atlas opened with wells, and left that in addresses
    const f = unpackShow(q.get('f')) ?? FULL; if (packShow(f) !== packShow(this.show)) this.setShow(f);
    const n = q.get('n') ?? '111'; if (/^[01]{3}$/.test(n) && n !== this.look.subs.map(Number).join('')) { this.look.subs = [...n].map((x) => x === '1'); this.apply(); this.emit('lens'); }
    const by = q.get('b') ?? 'sub'; if (by !== this.look.colorBy && ['sub', 'dia', 'life', 'qual', 'year', 'each'].includes(by)) this.setColor(by as ColorBy);
    const c = q.get('c'); if (c ? this.store.country.has(c) : this.country) this.setCountry(c, false);
    const h = Number(q.get('h') ?? NaN); if (h >= 0 && h <= 24) this.scene.setHour(h, true);
    const x = new Set(q.get('x')?.split(',').filter((k) => k in SECTIONS)); for (const k of new Set([...x, ...this.secs])) if (x.has(k) !== this.secs.has(k)) this.toggleSec(k);
    const o = ({ tanks: 'tank', pools: 'pool' } as Record<string, Kind>)[q.get('o') ?? '']; if (o) { if (o !== this.about) { await this.onlyHeld(o, false); this.before = null; } } else this.freeLines();
    const s = q.get('s');
    if (s) {
      const [t, id] = [s.slice(0, s.indexOf('.')), s.slice(s.indexOf('.') + 1)]; let P = this.store.pipes;
      if (t === 'fac') await this.store.loadFac(); if (t === 'flare') await this.store.loadFlares();
      let i = Number(id);
      if (t === 'pipe' && /^P/.test(id)) { if (!P.pid.includes(id) && this.store.region.id !== 'all' && (await this.setRegion('all', false))) P = this.store.pipes; const g = P.pid.indexOf(id); i = Number(Object.keys(P.g).find((k) => P.g[k].includes(g)) ?? NaN); }
      if (t === 'tank' || t === 'pool') await this.store.ground().catch(() => null);
      if (t === 'company' && !this.store.company(id)) await this.store.work().catch(() => null);
      const ok = t === 'tank' || t === 'pool' ? !!this.store.held?.get(t, id) : t === 'company' ? !!this.store.company(id) : t === 'iraq' ? this.store.content.iraq.items.some((x) => x.id === id) : Number.isInteger(i) && i >= 0 && i < ({ pipe: P.km.length, fac: this.store.fac?.k.length ?? 0, flare: this.store.flares?.n ?? 0, dest: this.store.content.exports.dest.length, prod: 4000 }[t] ?? 0);
      const [lon, lat] = id.split(',').map(Number);
      if (t === 'spot' && Math.abs(lon) <= 180 && Math.abs(lat) <= 85) this.select({ t: 'spot', lon, lat }, true);
      else if (ok && !(t === 'fac' && this.store.region.id === 'all' && !this.store.hasSite(i))) this.select((t === 'company' || t === 'iraq' || t === 'tank' || t === 'pool' ? { t, id } : { t, i }) as Sel, true);
    } else if (q.get('p')) this.open(q.get('p'), false); else this.close();
    return true;
  }
}

/** Follows a pipeline from end to end, low over the ground. */
export class Flight {
  path: ReturnType<typeof walk>; s = 0; paused = false; private speed: number; private head = 0; private look: number; private ready = false; private range: number;
  constructor(private app: App, public pipe: number) {
    this.path = walk(app.store.paths(pipe));
    this.speed = this.path.km / clamp(this.path.km / 14, 16, 75);
    this.look = clamp(this.path.km * 0.05, 1.5, 45); this.range = clamp(this.path.km * 0.11, 9, 95);
  }
  at(s: number) { return spot(this.path, s); }
  private dir(s: number) { const a = this.at(s - this.look * 0.3), b = this.at(s + this.look); return (bearing(...a, ...b) * Math.PI) / 180; }
  async begin() {
    const [lon, lat] = this.at(this.s); this.head = this.dir(this.s);
    const ok = await this.app.travel({ lon, lat, range: this.range, tilt: 1.12, heading: this.head });
    if (!ok || this.app.flight !== this) { if (this.app.flight === this) this.pause(); return; }
    this.ready = true; this.app.scene.cam.follow = (dt) => this.move(dt);
  }
  pause() { this.paused = true; this.app.emit('flight'); }
  toggle() { if (this.s >= this.path.km) this.s = 0; this.paused = !this.paused; if (!this.paused) { this.ready = false; this.begin(); } else { this.app.scene.cam.follow = null; } this.app.emit('flight'); }
  seek(f: number) { this.s = f * this.path.km; if (!this.ready || this.paused) { const [lon, lat] = this.at(this.s); this.app.scene.cam.set({ lon, lat, range: this.range, tilt: 1.12, heading: this.dir(this.s) }); } this.app.emit('fly'); }
  private move(dt: number) {
    const cam = this.app.scene.cam; this.s += this.speed * dt;
    const g = this.dir(this.s), d = Math.atan2(Math.sin(g - this.head), Math.cos(g - this.head)); this.head += d * (1 - Math.exp(-dt * 1.3));
    [cam.lon, cam.lat] = this.at(this.s); cam.heading = this.head;
    cam.range += (this.range - cam.range) * (1 - Math.exp(-dt * 2)); cam.tilt += (1.12 - cam.tilt) * (1 - Math.exp(-dt * 2));
    this.app.emit('fly');
    if (this.s >= this.path.km) { cam.follow = null; this.ready = false; this.pause(); }
  }
  step(_dt: number) { if (this.ready && !this.paused && !this.app.scene.cam.follow) { this.ready = false; this.pause(); } }
}
