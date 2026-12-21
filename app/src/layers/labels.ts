import { Program, buffer, vao, type GL } from '../core/gl';
import type { Sel } from '../atlas';
import type { Camera } from '../globe/camera';

/** `sel` is what the label stands for. It is data and not a callback: the map also asks what is under a pointer that merely passes by */
export interface Label { t: string; sub?: string; lon: number; lat: number; style: keyof typeof STYLES; pri: number; min?: number; max: number; sel?: Sel }
interface Style { font: string; size: number; color: string; dot?: 0 | 1 | 2; halo?: number; subSize?: number }
const K = "'Reem Kufi Variable'", X = "'Readex Pro Variable'";
export const STYLES = {
  country: { font: `600 {}px ${K}`, size: 21, color: '#f3f1ea', subSize: 9.5 },
  country2: { font: `500 {}px ${K}`, size: 16, color: '#dcdcd3', subSize: 8.5 },
  sea: { font: `300 {}px ${X}`, size: 14.5, color: '#8fc0c4' },
  admin: { font: `300 {}px ${X}`, size: 12.5, color: '#c3c6bf' },
  capital: { font: `500 {}px ${X}`, size: 13.5, color: '#ffffff', dot: 2 },
  city: { font: `400 {}px ${X}`, size: 12.5, color: '#eceae2', dot: 1 },
  place: { font: `300 {}px ${X}`, size: 11.5, color: '#dcdbd3', dot: 1 },
  nature: { font: `400 {}px ${X}`, size: 12, color: '#cbbf9f' },
  water: { font: `300 {}px ${X}`, size: 12, color: '#8fc0c4' },
  site: { font: `400 {}px ${X}`, size: 12, color: '#ffe3ae' },
  oil: { font: `500 {}px ${X}`, size: 12, color: '#ffc35c' },
  gas: { font: `500 {}px ${X}`, size: 12, color: '#8fc6ff' },
  condensate: { font: `500 {}px ${X}`, size: 12, color: '#dcf08a' },
  value: { font: `500 {}px ${X}`, size: 13, color: '#ffffff', subSize: 11 },
  firm: { font: `500 {}px ${X}`, size: 12.5, color: '#fbf6e9' },
  mill: { font: `500 {}px ${X}`, size: 13, color: '#ffffff', dot: 2 },
} satisfies Record<string, Style>;

const VS = `layout(location=0) in vec2 aQ; layout(location=1) in vec4 aR; layout(location=2) in vec4 aU; layout(location=3) in float aA;
uniform vec2 uV; out vec2 vU; out float vA;
void main(){ vec2 q = vec2(aQ.x, 1. - aQ.y); vec2 p = aR.xy + q * aR.zw; gl_Position = vec4(p.x / uV.x * 2. - 1., 1. - p.y / uV.y * 2., 0., 1.); vU = aU.xy + q * aU.zw; vA = aA; }`;
const FS = `in vec2 vU; in float vA; out vec4 o; uniform sampler2D uT; void main(){ o = texture(uT, vU) * vA; }`;

interface Glyph { x: number; y: number; w: number; h: number; ax: number; ay: number }
interface Live { l: Label; g: Glyph; a: number; on: boolean; r: number[] }

/** Text is shaped once by the browser into an atlas, then drawn as quads. Placement avoids overlaps and fades both ways. */
export class Labels {
  sources: Record<string, Label[]> = {};
  live = new Map<string, Live>();
  extra: (cam: Camera) => Label[] = () => [];
  blocked: number[][] = [];
  private prog: Program; private tex: WebGLTexture; private cv = document.createElement('canvas'); private cx: CanvasRenderingContext2D;
  private glyphs = new Map<string, Glyph>(); private shelf = { x: 0, y: 0, h: 0 }; private S = 2048;
  private buf: WebGLBuffer; private va: WebGLVertexArrayObject; private data = new Float32Array(9 * 420); private last = 0;
  opacity = 1;

