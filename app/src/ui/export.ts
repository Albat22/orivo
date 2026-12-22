import type { App } from '../app';
import { L, airy, lang, far, U } from '../core/lang';
import { lifeOf, subOf } from '../store';
import { SUBC } from '../style';
import { inches, sizeOf, type Size } from '../size';
import { ART, sizeArt } from './size';
import { num } from './dom';

/** Files a person takes away: a route for Google Earth or a GIS program, a table for a spreadsheet, a picture of the pipe's sizes. */
const CREDIT = '© OpenStreetMap contributors (ODbL 1.0); Global Energy Monitor (CC BY 4.0) — Orivo';
export function give(name: string, data: Blob) { const u = URL.createObjectURL(data), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); }
const plain = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'orivo';
const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export async function routeOf(app: App, i: number, kind: 'kml' | 'geojson') {
  const st = app.store; await st.loadFull();
  const P = st.pipes, p = st.paths(i).filter((l) => l.length > 1).map((l) => l.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)])), s = sizeOf(P, i), name = st.name(i);
  const info: [string, string | number][] = [[L('المادة', 'Type'), subOf(P.s[i])], [L('الحالة', 'Status'), lifeOf(P.l[i])], [L('الطول، كم', 'Length, km'), st.long(i)], ...(s ? [[L('القطر، عقدة', 'Diameter, inches'), inches(s)]] as [string, string][] : []), ...(P.y[i] ? [[L('السنة', 'Year'), P.y[i]]] as [string, number][] : []), [L('المصدر', 'Source'), CREDIT]];
  if (kind === 'geojson') return give(`${plain(name)}.geojson`, new Blob([JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name, ...Object.fromEntries(info) }, geometry: { type: 'MultiLineString', coordinates: p } }] })], { type: 'application/geo+json' }));
  const c = SUBC[+P.s[i]].map((v) => v.toString(16).padStart(2, '0')).reverse().join('');
  give(`${plain(name)}.kml`, new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(name)}</name><Style id="l"><LineStyle><color>ff${c}</color><width>4</width></LineStyle></Style><Placemark><name>${xml(name)}</name><description>${xml(info.map(([k, v]) => `${k}: ${v}`).join('\n'))}</description><styleUrl>#l</styleUrl><MultiGeometry>${p.map((l) => `<LineString><tessellate>1</tessellate><coordinates>${l.map((q) => q.join(',')).join(' ')}</coordinates></LineString>`).join('')}</MultiGeometry></Placemark></Document></kml>`], { type: 'application/vnd.google-earth.kml+xml' }));
}

