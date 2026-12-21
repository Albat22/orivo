import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../app/src/core/geo.ts';

const near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} ≉ ${b}`);

test('distance and bearing', () => {
  near(g.distKm(44.366, 33.315, 47.783, 30.508), 449, 6);        // Baghdad – Basra
  near(g.distKm(179.9, 0, -179.9, 0), 22.24, 0.05);              // across the date line
  near(g.bearing(0, 0, 0, 10), 0, 1e-9); near(g.bearing(0, 0, 10, 0), 90, 1e-9);
});
test('positions survive the round trip', () => {
  for (const [lon, lat] of [[47.8, 30.5], [-122, -51], [179.99, 0], [0, 89]]) { const [x, y] = g.toLonLat(g.toEcef(lon, lat, 12)); near(x, lon, 1e-9); near(y, lat, 1e-9); }
  for (const lat of [-80, -12.3, 0, 45, 84]) near(g.mercLat(g.mercY(lat)), lat, 1e-9);
});
test('longitudes wrap', () => { assert.equal(g.wrapLon(190), -170); assert.equal(g.wrapLon(-190), 170); assert.equal(g.wrapLon(360), 0); });
test('slerp stays on the sphere and halves the way', () => {
  const m = g.slerp(g.norm(g.toEcef(0, 0)), g.norm(g.toEcef(90, 0)), 0.5); near(g.len(m), 1, 1e-12); near(g.toLonLat(m)[0], 45, 1e-9);
});
