"""Arabic names for the lines and sites whose sources only have an English one. A name is translated whole or not at all."""
import json, pathlib, re, unicodedata

D = json.loads((pathlib.Path(__file__).parent.parent / 'data-src/ar-names.json').read_text('utf8'))
NAMES, PLACES, FIELDS = D['names'], D['places'], D['fields']
has = lambda s: bool(re.search('[\u0600-\u06ff]', s or ''))

def key(s):
    s = ''.join(c for c in unicodedata.normalize('NFD', s.lower()) if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]', '', re.sub(r"^\s*(al|el|az|as|ash|ar|ad)[ -]+(?=\w)", '', s))

CODE = r'[A-Z]{2,5}-?\d{0,3}[A-Z]?'
AT = [(r'(power (station|plant)|pwr st\.?|p ?s|pp)', 'محطة كهرباء {}'), (r'(oil and gas field|oil field|gas field|field)', 'حقل {}'), (r'refinery', 'مصفى {}'),
      (r'(gas )?plants?', 'معمل {}'), (r'terminal', 'ميناء {}'), (r'(junction|station)', 'محطة {}')]
def place(s):
    s = s.strip()
    if p := PLACES.get(key(s)) or FIELDS.get(key(s)): return p
    if m := re.fullmatch(r'(?:Qatar |(Ras Laffan) )?Station ([A-Z]\d?)', s): return f'محطة {m[2]}' + (' في رأس لفان' if m[1] else '')
    for end, form in AT:
        if (m := re.fullmatch(rf'(.+?) {end}', s, re.I)) and key(m[1]) in PLACES: return form.format(PLACES[key(m[1])])
    return s if re.fullmatch(CODE, s) else ''

def route(s, bare=False):
    """'Khor Al-Zubair-Hartha' -> the places, longest match first, since a hyphen may also be part of a name. `bare`: codes alone will do (T1–K3)"""
    part = [p for p in re.split(r'\s*[-–—]\s*', s) if p]; out = []
    while part:
        for n in range(min(4, len(part)), 0, -1):
            if p := place('-'.join(part[:n])): out.append(p); part = part[n:]; break
        else: return ''
    return '–'.join(out) if len(out) > 1 and (bare or has(''.join(out))) else ''

KIND = {'oil': 'خط نفط', 'crude oil': 'خط نفط', 'gas': 'خط غاز', 'natural gas': 'خط غاز', 'ngl': 'خط سوائل الغاز', 'lpg': 'خط الغاز السائل', 'condensate': 'خط مكثفات', '': 'خط'}
PIPE = r'(.+?)(?: (oil|crude oil|gas|natural gas|ngl|lpg|condensate))? pipe?lines?(?: (\d|I{1,3}|IV|V))?'
number = lambda s: str({'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5}.get(s, s))
def base(s):
    if s in NAMES: return NAMES[s]
    m = re.fullmatch(PIPE, s, re.I)
    if not m: return f'خط {r}' if (r := route(s)) else ''
    r = route(m[1]) or place(m[1])
    return f"{KIND[(m[2] or '').lower()]} {r}{' ' + number(m[3]) if m[3] else ''}" if r else ''

def rest(s):
    if s in NAMES: return NAMES[s]
    if m := re.fullmatch(r'(?:Pipe?line|Pipline|Gas Line|Line) ?(\w+)', s, re.I): return f'الخط {number(m[1])}'
    if m := re.fullmatch(r'Sealine (\d)', s): return f'الخط البحري {m[1]}'
    if m := re.fullmatch(r'Phase (\w+)', s): return f'المرحلة {number(m[1])}'
    if m := re.fullmatch(r'(Onshore|Offshore|Sub-Sea) (?:Segment|Pipeline)(?: \((.+)\))?', s): return f"الجزء {'البري' if m[1] == 'Onshore' else 'البحري'}" + (f'، {r}' if m[2] and (r := route(m[2])) else '')
    s = re.sub(' Segment$', '', s)
    if re.fullmatch(r'main ?(line|pipeline|network)', s, re.I): return 'الخط الرئيسي'
    if (m := re.fullmatch(r'(.+) Branch', s)) and (p := place(m[1])): return f'فرع {p}'
    m = re.fullmatch(PIPE, s, re.I)
    if r := route(m[1] if m else s, True): return f'جزء {r}' + (f'، الخط {number(m[3])}' if m and m[3] else '')
    return number(s) if re.fullmatch(r'[A-Z0-9]{1,4}', s) else ''

def line(n):
    if not n or has(n): return ''
    n = n.split(' | ')[0]
    if ' · ' in n:   # the same line in several pieces of OpenStreetMap, told apart by a mark
        a, _, b = n.partition(' · '); x, b = line(a), re.sub(r'[^\d.]', '', b); return x and x + (f' · {b}' if b else '')
    a, dash, b = n.partition(' — ')
    if n in NAMES or not dash: return base(n)
    x, y = base(a), rest(b)
    return f'{x} — {y}' if x and y else ''

def site(n, country=''):
    if not n or has(n): return ''
    if a := NAMES.get(f'{n} @{country}') or NAMES.get(n): return a
    s = re.sub(r' \((?:[A-Z][a-z]+ ?)+(?:, (?:[A-Z][a-z]+ ?)+)*\)$', '', n)   # (Kuwait, Saudi Arabia)
    if (m := re.fullmatch(r'(.+?) (?:Oil and Gas|Oil|Gas) Field', s)) and (f := FIELDS.get(key(m[1]))): return 'حقل ' + (re.sub('،|$', lambda c: ' الغازي' + c[0], f, count=1) if s.endswith(' Gas Field') and ' and ' not in s else f)
    if (m := re.fullmatch(r'(.+?) (LNG|FLNG|FSRU)(?: Terminal)?', s)) and (f := FIELDS.get(key(m[1]))): return f"محطة {f} {'' if m[2] == 'LNG' else 'العائمة '}للغاز المسال"
    return ''
