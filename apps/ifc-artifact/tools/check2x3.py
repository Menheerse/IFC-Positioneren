"""Onafhankelijke controle van een IFC2X3-bestand tegen IFC2X3_TC1.exp (eigen parser, deelt geen code met de converter).
Controleert: FILE_SCHEMA, bestaan/niet-abstract, aantal attributen (incl. overerving), verplicht/afgeleid,
enum-waarden, entiteitsverwijzingen (incl. selects), plus WR's: IfcStyledItem.WR11, IfcShapeRepresentation-typen.
"""
import re, sys
from collections import Counter

exp = open(sys.argv[1], encoding='latin-1').read()
exp = re.sub(r'\(\*.*?\*\)', '', exp, flags=re.S)
ENT, ENUM, SEL, DEF = {}, {}, {}, {}
for m in re.finditer(r'TYPE (\w+) = (.*?);\s*(?:WHERE.*?)?END_TYPE;', exp, re.S):
    n, b = m.group(1), m.group(2)
    if b.startswith('ENUMERATION'): ENUM[n.upper()] = set(re.findall(r'\w+', b.split('OF', 1)[1]))
    elif b.startswith('SELECT'): SEL[n.upper()] = [x.upper() for x in re.findall(r'\w+', b[6:])]
    else: DEF[n.upper()] = b.strip()
for m in re.finditer(r'ENTITY (\w+)(.*?)END_ENTITY;', exp, re.S):
    n, body = m.group(1).upper(), m.group(2)
    hd, rest = body.split(';', 1)
    sup = re.search(r'SUBTYPE OF \((\w+)\)', hd)
    parts = re.split(r'\n\s*(DERIVE|INVERSE|WHERE|UNIQUE)\b', rest)
    own = []
    for st in parts[0].split(';'):
        st = ' '.join(st.split())
        if ':' not in st or st.startswith('SELF\\'): continue
        a, t = st.split(':', 1)
        own.append((a.strip(), t.strip()))
    der = []
    for k in range(1, len(parts), 2):
        if parts[k] == 'DERIVE': der += re.findall(r'SELF\\\w+\.(\w+)\s*:', parts[k + 1])
    ENT[n] = dict(sup=sup.group(1).upper() if sup else None, abstract='ABSTRACT' in hd, own=own, der=der)

def allattrs(n):
    e = ENT[n]
    base = allattrs(e['sup']) if e['sup'] else []
    base = [dict(x) for x in base]
    for x in base:
        if x['name'] in e['der']: x['der'] = True
    return base + [dict(name=a, t=t, der=False) for a, t in e['own']]

def issub(a, b):
    while a:
        if a == b: return True
        a = ENT[a]['sup']
    return False

def sel_ents(s, seen=None):
    seen = seen or set(); out = []
    for m in SEL[s]:
        if m in seen: continue
        seen.add(m)
        if m in ENT: out.append(m)
        elif m in SEL: out += sel_ents(m, seen)
    return out

# --- IFC lezen (eenvoudige tokenizer)
txt = open(sys.argv[2], encoding='latin-1').read()
assert re.search(r"FILE_SCHEMA\s*\(\s*\(\s*'IFC2X3'\s*\)\s*\)", txt), 'FILE_SCHEMA is niet IFC2X3'
data = txt[txt.index('DATA;') + 5: txt.rindex('ENDSEC;')]
tok = re.compile(r"'(?:[^']|'')*'|\"[^\"]*\"|#\d+|\.[A-Z0-9_]+\.|[A-Z][A-Z0-9_]*(?=\()|[-+0-9.Ee]+|[$*(),]")
def parse_args(s):
    stack = [[]]
    for t in tok.findall(s):
        if t == '(': stack.append([])
        elif t == ')': v = stack.pop(); stack[-1].append(('L', v))
        elif t == ',': continue
        elif re.match(r'[A-Z][A-Z0-9_]*$', t): stack[-1].append(('T', t))
        else: stack[-1].append(('V', t))
    # vouw getypeerde waarden: ('T',name) gevolgd door ('L',[x])
    def fold(lst):
        out = []; i = 0
        while i < len(lst):
            k, v = lst[i]
            if k == 'T': out.append(('TY', v, fold(lst[i + 1][1])[0])); i += 2; continue
            out.append(('L', fold(v)) if k == 'L' else (k, v)); i += 1
        return out
    return fold(stack[0])[0][1]

inst = {}
for m in re.finditer(r'#(\d+)\s*=\s*([A-Z0-9_]+)\s*(\(.*?\))\s*;\s*(?=#|$)', data, re.S):
    inst[int(m.group(1))] = (m.group(2), parse_args(m.group(3)))

errs = Counter(); samples = {}
def err(key, msg):
    errs[key] += 1; samples.setdefault(key, msg)

