import { Program, buffer, texture, vao, type GL } from '../core/gl';
import { D2R, R, clamp, distKm, dot, frame, toEcef, type Frame, type V3 } from '../core/geo';
import type { Camera } from '../globe/camera';
import type { Terrain } from '../globe/terrain';
import { COMMON, GEO, HEIGHT } from '../globe/glsl';

const VS = `
layout(location=0) in vec2 aQ;                       // x: -1..1 across, y: 0 start, 1 end
layout(location=1) in vec4 aP0; layout(location=2) in vec4 aP1; layout(location=3) in vec4 aP2; layout(location=4) in vec4 aP3;
${COMMON}${GEO}${HEIGHT}
uniform vec3 uE, uN, uU, uC; uniform vec4 uO;        // chunk frame, origin relative to the eye, (sin, cos, lon, lat) of the origin
uniform sampler2D uStyle; uniform float uSW, uPx, uWidth, uJoin, uSkip; uniform vec2 uView, uPix; uniform vec4 uReveal;
out float vS, vX, vHalf, vFade, vKmPx; flat out vec4 vA, vB, vP, vN, vD; flat out vec2 vJ; out float vFront;
vec2 scr(vec4 c){ return c.xy / max(c.w, 1e-4) * uView; }
vec4 at(vec2 p, float h, out vec3 up, out vec3 rel){ rel = geoRel(p, uO.x, uO.y, uE, uN, uU, uC, h, up); return uVP * vec4(rel * .986, 1.); }
// a point of the line where it lies on the ground: pixels from the centre of the view, and 1 / depth (0 behind the eye)
vec3 spot(vec2 p){ vec3 u, r; float d = length(geoRel(p, uO.x, uO.y, uE, uN, uU, uC, 0., u)); vec4 c = at(p, liftKm(uO.zw + p, d, uPx) + d * .0006, u, r); return c.w < .02 ? vec3(0.) : vec3(scr(c), 1. / c.w); }
// where a line goes on in another chunk, the point beyond the cut is kept too, as -2 - km: it shapes the join but starts no segment of its own
bool next(vec4 a, vec4 b){ vec2 z = vec2(a.z, b.z); z = mix(z, -2. - z, lessThanEqual(z, vec2(-2.))); return a.z != -1. && b.z != -1. && z.y > z.x && floor(b.w * .25) == floor(a.w * .25); }
void main(){
  gl_Position = vec4(2., 2., 2., 1.);
  float f1 = floor(aP1.w * .25), way = mod(aP1.w, 4.) > 1.5 ? -1. : 1.;
  if (min(aP1.z, aP2.z) < 0. || !next(aP1, aP2) || f1 == uSkip) return;
  ivec2 st = ivec2(int(mod(f1, uSW)) * 2, int(f1 / uSW));
  vA = texelFetch(uStyle, st, 0); vB = texelFetch(uStyle, st + ivec2(1, 0), 0);
  if (vA.a <= .004) return;
  bool end = aQ.y > .5; vec4 P = end ? aP2 : aP1, Q = end ? aP3 : aP0;
  bool has0 = next(aP0, aP1), has3 = next(aP2, aP3), hasQ = end ? has3 : has0;
  // most of a chunk lies outside a close view: leave before the height lookups. The margin covers any relief.
  vec3 cu, cr; vec4 w1 = at(aP1.xy, 0., cu, cr), w2 = at(aP2.xy, 0., cu, cr); float mg = 28. * uExag + 4.;
  vec2 g1 = vec2(w1.w, w2.w) * 1.15 + mg;
  if (max(g1.x, g1.y) < mg * .5 || (w1.x > g1.x && w2.x > g1.y) || (w1.x < -g1.x && w2.x < -g1.y) || (w1.y > g1.x && w2.y > g1.y) || (w1.y < -g1.x && w2.y < -g1.y)) return;
  vec3 up, rel, tu, tr; float d0 = length(geoRel(P.xy, uO.x, uO.y, uE, uN, uU, uC, 0., tu)); tr = tu;
  float h = liftKm(uO.zw + P.xy, d0, uPx) + d0 * .0006;
  vec4 c = at(P.xy, h, up, rel), o = at(end ? aP1.xy : aP2.xy, h, tu, tr);
  if (c.w < .02 || o.w < .02) return;
  vec2 a = scr(c), b = scr(o), t = end ? a - b : b - a; float L = length(t); if (L < 1e-5) t = vec2(1., 0.); else t /= L;
  float w = vB.r * 8. * uWidth, halo = w * 2.6 + 3.;
  vHalf = w * .5; float ext = max(vHalf + 1.5, halo);
  vec2 n = vec2(-t.y, t.x); float mit = 1.; vJ = vec2(-1.);
  if (w > uJoin) {
    // careful joins: the pixels around a bend are shared out among the segments, each to the nearest, so a glow has no gaps and no thorns however short the segments are
    vec3 me = vec3(a, 1. / c.w), p1 = end ? spot(aP1.xy) : me, p2 = end ? me : spot(aP2.xy), p0 = has0 ? spot(aP0.xy) : vec3(0.), p3 = has3 ? spot(aP3.xy) : vec3(0.);
    if (p1.z <= 0. || p2.z <= 0.) return;
    t = p2.xy - p1.xy; L = length(t); t = L < 1e-5 ? vec2(1., 0.) : t / L; n = vec2(-t.y, t.x);
    vJ = vec2(p0.z > 0. ? 1. : 0., p3.z > 0. ? 1. : 0.); vP = vec4(p1.xy, p2.xy); vN = vec4(p0.xy, p3.xy); vD = vec4(vec2(aP1.z, aP2.z) * way, p1.z, p2.z);
    if (!end && vJ.x > .5) a -= t * uPix.x;
    if (end && vJ.y > .5) { vec2 u = p3.xy - p2.xy; float l = length(u), k = l > 1e-4 ? dot(u, t) / l : 0.; a += t * (uPix.x + ext * (k > 0. ? sqrt(max(0., 1. - k * k)) : 1.)); }
  // plain joins: corners are mitred, but only as far as both segments are long enough: on tiny ones the mitre would stick out as a thorn
  } else if (hasQ) { vec3 qu, qr; vec4 q = at(Q.xy, h, qu, qr); if (q.w > .02) { vec2 k = scr(q), t2 = end ? k - a : a - k; float l2 = length(t2);
    if (l2 > .05) { t2 /= l2; vec2 m = n + vec2(-t2.y, t2.x); float ml = length(m); if (ml > .5) { m /= ml; float c = max(dot(m, n), .5), k = clamp(min(L, l2) * c / (ext * sqrt(max(1. - c * c, 1e-6))), 0., 1.); m = normalize(mix(n, m, k)); mit = 1. / max(dot(m, n), .5); n = m; } } } }
  float facing = dot(up, normalize(-rel));
  vFade = smoothstep(.0, .09, facing);
  a += n * aQ.x * ext * mit; vX = aQ.x * ext;
  c.xy = a / uView * c.w; gl_Position = c;
  vS = P.z * way; vKmPx = d0 / uPx;
  vec3 g = up; float rd = acos(clamp(dot(g, uReveal.xyz), -1., 1.)) * R; vFront = uReveal.w - rd;
  if (vFront < 0.) vFade = 0.;
}`;
const FS = `
${COMMON}
in float vS, vX, vHalf, vFade, vKmPx; flat in vec4 vA, vB, vP, vN, vD; flat in vec2 vJ; in float vFront; out vec4 o;
uniform float uGlow, uFlow, uPR, uEdge, uAlpha, uFront; uniform vec2 uView, uPix;
// place along a segment (0 at a, 1 at b, may lie outside) and distance to it
vec2 along(vec2 q, vec2 a, vec2 b){ vec2 e = b - a; float k = dot(q - a, e) / max(dot(e, e), 1e-9); return vec2(k, length(q - a - e * clamp(k, 0., 1.))); }
void main(){
  float a = vA.a * vFade * uAlpha; if (a < .004) discard;
  float x = abs(vX), s = vS;
  if (vJ.x >= 0.) {                                    // mine only if no neighbour is nearer; where a corner itself is nearest, the segment before it has it
    vec2 q = gl_FragCoord.xy * uPix - uView, m = along(q, vP.xy, vP.zw), p = vJ.x > .5 ? along(q, vN.xy, vP.xy) : vec2(2., 1e9), n = vJ.y > .5 ? along(q, vP.zw, vN.zw) : vec2(-1., 1e9);
    if ((vJ.x > .5 && m.x < 0.) || (p.x <= 1. && p.y < m.y) || (n.x >= 0. && (m.x >= 1. || n.y < m.y))) discard;
    x = m.y; float k = clamp(m.x, 0., 1.);
    s = mix(vD.x * vD.z, vD.y * vD.w, k) / mix(vD.z, vD.w, k);
  }
  float aa = .75 / uPR, core = 1. - smoothstep(vHalf - aa, vHalf + aa, x);
  float pat = floor(vB.g * 255. + .5), on = 1.;
  if (pat > 0.) {                                      // dash length follows the zoom in powers of two
    float px = pat < 1.5 ? 13. : pat < 2.5 ? 6. : 20., u = log2(vKmPx * px), l0 = floor(u), k = fract(u), duty = pat < 1.5 ? .58 : pat < 2.5 ? .42 : .55;
    float s0 = fract(s / exp2(l0)), s1 = fract(s / exp2(l0 + 1.));
    float m0 = smoothstep(0., .08, s0) * smoothstep(duty + .08, duty, s0), m1 = smoothstep(0., .04, s1) * smoothstep(duty + .04, duty, s1);
    on = mix(m0, m1, smoothstep(.35, .65, k));
  }
  vec3 c = vA.rgb;
  float fl = vB.b * uFlow, u = log2(vKmPx * 150.), l = floor(u), p0 = fract(s / exp2(l) - uTime * .22), p1 = fract(s / exp2(l + 1.) - uTime * .11);
  float pulse = mix(pow(p0, 16.), pow(p1, 16.), smoothstep(.3, .7, fract(u))) * fl;
  float front = exp(-max(vFront, 0.) / uFront) * step(0., vFront);
  float glow = exp(-pow(x / (vHalf * 1.9 + 1.2), 2.)) * uGlow * on * mix(mix(.3, 1., uNight), .62, uDark);
  float edge = (1. - smoothstep(vHalf + .1, vHalf + 1.7, x)) * mix(1., .45, uNight) * .62 * on * uEdge;
  vec3 rgb = mix(c, vec3(1., .97, .9), clamp(pulse * .6 + front, 0., 1.)) * core * on;
  float ca = core * on * a;
  o = vec4(rgb * a + c * glow * a * (.42 + pulse * .9 + front * 2.) * (1. - core * .6), max(ca, edge * a * .8));
}`;

