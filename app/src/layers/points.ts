import { Program, buffer, texture, vao, type GL } from '../core/gl';
import { D2R, R, slerp, toEcef, type V3 } from '../core/geo';
import type { Camera } from '../globe/camera';
import type { Terrain } from '../globe/terrain';
import { COMMON, HEIGHT } from '../globe/glsl';

const PLACE = `
uniform float uPx, uPR; uniform vec2 uView; uniform float uAlpha;
vec3 upOf(vec2 l){ vec2 a = sc(l.x), b = sc(l.y); return vec3(b.y * a.y, b.y * a.x, b.x); }
`;
/** icon outlines on a 24-unit grid, drawn once into a small atlas */
export const ICONS: Record<string, string> = {
  field: 'M12 3v18M6 21l6-15 6 15M8.2 15.5h7.6M9.8 11h4.4',
  refinery: 'M4 21V10h4v11M10 21V5h4v16M16 21v-8h4v8M3 21h18M12 5V3',
  terminal: 'M12 3v18M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4M5 13c0 5 3 8 7 8s7-3 7-8M8 10h8',
  spm: 'M12 20a7 7 0 1 0 0-14 7 7 0 0 0 0 14M12 6V2M12 15a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  lng: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14M5 12h14M6 21h12',
  gasplant: 'M12 3c4 4.500 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2-6.500 6-11M12 20c-2-1.500-2-4 0-6 2 2 2 4.500 0 6',
  oilsite: 'M5 8c0-1.700 3-3 7-3s7 1.300 7 3-3 3-7 3-7-1.300-7-3M5 8v9c0 1.700 3 3 7 3s7-1.300 7-3V8',
  platform: 'M4 10h16M6 10v11M18 10v11M6 21l12-11M18 21 6 10M12 10V3M12 3l4 3',
  port: 'M3 16h18l-2 5H5zM6 16v-5h5v5M13 16V8h5v8',
  petrochem: 'M9 3h6M10 3v6L4.500 19a1.500 1.500 0 0 0 1.300 2h12.400a1.500 1.500 0 0 0 1.300-2L14 9V3M7 15h10',
  power: 'M13 2 5 14h6l-1 8 8-12h-6z', solar: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  dam: 'M4 5h5l5 15H4zM14 14c2 0 2 2 4 2M13 10c2 0 3 2 6 2', air: 'M12 2v20M3 13l9-5 9 5M8 21l4-3 4 3', sub: 'M5 5h14v14H5zM9 12h6M12 9v6',
  tank: 'M3 9h18v11H3zM3 9l9-5 9 5M3 14.500h18', pool: 'M2 13c5-8 15-8 20 0M2 19c5-8 15-8 20 0M8 15.200h8M12 2v9',
};
export const ICON_IDS = Object.keys(ICONS);
/** signs in a row of the atlas */ const GRID = 5;
export function iconAtlas(gl: GL) {
  const c = document.createElement('canvas'), S = 128;
  c.width = c.height = S * GRID;
  const x = c.getContext('2d')!;
  x.strokeStyle = '#fff'; x.lineCap = x.lineJoin = 'round';
  ICON_IDS.forEach((k, i) => { x.setTransform(S / 28, 0, 0, S / 28, (i % GRID) * S + S / 14, Math.floor(i / GRID) * S + S / 14); x.lineWidth = 2.3; x.stroke(new Path2D(ICONS[k])); });
  return texture(gl, { src: c, mips: true });
}

