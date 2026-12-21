import type { GL, Program } from './core/gl';
import { D2R, R, clamp, norm, smooth, toEcef, wrapLon, type V3 } from './core/geo';
import { Camera } from './globe/camera';
import { Terrain } from './globe/terrain';
import { LineRenderer, type LineSet } from './layers/lines';
import { PointRenderer, type PointSet } from './layers/points';
import { Labels } from './layers/labels';

export interface Drawn { kind: 'sym' | 'flame' | 'col' | 'arc'; set: PointSet; alpha: number; goal: number; rate?: number }

/** Owns the GL context, the camera, the sun and the frame loop. It knows nothing about pipelines. */
export class Scene {
  gl: GL; cam: Camera; terrain: Terrain; lines: LineRenderer; points: PointRenderer; labels: Labels;
  under: LineSet[] = []; over: LineSet[] = []; objects: Drawn[] = [];
  /** local solar hour at the view centre */
  hour = 16.6; hourGoal = 16.6; sun: V3 = [1, 0, 0]; night = 0; private sunLon = 0;
  /** 0 the lit earth, 1 the black map */
  dark = 0; darkGoal = 0;
  time = 0; dpr = 1; fps = 60; small: boolean; paused = false; lost = false;
  onFrame: ((dt: number) => void)[] = [];
  private last = 0; private acc = 0; private quality = 1; private slow = 0; private still = 0; private maxDpr: number;

  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.small = Math.min(screen.width, screen.height) < 700 || ((navigator as any).deviceMemory ?? 8) <= 4;
    this.maxDpr = Math.min(devicePixelRatio || 1, this.small ? 2 : 2);
    this.cam = new Camera(canvas);
    this.terrain = new Terrain(gl, this.small);
    this.cam.groundAt = (a, b) => this.terrain.ground(a, b);
    this.lines = new LineRenderer(gl, this.terrain);
    this.points = new PointRenderer(gl, this.terrain, this.lines.quad);
    this.labels = new Labels(gl, Math.max(1.5, this.maxDpr));
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!);
    this.resize();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
  }
  resize() {
    const p = this.canvas.parentElement!, w = p.clientWidth || innerWidth, h = p.clientHeight || innerHeight;
    this.dpr = this.maxDpr * this.quality;
    const W = Math.round(w * this.dpr), H = Math.round(h * this.dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.cam.resize(w, h);
  }
  uniforms = (p: Program) => { p.m4('uVP', this.cam.vp).v3('uEye', this.cam.eye).v3('uSun', this.sun).f('uExag', this.terrain.exag).f('uTime', this.time % 3600).f('uNight', Math.max(this.night, this.dark)).f('uDark', this.dark); };

  start() { const loop = (t: number) => { requestAnimationFrame(loop); this.tick(t); }; requestAnimationFrame(loop); }
  private tick(t: number) {
    if (this.lost || this.paused || document.hidden) { this.last = 0; return; }
    if (!this.last) this.last = t - 16;
    // nothing moves but the flow along the lines: half the frame rate is enough and saves the battery
    this.still = this.cam.moving || Math.abs(this.hour - this.hourGoal) > 0.01 || this.dark !== this.darkGoal || this.terrain.stream.pending ? 0 : this.still + 1;
    if (this.still > 40 && t - this.last < 30) return;
    const real = (t - this.last) / 1000, dt = Math.min(real, 0.1);
    this.last = t;
    this.fps += (1 / Math.max(real, 0.001) - this.fps) * 0.08;
    if (this.still < 40) this.tune(real);
    this.frame(dt, t);
  }
  /** lowers the resolution when frames take too long, raises it again when there is room */
  private tune(real: number) {
    this.acc += real > 0.03 ? 1 : real < 0.018 ? -0.35 : 0;
    this.acc = clamp(this.acc, -60, 24);
    if (this.acc >= 24 && this.quality > 0.5) { this.quality = Math.max(0.5, this.quality * 0.82); this.acc = 0; this.slow++; this.resize(); }
    else if (this.acc <= -60 && this.quality < 1 && this.slow < 4) { this.quality = Math.min(1, this.quality * 1.15); this.acc = 0; this.resize(); }
  }
  frame(dt: number, now: number) {
    const { cam, gl } = this;
    this.time += dt;
    for (const f of this.onFrame) f(dt);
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
  paint(dt: number, now: number) {
    const { cam, gl } = this;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    this.terrain.draw(cam, this.uniforms, this.dpr);
    const p = this.lines.begin(cam, this.uniforms, this.dpr);
    for (const l of this.under) l.draw(cam, p);
    for (const l of this.over) l.draw(cam, p);
    for (const o of this.objects) {
      o.alpha += (o.goal - o.alpha) * (1 - Math.exp(-dt * (o.goal ? o.rate ?? 6 : 9)));
      if (o.goal === 0 && o.alpha < 0.01) o.alpha = 0;
      if (o.goal && Math.abs(o.goal - o.alpha) < 0.004) o.alpha = o.goal;
      this.points.draw(o.kind, o.set, o.alpha, cam, this.uniforms, this.dpr);
    }
    this.labels.draw(cam, dt, now);
    gl.bindVertexArray(null);
  }
  setHour(h: number, now = false) { this.hourGoal = h; if (now) this.hour = h; }
  /** a still of the map in any size, for the poster */
  async still2d(w: number, h: number, scale: number, prepare?: () => void): Promise<HTMLCanvasElement> {
    const { cam, canvas } = this, off = cam.offset.slice(), goal = cam.offsetGoal.slice();
    this.paused = true;
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    const old = this.dpr;
    this.dpr = scale; cam.resize(w, h); cam.offset = [0, 0]; cam.offsetGoal = [0, 0];
    prepare?.();
    const t0 = performance.now();
    do { this.frame(0.05, performance.now()); await new Promise((r) => setTimeout(r, 30)); } while (performance.now() - t0 < 600 || (this.terrain.stream.pending && performance.now() - t0 < 9000));
    this.frame(0.05, performance.now());
    const c = document.createElement('canvas');
    c.width = canvas.width; c.height = canvas.height;
    c.getContext('2d')!.drawImage(canvas, 0, 0);
    this.dpr = old; cam.offset = off; cam.offsetGoal = goal; this.paused = false; this.last = 0;
    this.resize();
    return c;
  }
}
export { D2R, R };
