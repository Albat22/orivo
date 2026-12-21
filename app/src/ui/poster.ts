import { LENSES, type App } from '../app';
import { SUBC } from '../style';
import type { Card } from './cards';
import { rgb } from './cards';
import { h, icon, n1, big, num } from './dom';

/** A 1080 × 1350 still of what is on the map now, ready for Instagram. */
export async function poster(app: App): Promise<Card> {
  const W = 1080, H = 1350, box = h('div'), sel = app.sel;
  void sel;
  const make = async () => {
    const ink = app.look.dark ? '0,0,0' : '4,18,22', map = await app.scene.still2d(W / 2, H / 2, 2), c = document.createElement('canvas'), x = c.getContext('2d')!;
    c.width = W; c.height = H; x.drawImage(map, 0, 0, W, H);
    let g = x.createLinearGradient(0, 0, 0, 430); g.addColorStop(0, `rgba(${ink},.92)`); g.addColorStop(1, `rgba(${ink},0)`); x.fillStyle = g; x.fillRect(0, 0, W, 430);
    g = x.createLinearGradient(0, H - 330, 0, H); g.addColorStop(0, `rgba(${ink},0)`); g.addColorStop(0.75, `rgba(${ink},.92)`); x.fillStyle = g; x.fillRect(0, H - 330, W, 330);
    x.direction = 'rtl'; x.textAlign = 'right'; x.fillStyle = '#f4efe4';
    const [t, s] = headline(app), K = "'Reem Kufi Variable'", R = "'Readex Pro Variable'";
    let size = 88; do { x.font = `500 ${size}px ${K}`; size -= 4; } while (x.measureText(t).width > W - 130 && size > 44);
    x.fillText(t, W - 64, 150);
    x.font = `350 32px ${R}`; x.fillStyle = '#d9dfd8'; wrap(x, s, W - 128).slice(0, 3).forEach((l, i) => x.fillText(l, W - 64, 212 + i * 50));
    const T = app.totals(); let X = W - 64;
    if (app.lens !== 'flares') ['نفط', 'غاز', 'مكثفات'].forEach((n, i) => { if (!app.look.subs[i] || !T.sub[i]) return; x.fillStyle = rgb(SUBC[i]); x.fillRect(X - 44, H - 140, 44, 8); x.fillStyle = '#f4efe4'; x.font = `400 27px ${R}`; const l = `${n} ${num(T.sub[i])} كم`; x.fillText(l, X - 58, H - 126); X -= 58 + x.measureText(l).width + 44; });
    x.font = `600 46px ${K}`; x.fillStyle = '#f4efe4'; x.fillText('أوريفو', W - 64, H - 50);
    x.font = `300 19px ${R}`; x.fillStyle = '#a9b8b6'; x.direction = 'ltr'; x.textAlign = 'left'; x.fillText('© OpenStreetMap contributors · Global Energy Monitor · NASA' + (app.scene.terrain.stream.source.id === 'eox' && !app.look.dark ? ' · EOX' : '') + (app.lens === 'flares' ? ' · World Bank' : ''), 64, H - 54);
    const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/png')), url = URL.createObjectURL(blob), file = new File([blob], 'orivo.png', { type: 'image/png' });
    const share = navigator.canShare?.({ files: [file] });
    box.replaceChildren(h('img.poster', { src: url, alt: `ملصق: ${t}` }), h('div.acts', null, share && h('button.main', { onclick: () => navigator.share({ files: [file] }).catch(() => {}) }, icon('share', 18), 'شارك الصورة'), h('a', { href: url, download: 'orivo.png', class: 'dl' }, h('button', { class: share ? '' : 'main' }, 'نزّل الصورة')), h('button', { onclick: () => { box.replaceChildren(h('p', null, 'أرسم من جديد…')); make(); } }, 'أعد الرسم')));
  };
  box.append(h('div.poster'), h('p', null, 'أرسم الملصق…'));
  setTimeout(() => make().catch(() => box.replaceChildren(h('p', null, 'تعذّر رسم الملصق على هذا الجهاز. جرّب مرة أخرى بعد إغلاق تبويبات أخرى.'))), 450);
  return { kind: 'ملصق', title: 'صورة لما تراه الآن', body: [box, h('p.fine', null, 'مقاس 1080×1350 مناسب لإنستغرام. حرّك الخريطة أو غيّر العدسة ثم أعد الرسم.')] };
}
function headline(app: App): [string, string] {
  const st = app.store, c = app.country ? st.country.get(app.country)! : null, T = app.totals(), g = st.geo, y = app.flareYear;
  switch (app.lens) {
    case 'flares': return [c ? `مشاعل ${c.ar}` : 'مشاعل الغاز', `${n1((c ? c.fl : g.flareWorld)[y])} مليار متر مكعب من الغاز أُحرقت في ${2015 + y}${c ? '' : ' حول العالم'}.`];
    case 'exports': return ['إلى أين يذهب نفط البصرة', `${big(st.content.exports.total.bpd)} برميل في اليوم غادرت العراق في ${st.content.exports.year}.`];
    case 'prod': return ['من ينتج النفط والغاز', 'كل عمود حقل، وارتفاعه بقدر إنتاجه اليومي.'];
    case 'time': return [`الشبكة في ${app.year}`, `${num(T.km)} كم من الخطوط معروفة السنة.`];
    case 'next': return ['خطوط لم تُفتح بعد', `${num(T.life[1])} كم قيد الإنشاء و${num(T.life[2])} كم مقترحة.`];
    default: return [c ? `شبكة ${c.ar}` : 'شبكة النفط والغاز', `${num(T.km)} كم من الخطوط${c ? '' : ` في ${T.countries} دولة`}.`];
  }
}
function wrap(x: CanvasRenderingContext2D, s: string, w: number) { const o: string[] = []; let l = ''; for (const p of s.split(' ')) { if (x.measureText(l + ' ' + p).width > w && l) { o.push(l); l = p; } else l = l ? l + ' ' + p : p; } if (l) o.push(l); return o; }
export { LENSES };
