import { R } from '../core/geo';
/** Shared shader code. Every layer places itself through geoRel(), so all of them sit on the same relief. */
export const COMMON = `
#define PI 3.14159265358979
const float R = ${R.toFixed(4)};
uniform mat4 uVP; uniform vec3 uEye; uniform vec3 uSun; uniform float uExag, uTime, uNight, uDark;
// The built-in sine is off by up to 5e-5 on some graphics chips, which is 300 m on the ground. Everything that is placed on the map uses these:
// sn for angles up to a right angle, sc for (sine, cosine) of angles up to half a turn
float sn(float x){ float q = x * x; return x * (1. - q / 6. * (1. - q / 20. * (1. - q / 42. * (1. - q / 72. * (1. - q / 110. * (1. - q / 156.)))))); }
vec2 sc(float x){ float a = sn(x * .5), b = sn(PI * .5 - abs(x * .5)); return vec2(2. * a * b, 1. - 2. * a * a); }
`;

/** Position relative to the eye of the point (d = dlon, dlat in radians) from an origin with frame E, N, U.
 *  Written with half-angle sines so that metre-sized offsets survive 32-bit floats. */
export const GEO = `
vec3 geoRel(vec2 d, float s0, float c0, vec3 E, vec3 N, vec3 U, vec3 oc, float h, out vec3 up){
  vec2 l = sc(d.x); float sh = sn(d.x * .5), sp = sc(d.y).x, sq = sn(d.y * .5), sl = l.x;
  float cphi = c0 * (1. - 2. * sq * sq) - s0 * sp, k = 2. * sh * sh;
  float e = cphi * sl, n = sp + cphi * s0 * k, u = -2. * sq * sq - cphi * c0 * k;
  vec3 t = E * e + N * n + U * u;
  up = t + U;
  return oc + t * R + up * h;
}`;

/** Height and slope lookups: streamed tiles where they are loaded, the bundled elevation model elsewhere. */
export const HEIGHT = `
uniform sampler2DArray uGeo; uniform sampler2D uGeoSlots, uDemW, uDemG; uniform float uGS, uGL, uGeoMin, uGeoMax;
float hdec(vec4 t){ return (t.b * 65280. + t.a * 255.) / 65535. * 9500. - 500.; }
float hbil(sampler2D s, vec2 p, ivec2 mx){
  vec2 f = floor(p), r = p - f; ivec2 i = ivec2(f), lo = ivec2(0);
  float a = hdec(texelFetch(s, clamp(i, lo, mx), 0)), b = hdec(texelFetch(s, clamp(i + ivec2(1,0), lo, mx), 0));
  float c = hdec(texelFetch(s, clamp(i + ivec2(0,1), lo, mx), 0)), d = hdec(texelFetch(s, clamp(i + ivec2(1,1), lo, mx), 0));
  return mix(mix(a, b, r.x), mix(c, d, r.x), r.y);
}
float gulfIn(vec2 ll){ vec2 a = min(ll - vec2(35., 22.), vec2(60., 38.) - ll); return smoothstep(0., .8, min(a.x, a.y)); }
float baseH(vec2 ll){
  float h = hbil(uDemW, vec2((ll.x + 180.) * 4., (90. - ll.y) * 4.), ivec2(1440, 720)), g = gulfIn(ll);
  return g > 0. ? mix(h, hbil(uDemG, vec2(ll.x - 35., 38. - ll.y) * 25., ivec2(625, 400)), g) : h;
}
// tile: whole tile index at level z, f: position inside it. Walks from level "want" to coarser ones until opaque.
float heightAt(vec2 tile, vec2 f, float z, float want, vec2 ll){
  float acc = 0., left = 1.;
  for (float L = min(floor(want), uGeoMax); L >= max(uGeoMin, floor(want) - 4.); L -= 1.) {
    float k = exp2(L - z); vec2 c = tile * k; vec2 T = floor(c + f * k); vec2 q = (c - T) + f * k;
    vec2 sl = mod(T, uGS); vec4 s = texelFetch(uGeoSlots, ivec2(sl.y * uGS + sl.x, mod(L, uGL)), 0);   // see TileCache
    if (s.w > 0. && s.x == T.x && s.y == T.y && s.z == L) {
      vec2 p = clamp(q * 256. - .5, 0., 254.999), fl = floor(p), r = p - fl; ivec3 b = ivec3(ivec2(fl), int(s.w) - 1); s.w = min(1., fract(s.w) * 1.002);
      float h = mix(mix(hdec(texelFetch(uGeo, b, 0)), hdec(texelFetch(uGeo, b + ivec3(1,0,0), 0)), r.x),
                    mix(hdec(texelFetch(uGeo, b + ivec3(0,1,0), 0)), hdec(texelFetch(uGeo, b + ivec3(1,1,0), 0)), r.x), r.y);
      acc += left * s.w * h; left *= 1. - s.w;
      if (left < .01) return acc;
    }
  }
  return acc + left * baseH(ll);
}
float mercY(float lat){ float s = sn(clamp(lat, -1.4844, 1.4844)); return .5 - log((1. + s) / (1. - s)) / (4. * PI); }
/** height in km, already exaggerated, for a point given in radians and seen from dist km */
float liftKm(vec2 lonlat, float dist, float px){
  vec2 ll = lonlat * 180. / PI; ll.x = mod(ll.x + 180., 360.) - 180.;
  float want = log2(40075. * cos(lonlat.y) * px / (256. * max(dist, .1))) - .5;
  float z = 6.; vec2 m = vec2(ll.x / 360. + .5, mercY(lonlat.y)) * 64.; vec2 t = floor(m);
  return max(0., heightAt(t, m - t, z, want, ll)) * .001 * uExag;
}`;

