#!/usr/bin/env python3
"""Night lights (NASA Black Marble 2016, public domain) reprojected from GIBS web-mercator tiles, plus day imagery copies.

Usage: python3 tools/build_images.py <folder with l_{z}_{x}_{y}.png tiles>   (z8 for the Gulf box, z4 for the world)
"""
import math, sys
from pathlib import Path
import numpy as np
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent
T = Path(sys.argv[1]); OUT = ROOT / 'data'
Image.MAX_IMAGE_PIXELS = None

def mosaic(z, xs, ys):
    m = Image.new('RGB', (len(xs) * 256, len(ys) * 256))
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            m.paste(Image.open(T / f'l_{z}_{x}_{y}.png').convert('RGB'), (i * 256, j * 256))
    return np.asarray(m).astype(np.float32)

def reproject(z, box, size, name, q):
    w, s, e, n = box; W, H = size; N = 2 ** z * 256
    lon = w + (np.arange(W) + .5) / W * (e - w); lat = n - (np.arange(H) + .5) / H * (n - s)
    my = lambda a: (0.5 - np.log((1 + np.sin(np.radians(a))) / (1 - np.sin(np.radians(a)))) / (4 * math.pi)) * N
    px, py = (lon + 180) / 360 * N, my(np.clip(lat, -85, 85))
    x0, x1 = int(px[0] // 256), min(2 ** z - 1, int(px[-1] // 256)); y0, y1 = int(py[0] // 256), int(py[-1] // 256)
    m = mosaic(z, range(x0, x1 + 1), range(y0, y1 + 1))
    ix = np.clip(px - x0 * 256 - .5, 0, m.shape[1] - 1.001); iy = np.clip(py - y0 * 256 - .5, 0, m.shape[0] - 1.001)
    fx, fy = (ix % 1)[None, :, None], (iy % 1)[:, None, None]; ix, iy = ix.astype(int), iy.astype(int)
    a = m[iy][:, ix] * (1 - fx) + m[iy][:, ix + 1] * fx; b = m[iy + 1][:, ix] * (1 - fx) + m[iy + 1][:, ix + 1] * fx
    c = a * (1 - fy) + b * fy
    # keep only emitted light: Black Marble carries a dim blue moonlit surface underneath
    lum = np.clip(c[..., 0] * .5 + c[..., 1] * .5 - c[..., 2] * .28 - 34, 0, None)
    out = np.clip(255 * (lum / 190) ** .8, 0, 255)
    out[(lat > 80) | (lat < -58)] = 0
    Image.fromarray(out.astype(np.uint8)).save(OUT / name, quality=q, method=6)
    print(name, (OUT / name).stat().st_size // 1000, 'KB')

reproject(4, (-180, -90, 180, 90), (4096, 2048), 'night-world.webp', 72)
reproject(8, (35, 22, 60, 38), (4096, 2622), 'night-gulf.webp', 72)
(OUT / 'day-world.webp').write_bytes((ROOT / 'data-src/d/img_world.webp').read_bytes())
Image.open(ROOT / 'data-src/d/img_gulf.webp').convert('RGB').resize((3600, 2304), Image.LANCZOS).save(OUT / 'day-gulf.webp', quality=78, method=6)
print('day-gulf.webp', (OUT / 'day-gulf.webp').stat().st_size // 1000, 'KB')
