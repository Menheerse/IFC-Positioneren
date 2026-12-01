const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const run = (m, o) => { const j = IFC.geometry(m, o); while (!j.step(1e9)); return j; };
// drie ramen met dezelfde vorm (mapped item), elk met eigen plaatsing en een geschaalde/gedraaide operator
const src = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n" +
 "#1=IFCCARTESIANPOINT((0.,0.,0.));\n#2=IFCAXIS2PLACEMENT3D(#1,$,$);\n#3=IFCLOCALPLACEMENT($,#2);\n#4=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);\n#5=IFCUNITASSIGNMENT((#4));\n#6=IFCPROJECT('p',$,'x',$,$,$,$,$,#5);\n" +
 "#10=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,1.,2.);\n#11=IFCDIRECTION((0.,0.,1.));\n#12=IFCEXTRUDEDAREASOLID(#10,#2,#11,0.5);\n#13=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#12));\n#14=IFCREPRESENTATIONMAP(#2,#13);\n" +
 "#20=IFCCARTESIANPOINT((10.,0.,0.));\n#21=IFCDIRECTION((0.,1.,0.));\n#22=IFCCARTESIANTRANSFORMATIONOPERATOR3D(#21,$,#20,2.,$);\n#23=IFCMAPPEDITEM(#14,#22);\n#24=IFCCARTESIANTRANSFORMATIONOPERATOR3D($,$,#1,1.,$);\n#25=IFCMAPPEDITEM(#14,#24);\n" +
 "#30=IFCSHAPEREPRESENTATION($,'Body','MappedRepresentation',(#23));\n#31=IFCPRODUCTDEFINITIONSHAPE($,$,(#30));\n#32=IFCSHAPEREPRESENTATION($,'Body','MappedRepresentation',(#25));\n#33=IFCPRODUCTDEFINITIONSHAPE($,$,(#32));\n" +
 "#40=IFCCARTESIANPOINT((0.,5.,1.));\n#41=IFCAXIS2PLACEMENT3D(#40,$,$);\n#42=IFCLOCALPLACEMENT(#3,#41);\n" +
 "#50=IFCWINDOW('a',$,'r1',$,$,#3,#31,$,$,$,$);\n#51=IFCWINDOW('b',$,'r2',$,$,#42,#33,$,$,$,$);\n#52=IFCWINDOW('c',$,'r3',$,$,#42,#31,$,$,$,$);\n" +
 "#60=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#12,#25));\n#61=IFCPRODUCTDEFINITIONSHAPE($,$,(#60));\n#62=IFCSLAB('d',$,'gemengd',$,$,#3,#61,$,$);\nENDSEC;\nEND-ISO-10303-21;\n";
const mk = () => { const m = IFC.load(new TextEncoder().encode(src), 'x'); run(m); return m; };
const A = mk(), B = mk();
run(A, { mesh: true, ids: A.prodIds });                 // alles platgeslagen
run(B, { mesh: true, ids: B.prodIds, inst: true });     // met instancing
assert(B.mapMesh.size === 1 && B.instOut.length === 4, 'één vorm één keer omgezet, vier keer gebruikt (' + B.mapMesh.size + ', ' + B.instOut.length + ')');
assert(B.mesh.get(50).length === 0 && B.mesh.get(62).length === 12 * 18, 'producten met alleen een herhaalde vorm hebben geen eigen driehoeken; gemengd houdt de eigen extrusie');
// zelfde driehoeken in de wereld: instance-matrix × vorm == platgeslagen
const world = (B) => { const out = new Map(); for (const id of B.prodIds) out.set(id, Array.from(B.mesh.get(id)).filter((_, i) => i % 6 < 3).map((v, i) => v + B.meshOrigin[i % 3]));
  for (const ins of B.instOut) { const g = B.mapMesh.get(ins.map), M = ins.M, f = B.f, l = out.get(ins.prod);
    for (let i = 0; i < g.length; i += 6) { const q = [g[i], g[i + 1], g[i + 2]]; l.push(M[0] * q[0] + M[3] * q[1] + M[6] * q[2] + M[9] * f, M[1] * q[0] + M[4] * q[1] + M[7] * q[2] + M[10] * f, M[2] * q[0] + M[5] * q[1] + M[8] * q[2] + M[11] * f); } }
  return out; };
const WA = world(Object.assign(A, { instOut: [], mapMesh: new Map() })), WB = world(B);
const key = l => { const t = []; for (let i = 0; i < l.length; i += 9) t.push(l.slice(i, i + 9).map(v => v.toFixed(3)).join(',')); return t.sort().join('|'); };
let same = true; for (const id of A.prodIds) if (key(WA.get(id)) !== key(WB.get(id))) { same = false; console.log('verschil bij', id); }
assert(same, 'instancing geeft exact dezelfde driehoeken in de wereld als platslaan (ook geschaald, gedraaid en verplaatst)');