interface Chunk { lon: number; lat: number; f: Frame; o: V3; rad: number; first: number; n: number }
export interface Paths { n: ArrayLike<number>; xy: Float64Array; f: ArrayLike<number>; d?: ArrayLike<number> }

/** A set of polylines cut into 10-degree chunks. Every feature has a style texel, so filters never touch the geometry. */
export class LineSet {
  pts!: Float32Array; chunks: Chunk[] = [];
  style: Uint8Array; styleTex: WebGLTexture; private sw: number;
  width = 1; alpha = 1; reveal = 1e9; revealAt: V3 = [0, 0, 1]; front = 90; flow = 1; glow = 1; edge = 1; visible = true;
  /** lines wider than this many pixels get careful joins, which cost more */ join = 1e9;
  private top = -1; private tops: { c: number; n: number; v: WebGLVertexArrayObject; b: WebGLBuffer }[] = [];
  private vaos: WebGLVertexArrayObject[] = []; private styleDirty = true; private buf!: WebGLBuffer;

  constructor(private r: LineRenderer, paths: Paths, public features: number, maxStep: number) {
    this.sw = Math.ceil(Math.sqrt(features + 1));
    this.style = new Uint8Array(this.sw * 2 * this.sw * 4);
    this.styleTex = texture(r.gl, { w: this.sw * 2, h: this.sw, data: this.style, linear: false });
    this.build(paths, maxStep);
  }
  private build(p: Paths, maxStep: number) {
    const cells = new Map<number, number[]>(), S = 10, SEP = -1;
    let i = 0;
    for (let k = 0; k < p.n.length; k++) {
      const n = p.n[k], w = p.f[k] * 4 + (p.d ? (p.d[k] < 0 ? 2 : p.d[k] > 0 ? 1 : 0) : 0);
      let cell = -1, out: number[] = [], along = 0, px = 0, py = 0, ps = 0;
      for (let j = 1; j < n; j++) {
        const q = (i + j - 1) * 2, x0 = p.xy[q], y0 = p.xy[q + 1], y1 = p.xy[q + 3];
        let x1 = p.xy[q + 2];
        if (x1 - x0 > 180) x1 -= 360; else if (x0 - x1 > 180) x1 += 360;
        const km = distKm(x0, y0, x1, y1), m = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / maxStep));
        for (let s = 0; s < m; s++) {
          const ax = x0 + ((x1 - x0) * s) / m, ay = y0 + ((y1 - y0) * s) / m, bx = x0 + ((x1 - x0) * (s + 1)) / m, by = y0 + ((y1 - y0) * (s + 1)) / m;
          const cx = Math.floor((((ax + bx) / 2 + 540) % 360) / S), cy = Math.min(17, Math.floor(((ay + by) / 2 + 90) / S)), c = cy * 36 + cx;
          const sa = along + (km * s) / m, sb = along + (km * (s + 1)) / m, ox = cx * S - 180 + S / 2, oy = cy * S - 90 + S / 2;
          const rel = (v: number) => { let d = v - ox; if (d > 180) d -= 360; else if (d < -180) d += 360; return d * D2R; };
          if (c !== cell) {
            const cut = cell >= 0; if (cut) out.push(((bx - ((cell % 36) * S - 180 + S / 2) + 540) % 360 - 180) * D2R, (by - (Math.floor(cell / 36) * S - 90 + S / 2)) * D2R, -2 - sb, w, 0, 0, SEP, 0);
            cell = c; let a = cells.get(c); if (!a) cells.set(c, (a = [0, 0, SEP, 0])); out = a;
            if (cut) out.push(rel(px), (py - oy) * D2R, -2 - ps, w);
            out.push(rel(ax), (ay - oy) * D2R, sa, w);
          }
          out.push(rel(bx), (by - oy) * D2R, sb, w); px = ax; py = ay; ps = sa;
        }
        along += km;
      }
      if (cell >= 0) out.push(0, 0, SEP, 0);
      i += n;
    }
    let total = 0;
    for (const a of cells.values()) total += a.length + 8;
    this.pts = new Float32Array(total);
    let off = 0;
    const gl = this.r.gl;
    for (const [c, a] of cells) {
      a.push(0, 0, SEP, 0, 0, 0, SEP, 0);
      this.pts.set(a, off);
      const lon = (c % 36) * S - 180 + S / 2, lat = Math.floor(c / 36) * S - 90 + S / 2;
      this.chunks.push({ lon, lat, f: frame(lon, lat), o: toEcef(lon, lat), rad: 860, first: off / 4, n: a.length / 4 - 3 });
      off += a.length;
    }
    const buf = (this.buf = buffer(gl, this.pts));
    for (const c of this.chunks) this.vaos.push(this.vao(buf, c.first));
  }
  private vao(buf: WebGLBuffer, first: number) { return vao(this.r.gl, [{ size: 2, buf: this.r.quad }, ...[0, 1, 2, 3].map((k) => ({ size: 4, buf, stride: 16, offset: (first + k) * 16, div: 1 }))]); }
  /** draws one feature after all the others, so that nothing crosses over the line someone picked. -1 for none */
  raise(f: number) {
    if (f === this.top) return;
    const gl = this.r.gl, P = this.pts;
    for (const t of this.tops) { gl.deleteVertexArray(t.v); gl.deleteBuffer(t.b); }
    this.tops = []; this.top = f;
    if (f >= 0) this.chunks.forEach((c, i) => {
      const a: number[] = [0, 0, -1, 0]; let last = -2;
      for (let k = c.first, e = c.first + c.n + 3; k < e; k++) {
        if (P[k * 4 + 2] === -1 || P[k * 4 + 3] >> 2 !== f) continue;
        if (last >= 0 && last !== k - 1) a.push(0, 0, -1, 0);
        a.push(P[k * 4], P[k * 4 + 1], P[k * 4 + 2], P[k * 4 + 3]); last = k;
      }
      if (last < 0) return;
      a.push(0, 0, -1, 0, 0, 0, -1, 0);
      const b = buffer(gl, new Float32Array(a)); this.tops.push({ c: i, n: a.length / 4 - 3, v: this.vao(b, 0), b });
    });
  }
  /** rgb 0..255, alpha 0..1, width in px, pattern 0 solid 1 dash 2 dots 3 long dash, flow 0..1 */
  set(i: number, rgb: ArrayLike<number>, a: number, width: number, pattern = 0, flow = 0) {
    const o = (Math.floor(i / this.sw) * this.sw * 2 + (i % this.sw) * 2) * 4, s = this.style;
    s[o] = rgb[0]; s[o + 1] = rgb[1]; s[o + 2] = rgb[2]; s[o + 3] = a * 255; s[o + 4] = clamp(width / 8, 0, 1) * 255; s[o + 5] = pattern; s[o + 6] = flow * 255;
    this.styleDirty = true;
  }
  dispose() {
    const gl = this.r.gl; this.raise(-1);
    for (const v of this.vaos) gl.deleteVertexArray(v);
    gl.deleteBuffer(this.buf); gl.deleteTexture(this.styleTex);
  }
  isShown(i: number) { return this.style[(Math.floor(i / this.sw) * this.sw * 2 + (i % this.sw) * 2) * 4 + 3] > 8; }
  draw(cam: Camera, p: Program) {
    if (!this.visible || this.alpha < 0.01) return;
    const gl = this.r.gl, e = cam.eye, er = R + cam.alt, hor = Math.acos(clamp(R / er, 0, 1)) + 0.05;
    if (this.styleDirty) {
      gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.styleTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.sw * 2, this.sw, gl.RGBA, gl.UNSIGNED_BYTE, this.style);
      this.styleDirty = false;
    }
    p.tex('uStyle', this.styleTex).f('uSW', this.sw).f('uWidth', this.width).f('uFlow', this.flow).f('uGlow', this.glow).f('uEdge', this.edge).f('uAlpha', this.alpha).f('uJoin', this.join).f('uFront', this.front).v4('uReveal', [...this.revealAt, this.reveal]);
    const chunk = (c: Chunk, v: WebGLVertexArrayObject, n: number) => {
      if (Math.acos(clamp(dot(c.o, e) / R / er, -1, 1)) - c.rad / R > hor) return;
      const o: V3 = [c.o[0] - e[0], c.o[1] - e[1], c.o[2] - e[2]], d = dot(o, cam.fwd);
      if (d < -c.rad) return;
      const m = cam.vp;
      for (const [r, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
        let v = 0, l = 0;
        for (let k = 0; k < 3; k++) { const q = m[k * 4 + 3] + s * m[k * 4 + r]; v += q * o[k]; l += q * q; }
        if (v < -c.rad * Math.sqrt(l)) return;
      }
      p.v3('uE', c.f.e).v3('uN', c.f.n).v3('uU', c.f.u).v3('uC', o).v4('uO', [Math.sin(c.lat * D2R), Math.cos(c.lat * D2R), c.lon * D2R, c.lat * D2R]);
      gl.bindVertexArray(v);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      this.r.segments += n;
    };
    p.f('uSkip', this.top); this.chunks.forEach((c, i) => chunk(c, this.vaos[i], c.n));
    if (this.tops.length) { p.f('uSkip', -1); for (const t of this.tops) chunk(this.chunks[t.c], t.v, t.n); }
  }
  /** nearest visible feature within px pixels of a screen point */
  pick(cam: Camera, x: number, y: number, px: number): { f: number; d: number; lon: number; lat: number } | null {
    const g = cam.pick(x, y);
    if (!g || !this.visible) return null;
    const c = Math.max(0.15, Math.cos(g[1] * D2R)), reach = (cam.kmPerPx * px * 3) / 111 + 0.002;
    let best: any = null;
    for (const ch of this.chunks) {
      let dl = g[0] - ch.lon; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
      if (Math.abs(dl) > 5.5 + reach / c || Math.abs(g[1] - ch.lat) > 5.5 + reach) continue;
      const X = dl * D2R, Y = (g[1] - ch.lat) * D2R, rx = (reach / c) * D2R, ry = reach * D2R, P = this.pts;
      for (let i = ch.first * 4, e = (ch.first + ch.n) * 4; i < e; i += 4) {
        if (P[i + 6] <= P[i + 2] || P[i + 2] < 0 || P[i + 3] !== P[i + 7]) continue;
        const ax = P[i], ay = P[i + 1], bx = P[i + 4], by = P[i + 5];
        if ((ax < X - rx && bx < X - rx) || (ax > X + rx && bx > X + rx) || (ay < Y - ry && by < Y - ry) || (ay > Y + ry && by > Y + ry)) continue;
        const f = P[i + 3] >> 2;
        if (best?.f !== f && !this.isShown(f)) continue;
        const h = (la: number, lo: number) => cam.groundAt(ch.lon + lo / D2R, ch.lat + la / D2R);
        const a = cam.project(ch.lon + ax / D2R, ch.lat + ay / D2R, h(ay, ax)), b = cam.project(ch.lon + bx / D2R, ch.lat + by / D2R, h(by, bx));
        if (a[2] < 0 || b[2] < 0) continue;
        const ux = b[0] - a[0], uy = b[1] - a[1], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1), d = Math.hypot(a[0] + ux * t - x, a[1] + uy * t - y);
        if (d < px && (!best || d < best.d)) best = { f, d, lon: ch.lon + (ax + (bx - ax) * t) / D2R, lat: ch.lat + (ay + (by - ay) * t) / D2R };
      }
    }
    return best;
  }
}

export class LineRenderer {
  prog: Program; quad: WebGLBuffer; segments = 0;
  constructor(public gl: GL, private terrain: Terrain) {
    this.prog = new Program(gl, VS, FS, ['aQ', 'aP0', 'aP1', 'aP2', 'aP3']);
    this.quad = buffer(gl, new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]));
  }
  begin(cam: Camera, scene: (p: Program) => void, dpr: number) {
    const gl = this.gl;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
    this.segments = 0;
    const p = this.prog.use();
    scene(p); this.terrain.bindHeights(p);
    return p.f('uPx', cam.fy * cam.h * 0.5).f('uPR', dpr).v2('uView', cam.w / 2, cam.h / 2).v2('uPix', cam.w / gl.drawingBufferWidth, cam.h / gl.drawingBufferHeight);
  }
}
