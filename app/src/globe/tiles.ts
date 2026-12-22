import type { GL } from '../core/gl';
import { texture } from '../core/gl';

/** A texture array addressed toroidally: tile (z, x, y) always lands in layer z mod L, slot (x mod S, y mod S). */
export class TileCache {
  tex: WebGLTexture; slots: WebGLTexture;
  table: Float32Array; heights = new Map<number, Int16Array>();
  private dirty = true;
  private fading = new Set<number>();
  constructor(private gl: GL, public S: number, public L: number, public minZ: number, public maxZ: number, srgbLinear = true) {
    void srgbLinear;
    const T = gl.TEXTURE_2D_ARRAY;
    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T, this.tex);
    gl.texStorage3D(T, 1, gl.RGBA8, S * 256, S * 256, L);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.table = new Float32Array(S * S * L * 4);
    this.slots = texture(gl, { w: S * S, h: L, data: this.table, format: 'rgba32f' });
  }
  slot(z: number, x: number, y: number) { return (z % this.L) * this.S * this.S + (y % this.S) * this.S + (x % this.S); }
  has(z: number, x: number, y: number) { const i = this.slot(z, x, y) * 4, t = this.table; return t[i + 3] > 0 && t[i] === x && t[i + 1] === y && t[i + 2] === z; }
  put(z: number, x: number, y: number, src: ImageBitmap | Uint8Array, hs?: Int16Array) {
    const gl = this.gl, T = gl.TEXTURE_2D_ARRAY, s = this.slot(z, x, y);
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T, this.tex);
    const ox = (x % this.S) * 256, oy = (y % this.S) * 256;
    if (src instanceof Uint8Array) gl.texSubImage3D(T, 0, ox, oy, z % this.L, 256, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else { gl.texSubImage3D(T, 0, ox, oy, z % this.L, 256, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, src); src.close(); }
    this.table.set([x, y, z, 0.02], s * 4);
    if (hs) this.heights.set(s, hs);
    this.fading.add(s); this.dirty = true;
  }
  clear() { this.table.fill(0); this.heights.clear(); this.fading.clear(); this.dirty = true; }
  update(dt: number) {
    for (const s of this.fading) { const a = Math.min(1, this.table[s * 4 + 3] + dt * 2.8); this.table[s * 4 + 3] = a; this.dirty = true; if (a >= 1) this.fading.delete(s); }
    if (!this.dirty) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.slots);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.S * this.S, this.L, gl.RGBA, gl.FLOAT, this.table);
    this.dirty = false;
  }
}

export interface Source { id: string; maxZ: number; url: (z: number, x: number, y: number) => string; credit: string; next?: Source }
const GIBS: Source = {
  id: 'gibs', maxZ: 8, credit: 'NASA Blue Marble (GIBS)',
  url: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpeg`,
};
/** The 2016 mosaic: CC BY 4.0, unlike the editions from 2017 on. The service lists it without a year in its name. */
export const EOX: Source = {
  id: 'eox', maxZ: 14, next: GIBS,
  credit: '<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>',
  url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`,
};
/** First level of the close-up imagery. Blue Marble looks better from afar: its deserts keep their colour. */
export const NEAR = 8;
export const DEM: Source = { id: 'dem', maxZ: 12, credit: 'AWS Terrain Tiles', url: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png` };

interface Want { z: number; x: number; y: number; pri: number }
/** Streams whatever the view asks for into the two caches, nearest tiles first. */
export class Streamer {
  private workers: Worker[] = [];
  private jobs = new Map<number, { kind: 'color' | 'geo'; z: number; x: number; y: number; key: string; src: Source }>();
  private busy = new Set<string>(); private failed = new Map<string, number>();
  private ready: { key: string; put: () => void }[] = [];
  private asked = new Map<number, (hs: Int16Array | null) => void>();
  private id = 0; private errs = 0; private oks = 0;
  source: Source = EOX;
  onSource: () => void = () => {};
  online = true;
  constructor(private color: TileCache, private geo: TileCache) {
    for (let i = 0; i < 3; i++) {
      const w = new Worker(new URL('./tile.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e) => this.done(e.data);
      this.workers.push(w);
    }
  }
  get pending() { return this.jobs.size + this.ready.length; }
  /** the heights of one tile, for a reader outside the view such as the profile of a line; null when it cannot be had */
  heights(z: number, x: number, y: number): Promise<Int16Array | null> {
    if (this.geo.has(z, x, y)) return Promise.resolve(this.geo.heights.get(this.geo.slot(z, x, y))!);
    if (!this.online) return Promise.resolve(null);
    const id = ++this.id;
    return new Promise((ok) => { this.asked.set(id, ok); this.workers[id % this.workers.length].postMessage({ id, kind: 'geo', url: DEM.url(z, x, y), z, y }); });
  }
  private done(m: any) {
    const q = this.asked.get(m.id);
    if (q) { this.asked.delete(m.id); q(m.hs ?? null); return; }
    const j = this.jobs.get(m.id);
    if (!j) return;
    this.jobs.delete(m.id);
    if (m.error) {
      this.busy.delete(j.key);
      this.failed.set(j.key, performance.now() + 25000);
      // the preferred imagery is unreachable: fall back for good instead of retrying every tile
      if (j.kind === 'color' && j.z >= NEAR && j.src === this.source && this.oks === 0 && ++this.errs >= 3 && j.src.next) { this.source = j.src.next; this.errs = 0; this.failed.clear(); this.onSource(); }
      return;
    }
    if (j.kind === 'color' && j.z >= NEAR) { if (j.src !== this.source) { this.busy.delete(j.key); m.bitmap.close(); return; } if (!this.oks++) this.onSource(); }
    // the key stays busy until the tile is on the graphics card, or it would be fetched again and again
    this.ready.push({ key: j.key, put: () => (j.kind === 'color' ? this.color.put(j.z, j.x, j.y, m.bitmap) : this.geo.put(j.z, j.x, j.y, m.geo, m.hs)) });
  }
  /** uploads finished tiles, a few per frame */
  drain() {
    const t = performance.now();
    for (let i = 0; this.ready.length && (i < 3 || performance.now() - t < 4); i++) { const r = this.ready.shift()!; r.put(); this.busy.delete(r.key); }
  }
  request(color: Want[], geo: Want[]) {
    if (!this.online) return;
    const now = performance.now();
    const run = (kind: 'color' | 'geo', wants: Want[], cache: TileCache, from: (z: number) => Source, cap: number) => {
      // two tiles can compete for one slot; the closer one wins
      const best = new Map<number, Want>();
      for (const w of wants) { const s = cache.slot(w.z, w.x, w.y), b = best.get(s); if (!b || w.pri < b.pri) best.set(s, w); }
      const list = [...best.values()].filter((w) => !cache.has(w.z, w.x, w.y)).sort((a, b) => a.pri - b.pri);
      let n = 0;
      for (const j of this.jobs.values()) if (j.kind === kind) n++;
      for (const w of list) {
        if (n >= cap) break;
        const src = from(w.z), key = `${src.id}/${w.z}/${w.x}/${w.y}`;
        if (this.busy.has(key) || (this.failed.get(key) ?? 0) > now) continue;
        const id = ++this.id;
        this.busy.add(key); this.jobs.set(id, { kind, z: w.z, x: w.x, y: w.y, key, src }); n++;
        this.workers[id % this.workers.length].postMessage({ id, kind, url: src.url(w.z, w.x, w.y), z: w.z, y: w.y });
      }
    };
    run('geo', geo, this.geo, () => DEM, 6);
    run('color', color, this.color, (z) => (z < NEAR ? GIBS : this.source), 10);
  }
}
