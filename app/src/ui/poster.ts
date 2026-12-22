import type { App } from '../app';
import { L, airy, lang, nm } from '../core/lang';
import { SUBC } from '../style';
import type { Card } from './cards';
import { rgb } from './cards';
import { h, icon, kms, n1, big, num } from './dom';

/** A 1080 × 1350 still of what is on the map now, ready for Instagram. */
export async function poster(app: App): Promise<Card> {
  const W = 1080, H = 1350, box = h('div'), rtl = lang === 'ar', edge = rtl ? W - 64 : 64, on = rtl ? -1 : 1;   // text starts at `edge` and runs in the direction `on`
  const make = async () => {
    const ink = app.look.dark ? '0,0,0' : '4,18,22', map = await app.scene.still2d(W / 2, H / 2, 2), c = document.createElement('canvas'), x = c.getContext('2d')!;
    c.width = W; c.height = H; x.drawImage(map, 0, 0, W, H);
    let g = x.createLinearGradient(0, 0, 0, 430); g.addColorStop(0, `rgba(${ink},.92)`); g.addColorStop(1, `rgba(${ink},0)`); x.fillStyle = g; x.fillRect(0, 0, W, 430);
    g = x.createLinearGradient(0, H - 330, 0, H); g.addColorStop(0, `rgba(${ink},0)`); g.addColorStop(0.75, `rgba(${ink},.92)`); x.fillStyle = g; x.fillRect(0, H - 330, W, 330);
    x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = rtl ? 'right' : 'left'; x.fillStyle = '#f4efe4';
    const [t0, s] = headline(app), t = airy(t0), K = "'Reem Kufi Variable'", R = "'Readex Pro Variable'";
    let size = 88; do { x.font = `500 ${size}px ${K}`; size -= 4; } while (x.measureText(t).width > W - 130 && size > 44);
    x.fillText(t, edge, 150);
    x.font = `350 32px ${R}`; x.fillStyle = '#d9dfd8'; wrap(x, s, W - 128).slice(0, 3).forEach((l, i) => x.fillText(l, edge, 212 + i * 50));
    const T = app.totals(); let X = edge;
    if (app.lens !== 'flares' && app.lined) [L('نفط', 'Oil'), L('غاز', 'Gas'), L('مكثفات', 'Condensate')].forEach((n, i) => { if (!app.look.subs[i] || !T.sub[i]) return; x.fillStyle = rgb(SUBC[i]); x.fillRect(rtl ? X - 44 : X, H - 140, 44, 8); x.fillStyle = '#f4efe4'; x.font = `400 27px ${R}`; const l = `${n} ${kms(T.sub[i])}`; x.fillText(l, X + on * 58, H - 126); X += on * (58 + x.measureText(l).width + 44); });
    x.font = `600 46px ${K}`; x.fillStyle = '#f4efe4'; x.fillText(L('أوريفو', 'Orivo'), edge, H - 50);
    x.font = `300 19px ${R}`; x.fillStyle = '#a9b8b6'; x.direction = 'ltr'; x.textAlign = rtl ? 'left' : 'right'; x.fillText('© OpenStreetMap contributors · Global Energy Monitor · NASA' + (app.scene.terrain.stream.source.id === 'eox' && !app.look.dark ? ' · EOX' : '') + (app.lens === 'flares' ? ' · World Bank' : ''), W - edge, H - 54);
    const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/png')), url = URL.createObjectURL(blob), file = new File([blob], 'orivo.png', { type: 'image/png' });
    const share = navigator.canShare?.({ files: [file] });
    box.replaceChildren(h('img.poster', { src: url, alt: L(`ملصق: ${t}`, `Poster: ${t}`) }), h('div.acts', null, share && h('button.main', { onclick: () => navigator.share({ files: [file] }).catch(() => {}) }, icon('share', 18), L('شارك الصورة', 'Share the picture')), h('a', { href: url, download: 'orivo.png', class: 'dl' }, h('button', { class: share ? '' : 'main' }, L('نزّل الصورة', 'Download'))), h('button', { onclick: () => { box.replaceChildren(h('p', null, L('أرسم من جديد…', 'Drawing again…'))); make(); } }, L('أعد الرسم', 'Draw again'))));
  };
  box.append(h('div.poster'), h('p', null, L('أرسم الملصق…', 'Drawing the poster…')));
  setTimeout(() => make().catch(() => box.replaceChildren(h('p', null, L('تعذّر رسم الملصق على هذا الجهاز. جرّب مرة أخرى بعد إغلاق تبويبات أخرى.', 'This device could not draw the poster. Close some other tabs and try again.')))), 450);
  return { kind: L('ملصق', 'Poster'), title: L('صورة لما تراه الآن', 'A picture of what you see now'), body: [box, h('p.fine', null, L('مقاس 1080×1350 مناسب لإنستغرام. حرّك الخريطة أو غيّر العدسة ثم أعد الرسم.', '1080×1350, the right size for Instagram. Move the map or change the lens, then draw again.'))] };
}
function headline(app: App): [string, string] {
  const st = app.store, c = app.country ? st.country.get(app.country)! : null, T = app.totals(), g = st.geo, y = app.flareYear;
  const w = c && nm(c);
  switch (app.lens) {
    case 'flares': { const v = n1((c ? c.fl : g.flareWorld)[y]); return [w ? L(`مشاعل ${w}`, `Gas flares of ${w}`) : L('مشاعل الغاز', 'Gas flares'), L(`${v} مليار متر مكعب من الغاز أُحرقت في ${2015 + y}${c ? '' : ' حول العالم'}.`, `${v} billion cubic metres of gas burned in ${2015 + y}${c ? '' : ' around the world'}.`)]; }
    case 'exports': { const e = st.content.exports; return [L('إلى أين يذهب نفط البصرة', 'Where Basra’s oil goes'), L(`${big(e.total.bpd)} برميل في اليوم غادرت العراق في ${e.year}.`, `${big(e.total.bpd)} barrels a day left Iraq in ${e.year}.`)]; }
    case 'prod': return [L('من ينتج النفط والغاز', 'Who produces the oil and gas'), L('كل عمود حقل، وارتفاعه بقدر إنتاجه اليومي.', 'Each column is a field, as tall as its daily output.')];
    case 'time': return [L(`الشبكة في ${app.year}`, `The network in ${app.year}`), L(`${num(T.km)} كم من الخطوط معروفة السنة.`, `${num(T.km)} km of lines whose year is known.`)];
    case 'next': return [L('خطوط لم تُفتح بعد', 'Lines still to open'), L(`${num(T.life[1])} كم قيد الإنشاء و${num(T.life[2])} كم مقترحة.`, `${num(T.life[1])} km under construction and ${num(T.life[2])} km proposed.`)];
    default: if (!app.lined) return [w ? L(`آبار وحقول ${w}`, `Wells and fields of ${w}`) : L('آبار النفط والغاز', 'Oil and gas wells'), L('البرتقالي نفط، والأزرق غاز، والأبيض حقول فيها الاثنان.', 'Amber is oil, blue is gas, white is a field with both.')];
      return [w ? L(`شبكة ${w}`, `The network of ${w}`) : L('شبكة النفط والغاز', 'The oil and gas network'), L(`${num(T.km)} كم من الخطوط${c ? '' : ` في ${T.countries} دولة`}.`, `${num(T.km)} km of lines${c ? '' : ` in ${T.countries} countries`}.`)];
  }
}
function wrap(x: CanvasRenderingContext2D, s: string, w: number) { const o: string[] = []; let l = ''; for (const p of s.split(' ')) { if (x.measureText(l + ' ' + p).width > w && l) { o.push(l); l = p; } else l = l ? l + ' ' + p : p; } if (l) o.push(l); return o; }
