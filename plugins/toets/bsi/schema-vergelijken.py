#!/usr/bin/env python3
"""Vergelijkt schemas.json van de plugin met de officiële EXPRESS-schema's van buildingSMART.
Gebruik: python3 plugins/toets/bsi/schema-vergelijken.py <map met een kloon van github.com/buildingSMART/Standards-builds>
Vergelijkt entiteiten, supertypen, attributen (naam, optioneel, type, lijstgrenzen), afgeleide attributen, enumeraties,
selecties, omgekeerde relaties (INVERSE) en uniekheidsregels (UNIQUE). Elk verschil laat de controle mislukken."""
import re,json,sys,os
REP=sys.argv[1]+'/IFC/RELEASE/'
S=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','schemas.json')))
def parse(f):
    t=open(f,encoding='latin1').read(); t=re.sub(r'\(\*.*?\*\)','',t,flags=re.S); t=re.sub(r'--[^\n]*','',t)
    E={};T={}
    for m in re.finditer(r'\bTYPE\s+(\w+)\s*=\s*(.*?);(.*?)END_TYPE\s*;',t,re.S):
        T[m[1]]=re.sub(r'\s+',' ',m[2]).strip()
    for m in re.finditer(r'\bENTITY\s+(\w+)(.*?)END_ENTITY\s*;',t,re.S):
        b=m[2]; head,_,body=b.partition(';')
        sup=re.search(r'SUBTYPE OF\s*\(\s*(\w+)\s*\)',head); abs_=bool(re.search(r'ABSTRACT',head))
        part=re.split(r'(?<!OF )\b(DERIVE|INVERSE|UNIQUE|WHERE)\b',body); at=[]
        for a in part[0].split(';'):
            a=re.sub(r'\s+',' ',a).strip()
            if not a: continue
            n,_,ty=a.partition(':');ty=ty.strip();o=ty.startswith('OPTIONAL ');at.append((n.strip(),o,ty[9:].strip() if o else ty))
        der=[]
        for k in range(1,len(part),2):
            if part[k]=='DERIVE': der=re.findall(r'SELF\\\w+\.(\w+)\s*:',part[k+1])
        E[m[1]]=(sup[1] if sup else None,abs_,at,der)
    return E,T

def omgekeerd(f):
    t=open(f,encoding='latin1').read(); t=re.sub(r'\(\*.*?\*\)','',t,flags=re.S); t=re.sub(r'--[^\n]*','',t)
    E,_=parse(f);I=[];U=[]
    def idx(ent,at):
        ch=[];k=ent
        while k: ch.insert(0,k);k=E[k][0]
        A=[a[0] for c in ch for a in E[c][2]]
        return A.index(at)
    for m in re.finditer(r'\bENTITY\s+(\w+)(.*?)END_ENTITY\s*;',t,re.S):
        part=re.split(r'(?<!OF )\b(DERIVE|INVERSE|UNIQUE|WHERE)\b',m[2])
        for k in range(1,len(part),2):
            if part[k]=='INVERSE':
                for a in part[k+1].split(';'):
                    a=re.sub(r'\s+',' ',a).strip()
                    if not a: continue
                    x=re.match(r'(?:SELF\\\w+\.)?(\w+)(?: RENAMED (\w+))? : (?:(SET|BAG) \[ ?(\d+) ?: ?(\?|\d+) ?\] OF )?(\w+) FOR (\w+)$',a,re.I)
                    if not x: print('??',m[1],a);continue
                    lo,hi=(int(x[4]),-1 if x[5]=='?' else int(x[5])) if x[3] else (1,1)
                    if lo>0 or hi>0: I.append([m[1],x[1],x[6],idx(x[6],x[7]),lo,hi])
            if part[k]=='UNIQUE':
                for a in part[k+1].split(';'):
                    a=a.strip()
                    if a: U.append([m[1],[idx(m[1],q.strip().split('.')[-1]) for q in a.split(':')[-1].split(',')]])
    return I,U

