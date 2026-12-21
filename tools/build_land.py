#!/usr/bin/env python3
"""Land and sea for the black map, drawn from the same coast and lake lines the app shows (OpenStreetMap, Natural Earth).

The satellite picture cannot tell muddy water from land (the head of the Gulf) or deep sea from shade, so every area that the
lines close off is judged as a whole. Written as a distance to the shore: 128 is the shore, higher is water, 12 levels to a pixel.
Run after build_data.py and build_images.py:  python3 tools/build_land.py   (needs scipy)
"""
import json, struct, zlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
DATA = Path(__file__).resolve().parent.parent / 'data'
Image.MAX_IMAGE_PIXELS = None

def paths(name):
    b = zlib.decompress((DATA / f'{name}.z').read_bytes()); hl = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + hl])
    p = {k: np.frombuffer(b, dtype=t, count=c, offset=4 + hl + off) for k, (t, off, c) in head.items()}
    a = p['xy']; end = np.nonzero(a < 128)[0]; start = np.concatenate([[0], end[:-1] + 1]); v = np.zeros(len(end), np.int64)   # zigzag varints
    for s in range(int((end - start).max()) + 1): m = start + s <= end; v[m] |= (a[start[m] + s].astype(np.int64) & 127) << (7 * s)
    xy = np.cumsum(np.where(v & 1, -(v + 1) // 2, v // 2).reshape(-1, 2), 0) / float(p['scale'][0]); at = np.concatenate([[0], np.cumsum(p['n'])]).astype(int)
    return [(int(k), xy[at[i]:at[i + 1]]) for i, k in enumerate(p['k'])]
LAKE, COAST = 3, 4
W, G = paths('lines0'), paths('lines1')

def build(name, box, size, up, lines, day):
    w, s, e, n = box; H, V = size[0] * up, size[1] * up
    px = lambda p: list(map(tuple, np.column_stack([(p[:, 0] - w) / (e - w) * H - .5, (n - p[:, 1]) / (n - s) * V - .5])))
    wall = Image.new('L', (H, V)); d = ImageDraw.Draw(wall)
    for k, p in lines:
        if k in (LAKE, COAST) and len(p) > 1 and p[:, 0].max() >= w and p[:, 0].min() <= e and p[:, 1].max() >= s and p[:, 1].min() <= n: d.line(px(p), fill=1)
    wall = np.asarray(wall) > 0
    lab, N = nd.label(~wall)
    c = np.asarray(Image.open(DATA / day).convert('RGB').resize((H, V), Image.BILINEAR)).astype(np.int16)
    blue = (c[..., 2] - c[..., 0] > 9).astype(np.float32); del c
    share = nd.mean(blue, lab, np.arange(N + 1)); area = np.bincount(lab.ravel(), minlength=N + 1)
    wet = share > .5
    # what the picture cannot resolve: a small area inside a coast ring is an island, inside a lake ring it is water
    small = area < 900 * up
    for k, p in lines:
        if k not in (LAKE, COAST) or np.abs(p[0] - p[-1]).max() > 2e-3: continue
        q = np.array(px(p)); lo, hi = np.floor(q.min(0)).astype(int), np.ceil(q.max(0)).astype(int)
        if (hi - lo).max() > 400 or (lo < 0).any() or hi[0] >= H or hi[1] >= V: continue
        im = Image.new('L', tuple((hi - lo + 1).tolist())); ImageDraw.Draw(im).polygon(list(map(tuple, q - lo)), fill=1)
        ids = np.unique(lab[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1][np.asarray(im) > 0]); ids = ids[ids > 0]
        ids = ids[small[ids]]; wet[ids] = k == LAKE
    near = nd.distance_transform_edt(wall, return_distances=False, return_indices=True)
    water = wet[lab[near[0], near[1]]]; del near
    dist = nd.distance_transform_edt(water).astype(np.float32) - nd.distance_transform_edt(~water).astype(np.float32)
    dist = dist.reshape(size[1], up, size[0], up).mean((1, 3)) / up
    out = np.clip(np.rint(128 + dist * 12), 0, 255).astype(np.uint8)
    Image.fromarray(out).save(DATA / name, quality=82, method=6)
    print(name, f'{size[0]}x{size[1]}', (DATA / name).stat().st_size // 1000, 'KB, water', f'{water.mean() * 100:.1f}%', 'areas', N)

if __name__ == '__main__':
    build('land-gulf.webp', (35, 22, 60, 38), (3000, 1920), 2, [l for l in G if l[0] == COAST] + [l for l in G if l[0] == LAKE], 'day-gulf.webp')
    # the world coast leaves out the Gulf box, where the finer lines take over
    build('land-world.webp', (-180, -90, 180, 90), (4096, 2048), 2, [l for l in W + G if l[0] == COAST] + [l for l in G if l[0] == LAKE], 'day-world.webp')
