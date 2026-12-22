import type { App } from '../app';
import { L } from '../core/lang';
import { lifeOf } from '../store';
import { LIFEC, SUBC } from '../style';
import { inches, sizeOf } from '../size';
import { rgb, type Card } from './cards';
import { csvOf } from './export';
import { big, fold, h, icon, kms, n1, num, type Kid } from './dom';

/** Every line in one list: by length, diameter, capacity or age, for one country or for the world. */
type Key = 'km' | 'dia' | 'cap' | 'new';
let key: Key = 'km', sub = -1, word = '';   // the list is as it was left when it is opened again
export async function linesPanel(app: App): Promise<Card> {
  const st = app.store, P = st.pipes, reg = st.region, cc = app.country ?? (reg.id === 'irq' ? 'IRQ' : null), ci = cc ? P.cc.indexOf(cc) : -1, m = await st.more(), gem = (i: number) => (P.g[i] ? m.gem[P.g[i][0]] : undefined);
  const dia = (i: number) => { const s = sizeOf(P, i); return s ? s.od[s.od.length - 1] : 0; }, on = (i: number) => st.kmIn(i, cc), km = (i: number) => st.long(i, cc);
  const val: Record<Key, (i: number) => number> = { km, dia, cap: (i) => gem(i)?.boed || (gem(i)?.bcm ?? 0) * 17500, new: (i) => (P.l[i] === '2' ? 0 : P.y[i]) };   // 1 billion m³ a year is about 17,500 barrels of oil equivalent a day
  const tell: Record<Key, (i: number) => Kid> = { km: (i) => kms(km(i)), dia: (i) => { const s = sizeOf(P, i); return s ? L(`${inches(s)} عقدة`, `${inches(s)}″`) : ''; }, cap: (i) => { const g = gem(i); return g?.fuel === 'Gas' || !g?.boed ? (g?.bcm ? L(`${n1(g.bcm)} مليار م³/سنة`, `${n1(g.bcm)} bcm/year`) : '') : L(`${big(g.boed)} ب/ي`, `${big(g.boed)} b/d`); }, new: (i) => P.y[i] || '' };
  const list = h('div.list'), more = h('button.wide', { onclick: () => add() }), sum = h('p.fine', { 'aria-live': 'polite' }); let ids: number[] = [], shown = 0;
  const line = (i: number) => { const l = +P.l[i], rest = [key !== 'km' && kms(km(i)), key !== 'dia' && tell.dia(i), !cc && st.countries(i).slice(0, 3).map((c) => st.land(c)).join(L('، ', ', '))].filter(Boolean) as string[]; return h('button', { onclick: () => app.select({ t: 'pipe', i }) }, h('i', { style: { '--c': rgb(SUBC[+P.s[i]]) } }), h('span', null, h('bdi', null, st.name(i)), h('small', null, l > 0 && [h('span', { style: { color: rgb(LIFEC[l]) } }, lifeOf(l)), rest.length > 0 && ' · '], rest.join(' · '))), h('em', null, tell[key](i))); };
  const add = () => { list.append(...ids.slice(shown, (shown += 40)).map(line)); more.hidden = shown >= ids.length; more.textContent = L(`أظهر ${num(Math.min(40, ids.length - shown))} أخرى`, `Show ${num(Math.min(40, ids.length - shown))} more`); };
  const draw = () => {
    const f = fold(word), v = val[key]; ids = [];
    for (let i = 0; i < P.km.length; i++) if (st.has(i) && (ci < 0 || P.c[i].includes(ci)) && (sub < 0 || +P.s[i] === sub) && v(i) > 0 && (!f || fold(`${P.n[i] ?? ''} ${P.e[i] ?? ''}`).includes(f))) ids.push(i);
    ids.sort((a, b) => v(b) - v(a) || km(b) - km(a)); shown = 0; list.replaceChildren(); add();
    sum.textContent = ids.length ? L(`${num(ids.length)} خط ومقطع، مجموعها على الخريطة ${kms(ids.reduce((s, i) => s + on(i), 0))}${key === 'km' ? '' : key === 'dia' ? '، وهي المعلنة القطر فقط' : key === 'cap' ? '، وهي المعلنة السعة فقط' : '، وهي المعروفة السنة فقط'}.`, `${num(ids.length)} lines and parts, ${kms(ids.reduce((s, i) => s + on(i), 0))} on the map${key === 'km' ? '' : key === 'dia' ? '; only those whose diameter is published' : key === 'cap' ? '; only those whose capacity is published' : '; only those whose year is known'}.`) : L('لا يوجد خط بهذا الاسم هنا.', 'No line by that name here.');
  };
  const pick = <T,>(name: string, o: [T, string][], is: () => T, set: (v: T) => void) => { const g = h('div.chips', { role: 'group', 'aria-label': name }, o.map(([v, t]) => h('button', { 'aria-pressed': String(v === is()), onclick: (e: Event) => { set(v); for (const b of g.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw(); } }, t))); return g; };
  const q = h('input', { type: 'search', class: 'field', value: word, placeholder: L('ابحث باسم الخط', 'Find a line by name'), 'aria-label': L('ابحث باسم الخط', 'Find a line by name') }); q.addEventListener('input', () => { word = q.value; draw(); });
  draw();
  return {
    kind: L('قائمة الخطوط', 'List of lines'), title: cc ? L(`خطوط ${st.land(cc)}`, `Lines in ${st.land(cc)}`) : reg.cc.size ? L(`خطوط ${reg.ar}`, `Lines in ${reg.of}`) : L('كل خطوط العالم', 'Every line in the world'),
    acts: [(cc || reg.cc.size > 0) && h('button', { onclick: () => { app.setCountry(null); app.setRegion('all', false).then((ok) => ok && app.open('lines')); } }, icon('net', 18), L('كل العالم', 'The whole world')), cc !== 'IRQ' && h('button', { onclick: () => { if (st.holds('IRQ')) { app.setCountry('IRQ'); app.emit('panel'); } else app.setRegion('irq').then((ok) => ok && app.open('lines')); } }, icon('iraq', 18), L('العراق فقط', 'Iraq only')), h('button', { onclick: () => csvOf(app, ids, cc) }, icon('down', 18), L('جدول Excel', 'Spreadsheet'))],
    body: [q, pick(L('الترتيب', 'Order'), [['km', L('الأطول', 'Longest')], ['dia', L('الأعرض', 'Widest')], ['cap', L('الأكثر ضخًا', 'Largest capacity')], ['new', L('الأحدث', 'Newest')]] as [Key, string][], () => key, (v) => (key = v)), pick(L('المادة', 'What it carries'), [[-1, L('الكل', 'All')], [0, L('نفط', 'Oil')], [1, L('غاز', 'Gas')], [2, L('مكثفات', 'Condensate')]], () => sub, (v) => (sub = v)), sum, list, more],
  };
}