fouten=0
for v,f in(('IFC2X3','IFC2x3/TC1/EXPRESS/IFC2X3_TC1.exp'),('IFC4','IFC4/ADD2_TC1/EXPRESS/IFC4.exp'),('IFC4X3_ADD2','IFC4_3/HTML/IFC4X3_ADD2.exp')):
    f=REP+f
    E,T=parse(f);s=S[v];N=[e[0] for e in s['E']];bad=[];na=0
    U={n.upper():n for n in E}
    prim={'STRING':'S','REAL':'R','INTEGER':'I','NUMBER':'N','BOOLEAN':'B','LOGICAL':'L','BINARY':'Y'}
    def flat(n,acc):
        for x in re.findall(r'\w+',T[n].split('SELECT',1)[1]):
            if x in T and T[x].startswith('SELECT'): flat(x,acc)
            else: acc.add(x)
        return acc
    def ty(x):
        x=x.strip();m=re.match(r'(SET|LIST|ARRAY|BAG)\s*(?:\[\s*(\d+)\s*:\s*(\?|[\w.\\\\]+)\s*\])?\s*OF\s+(?:UNIQUE\s+)?(.*)$',x,re.I)
        if m: return [m[1][0].lower() if m[1]!='ARRAY' else 'a',int(m[2] or 0),-1 if (m[3] or '?')=='?' else (int(m[3]) if m[3].isdigit() else -9),ty(m[4])]
        w=re.match(r'\w+',x)[0]
        if w in prim: return prim[w]
        if w in E: return N.index(w)
        if w=='IfcGloballyUniqueId': return 'G'
        d=T[w]
        if d.startswith('SELECT'): return 'C'+w
        if d.startswith('ENUMERATION'): return 'E'+w
        r=ty(d); return 'S255' if w in('IfcLabel','IfcIdentifier') else r
    if set(N)!=set(E): bad.append(('entiteiten',set(N)^set(E)))
    for i,e in enumerate(s['E']):
        if e[0] not in E: continue
        sup,ab,at,der=E[e[0]]
        if (N[e[1]] if e[1]>=0 else None)!=sup: bad.append((e[0],'supertype',sup))
        if bool(e[2])!=ab: bad.append((e[0],'abstract',ab))
        if len(at)!=len(e[3]): bad.append((e[0],'aantal'));continue
        for (n,o,t),(n2,o2,t2) in zip(at,e[3]):
            na+=1
            w=ty(t)
            if n!=n2 or o!=bool(o2) or w!=t2: bad.append((e[0],n,o,t,w,(n2,o2,t2)))
        # afgeleid (ook geërfd)
        A=[];k=e[0];ch=[]
        while k: ch.insert(0,k);k=E[k][0]
        D=set()
        for k in ch: A+=[a[0] for a in E[k][2]];D|=set(E[k][3])
        if sorted(i for i,a in enumerate(A) if a in D)!=sorted(e[4]): bad.append((e[0],'afgeleid',D,e[4]))
    en={k:re.findall(r'\w+',x.split('OF',1)[1]) for k,x in T.items() if x.startswith('ENUMERATION')}
    for k,x in s['X'].items():
        if [z.upper() for z in en.get(k,[])]!=[z.upper() for z in x]: bad.append(('enum',k))
    for k,x in s['C'].items():
        if flat(k,set())!=set(x): bad.append(('select',k,flat(k,set())^set(x)))
    I,U=omgekeerd(f)
    if I!=s['I']: bad.append(('INVERSE',))
    if U!=s['U']: bad.append(('UNIQUE',))
    fouten+=len(bad)
    print(v,'entiteiten',len(E),'attributen',na,'enumeraties',len(s['X']),'selecties',len(s['C']),'omgekeerde relaties',len(I),'uniekheidsregels',len(U),'verschillen',len(bad))
    for b in bad[:15]: print('   ',b)
sys.exit(1 if fouten else 0)
