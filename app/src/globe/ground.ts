import { Program, type GL } from '../core/gl';

const VS = `out vec2 vU; void main(){ vU = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vU * 2. - 1., 0., 1.); }`;
const FS = `
in vec2 vU; out vec4 o; uniform sampler2D uA, uB, uDA, uDB; uniform vec2 uSA, uSB, uTA, uTB; uniform float uMix, uSharp;
// sharpens without halos: the lobe is limited by what the neighbours leave (after AMD's RCAS, MIT)
vec3 crisp(sampler2D t, vec2 s, vec2 d){
  vec2 u = vU * s; vec3 e = texture(t, u).rgb; if (uSharp <= 0.) return e;
  vec2 hi = s - d * .5; vec3 a = texture(t, u - vec2(0., d.y)).rgb, b = texture(t, min(u + vec2(0., d.y), hi)).rgb, c = texture(t, u - vec2(d.x, 0.)).rgb, f = texture(t, min(u + vec2(d.x, 0.), hi)).rgb;
  vec3 mn = min(min(a, b), min(c, f)), mx = max(max(a, b), max(c, f)), l0 = min(mn, e) / (4. * mx + 1e-4), l1 = (1. - max(mx, e)) / (4. * mn - 4.0001), l = max(-l0, l1);
  float k = max(-.1875, min(max(l.r, max(l.g, l.b)), 0.)) * uSharp; return (k * (a + b + c + f) + e) / (4. * k + 1.);
}
void main(){
  vec3 c = crisp(uA, uSA, uTA); if (uMix > 0.) c = mix(c, crisp(uB, uSB, uTB), uMix);
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;   // a trace of noise hides the steps of dark gradients
  o = vec4(c, 1.); gl_FragDepth = uMix < 1. ? texture(uDA, vU * uSA).r : texture(uDB, vU * uSB).r;
}`;

interface Buf { fbo: WebGLFramebuffer; tex: WebGLTexture; depth: WebGLTexture; W: number; H: number; /** the part in use */ w: number; h: number }

/** The picture of the ground, kept apart from what is drawn on it. While the view moves it is painted quickly, at whatever size the graphics card
 *  can keep up with; once the view rests it is painted again, strip by strip, at the full sharpness of the screen, and then simply kept.
 *  Lines, symbols and names never lose a pixel. */
export class Ground {
  private prog: Program; private va: WebGLVertexArrayObject; private a: Buf | null = null; private b: Buf | null = null;
  private strip = -1; private mix = 0; private W = 1; private H = 1;
  /** whether what shows is the final picture */ sharp = false;
  /** the state of the tiles it was painted from */ tiles = -1; private next = -1;
  constructor(private gl: GL) { this.prog = new Program(gl, VS, FS, []); this.va = gl.createVertexArray()!; }

  private make(W: number, H: number): Buf {
    const gl = this.gl, T = gl.TEXTURE_2D, tex = (f: number, filter: number) => {
      const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T, t); gl.texStorage2D(T, 1, f, W, H);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T, k, filter);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(T, k, gl.CLAMP_TO_EDGE);
      return t;
    };
    const color = tex(gl.RGBA8, gl.LINEAR), depth = tex(gl.DEPTH_COMPONENT24, gl.NEAREST), fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, color, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, depth, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex: color, depth, W, H, w: W, h: H };
  }
  private drop(b: Buf | null) { if (!b) return; const gl = this.gl; gl.deleteFramebuffer(b.fbo); gl.deleteTexture(b.tex); gl.deleteTexture(b.depth); }
  /** the largest picture that will be asked for */
  size(W: number, H: number) {
    if (W === this.W && H === this.H && this.a) return;
    this.drop(this.a); this.drop(this.b); this.W = W; this.H = H; this.a = this.make(W, H); this.b = null; this.strip = -1; this.mix = 0; this.sharp = false; this.tiles = -1;
  }
  private into(b: Buf, w: number, h: number, paint: () => void, y0 = 0, y1 = h) {
    const gl = this.gl; b.w = w; b.h = h;
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo); gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, w, y1 - y0);
    gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); paint();
    gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** the whole picture at once, at w x h */
  quick(w: number, h: number, tiles: number, paint: () => void) {
    this.strip = -1; this.mix = 0; this.into(this.a!, Math.min(w, this.W), Math.min(h, this.H), paint);
    this.sharp = w >= this.W && h >= this.H; this.tiles = tiles;
  }
  /** one strip of the final picture; when the last one is done it takes over softly */
  refine(strips: number, tiles: number, paint: () => void) {
    if (this.strip < 0 || this.next !== tiles) { this.strip = 0; this.next = tiles; this.b ??= this.make(this.W, this.H); }
    const y = (i: number) => Math.round((this.H * i) / strips), i = this.strip++;
    this.into(this.b!, this.W, this.H, paint, y(i), y(i + 1));
    if (this.strip >= strips) { this.strip = -1; this.mix = 0.001; }
  }
  get busy() { return this.strip >= 0 || this.mix > 0; } get fading() { return this.mix > 0; }
  /** onto the screen, W x H pixels, with its depth, so that hills still hide what is behind them */
  show(W: number, H: number, sharp: number, dt: number) {
    const gl = this.gl;
    if (this.mix > 0) { this.mix = Math.min(1, this.mix + dt / 0.22); if (this.mix >= 1) { [this.a, this.b] = [this.b, this.a]; this.mix = 0; this.sharp = true; this.tiles = this.next; } }
    const a = this.a!, b = this.mix > 0 ? this.b! : a, p = this.prog.use();
    const step = (b: Buf): [number, number] => [Math.max(1, b.w / W) / b.W, Math.max(1, b.h / H) / b.H];
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true);
    p.tex('uA', a.tex).tex('uB', b.tex).tex('uDA', a.depth).tex('uDB', b.depth).v2('uSA', a.w / a.W, a.h / a.H).v2('uSB', b.w / b.W, b.h / b.H).v2('uTA', ...step(a)).v2('uTB', ...step(b)).f('uMix', this.mix).f('uSharp', sharp);
    gl.bindVertexArray(this.va); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LEQUAL);
  }
}
