import { Program, buffer, texture, vao, type GL } from '../core/gl';
import { D2R, R, clamp, dot, frame, lerp, mercLat, mercX, mercY, smooth, toEcef, type V3 } from '../core/geo';
import { dataUrl, loadPack } from '../core/pack';
import type { Camera } from './camera';
import { ATMO, COMMON, GEO, HEIGHT } from './glsl';
import { NEAR, Streamer, TileCache } from './tiles';

const N = 32; // cells per tile side
const VS = `
layout(location=0) in vec3 aP;            // grid x, y in 0..1 and skirt depth
layout(location=1) in vec4 iT;            // tile x, y, z and half size in mercator radians
layout(location=2) in vec4 iC;            // tile centre relative to the eye (km), latitude of the centre
layout(location=3) in vec2 iL;            // longitude of the centre, wanted height level
${COMMON}${GEO}${HEIGHT}${ATMO}
out vec2 vF; flat out vec3 vT; out vec3 vRel, vUp, vScat, vTrans; out vec2 vLL;
void main(){
  vec2 f = aP.xy, la = sc(iC.w), lo = sc(iL.x); float s0 = la.x, c0 = la.y;
  vec2 d; d.x = (f.x - .5) * 2. * iT.w;
  if (iT.z < 0.) {                         // polar cap: y runs from the mercator limit to the pole
    float s = iT.y; d.x = (f.x - .5) * PI * .5; d.y = mix(1.4844, PI * .5, s > 0. ? 1. - f.y : f.y) * s - iC.w;
  } else {
    float m = (.5 - f.y) * 2. * iT.w * .5, sh = abs(m) < .5 ? m * (1. + m * m / 6. * (1. + m * m / 20.)) : sinh(m);
    float b = asinh(tan(iC.w)) * .5, T = tanh(b + m), T0 = tanh(b);   // latitude offset, exact for tiny tiles
    d.y = 2. * atan(sh * sqrt((1. - T * T) * (1. - T0 * T0)) / (1. + T * T0));
  }
  vec2 ll = vec2(iL.x + d.x, iC.w + d.y), deg = ll * 180. / PI;
  vec3 U = vec3(c0 * lo.y, c0 * lo.x, s0), E = vec3(-lo.x, lo.y, 0.), Nn = cross(U, E);
  float h = iT.z < 0. ? baseH(deg) : heightAt(iT.xy, f, iT.z, iL.y, deg);
  h = max(h, 0.) * .001 * uExag - aP.z * iT.w * R * .06;
  vRel = geoRel(d, s0, c0, E, Nn, U, iC.xyz, h, vUp);
  gl_Position = uVP * vec4(vRel, 1.);
  vF = f; vT = iT.xyz; vLL = deg;
  vScat = vec3(0.); vTrans = vec3(1.); if (uDark >= 1.) return;
  float dist = length(vRel); vec3 dir = vRel / dist, o = uEye / R; vec2 q = shell(o, dir, AT);
  vScat = scatter(o, dir, max(q.x, 0.), min(dist / R, max(q.y, 0.)), uSun, 5, vTrans);
}`;
const FS = `
${COMMON}${ATMO}
in vec2 vF; flat in vec3 vT; in vec3 vRel, vUp, vScat, vTrans; in vec2 vLL; out vec4 o;
uniform sampler2DArray uCol, uGeo; uniform sampler2D uColSlots, uGeoSlots, uDemW, uDemG, uDayW, uDayG, uLitW, uLitG, uLandW, uLandG;
uniform float uCS, uCL, uCMin, uCMax, uGS, uGL, uGeoMin, uGeoMax, uHasDay, uHasLit, uHaze, uBias, uHasG, uEox, uHasLand; uniform vec2 uShore;
vec3 lin(vec3 c){ return c * c * (.69 * c + .31); }
// The Sentinel-2 mosaic is sharp but far brighter than Blue Marble, and its red clips in the desert. Close up red is rebuilt from green and the curves are
// matched; from afar the deserts take their colour from Blue Marble (b) and only the drawing comes from Sentinel-2, so both sources read as one map.
vec3 eox(vec3 c, vec3 b, float L){
  float k = smoothstep(.82, 1., c.r), g = c.g; c.g *= 1. - .055 * smoothstep(.84, .98, g); c.b = min(c.b, mix(2., g * .8, k)); c.r = mix(c.r, min(g * 1.2, 1.12), k * .75); c *= mix(vec3(.92, .92, .76), vec3(.67, .655, .71), c);
  vec3 w = vec3(.3, .55, .15); float far = 1. - smoothstep(7.5, 10.5, L), dry = smoothstep(0., .07, b.r - b.b) * smoothstep(-.01, .05, b.r - b.g) * smoothstep(-.02, .05, c.r - c.b);
  c = mix(c, b, .8 * far * smoothstep(.02, .1, c.g - max(c.r, c.b)));                                  // algae make some lakes shine green from space
  return mix(c, b / max(dot(b, w), .05) * dot(c, w), dry * mix(.25, .85, far));
}
// gr: tiles from this level on are Sentinel-2
vec4 clip(sampler2DArray tx, sampler2D sl, float S, float NL, float lo, float hi, float lod, float gr, vec3 far){
  vec4 acc = vec4(0.); float left = 1., first = ceil(lod), w = 1. - (first - lod);
  for (float L = min(first, hi); L >= max(lo, first - 5.); L -= 1.) {
    float k = exp2(L - vT.z); vec2 c = vT.xy * k, T = floor(c + vF * k), q = (c - T) + vF * k, s = mod(T, S);
    vec4 e = texelFetch(sl, ivec2(s.y * S + s.x, mod(L, NL)), 0);
    if (e.w > 0. && e.x == T.x && e.y == T.y && e.z == L) {
      float a = left * min(1., fract(e.w) * 1.002) * (L == first ? w : 1.); vec3 t = textureLod(tx, vec3(q, floor(e.w) - 1.), 0.).rgb; acc += vec4(L >= gr ? eox(t, far, L) : t, 1.) * a; left -= a;
      if (left < .01) break;
    }
  }
  return acc;
}
vec2 sdec(vec2 e){ e = (e * 255. - 128.) / 127.; return .15 * e / (1.001 - abs(e)); }
void main(){
  vec2 g = max(abs(dFdx(vF)), abs(dFdy(vF))); float lod = vT.z - log2(max(max(g.x, g.y) * .75 + min(g.x, g.y) * .25, 1e-9) * 256.) + uBias;
  vec2 uw = vec2(vLL.x / 360. + .5, .5 - vLL.y / 180.), ug = vec2((vLL.x - 35.) / 25., (38. - vLL.y) / 16.);
  vec2 a = min(ug, 1. - ug); float gu = smoothstep(0., .05, min(a.x, a.y));
  vec3 day = mix(texture(uDayW, uw).rgb, texture(uDayG, ug).rgb, gu * uHasG); float base = 1.;
  vec2 s2 = mix(sdec(texture(uDemW, vec2((uw.x * 1440. + .5) / 1441., (uw.y * 720. + .5) / 721.)).rg), sdec(texture(uDemG, vec2((ug.x * 625. + .5) / 626., (ug.y * 400. + .5) / 401.)).rg), gu);
  if (vT.z >= 0.) {
    if (uDark < 1.) { vec4 c = clip(uCol, uColSlots, uCS, uCL, uCMin, uCMax, lod, uEox, day); day = c.rgb + day * (1. - c.a); base = 1. - c.a; }
    vec4 e = clip(uGeo, uGeoSlots, uGS, uGL, uGeoMin, uGeoMax, lod - .6, 99., day); s2 = (e.a > 0. ? sdec(e.rg / e.a) * e.a : vec2(0.)) + s2 * (1. - e.a);
  }
  vec3 U = normalize(vUp), E = normalize(vec3(-U.y, U.x, 1e-6)), Nn = cross(U, E);
  float mu = dot(U, uSun), water = smoothstep(.02, .1, day.b - day.r) * smoothstep(.02, 0., length(s2));
  vec3 n = normalize(U - (E * s2.x + Nn * s2.y) * uExag * .85), v = normalize(-vRel);
  // the black map: relief under a printed map's north-west light, the sea a step darker, and nothing bright that is not data
  vec3 black = vec3(0.);
  if (uDark > 0.) {
    float sea = smoothstep(0., .045, day.b - day.r), shore = 0.;
    if (uHasLand > 0.) {                                 // distance to the coast, see tools/build_land.py
      float dw = texture(uLandW, uw).r, dg = texture(uLandG, ug).r, in1 = min(a.x, a.y) > 0. ? 1. : 0., q = mix(dw, dg, in1) - .5;
      vec2 fw = max(vec2(fwidth(dw), fwidth(dg)), 1e-5); float px = q / mix(fw.x, fw.y, in1);
      sea = clamp(px + .5, 0., 1.); shore = (1. - smoothstep(.35, 1.35, abs(px))) * mix(uShore.x, uShore.y, in1);
    }
    vec3 L = normalize(U * .9 + (Nn - E) * .55); float k = dot(n, L) - dot(U, L), rim = 1. - max(dot(U, v), 0.);
    vec3 land = vec3(.062, .066, .069) + vec3(.3, .32, .33) * max(k, 0.) + vec3(.085) * min(k, 0.);
    black = mix(max(land, vec3(.016)), vec3(.006, .013, .02), sea) + vec3(.2, .27, .29) * shore;
    black += vec3(.05, .1, .13) * pow(rim, 5.);
    if (uDark >= 1.) { o = vec4(black, 1.); return; }
  }
  day = lin(day);
  // grade: less yellow desert, deeper greens, petrol-coloured sea
  float lum = dot(day, vec3(.3, .55, .15)); day = mix(vec3(lum), day, 1.08) * vec3(.98, .9, .84); day *= .5 + .62 * smoothstep(.0, .62, lum);
  day = mix(day, vec3(.006, .034, .046) + lum * vec3(.1, .42, .45), water);
  float nl = dot(n, uSun), flatl = max(mu, 0.);
  vec3 sunc = sunTrans(0., mu) * smoothstep(-.06, .05, mu);
  float shade = max(nl, 0.) * mix(1., .55 + .45 * smoothstep(-.1, .3, nl - flatl + .1), .6);
  vec3 sky = vec3(.13, .2, .34) * smoothstep(-.26, .3, mu) * (.65 + .35 * dot(n, U));
  vec3 c = day * (sunc * shade * 2.5 + sky * 1.35);
  vec3 hv = normalize(v + uSun);
  c += water * sunc * (pow(max(dot(U, hv), 0.), 90.) * .55 + pow(max(dot(U, hv), 0.), 14.) * .05);
  float nt = smoothstep(.1, -.12, mu);
  c += nt * mix(vec3(dot(day, vec3(.3, .5, .2))), day, .35) * vec3(.045, .085, .15) * (.5 + 1.1 * max(dot(n, normalize(U + E * -.9 + Nn * .5)), 0.));
  float lit = mix(texture(uLitW, uw).r, texture(uLitG, ug).r, gu * uHasG) * uHasLit; lit *= lit;
  c += nt * lit * mix(vec3(1., .5, .16), vec3(1., .82, .55), lit) * 1.05;
  c = c * mix(vec3(1.), vTrans, uHaze) + vScat * uHaze * 9.;
  o = vec4(mix(tone(c), black, uDark), 1.);
}`;

