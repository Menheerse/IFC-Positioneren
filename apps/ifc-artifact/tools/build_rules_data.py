"""Bouwt rules_data.json uit (1) de resource-tabellen van buildingSMART/ifc-gherkin-rules (MIT) en
(2) WHERE-regels uit de officiële EXPRESS-bestanden. Leest alleen data (CSV/feature/EXPRESS-tekst)."""
import csv, ast, json, re, sys, os
csv.field_size_limit(10 ** 9)
G = sys.argv[1]          # ifc-gherkin-rules
R = sys.argv[2]          # reference_schemas
OUT = sys.argv[3]
res = os.path.join(G, 'features', 'resources')

def lit(s):
    if not s: return []
    s = re.sub(r"': (Ifc\w+)'", r"': '\1'", s)
    try:
        return ast.literal_eval(s)
    except Exception as e:
        print('  overgeslagen (onleesbare rij):', s[:80]); return []

def psets(path, is_qto=False):
    out = {}
    for r in csv.DictReader(open(path, encoding='utf-8')):
        ae = []
        tv = r.get('applicable_type_value', '') or ''
        ents = lit(r['applicable_entities'])
        if '.PredefinedType=' in tv:
            pt = tv.split('.PredefinedType=')[1].upper()
            ae = [[e.split('/')[0], pt] for e in ents]
        else:
            ae = [[s.split('/')[0], s.split('/')[1].upper() if '/' in s else None] for s in ents]
        props = {}
        for p in lit(r['property_definitions']):
            dt = p.get('data_type') or {}
            props[p['property_name']] = [p['property_type'], dt.get('instance') if isinstance(dt, dict) else None,
                                         dt.get('values') if isinstance(dt, dict) and 'values' in dt else None]
        out[r['Name']] = {'t': r.get('template_type', ''), 'ae': ae, 'p': props}
    return out

def lines(path):
    return [l.strip() for l in open(path, encoding='utf-8') if l.strip()]

def first_col(path):
    return [l.split(',')[0].split('\t')[0].strip() for l in lines(path) if not l.lower().startswith(('name,', 'applicableentity'))]

data = {'psets': {}, 'qtos': {}, 'repTypes': {}, 'repIds': {}, 'ctxIds': {}, 'projectDecl': {}}
for s in ('IFC2X3', 'IFC4', 'IFC4X3'):
    d = os.path.join(res, s)
    data['psets'][s] = psets(os.path.join(d, 'pset_definitions.csv'))
    q = os.path.join(d, 'qto_definitions.csv')
    if os.path.exists(q): data['qtos'][s] = psets(q, True)
    data['repTypes'][s] = [x.rstrip(',') for x in first_col(os.path.join(d, 'valid_ShapeRepresentationType.csv'))]
    for k, fn in (('repIds', 'valid_ShapeRepresentationIdentifier.csv'), ('ctxIds', 'valid_ContextIdentifier.csv')):
        p = os.path.join(d, fn)
        if os.path.exists(p): data[k][s] = first_col(p)
    data['projectDecl'][s] = first_col(os.path.join(d, 'valid_ProjectDeclaration.csv'))
data['spatialComp'] = [[a.strip() for a in l.split(',')] for l in lines(os.path.join(res, 'spatial_CompositionTable.csv'))[1:]]
data['stairComp'] = [[a.strip() for a in l.split(',')] for l in lines(os.path.join(res, 'stair_CompositionTable.csv'))[1:]]
cu = list(csv.DictReader(open(os.path.join(res, 'valid_ConversionBasedUnits.csv'), encoding='utf-8')))
data['convUnits'] = [{'n': r['Name'].lower(), 'u': r['UnitType'], 'f': float(r['ConversionFactor']), 'p': r['SIUnitPrefix'] or None, 's': r['SIUnitName']} for r in cu]

