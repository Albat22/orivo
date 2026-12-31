import type { App } from '../app';
import { clamp, distKm, lerp } from '../core/geo';
import { L, far, U } from '../core/lang';
import { inOut } from '../globe/camera';
import { $, h, num, svg } from './dom';

/** The way in. While the data loads the name, in Latin letters in both languages, is laid like a pipeline, as far as the download has come. Then oil runs through it,
 *  leaves by its last letter and lands in Basra; the network lights up from there while the kilometres are counted, a night passes, and the view comes down. */
const BASRA: [number, number] = [47.8, 30.4];
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1), soft = (k: number) => k * k * (3 - 2 * k);
interface Pen { plan: SVGPathElement; pipe: SVGPathElement; oil: SVGPathElement; len: number; at: number }

export class Intro {
  private el = $('#intro'); private word: SVGSVGElement; private pens: Pen[] = []; private dots: { c: SVGElement; r: number; at: number }[] = [];
  private head: SVGElement; private total = 0; private goal = 0.04; private laid = 0; private pace = 0; private last = 0; private done = () => {};
  /** the whole name is laid; that takes at least a moment, however fast the download was */
  ready = new Promise<void>((r) => (this.done = r));

  constructor() {
    const w = (this.word = $<HTMLElement>('#intro .w') as unknown as SVGSVGElement), plan = [...w.querySelectorAll('path')], wide = w.dataset.w!;
    const clip = svg('clipPath', { id: 'in-word' }, svg('use', { href: '#w-en' })), pipe = svg('g', { class: 'pipe', 'stroke-width': wide }), oil = svg('g', { class: 'oil', 'stroke-width': wide });
    const draw = svg('g', { 'clip-path': 'url(#in-word)' }, pipe, oil), glow = svg('radialGradient', { id: 'spark-glow' }, svg('stop', { offset: 0, 'stop-color': '#fff3d6' }), svg('stop', { offset: 0.16, 'stop-color': '#ffb64d', 'stop-opacity': 0.9 }), svg('stop', { offset: 0.45, 'stop-color': '#ff8a1e', 'stop-opacity': 0.28 }), svg('stop', { offset: 1, 'stop-color': '#ff7a10', 'stop-opacity': 0 }));
    for (const p of plan) { const d = p.getAttribute('d')!, a = svg('path', { d }) as SVGPathElement, b = svg('path', { d }) as SVGPathElement, len = p.getTotalLength(); pipe.append(a); oil.append(b); this.pens.push({ plan: p, pipe: a, oil: b, len, at: this.total }); this.total += len; }
    // the dot of the i comes as the pen passes under it
    const near = [this.pens[2].at + 60];
    w.dataset.dots!.split(' ').forEach((s, i) => { const [cx, cy, r] = s.split(',').map(Number), c = svg('circle', { cx, cy, r: 0, class: 'dot' }); draw.append(c); this.dots.push({ c, r: r + 6, at: near[i] }); });
    this.head = svg('circle', { r: 260, fill: 'url(#spark-glow)', class: 'head' });
    w.append(svg('defs', {}, clip, glow), draw, this.head);
    this.run(0); this.lay(); requestAnimationFrame(this.tick);
  }
  /** how much of the download is in, from 0 to 1 */
  progress(v: number) { this.goal = Math.max(this.goal, Math.min(1, v)); }
  fail(t: string) { $('#note').replaceChildren(h('span', null, t), h('button', { onclick: () => location.reload() }, L('أعد المحاولة', 'Try again'))); this.el.classList.add('failed'); this.goal = this.laid; }

  private tick = (now: number) => {
    if (this.laid >= 1 || !this.el.isConnected) return;
    const dt = Math.min(0.05, (now - (this.last || now)) / 1000); this.last = now;
    // the download comes in jumps: the pen picks up speed and slows down, but never lurches
    this.pace += (clamp((this.goal - this.laid) * 5, 0.05, 0.7) - this.pace) * (1 - Math.exp(-dt * 7));
    this.laid = Math.min(this.goal, this.laid + dt * this.pace);
    if (this.goal >= 1 && this.laid > 0.998) this.laid = 1;
    this.lay(now); if (this.laid >= 1) return this.done(); requestAnimationFrame(this.tick);
  };
  private lay(now = 0) {
    const s = this.laid * this.total; let at: Pen = this.pens[0];
    for (const p of this.pens) { const k = clamp(s - p.at, 0, p.len); p.pipe.style.strokeDasharray = `${k} ${p.len + 500}`; p.pipe.style.visibility = k ? '' : 'hidden'; if (k === p.len) p.plan.style.visibility = 'hidden'; if (s >= p.at) at = p; }
    for (const d of this.dots) { const k = seg(s, d.at, d.at + 420), b = k - 1; d.c.setAttribute('r', String(k && d.r * Math.max(0, 1 + 2.7 * b * b * b + 1.7 * b * b))); }
    const q = at.pipe.getPointAtLength(clamp(s - at.at, 0, at.len)); this.head.setAttribute('transform', `translate(${q.x} ${q.y}) scale(${this.laid >= 1 ? 0 : 0.86 + 0.14 * Math.sin(now / 130)})`);
  }
  /** a stretch of oil on its way through the name; `f` is its front as a part of the whole length */
  private run(f: number) { const long = this.total * 0.34, s = f * (this.total + long); for (const p of this.pens) { const a = clamp(s - long - p.at, 0, p.len), b = clamp(s - p.at, 0, p.len); p.oil.style.strokeDasharray = `0 ${a} ${b - a} ${p.len + 500}`; p.oil.style.visibility = b > a ? 'visible' : 'hidden'; } }

