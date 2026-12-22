import { D2R, R, add, bearing, clamp, cross, distKm, dot, frame, len, lerp, norm, slerp, smooth, toEcef, toLonLat, viewProj, wrapLon, type V3 } from '../core/geo';

export interface View { lon: number; lat: number; range: number; tilt: number; heading: number }
export const inOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const MIN_RANGE = 2.2, MAX_RANGE = 26000, MAX_TILT = 1.36;

/** The camera looks at a ground point from `range` km away, tilted from the vertical and turned to `heading` (radians). */
export class Camera implements View {
  lon = 44; lat = 33; range = 14000; tilt = 0; heading = 0;
  /** exaggerated ground height under the target and under the eye, supplied by the terrain */
  groundAt: (lon: number, lat: number) => number = () => 0;
  h0 = 0;
  /** screen-space shift of the view centre, in NDC, so open panels do not cover the subject */
  offset = [0, 0]; offsetGoal = [0, 0];

  eye: V3 = [0, 0, 0]; fwd: V3 = [0, 0, 0]; right: V3 = [0, 0, 0]; up: V3 = [0, 0, 0];
  alt = 0; near = 1; far = 1; vp: Float32Array = new Float32Array(16); fy = 1; aspect = 1; w = 1; h = 1;
  moving = false; changed = 0;
  private goalRange = 0; private anchor: [number, number] | null = null;
  private vel = { lon: 0, lat: 0, head: 0, tilt: 0 };
  private flight: { t: number; dur: number; step: (k: number) => void; done: (ok: boolean) => void; ease: (k: number) => number } | null = null;
  follow: ((dt: number) => void) | null = null;
  /** where the running flight ends; null when nothing is flying */
  goal: View | null = null;
  /** the same, for a flight that was cut short by the tap being handled now */
  cut: View | null = null;
  onUser: () => void = () => {};
  onTap: (x: number, y: number, kind: string) => void = () => {};
  onHover: (x: number, y: number) => void = () => {};
  /** a long press, or the right button without a drag */
  onHold: (x: number, y: number) => void = () => {};
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private el: HTMLElement) { this.bind(); }

  get view(): View { return { lon: this.lon, lat: this.lat, range: this.range, tilt: this.tilt, heading: this.heading }; }
  /** kilometres covered by one CSS pixel at the target */
  get kmPerPx() { return this.range / (this.fy * this.h * 0.5); }

  resize(w: number, h: number) {
    this.w = w; this.h = h; this.aspect = w / h;
    const half = 17.5 * D2R;
    this.fy = 1 / (this.aspect >= 1 ? Math.tan(half) : Math.min(Math.tan(15 * D2R) / this.aspect, Math.tan(31 * D2R)));
  }

  update(dt: number) {
    const before = this.lon + this.lat * 3 + this.range + this.tilt * 7 + this.heading * 5 + this.offset[0] + this.offset[1];
    const f = this.flight;
    if (f) {
      f.t += dt;
      const k = clamp(f.t / f.dur, 0, 1);
      f.step(f.ease(k));
      if (k >= 1 && this.flight === f) { this.flight = null; this.goal = null; this.goalRange = this.range; f.done(true); }
    } else if (this.follow) this.follow(dt);
    else {
      const v = this.vel, d = Math.exp(-dt * 4.2);
      if (!this.pointers.size) {
        this.lon += v.lon * dt; this.lat += v.lat * dt; this.heading += v.head * dt; this.tilt += v.tilt * dt;
        v.lon *= d; v.lat *= d; v.head *= d; v.tilt *= d;
        // below about a pixel and a half per second nobody sees a glide, but the sharp picture would have to wait for it
        const px = this.kmPerPx, turn = 1.5 / (this.h * 0.5);
        if (Math.hypot(v.lon * Math.cos(this.lat * D2R), v.lat) * 111 < px * 1.5) v.lon = v.lat = 0;
        if (Math.abs(v.head) < turn) v.head = 0; if (Math.abs(v.tilt) < turn) v.tilt = 0;
      }
      if (this.goalRange && Math.abs(Math.log(this.goalRange / this.range)) > 0.0008) {
        const a = this.anchor && this.pick(this.anchor[0], this.anchor[1]);
        this.range *= Math.pow(this.goalRange / this.range, 1 - Math.exp(-dt * 11));
        if (a) { this.compute(); this.drag(a, this.anchor![0], this.anchor![1]); }
      }
    }
    this.range = clamp(this.range, MIN_RANGE, MAX_RANGE);
    this.lat = clamp(this.lat, -86, 86);
    this.lon = wrapLon(this.lon);
    for (const i of [0, 1]) { const g = this.offsetGoal[i], d = g - this.offset[i]; this.offset[i] = Math.abs(d) < 3e-4 ? g : this.offset[i] + d * (1 - Math.exp(-dt * 6)); }
    const h = this.groundAt(this.lon, this.lat), dh = h - this.h0; this.h0 = Math.abs(dh) < this.kmPerPx * 0.05 ? h : this.h0 + dh * (1 - Math.exp(-dt * 8));
    this.tilt = clamp(this.tilt, 0, this.maxTilt());
    this.compute();
    // never dive under a mountain between the eye and the target
    const [el, eb] = toLonLat(this.eye), g = this.groundAt(el, eb) + Math.min(0.25, this.range * 0.05);
    if (this.alt < g) { const u = norm(this.eye); this.eye = add(this.eye, u, g - this.alt); this.aim(); }
    const after = this.lon + this.lat * 3 + this.range + this.tilt * 7 + this.heading * 5 + this.offset[0] + this.offset[1];
    this.moving = Math.abs(after - before) > 1e-7;
    if (this.moving) this.changed++;
  }
  /** far away the globe is seen from above; the full tilt opens up as you come closer */
  maxTilt() { return lerp(MAX_TILT, 0.5, smooth(3000, 14000, this.range)); }

  private compute() {
    const f = frame(this.lon, this.lat), t = add([0, 0, 0], f.u, R + this.h0), sh = Math.sin(this.heading), ch = Math.cos(this.heading);
    const dir = add(add([0, 0, 0], f.n, ch), f.e, sh);
    const back = add(add([0, 0, 0], f.u, Math.cos(this.tilt)), dir, -Math.sin(this.tilt));
    this.eye = add(t, back, this.range);
    this.right = add(add([0, 0, 0], f.e, ch), f.n, -sh);
    this.fwd = [-back[0], -back[1], -back[2]];
    this.finish();
  }
  private aim() {
    const t = toEcef(this.lon, this.lat, this.h0);
    this.fwd = norm(add(t, this.eye, -1));
    this.finish();
  }
  private finish() {
    const back: V3 = [-this.fwd[0], -this.fwd[1], -this.fwd[2]];
    this.up = cross(back, this.right);
    this.alt = len(this.eye) - R;
    const a = Math.max(this.alt, 0.05);
    this.near = Math.max(0.03, Math.min(a, this.range) * 0.12);
    this.far = Math.sqrt(a * (2 * R + a)) + 700;
    this.vp = viewProj(this.right, this.up, back, this.fy, this.aspect, this.near, this.far);
    for (let i = 0; i < 3; i++) { this.vp[i * 4] -= this.offset[0] * back[i]; this.vp[i * 4 + 1] -= this.offset[1] * back[i]; }
  }

  ray(x: number, y: number): V3 {
    const nx = ((x / this.w) * 2 - 1 - this.offset[0]) * this.aspect / this.fy, ny = (1 - (y / this.h) * 2 - this.offset[1]) / this.fy;
    return norm(add(add(this.fwd, this.right, nx), this.up, ny));
  }
  /** ground point under a screen position, or null for the sky */
  pick(x: number, y: number): [number, number] | null {
    const d = this.ray(x, y), r = R + this.h0, b = dot(this.eye, d), c = dot(this.eye, this.eye) - r * r, q = b * b - c;
    if (q < 0) return null;
    const t = -b - Math.sqrt(q);
    return t > 0 ? toLonLat(add(this.eye, d, t)) : null;
  }
  /** screen position of a point; z < 0 when it is hidden behind the globe */
  project(lon: number, lat: number, h = 0): [number, number, number] {
    const p = toEcef(lon, lat, h), r = add(p, this.eye, -1), m = this.vp;
    const w = m[3] * r[0] + m[7] * r[1] + m[11] * r[2];
    if (w <= 0) return [0, 0, -1];
    const x = (m[0] * r[0] + m[4] * r[1] + m[8] * r[2]) / w, y = (m[1] * r[0] + m[5] * r[1] + m[9] * r[2]) / w;
    const face = -dot(norm(p), norm(r));
    return [(x * 0.5 + 0.5) * this.w, (0.5 - y * 0.5) * this.h, face > 0.02 ? face : -1];
  }
  private drag(g: [number, number], x: number, y: number) {
    for (let i = 0; i < 2; i++) {
      const c = this.pick(x, y);
      if (!c) return;
      this.lon = wrapLon(this.lon + wrapLon(g[0] - c[0])); this.lat = clamp(this.lat + g[1] - c[1], -86, 86);
      this.compute();
    }
  }

  stop() {
    if (this.flight) { const f = this.flight; this.flight = null; this.goal = null; f.done(false); }
    this.follow = null; this.goalRange = 0; this.vel = { lon: 0, lat: 0, head: 0, tilt: 0 };
  }
  set(v: Partial<View>) { this.stop(); Object.assign(this, v); }

  /** Smooth zoom-out, travel, zoom-in (van Wijk & Nuij), so long trips never race across the ground. `at(k)`, k from 0 to 1, puts the view there */
  route(to: Partial<View>): { goal: View; S: number; turn: number; at: (k: number) => void } {
    const a = this.view, b = { ...a, ...to }, A = toEcef(a.lon, a.lat).map((v) => v / R) as V3, B = toEcef(b.lon, b.lat).map((v) => v / R) as V3;
    const u1 = distKm(a.lon, a.lat, b.lon, b.lat), dh = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
    const rho = 1.25, w0 = a.range, w1 = b.range, r2 = rho * rho;
    let S: number, at: (s: number) => [number, number];
    if (u1 < 0.02 * Math.min(w0, w1)) { S = Math.abs(Math.log(w1 / w0)) / rho; at = (s) => [S ? s / S : 1, S ? w0 * Math.exp(Math.sign(w1 - w0) * rho * s) : w1]; }
    else {
      const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * u1 * u1) / (2 * w0 * r2 * u1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * u1 * u1) / (2 * w1 * r2 * u1);
      const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
      S = (r1 - r0) / rho;
      at = (s) => [clamp((w0 * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0))) / (r2 * u1), 0, 1), (w0 * Math.cosh(r0)) / Math.cosh(rho * s + r0)];
    }
    const turn = Math.max(Math.abs(dh), Math.abs(b.tilt - a.tilt));
    return { goal: b, S, turn, at: (k) => {
      const [u, w] = at(k * S);
      [this.lon, this.lat] = k >= 1 ? [b.lon, b.lat] : toLonLat(slerp(A, B, u));
      this.range = k >= 1 ? b.range : w; this.tilt = lerp(a.tilt, b.tilt, k); this.heading = a.heading + dh * k;
    } };
  }
  flyTo(to: Partial<View>, o: { dur?: number; speed?: number } = {}): Promise<boolean> {
    this.stop();
    const { goal, S, turn, at } = this.route(to), dur = this.reduced ? 0.01 : (o.dur ?? clamp(Math.max(S * 0.95, turn * 1.3), 0.7, 6) / (o.speed ?? 1));
    this.goal = goal;
    return new Promise((done) => { this.flight = { t: 0, dur, done, ease: inOut, step: at }; });
  }
  zoomBy(f: number, x?: number, y?: number) {
    if (this.flight || this.follow) this.stop();
    this.goalRange = clamp((this.goalRange || this.range) * f, MIN_RANGE, MAX_RANGE);
    this.anchor = x === undefined ? null : [x, y!];
  }

  // ---- input
  private pointers = new Map<number, { x: number; y: number }>();
  private bind() {
    const el = this.el;
    let grab: [number, number] | null = null, moved = 0, downAt = 0, mode = '', hold = 0, held = false, last = { x: 0, y: 0, t: 0 }, pinch: any = null, lastTap = { t: 0, x: 0, y: 0 };
    const local = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const two = () => {
      const [a, b] = [...this.pointers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x), ay: a.y, by: b.y };
    };
    // times are read from the events: on a busy phone the handlers run late, and a short tap must still count as a tap
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      const p = local(e);
      this.cut = this.goal; this.stop(); this.onUser();
      this.pointers.set(e.pointerId, p);
      last = { ...p, t: e.timeStamp }; clearTimeout(hold); held = false;
      if (e.pointerType === 'touch' && this.pointers.size === 1) hold = window.setTimeout(() => { if (this.pointers.size === 1 && moved <= 6) { held = true; this.onHold(p.x, p.y); } }, 520);
      if (this.pointers.size === 1) { moved = 0; downAt = last.t; mode = e.button === 2 || e.ctrlKey || e.shiftKey ? 'turn' : 'pan'; grab = this.pick(p.x, p.y); }
      else if (this.pointers.size === 2) { mode = 'pinch'; pinch = { ...two(), range: this.range, heading: this.heading, tilt: this.tilt, kind: '' }; grab = this.pick(pinch.x, pinch.y); moved = 99; }
    });
    el.addEventListener('pointermove', (e) => {
      const p = local(e), q = this.pointers.get(e.pointerId);
      if (!q) { if (e.pointerType === 'mouse') this.onHover(p.x, p.y); return; }
      const dx = p.x - q.x, dy = p.y - q.y, now = e.timeStamp, dt = Math.max(0.008, (now - last.t) / 1000);
      this.pointers.set(e.pointerId, p);
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) this.cut = null;
      if (mode === 'pan' && moved > 4) {
        const l0 = this.lon, b0 = this.lat;
        if (grab && this.pick(p.x, p.y)) this.drag(grab, p.x, p.y);
        else { const k = (this.kmPerPx / 111) * 1.1; this.lon = wrapLon(this.lon - (dx * k) / Math.max(0.2, Math.cos(this.lat * D2R))); this.lat = clamp(this.lat + dy * k, -86, 86); grab = this.pick(p.x, p.y); }
        this.vel.lon = lerp(this.vel.lon, wrapLon(this.lon - l0) / dt, 0.35); this.vel.lat = lerp(this.vel.lat, (this.lat - b0) / dt, 0.35);
      } else if (mode === 'turn') {
        this.heading -= dx * 0.005; this.tilt = clamp(this.tilt - dy * 0.005, 0, this.maxTilt());
        this.vel.head = (-dx * 0.005) / dt * 0.4; this.vel.tilt = (-dy * 0.005) / dt * 0.4;
      } else if (mode === 'pinch' && this.pointers.size === 2) {
        const n = two(), rot = Math.atan2(Math.sin(n.a - pinch.a), Math.cos(n.a - pinch.a)), my = n.y - pinch.y;
        // both fingers moving up or down together tilt the view; anything else zooms, turns and pans
        if (!pinch.kind && Math.abs(n.d / pinch.d - 1) + Math.abs(rot) * 0.6 > 0.07) pinch.kind = 'zoom';
        else if (!pinch.kind && Math.abs(my) > 14 && (n.ay - pinch.ay) * (n.by - pinch.by) > 0 && Math.abs(n.x - pinch.x) < Math.abs(my) * 0.7) pinch.kind = 'tilt';
        if (pinch.kind === 'tilt') this.tilt = clamp(pinch.tilt - my * 0.006, 0, this.maxTilt());
        else if (pinch.kind === 'zoom') {
          this.range = clamp((pinch.range * pinch.d) / n.d, MIN_RANGE, MAX_RANGE); this.heading = pinch.heading - rot;
          this.compute();
          if (grab) this.drag(grab, n.x, n.y);
        }
      }
      last = { ...p, t: now };
    });
    const end = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId)) return;
      clearTimeout(hold);
      const now = e.timeStamp, p = local(e);
      if (now - last.t > 70) this.vel = { lon: 0, lat: 0, head: 0, tilt: 0 };
      if (e.type === 'pointerup' && mode === 'turn' && e.button === 2 && moved <= 4) this.onHold(p.x, p.y);
      if (e.type === 'pointerup' && mode === 'pan' && !held && moved <= 6 && now - downAt < 450) {
        this.vel = { lon: 0, lat: 0, head: 0, tilt: 0 };
        if (now - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) { this.zoomBy(0.42, p.x, p.y); lastTap.t = 0; }
        else { lastTap = { t: now, ...p }; this.onTap(p.x, p.y, e.pointerType); }
      }
      this.cut = null;
      if (this.pointers.size === 1) { const r = [...this.pointers.values()][0]; mode = 'pan'; grab = this.pick(r.x, r.y); this.vel = { lon: 0, lat: 0, head: 0, tilt: 0 }; }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      e.preventDefault(); this.onUser();
      const p = local(e), d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
      this.zoomBy(Math.exp(clamp(d, -240, 240) * (e.ctrlKey ? 0.009 : 0.0021)), p.x, p.y);
    }, { passive: false });
    el.addEventListener('keydown', (e) => {
      const step = (this.kmPerPx * 90) / 111, turn = e.shiftKey, s = Math.sin(this.heading), c = Math.cos(this.heading);
      const mv = (x: number, y: number) => { this.vel.lon += ((x * c + y * s) * step * 4) / Math.max(0.2, Math.cos(this.lat * D2R)); this.vel.lat += (y * c - x * s) * step * 4; };
      const k: Record<string, () => void> = {
        ArrowLeft: () => (turn ? (this.vel.head -= 1.2) : mv(-1, 0)), ArrowRight: () => (turn ? (this.vel.head += 1.2) : mv(1, 0)),
        ArrowUp: () => (turn ? (this.vel.tilt += 1) : mv(0, 1)), ArrowDown: () => (turn ? (this.vel.tilt -= 1) : mv(0, -1)),
        '+': () => this.zoomBy(0.7), '=': () => this.zoomBy(0.7), '-': () => this.zoomBy(1.42),
      };
      if (!k[e.key]) return;
      e.preventDefault(); this.onUser();
      if (this.flight || this.follow) this.stop();
      k[e.key]();
    });
  }
}
export { bearing };
