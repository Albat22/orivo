import type { App } from '../app';
import { distKm } from '../core/geo';
import { L, far, miles } from '../core/lang';
import { $, fill, h, icon, kms, n1, num, svg, unit } from './dom';

/** What is drawn over the map by hand: the measuring line and the pin of a chosen point. Both stay on their places as the view turns. */
export class Ink {
  private art = svg('svg', { id: 'ink', 'aria-hidden': 'true' }); private seen = ''; private bar: HTMLElement | null = null;
  constructor(private app: App) {
    $('#pins').append(this.art);
    app.on((w) => { if (w === 'ruler') this.panel(); if (w === 'ruler' || w === 'sel') this.seen = ''; });
    app.scene.onFrame.push(() => this.draw());
  }
  /** points along the great circle, close enough to look curved */
  private arc(a: [number, number], b: [number, number]): [number, number][] {
    const R = Math.PI / 180, v = ([x, y]: [number, number]) => [Math.cos(y * R) * Math.cos(x * R), Math.cos(y * R) * Math.sin(x * R), Math.sin(y * R)], p = v(a), q = v(b), w = Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])), n = Math.max(1, Math.min(96, Math.ceil(distKm(...a, ...b) / Math.max(0.2, this.app.scene.cam.range / 40))));
    return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = w < 1e-9 ? [1 - t, t] : [Math.sin((1 - t) * w) / Math.sin(w), Math.sin(t * w) / Math.sin(w)], c = [0, 1, 2].map((k) => p[k] * s[0] + q[k] * s[1]); return [Math.atan2(c[1], c[0]) / R, Math.asin(c[2] / Math.hypot(...c)) / R] as [number, number]; });
  }
  private draw() {
    const { app } = this, cam = app.scene.cam, r = app.ruler, s = app.sel?.t === 'spot' ? app.sel : null;
    if (!r && !s) { if (this.seen !== 'none') { this.seen = 'none'; this.art.replaceChildren(); } return; }
    const key = `${cam.lon},${cam.lat},${cam.range},${cam.tilt},${cam.heading},${cam.offset},${cam.w},${cam.h},${app.scene.terrain.tiles},${r?.length}`; if (key === this.seen) return; this.seen = key;
    const at = (p: [number, number]) => { const q = cam.project(p[0], p[1], cam.groundAt(p[0], p[1])); return q[2] < 0 ? null : q; }, out: SVGElement[] = [];
    if (r) {
      let d = ''; const said: SVGElement[] = [];
      for (let i = 1; i < r.length; i++) {
        const a = this.arc(r[i - 1], r[i]); let pen = false;
        for (const p of a) { const q = at(p); d += q ? `${pen ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}` : ''; pen = !!q; }
        const m = r.length > 2 && at(a[a.length >> 1]), e = at(r[i - 1]), f = at(r[i]);
        if (m && e && f && Math.hypot(e[0] - f[0], e[1] - f[1]) > 74) said.push(svg('text', { x: m[0], y: m[1] - 8, 'text-anchor': 'middle' }, dist(distKm(...r[i - 1], ...r[i]))));
      }
      out.push(svg('path', { d, class: 'under' }), svg('path', { d }));
      r.forEach((p, i) => { const q = at(p); if (q) out.push(svg('circle', { cx: q[0], cy: q[1], r: i === r.length - 1 ? 5.500 : 4 })); });
      out.push(...said);
    }
    if (s) { const q = at([s.lon, s.lat]); if (q) out.push(svg('g', { class: s.me ? 'me' : 'spot', transform: `translate(${q[0].toFixed(1)} ${q[1].toFixed(1)})` }, ...(s.me ? [svg('circle', { r: 16, class: 'halo' }), svg('circle', { r: 6.500 })] : [svg('path', { d: 'M0 0C-3-9-10-12-10-20a10 10 0 0 1 20 0c0 8-7 11-10 20z' }), svg('circle', { cy: -20, r: 3.600 })]))); }
    this.art.replaceChildren(...out);
  }
  private panel() {
    const { app } = this, r = app.ruler; document.body.classList.toggle('measuring', !!r);
    if (!r) { this.bar?.remove(); this.bar = null; return; }
    if (!this.bar) { this.bar = h('section', { id: 'ruler', 'aria-live': 'polite', 'aria-label': L('قياس المسافة', 'Measuring') }); document.body.append(this.bar); }
    let km = 0; for (let i = 1; i < r.length; i++) km += distKm(...r[i - 1], ...r[i]);
    const [a, b] = dist(km).split(' '), n = r.length;
    fill(this.bar, h('p', null, h('b', null, a), ` ${b}`, h('small', null, n === 0 ? L('اضغط على الخريطة لتبدأ القياس', 'Touch the map to start measuring') : n === 1 ? L('اضغط النقطة التالية', 'Touch the next point') : L(`${n === 2 ? 'نقطتان' : n < 11 ? `${n} نقاط` : `${num(n)} نقطة`} على سطح الأرض. تابع الضغط لتكمل.`, `${num(n)} points along the ground. Keep touching to go on.`))),
      h('div', null, h('button.x', { 'aria-label': L('احذف آخر نقطة', 'Remove the last point'), title: L('احذف آخر نقطة', 'Remove the last point'), disabled: !n, onclick: () => app.unmark() }, icon('undo')), h('button.x', { 'aria-label': L('ابدأ من جديد', 'Start again'), title: L('ابدأ من جديد', 'Start again'), disabled: !n, onclick: () => app.measure([]) }, icon('trash')), h('button.x', { 'aria-label': L('أنهِ القياس', 'Stop measuring'), title: L('أنهِ القياس', 'Stop measuring'), onclick: () => app.measure(null) }, icon('close'))));
  }
  relang() { if (this.bar) this.panel(); }
}
const dist = (km: number) => (miles ? (km && km < 0.3 ? `${num(Math.round(km * 3280.84))} ${L('قدم', 'ft')}` : `${n1(far(km))} ${unit()}`) : km && km < 1 ? `${num(Math.round(km * 1000))} ${L('م', 'm')}` : km < 100 ? `${n1(km)} ${L('كم', 'km')}` : kms(Math.round(km)));