  /** a link or a reload goes straight to its place: only the name travels to the top of the page */
  short(enter: () => void, still: boolean) {
    const { el } = this; el.classList.add('open'); enter();
    if (still) { document.body.classList.add('named'); el.classList.add('gone'); setTimeout(() => el.remove(), 300); return; }
    const go = this.travel(); let t = 0, last = 0;
    const step = (now: number) => { t += Math.min(0.1, (now - (last || now)) / 1000); last = now; go(inOut(seg(t, 0.05, 0.75))); for (const e of el.querySelectorAll<HTMLElement>('.sub')) e.style.opacity = '0'; if (t < 0.78) requestAnimationFrame(step); else this.leave(); };
    requestAnimationFrame(step);
  }
  /** moves the name from the middle of the screen to its place at the top of the page */
  private travel() {
    const a = this.word.getBoundingClientRect(), b = $('.brand svg').getBoundingClientRect(), s = this.word.style; s.transformOrigin = '0 0';
    return (k: number) => { s.transform = `translate(${(b.left - a.left) * k}px,${(b.top - a.top) * k}px) scale(${lerp(1, b.width / a.width, k)})`; };
  }
  private leave() { document.body.classList.add('named'); this.el.remove(); }

  async play(app: App, enter: () => void): Promise<void> {
    const { scene, atlas } = app, cam = scene.cam, small = app.phone() ? 1.35 : 1, P = app.store.pipes, { el } = this;
    // Basra stands on the side where the name ends
    cam.set({ lon: 20, lat: 12, range: 17500 * small, tilt: 0, heading: 0 }); scene.setHour(2.4, true); scene.labels.opacity = 0; atlas.revealFrom(...BASRA, 0);
    const road = cam.route(app.homeView), art = svg('svg', { id: 'spark' }), count = h('p', { id: 'count' }, h('b', null, '0'), ` ${app.store.region.id === 'irq' ? U('كم من أنابيب النفط والغاز في العراق', 'km of oil and gas pipelines in Iraq') : U('كم من خطوط النفط والغاز', 'km of oil and gas lines')}`), said = count.firstChild as HTMLElement;
    el.append(art, count, h('small.skip', null, app.phone() ? L('المس الشاشة للتخطي', 'Tap to skip') : L('اضغط أي مكان للتخطي', 'Click anywhere to skip')));
    // kilometres of the lines on show whose middle lies within each 100 km of Basra
    // Iraq alone is lit within a thousand kilometres, the world within twenty thousand
    const wide = app.store.region.id === 'irq' ? 11 : 200, step0 = wide === 11 ? 10 : 100, sum = new Float64Array(202); P.km.forEach((_, i) => { if (!app.look.life[+P.l[i]]) return; const v = app.store.inside(i, null); const b = P.bb[i]; sum[Math.min(200, Math.ceil(distKm(...BASRA, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2) / step0))] += v; }); for (let i = 1; i < 202; i++) sum[i] += sum[i - 1];
    const km = (r: number) => { const x = clamp(r / step0, 0, 200), i = Math.floor(x); return lerp(sum[i], sum[i + 1], x - i); };
    let t = 0, last = 0, from: DOMPoint | null = null, go: ((k: number) => void) | null = null, inside = false, over = false;
    cam.follow = () => {}; await this.rehearse(app, road.at);
    // the sharpness of the moving ground is held a little lower on the way, for the sake of an even motion; the picture at rest is as sharp as ever
    const sharp = scene.quality; scene.quality = Math.min(sharp, 0.8); let beat = 1 / 60;
    scene.start(); el.classList.add('open');
    return new Promise((end) => {
      const finish = (cut: boolean) => {
        if (over) return; over = true;
        scene.onFrame.splice(scene.onFrame.indexOf(step), 1); removeEventListener('keydown', skip); cam.follow = null; cam.onUser = () => {}; scene.quality = Math.max(scene.quality, sharp);
        atlas.revealFrom(0, 90, 1e9); scene.labels.opacity = 1; scene.setHour(16.6, !cut); if (!inside) enter();
        document.body.classList.add('named'); el.classList.add('gone'); setTimeout(() => el.remove(), 500);
        if (cut) cam.flyTo(road.goal, { dur: 1.3 }); end();
      };
      const skip = () => finish(true);
      const step = (_: number, now: number) => {
        // its own clock: a slow device shows fewer pictures of it, not a longer one
        // a late frame is spread over the next few, so that it does not show as a jump; no time is lost by it
        beat += (Math.min(0.25, (now - (last || now - 16)) / 1000) - beat) * 0.18; t += beat; last = now;
        this.run(seg(t, 0.05, 0.75)); if (t > 0.9) this.word.classList.add('clean');
        // the name leaves for the top of the page as soon as the oil is out of it
        if (t >= 0.62 && !go) { const e = this.pens[this.pens.length - 1]; from = e.pipe.getPointAtLength(e.len).matrixTransform((this.word as SVGGraphicsElement).getScreenCTM()!); go = this.travel(); }
        if (go) go(inOut(seg(t, 0.7, 1.7)));
        road.at(inOut(seg(t, 0.75, 5.3)));
        scene.setHour(lerp(2.4, 16.6, soft(seg(t, 1.9, 5.2))), true);
        const x = seg(t, 1.12, 3.9), r = wide * 100 * Math.pow(x, wide === 11 ? 1.3 : 2.5) + 420 * x; atlas.revealFrom(...BASRA, r, lerp(wide === 11 ? 160 : 620, 90, x));
        said.textContent = num(Math.round(far(km(r)))); count.style.opacity = String(seg(t, 1.12, 1.5) * (1 - seg(t, 4.1, 4.5)));
        scene.labels.opacity = seg(t, 4.2, 5.2); this.comet(art, from, cam.project(BASRA[0], BASRA[1]), t);
        if (t > 4.15 && !inside) { inside = true; el.classList.add('late'); enter(); }
        if (t >= 5.3) finish(false);
      };
      scene.onFrame.push(step); addEventListener('keydown', skip); cam.onUser = skip;
    });
  }
  /** flies the way once behind the closed curtain, so that the graphics card has met every shader, line, name and picture before anyone is looking */
  private async rehearse(app: App, at: (k: number) => void) {
    const { scene, atlas } = app, next = () => new Promise<number>((r) => { const late = setTimeout(() => r(performance.now()), 120); requestAnimationFrame((t) => { clearTimeout(late); r(t); }); });
    atlas.revealFrom(...BASRA, 1e9); scene.labels.opacity = 1;
    // the menus too are laid out and painted once
    const b = document.body.classList; b.add('rehearsing'); b.remove('booting');
    for (const k of [1, 0.85, 0.7, 0.5, 0.25, 0]) { at(k); scene.setHour(k ? 12 : 2.4, true); scene.frame(0.016, await next()); }
    atlas.revealFrom(...BASRA, 0); scene.labels.opacity = 0; b.add('booting'); scene.frame(0.016, await next()); b.remove('rehearsing');
  }
  /** the drop that carries the light from the name to Basra, and where it lands */
  private comet(art: SVGElement, a: DOMPoint | null, b: [number, number, number], t: number) {
    const all: Element[] = [], x = seg(t, 0.64, 1.12), hit = seg(t, 1.12, 2.1);
    if (a && x < 1) {
      const dx = b[0] - a.x, dy = b[1] - a.y, cx = a.x + dx * 0.35, cy = a.y + dy * 0.35 + Math.max(50, Math.hypot(dx, dy) * 0.34), e = x * x * (1.6 - 0.6 * x);
      for (let i = 15; i >= 0; i--) { const k = e - i * 0.03; if (k < 0) continue; const m = 1 - k; all.push(svg('circle', { cx: m * m * a.x + 2 * m * k * cx + k * k * b[0], cy: m * m * a.y + 2 * m * k * cy + k * k * b[1], r: 5.5 * (1 - i / 18), fill: i ? '#ffa63a' : '#fff3d6', 'fill-opacity': Math.pow(1 - i / 16, 1.7) })); }
    }
    if (hit > 0 && hit < 1 && b[2] > 0) for (const d of [0, 0.22]) { const k = clamp((hit - d) / (1 - d), 0, 1); if (k) all.push(svg('circle', { cx: b[0], cy: b[1], r: 4 + 74 * (1 - Math.pow(1 - k, 3)), fill: 'none', stroke: '#ffb64d', 'stroke-width': 2.4 * (1 - k) + 0.3, 'stroke-opacity': 1 - k })); }
    art.replaceChildren(...all);
  }
}
