#!/usr/bin/env python3
"""Turns the source snapshots in data-src/ into the compact files the app loads from data/.

Every *.z file is zlib-deflated and is either JSON or a "pack":
  uint32 header length | JSON header {name: [dtype, byteOffset, count]} | binary sections (4-byte aligned)
Run:  python3 tools/build_data.py
"""
import collections, json, math, re, struct, zlib
from pathlib import Path
import numpy as np
import arabic

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'data-src', ROOT / 'data'
OUT.mkdir(exist_ok=True)

raw = lambda n: zlib.decompress((SRC / 'd' / (n + '.z')).read_bytes())
load = lambda n: json.loads(raw(n + '.json'))

def save(name, data):
    if not isinstance(data, (bytes, bytearray)):
        data = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
    z = zlib.compress(bytes(data), 9)
    (OUT / (name + '.z')).write_bytes(z)
    print(f'{name + ".z":18}{len(data) / 1e6:8.2f} MB -> {len(z) / 1e3:8.1f} KB')

KEPT = {}   # what was saved under these names is cut up by region at the end
def keep(name, data): KEPT[name] = data; save(name, data)

def pack(sections):
    head, body, off = {}, [], 0
    for k, a in sections.items():
        a = np.asarray(a)
        b = a.tobytes()
        head[k] = [a.dtype.name, off, int(a.size)]
        b += b'\0' * (-len(b) % 4)
        body.append(b); off += len(b)
    h = json.dumps(head).encode()
    h += b' ' * (-len(h) % 4)
    return struct.pack('<I', len(h)) + h + b''.join(body)

def undelta(a, sc):
    """[x, y, dx, dy, ...] scaled ints -> Nx2 float degrees"""
    return np.cumsum(np.asarray(a, dtype=np.int64).reshape(-1, 2), axis=0) / sc

def varint(vals):
    v = np.asarray(vals, dtype=np.int64).ravel()
    v = np.where(v < 0, -2 * v - 1, 2 * v).astype(np.uint64)
    out = bytearray()
    for x in v.tolist():
        while x > 127:
            out.append((x & 127) | 128); x >>= 7
        out.append(x)
    return np.frombuffer(bytes(out), dtype=np.uint8)

def simplify(p, tol):
    """Douglas-Peucker in locally scaled degrees"""
    n = len(p)
    if n < 3: return p
    q = p * [math.cos(math.radians(float(p[:, 1].mean()))), 1]
    keep = np.zeros(n, bool); keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        d = q[b] - q[a]; m = q[a + 1:b] - q[a]; L2 = float(d @ d)
        if L2 == 0: dist = np.hypot(m[:, 0], m[:, 1])
        else:
            t = np.clip(m @ d / L2, 0, 1)[:, None]
            e = m - t * d; dist = np.hypot(e[:, 0], e[:, 1])
        i = int(dist.argmax())
        if dist[i] > tol:
            i += a + 1; keep[i] = True; stack += [(a, i), (i, b)]
    return p[keep]

def lines_pack(paths, scale, extra):
    """paths: list of Nx2 arrays; coordinates are delta-coded across the whole file"""
    n = np.array([len(p) for p in paths], np.uint32)
    q = np.rint(np.concatenate(paths) * scale).astype(np.int64)
    d = np.diff(q, axis=0, prepend=np.zeros((1, 2), np.int64))
    return pack({'n': n, 'scale': np.array([scale], np.float32), 'xy': varint(d), **extra})

num = lambda v, d=None: None if v in ('', None) else (round(float(v), d) if d is not None else float(v))

# ---------------------------------------------------------------- pipelines
P = load('pipelines'); F, GEM = P['features'], P['gem']
content = json.loads((SRC / 'content.json').read_text())
sites = json.loads((SRC / 'sites.json').read_text())   # corrections to the facilities of OpenStreetMap, and English names for the ones without
latin = re.compile(r'^[\x00-\u024f\u1e00-\u1eff\u2010-\u2030]+$').match
english = lambda *names: next((n for n in names if n and latin(n)), '') or next((sites['en'][n] for n in names if n in sites['en']), '')
LIFE = {'active': 0, 'construction': 1, 'proposed': 2, 'disused': 3, 'abandoned': 4}
SUB = {'oil': 0, 'gas': 1, 'condensate': 2}
QUAL = {'accurate': 0, 'approx': 1, 'schematic': 2}
SOURCE = {'osm': 0, 'gem': 1, 'both': 2}
# OpenStreetMap still draws the Iraqi end of the line across Saudi Arabia as working; it has been shut since 1990 (gem.wiki, IPSA)
shut = [f for f in F if f['l'] == 'active' and 'العراقي السعودي' in f['t'].get('operator', '')]
for f in shut: f['l'] = 'disused'
# One pipe listed twice: OpenStreetMap draws the Erbil–Duhok gas line as working, GEM still has the same ground under construction. It was inaugurated on
# 28 October 2025 (Shafaq News, Kurdistan24), and its builder gives 36 inches. The last feature takes the free place, so links to all the others keep working
spot = lambda ok: next(i for i, f in enumerate(F) if ok(f))
kept, twin = spot(lambda f: f['t'].get('name') == 'Erbil - Duhok Gas Pipeline'), spot(lambda f: f['g'] and GEM[f['g'][0]]['pid'] == 'P4053')
gone = F[twin]; F[twin] = F.pop()
F[kept].update(src='both', g=gone['g']); GEM[gone['g'][0]].update(st='operating', y='2025', dia='36 in', also=['Shafaq News — KRG inaugurates Erbil–Duhok gas pipeline (2025)', 'https://www.shafaq.com/en/Kurdistan/KRG-inaugurates-590M-Erbil-Duhok-gas-pipeline'])
# Figures GEM lacks, or gives for a whole project whose parts differ, each with the page that has it: the card lists that page beside GEM
for pid, new, page in (
    ('P5240', {'cap': '1,000,000.00 bpd', 'boed': 1e6}, ['The National — Iraq and Jordan revisit the pipeline plan (2026)', 'https://www.thenationalnews.com/news/mena/2026/07/16/syria-iraq-oil-pipeline-hormuz/']),
    ('P6252', {'dia': '28 in'}, ['MEED — Petronas tenders Iraq oil pipeline', 'https://www.meed.com/petronas-tenders-iraq-oil-pipeline/']),
): [g] = [g for g in GEM if g['pid'] == pid]; g.update(new, also=page)

