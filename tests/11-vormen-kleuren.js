const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const vol = t => { let v = 0; for (let k = 0; k + 8 < t.length; k += 9) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.slice(k, k + 9); v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx); } return v / 6; };
// blok 1000 x 200 x 1000 (wand) met een doorgaande sparing 400 x 400
const box = (x0, y0, z0, x1, y1, z1) => { const v = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0], t = [];
  for (const q of [[0,0,0,0,1,0,1,1,0,1,0,0],[0,0,1,1,0,1,1,1,1,0,1,1],[0,0,0,1,0,0,1,0,1,0,0,1],[0,1,0,0,1,1,1,1,1,1,1,0],[0,0,0,0,0,1,0,1,1,0,1,0],[1,0,0,1,1,0,1,1,1,1,0,1]]) {
    const a = v(q[0], q[1], q[2]), b = v(q[3], q[4], q[5]), c = v(q[6], q[7], q[8]), d = v(q[9], q[10], q[11]); t.push(...a, ...b, ...c, ...a, ...c, ...d); } return t; };
const wall = box(0, 0, 0, 1000, 200, 1000), hole = box(300, -50, 300, 700, 250, 700);
const r = IFC.csg(wall, hole, 'sub');
assert(Math.abs(vol(r) - (1000 * 200 * 1000 - 400 * 200 * 400)) < 1, 'sparing uitgesneden: inhoud klopt (' + Math.round(vol(r)) + ')');
const i = IFC.csg(wall, hole, 'int');
assert(Math.abs(vol(i) - 400 * 200 * 400) < 1, 'doorsnede van twee blokken klopt');

// IFC: wand (extrusie) met sparing via IfcRelVoidsElement, kleur via IfcStyledItem; balk met kleur via materiaal; halfruimte-afsnijding
const src = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC2X3'));\nENDSEC;\nDATA;\n#1=IFCCARTESIANPOINT((0.,0.,0.));\n#2=IFCAXIS2PLACEMENT3D(#1,$,$);\n#3=IFCLOCALPLACEMENT($,#2);\n#4=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);\n#5=IFCUNITASSIGNMENT((#4));\n#6=IFCPROJECT('p',$,'x',$,$,$,$,$,#5);\n" +
 "#10=IFCCARTESIANPOINT((500.,100.));\n#11=IFCAXIS2PLACEMENT2D(#10,$);\n#12=IFCRECTANGLEPROFILEDEF(.AREA.,$,#11,1000.,200.);\n#13=IFCDIRECTION((0.,0.,1.));\n#14=IFCEXTRUDEDAREASOLID(#12,#2,#13,1000.);\n#15=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#14));\n#16=IFCPRODUCTDEFINITIONSHAPE($,$,(#15));\n#17=IFCWALL('w',$,'wand',$,$,#3,#16,$);\n" +
 "#20=IFCCOLOURRGB($,1.,0.,0.);\n#21=IFCSURFACESTYLERENDERING(#20,0.,$,$,$,$,$,$,.FLAT.);\n#22=IFCSURFACESTYLE('rood',.BOTH.,(#21));\n#23=IFCPRESENTATIONSTYLEASSIGNMENT((#22));\n#24=IFCSTYLEDITEM(#14,(#23),$);\n" +
 "#30=IFCCARTESIANPOINT((500.,-50.,300.));\n#31=IFCAXIS2PLACEMENT3D(#30,$,$);\n#32=IFCLOCALPLACEMENT(#3,#31);\n#33=IFCCARTESIANPOINT((0.,150.));\n#34=IFCAXIS2PLACEMENT2D(#33,$);\n#35=IFCRECTANGLEPROFILEDEF(.AREA.,$,#34,400.,300.);\n#36=IFCEXTRUDEDAREASOLID(#35,#2,#13,400.);\n#37=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#36));\n#38=IFCPRODUCTDEFINITIONSHAPE($,$,(#37));\n#39=IFCOPENINGELEMENT('o',$,'sparing',$,$,#32,#38,$);\n#40=IFCRELVOIDSELEMENT('v',$,$,$,#17,#39);\n" +
 "#50=IFCCARTESIANPOINT((0.,0.,2000.));\n#51=IFCAXIS2PLACEMENT3D(#50,$,$);\n#52=IFCLOCALPLACEMENT($,#51);\n#53=IFCEXTRUDEDAREASOLID(#12,#2,#13,1000.);\n#54=IFCPLANE(#55);\n#56=IFCCARTESIANPOINT((0.,0.,500.));\n#55=IFCAXIS2PLACEMENT3D(#56,$,$);\n#57=IFCHALFSPACESOLID(#54,.F.);\n#58=IFCBOOLEANCLIPPINGRESULT(.DIFFERENCE.,#53,#57);\n#59=IFCSHAPEREPRESENTATION($,'Body','Clipping',(#58));\n#60=IFCPRODUCTDEFINITIONSHAPE($,$,(#59));\n#61=IFCBEAM('b',$,'balk',$,$,#52,#60,$);\n" +
 "#70=IFCMATERIAL('glas');\n#71=IFCCOLOURRGB($,0.,0.,1.);\n#72=IFCSURFACESTYLERENDERING(#71,0.6,$,$,$,$,$,$,.FLAT.);\n#73=IFCSURFACESTYLE('glas',.BOTH.,(#72));\n#74=IFCPRESENTATIONSTYLEASSIGNMENT((#73));\n#75=IFCSTYLEDITEM($,(#74),$);\n#76=IFCSTYLEDREPRESENTATION($,'Style','Material',(#75));\n#77=IFCMATERIALDEFINITIONREPRESENTATION($,$,(#76),#70);\n#78=IFCRELASSOCIATESMATERIAL('m',$,$,$,(#61),#70);\n" +
 "ENDSEC;\nEND-ISO-10303-21;\n";
const m = IFC.load(new TextEncoder().encode(src), 'x'); const j = IFC.geometry(m); while (!j.step(1e9));
const mj = IFC.geometry(m, { mesh: true, ids: [17, 61], inst: true }); while (!mj.step(1e9));
const tri = g => { const t = []; for (let k = 0; k < g.length; k += 6) t.push(g[k], g[k + 1], g[k + 2]); return t; };
const wv = vol(tri(m.mesh.get(17))), bv = vol(tri(m.mesh.get(61)));
assert(Math.abs(wv - (1000 * 200 * 1000 - 400 * 200 * 400)) < 5, 'wand met sparing uit IFC: ' + Math.round(wv));
assert(Math.abs(bv - 1000 * 200 * 500) < 5, 'balk afgesneden door halfruimte: ' + Math.round(bv));
const c1 = m.meshCol.get(17), c2 = m.meshCol.get(61);
assert(c1 === (255 | 255 << 24) >>> 0, 'wand rood uit stijl');
assert((c2 & 0xffffff) === 255 << 16 && (c2 >>> 24) === 102, 'balk blauw en deels doorzichtig via materiaal');