/** a reservoir is no sign in a ring but a cut through the ground: rock folded into a dome, and what is caught under it. Gas lies over oil, oil over water */
const POOL = ICON_IDS.indexOf('pool');
const SYM_VS = `
layout(location=0) in vec2 aQ; layout(location=1) in vec2 aLL; layout(location=2) in vec4 aA; layout(location=3) in vec4 aC;
${COMMON}${HEIGHT}${PLACE}
uniform float uFar, uFront; uniform vec4 uFrom;
out vec2 vQ; out vec4 vC; flat out float vI, vS;
void main(){
  gl_Position = vec4(2., 2., 2., 1.); if (aC.a < .01) return;
  vec3 u = upOf(aLL), g = u * R - uEye; float d = length(g), far = aA.z * uFar; if (d > far || dot(u, -g) < .03 * d) return;
  float lit = 0.; if (uFrom.w < 1e8) { float a = acos(clamp(dot(u, uFrom.xyz), -1., 1.)) * R; if (a > uFrom.w) return; lit = smoothstep(uFrom.w - uFront * 2., uFrom.w, a); }
  vec3 rel = g + u * liftKm(aLL, d, uPx); vec4 c = uVP * vec4(rel * .98, 1.);
  float z = clamp(1. - log2(max(d, 1.) / 25.) / 7., 0., 1.), s = mix(aA.x * (aA.y == ${POOL}. ? .62 : .34), aA.x * (aA.y == ${POOL}. ? 1.35 : 1.), z * z) * (1. + aA.w * .5), fade = smoothstep(far, far * .75, d);
  if (uFar > 1.) s = max(s * mix(1., .6, smoothstep(1800., 9000., d)), 2.6); s *= 1. + lit * .9;
  c.xy += aQ * s * .5 / uView * c.w; gl_Position = c; vQ = aQ; vC = vec4(mix(aC.rgb, vec3(1.), lit * .55), aC.a * uAlpha * fade); vI = aA.y; vS = s;
}`;
const SYM_FS = `
${COMMON}
in vec2 vQ; in vec4 vC; flat in float vI, vS; out vec4 o; uniform sampler2D uIcons; uniform float uPR;
vec4 pool(){
  float e = 2. / (vS * uPR), x = vQ.x / .96, arch = .8 - .85 * x * x, y = vQ.y;
  float in_ = smoothstep(0., e * 1.3, arch - y) * smoothstep(0., e * 1.3, y + .78) * smoothstep(0., e * 1.3, 1. - abs(x)); if (in_ < .01) discard;
  float d = arch - y;                                    // how far under the top of the dome
  bool both = min(vC.r, min(vC.g, vC.b)) > .8; vec3 oil = both ? vec3(1., .62, .15) : vC.rgb, gas = both ? vec3(.33, .66, 1.) : vC.rgb;
  vec3 c = mix(vec3(.93, .8, .58), vec3(.72, .54, .35), smoothstep(-e, e, d - .24));
  c = mix(c, vec3(.13, .1, .09), smoothstep(-e, e, d - .3) * step(d, .6));                                        // the tight rock that holds it
  vec3 held = mix(vec3(.16, .36, .5), oil, smoothstep(-e, e, y + .3)); held = mix(held, gas, smoothstep(-e, e, y - .1));
  c = mix(c, held, smoothstep(-e, e, d - .46)); c = mix(c, vec3(.62, .47, .33), smoothstep(-e, e, d - 1.16));
  float edge = 1. - smoothstep(0., e * 2.4, min(d, min(y + .78, 1. - abs(x))));
  return vec4(mix(c, vec3(.04, .06, .07), edge * .85), 1.) * in_ * vC.a;
}
void main(){
  if (vI == ${POOL}.) { o = pool(); return; }
  float r = length(vQ), e = 2. / (vS * uPR); if (r > 1.) discard;
  float disc = smoothstep(1., 1. - e * 1.5, r), rim = smoothstep(.86 - e, .86, r);
  float k = smoothstep(11., 15., vS); vec2 uv = (vec2(mod(vI, ${GRID}.), floor(vI / ${GRID}.)) + .5 + vec2(vQ.x, -vQ.y) * .62) / ${GRID}.;
  float ic = texture(uIcons, uv).a * k * step(r, .8);
  vec3 dark = mix(vec3(.03, .07, .085), vec3(.03, .033, .035), uDark), c = mix(mix(vC.rgb, dark, k * (1. - rim)), vC.rgb, max(ic, rim));
  o = vec4(c, 1.) * disc * vC.a;
}`;