def year_of(f):
    g = GEM[f['g'][0]] if f['g'] else None
    m = re.match(r'(\d{4})', str((g or {}).get('y') or f['t'].get('start_date') or ''))
    y = int(m.group(1)) if m else 0
    return y if 1850 < y < 2100 else 0

def size_of(f):
    """('in' | 'mm', every published diameter of the line, small to large)"""
    g = (GEM[f['g'][0]].get('dia') if f['g'] else '') or ''; o = f['t'].get('diameter') or ''; s = g or o
    if not g and re.fullmatch(r'\s*\d+,\d\s*', o): s = o.replace(',', '.')   # 609,6
    v = sorted({float(x) for x in re.findall(r'\d+(?:\.\d+)?', s) if float(x) > 1})
    mm = 'mm' in s or (not g and max(v, default=0) > 80)
    return ('mm' if mm else 'in'), [x for x in v if x <= (2100 if mm else 84)]   # the widest lines there are, at Kharg, measure 78 inches: 2350 mm is a misprint

def weight_of(f):
    g = GEM[f['g'][0]] if f['g'] else None
    clamp = lambda x: min(1.6, max(.55, x))
    if g and (g.get('boed') or 0) > 0: return clamp(.55 + (math.log10(g['boed']) - 4) * .45)
    unit, v = size_of(f)
    if v: return clamp(.55 + (v[-1] / (25.4 if unit == 'mm' else 1) - 6) / 45)
    u = f['t'].get('usage', '')
    return 1.1 if 'transmission' in u else .7 if re.search('gathering|flowline|distribution|branch', u) else .9

code_like = lambda s: bool(re.fullmatch(r'[a-z0-9 ._\-/#]+', s)) and len(s) < 24
def name_of(f):
    t = f['t']; n = t.get('name:ar') or t.get('name') or t.get('name:en') or ''
    g = GEM[f['g'][0]] if f['g'] else None
    if n and g and code_like(n): return g['n'] + ' · ' + n
    if n: return n
    if not g: return ''
    sg = str(g.get('sg') or '')
    return g['n'] + (' — ' + sg if sg and not sg.isdigit() and len(sg) < 40 else '')

ccs = sorted({c for f in F for c in f['cc']}); cci = {c: i for i, c in enumerate(ccs)}
full, coarse, pf_full, pf_coarse, pd_full, pd_coarse = [], [], [], [], [], []
for i, f in enumerate(F):
    sc = f.get('sc', 1e5)
    tag = f['t'].get('flow_direction', '')
    tagdir = 1 if tag in ('forward', 'yes') else -1 if tag in ('backward', 'reverse') else 0
    for k, a in enumerate(f['p']):
        p = undelta(a, sc)
        if len(p) < 2: continue
        d = 1 if f['src'] == 'gem' else (f['fd'][k] or 0) if 'fd' in f and k < len(f['fd']) else tagdir
        if np.ptp(p[:, 0]) + np.ptp(p[:, 1]) < 1e-5: continue
        q = simplify(p, 5e-5)
        full.append(q); pf_full.append(i); pd_full.append(d)
        if np.ptp(p[:, 0]) + np.ptp(p[:, 1]) > .06:
            q = simplify(p, .012)
            coarse.append(q); pf_coarse.append(i); pd_coarse.append(d)