const SKY_VS = `out vec2 vP; void main(){ vP = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1.; gl_Position = vec4(vP, 1., 1.); }`;
const SKY_FS = `
${COMMON}${ATMO}
in vec2 vP; out vec4 o; uniform vec3 uR, uUp, uF; uniform vec4 uProj; uniform float uHaze;
float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  vec3 d = normalize(uF + uR * (vP.x - uProj.z) / uProj.x + uUp * (vP.y - uProj.w) / uProj.y), e = uEye / R; vec3 c = vec3(0.);
  vec2 q = shell(e, d, AT), g = shell(e, d, 1.); vec3 tr = vec3(1.);
  if (q.y > 0. && uDark < 1.) c = scatter(e, d, max(q.x, 0.), g.x > 0. && g.y > g.x ? g.x : q.y, uSun, 10, tr) * 9.;
  // stars: one candidate per cell of a direction grid
  vec3 s = d * 130., id = floor(s); float r = hash(id); vec3 ctr = id + .3 + .4 * vec3(hash(id + 7.), hash(id + 13.), hash(id + 29.));
  float st = r > .965 ? smoothstep(.16, .0, length(s - ctr)) * pow((r - .965) / .035, 4.) : 0.;
  float band = exp(-pow(dot(d, normalize(vec3(.45, .3, .84))), 2.) * 22.);
  vec3 far = st * mix(vec3(1., .85, .7), vec3(.75, .87, 1.), hash(id + 3.)) * .9 + band * vec3(.006, .008, .013); c += tr * tr * far;
  float cs = dot(d, uSun);
  c += tr * (smoothstep(.99985, .99995, cs) * 30. + pow(max(cs, 0.), 900.) * .8 + pow(max(cs, 0.), 60.) * .05) * vec3(1., .86, .68);
  float hgt = length(e + d * max(-dot(e, d), 0.)) - 1.;                             // how high above the ground the view ray passes
  o = vec4(mix(tone(c), tone(far * .5) + vec3(.05, .11, .15) * exp(-max(hgt, 0.) * 90.), uDark), 1.);
}`;

