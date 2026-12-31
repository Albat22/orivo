import { airy } from '../core/lang';
import { Program, buffer, vao, type GL } from '../core/gl';
import type { Sel } from '../atlas';
import type { Camera } from '../globe/camera';

/** `sel` is what the label stands for. It is data and not a callback: the map also asks what is under a pointer that merely passes by */
export interface Label { t: string; sub?: string; lon: number; lat: number; style: keyof typeof STYLES; pri: number; min?: number; max: number; sel?: Sel }
interface Style { font: string; size: number; color: string; dot?: 0 | 1 | 2; subSize?: number; /** room for a sign that is already on the map */ gap?: number }
const K = "'Reem Kufi Variable'", X = "'Readex Pro Variable'";
export const STYLES = {
  country: { font: `600 {}px ${K}`, size: 23, color: '#ffffff' },
  country2: { font: `600 {}px ${K}`, size: 17.5, color: '#f1f0ea' },
  sea: { font: `400 {}px ${X}`, size: 15, color: '#a9d8dc' },
  admin: { font: `400 {}px ${X}`, size: 13, color: '#d8dad3' },
  capital: { font: `600 {}px ${X}`, size: 15, color: '#ffffff', dot: 2 },
  city: { font: `500 {}px ${X}`, size: 14, color: '#fdfbf4', dot: 1 },
  place: { font: `400 {}px ${X}`, size: 13, color: '#f0eee6', dot: 1 },
  nature: { font: `500 {}px ${X}`, size: 13, color: '#e6d9b8', subSize: 11 },
  water: { font: `400 {}px ${X}`, size: 13, color: '#a9d8dc' },
  site: { font: `500 {}px ${X}`, size: 13, color: '#ffe9bd' },
  sign: { font: `500 {}px ${X}`, size: 13, color: '#ffe9bd', gap: 16 },
  oil: { font: `600 {}px ${X}`, size: 13, color: '#ffcb70' },
  gas: { font: `600 {}px ${X}`, size: 13, color: '#a5d2ff' },
  condensate: { font: `600 {}px ${X}`, size: 13, color: '#e0f293' },
  value: { font: `600 {}px ${X}`, size: 14, color: '#ffffff', subSize: 12.5 },
  firm: { font: `600 {}px ${X}`, size: 13.5, color: '#fffaf0' },
  mill: { font: `600 {}px ${X}`, size: 14, color: '#ffffff', dot: 2 },
} satisfies Record<string, Style>;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), RGB = Object.fromEntries(Object.entries(STYLES).map(([k, s]) => [k, [...rgb(s.color), ...rgb(k === 'value' ? '#ffd79a' : '#d3dad6')]]));

// the atlas holds shapes, not colours: red the dark surround, green the first line, blue the second
const VS = `layout(location=0) in vec2 aQ; layout(location=1) in vec4 aR; layout(location=2) in vec4 aU; layout(location=3) in vec4 aC; layout(location=4) in vec3 aD;
uniform vec2 uV; out vec2 vU; flat out vec4 vC; flat out vec3 vD;
void main(){ vec2 q = vec2(aQ.x, 1. - aQ.y), p = aR.xy + q * aR.zw; gl_Position = vec4(p.x / uV.x * 2. - 1., 1. - p.y / uV.y * 2., 0., 1.); vU = aU.xy + q * aU.zw; vC = aC; vD = aD; }`;
const FS = `in vec2 vU; flat in vec4 vC; flat in vec3 vD; out vec4 o; uniform sampler2D uT; uniform vec4 uHalo;
void main(){ vec3 t = texture(uT, vU).rgb; float ink = min(t.g + t.b, 1.), h = t.r * uHalo.a * (1. - ink); o = vec4(vC.rgb * t.g + vD * t.b + uHalo.rgb * h, ink + h) * vC.a; }`;

/** a picture in the atlas, in screen pixels; `pad` is the room for the surround, which may overlap its neighbours */
interface Glyph { x: number; y: number; w: number; h: number; pad: number }
/** `side`: where the text stands from its dot: 0 before it, 1 after it, 2 above, 3 below */
interface Live { l: Label; g: Glyph; a: number; on: boolean; r: number[]; side: number }
const N = 15, MAX = 480;