export async function csvOf(app: App, ids: number[], cc: string | null) {
  const st = app.store, P = st.pipes, m = await st.more(), q = (v: unknown) => { let s = String(v ?? ''); if (/^[=+@\t]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = [L('الاسم', 'Name'), L('الاسم الآخر', 'Other name'), L('المادة', 'Type'), L('الحالة', 'Status'), L('البلدان', 'Countries'), cc ? L(`الطول داخل ${st.land(cc)}، كم`, `Length in ${st.land(cc)}, km`) : null, L('الطول، كم', 'Length, km'), L('القطر، عقدة', 'Diameter, inches'), L('القطر الخارجي، مم', 'Outer diameter, mm'), L('السعة، برميل/يوم', 'Capacity, barrels/day'), L('السعة، مليار م³/سنة', 'Capacity, billion m³/year'), L('السنة', 'Year'), L('المالك', 'Owner'), L('رقمه لدى GEM', 'GEM ID')].filter((x) => x !== null);
  const rows = ids.map((i) => { const g = P.g[i] ? m.gem[P.g[i][0]] : undefined, s = sizeOf(P, i); return [st.name(i), st.alt(i), subOf(P.s[i]), lifeOf(P.l[i]), st.countries(i).map((c) => st.land(c)).join(' / '), ...(cc ? [st.long(i, cc)] : []), st.long(i), s ? s.v.map((x) => (s.unit === 'mm' ? Math.round(x / 25.4) : x)).join(' / ') : '', s ? s.od.map(Math.round).join(' / ') : '', g?.fuel !== 'Gas' ? g?.boed : '', g?.bcm, P.y[i] || '', g?.own, g?.pid].map(q).join(','); });
  give(`orivo-${cc ?? 'lines'}.csv`, new Blob(['\ufeff', head.map(q).join(','), '\n', rows.join('\n'), '\n', q(CREDIT), '\n'], { type: 'text/csv;charset=utf-8' }));   // the mark at the start makes Excel read Arabic
}

/** 1080 × 1080: length, diameter, width and the drawing, ready to post */
export async function drawingOf(app: App, i: number) {
  const st = app.store, P = st.pipes, s = sizeOf(P, i) as Size, W = 1080, c = document.createElement('canvas'), x = c.getContext('2d')!, rtl = lang === 'ar', edge = rtl ? W - 72 : 72, on = rtl ? -1 : 1, K = "'Reem Kufi Variable'", R = "'Readex Pro Variable'", rgb = `rgb(${SUBC[+P.s[i]].join(',')})`;
  c.width = c.height = W; x.fillStyle = '#0a1a1e'; x.fillRect(0, 0, W, W);
  x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = rtl ? 'right' : 'left';
  x.fillStyle = rgb; x.fillRect(rtl ? edge - 90 : edge, 84, 90, 10); x.fillStyle = '#a9b8b6'; x.font = `400 32px ${R}`; x.fillText(`${subOf(P.s[i])} · ${lifeOf(P.l[i])}`, edge + on * 112, 100);
  let z = 76; const name = airy(st.name(i)); do { x.font = `500 ${z}px ${K}`; z -= 3; } while (x.measureText(name).width > W - 144 && z > 34); x.fillStyle = '#f4efe4'; x.fillText(name, edge, 200);
  const span = (v: number[], f: (n: number) => string) => (v.length > 1 && f(v[0]) !== f(v[v.length - 1]) ? `${f(v[0])}–${f(v[v.length - 1])}` : f(v[v.length - 1])), m = s.od[s.od.length - 1] >= 1000, v = s.unit === 'in' ? s.v : s.v.map((n) => Math.round(n / 25.4));
  ([[num(Math.round(far(st.long(i)) * 10) / 10), U('كم طولًا', 'km long')], [span(v, String), L('عقدة قطرًا', 'inches in diameter')], [span(s.od, (n) => (m ? (n / 1000).toFixed(2).replace(/0$/, '') : String(Math.round(n / 10)))), m ? L('متر عرضًا', 'metres wide') : L('سم عرضًا', 'cm wide')]] as const).forEach(([a, b], k) => { const X = edge + on * k * 318; let f = 92; do { x.font = `500 ${f}px ${K}`; f -= 3; } while (x.measureText(a).width > 296 && f > 40); x.fillStyle = '#f4efe4'; x.fillText(a, X, 352); x.font = `400 30px ${R}`; x.fillStyle = '#a9b8b6'; x.fillText(b, X, 402); });
  const art = sizeArt(s.od, rgb, false, { ink: '#0a1a1e', steel: ['#24434a', '#7d918f', '#24434a', '#10262b'], line: '#35575e', mut: '#a9b8b6', gyp: '#f4efe4' }), k = (W - 100) / ART.w;
  art.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); art.setAttribute('width', String(ART.w * k)); art.setAttribute('height', String(ART.h * k));
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(art)); await im.decode(); x.drawImage(im, 50, 500, ART.w * k, ART.h * k);
  x.font = `600 48px ${K}`; x.fillStyle = '#f4efe4'; x.fillText(L('أوريفو', 'Orivo'), edge, W - 62);
  x.font = `300 21px ${R}`; x.fillStyle = '#a9b8b6'; x.direction = 'ltr'; x.textAlign = rtl ? 'left' : 'right'; x.fillText('© OpenStreetMap contributors · Global Energy Monitor', W - edge, W - 66);
  give(`${plain(st.name(i))}.png`, await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/png')));
}
