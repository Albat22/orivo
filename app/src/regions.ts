import defs from './regions.json';
import type { View } from './globe/camera';

/** Which part of the world is loaded. The atlas opens with Iraq alone, so that it is light; the heavy files exist once for each region, see tools/build_data.py */
export type RegionId = keyof typeof defs;
export interface Region { id: RegionId; ar: string; en: string; /** its name inside an English sentence */ of: string; note?: string[]; view: View; cc: Set<string> }
export const REGIONS = Object.fromEntries(Object.entries(defs).map(([id, d]) => [id, { ...d, id, view: { lon: d.view[0], lat: d.view[1], range: d.view[2], tilt: d.view[3], heading: 0 }, cc: new Set(d.cc) }])) as Record<RegionId, Region>;
/** the smallest region that has a country */
export const regionOf = (a3: string): RegionId => Object.values(REGIONS).find((r) => r.cc.has(a3))?.id ?? 'all';
/** what an address needs. Links from before there were regions show the whole world, unless they look at Iraq */
export function regionIn(hash: string): RegionId {
  const q = new URLSearchParams(hash.replace(/^#/, '')), r = q.get('r'), v = q.get('v')?.split(',').map(Number);
  if (r && r in REGIONS) return r as RegionId;
  if (!v || v.length < 5 || q.get('l') === 'exports') return 'irq';
  const c = q.get('c');
  return (!c || c === 'IRQ') && v[0] > 38 && v[0] < 50 && v[1] > 28 && v[1] < 38 && v[2] < 4000 ? 'irq' : 'all';
}
