/** Fetches one tile off the main thread. Imagery comes back as a bitmap, elevation as packed slope + height texels. */
const S = 256;
let ctx: OffscreenCanvasRenderingContext2D | null = null;

export interface Job { id: number; kind: 'color' | 'geo'; url: string; z: number; y: number }

async function geo(b: ImageBitmap, z: number, y: number) {
  ctx ??= new OffscreenCanvas(S, S).getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(b, 0, 0, S, S);
  const px = ctx.getImageData(0, 0, S, S).data, h = new Float32Array(S * S), hs = new Int16Array(S * S), out = new Uint8Array(S * S * 4);
  for (let i = 0; i < h.length; i++) h[i] = hs[i] = Math.max(0, px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768);
  const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z))), m = (40075017 * Math.cos(lat)) / (2 ** z * S);
  const enc = (s: number) => Math.round((s / (Math.abs(s) + 0.15)) * 127 + 128);
  for (let j = 0, i = 0; j < S; j++)
    for (let k = 0; k < S; k++, i++) {
      const l = k ? i - 1 : i, r = k < S - 1 ? i + 1 : i, u = j ? i - S : i, d = j < S - 1 ? i + S : i, v = Math.round(((h[i] + 500) / 9500) * 65535);
      out[i * 4] = enc((h[r] - h[l]) / ((r - l) * m)); out[i * 4 + 1] = enc((h[u] - h[d]) / (((d - u) / S) * m));
      out[i * 4 + 2] = v >> 8; out[i * 4 + 3] = v & 255;
    }
  return { out, hs };
}

onmessage = async (e: MessageEvent<Job>) => {
  const { id, kind, url, z, y } = e.data;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = await createImageBitmap(await r.blob(), kind === 'geo' ? { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } : {});
    if (kind === 'color') (postMessage as any)({ id, bitmap: b }, [b]);
    else { const g = await geo(b, z, y); b.close(); (postMessage as any)({ id, geo: g.out, hs: g.hs }, [g.out.buffer, g.hs.buffer]); }
  } catch (err) { postMessage({ id, error: String(err) }); }
};