const FLAME_VS = `
layout(location=0) in vec2 aQ; layout(location=1) in vec2 aLL; layout(location=2) in vec2 aV;
${COMMON}${HEIGHT}${PLACE}
out vec2 vQ; flat out float vSeed, vK, vH;
void main(){
  gl_Position = vec4(2., 2., 2., 1.); if (aV.x < 1.) return;
  vec3 u = upOf(aLL), g = u * R - uEye; float d = length(g), face = dot(u, -g) / d; if (face < .02) return;
  vec3 rel = g + u * liftKm(aLL, d, uPx); vec4 c = uVP * vec4(rel * .975, 1.), t = uVP * vec4((rel + u * d * .01) * .975, 1.);
  float z = clamp(1.75 - log2(max(d, 60.) / 60.) * .2, .5, 1.75), h = (3.6 + .36 * sqrt(aV.x)) * z;
  if (h < 2.6 && d > 5000.) return;
  vec2 ax = (t.xy / t.w - c.xy / c.w) * uView; float al = length(ax), lean = clamp(al / (uPx * .01), 0., 1.); ax = al > 1e-4 ? ax / al : vec2(0., 1.);
  vec2 sd = vec2(ax.y, -ax.x); float w = h * 1.5, H = h * mix(1.5, 4.2, lean);
  vec2 p = sd * aQ.x * w + ax * (aQ.y * .5 * H + H * .5 * lean - (1. - lean) * 0. - w * .55 * lean);
  c.xy += p / uView * c.w; gl_Position = c; vQ = aQ; vSeed = aV.y; vK = smoothstep(.02, .15, face) * uAlpha; vH = lean;
}`;
const FLAME_FS = `
${COMMON}
in vec2 vQ; flat in float vSeed, vK, vH; out vec4 o;
float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + 1.), f.x), f.y); }
void main(){
  float t = uTime * 1.7 + vSeed * 61., y = vQ.y * .5 + .5, f = .82 + .18 * ns(vec2(t * 3., vSeed * 9.));
  float base = mix(0., -.62, vH); float g = exp(-dot(vec2(vQ.x, (vQ.y - base) * mix(1., 2.1, vH)), vec2(vQ.x, (vQ.y - base) * mix(1., 2.1, vH))) * 7.);
  float x = vQ.x + (ns(vec2(y * 3. - t * 2.2, vSeed * 17.)) - .5) * .55 * y;       // sway grows towards the tip
  float yy = (y - .13) / (.8 * f), wd = .26 * pow(max(yy, 0.), .35) * pow(max(1. - yy, 0.), .8) + .001;
  float fl = smoothstep(1., .15, abs(x) / wd) * step(0., yy) * step(yy, 1.) * vH;
  vec3 c = vec3(1., .33, .05) * g * .75 * f + mix(vec3(1., .86, .5), vec3(1., .3, .04), clamp(yy * 1.15, 0., 1.)) * fl * 1.25 + vec3(1., .8, .5) * pow(g, 6.) * .8;
  o = vec4(c * vK * mix(.62, 1., uNight), max(fl, pow(g, 3.)) * vK * (1. - uNight) * .55);
}`;

