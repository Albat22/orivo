import { BARE, FULL, START, packShow, type App } from '../app';
import { FACC } from '../atlas';
import { L } from '../core/lang';
import { ICONS } from '../layers/points';
import { FKIND, kindsOf } from '../store';
import type { ColorBy } from '../style';
import { h, icon, num, svg } from './dom';

/** a kind of site by the sign it has on the map */
const sign = (k: string) => svg('svg', { viewBox: '-2 -2 28 28', width: 22, height: 22, 'aria-hidden': 'true', fill: 'none', stroke: FACC[k], 'stroke-width': 2.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg('path', { d: ICONS[k] }));

/** What is on the map besides the lines, each with its own switch. It is also the key to the signs. */
export function showGrid(app: App): HTMLElement {
  const s = app.show, kinds = app.kinds, n = app.atlas.facN, on = (v: boolean) => ({ 'aria-pressed': String(v) }), all = { ...FULL, wells: true }, now = packShow({ ...s, kinds, wells: app.wells });
  const more = (i: string, t: string, v: boolean, f: () => void, note = '') => h('button', { ...on(v), onclick: f }, icon(i, 21), h('span', null, t, note && h('small', null, note)), icon(v ? 'eye' : 'off', 16));
  return h('div.show', null,
    h('div.chips', null, h('button', { ...on(now === packShow(all)), onclick: () => app.setShow(all) }, L('أظهر الكل', 'Show everything')), h('button', { ...on(now === packShow(BARE)), onclick: () => app.setShow(BARE) }, L('الخطوط فقط', 'Lines only')), h('button', { ...on(now === packShow(START)), onclick: () => app.setShow(START) }, L('الآبار فقط', 'Wells only'))),
    h('div.kinds', { role: 'group', 'aria-label': L('المنشآت', 'Sites') }, FKIND.map((k, i) => h('button', { ...on(kinds[i]), onclick: () => app.toggleKind(i) }, sign(k), h('span', null, kindsOf(i), n[i] ? h('small', null, num(n[i])) : null), icon(kinds[i] ? 'eye' : 'off', 16)))),
    h('div.kinds', { role: 'group', 'aria-label': L('غيرها', 'Other things') },
      more('pipe', L('الأنابيب', 'Pipelines'), s.lines, () => app.setShow({ lines: !s.lines })), more('wells', L('الآبار', 'Wells'), app.wells, () => app.setShow({ wells: !app.wells })), more('word', L('الأسماء', 'Names'), s.names, () => app.setShow({ names: !s.names })), more('edge', L('الحدود', 'Borders'), s.edges, () => app.setShow({ edges: !s.edges }))));
}

export const COLORS: () => [ColorBy, string][] = () => [['sub', L('المادة', 'What it carries')], ['dia', L('القطر', 'Diameter')], ['life', L('الحالة', 'Status')], ['qual', L('دقة المسار', 'Route quality')], ['year', L('سنة التشغيل', 'Year')], ['each', L('لون لكل خط', 'One colour each')]];
export const colorPick = (app: App) => h('label.by', null, L('لوّن الخطوط حسب', 'Colour the lines by'), h('select', { onchange: (e: Event) => app.setColor((e.target as HTMLSelectElement).value as ColorBy) }, COLORS().map(([v, t]) => h('option', { value: v, selected: v === app.look.colorBy }, t))));