/** Text is shaped once by the browser, at the exact pixels of the screen, into an atlas, then drawn as quads. Placement avoids overlaps and fades both ways. */
export class Labels {
  sources: Record<string, Label[]> = {};
  live = new Map<string, Live>();
  extra: (cam: Camera) => Label[] = () => [];
  blocked: number[][] = [];
  opacity = 1;
  private prog: Program; private tex: WebGLTexture; private cv = document.createElement('canvas'); private cx: CanvasRenderingContext2D;
  private glyphs = new Map<string, Glyph>(); private shelf = { x: 0, y: 0, h: 0 }; private S = 2048; private dpr = 1; private snap = 0; private budget = 0;
  private buf: WebGLBuffer; private va: WebGLVertexArrayObject; private data = new Float32Array(N * MAX); private last = 0;

  constructor(private gl: GL) {
    this.prog = new Program(gl, VS, FS, []);
    this.cx = this.cv.getContext('2d', { willReadFrequently: true })!;
    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, this.S, this.S);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.buf = buffer(gl, this.data.byteLength, gl.DYNAMIC_DRAW);
    const at = (size: number, offset: number) => ({ size, buf: this.buf, stride: N * 4, offset: offset * 4, div: 1 });
    this.va = vao(gl, [{ size: 2, buf: buffer(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])) }, at(4, 0), at(4, 4), at(4, 8), at(3, 12)]);
  }
  /** pixels of the screen per CSS pixel: every name is shaped anew when it changes */
  ratio(d: number) { if (Math.abs(d - this.dpr) > 1e-3) { this.dpr = d; this.reset(); } }
  /** starts the atlas afresh. What is on show is shaped again at once, so nothing blinks */
  reset() { this.glyphs.clear(); this.shelf = { x: 0, y: 0, h: 0 }; for (const v of this.live.values()) v.g = this.glyph(v.l); this.last = 0; }

  private room(w: number, h: number): Glyph {
    if (this.shelf.x + w > this.S) { this.shelf.x = 0; this.shelf.y += this.shelf.h; this.shelf.h = 0; }
    if (this.shelf.y + h > this.S) { this.glyphs.clear(); this.shelf = { x: 0, y: 0, h: 0 }; queueMicrotask(() => this.reset()); }
    if (this.cv.width < w || this.cv.height < h) { this.cv.width = Math.max(w, this.cv.width); this.cv.height = Math.max(h, this.cv.height); }
    const c = this.cx; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round';
    const g = { x: this.shelf.x, y: this.shelf.y, w, h, pad: 0 }; this.shelf.x += w + 1; this.shelf.h = Math.max(this.shelf.h, h + 1); return g;
  }
  private send(g: Glyph) {
    const gl = this.gl; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, g.x, g.y, gl.RGBA, gl.UNSIGNED_BYTE, this.cx.getImageData(0, 0, g.w, g.h));
  }
  private dot(kind: number): Glyph {
    const k = 'dot' + kind; let g = this.glyphs.get(k); if (g) return g;
    // an odd size, so that the middle of the ring is the middle of a pixel
    const d = this.dpr, r = (kind === 2 ? 4.1 : 2.9) * d, pad = Math.ceil(4 * d), s = Math.ceil(r + pad) * 2 + 1, m = s / 2, c = this.cx; g = this.room(s, s);
    const disc = (q: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(m, m, q, 0, 7); c.fill(); };
    c.shadowColor = '#f00'; c.shadowBlur = 4 * d; disc(r + 0.9 * d, '#f00'); c.shadowBlur = 0;
    if (kind === 2) { c.lineWidth = 1.7 * d; c.strokeStyle = '#0f0'; c.beginPath(); c.arc(m, m, r - 0.85 * d, 0, 7); c.stroke(); disc(1.35 * d, '#0f0'); } else disc(r - 0.4 * d, '#0f0');
    g.pad = pad; this.send(g); this.glyphs.set(k, g); return g;
  }
  private glyph(l: Label): Glyph {
    const key = l.style + '|' + l.t + '|' + (l.sub ?? '');
    let g = this.glyphs.get(key);
    if (g) return g;
    this.budget--;
    const s: Style = STYLES[l.style], d = this.dpr, c = this.cx, font = s.font.replace('{}', String(s.size * d)), ss = s.subSize ?? 11, subFont = `500 ${ss * d}px ${X}`, rtl = document.dir !== 'ltr';
    const text = s.font.includes(K) ? airy(l.t) : l.t; c.font = font; const tw = c.measureText(text).width; c.font = subFont; const sw = l.sub ? c.measureText(l.sub).width : 0;
    const pad = Math.ceil(6 * d), lh = Math.ceil(s.size * 1.5 * d), w = Math.ceil(Math.max(tw, sw)) + pad * 2, h = lh + (l.sub ? Math.ceil(ss * 1.35 * d) : 0) + pad * 2;
    g = this.room(w, h);
    c.textBaseline = 'alphabetic'; c.direction = rtl ? 'rtl' : 'ltr'; c.textAlign = 'center';
    // whole pixels for the base line, or the feet of the letters would be smeared over two rows
    const y = pad + Math.round(s.size * 1.08 * d), y2 = pad + lh + Math.round(ss * 0.92 * d), m = Math.round(w / 2);
    const shade = (t: string, f: string, yy: number, k: number) => {
      c.font = f; c.strokeStyle = 'rgba(255,0,0,.8)'; c.shadowColor = 'rgba(255,0,0,.8)'; c.shadowBlur = 5 * k * d; c.lineWidth = 1.6 * k * d; c.strokeText(t, m, yy); c.shadowBlur = 0;
    };
    const big = Math.min(1.25, 0.72 + s.size / 50);
    shade(text, font, y, big); if (l.sub) shade(l.sub, subFont, y2, 1);
    c.font = font; c.fillStyle = '#0f0'; c.fillText(text, m, y); if (l.sub) { c.font = subFont; c.fillStyle = '#00f'; c.fillText(l.sub, m, y2); }
    g.pad = pad; this.send(g); this.glyphs.set(key, g); return g;
  }
  /** offset of the upper left corner of the text, surround included, from its place, in screen pixels */
  private off(l: Label, g: Glyph, side: number): [number, number] {
    const s = STYLES[l.style] as Style; if (!s.dot && !s.gap) return [-g.w / 2, -g.h / 2];
    const gap = (s.gap ?? (s.dot === 2 ? 7.5 : 6)) * this.dpr, mid = -g.h / 2 + this.dpr * 0.4;
    return side === 0 ? [-gap - g.w + g.pad, mid] : side === 1 ? [gap - g.pad, mid] : [-g.w / 2, side === 2 ? -gap * 0.8 - g.h + g.pad : gap * 0.8 - g.pad];
  }
  private place(cam: Camera) {
    const cand: { l: Label; x: number; y: number; p: number }[] = [], r = cam.range, d = this.dpr;
    const take = (list: Label[]) => {
      for (const l of list) {
        if (r > l.max || r < (l.min ?? 0)) continue;
        const [x, y, z] = cam.project(l.lon, l.lat, cam.groundAt(l.lon, l.lat));
        if (z < 0.1 || x < -20 || y < 4 || x > cam.w + 20 || y > cam.h - 4) continue;
        const off = Math.hypot(x / cam.w - 0.5, y / cam.h - 0.5);
        cand.push({ l, x, y, p: l.pri + off * 3 - (this.live.get(key(l))?.on ? 1.2 : 0) });
      }
    };
    for (const k in this.sources) take(this.sources[k]);
    take(this.extra(cam));
    cand.sort((a, b) => a.p - b.p);
    const boxes = this.blocked.slice(), keep = new Set<string>(), max = cam.w < 700 ? 46 : 110, free = (b: number[]) => !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]), first = document.dir === 'ltr' ? 1 : 0;
    // shaping a name takes the browser a moment: a crowd of new ones comes in over a few frames
    let all = true; this.budget = 16;
    for (const c of cand) {
      if (keep.size >= max) break;
      if (this.budget <= 0) { all = false; for (const [k, v] of this.live) if (v.on) keep.add(k); break; }
      const k = key(c.l);
      if (keep.has(k)) continue;
      const g = this.glyph(c.l), dot = (STYLES[c.l.style] as Style).dot, v = this.live.get(k), in_ = g.pad - 1.5 * d, at = (s: number) => { const [ox, oy] = this.off(c.l, g, s); return [c.x + (ox + in_) / d - 1, c.y + (oy + in_) / d, c.x + (ox + g.w - in_) / d + 1, c.y + (oy + g.h - in_) / d]; };
      const spot = dot ? [c.x - 5, c.y - 5, c.x + 5, c.y + 5] : null; if (spot && !free(spot)) continue;
      const tries = dot || (STYLES[c.l.style] as Style).gap ? [...new Set([v?.side ?? first, first, 1 - first, 2, 3])] : [0], side = tries.find((s) => free(at(s)));
      if (side === undefined) continue;
      boxes.push(at(side)); if (spot) boxes.push(spot);
      keep.add(k);
      if (v && (v.side === side || v.a < 0.05)) { v.on = true; v.l = c.l; v.g = g; v.side = side; }
      else if (v) { v.on = false; if (v.a < 0.35) { v.side = side; v.on = true; } }             // changing sides: out first, then in again on the other one
      else this.live.set(k, { l: c.l, g, a: 0, on: true, r: at(side), side });
    }
    for (const [k, v] of this.live) if (!keep.has(k)) v.on = false;
    return all;
  }
  draw(cam: Camera, dt: number, now: number, dark = 0) {
    if (now - this.last > 140) { this.last = now; if (!this.place(cam)) this.last = 0; }
    // whole pixels while the view rests, for the sharpest letters; in between while it moves, or the names would tremble
    this.snap = cam.moving ? Math.max(0, this.snap - dt * 8) : Math.min(1, this.snap + dt * 6);
    let n = 0;
    const d = this.dpr, S = this.S, o = this.data, put = (x: number, y: number, g: Glyph, c: number[], a: number) => {
      if (n >= MAX) return;
      x += (Math.round(x) - x) * this.snap; y += (Math.round(y) - y) * this.snap;
      o.set([x, y, g.w, g.h, g.x / S, g.y / S, g.w / S, g.h / S, c[0], c[1], c[2], a, c[3], c[4], c[5]], n++ * N);
    };
    for (const [k, v] of this.live) {
      v.a += ((v.on ? 1 : 0) - v.a) * (1 - Math.exp(-dt * 9)); if (v.on && v.a > 0.995) v.a = 1;
      if (!v.on && v.a < 0.02) { this.live.delete(k); continue; }
      const [x, y, z] = cam.project(v.l.lon, v.l.lat, cam.groundAt(v.l.lon, v.l.lat));
      if (z < 0.05) continue;
      const g = v.g, [ox, oy] = this.off(v.l, g, v.side), X0 = x * d + ox, Y0 = y * d + oy, a = v.a * this.opacity * Math.min(1, (z - 0.05) * 6), kind = (STYLES[v.l.style] as Style).dot ?? 0, c = RGB[v.l.style];
      v.r = [(X0 + g.pad) / d - 2, (Y0 + g.pad) / d - 1, (X0 + g.w - g.pad) / d + 2, (Y0 + g.h - g.pad) / d + 1];
      if (kind) { const t = this.dot(kind); put(x * d - t.w / 2, y * d - t.h / 2, t, c, a); v.r = [Math.min(v.r[0], x - 5), Math.min(v.r[1], y - 5), Math.max(v.r[2], x + 5), Math.max(v.r[3], y + 5)]; }
      put(X0, Y0, g, c, a);
    }
    if (!n) return;
    const gl = this.gl, p = this.prog.use();
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    p.v2('uV', cam.w * d, cam.h * d).tex('uT', this.tex).v4('uHalo', dark > 0.5 ? [0.012, 0.014, 0.016, 0.92] : [0.016, 0.045, 0.055, 0.86]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o, 0, n * N);
    gl.bindVertexArray(this.va); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  pick(x: number, y: number): Label | null {
    for (const v of this.live.values()) if (v.on && v.l.sel && x > v.r[0] && x < v.r[2] && y > v.r[1] && y < v.r[3]) return v.l;
    return null;
  }
}
const key = (l: Label) => l.style + l.t + l.lon.toFixed(2) + l.lat.toFixed(2);
