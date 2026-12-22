import type { GL, Program } from './core/gl';
import { D2R, R, clamp, norm, smooth, toEcef, wrapLon, type V3 } from './core/geo';
import { Camera } from './globe/camera';
import { Ground } from './globe/ground';
import { Terrain } from './globe/terrain';
import { LineRenderer, type LineSet } from './layers/lines';
import { PointRenderer, type PointSet } from './layers/points';
import { Labels } from './layers/labels';

export interface Drawn { kind: 'sym' | 'flame' | 'col' | 'arc'; set: PointSet; alpha: number; goal: number; rate?: number; /** how many times farther than usual it can be seen */ reach?: number }

/** Owns the GL context, the camera, the sun and the frame loop. It knows nothing about pipelines. */
export class Scene {
  gl: GL; cam: Camera; terrain: Terrain; ground: Ground; lines: LineRenderer; points: PointRenderer; labels: Labels;
  under: LineSet[] = []; over: LineSet[] = []; objects: Drawn[] = [];
  /** local solar hour at the view centre */
  hour = 16.6; hourGoal = 16.6; sun: V3 = [1, 0, 0]; night = 0; private sunLon = 0;
  /** 0 the lit earth, 1 the black map */
  dark = 0; darkGoal = 0;
  /** `dpr`: pixels of the canvas per CSS pixel, always those of the screen itself, so that names and lines are never scaled */
  time = 0; dpr = 1; fps = 60; small: boolean; paused = false; lost = false;
  /** called with the seconds since the last frame, at most a tenth, and the time of this one in milliseconds */
  onFrame: ((dt: number, now: number) => void)[] = [];
  /** how sharp the ground is painted while the view moves, as a part of the screen's own sharpness. Above 1 it is also smoothed */
  quality = 1;
  private last = 0; private acc = 0; private slow = 0; private still = 0; private rest = 0; private box: [number, number] | null = null; private was = new Float64Array(29);

  constructor(public canvas: HTMLCanvasElement) {
    // smooth edges are worked out in the shaders, the ground is smoothed by painting it larger
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.small = Math.min(screen.width, screen.height) < 700 || ((navigator as any).deviceMemory ?? 8) <= 4;
    if (this.small) this.quality = Math.min(1, 1.8 / (devicePixelRatio || 1));
    this.cam = new Camera(canvas);
    this.terrain = new Terrain(gl, this.small);
    this.ground = new Ground(gl);
    this.cam.groundAt = (a, b) => this.terrain.ground(a, b);
    this.lines = new LineRenderer(gl, this.terrain);
    this.points = new PointRenderer(gl, this.terrain, this.lines.quad);
    this.labels = new Labels(gl);
    // a name can bring a font file of its own (Kırıkkale): it is drawn again as soon as the letters are there
    document.fonts.addEventListener('loadingdone', () => this.labels.reset());
    // the exact number of screen pixels under the canvas, where the browser tells: with a zoom of 125 % a rounded guess would blur everything a little
    const seen = new ResizeObserver((e) => { const b = e[0].devicePixelContentBoxSize?.[0]; this.box = b ? [b.inlineSize, b.blockSize] : null; this.resize(); if (!this.paused && this.last) this.paint(0, performance.now()); });
    try { seen.observe(canvas, { box: 'device-pixel-content-box' }); } catch { seen.observe(canvas); }
    this.resize();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
  }
  /** pixels of the final picture of the ground per CSS pixel */
  private get full() { return this.quality < 0.7 || this.dpr >= 1.8 ? this.dpr : Math.max(2, this.dpr * 1.4); }
  resize() {
    const p = this.canvas.parentElement!, w = p.clientWidth || innerWidth, h = p.clientHeight || innerHeight, d = devicePixelRatio || 1;
    let [W, H] = this.box && Math.abs(this.box[0] - w * d) < 2 && Math.abs(this.box[1] - h * d) < 2 ? this.box : [Math.round(w * d), Math.round(h * d)];
    const k = Math.min(1, Math.sqrt((this.small ? 5e6 : 15e6) / (W * H))); if (k < 1) { W = Math.round(W * k); H = Math.round(H * k); }
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.dpr = W / w; this.was[0] = NaN;
    this.cam.resize(w, h); this.labels.ratio(this.dpr);
  }
  uniforms = (p: Program) => { p.m4('uVP', this.cam.vp).v3('uEye', this.cam.eye).v3('uSun', this.sun).f('uExag', this.terrain.exag).f('uTime', this.time % 3600).f('uNight', Math.max(this.night, this.dark)).f('uDark', this.dark); };