const COL_VS = `
layout(location=0) in vec2 aQ; layout(location=1) in vec2 aLL; layout(location=2) in vec4 aA; layout(location=3) in vec4 aC;
${COMMON}${HEIGHT}${PLACE}
out vec2 vQ; out vec4 vC; flat out float vL;
void main(){
  gl_Position = vec4(2., 2., 2., 1.);
  vec3 u = upOf(aLL), g = u * R - uEye; float d = length(g), y = aQ.y * .5 + .5; if (dot(u, -g) < -.05 * d) return;
  float l = liftKm(aLL, d, uPx); vec3 b = g + u * (l + aA.y), t = b + u * aA.x * uAlpha;
  vec4 cb = uVP * vec4(b * .98, 1.), ct = uVP * vec4(t * .98, 1.); if (cb.w < .05 || ct.w < .05) return;
  vec2 pb = cb.xy / cb.w * uView, pt = ct.xy / ct.w * uView, ax = pt - pb; float L = length(ax); ax = L > .01 ? ax / L : vec2(0., 1.);
  float w = clamp(aA.z * uPx / d, 1.6, 26.), k = 1. + 1.5 / w; vec4 c = mix(cb, ct, y); c.xy += vec2(ax.y, -ax.x) * aQ.x * k * w * .5 / uView * c.w;
  gl_Position = c; vQ = vec2(aQ.x * k, y); vC = aC; vL = L;
}`;
const COL_FS = `
${COMMON}
in vec2 vQ; in vec4 vC; flat in float vL; out vec4 o; uniform float uAlpha;
void main(){
  float side = clamp((1. - abs(vQ.x)) / max(fwidth(vQ.x), 1e-4) + .5, 0., 1.);
  float s = sqrt(max(1. - vQ.x * vQ.x, 0.)), shade = .45 + .55 * smoothstep(-.9, .5, vQ.x) * (.6 + .4 * s), cap = smoothstep(2.5, 0., (1. - vQ.y) * vL);
  vec3 c = vC.rgb * mix(shade, 1.25, cap) * (.5 + .6 * vQ.y); float a = vC.a * uAlpha * smoothstep(0., .05, vQ.y + .02) * side;
  o = vec4(c * a, a * .94);
}`;

const ARC_VS = `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB; layout(location=3) in vec4 aC;
${COMMON}${PLACE}
out float vX, vT; flat out float vW; out vec4 vC;
void main(){
  gl_Position = vec4(2., 2., 2., 1.);
  vec4 a = uVP * vec4(aA.xyz - uEye, 1.), b = uVP * vec4(aB.xyz - uEye, 1.); if (a.w < 1. || b.w < 1.) return;
  vec2 pa = a.xy / a.w * uView, pb = b.xy / b.w * uView, t = normalize(pb - pa + 1e-5); vec4 c = aQ.y > .5 ? b : a; float w = aC.a * 9. ;
  c.xy += (vec2(-t.y, t.x) * aQ.x * (w * 1.8 + 2.) + t * (aQ.y - .5) * .6) / uView * c.w; gl_Position = c;
  vX = aQ.x * (w * 1.8 + 2.); vW = w * .5; vT = mix(aA.w, aB.w, aQ.y); vC = vec4(aC.rgb, 1.);
}`;
const ARC_FS = `
${COMMON}
in float vX, vT; flat in float vW; in vec4 vC; out vec4 o; uniform float uAlpha;
void main(){
  if (vT > uAlpha * 1.02) discard;
  float core = 1. - smoothstep(vW - .6, vW + .6, abs(vX)), glow = exp(-pow(vX / (vW * 1.6 + 1.), 2.)) * .35;
  float p = fract(vT * 3. - uTime * .16), head = exp(-(1. - p) * 14.) + exp(-p * 60.) * .5, ends = smoothstep(0., .03, vT), tip = exp(-abs(vT - uAlpha) * 50.) * step(uAlpha, .999);
  float a = core * (.5 + .5 * head) * ends; vec3 c = mix(vC.rgb, vec3(1., .96, .88), min(1., head * .8 + tip));
  o = vec4(c * (a + (glow * (.5 + head * 1.6) + tip * core) * ends), a * .9);
}`;

export interface PointSet { vao: WebGLVertexArrayObject; n: number; buf: WebGLBuffer; col?: WebGLBuffer }