interface Node { z: number; x: number; y: number; c: V3; rad: number; lon: number; lat: number; half: number; km: number }

/** The globe surface: a mercator quadtree of instanced grids over streamed relief and imagery. */
export class Terrain {
  color: TileCache; geo: TileCache; stream: Streamer;
  exag = 1; drawn = 0; glow = 1; glowGoal = 1;
  private prog: Program; private sky: Program; private mesh: WebGLVertexArrayObject; private inst: WebGLBuffer; private count: number;
  private data = new Float32Array(10 * 700);
  private nodes = new Map<string, Node>();
  private demW!: WebGLTexture; private demG!: WebGLTexture; private black: WebGLTexture;
  private hw = new Float32Array(0); private hg = new Float32Array(0);
  private img: Record<string, WebGLTexture | null> = {};
  private wantT = 0; private lit = 0; private gulf = 0;
  /** detail of the imagery, as a power of two over one texel per CSS pixel */ private dens = 0;

  constructor(private gl: GL, private small: boolean) {
    this.prog = new Program(gl, VS, FS, ['aP', 'iT', 'iC', 'iL']);
    this.sky = new Program(gl, SKY_VS, SKY_FS, []);
    this.color = new TileCache(gl, small ? 150 : 240, 5, 14);
    this.geo = new TileCache(gl, small ? 60 : 96, 4, 12);
    this.stream = new Streamer(this.color, this.geo);
    this.black = texture(gl, { w: 1, h: 1, data: new Uint8Array([8, 26, 34, 255]) });
    const v: number[] = [], ix: number[] = [], M = N + 3;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const s = i === 0 || j === 0 || i === M - 1 || j === M - 1;
      v.push(clamp(i - 1, 0, N) / N, clamp(j - 1, 0, N) / N, s ? 1 : 0);
    }
    for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) { const a = j * M + i; ix.push(a, a + M, a + 1, a + 1, a + M, a + M + 1); }
    this.count = ix.length;
    this.inst = buffer(gl, this.data.byteLength, gl.DYNAMIC_DRAW);
    const f = 40;
    this.mesh = vao(gl, [
      { size: 3, buf: buffer(gl, new Float32Array(v)) },
      { size: 4, buf: this.inst, stride: f, offset: 0, div: 1 }, { size: 4, buf: this.inst, stride: f, offset: 16, div: 1 }, { size: 2, buf: this.inst, stride: f, offset: 32, div: 1 },
    ], buffer(gl, new Uint16Array(ix), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER));
  }

  async load() {
    const p = await loadPack('dem'), w = p.world as Uint8Array, g = p.gulf as Int16Array;
    this.hw = Float32Array.from(w, (v) => (v ? ((v - 1) / 254) ** 2 * 8850 : 0));
    this.hg = new Float32Array(g.length);
    for (let j = 0; j < 401; j++) for (let i = 0, h = 0; i < 626; i++) { h += g[j * 626 + i]; this.hg[j * 626 + i] = h * 6; }
    const build = (h: Float32Array, W: number, H: number, north: number, step: number) => {
      const o = new Uint8Array(W * H * 4), enc = (s: number) => Math.round((s / (Math.abs(s) + 0.15)) * 127 + 128);
      for (let j = 0, i = 0; j < H; j++) {
        const my = 111195 * step, mx = my * Math.max(0.05, Math.cos((north - j * step) * D2R));
        for (let k = 0; k < W; k++, i++) {
          const l = k ? i - 1 : i, r = k < W - 1 ? i + 1 : i, u = j ? i - W : i, d = j < H - 1 ? i + W : i, v = Math.round(((h[i] + 500) / 9500) * 65535);
          o[i * 4] = enc((h[r] - h[l]) / ((r - l) * mx)); o[i * 4 + 1] = enc((h[u] - h[d]) / (((d - u) / W) * my)); o[i * 4 + 2] = v >> 8; o[i * 4 + 3] = v & 255;
        }
      }
      return texture(this.gl, { w: W, h: H, data: o });
    };
    this.demW = build(this.hw, 1441, 721, 90, 0.25);
    this.demG = build(this.hg, 626, 401, 38, 0.04);
  }
  async image(name: string) {
    if (name in this.img) return;
    this.img[name] = null;
    try {
      const b = await createImageBitmap(await (await fetch(dataUrl(name + '.webp'))).blob(), this.small && name.endsWith('gulf') ? { resizeWidth: 2400, resizeQuality: 'high' } : {});
      this.img[name] = texture(this.gl, { src: b, mips: true, repeatX: name.endsWith('world') });
      b.close();
    } catch { delete this.img[name]; }
  }

  /** metres above the sea (not exaggerated), from the finest data in memory */
  elevation(lon: number, lat: number): number {
    const X = mercX(lon), Y = mercY(lat);
    for (let z = this.geo.maxZ; z >= this.geo.minZ; z--) {
      const n = 2 ** z, x = Math.floor(X * n), y = Math.floor(Y * n);
      const h = this.geo.heights(z, x, y); if (!h) continue;
      return bil(h, 256, 256, (X * n - x) * 256 - 0.5, (Y * n - y) * 256 - 0.5);
    }
    return this.base(lon, lat);
  }
  /** the same from the bundled model alone */
  private base(lon: number, lat: number) {
    if (!this.hw.length) return 0;
    if (lon > 35 && lon < 60 && lat > 22 && lat < 38) return bil(this.hg, 626, 401, (lon - 35) * 25, (38 - lat) * 25);
    return bil(this.hw, 1441, 721, (lon + 180) * 4, (90 - lat) * 4);
  }
  /** Heights of the points of a line `km` long: at once from the bundled model, then exact ones, or null without a network. The exact ones come from
   *  one level of detail chosen by the length of the line, never from whatever the view has loaded, so a line tells the same heights every time. */
  along(p: [number, number][], km: number): { flat: number[]; exact: Promise<number[] | null> } {
    const far = Math.max(...p.map((q) => Math.abs(q[1]))), l = clamp(Math.ceil(Math.log2((40075 * Math.cos(far * D2R) * 2 * p.length) / (256 * km))), 0, this.geo.maxZ), n = 2 ** l;
    const got = new Map<string, Int16Array | null>(), need: Promise<unknown>[] = [];
    const at = p.map(([lon, lat]) => {
      const X = mercX(lon) * n, Y = mercY(lat) * n, x = Math.floor(X), y = Math.floor(Y), k = `${x}/${y}`;
      if (!got.has(k)) { got.set(k, null); need.push(this.stream.heights(l, ((x % n) + n) % n, y).then((hs) => got.set(k, hs))); }
      return { k, u: (X - x) * 256 - 0.5, v: (Y - y) * 256 - 0.5 };
    });
    return { flat: p.map(([lon, lat]) => Math.max(0, this.base(lon, lat))), exact: Promise.all(need).then(() => ([...got.values()].includes(null) ? null : at.map(({ k, u, v }) => bil(got.get(k)!, 256, 256, u, v)))) };
  }
  ground(lon: number, lat: number) { return Math.max(0, this.elevation(lon, lat)) * 0.001 * this.exag; }

  private node(z: number, x: number, y: number): Node {
    const k = `${z}/${x}/${y}`;
    let n = this.nodes.get(k);
    if (!n) {
      const s = 2 ** z, lon = ((x + 0.5) / s) * 360 - 180, lat = mercLat((y + 0.5) / s), c = toEcef(lon, lat, 0);
      const a = toEcef((x / s) * 360 - 180, mercLat(y / s)), b = toEcef((x / s) * 360 - 180, mercLat((y + 1) / s));
      const d = (p: V3) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
      n = { z, x, y, c, rad: Math.max(d(a), d(b)), lon, lat, half: Math.PI / s, km: (40030 * Math.cos(lat * D2R)) / s };
      if (this.nodes.size > 6000) this.nodes.clear();
      this.nodes.set(k, n);
    }
    return n;
  }

  /** height and scene uniforms shared with the other layers */
  bindHeights(p: Program) {
    const gl = this.gl;
    p.tex('uGeo', this.geo.tex, gl.TEXTURE_2D_ARRAY).tex('uGeoSlots', this.geo.slots).tex('uDemW', this.demW).tex('uDemG', this.demG)
      .f('uGS', this.geo.S).f('uGL', this.geo.L).f('uGeoMin', this.geo.minZ).f('uGeoMax', this.geo.maxZ);
  }

  /** nothing the ground is painted with is still on its way */
  get settled() { return !this.stream.left && !this.stream.pending && this.color.settled && this.geo.settled; }
  /** what a picture of the ground depends on besides the view and the sun: `look` changes it as a whole, `tiles` only in places */
  get look() { return [this.exag, this.lit * this.glow, this.gulf, Object.values(this.img).filter(Boolean).length]; }
  get tiles() { return this.color.version + this.geo.version; }
  /** `imagery`: whether the picture of the ground is wanted. The black map only needs the relief */
  update(cam: Camera, dt: number, now: number, dpr: number, imagery = true) {
    // photographs gain nothing beyond about 2.4 texels per CSS pixel, however dense the screen; people who save data get by with less
    this.dens = Math.min(Math.log2(dpr) + 0.4, this.small ? 1 : 1.25) - ((navigator as any).connection?.saveData ? 0.6 : 0);
    this.exag = 1.35 + 7.5 * smooth(Math.log(25), Math.log(9000), Math.log(cam.range));
    this.stream.drain(); this.color.update(dt); this.geo.update(dt);
    this.glow += (this.glowGoal - this.glow) * (1 - Math.exp(-dt * 3)); if (Math.abs(this.glowGoal - this.glow) < 0.002) this.glow = this.glowGoal;
    this.lit = Math.min(1, this.lit + (this.img['night-world'] ? dt : 0));
    this.gulf = Math.min(1, this.gulf + (this.img['day-gulf'] && this.img['night-gulf'] ? dt * 1.5 : 0));
    const m = cam.vp, e = cam.eye, planes: number[][] = [];
    for (const [r, s] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
      const p = [0, 1, 2].map((i) => m[i * 4 + 3] + s * m[i * 4 + r]), l = Math.hypot(...p);
      planes.push(p.map((v) => v / l));
    }
    const eyeR = R + cam.alt, eu: V3 = [e[0] / eyeR, e[1] / eyeR, e[2] / eyeR], focal = cam.fy * cam.h * 0.5, maxH = 9 * this.exag;
    const horizon = Math.acos(clamp(R / eyeR, 0, 1)) + Math.acos(R / (R + maxH));
    const ask = now - this.wantT > 120, wc: any[] = [], wg: any[] = [];
    if (ask) this.wantT = now;
    let n = 0;
    const visit = (z: number, x: number, y: number) => {
      const t = this.node(z, x, y), rad = t.rad + maxH, dx = t.c[0] - e[0], dy = t.c[1] - e[1], dz = t.c[2] - e[2];
      if (z > 1 && Math.acos(clamp(dot(t.c, eu) / R, -1, 1)) - Math.asin(Math.min(1, t.rad / R)) > horizon) return;
      for (const p of planes) if (p[0] * dx + p[1] * dy + p[2] * dz < -rad) return;
      const dist = Math.max(Math.hypot(dx, dy, dz) - t.rad * 0.85, cam.alt * 0.7, 0.2), px = (t.km / dist) * focal;
      if (z < 3 || (px > 380 && z < 14)) { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) visit(z + 1, x * 2 + i, y * 2 + j); return; }
      if (n >= 690) return;
      const want = z + Math.log2(px / 256);
      this.data.set([x, y, z, t.half, dx, dy, dz, t.lat * D2R, t.lon * D2R, want - 0.3], n++ * 10);
      if (!ask) return;
      const push = (out: any[], L: number, lo: number, hi: number) => {
        L = Math.min(L, hi);
        if (L < lo) return;
        const s = 2 ** (L - z), pri = dist / cam.range - (L < want - 1 ? 0.7 : 0);
        if (s <= 1) out.push({ z: L, x: Math.floor(x * s), y: Math.floor(y * s), pri });
        else for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
          const q = this.node(L, x * s + i, y * s + j), ax = q.c[0] - e[0], ay = q.c[1] - e[1], az = q.c[2] - e[2];
          if (planes.every((p) => p[0] * ax + p[1] * ay + p[2] * az > -(q.rad + maxH * 0.3))) out.push({ z: L, x: q.x, y: q.y, pri: Math.hypot(ax, ay, az) / cam.range });
        }
      };
      const cw = Math.ceil(want + this.dens - 0.35), src = this.stream.source.maxZ;
      if (imagery) { push(wc, cw, this.color.minZ, src); push(wc, cw - 2, this.color.minZ, src); }
      push(wg, cw - 1, this.geo.minZ, this.geo.maxZ); push(wg, cw - 3, this.geo.minZ, this.geo.maxZ);
    };
    visit(0, 0, 0);
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { // polar caps
      const lon = -135 + i * 90, lat = 88 * s, c = toEcef(lon, lat);
      if (Math.acos(clamp(dot(c, eu) / R, -1, 1)) - 0.1 > horizon) continue;
      this.data.set([0, s, -1, 0.02, c[0] - e[0], c[1] - e[1], c[2] - e[2], lat * D2R, lon * D2R, 0], n++ * 10);
    }
    this.drawn = n;
    if (ask) this.stream.request(wc, wg);
  }

  /** `ratio`: pixels of the picture per CSS pixel. The same tiles show at every ratio, so a quick picture and the final one match */
  draw(cam: Camera, scene: (p: Program) => void, ratio: number) {
    const gl = this.gl, haze = lerp(0.22, 1, smooth(60, 2500, cam.alt)), img = this.img;
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.CULL_FACE);
    const p = this.prog.use();
    scene(p); this.bindHeights(p);
    p.tex('uCol', this.color.tex, gl.TEXTURE_2D_ARRAY).tex('uColSlots', this.color.slots)
      .tex('uDayW', img['day-world'] ?? this.black).tex('uDayG', img['day-gulf'] ?? this.black).tex('uLitW', img['night-world'] ?? this.black).tex('uLitG', img['night-gulf'] ?? this.black)
      .f('uCS', this.color.S).f('uCL', this.color.L).f('uCMin', this.color.minZ).f('uCMax', this.color.maxZ).f('uHasLit', Math.sqrt(this.lit * this.glow)).f('uHasG', this.gulf).tex('uLandW', img['land-world'] ?? this.black).tex('uLandG', img['land-gulf'] ?? this.black).f('uHasLand', img['land-world'] && img['land-gulf'] ? 1 : 0)
      .v2('uShore', smooth(2000, 3200, cam.range), smooth(700, 1400, cam.range)).f('uHaze', haze).f('uEox', this.stream.source.id === 'eox' ? NEAR : 99).f('uBias', this.dens - Math.log2(ratio));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.drawn * 10);
    gl.bindVertexArray(this.mesh);
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, this.drawn);
    gl.disable(gl.CULL_FACE);
    const s = this.sky.use();
    scene(s);
    s.v3('uR', cam.right).v3('uUp', cam.up).v3('uF', cam.fwd).v4('uProj', [cam.fy / cam.aspect, cam.fy, cam.offset[0], cam.offset[1]]).f('uHaze', haze);
    gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

function bil(h: ArrayLike<number>, W: number, H: number, x: number, y: number) {
  x = clamp(x, 0, W - 1.001); y = clamp(y, 0, H - 1.001);
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * W + i;
  return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + W] * (1 - u) + h[k + W + 1] * u) * v;
}
export { frame };
