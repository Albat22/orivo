import { L, nm } from './core/lang';
import type { Label } from './layers/labels';
import type { Srcs } from './store';

/** Where the oil of Iraq waits: in steel tanks above the ground, and in the rock it is found in. Both are layers of their own, see the keys in sections.ts. */
export type Src = string[];
/** a line of the map: its number, whether it brings oil in, takes it out, or both, and 1 when no source says so and we read it off the map */
export type Tie = [line: number, dir: 'in' | 'out' | 'both' | '', guess: 0 | 1, src: Src];
type Name = [ar: string, en: string];
export type Name2 = Name;
interface Place { id: string; ar: string; en: string; /** missing when no source says where it is */ at?: [number, number]; /** its number among the signs of its layer */ sym?: number; /** the point is only near the place */ rough?: 1; /** its number among the sites of the map */ site?: number; op?: [...Name, Src]; pipes: Tie[]; /** lines a source names that the map does not have */ more?: [...Name, Src][]; facts?: [...Name, Src][] }
export type Role = 'built' | 'designed' | 'supplied' | 'repaired' | 'expanded';
export interface Tank extends Place {
  holds: 'crude' | 'products' | 'lpg' | 'mixed'; st: string; y?: [number, Src]; /** how many */ n?: [number, Src]; /** barrels */ cap?: [number, Src];
  mk?: [ar: string, en: string, role: Role, year: number, what: Name | 0, src: Src][];
  /** tanks of one size: how many, m³ each, across and high in metres, year */ grp?: [n: number, m3: number, dia: number, h: number, year: number, src: Src][];
}
export interface Rock { ar: string; en: string; age?: Name; of?: Name; /** metres to the top, or from and to */ d?: number[]; thick?: number; por?: number; perm?: number; api?: number; s?: number; src: Src }
export interface Pool extends Place { gives: 'oil' | 'gas' | 'both'; st: string; found?: [year: number, ar: string, en: string, Src]; first?: [number, Src]; res?: [number, Src]; all?: [number, Src]; gas?: [number, Src]; rocks: Rock[] }
export interface GroundFile { date: string; src: Srcs; tanks: Tank[]; pools: Pool[] }
export type Kind = 'tank' | 'pool';
export const KEYS: Record<Kind, string> = { tank: 'og_tanks', pool: 'og_pools' };
/** the open tab of the section, or null when another panel is open */
export const groundOf = (panel: string | null): Kind | null => { const [k, t] = (panel ?? '').split(':'); return k !== 'ground' ? null : t === 'pool' ? 'pool' : 'tank'; };
export const M3 = 0.1589873;

export class Ground {
  private by = new Map<string, Tank | Pool>(); private on = new Map<number, { t: Kind; id: string; tie: Tie }[]>(); private site = new Map<number, { t: Kind; id: string }[]>();
  constructor(public f: GroundFile) {
    for (const [t, l] of [['tank', f.tanks], ['pool', f.pools]] as [Kind, (Tank | Pool)[]][]) for (const x of l) {
      this.by.set(t + x.id, x); if (x.site !== undefined) this.site.set(x.site, [...(this.site.get(x.site) ?? []), { t, id: x.id }]);
      for (const tie of x.pipes) this.on.set(tie[0], [...(this.on.get(tie[0]) ?? []), { t, id: x.id, tie }]);
    }
  }
  tank(id: string) { return this.by.get('tank' + id) as Tank | undefined; }
  pool(id: string) { return this.by.get('pool' + id) as Pool | undefined; }
  get(t: Kind, id: string) { return this.by.get(t + id); }
  list(t: Kind): (Tank | Pool)[] { return t === 'tank' ? this.f.tanks : this.f.pools; }
  /** the one a sign of the map stands for */
  signed(t: Kind, i: number) { return this.list(t).find((x) => x.sym === i); }
  /** the tanks and reservoirs a line serves, and those that stand on a site of the map */
  ofLine(i: number) { return this.on.get(i) ?? []; }
  ofSite(i: number) { return this.site.get(i) ?? []; }
  labels(t: Kind): Label[] { return this.list(t).filter((x) => x.at).map((x, k): Label => ({ t: nm(x), lon: x.at![0], lat: x.at![1], style: 'sign', pri: -3 + k * 0.02, max: size(x) > 0.5 ? 3200 : size(x) > 0.15 ? 2000 : 1100, sel: { t, id: x.id } })); }
}
/** how large a thing is among its own kind, 0 to 1: it decides the size of the sign and how far off it is seen */
export const size = (x: Tank | Pool) => ('holds' in x ? Math.min(1, (x.cap?.[0] ?? 0) / 12e6) : Math.min(1, (x.res?.[0] ?? x.all?.[0] ?? 0) / 15e9));
export const holdsOf = (k: Tank['holds']) => ({ crude: L('نفط خام', 'Crude oil'), products: L('مشتقات نفطية', 'Oil products'), lpg: L('غاز سائل', 'Liquefied petroleum gas'), mixed: L('نفط خام ومشتقات', 'Crude oil and products') })[k];
export const givesOf = (k: Pool['gives']) => ({ oil: L('نفط', 'Oil'), gas: L('غاز', 'Gas'), both: L('نفط وغاز', 'Oil and gas') })[k];
export const stateOf = (k: string) => ({ operating: L('عامل', 'Operating'), construction: L('قيد الإنشاء', 'Under construction'), planned: L('مخطط', 'Planned'), damaged: L('متضرر', 'Damaged'), idle: L('متوقف', 'Idle'), producing: L('منتج', 'Producing'), development: L('قيد التطوير', 'In development'), discovered: L('مكتشف غير مطوّر', 'Discovered, not developed') })[k] ?? '';
