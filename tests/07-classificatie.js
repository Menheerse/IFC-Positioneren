const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const run = m => { const j = IFC.geometry(m); while (!j.step(5)); return j; };
const K = IFC.load(IFC.demo('klant'), 'k'); run(K); IFC.classes(K);
const count = (arr) => arr.reduce((a, v) => (a[v] = (a[v] || 0) + 1, a), {});
console.log(count(K.prodType));
assert(K.prodType.length === K.prodIds.length && K.prodType.filter(t => t === 'IFCCOLUMN').length === 24, 'elementtype per object: 24 kolommen');
const cl = count(K.prodClass.map(l => l.join('+')));
console.log(cl);
assert(cl['NL-SfB\u000128.1\u0001Hoofddraagconstructies; kolommen'] === 24 && cl['NL-SfB\u000121.1\u0001Buitenwanden; constructief'] === 4, 'classificatie per object gevonden');
// via type, IFC2x3-volgorde en tekencodering
const enc = new TextEncoder();
const src = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC2X3'));\nENDSEC;\nDATA;\n#1=IFCCARTESIANPOINT((0.,0.,0.));\n#2=IFCAXIS2PLACEMENT3D(#1,$,$);\n#3=IFCLOCALPLACEMENT($,#2);\n#4=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);\n#5=IFCUNITASSIGNMENT((#4));\n#6=IFCPROJECT('p',$,'x',$,$,$,$,$,#5);\n" +
 "#40=IFCSHAPEREPRESENTATION($,'Body','x',());\n#41=IFCPRODUCTDEFINITIONSHAPE($,$,(#40));\n#10=IFCWALL('w1',$,'a',$,$,#3,#41,$);\n#11=IFCWALL('w2',$,'b',$,$,#3,#41,$);\n#12=IFCDOOR('d1',$,'c',$,$,#3,#41,$,$,$);\n" +
 "#20=IFCWALLTYPE('t',$,'type',$,$,$,$,$,$,.STANDARD.);\n#21=IFCRELDEFINESBYTYPE('r1',$,$,$,(#10,#11),#20);\n" +
 "#30=IFCCLASSIFICATION('x','1',$,'STABU');\n#31=IFCCLASSIFICATIONREFERENCE($,'22.2','Binnenwanden; niet-constructief, ge\\X2\\00EF\\X0\\soleerd',#30);\n#32=IFCRELASSOCIATESCLASSIFICATION('r2',$,$,$,(#20),#31);\n" +
 "#33=IFCCLASSIFICATIONREFERENCE($,'31.2',$,#34);\n#34=IFCCLASSIFICATIONREFERENCE($,'31',$,#30);\n#35=IFCRELASSOCIATESCLASSIFICATION('r3',$,$,$,(#12,#11),#33);\nENDSEC;\nEND-ISO-10303-21;\n";
const M = IFC.load(enc.encode(src), 'x');
// zonder vorm: objecten via prodIds handmatig, zoals de app na het inlezen heeft
run(M); console.log(M.prodIds, M.prodType);
IFC.classes(M);
const byId = Object.fromEntries(M.prodIds.map((id, i) => [id, M.prodClass[i].map(k => k.split('\u0001').join('|'))]));
console.log(byId);
assert(byId[10][0] === 'STABU|22.2|Binnenwanden; niet-constructief, geïsoleerd', 'classificatie via het type, met tekencodering');
assert(byId[11].length === 1 && byId[11][0] === 'STABU|31.2|' && byId[12][0] === 'STABU|31.2|', 'directe koppeling gaat voor het type; systeem via bovenliggende referentie');
