import { loadJson } from './pack';

/** Two languages side by side. The atlas is written in Arabic; English brings its dictionary on first use. */
export type Lang = 'ar' | 'en';
export let lang: Lang = 'ar';
let dict: Record<string, string> = {};

/** words of the interface */
/** the display face has a narrow space, which Latin words need wider; canvases draw it twice */
export const airy = (t: string) => (lang === 'en' ? t.replace(/ /g, '  ') : t);
export const L = (ar: string, en: string) => (lang === 'ar' ? ar : en);
/** words of the data files: notes, facts, news */
export const tr = (s: string) => (lang === 'ar' ? s : (dict[s] ?? s));
/** a thing that carries both names */
export const nm = (o: { ar: string; en?: string }) => (lang === 'en' && o.en ? o.en : o.ar);
/** its name in the other language, '' where it is the same */
export const nm2 = (o: { ar: string; en?: string }) => { const t = lang === 'en' ? o.ar : (o.en ?? ''); return t === nm(o) ? '' : t; };
/** a fixed list of [Arabic, English] read by its number */
export const list = (a: [string, string][]) => (i: number | string) => L(...a[+i]);
/** order of names in the language on screen */
export const byName = (a: string, b: string) => a.localeCompare(b, lang);

/** Şanlıurfa, Ḩumrānī: both faces keep these letters in files of their own, which the map has to have before it draws a name */
const letters = () => Promise.all(["500 20px 'Reem Kufi Variable'", "400 14px 'Readex Pro Variable'"].map((f) => document.fonts.load(f, 'āşḨ'))).catch(() => {});
export async function setLang(l: Lang) {
  if (l === 'en') [dict] = await Promise.all([loadJson<Record<string, string>>('en'), letters()]);
  lang = l;
  const e = document.documentElement; e.lang = l; e.dir = l === 'ar' ? 'rtl' : 'ltr';
}
const KEY = 'orivo.lang';
export const keepLang = (l: Lang) => { try { localStorage.setItem(KEY, l); } catch { /* private window */ } };
/** the first line of the page has settled it already: the link, the last choice, or what the visitor's device speaks (index.html) */
export const keptLang = (): Lang => (document.documentElement.lang === 'en' ? 'en' : 'ar');

/** kilometres everywhere, or miles for whoever asks for them. The choice is kept on this device */
const UNIT = 'orivo.miles';
export let miles = false; try { miles = localStorage.getItem(UNIT) === '1'; } catch { /* private window */ }
export function setMiles(on: boolean) { miles = on; try { localStorage.setItem(UNIT, on ? '1' : '0'); } catch { /* private window */ } }
/** a distance in the unit on screen */
export const far = (km: number) => (miles ? km / 1.609344 : km);
/** words that stand beside such a number */
export const U = (ar: string, en: string) => (miles ? L(ar.replace('كم', 'ميل'), en.replace(/\bkm\b/, 'miles')) : L(ar, en));
