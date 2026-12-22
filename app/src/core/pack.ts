/** Loads the deflated JSON and binary packs written by tools/build_data.py. */
type Typed = Float32Array | Uint32Array | Uint16Array | Int16Array | Uint8Array | Int8Array;
export type Pack = Record<string, Typed>;
const TYPES: Record<string, any> = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array, int16: Int16Array, uint8: Uint8Array, int8: Int8Array };

export const progress = { total: 0, done: 0, on: () => {} };

declare const __DATA__: Record<string, string> | undefined;   // file → short hash of its content, see vite.config.ts
/** Where a data file is. The address changes with the content, so a copy kept from an earlier release is never taken for it. */
export const dataUrl = (file: string) => { const v = typeof __DATA__ === 'undefined' ? '' : __DATA__[file]; return `data/${file}${v ? `?v=${v}` : ''}`; };

/** The first release kept its data under bare addresses, and its worker, still in charge when this release first opens, looks past the ?v= above.
 *  Those copies have to go before anything is read, or the new page would show the old data. */
export async function dropBareCopies() {
  if (!('caches' in globalThis) || !navigator.serviceWorker?.controller) return;
  try {
    for (const k of await caches.keys()) if (k.startsWith('orivo-')) {
      const c = await caches.open(k);
      await Promise.all((await c.keys()).filter((r) => /\/data\/[\w-]+\.z$/.test(r.url)).map((r) => c.delete(r)));
    }
  } catch { /* storage is closed to this page: there is nothing to drop */ }
}

async function inflate(name: string): Promise<ArrayBuffer> {
  const r = await fetch(dataUrl(name + '.z'));
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  const count = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform(c, out) { progress.done += c.byteLength; progress.on(); out.enqueue(c); } });
  return new Response(r.body!.pipeThrough(count).pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
}
const cache = new Map<string, Promise<any>>();
/** One request per file; a failed load is forgotten so the next call retries. */
function once<T>(name: string, f: () => Promise<T>): Promise<T> {
  let p = cache.get(name);
  if (!p) { p = f(); cache.set(name, p); p.catch(() => cache.delete(name)); }
  return p;
}
export const loadJson = <T = any>(name: string): Promise<T> => once(name, async () => JSON.parse(new TextDecoder().decode(await inflate(name))));
export const loadRaw = (name: string): Promise<Uint8Array> => once(name, async () => new Uint8Array(await inflate(name)));
export const loadPack = (name: string): Promise<Pack> => once(name, async () => {
  const b = await inflate(name), hl = new DataView(b).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl))), out: Pack = {};
  for (const k in head) { const [t, off, n] = head[k]; out[k] = new TYPES[t](b, 4 + hl + off, n); }
  return out;
});

/** Zigzag varints → signed integers. */
export function varints(a: Uint8Array, n: number): Int32Array {
  const o = new Int32Array(n);
  for (let i = 0, p = 0; i < n; i++) {
    let v = 0, s = 0, b;
    do { b = a[p++]; v += (b & 127) * 2 ** s; s += 7; } while (b > 127);
    o[i] = v % 2 ? -(v + 1) / 2 : v / 2;
  }
  return o;
}
/** Delta-coded coordinate pairs → absolute degrees. */
export function coords(p: Pack, scale: number): Float64Array {
  let n = 0;
  for (const v of p.n) n += v;
  const d = varints(p.xy as Uint8Array, n * 2), o = new Float64Array(n * 2);
  let x = 0, y = 0;
  for (let i = 0; i < n * 2; i += 2) { x += d[i]; y += d[i + 1]; o[i] = x / scale; o[i + 1] = y / scale; }
  return o;
}
