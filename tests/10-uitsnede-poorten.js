const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const txt = b => Buffer.from(b).toString('latin1');
// twee leidingen, elk met een aansluitpunt waarvan de plaatsing onder die van de leiding hangt
const src = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC2X3'));\nENDSEC;\nDATA;\n#1=IFCCARTESIANPOINT((0.,0.,0.));\n#2=IFCAXIS2PLACEMENT3D(#1,$,$);\n#3=IFCLOCALPLACEMENT($,#2);\n#4=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);\n#5=IFCUNITASSIGNMENT((#4));\n#6=IFCPROJECT('p',$,'x',$,$,$,$,$,#5);\n" +
 "#7=IFCBUILDINGSTOREY('s',$,'00',$,$,#3,$,$,.ELEMENT.,0.);\n" +
 "#10=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,100.,100.);\n#11=IFCDIRECTION((0.,0.,1.));\n#12=IFCEXTRUDEDAREASOLID(#10,#2,#11,1000.);\n#13=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#12));\n#14=IFCPRODUCTDEFINITIONSHAPE($,$,(#13));\n" +
 "#20=IFCLOCALPLACEMENT(#3,#2);\n#21=IFCFLOWSEGMENT('a',$,'leiding a',$,$,#20,#14,$);\n#22=IFCLOCALPLACEMENT(#20,#2);\n#23=IFCDISTRIBUTIONPORT('pa',$,'poort a',$,$,#22,$,.SOURCE.);\n#24=IFCRELCONNECTSPORTTOELEMENT('ra',$,$,$,#23,#21);\n" +
 "#30=IFCCARTESIANPOINT((5000.,0.,0.));\n#31=IFCAXIS2PLACEMENT3D(#30,$,$);\n#32=IFCLOCALPLACEMENT(#3,#31);\n#33=IFCFLOWSEGMENT('b',$,'leiding b',$,$,#32,#14,$);\n#34=IFCLOCALPLACEMENT(#32,#2);\n#35=IFCDISTRIBUTIONPORT('pb',$,'poort b',$,$,#34,$,.SINK.);\n#36=IFCRELCONNECTSPORTTOELEMENT('rb',$,$,$,#35,#33);\n#37=IFCRELCONNECTSPORTS('rc',$,$,$,#23,#35,$);\n" +
 "#40=IFCRELCONTAINEDINSPATIALSTRUCTURE('rs',$,$,$,(#21,#33,#23,#35),#7);\nENDSEC;\nEND-ISO-10303-21;\n";
const m = IFC.load(new TextEncoder().encode(src), 'x'); const j = IFC.geometry(m); while (!j.step(1e9));
const t = txt(IFC.filter(m, [33]).bytes);
assert(/#21=/.test(t) && /#23=/.test(t) && /#24=/.test(t), 'leiding a en zijn aansluitpunt blijven');
assert(!/#33=/.test(t) && !/#35=/.test(t) && !/#36=/.test(t) && !/#37=/.test(t), 'leiding b, zijn aansluitpunt en de verbindingen ermee vallen weg');
assert(/#7=/.test(t) && /#40=IFCRELCONTAINEDINSPATIALSTRUCTURE\('rs',\$,\$,\$,\(#21,#23\),#7\)/.test(t), 'bouwlaag blijft, de relatie is opgeschoond');
const defs = new Set([...t.matchAll(/^#(\d+)=/gm)].map(x => x[1])); let miss = 0; for (const x of t.slice(t.indexOf('DATA;')).matchAll(/#(\d+)/g)) if (!defs.has(x[1])) miss++;
assert(miss === 0, 'geen loze verwijzingen');
// type en systeem zonder overgebleven objecten vallen weg
{
  const src2 = src.replace("#40=", "#50=IFCPIPESEGMENTTYPE('tb',$,'type b',$,$,$,$,$,$,.RIGIDSEGMENT.);\n#51=IFCRELDEFINESBYTYPE('dt',$,$,$,(#33),#50);\n#52=IFCMATERIAL('staal');\n#53=IFCRELASSOCIATESMATERIAL('am',$,$,$,(#50,#21),#52);\n#54=IFCSYSTEM('sy',$,'systeem b',$,$);\n#55=IFCRELASSIGNSTOGROUP('ag',$,$,$,(#33),$,#54);\n#56=IFCRELSERVICESBUILDINGS('sb',$,$,$,#54,(#7));\n#40=");
  const m2 = IFC.load(new TextEncoder().encode(src2), 'x'); const j2 = IFC.geometry(m2); while (!j2.step(1e9));
  const t2 = txt(IFC.filter(m2, [33]).bytes);
  assert(!/#50=/.test(t2) && !/#51=/.test(t2), 'ongebruikt type valt weg');
  assert(/#53=IFCRELASSOCIATESMATERIAL\('am',\$,\$,\$,\(#21\),#52\)/.test(t2), 'materiaalrelatie houdt alleen leiding a');
  assert(!/#54=/.test(t2) && !/#55=/.test(t2) && !/#56=/.test(t2), 'leeg systeem en zijn relaties vallen weg');
  const d2 = new Set([...t2.matchAll(/^#(\d+)=/gm)].map(x => x[1])); let mm = 0; for (const x of t2.slice(t2.indexOf('DATA;')).matchAll(/#(\d+)/g)) if (!d2.has(x[1])) mm++;
  assert(mm === 0, 'geen loze verwijzingen (types/systemen)');
}
