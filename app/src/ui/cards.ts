import { groundCard, heldBy } from './ground';
import { regionOf } from '../regions';
import type { App } from '../app';
import { FACC, spot, walk, type Sel } from '../atlas';
import { L, lang, nm, nm2, tr, far, U } from '../core/lang';
import { FKIND, kindOf, lifeOf, qualOf, subOf, type Company, type Gem, type IraqItem, type Srcs } from '../store';
import { SECTIONS } from '../sections';
import { LIFEC, SUBC, visible, type RGB } from '../style';
import { guess, inches, mms, sizeOf } from '../size';
import { crewOf, firmOf, madeOf, toWork } from './work';
import { TABS, type Firm } from '../work';
import { csvOf, drawingOf, routeOf } from './export';
import { sizeCard, stats } from './size';
import { big, fig, bpd, copy, h, icon, kms, link, ltr, n1, num, pct, rich, svg, type Kid } from './dom';

export interface Card { kind: Kid; color?: string; title: string; /** the name in the other language */ en?: string; body: Kid[]; acts?: Kid[]; mount?: (el: HTMLElement) => void }
export const rgb = (c: RGB) => `rgb(${c.join(',')})`;
const row = (k: string, ...v: Kid[]): Kid => (v.every((x) => x === null || x === undefined || x === '' || x === false) ? null : [h('dt', null, k), h('dd', null, v)]);
const small = (...k: Kid[]) => h('small', null, k);
const own1 = (s?: string) => s && h('bdi', null, s);
/** things in a row, with the comma of the language */
export const commas = (a: Kid[]): Kid[] => a.flatMap((x, i) => (i ? [L('، ', ', '), x] : [x]));
const under = { 'text-decoration': 'underline', 'text-underline-offset': '3px' };
const osm = (o?: string) => { if (!o) return null; const t = o.replace(/^w\//, 'way/').replace(/^n\//, 'node/').replace(/^r\//, 'relation/'); return link('OpenStreetMap', 'https://www.openstreetmap.org/' + t); };
const srcs = (...k: Kid[]) => { const a = k.flat(9).filter(Boolean) as Kid[]; return a.length ? h('div.srcs', null, L('المصادر: ', 'Sources: '), commas(a)) : null; };
export const refs = (keys: string[], S: Srcs) => keys.map((k) => { if (!S[k]) return null; const t = tr(S[k][0]), a = link(t.split(' — ')[0].replace(/ \(.*\)$/, ''), S[k][1]); a.title = t; return a; }).filter((a, i, l) => a && l.findIndex((b) => b?.title === a.title) === i);
const GST: Record<string, [string, string]> = { operating: ['عامل', 'Operating'], construction: ['قيد الإنشاء', 'Under construction'], proposed: ['مقترح', 'Proposed'], 'in-development': ['قيد التطوير', 'In development'], discovered: ['مكتشف غير مطوّر', 'Discovered, not developed'], shelved: ['مؤجل', 'Shelved'], cancelled: ['ملغى', 'Cancelled'], retired: ['خارج الخدمة', 'Retired'], mothballed: ['متوقف', 'Idle'], idle: ['متوقف', 'Idle'], idled: ['متوقف', 'Idle'], decommissioning: ['قيد التفكيك', 'Being dismantled'], abandoned: ['مهجور', 'Abandoned'] };
const gst = (s?: string) => (s && GST[s] ? L(...GST[s]) : '');
const own = (s?: string) => (s && !/^unknown/i.test(s) ? s.split(';').map((x) => x.replace(/\[unknown ?%\]/i, '')).filter((x) => !/^\s*unknown\s*$/i.test(x)).map((x) => { const m = x.trim().match(/^(.*?)\s*\[([\d.]+)\.?%\]$/); return m ? h('div', null, h('bdi', null, m[1]), +m[2] < 99.95 ? ` ${pct(n1(+m[2]))}` : '') : h('div', null, h('bdi', null, x.trim())); }) : null);
export const capOf = (g: Gem): [Kid, string] | null => (g.fuel === 'Gas' || !g.boed ? (g.bcm ? [n1(g.bcm), L('السعة، مليار م³/سنة', 'billion m³/year capacity')] : g.cap ? [ltr(g.cap), L('السعة', 'capacity')] : null) : [fig(big(g.boed)), L('السعة، برميل/يوم', 'barrels/day capacity')]);
export const latlon = (lon: number, lat: number, n = 4) => `${lat.toFixed(n)}, ${lon.toFixed(n)}`;
/** coordinates that a touch copies */
const place = (lon: number, lat: number, n = 4) => copy(latlon(lon, lat, n));

export async function cardFor(app: App, s: Sel): Promise<Card> {
  const st = app.store;
  switch (s.t) {
    case 'pipe': return pipe(app, s.i);
    case 'fac': return facility(app, s.i);
    case 'country': return country(app, s.id);
    case 'company': return company(app, s.id);
    case 'iraq': return iraqItem(app, st.content.iraq.items.find((c) => c.id === s.id)!);
    case 'spot': return here(app, s);
    case 'flare': {
      const f = await st.loadFlares(), n = f.more.names[f.name[s.i]], ar = f.more.ar[f.name[s.i]], v = f.more ? Array.from({ length: 11 }, (_, y) => f.v[y * f.n + s.i]) : [], cc = f.more.cc[f.c[s.i]], y = app.flareYear, op = f.more.ops[f.op[s.i]];
      return {
        kind: [L('مشعل غاز · ', 'Gas flare · '), st.land(cc)], color: '#ff8a2a', title: L(ar || n, n || ar) || L('مشعل بلا اسم', 'Unnamed flare'), en: ar && n ? L(n, ar) : undefined,
        body: [
          h('div.lead', null, h('div', null, h('b', null, n1(v[y])), L(`مليون م³ أُحرقت في ${2015 + y}`, `million m³ burned in ${2015 + y}`)), h('div', null, h('b', null, fig(big(v.reduce((a, b) => a + b, 0) * 1e6))), L('م³ منذ 2015', 'm³ since 2015'))),
          h('div.mini', null, yearBars(v, y, (i) => app.setFlareYear(i))),
          h('dl', null, row(L('المشغّل', 'Operator'), own1(op)), row(L('الموقع', 'Location'), place(f.xy[s.i * 2], f.xy[s.i * 2 + 1]))),
          h('p.fine', null, L('تقدير سنوي من رصد الأقمار الصناعية للحرارة ليلًا، وليس قياسًا من المنشأة نفسها.', 'A yearly estimate from the heat satellites see at night, not a measurement by the site itself.')), srcs(link(f.more.src, 'https://www.worldbank.org/en/programs/gasflaringreduction')),
        ],
      };
    }
    case 'prod': {
      const p = await st.prod(), [lon, lat, o, g, u] = p.f[s.i], n = u[0];
      return {
        kind: [L('حقل منتج · ', 'Producing field · '), st.land(n[2])], color: o >= g ? rgb(SUBC[0]) : rgb(SUBC[1]), title: L(n[1] || n[0], n[0] || n[1]), en: n[1] ? L(n[0], n[1]) : undefined,
        body: [
          h('div.lead', null, o > 0 && h('div', null, h('b', null, fig(big(o))), L('برميل نفط/يوم', 'barrels of oil/day')), g > 0 && h('div', null, h('b', null, fig(big(g))), L('مكافئ برميل غاز/يوم', 'barrels of gas equivalent/day'))),
          h('h3', null, u.length > 1 ? L(`${u.length} وحدات إنتاج`, `${u.length} production units`) : L('المصدر والسنة', 'Source and year')),
          h('div.list', null, u.map((x) => h('div.row', null, h('i', { style: { '--c': x[5] > 0 ? rgb(SUBC[0]) : rgb(SUBC[1]) } }), h('span', null, link(L(x[1] || x[0], x[0] || x[1]), x[10]), small([x[4] && h('bdi', null, x[4]), gst(x[3])].filter(Boolean).flatMap((v, i) => (i ? [' · ', v] : [v])))), h('em', null, [x[5] > 0 && `${bpd(x[5])} (${x[6]})`, x[7] > 0 && `${big(x[7] * 1e6)} ${L('م³/سنة', 'm³/year')} (${x[8]})`].filter(Boolean).join(L('، ', ', ')))))),
          srcs(p.src), h('dl', null, row(L('الموقع', 'Location'), place(lon, lat))),
        ],
      };
    }
    case 'dest': {
      const e = st.content.exports, d = e.dest[s.i];
      return { kind: L(`وجهة لنفط البصرة · ${e.year}`, `Where Basra oil went · ${e.year}`), color: rgb(SUBC[0]), title: nm(d), body: [
        h('div.lead', null, h('div', null, h('b', null, fig(big(d.bpd))), L('برميل/يوم', 'barrels/day')), h('div', null, h('b', null, pct(n1((d.bpd / e.total.bpd) * 100))), L('من صادرات البلد', 'of the country’s exports'))),
        h('dl', null, row(L('الميناء الرمزي', 'Port shown'), tr(d.hub)), row(L('طبيعة الرقم', 'About the figure'), tr(d.how))), h('p.fine', null, L('القوس يصل بين ميناءين رمزيين، وليس مسار ناقلة حقيقيًا.', 'The arc joins two symbolic ports; it is not the route of a real tanker.')), srcs(link(tr(d.src), d.url))] };
    }
    case 'tank': case 'pool': return groundCard(app, await st.ground(), s.t, s.id);
    case 'sec': return section(app, s.key, s.i);
  }
}

export function yearBars(v: number[], on: number, pick?: (i: number) => void, first = 2015) {
  const m = Math.max(...v, 0.001);
  return h('div.bars', { role: 'group', 'aria-label': L('القيمة حسب السنة', 'Value by year') }, v.map((x, i) => h('button', { 'aria-pressed': String(i === on), title: `${first + i}: ${n1(x)}`, onclick: () => pick?.(i) }, h('i', { style: { height: `${Math.max(2, (x / m) * 100)}%` } }), String(first + i).slice(2))));
}

async function pipe(app: App, i: number): Promise<Card> {
  const st = app.store, P = st.pipes, [m, , W, H] = await Promise.all([st.more(), st.loadFac(), st.work().catch(() => null), st.ground().catch(() => null)]), gi = P.g[i]?.[0], g = gi !== undefined ? m.gem[gi] : undefined, t = m.t[i] ?? {}, cs = st.countries(i), S = st.content.own;
  const life = +P.l[i], c = rgb(SUBC[+P.s[i]]), size = sizeOf(P, i), near = size ? null : guess(g, P.s[i] === '1');
  // who runs it: a sourced rule, then the tag, then a cautious inference from the connected lines
  const rule = g && S.rules.find((r: any) => r.pids.includes(g.pid)), part = rule?.TUR ? (cs.length === 1 && cs[0] === 'TUR' ? rule.TUR : rule.other) : rule;
  // the lines of Iraq have more to tell: who made, laid, runs, maintains and inspected them
  const inch = size && ([size.od[0] / 25.4, size.od[size.od.length - 1] / 25.4] as [number, number]), crew = W && crewOf(app, W, i, { gem: g?.pid, wiki: g?.wiki, way: m.w[i]?.[0], inch });
  const op: Kid = crew ? null : part ? [part.ops.map((o: any) => h('div', null, nm(o), nm2(o) && small(h('bdi', null, nm2(o))))), part.differ && small(L('المصادر تختلف.', 'The sources differ.')), part.note && small(tr(part.note))] : t.operator ? h('bdi', null, t.operator) : m.co[i] ? [h('bdi', null, m.co[i][0]), small(L('استنتاج من الخطوط المتصلة به، لا تذكره المصادر صراحة.', 'Inferred from the lines connected to it; no source says so outright.'))] : null;
  const w = walk(st.paths(i)), ends: Kid[] = [];
  if (w.p.length) for (const [k, q] of [[L('يبدأ قرب', 'Starts near'), w.p[0]], [L('ينتهي قرب', 'Ends near'), w.p[w.p.length - 1]]] as const) { const n = st.nearestFac(q[0], q[1], 3); if (n) ends.push(row(k, h('button', { style: under, onclick: () => app.select({ t: 'fac', i: n.i }) }, st.site(n.i) || kindOf(+st.fac!.k[n.i])), ` (${kms(+n1(n.d))})`)); }
  const y = P.y[i] || (g?.y ? parseInt(g.y) : 0), cap = g && capOf(g);
  return {
    kind: [subOf(P.s[i]), ' · ', lifeOf(life)], color: c, title: st.name(i), en: st.alt(i),
    acts: [w.km > 3 && h('button.main', { onclick: () => app.fly(i) }, icon('fly', 18), L('حلّق فوق الخط', 'Fly along it'))],
    body: [
      h('div.lead', { id: 'size' }, stats(st.long(i), size), cap ? h('div', null, h('b', null, cap[0]), cap[1]) : null, y ? h('div', null, h('b', null, y), life === 0 ? L('سنة التشغيل', 'in service since') : L('السنة المعلنة', 'announced year')) : null),
      sizeCard(st.long(i), size, near, c, P.s[i] === '1', life === 0 && P.s[i] === '0' && g?.boed ? g.boed : 0),
      w.km > 3 && h('div.profile', { id: 'profile' }),
      heldBy(app, H, H?.ofLine(i) ?? []), crew, crew && h('h3', null, L('بيانات الخط', 'About the line')),
      h('dl', null,
        row(L('البلد', 'Country'), cs.map((a, k) => h('div', null, st.land(a), cs.length > 1 && P.ck[i] ? ` ${kms(P.ck[i][k])}` : ''))),
        row(L('من', 'From'), own1(g?.from)), row(L('إلى', 'To'), own1(g?.to)), ...ends,
        row(L('المشغّل', 'Operator'), op), row(L('المالك', 'Owner'), own(g?.own) ?? own1(t.owner), rule?.TUR && !cs.includes('TUR') && small(L('مالك القسم التركي. GEM لا تذكر مالك القسم العراقي.', 'The owner of the Turkish part. GEM does not name the owner of the Iraqi part.'))), row(L('الشركة الأم', 'Parent company'), g?.par && g.par !== g.own && own(g.par)),
        row(L('القطر', 'Diameter'), size ? [L(`${inches(size)} عقدة`, `${inches(size)} inches`), ` (${mms(size)} ${L('مم', 'mm')})`] : L('غير معلن', 'Not disclosed')),
        P.len[i] ? row(L('المرسوم على الخريطة', 'As drawn on the map'), kms(P.km[i]), small(L('المصدر ينشر الطول ولا ينشر المسار.', 'The source publishes the length but not the route.'))) : row(L('طول الخط كله (معلن)', 'The whole line, as published'), g?.len && Math.abs(g.len - P.km[i]) > Math.max(5, P.km[i] * 0.03) && kms(g.len)),
        !crew && row(L('طريقة الصنع', 'How it was made'), madeOf(inch)), row(L('مصدر المادة', 'Filled from'), own1(g?.fsrc)), row(L('الكلفة', 'Cost'), g?.cost && L(`${big(+g.cost)} دولار`, `$${big(+g.cost)}`)), row(L('توقف', 'Stopped'), g?.stop),
        row(L('دقة المسار', 'Route'), qualOf(P.q[i]), P.q[i] === '2' && small(L('رُسم بين طرفيه لأن المصدر لا ينشر المسار الفعلي.', 'Drawn between its two ends, as the source does not publish the real route.'))),
        row(L('الموقع', 'Setting'), P.off[i] === '1' ? L('بحري', 'Offshore') : null), row(L('اسم آخر', 'Also called'), own1(g?.alt)), row(L('الضغط', 'Pressure'), t.pressure && ltr(t.pressure))),
      t['substance:inferred'] && h('p.note', null, L('نوع المادة مستنتج من الخطوط المجاورة، وليس مذكورًا في OpenStreetMap.', 'What it carries is inferred from the lines around it; OpenStreetMap does not say.')),
      P.g[i]?.length > 1 && [h('h3', null, L('مقاطع أخرى بنفس المسار', 'Other parts on the same route')), h('div.list', null, P.g[i].slice(1, 8).map((k) => h('div.row', null, h('i', { style: { '--c': c } }), h('span', null, link(m.gem[k].n + (m.gem[k].sg ? ` — ${m.gem[k].sg}` : ''), m.gem[k].wiki)), h('em', null, gst(m.gem[k].st)))))],
      h('h3', null, L('نزّل المسار', 'Download the route')),
      h('div.acts', { id: 'files' }, h('button', { onclick: () => routeOf(app, i, 'kml') }, icon('down', 18), L('لـ Google Earth', 'For Google Earth')), h('button', { onclick: () => routeOf(app, i, 'geojson') }, icon('down', 18), 'GeoJSON'), size && h('button', { onclick: () => drawingOf(app, i) }, icon('poster', 18), L('صورة المقاسات', 'Size card'))),
      srcs(g && link(`Global Energy Monitor (${g.pid}${L('، حُدّث', ', updated')} ${g.upd ?? '—'})`, g.wiki), g?.also && link(...g.also), (m.w[i] ?? []).slice(0, 1).map((x) => link(`OpenStreetMap${m.wn[i] ? L(` (${m.wn[i]} مسارات)`, ` (${m.wn[i]} ways)`) : ''}`, `https://www.openstreetmap.org/way/${x}`)), !crew && part && refs(part.s, S.src)),
    ],
    mount: (el) => { const p = el.querySelector<HTMLElement>('#profile'); if (p) profile(app, p, w, c, i); },
  };
}

/** heights along the line, with a marker that follows the flight and can be dragged */
function profile(app: App, el: HTMLElement, w: ReturnType<typeof walk>, c: string, pipe: number) {
  const N = 360, W = 356, H = 88, p = Array.from({ length: N }, (_, k) => spot(w, (k / (N - 1)) * w.km)), said = app.store.pipes.km[pipe], km = Math.abs(said - w.km) < 1 + said * 0.02 ? said : w.km;
  let z: number[] = [], top = 0, foot = 0;
  const X = (k: number) => (k / (N - 1)) * W, Y = (v: number) => H - 4 - ((v - foot) / (top - foot)) * (H - 22), metres = (v: number) => `${num(Math.round(v))} ${L('م', 'm')}`;
  const area = svg('path', { fill: c, opacity: 0.16 }), edge = svg('path', { fill: 'none', stroke: c, 'stroke-width': 2 }), line = svg('line', { y1: 0, y2: H, stroke: '#f4efe4', 'stroke-width': 1.2, opacity: 0 }), dot = svg('circle', { r: 4, fill: '#f4efe4', opacity: 0 });
  const g = svg('svg', { viewBox: `0 0 ${W} ${H + 2}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': L('مقطع الارتفاع على طول الخط', 'Heights along the line') }, area, svg('line', { x1: 0, x2: W, y1: H, y2: H, style: 'stroke:var(--line)' }), edge, line, dot);
  const at = h('span', { id: 'at' }); el.append(g, h('div.cap', null, h('span', null, kms(0)), at, h('span', null, kms(km))));
  const draw = (v: number[]) => {
    z = v; top = Math.max(...z, 60); foot = Math.min(...z, 0);
    const d = z.map((y, k) => `${k ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(y).toFixed(1)}`).join(''); edge.setAttribute('d', d); area.setAttribute('d', `${d}L${W} ${H}L0 ${H}Z`);
  };
  let held = -1, down = false;
  const show = (f: number) => {
    held = f; const k = clampI(Math.round(f * (N - 1)), N);
    for (const e of [line, dot]) e.setAttribute('opacity', '1');
    line.setAttribute('x1', String(X(k))); line.setAttribute('x2', String(X(k))); dot.setAttribute('cx', String(X(k))); dot.setAttribute('cy', String(Y(z[k]))); at.textContent = U(`كم ${num(Math.round(far(f * km)))} · ارتفاع ${metres(z[k])}`, `km ${num(Math.round(far(f * km)))} · height ${metres(z[k])}`);
  };
  // the bundled model draws the shape at once; the figure waits for the exact heights, so it never changes under the reader
  const { flat, exact } = app.scene.terrain.along(p, w.km);
  draw(flat);
  exact.then((v) => {
    if (v) draw(v);
    const hi = Math.max(...z), say = L(`أعلى ارتفاع ${v ? '' : 'نحو '}${metres(hi)}`, `Highest point ${v ? '' : 'about '}${metres(hi)}`); g.setAttribute('aria-label', L(`مقطع الارتفاع: ${say}، وأدناه ${metres(Math.min(...z))}`, `Heights along the line: ${say.toLowerCase()}, lowest ${metres(Math.min(...z))}`));
    if (held < 0) at.textContent = say; else show(held);
  });
  const seek = (e: PointerEvent) => { const r = g.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); show(f); if (down) { if (!app.flight) app.fly(pipe); app.flight?.seek(f); } };
  g.addEventListener('pointerdown', (e) => { down = true; g.setPointerCapture((e as PointerEvent).pointerId); seek(e as PointerEvent); }); g.addEventListener('pointermove', (e) => seek(e as PointerEvent)); g.addEventListener('pointerup', () => (down = false));
  (el as any).follow = () => { const f = app.flight; if (f) show(f.s / f.path.km); };
}
const clampI = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));

/** what is at a point of the ground: where it is, how high, and the nearest lines and sites */
async function here(app: App, s: Extract<Sel, { t: 'spot' }>): Promise<Card> {
  const st = app.store, { lon, lat } = s, [F] = await Promise.all([st.loadFac(), st.loadFull(), app.atlas.loadRings()]), cc = app.atlas.countryAt(lon, lat);
  const town = app.atlas.nearTown(lon, lat), pipes = st.nearPipes(lon, lat, 400, (i) => visible(st, i, app.look)).slice(0, 4), up = app.scene.terrain.elevation(lon, lat), away = (d: number) => kms(d < 10 ? +n1(d) : Math.round(d));
  const sites: { i: number; d: number }[] = st.nearSites(lon, lat, 150).slice(0, 4);
  void F;
  return {
    kind: s.me ? L('موقعك الآن', 'Where you are') : L('نقطة على الخريطة', 'A point on the map'), color: 'var(--gyp)', title: s.me ? L('أنت هنا', 'You are here') : town && town.d < 40 ? L(`${town.d < 3 ? '' : 'قرب '}${town.t}`, `${town.d < 3 ? '' : 'Near '}${town.t}`) : cc ? st.land(cc) : L('في البحر', 'At sea'),
    acts: [h('button.main', { onclick: () => { app.close(); app.measure([[lon, lat]]); } }, icon('ruler', 18), L('قِس من هنا', 'Measure from here'))],
    body: [
      h('div.lead', null, pipes[0] && h('div', null, h('b', null, n1(pipes[0].d < 10 ? far(pipes[0].d) : Math.round(far(pipes[0].d)))), U('كم إلى أقرب خط', 'km to the nearest line')), (cc || up > 0) && h('div', null, h('b', null, num(Math.round(up))), L('م فوق البحر', 'm above the sea'))),
      h('dl', null, row(L('الإحداثيات', 'Coordinates'), place(lon, lat, 5)), row(L('البلد', 'Country'), cc && h('button', { style: under, onclick: () => app.select({ t: 'country', id: cc }) }, st.land(cc))), row(L('أقرب مكان', 'Nearest place'), town && [h('bdi', null, town.t), ` (${away(town.d)})`])),
      pipes.length > 0 && [h('h3', null, L('أقرب الخطوط الظاهرة', 'Nearest lines on the map')), h('div.list', null, pipes.map((x) => pipeRow(app, x.i, null, away(x.d))))],
      sites.length > 0 && [h('h3', null, L('أقرب المنشآت', 'Nearest sites')), h('div.list', null, sites.map((x) => facRow(app, x.i, away(x.d))))],
      s.me && h('p.fine', null, L('موقعك يبقى على جهازك، ولا يدخل في أي رابط تشاركه من هذه البطاقة.', 'Your position stays on your device and goes into no link shared from this card.')),
    ],
  };
}

async function facility(app: App, i: number): Promise<Card> {
  const st = app.store, F = (await st.loadFac())!, m = await st.facMore(), H = await st.ground().catch(() => null), t = m.t[i] ?? {}, k = +F.k[i], g = m.g[i] ?? [], u = g.flatMap((x: any) => x.units ?? []);
  app.atlas.showShape(m.r[i] ?? null);
  return {
    kind: [kindOf(k), gst(g[0]?.st) && ` · ${gst(g[0].st)}`], color: FACC[FKIND[k]], title: st.site(i) || kindOf(k), en: st.siteAlt(i),
    body: [
      h('div.lead', null, F.p[i] ? h('div', null, h('b', null, fig(big((F.p[i] * 1e6) / 365))), L('برميل/يوم (آخر سنة معلنة)', 'barrels/day (last published year)')) : null, F.a[i] > 1 ? h('div', null, h('b', null, num(F.a[i])), L('كم² المساحة المرسومة', 'km² as drawn')) : null),
      h('dl', null, row(L('المشغّل', 'Operator'), t.operator && h('bdi', null, String(t.operator).replace(/;/g, L('، ', ', ')))), row(L('المالك', 'Owner'), own1(t.owner)), row(L('السعة', 'Capacity'), g[0]?.cap && ltr(g[0].cap)), row(L('بدأ', 'Started'), t.start_date), row(L('الوصف', 'Description'), own1(t.description)), row(L('الموقع الإلكتروني', 'Website'), t.website && !/gem\.wiki/.test(t.website) && link(new URL(t.website, 'https://x').hostname, t.website)), row(L('الإحداثيات', 'Coordinates'), place(F.xy[i * 2], F.xy[i * 2 + 1]))),
      heldBy(app, H, H?.ofSite(i) ?? []),
      u.length > 0 && [h('h3', null, u.length > 1 ? L('وحدات الحقل', 'Units of the field') : L('تفاصيل الحقل', 'About the field')), u.slice(0, 12).map((x: any) => h('dl', { style: { 'margin-bottom': '14px' } }, u.length > 1 && row(L('الوحدة', 'Unit'), link(x.n, x.url)), row(L('الحالة', 'Status'), gst(x.st)), row(L('المشغّل', 'Operator'), own1(x.op)), row(L('الملكية', 'Ownership'), own(x.own)), row(L('النفط', 'Oil'), x.po && +x.po > 0 && [n1(+x.po), L(` مليون برميل/سنة (${x.poy})`, ` million barrels/year (${x.poy})`), small(`≈ ${big((+x.po * 1e6) / 365)} ${L('برميل/يوم', 'barrels/day')}`)]), row(L('الغاز', 'Gas'), x.pg && +x.pg > 0 && [n1(+x.pg), L(` مليون م³/سنة (${x.pgy})`, ` million m³/year (${x.pgy})`)]), row(L('الاكتشاف', 'Discovered'), x.disc), row(L('بدء الإنتاج', 'First output'), x.prod)))],
      srcs(u[0]?.url && link('Global Energy Monitor', u[0].url), !u.length && g[0]?.wiki && link('Global Energy Monitor', g[0].wiki), osm(m.o[i])),
    ],
  };
}

async function country(app: App, id: string): Promise<Card> {
  const st = app.store, c = st.country.get(id)!, P = st.pipes, ci = P.cc.indexOf(id), G = st.geo, y = app.flareYear, rank = (f: (x: typeof c) => number) => G.countries.filter((x) => f(x) > f(c)).length + 1, among = (f: (x: typeof c) => number) => small(L(`المرتبة ${rank(f)} في بيانات GEM`, `No. ${rank(f)} in GEM’s data`));
  const mine: number[] = []; const out = !st.holds(id); if (!out) for (let i = 0; i < P.km.length; i++) if (P.c[i].includes(ci)) mine.push(i);
  mine.sort((a, b) => st.kmIn(b, id) - st.kmIn(a, id));
  const named = mine.filter((i) => P.n[i]).slice(0, 12), comps = st.content.comp.list.filter((x) => x.c === id);
  const life = [0, 0, 0, 0, 0]; for (const i of mine) life[+P.l[i]] += st.kmIn(i, id);
  return {
    kind: L('بلد', 'Country'), color: 'rgb(250,240,214)', title: nm(c), en: nm2(c),
    acts: [id === 'IRQ' && h('button.main', { onclick: () => app.open('iraq') }, icon('iraq', 18), L('افتح ملف العراق', 'Open the Iraq file')), h('button', { onclick: () => app.open('compare:' + id) }, icon('compare', 18), L('قارن ببلد آخر', 'Compare'))],
    body: [
      h('div.lead', null, c.km.oil ? h('div', null, h('b', null, num(Math.round(far(c.km.oil)))), U('كم خطوط نفط عاملة', 'km of oil lines in use')) : null, c.km.gas ? h('div', null, h('b', null, num(Math.round(far(c.km.gas)))), U('كم خطوط غاز عاملة', 'km of gas lines in use')) : null),
      out && (c.km.oil || c.km.gas) ? h('button.wide', { id: 'bring', onclick: () => app.setRegion(regionOf(id), false).then((ok) => ok && app.select({ t: 'country', id })) }, L(`أظهر خطوط ${nm(c)} على الخريطة`, `Show the lines of ${nm(c)} on the map`)) : !mine.length && h('p', null, L('لا توجد خطوط لهذا البلد في بيانات الخريطة.', 'The map has no lines for this country.')),
      h('dl', null,
        row(L('إنتاج النفط', 'Oil output'), c.po > 0 && [big(c.po), L(' برميل/يوم', ' barrels/day'), among((x) => x.po)]), row(L('إنتاج الغاز', 'Gas output'), c.pg > 0 && [n1(c.pg / 1000), L(' مليار م³/سنة', ' billion m³/year'), among((x) => x.pg)]),
        row(L('حرق الغاز', 'Gas flared'), c.fl?.[y] > 0 && [n1(c.fl[y]), L(` مليار م³ في ${2015 + y}`, ` billion m³ in ${2015 + y}`), small(L(`المرتبة ${rank((x) => x.fl?.[y] ?? 0)} عالميًا`, `No. ${rank((x) => x.fl?.[y] ?? 0)} in the world`))]),
        row(L('الغاز المسال', 'LNG'), c.lng && [c.lng.export && L(`تصدير ${n1(c.lng.export)}`, `exports ${n1(c.lng.export)}`), c.lng.import && L(`استيراد ${n1(c.lng.import)}`, `imports ${n1(c.lng.import)}`)].filter(Boolean).join(L('، ', ', ')) + L(' مليون طن/سنة', ' million t/year')),
        row(L('قيد الإنشاء', 'Under construction'), life[1] > 1 && kms(life[1])), row(L('مقترح', 'Proposed'), life[2] > 1 && kms(life[2]))),
      c.fl?.some((v) => v > 0.05) && [h('h3', null, L('حرق الغاز، مليار م³ في السنة', 'Gas flared, billion m³ a year')), h('div.mini', null, yearBars(c.fl, y, (i) => app.setFlareYear(i)))],
      named.length > 0 && [h('h3', null, L('أطول الخطوط', 'Longest lines')), h('div.list', null, named.map((i) => pipeRow(app, i, id)))],
      mine.length > 0 && h('div.acts', { style: { 'margin-top': '14px' } }, h('button', { onclick: () => { app.setCountry(id, false); app.open('lines'); } }, icon('rows', 18), L(`كل خطوطه (${num(mine.length)})`, `All its lines (${num(mine.length)})`)), h('button', { onclick: () => csvOf(app, mine, id) }, icon('down', 18), L('جدول Excel', 'Spreadsheet'))),
      comps.length > 0 && [h('h3', null, L('الشركات', 'Companies')), h('div.list', null, comps.slice(0, 14).map((x) => compRow(app, x)))],
      h('p.fine', null, L('الأطوال تشمل ما في بيانات الخريطة فقط، وقد تكون ناقصة في بعض البلدان.', 'Lengths cover only what is in the map’s data, which may be incomplete for some countries.')),
    ],
  };
}
export const pipeRow = (app: App, i: number, cc: string | null = null, end?: string) => { const P = app.store.pipes, l = +P.l[i], s = sizeOf(P, i), d = s && L(`${inches(s)} عقدة`, `${inches(s)}″`); return h('button', { onclick: () => app.select({ t: 'pipe', i }) }, h('i', { style: { '--c': rgb(SUBC[+P.s[i]]) } }), h('span', null, h('bdi', null, app.store.name(i)), l || d ? small(l > 0 && h('span', { style: { color: rgb(LIFEC[l]) } }, lifeOf(l)), l > 0 && d && ' · ', d) : null), h('em', null, end ?? kms(app.store.long(i, cc)))); };
export const compRow = (app: App, x: Company) => h('button', { onclick: () => app.select({ t: 'company', id: x.id }) }, h('i.dot', { style: { '--c': app.store.content.comp.types[x.ty]?.color } }), h('span', null, nm(x), nm2(x) && small(h('bdi', null, nm2(x)))), h('em', null, x.p?.length ? L(`${x.p.length} خط`, `${x.p.length} ${x.p.length > 1 ? 'lines' : 'line'}`) : ''));

async function company(app: App, id: string): Promise<Card> {
  const st = app.store, W = await st.work().catch(() => null), x = st.company(id) as Firm, T = st.companyType(x.ty), P = st.pipes, F = st.fac;
  // its lines in Iraq are listed by what it did for them; the rest are the ones its name is tagged on
  const iraq = W?.linesOf(id) ?? [], all = (x.p ?? []).filter((i) => !iraq.includes(i)), more = all.filter((i) => st.has(i)).sort((a, b) => P.km[b] - P.km[a]), ps = [...iraq, ...more], tab = [app.tab, ...TABS].find((t) => x.did?.[t]);
  return {
    kind: tab ? [toWork(app, tab, L('شركات الأنابيب', 'Pipeline companies')), ' · ', nm(T)] : nm(T), color: T.color, title: nm(x), en: nm2(x),
    acts: [ps.length > 0 && h('button.main', { onclick: () => { app.look.only = new Set(ps); app.apply(); app.fitAll(ps); } }, L('أظهر خطوطها فقط', 'Show only its lines'))],
    body: [x.about && h('p', null, tr(x.about)), h('dl', { style: { 'margin-top': '14px' } }, row(L('الملكية', 'Ownership'), x.own && tr(x.own)), row(L('المقر', 'Head office'), [x.city && [nm(x.city), L('، ', ', ')], st.land(x.c)]), row(L('الموقع', 'Website'), x.web && link(x.web.replace(/^https?:\/\/(www\.)?|\/$/g, ''), x.web))),
      W && firmOf(app, W, x),
      more.length > 0 && [h('h3', null, `${iraq.length ? L('خطوط أخرى باسمها', 'Other lines in its name') : L('خطوطها على الخريطة', 'Its lines on the map')} (${more.length})`), h('div.list', null, more.slice(0, 25).map((i) => pipeRow(app, i)))],
      all.length > more.length && h('button.wide', { id: 'bring', onclick: () => app.setRegion('all', false).then((ok) => ok && app.select({ t: 'company', id })) }, L(`أظهر خطوطها في كل الدول (${all.length + iraq.length})`, `Show its lines in all countries (${all.length + iraq.length})`)),
      F && x.f?.some((i) => st.hasSite(i)) ? [h('h3', null, L('منشآتها', 'Its sites')), h('div.list', null, x.f.filter((i) => st.hasSite(i)).slice(0, 20).map((i) => facRow(app, i)))] : null, srcs((x.src ?? []).map((s) => link(tr(s[0]), s[1])))],
  };
}
export const facRow = (app: App, i: number, end?: string) => { const F = app.store.fac!, k = kindOf(F.k[i]); return h('button', { onclick: () => app.select({ t: 'fac', i }) }, h('i.dot', { style: { '--c': FACC[FKIND[+F.k[i]]] } }), h('span', null, h('bdi', null, app.store.site(i) || k), end && small(k)), h('em', null, end ?? k)); };

function iraqItem(app: App, x: IraqItem): Card {
  const S = app.store.content.iraq.src, K: Record<string, [string, string]> = { pipe: ['خط أنابيب', 'Pipeline'], route: ['منفذ تصدير', 'Export route'], project: ['مشروع', 'Project'], field: ['حقل نفط', 'Oil field'], gas: ['غاز', 'Gas'], refinery: ['مصفاة', 'Refinery'] }, F = app.store.fac;
  return {
    kind: [h('button', { onclick: () => app.open('iraq'), style: under }, L('ملف العراق', 'Iraq file')), ' · ', L(...K[x.kind])], color: rgb(SUBC[x.kind === 'gas' ? 1 : 0]), title: nm(x), en: nm2(x),
    acts: [x.p?.length ? h('button.main', { onclick: () => { app.look.only = new Set(x.p); app.apply(); app.fitAll(x.p!); } }, L('أظهره وحده على الخريطة', 'Show it alone on the map')) : null],
    body: [h('dl', null, x.rows.map(([k, v, s]) => row(tr(k), rich(tr(v)), small(commas(refs(s, S)))))), x.p && x.p.length > 0 && [h('h3', null, L('مقاطعه على الخريطة', 'Its parts on the map')), h('div.list', null, x.p.slice().sort((a, b) => app.store.pipes.km[b] - app.store.pipes.km[a]).slice(0, 10).map((i) => pipeRow(app, i)))], F && x.f?.length ? h('div.list', { style: { 'margin-top': '16px' } }, x.f.map((i) => facRow(app, i))) : null],
  };
}

async function section(app: App, key: string, i: number): Promise<Card> {
  const d = SECTIONS[key], S = await app.store.section(d.file), it = S.layers[key].items[i], p = it.p ?? (it.g !== undefined ? S.pr[it.g] : {}) ?? {}, k = p.k ?? {}, cls = d.cls[it.c] ?? d.cls[0], a = k['name:ar'] || p.n || p.en || k.name || '', n = lang === 'en' ? p.en || p.n || a : a, two = lang === 'en' ? a : p.en;
  return {
    kind: nm(d), color: cls.c, title: n || nm(cls), en: two && two !== n ? two : undefined,
    body: [h('div.lead', null, p.kv ? h('div', null, h('b', null, num(p.kv)), L('كيلوفولت', 'kilovolts')) : null, p.mw ? h('div', null, h('b', null, num(p.mw)), L('ميغاواط', 'megawatts')) : null, p.km ? h('div', null, h('b', null, num(Math.round(far(p.km)))), U('كم', 'km')) : null),
      h('dl', null, row(L('النوع', 'Type'), nm(cls)), row(L('المشغّل', 'Operator'), own1(k.operator)), row(L('المالك', 'Owner'), own1(k.owner || p.own)), row(L('البلد', 'Country'), p.cc?.map((c: string) => app.store.land(c)).join(L('، ', ', '))), row(L('بدأ', 'Started'), p.y ?? k.start_date), row('IATA', k.iata && ltr(k.iata)), row(L('الرقم', 'Number'), p.ref && p.ref !== n && ltr(p.ref)), row(L('ملاحظة', 'Note'), p.note && tr(p.note))),
      srcs(p.s === 'wri' || p.wri ? link('WRI Global Power Plant Database', 'https://datasets.wri.org/dataset/globalpowerplantdatabase') : null, osm(p.o))],
  };
}