/** Single scattering in a slightly thickened atmosphere (after O'Neil). Units: globe radii. */
export const ATMO = `
const float AT = 1.022, AH = .0055;
const vec3 RAY = vec3(5.8, 13.5, 33.1) * .001 * 58.;  // rayleigh, scaled to the thicker shell
const float MIE = .0055 * 58.;
float od(float h, float mu){ // optical depth from height h towards a direction with cosine mu, planet shadow included
  float x = 1. - max(mu, -.25);
  return exp(-h / AH) * AH * exp(-.00287 + x * (.459 + x * (3.83 + x * (-6.8 + x * 5.25)))) * 1.1;
}
vec3 sunTrans(float h, float mu){ return exp(-(RAY + MIE) * od(h, mu)); }
// light scattered towards the eye along p0 -> p0 + d * t1; trans returns what survives of the light behind
vec3 scatter(vec3 p0, vec3 d, float t0, float t1, vec3 sun, int steps, out vec3 trans){
  float dt = (t1 - t0) / float(steps), dep = 0.; vec3 R3 = vec3(0.); float M = 0.; vec3 Ms = vec3(0.);
  for (int i = 0; i < steps; i++) {
    vec3 p = p0 + d * (t0 + dt * (float(i) + .5)); float r = length(p), h = max(r - 1., 0.), mu = dot(p, sun) / r;
    float den = exp(-h / AH) * dt; dep += den;
    vec3 a = sunTrans(h, mu) * exp(-(RAY + MIE) * (dep - den * .5)) * smoothstep(-.22, .02, mu) * den;
    R3 += a; Ms += a;
  }
  float c = dot(d, sun), g = .76;
  float pr = .75 * (1. + c * c), pm = 1.5 * (1. - g * g) / (2. + g * g) * (1. + c * c) / pow(1. + g * g - 2. * g * c, 1.5);
  trans = exp(-(RAY + MIE) * dep);
  return (R3 * RAY * pr + Ms * MIE * pm) * 1.15;
}
vec2 shell(vec3 o, vec3 d, float r){ float b = dot(o, d), q = b * b - dot(o, o) + r * r; if (q < 0.) return vec2(1., -1.); q = sqrt(q); return vec2(-b - q, -b + q); }
vec3 tone(vec3 c){ c = max(c, 0.); c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
`;