# IFC102: tabellen per scenario
feat = open(os.path.join(G, 'features/rules/IFC/IFC102_Absence-of-deprecated-entities.feature'), encoding='utf-8').read()
dep = {s: {'entities': [], 'attrs': [], 'values': [], 'explicit': []} for s in ('IFC2X3', 'IFC4', 'IFC4X3')}
for sc in re.split(r'\n\s*Scenario', feat)[1:]:
    title = sc.split('\n', 1)[0]
    sm = re.search(r"- (IFC4\.3|IFC4|IFC2X3)", title)
    if not sm: continue
    s = {'IFC4.3': 'IFC4X3', 'IFC4': 'IFC4', 'IFC2X3': 'IFC2X3'}[sm.group(1)]
    rows = [[c.strip() for c in l.strip().strip('|').split('|')] for l in sc.split('\n') if l.strip().startswith('|')]
    if not rows: continue
    head, body = rows[0], rows[1:]
    kind = 'explicit' if 'explicitly' in title else 'entities' if 'entities' in title else 'attrs' if 'attributes' in title else 'values' if 'enumerated' in title else None
    if not kind: continue
    for b in body:
        row = dict(zip(head, b))
        if kind in ('entities', 'explicit'): dep[s][kind].append(row['Entity'])
        elif kind == 'attrs': dep[s]['attrs'].append([row['Entity'], row['Attribute']])
        else: dep[s]['values'].append([row['Entity'], row.get('Attribute', 'PredefinedType'), re.findall(r"'([^']+)'", row['Value'])])
data['deprecated'] = dep

# EXPRESS WHERE-regels (defined types + PredefinedType/ObjectType + CorrectTypeAssigned)
def express_rules(path, prefix):
    t = re.sub(r'\(\*.*?\*\)', '', open(path, encoding='latin-1').read(), flags=re.S)
    ranges = {}
    for m in re.finditer(r'TYPE (\w+) = ([^;]*);\s*WHERE(.*?)END_TYPE;', t, re.S):
        rules = []
        for r in re.split(r';', m.group(3)):
            r = ' '.join(r.split())
            if ':' not in r: continue
            nm, ex = [x.strip() for x in r.split(':', 1)]
            ex2 = ex.replace(' ', '')
            mm = re.fullmatch(r'SELF(>=|>)(-?[\d.]+)', ex2)
            if mm: rules.append([nm, 'cmp', mm.group(1), float(mm.group(2))]); continue
            mm = re.fullmatch(r'\{(-?[\d.]+)(<=|<)SELF(<=|<)(-?[\d.]+)\}', ex2)
            if mm: rules.append([nm, 'range', float(mm.group(1)), mm.group(2), mm.group(3), float(mm.group(4))]); continue
            mm = re.fullmatch(r"SELFIN\[(.*)\]", ex2)
            if mm: rules.append([nm, 'in', re.findall(r"'([^']*)'", ex)]); continue
        if rules: ranges[m.group(1)] = rules
    pdt, typed = {}, {}
    for m in re.finditer(r'ENTITY (\w+)(.*?)END_ENTITY;', t, re.S):
        w = re.search(r'\bWHERE\b(.*)', m.group(2), re.S)
        if not w: continue
        for r in re.split(r';\s*\n', w.group(1)):
            r = ' '.join(r.split())
            if ':' not in r: continue
            nm, ex = [x.strip() for x in r.split(':', 1)]
            mm = re.search(r'\((\w+) <> (\w+)\.USERDEFINED\)', ex)
            ee = re.search(r'USERDEFINED\)\s*AND\s*EXISTS\s*\(\s*(?:SELF\\\w+\.)?(\w+)\s*\)', ex)
            if mm and ee and 'USERDEFINED' in ex:
                pdt[m.group(1)] = [nm, mm.group(1), ee.group(1), 'NOT(EXISTS(' in ex]
            tm = re.search(r"'" + prefix + r"\.(IFC\w+)' IN TYPEOF\(SELF\\IfcObject\.IsTypedBy\[1\]\.RelatingType\)", ex)
            if tm: typed[m.group(1)] = [nm, tm.group(1)]
            tm2 = re.search(r"'" + prefix + r"\.(IFC\w+)' IN TYPEOF\(SELF\\IfcObject\.IsDefinedBy\[1\]", ex)
    return {'ranges': ranges, 'pdt': pdt, 'typed': typed}

data['express'] = {'IFC2X3': express_rules(os.path.join(R, 'IFC2X3_TC1.exp'), 'IFC2X3'),
                   'IFC4': express_rules(os.path.join(R, 'IFC4_ADD2_TC1.exp'), 'IFC4')}
json.dump(data, open(OUT, 'w'), separators=(',', ':'))
for s in ('IFC2X3', 'IFC4', 'IFC4X3'):
    print(s, len(data['psets'][s]), 'psets', len(data['qtos'].get(s, {})), 'qtos', {k: len(v) for k, v in dep[s].items()})
for s in ('IFC2X3', 'IFC4'):
    e = data['express'][s]; print(s, 'ranges', len(e['ranges']), 'pdt', len(e['pdt']), 'typed', len(e['typed']))
print('size', os.path.getsize(OUT))
