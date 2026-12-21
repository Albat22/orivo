/** Geometry helpers. Lengths are kilometres, the globe is a sphere, axes are earth-centred (x: 0°E, y: 90°E, z: north). */
export const R = 6371.0088;
export const D2R = Math.PI / 180;
export type V3 = [number, number, number];

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapLon = (l: number) => ((((l + 180) % 360) + 360) % 360) - 180;

export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export interface Frame { e: V3; n: V3; u: V3 }
/** East, north and up directions at a point. */
export function frame(lon: number, lat: number): Frame {
  const l = lon * D2R, p = lat * D2R, sl = Math.sin(l), cl = Math.cos(l), sp = Math.sin(p), cp = Math.cos(p);
  return { e: [-sl, cl, 0], n: [-sp * cl, -sp * sl, cp], u: [cp * cl, cp * sl, sp] };
}
export function toEcef(lon: number, lat: number, h = 0): V3 {
  const l = lon * D2R, p = lat * D2R, r = R + h, cp = Math.cos(p);
  return [r * cp * Math.cos(l), r * cp * Math.sin(l), r * Math.sin(p)];
}
export function toLonLat(p: V3): [number, number] {
  return [Math.atan2(p[1], p[0]) / D2R, Math.asin(clamp(p[2] / len(p), -1, 1)) / D2R];
}
export function distKm(aLon: number, aLat: number, bLon: number, bLat: number) {
  const s1 = Math.sin(((bLat - aLat) * D2R) / 2), s2 = Math.sin(((bLon - aLon) * D2R) / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s1 * s1 + Math.cos(aLat * D2R) * Math.cos(bLat * D2R) * s2 * s2)));
}
export function bearing(aLon: number, aLat: number, bLon: number, bLat: number) {
  const d = (bLon - aLon) * D2R, a = aLat * D2R, b = bLat * D2R;
  return Math.atan2(Math.sin(d) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d)) / D2R;
}
/** Point at fraction t on the great circle between two unit vectors. */
export function slerp(a: V3, b: V3, t: number): V3 {
  const w = Math.acos(clamp(dot(a, b), -1, 1));
  if (w < 1e-7) return a;
  const s = Math.sin(w), k0 = Math.sin((1 - t) * w) / s, k1 = Math.sin(t * w) / s;
  return [a[0] * k0 + b[0] * k1, a[1] * k0 + b[1] * k1, a[2] * k0 + b[2] * k1];
}
/** Web-mercator, 0..1 with y pointing south. */
export const mercX = (lon: number) => lon / 360 + 0.5;
export const mercY = (lat: number) => { const s = Math.sin(clamp(lat, -85.0511287, 85.0511287) * D2R); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
export const mercLat = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / D2R;

/** Column-major 4x4: projection * viewRotation (the eye sits at the origin, so there is no translation). */
export function viewProj(right: V3, up: V3, back: V3, fy: number, aspect: number, near: number, far: number): Float32Array {
  const fx = fy / aspect, a = (far + near) / (near - far), b = (2 * far * near) / (near - far);
  const m = new Float32Array(16);
  for (let i = 0; i < 3; i++) { m[i * 4] = fx * right[i]; m[i * 4 + 1] = fy * up[i]; m[i * 4 + 2] = a * back[i]; m[i * 4 + 3] = -back[i]; }
  m[14] = b;
  return m;
}
