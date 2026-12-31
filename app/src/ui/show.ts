import { BARE, FULL, packShow, type App } from '../app';
import { FACC } from '../atlas';
import { L } from '../core/lang';
import { KEYS } from '../ground';
import { ICONS } from '../layers/points';
import { FKIND, kindsOf } from '../store';
import type { ColorBy } from '../style';
import { h, icon, num, svg } from './dom';
import { dome } from './ground';

/** a kind of site by the sign it has on the map */
const sign = (k: string, c = FACC[k]) => svg('svg', { viewBox: '-2 -2 28 28', width: 22, height: 22, 'aria-hidden': 'true', fill: 'none', stroke: c, 'stroke-width': 2.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg('path', { d: ICONS[k] }));

/** What is on the map besides the lines, each with its own switch. It is also the key to the signs. */
export function showGrid(app: App): HTMLElement {
  const s = app.show, kinds = app.kinds, n = app.atlas.facN, on = (v: boolean) => ({ 'aria-pressed': String(v) }), all = { ...FULL, wells: true }, now = packShow({ ...s, kinds, wells: app.wells });
  const more = (i: string, t: string, v: boolean, f: () => void, note = '') => h('button', { ...on(v), onclick: f }, icon(i, 21), h('span', null, t, note && h('small', null, note)), icon(v ? 'eye' : 'off', 16));
  // the tanks and the reservoirs of Iraq are layers of their own, but whoever looks for them looks here
  const held = app.store.holds('IRQ') ? (['tank', 'pool'] as const) : [], has = (t: 'tank' | 'pool') => app.secs.has(KEYS[t]), both = (v: boolean) => { for (const t of held) if (has(t) !== v) app.toggleSec(KEYS[t]); };
  const store = (t: 'tank' | 'pool') => h('button', { ...on(has(t)), onclick: () => app.toggleSec(KEYS[t]) }, t === 'tank' ? sign('tank', '#ff9e26') : dome('both'), h('span', null, t === 'tank' ? L('خزانات النفط', 'Oil tanks') : L('الحقول الأرضية', 'Reservoirs'), app.store.held ? h('small', null, num(app.store.held.list(t).length)) : null), icon(has(t) ? 'eye' : 'off', 16));
  return h('div.show', null,
    h('div.chips', null, h('button', { ...on(now === packShow(all) && held.every(has) && !app.about), onclick: () => { app.freeLines(); app.setShow(all); both(true); } }, L('أظهر الكل', 'Show everything')), h('button', { ...on(now === packShow(BARE) && !held.some(has) && !app.about), onclick: () => { app.freeLines(); app.setShow(BARE); both(false); } }, L('الخطوط فقط', 'Lines only')),
      held.map((t) => h('button', { ...on(app.about === t), onclick: () => app.onlyHeld(app.about === t ? null : t) }, t === 'tank' ? L('الخزانات وأنابيبها فقط', 'Only oil tanks and their pipes') : L('الحقول الأرضية وأنابيبها فقط', 'Only reservoirs and their pipes')))),
    h('div.kinds', { role: 'group', 'aria-label': L('المنشآت', 'Sites') }, held.map(store), FKIND.map((k, i) => h('button', { ...on(kinds[i]), onclick: () => app.toggleKind(i) }, sign(k), h('span', null, kindsOf(i), n[i] ? h('small', null, num(n[i])) : null), icon(kinds[i] ? 'eye' : 'off', 16)))),
    h('div.kinds', { role: 'group', 'aria-label': L('غيرها', 'Other things') },
      more('pipe', L('الأنابيب', 'Pipelines'), s.lines, () => app.setShow({ lines: !s.lines })), more('wells', L('الآبار', 'Wells'), app.wells, () => app.setShow({ wells: !app.wells })), more('word', L('الأسماء', 'Names'), s.names, () => app.setShow({ names: !s.names })), more('edge', L('الحدود', 'Borders'), s.edges, () => app.setShow({ edges: !s.edges }))));
}

export const COLORS: () => [ColorBy, string][] = () => [['sub', L('المادة', 'What it carries')], ['dia', L('القطر', 'Diameter')], ['life', L('الحالة', 'Status')], ['qual', L('دقة المسار', 'Route quality')], ['year', L('سنة التشغيل', 'Year')], ['each', L('لون لكل خط', 'One colour each')]];
export const colorPick = (app: App) => h('label.by', null, L('لوّن الخطوط حسب', 'Colour the lines by'), h('select', { onchange: (e: Event) => app.setColor((e.target as HTMLSelectElement).value as ColorBy) }, COLORS().map(([v, t]) => h('option', { value: v, selected: v === app.look.colorBy }, t))));