print('points: source', sum(len(a) // 2 for f in F for a in f['p']), 'full', sum(map(len, full)), 'coarse', sum(map(len, coarse)), 'paths', len(full), len(coarse))
u32, i8, u8 = (lambda a: np.array(a, np.uint32)), (lambda a: np.array(a, np.int8)), (lambda a: np.array(a, np.uint8))
NETS = {'net1': (full, 1e5, pf_full, pd_full), 'net0': (coarse, 1e3, pf_coarse, pd_coarse)}
save('net1', lines_pack(full, 1e5, {'f': u32(np.diff(pf_full, prepend=0)), 'd': i8(pd_full)}))
save('net0', lines_pack(coarse, 1e3, {'f': u32(np.diff(pf_coarse, prepend=0)), 'd': i8(pd_coarse)}))

def main_country(f): return max(f['ck'].items(), key=lambda t: t[1])[0] if f['ck'] else (f['cc'] or [''])[0]
names = [name_of(f) for f in F]
en = [GEM[f['g'][0]]['n'] if f['g'] else english(f['t'].get('name:en'), f['t'].get('name'), f['t'].get('name:ar')) for f in F]
# a line named in English only gets its Arabic name from data-src/ar-names.json where there is one; its own name, part and all, stays as the English one
for i, n in enumerate(names):
    if a := arabic.line(n): names[i], en[i] = a, n
    elif n and en[i] and n.startswith(en[i]): en[i] = ''
# a route drawn between two ends says nothing about the length of the pipe: there the published length is the one to show
once = collections.Counter(f['g'][0] for f in F if f['g'])
stated = {i: v for i, f in enumerate(F) if f['q'] != 'accurate' and len(f['g']) == 1 and once[f['g'][0]] == 1 and (v := GEM[f['g'][0]].get('len')) and abs(v - f['km']) > max(2, f['km'] * .03)}
size = [size_of(f) for f in F]; whole = lambda v: [int(x) if x == int(x) else x for x in v]
keep('pipes', {
    'cc': ccs,
    's': ''.join(str(SUB[f['s']]) for f in F), 'l': ''.join(str(LIFE[f['l']]) for f in F),
    'q': ''.join(str(QUAL[f['q']]) for f in F), 'src': ''.join(str(SOURCE[f['src']]) for f in F),
    'off': ''.join('1' if re.search('underwater|offshore|subsea', f['t'].get('location', '')) else '0' for f in F),
    'km': [round(f['km'], 1) for f in F], 'len': {i: round(v, 1) for i, v in stated.items()}, 'y': [year_of(f) for f in F],
    'w': [round(weight_of(f) * 100) for f in F], 'sized': round(100 * sum(f['km'] for f, (u, v) in zip(F, map(size_of, F)) if v) / sum(f['km'] for f in F)),
    'din': {i: whole(v) for i, (u, v) in enumerate(size) if v and u == 'in'}, 'dmm': {i: whole(v) for i, (u, v) in enumerate(size) if v and u == 'mm'},
    'c': [[cci[c] for c in f['cc']] for f in F],
    'ck': {i: [round(f['ck'].get(c, 0), 1) for c in f['cc']] for i, f in enumerate(F) if len(f['cc']) > 1},
    'bb': [[round(v, 3) for v in f['bb']] for f in F],
    'n': {i: n for i, n in enumerate(names) if n},
    'e': {i: e for i, e in enumerate(en) if e and re.sub(r'\W', '', e).lower() != re.sub(r'\W', '', names[i]).lower()},
    'g': {i: f['g'] for i, f in enumerate(F) if f['g']},
    'pid': [g['pid'] for g in GEM],
})
keep('pipes-more', {
    'gem': [{k: v for k, v in g.items() if v not in ('', None)} for g in GEM],
    't': {i: {k: v for k, v in f['t'].items() if k != 'man_made'} for i, f in enumerate(F) if set(f['t']) - {'man_made'}},
    'w': {i: f['w'][:4] for i, f in enumerate(F) if f['w']}, 'wn': {i: f['wn'] for i, f in enumerate(F) if f['wn'] > 1},
    'co': {i: f['co'] for i, f in enumerate(F) if 'co' in f}, 'nogeo': P['nogeo'],
})

# ---------------------------------------------------------------- facilities and wells
fac = load('facilities'); FA = fac['facilities']
other = {o for g in sites['drop'].values() for o in g}; moved = {o: k for k, g in sites['kind'].items() for o in g}
lost = (other | set(moved)) - {x['o'] for x in FA}; assert not lost, lost
for x in FA: x['k'] = moved.get(x['o'], x['k'])
KIND = ['field', 'refinery', 'terminal', 'spm', 'lng', 'gasplant', 'oilsite', 'platform', 'port', 'petrochem']
FST = {'operating': 0, 'construction': 1, 'in-development': 1, 'proposed': 2, 'discovered': 2, 'mothballed': 3, 'idle': 3, 'idled': 3, 'shelved': 3}
fname = lambda x: x['t'].get('name:ar') or x['t'].get('name') or x['t'].get('name:en') or (x.get('g') or [{}])[0].get('name') or x['t'].get('seamark:name') or ''
fen = lambda x: english(x['t'].get('name:en'), x['t'].get('name'), (x.get('g') or [{}])[0].get('name'), x['t'].get('seamark:name'), x['t'].get('name:ar'))
far = [arabic.site(fname(x), (x.get('g') or [{}])[0].get('cty', '')) for x in FA]
def fprod(x):
    s = 0.
    for g in x.get('g') or []:
        for u in g.get('units') or []:
            try: s += float(u.get('po') or 0)
            except ValueError: pass
    return s
def fuel(x):
    # what a field gives: 1 oil, 2 gas, 3 both. The tracker calls most of them "oil and gas"; where one of the two is under a tenth of the output, the other names the field
    if x['k'] != 'field': return 0
    U = [u for g in x.get('g') or [] for u in g.get('units') or []]; num = lambda v: float(v) if v and re.fullmatch(r'[\d.]+', str(v)) else 0.
    o, g = sum(num(u.get('po')) for u in U), sum(num(u.get('pg')) for u in U) * 35.3147 / 6000   # million barrels a year, and million m³ as the barrels they equal
    if o + g > 0: return 1 if g < .1 * (o + g) else 2 if o < .1 * (o + g) else 3
    S = {u.get('fuel') for u in U}
    if S and S <= {'oil'}: return 1
    if S and S <= {'gas', 'gas and condensate'}: return 2
    return {'oil': 1, 'gas': 2}.get(x['s'], 3)
keep('fac', {   # kind '-': nothing to do with oil or gas; it keeps its place, so links to the others go on working
    'k': ''.join('-' if x['o'] in other else str(KIND.index(x['k'])) for x in FA), 's': ''.join(str({'': 3, 'oil': 0, 'gas': 1}[x['s']]) for x in FA),
    'f': ''.join(str(fuel(x)) for x in FA),
    'st': ''.join(str(FST.get(((x.get('g') or [{}])[0]).get('st', 'operating'), 4)) for x in FA),
    'xy': [round(v, 5) for x in FA for v in x['c']], 'a': [round(x['a'], 1) for x in FA],
    'n': [a or fname(x) for x, a in zip(FA, far)], 'e': {i: e for i, (x, a) in enumerate(zip(FA, far)) if (e := fname(x) if a else fen(x)) and (a or e != fname(x))},
    'p': {i: round(fprod(x), 3) for i, x in enumerate(FA) if fprod(x) > 0},
})
def ring(r, sc=1e5): return [round(v, 4) for v in undelta(r, sc).ravel().tolist()]
keep('fac-more', {
    't': {i: {k: v for k, v in x['t'].items() if k not in ('name', 'name:ar', 'name:en')} for i, x in enumerate(FA)},
    'g': {i: x['g'] for i, x in enumerate(FA) if x.get('g')}, 'o': {i: x['o'] for i, x in enumerate(FA) if x['o']},
    'r': {i: [ring(r) for r in x['r']] for i, x in enumerate(FA) if x['r']}, 'src': ''.join(str(SOURCE[x['src']]) for x in FA),
})

# ---------------------------------------------------------------- countries, borders, water lines
W, B, A = load('world'), load('basemap'), load('admin1'); S = load('stats')
for f in shut:
    for c, km in f['ck'].items():
        o = S['by_country_km'][c]; o[f['s']] = round(o[f['s']] - km, 1); o[f['s'] + '_inactive'] = round(o.get(f['s'] + '_inactive', 0) + km, 1)
    S['by_lifecycle_km']['active'] -= f['km']; S['by_lifecycle_km']['disused'] += f['km']; S['by_substance_active'][f['s']]['km'] -= f['km']
k = gone['km']; S['by_country_km']['IRQ']['gas_inactive'] = round(S['by_country_km']['IRQ']['gas_inactive'] - k, 1); S['by_country_lines']['IRQ']['gas'] -= 1
S['by_substance_all']['gas']['km'] -= k; S['by_substance_all']['gas']['features'] -= 1; S['by_lifecycle_km']['construction'] -= k; S['by_route_quality_km']['accurate']['gas'] -= k
for src, d in (('gem', -k), ('osm', -F[kept]['km']), ('both', F[kept]['km'])): S['by_source_km'][src]['gas'] += d
prod, fl = load('prod'), load('flares')
po, pg = collections.Counter(), collections.Counter()
for x in prod['fields']:
    for u in x['u']: po[u['c']] += u['po'] or 0; pg[u['c']] += u['pg'] or 0
countries = {}
for c in W['countries']:
    countries[c['a3']] = {'a3': c['a3'], 'ar': c['ar'], 'en': c['en'], 'at': c['label'], 'r': c.get('lr', 5), 'g': [simplify(undelta(r, W['scale']), .004) for r in c['rings']]}
for c in B['countries']:
    o = countries.setdefault(c['a3'], {'a3': c['a3'], 'ar': c['ar'], 'en': c['en'], 'at': c['label'], 'r': c['rank'], 'g': []})
    if not o['g']:
        for poly in c['polys']:
            for r in poly[:1] if isinstance(poly[0], list) else [poly]: o['g'].append(simplify(np.array(r, float).reshape(-1, 2), .0015))
rings, rn, rc, meta = [], [], [], []
for i, c in enumerate(countries.values()):
    for r in c.pop('g'):
        if len(r) > 3: rings.append(r); rc.append(i)
    k, n = S['by_country_km'].get(c['a3']), S['by_country_lines'].get(c['a3'])
    if k: c['km'] = k
    if n: c['n'] = n
    if po[c['a3']] or pg[c['a3']]: c['po'], c['pg'] = round(po[c['a3']]), round(pg[c['a3']])
    if c['a3'] in fl['tot']: c['fl'] = [round(v, 3) for v in fl['tot'][c['a3']]]
    l = S['lng_operating_mtpa'].get(c['ar'])
    if l and (l['export'] or l['import']): c['lng'] = l
    meta.append(c)
save('rings', lines_pack(rings, 1e4, {'c': np.array(rc, np.uint16)}))

LN = {'border': 0, 'admin': 1, 'river': 2, 'lake': 3, 'coast': 4}
ln, lk = [], []
def add(kind, p, tol):
    p = simplify(np.asarray(p, float).reshape(-1, 2), tol)
    if len(p) > 1: ln.append(p); lk.append(LN[kind])
for r in W['borders']: add('border', undelta(r, W['scale']), .006)
for r in B['borders']: add('border', r, .0008)
for r in W['coast']: add('coast', undelta(r, W['scale']), .012)
split = len(ln)
for r in W['rivers']: add('river', undelta(r, W['scale']), .004)
for r in W['lakes']: add('lake', undelta(r, W['scale']), .004)
osc = B['osm']['scale']
for r in B['osm']['coast']: add('coast', undelta(r, osc), .0006)
for r in B['osm']['rivers']: add('river', undelta(r, osc), .0008)
for r in B['osm']['lakes']: add('lake', undelta(r, osc), .0008)
for g in A['regions']:
    for r in g['r']: add('admin', undelta(r, A['scale']), .002)
first = lambda i: lk[i] == 0 or i < split  # borders and the world coast load first, the detailed Gulf lines later
for name, idx in (('lines0', [i for i in range(len(ln)) if first(i)]), ('lines1', [i for i in range(len(ln)) if not first(i)])):
    save(name, lines_pack([ln[i] for i in idx], 1e4, {'k': u8([lk[i] for i in idx])}))

seen, places = set(), []
for p in B['places'] + W['places']:
    key = (round(p['lon'], 1), round(p['lat'], 1))
    if key in seen: continue
    seen.add(key); places.append([p['ar'], p['en'], round(p['lon'], 4), round(p['lat'], 4), p['rank'], p['cap']])
save('geo', {
    'countries': meta, 'places': places,
    'seas': [[s['ar'], s['en'], s['lon'], s['lat'], s.get('rank', 2)] for s in W['seas']] + [[s['ar'], s['en'].replace('Persian Gulf', 'The Gulf'), s['lon'], s['lat'], 1] for s in B['seas']],
    'admin': [[g['ar'], g['en'], *g['label'], g['a3']] for g in A['regions']],
    'stats': {k: S[k] for k in ('generated_utc', 'by_substance_all', 'by_substance_active', 'by_lifecycle_km', 'by_source_km', 'by_route_quality_km', 'facilities_by_kind_source')},
    'versions': {k: S['sources'][k].get('version') or S['sources'][k].get('extract', '')[:10] for k in ('osm', 'goit', 'ggit', 'goget')},
    'flareWorld': fl['world'], 'flareYears': fl['years'],
})
save('places', raw('places.bin'))
save('places-en', raw('places-en'))   # one line per place, empty where OpenStreetMap has no English name
save('en', json.loads((SRC / 'en.json').read_text()))

# ---------------------------------------------------------------- production, flares, sections, curated text
save('prod', {'src': prod['src'], 'f': [[round(x['lon'], 4), round(x['lat'], 4), round(x.get('o', 0)), round(x.get('g', 0)),
     [[u['n'], u['ar'], u['c'], u['st'], u['op'], round(u['po']), u['poy'], round(u['pg'], 1), u['pgy'], u['acc'], u['url']] for u in x['u']]] for x in prod['fields']]})
FS = fl['sites']; fcc = sorted({s[2] for s in FS})
q = np.rint(np.array([[s[0], s[1]] for s in FS]) * 1e4).astype(np.int64)
save('flares', pack({'n': u32([len(FS)]), 'xy': varint(np.diff(q, axis=0, prepend=np.zeros((1, 2), np.int64))),
     'v': varint(np.array([s[7] for s in FS]).T), 'c': u8([fcc.index(s[2]) for s in FS]), 'name': np.array([s[4] for s in FS], np.uint16), 'op': np.array([s[5] for s in FS], np.uint16)}))
save('flares-more', {'cc': fcc, 'names': fl['names'], 'ar': fl['namesAr'], 'ops': fl['ops'], 'src': fl['src']})
for n in ('power', 'water', 'sea', 'transport', 'roads', 'cables'):
    save('sec-' + n, json.loads((SRC / 'sec' / (n + '.json')).read_text()))

def rx(o): return re.compile(o['re'], re.I if 'i' in o['fl'] else 0) if o else None
ptext = [' | '.join(filter(None, [f['t'].get('operator'), f['t'].get('owner')] + [v for g in f['g'] for v in (GEM[g].get('own'), GEM[g].get('par'))])) for f in F]
pname = [' | '.join(filter(None, [f['t'].get(k) for k in ('name', 'name:en', 'name:ar')] + [GEM[g]['n'] for g in f['g']])) for f in F]
def ftext(x, name):
    v = [x['t'].get(k) for k in (('name', 'name:en', 'name:ar') if name else ('operator', 'owner'))]
    for g in x.get('g') or []:
        v += [g.get('name')] if name else [g.get('own'), g.get('par')]
        for u in g.get('units') or []: v += [u.get('n')] if name else [u.get('op'), u.get('own'), u.get('par')]
    return ' | '.join(filter(None, v))
box = {'IRQ': (38.7, 29, 48.7, 37.4)}
en2a3 = {c['en']: c['a3'] for c in meta} | {'United States': 'USA', 'Russia': 'RUS', 'Türkiye': 'TUR', 'Turkey': 'TUR'}
def fcountry(x):
    for g in x.get('g') or []:
        if g.get('cty'): return en2a3.get(re.split('[;,]', g['cty'])[0].strip(), '')
    pt = x['c']; best = ''
    for i, r in enumerate(rings):
        if r[:, 0].min() <= pt[0] <= r[:, 0].max() and r[:, 1].min() <= pt[1] <= r[:, 1].max():
            xs, ys = r[:, 0], r[:, 1]; xj, yj = np.roll(xs, 1), np.roll(ys, 1)
            with np.errstate(divide='ignore', invalid='ignore'):
                if (((ys > pt[1]) != (yj > pt[1])) & (pt[0] < (xj - xs) * (pt[1] - ys) / (yj - ys) + xs)).sum() % 2: best = meta[rc[i]]['a3']
    return best
fc = [fcountry(x) for x in FA]; ftx = [ftext(x, 0) for x in FA]; fnm = [ftext(x, 1) for x in FA]
for c in content['comp']['list']:
    m, nm, cc, nf = rx(c.pop('m', None)), rx(c.pop('nm', None)), c.get('cc'), c.pop('nmFac', None)
    if m and m.pattern == '': m = None
    ok = lambda text, name, fk: (m and m.search(text)) or (nm and (fk is None and not nf or fk is not None and (not nf or fk == 'refinery')) and nm.search(name))
    c['p'] = sorted((i for i, f in enumerate(F) if (not cc or set(cc) & set(f['cc'])) and ok(ptext[i], pname[i], None)), key=lambda i: -F[i]['km'])[:60]
    c['f'] = [i for i, x in enumerate(FA) if x['o'] not in other and (not cc or fc[i] in cc) and ok(ftx[i], fnm[i], x['k'])][:80]
    c.pop('at', None)
for it in content['iraq']['items']:
    l = it.get('link') or {}
    it['p'] = [i for i, f in enumerate(F) if any(GEM[g]['pid'] in (l.get('pid') or []) for g in f['g'])]
    r = rx(l.get('field')) if isinstance(l.get('field'), dict) and 're' in l['field'] else None
    it['f'] = [i for i, x in enumerate(FA) if r and fc[i] == 'IRQ' and x['k'] == 'field' and r.search(fnm[i])][:8]
for d in content['exports']['dest']: d['en'] = countries[d['a3']]['en']
save('content', content)

# who made, built, runs, maintains and inspects every line in Iraq
work = json.loads((SRC / 'work.json').read_text())
PARTS = ('make', 'build', 'run', 'care', 'check')
firms = {c['id'] for c in content['comp']['list']} | {c['id'] for c in work['co']}
def entry(o):
    e = {**work['set'].get(o.get('use'), {}), **{k: v for k, v in o.items() if k in PARTS + ('log', 'note', 'differ', 'how')}}
    keys = [k for p in PARTS if isinstance(e.get(p), list) for x in e[p] for k in x[2]] + [k for x in e.get('log', []) for k in x[2]] + [k for n in ('note', 'how') if n in e for k in e[n][1]]
    lost = [k for k in keys if k not in work['src'] and k not in ('gem', 'osm')] + [x[0] for p in PARTS if isinstance(e.get(p), list) for x in e[p] if x[0].isascii() and x[0] not in firms]
    assert not lost, (o, lost)
    return e
def middle(f):
    p = undelta(max(f['p'], key=len), f.get('sc', 1e5)); return p[len(p) // 2]
rows, at, irq = [{}], {}, {i for i, f in enumerate(F) if 'IRQ' in f['cc']}
for o in work['lines']:
    rows.append(entry(o)); mine = set(o.get('f', [])) | {i for i, f in enumerate(F) if f['g'] and GEM[f['g'][0]]['pid'] in o.get('pid', [])}
    mine = {i for i in mine if F[i]['cc'] == [o['cc']]} if o.get('cc') == 'TUR' else mine & irq
    assert mine, o
    at |= {i: len(rows) - 1 for i in mine}
for o in work['areas']:
    rows.append(entry(o)); a, b, c, d = o['box']
    mine = {i for i in irq - set(at) if not F[i]['g'] and a <= middle(F[i])[0] <= c and b <= middle(F[i])[1] <= d}
    assert mine, o
    at |= {i: len(rows) - 1 for i in mine}
at |= {i: 0 for i in irq - set(at)}
for c in work['co']: assert ('make' in c.get('did', {})) == ('mill' in c) and ('check' in c.get('did', {})) == ('insp' in c) and all(k in work['src'] for k in c.get('s', [])), c['id']
print('Iraqi lines', len(irq), 'without a known company', [i for i in irq if not at[i]])
save('work', {**{k: work[k] for k in ('date', 'types', 'co', 'guide', 'guideSrc', 'news', 'src')}, 'rows': rows, 'at': at})

# the tanks and the reservoirs of Iraq: who made or found them, when, and the lines that serve them. A line is given by its number, as in work.json
ground = json.loads((SRC / 'ground.json').read_text(encoding='utf8'))
layers = {'og_tanks': [], 'og_pools': []}; CLS = {'crude': 0, 'mixed': 0, 'products': 1, 'lpg': 2, 'oil': 0, 'gas': 1, 'both': 2}
for kind, key in (('tanks', 'og_tanks'), ('pools', 'og_pools')):
    for x in ground[kind]:
        keys = {k for n in ('y', 'n', 'cap', 'op', 'found', 'first', 'res', 'all', 'gas') if n in x for k in x[n][-1]} | {k for n in ('pipes', 'more', 'mk', 'grp', 'facts') for r in x.get(n, []) for k in r[-1]} | {k for r in x.get('rocks', []) for k in r['src']}; assert keys <= set(ground['src']), (x['id'], keys - set(ground['src']))
        ties = x['pipes']; assert len({t[0] for t in ties if t[0] < len(F)}) == len(ties), x['id']
        if o := x.pop('osm', None): x['site'] = next(i for i, a in enumerate(FA) if a['o'] == o)
        if 'site' in x and 'at' in x: assert max(abs(a - b) for a, b in zip(x['at'], FA[x['site']]['c'])) < .5, (x['id'], FA[x['site']]['c'])
        big_ = min(1, x.get('cap', [0])[0] / 12e6) if kind == 'tanks' else min(1, (x.get('res') or x.get('all') or [0])[0] / 15e9)
        if 'at' in x: x['sym'] = len(layers[key]); layers[key].append({'c': CLS[x.get('holds') or x['gives']], 'x': round(x['at'][0] * 1e5), 'y': round(x['at'][1] * 1e5), 'p': {'z': round(math.sqrt(big_), 2)}})
save('sec-ground', {'sc': 1e5, 'layers': {k: {'items': v} for k, v in layers.items()}, 'labels': [], 'pr': [], 'time': '', **ground})

# ---------------------------------------------------------------- elevation (bundled, used until tiles stream in)
# world: one byte per sample, 0 = sea, else ((v - 1) / 254)^2 * 8850 m;  gulf: row deltas of height / 6 m
g = np.frombuffer(raw('terrain.bin'), '<i2').reshape(401, 626)
g = np.rint(np.where(g < 0, 0, g) / 6).astype(np.int16)
save('dem', pack({'world': np.frombuffer(raw('world_dem'), np.uint8), 'gulf': np.diff(g, axis=1, prepend=np.int16(0)).astype(np.int16)}))

# ---------------------------------------------------------------- one region at a time
# The atlas opens with Iraq alone. Each region has the heavy files once more with only its own lines and sites in them; everything keeps its number, what is left out is blank
REG = {k: v['cc'] for k, v in json.loads((ROOT / 'app/src/regions.json').read_text()).items() if v['cc']}
ids = [c['a3'] for c in meta]
RX = np.concatenate(rings); RC = np.repeat(np.array(rc), [len(r) for r in rings])
def lands(pts):
    """the country each point lies in or, at sea, the nearest one within 400 km"""
    pts = np.asarray(pts, float); own = np.full(len(pts), -1)
    odd = {}
    for i, r in enumerate(rings):
        a, b = r.min(0), r.max(0); k = np.flatnonzero((pts >= a).all(1) & (pts <= b).all(1))
        if not len(k): continue
        x0, y0 = r.T; x1, y1 = np.roll(r, 1, 0).T
        for j in range(0, len(k), 400):
            q = k[j:j + 400]; x, y = pts[q, 0][:, None], pts[q, 1][:, None]
            with np.errstate(divide='ignore', invalid='ignore'): n = (((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)).sum(1) % 2
            for z in q[n == 1]: odd.setdefault(int(z), collections.Counter())[rc[i]] += 1
    for z, n in odd.items(): own[z] = next((c for c, v in n.items() if v % 2), -1)
    for z in np.flatnonzero(own < 0):
        d = np.hypot((RX[:, 0] - pts[z, 0]) * math.cos(math.radians(pts[z, 1])), RX[:, 1] - pts[z, 1]); m = d.argmin()
        if d[m] < 3.6: own[z] = RC[m]
    return ['' if c < 0 else ids[c] for c in own]
homeless = [i for i, f in enumerate(F) if not set(f['cc']) - {'SEA'}]
of = [set(f['cc']) - {'SEA'} for f in F]
for i, c in zip(homeless, lands([middle(F[i]) for i in homeless])): of[i] = {c}
lone = [i for i in range(len(FA)) if not fc[i]]
for i, c in zip(lone, lands([FA[i]['c'] for i in lone])): fc[i] = c
item = content['iraq']['items']
must = {'irq': (set(at) | {i for x in item for i in x['p']}, {i for x in item for i in x['f']})}
only = lambda d, ok: {i: v for i, v in d.items() if i in ok}
P0, M0, F0, G0 = (KEPT[k] for k in ('pipes', 'pipes-more', 'fac', 'fac-more'))
for reg, ccs_ in REG.items():
    more = must.get(reg, (set(), set())); cs = set(ccs_)
    ok = {i for i, c in enumerate(of) if c & cs} | more[0]; fo = {i for i, c in enumerate(fc) if c in cs} | more[1]; gem = {g for i in ok for g in F[i]['g']}
    line = lambda a, blank: [v if i in ok else blank for i, v in enumerate(a)]; text = lambda a, blank, on: ''.join(v if i in on else blank for i, v in enumerate(a))
    save('pipes-' + reg, {**P0, **{k: text(P0[k], '9' if k == 'l' else '0', ok) for k in ('s', 'l', 'q', 'src', 'off')}, **{k: line(P0[k], 0) for k in ('km', 'y', 'w', 'bb')}, 'c': line(P0['c'], []),
        **{k: only(P0[k], ok) for k in ('len', 'din', 'dmm', 'ck', 'n', 'e', 'g')}, 'pid': [p if g in gem else '' for g, p in enumerate(P0['pid'])]})
    save('pipes-more-' + reg, {**M0, 'gem': [v if g in gem else 0 for g, v in enumerate(M0['gem'])], **{k: only(M0[k], ok) for k in ('t', 'w', 'wn', 'co')}})
    for name, (paths, sc, pf, pd) in NETS.items():
        k = [j for j, i in enumerate(pf) if i in ok]
        save(f'{name}-{reg}', lines_pack([paths[j] for j in k], sc, {'f': u32(np.diff([pf[j] for j in k], prepend=0)), 'd': i8([pd[j] for j in k])}))
    save('fac-' + reg, {'k': text(F0['k'], '-', fo), **{k: text(F0[k], '0', fo) for k in ('s', 'f', 'st')}, 'xy': [v if i // 2 in fo else 0 for i, v in enumerate(F0['xy'])], 'a': [v if i in fo else 0 for i, v in enumerate(F0['a'])], 'n': [v if i in fo else '' for i, v in enumerate(F0['n'])], 'e': only(F0['e'], fo), 'p': only(F0['p'], fo)})
    save('fac-more-' + reg, {**{k: only(G0[k], fo) for k in ('t', 'g', 'o', 'r')}, 'src': text(G0['src'], '0', fo)})
    print(reg, len(ok), 'lines', len(fo), 'sites')
# with Iraq alone, the names of small places and the finer rivers and coasts are those of Iraq and just around it
b = raw('places.bin'); n = struct.unpack_from('<I', b)[0]; names, en = b[4 + n * 7:].decode().split('\n'), raw('places-en').decode().split('\n')
inside = lambda x, y: 38.3 < 34 + x / 65535 * 26 < 49.4 and 28.6 < 22 + y / 65535 * 16 < 37.8
k = [i for i in range(n) if inside(*struct.unpack_from('<HH', b, 4 + i * 7))]
save('places-irq', struct.pack('<I', len(k)) + b''.join(b[4 + i * 7:11 + i * 7] for i in k) + '\n'.join(names[i] for i in k).encode())
save('places-en-irq', '\n'.join(en[i] if i < len(en) else '' for i in k).encode())
k = [i for i in range(len(ln)) if not first(i) and ln[i][:, 0].max() > 37 and ln[i][:, 0].min() < 51 and ln[i][:, 1].max() > 27.5 and ln[i][:, 1].min() < 39]
save('lines1-irq', lines_pack([ln[i] for i in k], 1e4, {'k': u8([lk[i] for i in k])}))

w = undelta(fac['wells'], 1e5)
order = np.lexsort((w[:, 0], np.floor(w[:, 1] * 4)))
q = np.rint(w[order] * 1e5).astype(np.int64)
own = lands(q / 1e5)
save('wells', pack({'r': u8([next((k + 1 for k, c in enumerate(REG.values()) if o in c), 0) for o in own]), 'n': u32([len(w)]), 'xy': varint(np.diff(q, axis=0, prepend=np.zeros((1, 2), np.int64))), 's': u8(np.array(fac['wellSub'])[order])}))