def check(v, t, ctx):
    t = t.replace('OPTIONAL ', '').replace('UNIQUE ', '').strip()
    m = re.match(r'(SET|LIST|ARRAY|BAG) \[(\w+):(\??\w*)\] OF (.*)', t)
    if m:
        if v[0] != 'L': return err('lijst', ctx + ' geen lijst')
        if m.group(2).isdigit() and len(v[1]) < int(m.group(2)): err('min', ctx + ' te weinig elementen')
        for x in v[1]: check(x, m.group(4), ctx)
        return
    T = t.split('(')[0].split()[0].upper()
    if v[0] == 'V' and v[1] == '$': return err('null', ctx + ' $ in lijst')
    if T in ENUM:
        if v[0] != 'V' or v[1].strip('.') not in ENUM[T]: err('enum:' + T, f'{ctx} ongeldige enum {v} voor {T}')
        return
    if T in DEF: return check(v, DEF[T], ctx)
    if T in ('REAL', 'NUMBER'):
        if v[0] != 'V' or not re.match(r'^[-+]?\d', v[1]): err('real', ctx + ' geen getal')
        elif T == 'REAL' and not re.search(r'[.Ee]', v[1]): err('realfmt', ctx + ' REAL zonder punt')
        return
    if T == 'INTEGER':
        if v[0] != 'V' or not re.match(r'^[-+]?\d+$', v[1]): err('int', f'{ctx} geen INTEGER {v}')
        return
    if T == 'STRING':
        if v[0] != 'V' or not v[1].startswith("'"): err('str', ctx + ' geen string')
        return
    if T in ('BOOLEAN', 'LOGICAL'):
        ok = {'.T.', '.F.'} | ({'.U.'} if T == 'LOGICAL' else set())
        if v[0] != 'V' or v[1] not in ok: err('bool', ctx + ' ongeldige ' + T)
        return
    if T in SEL:
        if v[0] == 'TY':
            # getypeerde waarde moet een (indirect) lid zijn
            def members(s, seen=set()):
                r = set()
                for x in SEL[s]:
                    r.add(x)
                    if x in SEL: r |= members(x)
                return r
            if v[1] not in members(T): err('selty:' + T, f'{ctx} {v[1]} niet in {T}')
            elif v[1] in DEF: check(v[2], DEF[v[1]], ctx)
            return
        if v[0] == 'V' and v[1].startswith('#'):
            tgt = inst.get(int(v[1][1:]))
            if not tgt: return err('dangling', ctx + ' verwijst naar ontbrekend ' + v[1])
            if not any(issub(tgt[0], e) for e in sel_ents(T)): err('selref:' + T, f'{ctx} {tgt[0]} niet toegestaan in {T}')
            return
        if v[0] == 'V' and v[1].startswith('.'):
            return  # enum in select
        return err('sel', f'{ctx} ongetypeerde waarde in {T}')
    if T in ENT:
        if not (v[0] == 'V' and v[1].startswith('#')): return err('ref', f'{ctx} verwacht verwijzing naar {T}')
        tgt = inst.get(int(v[1][1:]))
        if not tgt: return err('dangling', ctx + ' verwijst naar ontbrekend ' + v[1])
        if not issub(tgt[0], T): err('reftype:' + T, f'{ctx} {tgt[0]} is geen {T}')
        return
    err('unk', ctx + ' onbekend type ' + T)

REP_ITEMS = {  # IFC2x3 IfcShapeRepresentationTypes (deel)
    'BREP': {'IFCFACETEDBREP', 'IFCFACETEDBREPWITHVOIDS'},
    'SURFACEMODEL': {'IFCSHELLBASEDSURFACEMODEL', 'IFCFACEBASEDSURFACEMODEL', 'IFCFACETEDBREP', 'IFCFACETEDBREPWITHVOIDS'},
    'SWEPTSOLID': {'IFCEXTRUDEDAREASOLID', 'IFCREVOLVEDAREASOLID'},
}
VALID_REPTYPES = {'CURVE2D', 'GEOMETRICSET', 'GEOMETRICCURVESET', 'SURFACEMODEL', 'SOLIDMODEL', 'SWEPTSOLID', 'BREP', 'CSG', 'CLIPPING', 'ADVANCEDSWEPTSOLID', 'BOUNDINGBOX', 'SECTIONEDSPINE', 'MAPPEDREPRESENTATION'}

for i, (typ, args) in inst.items():
    if typ not in ENT: err('ent', f'#{i} onbekende entiteit {typ}'); continue
    if ENT[typ]['abstract']: err('abs', f'#{i} abstract {typ}')
    al = allattrs(typ)
    if len(al) != len(args): err('count:' + typ, f'#{i} {typ}: {len(args)} attrs, verwacht {len(al)}'); continue
    for a, v in zip(al, args):
        ctx = f'#{i} {typ}.{a["name"]}'
        if a['der']:
            if v != ('V', '*'): err('der', ctx + ' moet * zijn')
            continue
        if v == ('V', '$'):
            if not a['t'].startswith('OPTIONAL'): err('req:' + typ + '.' + a['name'], ctx + ' verplicht maar $')
            continue
        check(v, a['t'], ctx)
    if typ == 'IFCSTYLEDITEM' and args[1][0] == 'L' and len(args[1][1]) != 1: err('WR11', f'#{i} IfcStyledItem.WR11: Styles moet precies 1 element hebben')
    if typ == 'IFCSHAPEREPRESENTATION' and args[2][0] == 'V' and args[2][1] != '$':
        rt = args[2][1].strip("'").upper()
        if rt not in VALID_REPTYPES and rt not in ('POINT', 'POINTCLOUD', 'ANNOTATION2D'): err('reptype', f'#{i} RepresentationType {rt} niet bekend in IFC2x3')
        if rt in REP_ITEMS:
            for it in args[3][1]:
                t2 = inst.get(int(it[1][1:]), ('?',))[0]
                if t2 not in REP_ITEMS[rt]: err('repitem:' + rt, f'#{i} {rt} bevat {t2}')

print(f'{len(inst)} instanties gecontroleerd, {sum(errs.values())} fouten')
for k, c in errs.most_common(30): print(f'  {c:6d}  {samples[k]}')
sys.exit(1 if errs else 0)