  constructor(private gl: GL, private dpr: number) {
    this.prog = new Program(gl, VS, FS, []);
    this.cx = this.cv.getContext('2d', { willReadFrequently: true })!;
    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, this.S, this.S);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.buf = buffer(gl, this.data.byteLength, gl.DYNAMIC_DRAW);
    this.va = vao(gl, [{ size: 2, buf: buffer(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])) }, { size: 4, buf: this.buf, stride: 36, div: 1 }, { size: 4, buf: this.buf, stride: 36, offset: 16, div: 1 }, { size: 1, buf: this.buf, stride: 36, offset: 32, div: 1 }]);
  }
  private glyph(l: Label): Glyph {
    const key = l.style + '|' + l.t + '|' + (l.sub ?? '');
    let g = this.glyphs.get(key);
    if (g) return g;
    const s: Style = STYLES[l.style], d = this.dpr, c = this.cx, font = s.font.replace('{}', String(s.size * d)), subFont = `400 ${(s.subSize ?? 9) * d}px ${X}`;
    c.font = font;
    const pad = 4 * d, dotW = s.dot ? 12 * d : 0, tw = c.measureText(l.t).width;
    c.font = subFont;
    const sw = l.sub ? c.measureText(l.sub).width * (l.style === 'value' ? 1 : 1.25) : 0, sh = l.sub ? (s.subSize ?? 9) * 1.5 * d : 0;
    const w = Math.ceil(Math.max(tw + dotW, sw) + pad * 2), h = Math.ceil(s.size * 1.75 * d + sh);
    if (this.shelf.x + w > this.S) { this.shelf.x = 0; this.shelf.y += this.shelf.h; this.shelf.h = 0; }
    if (this.shelf.y + h > this.S) { this.glyphs.clear(); this.live.clear(); this.shelf = { x: 0, y: 0, h: 0 }; }
    if (this.cv.width < w || this.cv.height < h) { this.cv.width = Math.max(w, this.cv.width); this.cv.height = Math.max(h, this.cv.height); }
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.textBaseline = 'middle'; c.lineJoin = 'round'; c.direction = 'rtl';
    const y = s.size * 0.86 * d, put = (txt: string, x: number, yy: number, lw: number, col: string) => {
      c.strokeStyle = 'rgba(4,18,22,.82)'; c.lineWidth = lw; c.strokeText(txt, x, yy); c.fillStyle = col; c.fillText(txt, x, yy);
    };
    c.font = font;
    if (s.dot) {
      c.textAlign = 'right'; put(l.t, w - pad - dotW, y, 3.2 * d, s.color);
      const X0 = w - pad - 4 * d;
      c.beginPath(); c.arc(X0, y, (s.dot === 2 ? 3.6 : 2.6) * d, 0, 7); c.fillStyle = 'rgba(4,18,22,.85)'; c.lineWidth = 2.4 * d; c.strokeStyle = 'rgba(4,18,22,.7)'; c.stroke(); c.fill();
      c.lineWidth = 1.5 * d; c.strokeStyle = s.color; if (s.dot === 2) c.stroke(); c.beginPath(); c.arc(X0, y, (s.dot === 2 ? 1.5 : 2) * d, 0, 7); c.fillStyle = s.color; c.fill();
    } else { c.textAlign = 'center'; put(l.t, w / 2, y, 3.6 * d, s.color); }
    if (l.sub) { c.font = subFont; c.textAlign = 'center'; if ('letterSpacing' in c && l.style !== 'value') (c as any).letterSpacing = `${1.4 * d}px`; put(l.sub, w / 2, y + s.size * 0.5 * d + sh * 0.62, 3 * d, l.style === 'value' ? '#ffd79a' : '#a9b3ae'); (c as any).letterSpacing = '0px'; }
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, this.shelf.x, this.shelf.y, gl.RGBA, gl.UNSIGNED_BYTE, c.getImageData(0, 0, w, h));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    g = { x: this.shelf.x, y: this.shelf.y, w, h, ax: s.dot ? w - pad - 4 * d : w / 2, ay: y };
    this.shelf.x += w + 2; this.shelf.h = Math.max(this.shelf.h, h + 2);
    this.glyphs.set(key, g);
    return g;
  }
  private place(cam: Camera) {
    const cand: { l: Label; x: number; y: number; p: number }[] = [], r = cam.range;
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
    const boxes = this.blocked.slice(), keep = new Set<string>(), max = cam.w < 700 ? 46 : 110;
    for (const c of cand) {
      if (keep.size >= max) break;
      const k = key(c.l);
      if (keep.has(k)) continue;
      const g = this.glyph(c.l), d = this.dpr, b = [c.x - g.ax / d - 3, c.y - g.ay / d, c.x + (g.w - g.ax) / d + 3, c.y + (g.h - g.ay) / d];
      if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
      boxes.push(b); keep.add(k);
      const v = this.live.get(k);
      if (v) { v.on = true; v.l = c.l; v.g = g; } else this.live.set(k, { l: c.l, g, a: 0, on: true, r: b });
    }
    for (const [k, v] of this.live) if (!keep.has(k)) v.on = false;
  }
  draw(cam: Camera, dt: number, now: number) {
    if (now - this.last > 140) { this.last = now; this.place(cam); }
    let n = 0;
    const d = this.dpr, S = this.S, o = this.data;
    for (const [k, v] of this.live) {
      v.a += ((v.on ? 1 : 0) - v.a) * (1 - Math.exp(-dt * 9));
      if (!v.on && v.a < 0.02) { this.live.delete(k); continue; }
      const [x, y, z] = cam.project(v.l.lon, v.l.lat, cam.groundAt(v.l.lon, v.l.lat));
      if (z < 0.05 || n >= 419) continue;
      const g = v.g, w = g.w / d, h = g.h / d, X0 = Math.round((x - g.ax / d) * d) / d, Y0 = Math.round((y - g.ay / d) * d) / d;
      v.r = [X0, Y0, X0 + w, Y0 + h];
      o.set([X0, Y0, w, h, g.x / S, g.y / S, g.w / S, g.h / S, v.a * this.opacity * Math.min(1, (z - 0.05) * 6)], n++ * 9);
    }
    if (!n) return;
    const gl = this.gl, p = this.prog.use();
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    p.v2('uV', cam.w, cam.h).tex('uT', this.tex);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o, 0, n * 9);
    gl.bindVertexArray(this.va); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  pick(x: number, y: number): Label | null {
    for (const v of this.live.values()) if (v.on && v.l.sel && x > v.r[0] && x < v.r[2] && y > v.r[1] && y < v.r[3]) return v.l;
    return null;
  }
}
const key = (l: Label) => l.style + l.t + l.lon.toFixed(2) + l.lat.toFixed(2);
