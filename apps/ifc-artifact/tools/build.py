import json
import os; os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
t=open('app/template.html',encoding='utf-8').read()
eng='\n;\n'.join(open('app/'+f,encoding='utf-8').read() for f in ('engine.js','checker.js','ids.js','ils.js','geom.js','compare.js'))
rules=open('schemas/rules_data.json',encoding='utf-8').read()
sch=open('schemas/schemas.json',encoding='utf-8').read()
smp=open('test/sample_ifc4.ifc',encoding='latin-1').read()
smp43=open('test/sample_ifc43.ifc',encoding='latin-1').read().replace('#90=IFCPIER','#90=IFCCOLUMN').replace("'Pijler 1',$,$,#74,$,$,$)","'Pijler 1',$,$,#74,$,$,.PIERSTEM.)")
for name,s in (('engine',eng),('schemas',sch),('sample',smp),('rules',rules)):
    assert '</' not in s or name=='engine' and '</script' not in s.lower(), name
t=t.replace('/*SCHEMAS*/',sch).replace('/*RULES*/',rules.replace('</','<\\/')).replace('/*ENGINE*/',eng).replace('/*SAMPLE*/',smp).replace('/*SAMPLE43*/',smp43).replace('/*VIEWER*/',open('app/viewer.js',encoding='utf-8').read())
open('app/index.html','w',encoding='utf-8').write(t)
print(len(t))
