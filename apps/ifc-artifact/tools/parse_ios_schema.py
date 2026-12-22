"""Leest de door IfcOpenShell uit de officiële IFC4X3_ADD2 EXPRESS gegenereerde schemadefinitie (C++-datatabel)
als tekst in en zet die om naar hetzelfde JSON-formaat als parse_express.py. Er wordt geen code uitgevoerd."""
import re, json, sys

src = open(sys.argv[1], encoding='utf-8').read()
m = re.search(r'const std::string strings\[\] = \{(.*?)\};', src, re.S)
S = [x for x in re.findall(r'"((?:[^"\\]|\\.)*)"s', m.group(1))]
P = sys.argv[3] if len(sys.argv) > 3 else 'IFC4X3_ADD2_types'
names = {}       # idx -> name
kinds = {}
types, ents = {}, {}

def tref(i): return names[int(i)]

for mm in re.finditer(P + r'\[(\d+)\] = new (type_declaration|enumeration_type|select_type|entity)\((.*?)\);\n', src):
    idx, kind, body = int(mm.group(1)), mm.group(2), mm.group(3)
    nm = S[int(re.match(r'strings\[(\d+)\]', body).group(1))]
    names[idx] = nm; kinds[idx] = (kind, body)

def texpr(s):
    s = s.strip()
    m = re.match(r'new named_type\(' + P + r'\[(\d+)\]\)$', s)
    if m: return tref(m.group(1))
    m = re.match(r'new simple_type\(simple_type::(\w+)_type\)$', s)
    if m: return m.group(1).upper()
    m = re.match(r'new aggregation_type\(aggregation_type::(\w+)_type, (-?\d+), (-?\d+), (.*)\)$', s, re.S)
    if m: return [m.group(1).upper(), texpr(m.group(4)), max(0, int(m.group(2)))]
    raise ValueError(s[:120])

for idx, (kind, body) in kinds.items():
    nm = names[idx]
    if kind == 'enumeration_type':
        types[nm] = {'k': 'enum', 'v': [S[int(x)] for x in re.findall(r'strings\[(\d+)\]', body.split('{', 1)[1])]}
    elif kind == 'select_type':
        types[nm] = {'k': 'select', 'v': [tref(x) for x in re.findall(P + r'\[(\d+)\]', body.split('{', 1)[1])]}
    elif kind == 'type_declaration':
        inner = body.split(',', 2)[2].strip()
        types[nm] = {'k': 'def', 't': texpr(inner)}
    else:
        p = [x.strip() for x in body.split(',')]
        sup = re.search(P + r'\[(\d+)\]', p[3])
        ents[nm] = {'s': tref(sup.group(1)) if sup else None, 'a': p[1] == 'true', 'attrs': []}

# attributen
def split_top(s):
    out, depth, cur = [], 0, ''
    for ch in s:
        if ch == '(': depth += 1
        elif ch == ')': depth -= 1
        if ch == ',' and depth == 0: out.append(cur); cur = ''
        else: cur += ch
    if cur.strip(): out.append(cur)
    return out

for mm in re.finditer(r'\(\(entity\*\)' + P + r'\[(\d+)\]\)->set_attributes\(\{(.*?)\}, \{(.*?)\}\);\n', src):
    nm = names[int(mm.group(1))]
    attrs = []
    for a in split_top(mm.group(2)):
        am = re.match(r'\s*new attribute\(strings\[(\d+)\], (.*), (true|false)\)\s*$', a, re.S)
        attrs.append([S[int(am.group(1))], texpr(am.group(2)), am.group(3) == 'true'])
    ents[nm]['attrs'] = attrs
    ents[nm]['_der'] = [x.strip() == 'true' for x in mm.group(3).split(',')] if mm.group(3).strip() else []

# inverse attributen
for mm in re.finditer(r'\(\(entity\*\) ' + P + r'\[(\d+)\]\)->set_inverse_attributes\(\{(.*?)\}\);\n', src):
    nm = names[int(mm.group(1))]
    inv = []
    for im in re.finditer(r'new inverse_attribute\(strings\[(\d+)\], inverse_attribute::(\w+)_type, (-?\d+), (-?\d+), \(\(entity\*\) ' + P + r'\[(\d+)\]\), \(\(entity\*\) ' + P + r'\[(\d+)\]\)->attributes\(\)\[(\d+)\]\)', mm.group(2)):
        tgt = names[int(im.group(6))]
        kind = im.group(2).upper()
        inv.append([S[int(im.group(1))], names[int(im.group(5))], ents[tgt]['attrs'][int(im.group(7))][0], int(im.group(3)) if kind != 'UNSPECIFIED' else 1, int(im.group(4)) if kind != 'UNSPECIFIED' else 1, kind if kind in ('SET', 'BAG') else 'ONE'])
    if inv: ents[nm]['inv'] = inv

# afgeleide vlaggen omzetten naar namen (volledige attribuutlijst incl. overerving)
def full(n):
    e = ents[n]
    return (full(e['s']) if e['s'] else []) + [a[0] for a in e['attrs']]
for n, e in ents.items():
    fl = full(n); der = e.pop('_der', [])
    own_start = len(fl) - len(e['attrs'])
    d = [fl[i] for i, f in enumerate(der) if f and i < own_start]
    if d: e['derived'] = d
    for i, f in enumerate(der):  # eigen afgeleid (komt in IFC niet voor als expliciet)
        if f and i >= own_start: e['attrs'][i - own_start].append('own-derived')

out = json.load(open(sys.argv[2]))
key = sys.argv[4] if len(sys.argv) > 4 else 'IFC4X3'
out[key] = {'schema': 'IFC4X3_ADD2' if key == 'IFC4X3' else key, 'types': types, 'entities': ents}
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
print('IFC4X3_ADD2', len(ents), 'entities', len(types), 'types')