  start() { const loop = (t: number) => { requestAnimationFrame(loop); this.tick(t); }; requestAnimationFrame(loop); }
  private tick(t: number) {
    if (this.lost || this.paused || document.hidden) { this.last = 0; return; }
    if (!this.last) this.last = t - 16;
    // nothing moves but the flow along the lines: half the frame rate is enough and saves the battery
    this.still = this.cam.moving || Math.abs(this.hour - this.hourGoal) > 0.01 || this.dark !== this.darkGoal || this.ground.busy || !this.terrain.settled ? 0 : this.still + 1;
    if (this.still > 40 && t - this.last < 30) return;
    const real = (t - this.last) / 1000, dt = Math.min(real, 0.1);
    this.last = t;
    this.fps += (1 / Math.max(real, 0.001) - this.fps) * 0.08;
    if (this.cam.moving) this.tune(real);
    this.frame(dt, t);
  }
  /** paints the moving ground smaller when frames take too long, and larger again when there is room */
  private tune(real: number) {
    this.acc += real > 0.03 ? 1 : real < 0.018 ? -0.35 : 0;
    this.acc = clamp(this.acc, -60, 24);
    if (this.acc >= 24 && this.quality > 0.35) { this.quality = Math.max(0.35, this.quality * 0.8); this.acc = 0; this.slow++; }
    else if (this.acc <= -60 && this.quality < this.full / this.dpr && this.slow < 4) { this.quality = Math.min(this.full / this.dpr, this.quality * 1.15); this.acc = 0; }
  }
  frame(dt: number, now: number) {
    const { cam, gl } = this;
    this.time += dt;
    for (const f of [...this.onFrame]) f(dt, now);
    cam.update(dt);
    this.hour += clamp((this.hourGoal - this.hour) * (1 - Math.exp(-dt * 3.2)), -dt * 7, dt * 7);
    // the sun keeps its local hour as the view travels, a little behind so that it never jerks
    this.dark += clamp(this.darkGoal - this.dark, -dt * 2.2, dt * 2.2);
    this.sunLon += wrapLon(cam.lon - this.sunLon) * (cam.moving ? 1 - Math.exp(-dt * 3) : 1);
    const lon = this.sunLon + (12 - this.hour) * 15;
    this.sun = norm(toEcef(wrapLon(lon), 12));
    const up = norm(toEcef(cam.lon, cam.lat)), mu = up[0] * this.sun[0] + up[1] * this.sun[1] + up[2] * this.sun[2];
    this.night = 1 - smooth(-0.14, 0.14, mu);
    if ((this.night > 0.01 || cam.range > 4000) && !this.darkGoal) { this.terrain.image('night-world'); if (cam.range < 9000) this.terrain.image('night-gulf'); }
    if (this.darkGoal) { this.terrain.image('land-gulf'); this.terrain.image('land-world'); }
    this.terrain.update(cam, dt, now, this.dpr, !this.darkGoal);
    this.paint(dt, now);
    void gl;
  }
  /** whether the ground looks different from its last picture: by more than a fiftieth of a pixel, that is */
  private differs(): boolean {
    const { cam, was } = this, eps = cam.kmPerPx * 0.02, now = [...cam.vp, ...cam.eye, ...this.sun, this.night, this.dark, ...this.terrain.look, 0];
    let d = false; for (let i = 0; i < 28; i++) if (!(Math.abs(now[i] - was[i]) <= (i < 16 ? 2e-6 : i < 19 ? eps : i < 24 ? 1e-5 : 1e-4))) { d = true; break; }
    if (d) was.set(now); return d;
  }
  private groundwork(dt: number) {
    const { cam, ground: g, terrain: t } = this, full = this.full, q = Math.min(full, this.dpr * this.quality), moved = this.differs();
    g.size(Math.round(cam.w * full), Math.round(cam.h * full));
    const paint = (ratio: number) => () => t.draw(cam, this.uniforms, ratio), quick = () => { g.quick(Math.round(cam.w * q), Math.round(cam.h * q), t.tiles, paint(q)); this.rest = 0; };
    if (moved || g.tiles < 0) return quick();
    this.rest += dt;
    if (g.fading) return;
    // tiles still coming in: a final picture stays until all of them are there, a rough one follows them
    if (g.tiles !== t.tiles && (!g.sharp || q >= full)) return quick();
    if ((!g.sharp || g.tiles !== t.tiles) && t.settled && this.rest > 0.06) g.refine(q >= full * 0.8 ? 1 : clamp(Math.round(3 * (full / q)), 3, 12), t.tiles, paint(full));
  }
  paint(dt: number, now: number) {
    const { cam, gl } = this;
    this.groundwork(dt);
    this.ground.show(gl.drawingBufferWidth, gl.drawingBufferHeight, 0.8 * (1 - 0.6 * this.dark), dt);
    const p = this.lines.begin(cam, this.uniforms, this.dpr);
    for (const l of this.under) l.draw(cam, p);
    for (const l of this.over) l.draw(cam, p);
    for (const o of this.objects) {
      o.alpha += (o.goal - o.alpha) * (1 - Math.exp(-dt * (o.goal ? o.rate ?? 6 : 9)));
      if (o.goal === 0 && o.alpha < 0.01) o.alpha = 0;
      if (o.goal && Math.abs(o.goal - o.alpha) < 0.004) o.alpha = o.goal;
      this.points.draw(o.kind, o.set, o.alpha, cam, this.uniforms, this.dpr, o.reach);
    }
    this.labels.draw(cam, dt, now, this.dark);
    gl.bindVertexArray(null);
  }
  setHour(h: number, now = false) { this.hourGoal = h; if (now) this.hour = h; }
  /** a still of the map in any size, for the poster */
  async still2d(w: number, h: number, scale: number, prepare?: () => void): Promise<HTMLCanvasElement> {
    const { cam, canvas } = this, off = cam.offset.slice(), goal = cam.offsetGoal.slice();
    this.paused = true;
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    const quality = this.quality;
    this.dpr = scale; this.quality = 1; this.was[0] = NaN; this.labels.ratio(scale); cam.resize(w, h); cam.offset = [0, 0]; cam.offsetGoal = [0, 0];
    prepare?.();
    const t0 = performance.now();
    do { this.frame(0.05, performance.now()); await new Promise((r) => setTimeout(r, 30)); } while (performance.now() - t0 < 600 || (this.terrain.stream.pending && performance.now() - t0 < 9000));
    this.frame(0.05, performance.now()); this.frame(0.05, performance.now());
    const c = document.createElement('canvas');
    c.width = canvas.width; c.height = canvas.height;
    c.getContext('2d')!.drawImage(canvas, 0, 0);
    this.quality = quality; cam.offset = off; cam.offsetGoal = goal; this.paused = false; this.last = 0;
    this.resize();
    return c;
  }
}
export { D2R, R };