/** Everything that is drawn at a point: site symbols, flares, production columns and export arcs. */
export class PointRenderer {
  private sym: Program; private flame: Program; private colp: Program; private arc: Program; private icons: WebGLTexture;
  constructor(private gl: GL, private terrain: Terrain, private quad: WebGLBuffer) {
    this.sym = new Program(gl, SYM_VS, SYM_FS, []); this.flame = new Program(gl, FLAME_VS, FLAME_FS, []);
    this.colp = new Program(gl, COL_VS, COL_FS, []); this.arc = new Program(gl, ARC_VS, ARC_FS, []);
    this.icons = iconAtlas(gl);
    this.sq = buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  }
  private sq: WebGLBuffer;
  /** data per symbol: lon, lat, size px, icon, visible range km, emphasis */
  symbols(data: Float32Array, colors: Uint8Array): PointSet {
    const gl = this.gl;
    for (let i = 0; i < data.length; i += 6) { data[i] *= D2R; data[i + 1] *= D2R; }
    const buf = buffer(gl, data, gl.DYNAMIC_DRAW), col = buffer(gl, colors, gl.DYNAMIC_DRAW);
    return { buf, col, n: data.length / 6, vao: vao(gl, [{ size: 2, buf: this.sq }, { size: 2, buf, stride: 24, div: 1 }, { size: 4, buf, stride: 24, offset: 8, div: 1 }, { size: 4, buf: col, type: gl.UNSIGNED_BYTE, norm: true, div: 1 }]) };
  }
  dispose(s: PointSet) { const gl = this.gl; gl.deleteVertexArray(s.vao); gl.deleteBuffer(s.buf); if (s.col) gl.deleteBuffer(s.col); }
  recolor(s: PointSet, colors: Uint8Array) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, s.col!); gl.bufferSubData(gl.ARRAY_BUFFER, 0, colors); }
  flames(lonlat: Float32Array, values: Float32Array): PointSet {
    const gl = this.gl, n = values.length, d = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) d.set([lonlat[i * 2] * D2R, lonlat[i * 2 + 1] * D2R, values[i], (i * 0.61803) % 1], i * 4);
    const buf = buffer(gl, d, gl.DYNAMIC_DRAW);
    return { buf, n, vao: vao(gl, [{ size: 2, buf: this.sq }, { size: 2, buf, stride: 16, div: 1 }, { size: 2, buf, stride: 16, offset: 8, div: 1 }]) };
  }
  /** data per column: lon, lat, height km, base km, width km, 0 */
  columns(data: Float32Array, colors: Uint8Array): PointSet { return this.symbols(data, colors); }
  arcs(list: { from: [number, number]; to: [number, number]; rgb: number[]; w: number }[]): PointSet {
    const N = 90, v: number[] = [];
    for (const a of list) {
      const A = toEcef(...a.from).map((x) => x / R) as V3, B = toEcef(...a.to).map((x) => x / R) as V3, ang = Math.acos(A[0] * B[0] + A[1] * B[1] + A[2] * B[2]);
      const pt = (t: number) => { const p = slerp(A, B, t), h = R + Math.sin(Math.PI * t) * Math.min(1500, ang * R * 0.2); return [p[0] * h, p[1] * h, p[2] * h, t]; };
      for (let i = 0; i < N; i++) v.push(...pt(i / N), ...pt((i + 1) / N), a.rgb[0] / 255, a.rgb[1] / 255, a.rgb[2] / 255, a.w / 9);
    }
    const buf = buffer(this.gl, new Float32Array(v));
    return { buf, n: v.length / 12, vao: vao(this.gl, [{ size: 2, buf: this.quad }, ...[0, 1, 2].map((k) => ({ size: 4, buf, stride: 48, offset: k * 16, div: 1 }))]) };
  }
  /** only sites within this many km (the last number) of a point of the globe are drawn; the outermost `front` km shine */
  from: [number, number, number, number] = [0, 0, 1, 1e9]; front = 90;
  draw(kind: 'sym' | 'flame' | 'col' | 'arc', s: PointSet, alpha: number, cam: Camera, scene: (p: Program) => void, dpr: number, reach = 1) {
    if (alpha < 0.01 || !s.n) return;
    const gl = this.gl, p = (kind === 'sym' ? this.sym : kind === 'flame' ? this.flame : kind === 'col' ? this.colp : this.arc).use();
    scene(p);
    if (kind !== 'arc') this.terrain.bindHeights(p);
    if (kind === 'sym') p.tex('uIcons', this.icons);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
    p.f('uPx', cam.fy * cam.h * 0.5).f('uPR', dpr).v2('uView', cam.w / 2, cam.h / 2).f('uAlpha', alpha);
    if (kind === 'sym') p.f('uFar', reach).f('uFront', this.front).v4('uFrom', this.from);
    gl.bindVertexArray(s.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.n);
  }
}
