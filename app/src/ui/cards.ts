import type { App } from '../app';
import { spot, walk, type Sel } from '../atlas';
import { FKIND, FKIND_AR, LIFE_AR, QUAL_AR, SUB_AR, type Company, type Gem, type IraqItem, type Srcs } from '../store';
import { FACC } from '../atlas';
import { SECTIONS } from '../sections';
import { LIFEC, SUBC, type RGB } from '../style';
import { crewOf, firmOf, madeOf, toWork } from './work';
import { TABS, type Firm } from '../work';
import { big, h, icon, link, ltr, n1, num, rich, svg, type Kid } from './dom';

export interface Card { kind: Kid; color?: string; title: string; en?: string; body: Kid[]; acts?: Kid[]; mount?: (el: HTMLElement) => void }
export const rgb = (c: RGB) => `rgb(${c.join(',')})`;
const row = (k: string, ...v: Kid[]): Kid => (v.every((x) => x === null || x === undefined || x === '' || x === false) ? null : [h('dt', null, k), h('dd', null, v)]);
const small = (...k: Kid[]) => h('small', null, k);
const osm = (o?: string) => { if (!o) return null; const t = o.replace(/^w\//, 'way/').replace(/^n\//, 'node/').replace(/^r\//, 'relation/'); return link('OpenStreetMap', 'https://www.openstreetmap.org/' + t); };
const srcs = (...k: Kid[]) => { const a = k.flat(9).filter(Boolean) as Kid[]; return a.length ? h('div.srcs', null, 'المصادر: ', a.flatMap((x, i) => (i ? ['، ', x] : [x]))) : null; };
export const refs = (keys: string[], S: Srcs) => keys.map((k) => { if (!S[k]) return null; const a = link(S[k][0].split(' — ')[0].replace(/ \(.*\)$/, ''), S[k][1]); a.title = S[k][0]; return a; }).filter((a, i, l) => a && l.findIndex((b) => b?.title === a.title) === i);
const GST: Record<string, string> = { operating: 'عامل', construction: 'قيد الإنشاء', proposed: 'مقترح', 'in-development': 'قيد التطوير', discovered: 'مكتشف غير مطوّر', shelved: 'مؤجل', cancelled: 'ملغى', retired: 'خارج الخدمة', mothballed: 'متوقف', idle: 'متوقف', idled: 'متوقف', decommissioning: 'قيد التفكيك', abandoned: 'مهجور' };
const own = (s?: string) => (s && !/^unknown/i.test(s) ? s.split(';').map((x) => x.replace(/\[unknown ?%\]/i, '')).filter((x) => !/^\s*unknown\s*$/i.test(x)).map((x) => { const m = x.trim().match(/^(.*?)\s*\[([\d.]+)\.?%\]$/); return m ? h('div', null, h('bdi', null, m[1]), +m[2] < 99.95 ? ` ${n1(+m[2])}٪` : '') : h('div', null, h('bdi', null, x.trim())); }) : null);
const capAr = (g: Gem): [Kid, string] | null => (g.fuel === 'Gas' || !g.boed ? (g.bcm ? [n1(g.bcm), 'السعة، مليار م³/سنة'] : g.cap ? [ltr(g.cap), 'السعة'] : null) : [big(g.boed), 'السعة، برميل/يوم']);
const dia = (g?: Gem, t?: Record<string, string>) => { if (g?.dia) return ltr(g.dia.replace(/\bin\b/g, 'inch').replace(/inch/g, '″').replace(/ ″/g, '″')); const d = parseFloat(t?.diameter ?? ''); return d ? (d > 80 ? [ltr(n1(d / 25.4) + '″'), ` (${num(d)} مم)`] : ltr(n1(d) + '″')) : null; };

export async function cardFor(app: App, s: Sel): Promise<Card> {
  const st = app.store;
  switch (s.t) {
    case 'pipe': return pipe(app, s.i);
    case 'fac': return facility(app, s.i);
    case 'country': return country(app, s.id);
    case 'company': return company(app, s.id);
    case 'iraq': return iraqItem(app, st.content.iraq.items.find((c) => c.id === s.id)!);
    case 'flare': {
      const f = await st.loadFlares(), n = f.more.names[f.name[s.i]], ar = f.more.ar[f.name[s.i]], v = f.more ? Array.from({ length: 11 }, (_, y) => f.v[y * f.n + s.i]) : [], cc = f.more.cc[f.c[s.i]], y = app.flareYear, op = f.more.ops[f.op[s.i]];
      return {
        kind: ['مشعل غاز · ', st.ar(cc)], color: '#ff8a2a', title: ar || n || 'مشعل بلا اسم', en: ar ? n : undefined,
        body: [
          h('div.lead', null, h('div', null, h('b', null, n1(v[y])), `مليون م³ أُحرقت في ${2015 + y}`), h('div', null, h('b', null, big(v.reduce((a, b) => a + b, 0) * 1e6)), 'م³ منذ 2015')),
          h('div.mini', null, yearBars(v, y, (i) => app.setFlareYear(i))),
          h('dl', null, row('المشغّل', op && h('bdi', null, op)), row('الموقع', ltr(`${f.xy[s.i * 2 + 1].toFixed(4)}, ${f.xy[s.i * 2].toFixed(4)}`))),
          h('p.fine', null, 'تقدير سنوي من رصد الأقمار الصناعية للحرارة ليلًا، وليس قياسًا من المنشأة نفسها.'), srcs(link(f.more.src, 'https://www.worldbank.org/en/programs/gasflaringreduction')),
        ],
      };
    }
    case 'prod': {
      const p = await st.prod(), [lon, lat, o, g, u] = p.f[s.i], n = u[0];
      return {
        kind: ['حقل منتج · ', st.ar(n[2])], color: o >= g ? rgb(SUBC[0]) : rgb(SUBC[1]), title: n[1] || n[0], en: n[1] ? n[0] : undefined,
        body: [
          h('div.lead', null, o > 0 && h('div', null, h('b', null, big(o)), 'برميل نفط/يوم'), g > 0 && h('div', null, h('b', null, big(g)), 'مكافئ برميل غاز/يوم')),
          h('h3', null, u.length > 1 ? `${u.length} وحدات إنتاج` : 'المصدر والسنة'),
          h('div.list', null, u.map((x) => h('div.row', null, h('i', { style: { '--c': x[5] > 0 ? rgb(SUBC[0]) : rgb(SUBC[1]) } }), h('span', null, link(x[1] || x[0], x[10]), small([x[4] && h('bdi', null, x[4]), GST[x[3]]].filter(Boolean).flatMap((v, i) => (i ? [' · ', v] : [v])))), h('em', null, [x[5] > 0 && `${big(x[5])} ب/ي (${x[6]})`, x[7] > 0 && `${big(x[7] * 1e6)} م³/سنة (${x[8]})`].filter(Boolean).join('، '))))),
          srcs(p.src), h('dl', null, row('الموقع', ltr(`${lat}, ${lon}`))),
        ],
      };
    }
    case 'dest': {
      const e = st.content.exports, d = e.dest[s.i];
      return { kind: `وجهة لنفط البصرة · ${e.year}`, color: rgb(SUBC[0]), title: d.ar, body: [
        h('div.lead', null, h('div', null, h('b', null, big(d.bpd)), 'برميل/يوم'), h('div', null, h('b', null, `${n1((d.bpd / e.total.bpd) * 100)}٪`), 'من صادرات البلد')),
        h('dl', null, row('الميناء الرمزي', d.hub), row('طبيعة الرقم', d.how)), h('p.fine', null, 'القوس يصل بين ميناءين رمزيين، وليس مسار ناقلة حقيقيًا.'), srcs(link(d.src, d.url))] };
    }
    case 'sec': return section(app, s.key, s.i);
  }
}

export function yearBars(v: number[], on: number, pick?: (i: number) => void, first = 2015) {
  const m = Math.max(...v, 0.001);
  return h('div.bars', { role: 'group', 'aria-label': 'القيمة حسب السنة' }, v.map((x, i) => h('button', { 'aria-pressed': String(i === on), title: `${first + i}: ${n1(x)}`, onclick: () => pick?.(i) }, h('i', { style: { height: `${Math.max(2, (x / m) * 100)}%` } }), String(first + i).slice(2))));
}

async function pipe(app: App, i: number): Promise<Card> {
  const st = app.store, P = st.pipes, [m, , W] = await Promise.all([st.more(), st.loadFac(), st.work().catch(() => null)]), gi = P.g[i]?.[0], g = gi !== undefined ? m.gem[gi] : undefined, t = m.t[i] ?? {}, cs = st.countries(i), S = st.content.own;
  const life = +P.l[i], c = rgb(SUBC[+P.s[i]]);
  // who runs it: a sourced rule, then the tag, then a cautious inference from the connected lines
  const rule = g && S.rules.find((r: any) => r.pids.includes(g.pid)), part = rule?.TUR ? (cs.length === 1 && cs[0] === 'TUR' ? rule.TUR : rule.other) : rule;
  // the lines of Iraq have more to tell: who made, laid, runs, maintains and inspected them
  const crew = W && crewOf(app, W, i, { gem: g?.pid, wiki: g?.wiki, way: m.w[i]?.[0], dia: g?.dia, tag: t.diameter });
  const op: Kid = crew ? null : part ? [part.ops.map((o: any) => h('div', null, o.ar, small(ltr(o.en)))), part.differ && small('المصادر تختلف.'), small(part.note)] : t.operator ? h('bdi', null, t.operator) : m.co[i] ? [h('bdi', null, m.co[i][0]), small('استنتاج من الخطوط المتصلة به، لا تذكره المصادر صراحة.')] : null;
  const w = walk(st.paths(i)), ends: Kid[] = [];
  if (w.p.length) for (const [k, q] of [['يبدأ قرب', w.p[0]], ['ينتهي قرب', w.p[w.p.length - 1]]] as const) { const n = st.nearestFac(q[0], q[1], 3); if (n) ends.push(row(k, h('button', { style: { 'text-decoration': 'underline', 'text-underline-offset': '3px' }, onclick: () => app.select({ t: 'fac', i: n.i }) }, st.fac!.n[n.i] || FKIND_AR[+st.fac!.k[n.i]]), ` (${n1(n.d)} كم)`)); }
  const y = P.y[i] || (g?.y ? parseInt(g.y) : 0);
  return {
    kind: [SUB_AR[P.s[i]], ' · ', LIFE_AR[life]], color: c, title: st.name(i), en: P.e[i],
    acts: [w.km > 3 && h('button.main', { onclick: () => app.fly(i) }, icon('fly', 18), 'حلّق فوق الخط')],
    body: [
      h('div.lead', null, h('div', null, h('b', null, num(P.km[i])), 'كم على الخريطة'), y ? h('div', null, h('b', null, y), life === 0 ? 'سنة التشغيل' : 'السنة المعلنة') : null, g && capAr(g) ? h('div', null, h('b', null, capAr(g)![0]), capAr(g)![1]) : null),
      w.km > 3 && h('div.profile', { id: 'profile' }),
      crew, crew && h('h3', null, 'بيانات الخط'),
      h('dl', null,
        row('البلد', cs.map((a, k) => h('div', null, st.ar(a), cs.length > 1 && P.ck[i] ? ` ${num(P.ck[i][k])} كم` : ''))),
        row('من', g?.from && h('bdi', null, g.from)), row('إلى', g?.to && h('bdi', null, g.to)), ...ends,
        row('المشغّل', op), row('المالك', own(g?.own) ?? (t.owner && h('bdi', null, t.owner)), rule?.TUR && !cs.includes('TUR') && small('مالك القسم التركي. GEM لا تذكر مالك القسم العراقي.')), row('الشركة الأم', g?.par && g.par !== g.own && own(g.par)),
        row('القطر', dia(g, t)), !crew && row('طريقة الصنع', madeOf(g?.dia, t.diameter)), row('مصدر المادة', g?.fsrc && h('bdi', null, g.fsrc)), row('الكلفة', g?.cost && `${big(+g.cost)} دولار`), row('توقف', g?.stop),
        row('الطول المعلن', g?.len && Math.abs(g.len - P.km[i]) > 5 && [num(g.len), ' كم']),
        row('دقة المسار', QUAL_AR[+P.q[i]], P.q[i] === '2' && small('رُسم بين طرفيه لأن المصدر لا ينشر المسار الفعلي.')),
        row('الموقع', P.off[i] === '1' ? 'بحري' : null), row('اسم آخر', g?.alt && h('bdi', null, g.alt)), row('الضغط', t.pressure && ltr(t.pressure))),
      t['substance:inferred'] && h('p.note', null, 'نوع المادة مستنتج من الخطوط المجاورة، وليس مذكورًا في OpenStreetMap.'),
      P.g[i]?.length > 1 && [h('h3', null, 'مقاطع أخرى بنفس المسار'), h('div.list', null, P.g[i].slice(1, 8).map((k) => h('div.row', null, h('i', { style: { '--c': c } }), h('span', null, link(m.gem[k].n + (m.gem[k].sg ? ` — ${m.gem[k].sg}` : ''), m.gem[k].wiki)), h('em', null, GST[m.gem[k].st] ?? ''))))],
      srcs(g && link(`Global Energy Monitor (${g.pid}، حُدّث ${g.upd ?? '—'})`, g.wiki), (m.w[i] ?? []).slice(0, 1).map((x) => link(`OpenStreetMap${m.wn[i] ? ` (${m.wn[i]} مسارات)` : ''}`, `https://www.openstreetmap.org/way/${x}`)), !crew && part && refs(part.s, S.src)),
    ],
    mount: (el) => { const p = el.querySelector<HTMLElement>('#profile'); if (p) profile(app, p, w, c, i); },
  };
}

/** heights along the line, with a marker that follows the flight and can be dragged */
function profile(app: App, el: HTMLElement, w: ReturnType<typeof walk>, c: string, pipe: number) {
  const N = 360, W = 356, H = 88, p = Array.from({ length: N }, (_, k) => spot(w, (k / (N - 1)) * w.km)), said = app.store.pipes.km[pipe], km = Math.abs(said - w.km) < 1 + said * 0.02 ? said : w.km;
  let z: number[] = [], top = 0, foot = 0;
  const X = (k: number) => (k / (N - 1)) * W, Y = (v: number) => H - 4 - ((v - foot) / (top - foot)) * (H - 22), metres = (v: number) => `${num(Math.round(v))} م`;
  const area = svg('path', { fill: c, opacity: 0.16 }), edge = svg('path', { fill: 'none', stroke: c, 'stroke-width': 2 }), line = svg('line', { y1: 0, y2: H, stroke: '#f4efe4', 'stroke-width': 1.2, opacity: 0 }), dot = svg('circle', { r: 4, fill: '#f4efe4', opacity: 0 });
  const g = svg('svg', { viewBox: `0 0 ${W} ${H + 2}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'مقطع الارتفاع على طول الخط' }, area, svg('line', { x1: 0, x2: W, y1: H, y2: H, style: 'stroke:var(--line)' }), edge, line, dot);
  const at = h('span', { id: 'at' }); el.append(g, h('div.cap', null, h('span', null, '0 كم'), at, h('span', null, `${num(km)} كم`)));
  const draw = (v: number[]) => {
    z = v; top = Math.max(...z, 60); foot = Math.min(...z, 0);
    const d = z.map((y, k) => `${k ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(y).toFixed(1)}`).join(''); edge.setAttribute('d', d); area.setAttribute('d', `${d}L${W} ${H}L0 ${H}Z`);
  };
  let held = -1, down = false;
  const show = (f: number) => {
    held = f; const k = clampI(Math.round(f * (N - 1)), N);
    for (const e of [line, dot]) e.setAttribute('opacity', '1');
    line.setAttribute('x1', String(X(k))); line.setAttribute('x2', String(X(k))); dot.setAttribute('cx', String(X(k))); dot.setAttribute('cy', String(Y(z[k]))); at.textContent = `كم ${num(Math.round(f * km))} · ارتفاع ${metres(z[k])}`;
  };
  // the bundled model draws the shape at once; the figure waits for the exact heights, so it never changes under the reader
  const { flat, exact } = app.scene.terrain.along(p, w.km);
  draw(flat);
  exact.then((v) => {
    if (v) draw(v);
    const hi = Math.max(...z), say = `أعلى ارتفاع ${v ? '' : 'نحو '}${metres(hi)}`; g.setAttribute('aria-label', `مقطع الارتفاع: ${say}، وأدناه ${metres(Math.min(...z))}`);
    if (held < 0) at.textContent = say; else show(held);
  });
  const seek = (e: PointerEvent) => { const r = g.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); show(f); if (down) { if (!app.flight) app.fly(pipe); app.flight?.seek(f); } };
  g.addEventListener('pointerdown', (e) => { down = true; g.setPointerCapture((e as PointerEvent).pointerId); seek(e as PointerEvent); }); g.addEventListener('pointermove', (e) => seek(e as PointerEvent)); g.addEventListener('pointerup', () => (down = false));
  (el as any).follow = () => { const f = app.flight; if (f) show(f.s / f.path.km); };
}
const clampI = (v: number, n: number) => Math.max(0, Math.min(n - 1, v));

async function facility(app: App, i: number): Promise<Card> {
  const st = app.store, F = (await st.loadFac())!, m = await st.facMore(), t = m.t[i] ?? {}, k = +F.k[i], g = m.g[i] ?? [], u = g.flatMap((x: any) => x.units ?? []);
  app.atlas.showShape(m.r[i] ?? null);
  return {
    kind: [FKIND_AR[k], u.length || g.length ? ` · ${GST[g[0]?.st] ?? ''}` : ''], color: FACC[FKIND[k]], title: F.n[i] || FKIND_AR[k], en: F.e[i],
    body: [
      h('div.lead', null, F.p[i] ? h('div', null, h('b', null, big((F.p[i] * 1e6) / 365)), 'برميل/يوم (آخر سنة معلنة)') : null, F.a[i] > 1 ? h('div', null, h('b', null, num(F.a[i])), 'كم² المساحة المرسومة') : null),
      h('dl', null, row('المشغّل', t.operator && h('bdi', null, String(t.operator).replace(/;/g, '، '))), row('المالك', t.owner && h('bdi', null, t.owner)), row('السعة', g[0]?.cap && ltr(g[0].cap)), row('بدأ', t.start_date), row('الوصف', t.description && h('bdi', null, t.description)), row('الموقع الإلكتروني', t.website && !/gem\.wiki/.test(t.website) && link(new URL(t.website, 'https://x').hostname, t.website)), row('الإحداثيات', ltr(`${F.xy[i * 2 + 1].toFixed(4)}, ${F.xy[i * 2].toFixed(4)}`))),
      u.length > 0 && [h('h3', null, u.length > 1 ? 'وحدات الحقل' : 'تفاصيل الحقل'), u.slice(0, 12).map((x: any) => h('dl', { style: { 'margin-bottom': '14px' } }, u.length > 1 && row('الوحدة', link(x.n, x.url)), row('الحالة', GST[x.st]), row('المشغّل', x.op && h('bdi', null, x.op)), row('الملكية', own(x.own)), row('النفط', x.po && +x.po > 0 && [n1(+x.po), ` مليون برميل/سنة (${x.poy})`, small(`≈ ${big((+x.po * 1e6) / 365)} برميل/يوم`)]), row('الغاز', x.pg && +x.pg > 0 && [n1(+x.pg), ` مليون م³/سنة (${x.pgy})`]), row('الاكتشاف', x.disc), row('بدء الإنتاج', x.prod)))],
      srcs(u[0]?.url && link('Global Energy Monitor', u[0].url), !u.length && g[0]?.wiki && link('Global Energy Monitor', g[0].wiki), osm(m.o[i])),
    ],
  };
}

async function country(app: App, id: string): Promise<Card> {
  const st = app.store, c = st.country.get(id)!, P = st.pipes, ci = P.cc.indexOf(id), G = st.geo, y = app.flareYear, rank = (f: (x: typeof c) => number) => G.countries.filter((x) => f(x) > f(c)).length + 1;
  const mine: number[] = []; for (let i = 0; i < P.km.length; i++) if (P.c[i].includes(ci)) mine.push(i);
  mine.sort((a, b) => st.kmIn(b, id) - st.kmIn(a, id));
  const named = mine.filter((i) => P.n[i]).slice(0, 12), comps = st.content.comp.list.filter((x) => x.c === id);
  const life = [0, 0, 0, 0, 0]; for (const i of mine) life[+P.l[i]] += st.kmIn(i, id);
  return {
    kind: 'بلد', color: 'rgb(250,240,214)', title: c.ar, en: c.en,
    acts: [id === 'IRQ' && h('button.main', { onclick: () => app.open('iraq') }, icon('iraq', 18), 'افتح ملف العراق'), h('button', { onclick: () => app.open('compare:' + id) }, icon('compare', 18), 'قارن ببلد آخر')],
    body: [
      h('div.lead', null, c.km.oil ? h('div', null, h('b', null, num(c.km.oil)), 'كم خطوط نفط عاملة') : null, c.km.gas ? h('div', null, h('b', null, num(c.km.gas)), 'كم خطوط غاز عاملة') : null),
      !mine.length && h('p', null, 'لا توجد خطوط لهذا البلد في بيانات الخريطة.'),
      h('dl', null,
        row('إنتاج النفط', c.po > 0 && [big(c.po), ' برميل/يوم', small(`المرتبة ${rank((x) => x.po)} في بيانات GEM`)]), row('إنتاج الغاز', c.pg > 0 && [n1(c.pg / 1000), ' مليار م³/سنة', small(`المرتبة ${rank((x) => x.pg)} في بيانات GEM`)]),
        row('حرق الغاز', c.fl?.[y] > 0 && [n1(c.fl[y]), ` مليار م³ في ${2015 + y}`, small(`المرتبة ${rank((x) => x.fl?.[y] ?? 0)} عالميًا`)]),
        row('الغاز المسال', c.lng && [c.lng.export && `تصدير ${n1(c.lng.export)}`, c.lng.import && `استيراد ${n1(c.lng.import)}`].filter(Boolean).join('، ') + ' مليون طن/سنة'),
        row('قيد الإنشاء', life[1] > 1 && `${num(life[1])} كم`), row('مقترح', life[2] > 1 && `${num(life[2])} كم`)),
      c.fl?.some((v) => v > 0.05) && [h('h3', null, 'حرق الغاز، مليار م³ في السنة'), h('div.mini', null, yearBars(c.fl, y, (i) => app.setFlareYear(i)))],
      named.length > 0 && [h('h3', null, 'أطول الخطوط'), h('div.list', null, named.map((i) => pipeRow(app, i, id)))],
      comps.length > 0 && [h('h3', null, 'الشركات'), h('div.list', null, comps.slice(0, 14).map((x) => compRow(app, x)))],
      h('p.fine', null, 'الأطوال تشمل ما في بيانات الخريطة فقط، وقد تكون ناقصة في بعض البلدان.'),
    ],
  };
}
export const pipeRow = (app: App, i: number, cc: string | null = null) => { const P = app.store.pipes, l = +P.l[i]; return h('button', { onclick: () => app.select({ t: 'pipe', i }) }, h('i', { style: { '--c': rgb(SUBC[+P.s[i]]) } }), h('span', null, h('bdi', null, app.store.name(i)), l ? small(h('span', { style: { color: rgb(LIFEC[l]) } }, LIFE_AR[l])) : null), h('em', null, `${num(app.store.kmIn(i, cc))} كم`)); };
export const compRow = (app: App, x: Company) => h('button', { onclick: () => app.select({ t: 'company', id: x.id }) }, h('i.dot', { style: { '--c': app.store.content.comp.types[x.ty]?.color } }), h('span', null, x.ar, small(ltr(x.en))), h('em', null, x.p?.length ? `${x.p.length} خط` : ''));

async function company(app: App, id: string): Promise<Card> {
  const st = app.store, W = await st.work().catch(() => null), x = st.company(id) as Firm, T = st.companyType(x.ty), P = st.pipes, F = st.fac;
  // its lines in Iraq are listed by what it did for them; the rest are the ones its name is tagged on
  const iraq = W?.linesOf(id) ?? [], more = (x.p ?? []).filter((i) => !iraq.includes(i)).sort((a, b) => P.km[b] - P.km[a]), ps = [...iraq, ...more], tab = [app.tab, ...TABS].find((t) => x.did?.[t]);
  return {
    kind: tab ? [toWork(app, tab, 'شركات الأنابيب'), ' · ', T.ar] : T.ar, color: T.color, title: x.ar, en: x.en,
    acts: [ps.length > 0 && h('button.main', { onclick: () => { app.look.only = new Set(ps); app.apply(); app.fitAll(ps); } }, 'أظهر خطوطها فقط')],
    body: [x.about && h('p', null, x.about), h('dl', { style: { 'margin-top': '14px' } }, row('الملكية', x.own), row('المقر', [x.city && [x.city.ar, '، '], st.ar(x.c)]), row('الموقع', x.web && link(x.web.replace(/^https?:\/\/(www\.)?|\/$/g, ''), x.web))),
      W && firmOf(app, W, x),
      more.length > 0 && [h('h3', null, `${iraq.length ? 'خطوط أخرى باسمها' : 'خطوطها على الخريطة'} (${more.length})`), h('div.list', null, more.slice(0, 25).map((i) => pipeRow(app, i)))],
      F && x.f?.length ? [h('h3', null, 'منشآتها'), h('div.list', null, x.f.slice(0, 20).map((i) => facRow(app, i)))] : null, srcs((x.src ?? []).map((s) => link(s[0], s[1])))],
  };
}
export const facRow = (app: App, i: number) => { const F = app.store.fac!; return h('button', { onclick: () => app.select({ t: 'fac', i }) }, h('i.dot', { style: { '--c': FACC[FKIND[+F.k[i]]] } }), h('span', null, h('bdi', null, F.n[i] || FKIND_AR[+F.k[i]])), h('em', null, FKIND_AR[+F.k[i]])); };

function iraqItem(app: App, x: IraqItem): Card {
  const S = app.store.content.iraq.src, K: Record<string, string> = { pipe: 'خط أنابيب', route: 'منفذ تصدير', project: 'مشروع', field: 'حقل نفط', gas: 'غاز', refinery: 'مصفاة' }, F = app.store.fac;
  return {
    kind: [h('button', { onclick: () => app.open('iraq'), style: { 'text-decoration': 'underline', 'text-underline-offset': '3px' } }, 'ملف العراق'), ' · ', K[x.kind]], color: rgb(SUBC[x.kind === 'gas' ? 1 : 0]), title: x.ar, en: x.en,
    acts: [x.p?.length ? h('button.main', { onclick: () => { app.look.only = new Set(x.p); app.apply(); app.fitAll(x.p!); } }, 'أظهره وحده على الخريطة') : null],
    body: [h('dl', null, x.rows.map(([k, v, s]) => row(k, rich(v), small(refs(s, S).flatMap((r, i) => (i ? ['، ', r] : [r])))))), x.p && x.p.length > 0 && [h('h3', null, 'مقاطعه على الخريطة'), h('div.list', null, x.p.slice().sort((a, b) => app.store.pipes.km[b] - app.store.pipes.km[a]).slice(0, 10).map((i) => pipeRow(app, i)))], F && x.f?.length ? h('div.list', { style: { 'margin-top': '16px' } }, x.f.map((i) => facRow(app, i))) : null],
  };
}

async function section(app: App, key: string, i: number): Promise<Card> {
  const d = SECTIONS[key], S = await app.store.section(d.file), it = S.layers[key].items[i], p = it.p ?? (it.g !== undefined ? S.pr[it.g] : {}) ?? {}, k = p.k ?? {}, cls = d.cls[it.c] ?? d.cls[0], n = k['name:ar'] || p.n || p.en || k.name || '';
  return {
    kind: d.ar, color: cls.c, title: n || cls.ar, en: p.en && p.en !== n ? p.en : undefined,
    body: [h('div.lead', null, p.kv ? h('div', null, h('b', null, num(p.kv)), 'كيلوفولت') : null, p.mw ? h('div', null, h('b', null, num(p.mw)), 'ميغاواط') : null, p.km ? h('div', null, h('b', null, num(p.km)), 'كم') : null),
      h('dl', null, row('النوع', cls.ar), row('المشغّل', k.operator && h('bdi', null, k.operator)), row('المالك', (k.owner || p.own) && h('bdi', null, k.owner || p.own)), row('البلد', p.cc?.map((c: string) => app.store.ar(c)).join('، ')), row('بدأ', p.y ?? k.start_date), row('IATA', k.iata && ltr(k.iata)), row('الرقم', p.ref && p.ref !== n && ltr(p.ref)), row('ملاحظة', p.note)),
      srcs(p.s === 'wri' || p.wri ? link('WRI Global Power Plant Database', 'https://datasets.wri.org/dataset/globalpowerplantdatabase') : null, osm(p.o))],
  };
}
