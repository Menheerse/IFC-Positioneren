const IFC = require('../src/core.js'); const enc = new TextEncoder();
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const run = m => { const j = IFC.geometry(m); let n = 0; while (!j.step(5)) n++; return j; };
const K = IFC.load(IFC.demo('klant'), 'k'); const j = run(K);
console.log('klant: producten met vorm', j.products, 'lijnstukken', K.nseg, 'grenzen', K.min, K.max);
assert(j.products === 29 && K.nseg === 29 * 12, 'voorbeeld: 29 blokken × 12 randen');
// eerste kolom A1 400x400x3200 rond (0,0)
const s = [...K.segs.slice(0, 6)]; assert(s[0] === -200 && s[1] === -200 && s[3] === 200 && s[2] === 0, 'kolom staat op de goede plek: ' + s);
// brep-kubus uit driehoeken (eigen punt per vlak), driehoeksnet, mapped item, boog, in meters
const cube = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
const tris = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
let L = [], n = 100; const A = s => { n++; L.push('#' + n + '=' + s + ';'); return n; };
const faces = tris.map(t => { const ps = t.map(i => A(`IFCCARTESIANPOINT((${cube[i].map(v => v.toFixed(1)).join(',')}))`)); const lp = A(`IFCPOLYLOOP((${ps.map(i => '#' + i).join(',')}))`); const b = A(`IFCFACEOUTERBOUND(#${lp},.T.)`); return A(`IFCFACE((#${b}))`); });
const sh = A(`IFCCLOSEDSHELL((${faces.map(i => '#' + i).join(',')}))`), brep = A(`IFCFACETEDBREP(#${sh})`);
const plist = A(`IFCCARTESIANPOINTLIST3D((${cube.map(c => '(' + c.map(v => v.toFixed(1)).join(',') + ')').join(',')}))`);
const tfs = A(`IFCTRIANGULATEDFACESET(#${plist},$,.T.,(${tris.map(t => '(' + t.map(i => i + 1).join(',') + ')').join(',')}),$)`);
const head = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n" +
"#1=IFCCARTESIANPOINT((0.,0.,0.));\n#2=IFCAXIS2PLACEMENT3D(#1,$,$);\n#3=IFCLOCALPLACEMENT($,#2);\n#4=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);\n#5=IFCUNITASSIGNMENT((#4));\n#6=IFCPROJECT('p',$,'x',$,$,$,$,$,#5);\n" +
"#10=IFCCARTESIANPOINT((10.,0.,0.));\n#11=IFCAXIS2PLACEMENT3D(#10,$,$);\n#12=IFCLOCALPLACEMENT(#3,#11);\n" +
"#20=IFCCARTESIANPOINT((0.,5.,0.));\n#21=IFCCARTESIANTRANSFORMATIONOPERATOR3D($,$,#20,2.,$);\n";
const body = L.join('\n') + `\n#30=IFCSHAPEREPRESENTATION($,'Body','Brep',(#${brep}));\n#31=IFCPRODUCTDEFINITIONSHAPE($,$,(#30));\n#32=IFCBUILDINGELEMENTPROXY('a',$,'brep',$,$,#12,#31,$,$);\n` +
`#40=IFCSHAPEREPRESENTATION($,'Body','Tessellation',(#${tfs}));\n#41=IFCPRODUCTDEFINITIONSHAPE($,$,(#40));\n#42=IFCBUILDINGELEMENTPROXY('b',$,'net',$,$,#3,#41,$,$);\n` +
`#50=IFCREPRESENTATIONMAP(#2,#30);\n#51=IFCMAPPEDITEM(#50,#21);\n#52=IFCSHAPEREPRESENTATION($,'Body','MappedRepresentation',(#51));\n#53=IFCPRODUCTDEFINITIONSHAPE($,$,(#52));\n#54=IFCBUILDINGELEMENTPROXY('c',$,'kopie',$,$,#3,#53,$,$);\n` +
`#60=IFCCIRCLE(#2,1.);\n#61=IFCTRIMMEDCURVE(#60,(IFCPARAMETERVALUE(0.)),(IFCPARAMETERVALUE(3.14159265)),.T.,.PARAMETER.);\n#62=IFCCOMPOSITECURVESEGMENT(.CONTINUOUS.,.T.,#61);\n#63=IFCCOMPOSITECURVE((#62),.F.);\n#64=IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,#63);\n#65=IFCDIRECTION((0.,0.,1.));\n#66=IFCEXTRUDEDAREASOLID(#64,$,#65,3.);\n#67=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#66));\n#68=IFCPRODUCTDEFINITIONSHAPE($,$,(#67));\n#69=IFCSLAB('d',$,'halve cirkel',$,$,#3,#68,$,$);\n` +
`#70=IFCOPENINGELEMENT('e',$,'sparing',$,$,#3,#31,$,$);\n#71=IFCRELDEFINESBYPROPERTIES('f',$,$,$,(#69),#6);\nENDSEC;\nEND-ISO-10303-21;\n`;
const G = IFC.load(enc.encode(head + body), 'g'); const jg = run(G);
const segsOf = (from, cnt) => { const o = []; for (let i = from; i < from + cnt; i++) o.push([...G.segs.slice(i * 6, i * 6 + 6)]); return o; };
console.log('test: producten', jg.products, 'lijnstukken', G.nseg);
assert(jg.products === 4, '4 objecten met vorm, sparing overgeslagen');
const b1 = segsOf(0, 12), xs = b1.flat().filter((v, i) => i % 3 === 0);
assert(Math.min(...xs) === 10000 && Math.max(...xs) === 11000, 'brep: 12 randen (geen diagonalen), op x 10–11 m');
const b2 = segsOf(12, 12).flat(); assert(Math.max(...b2) === 1000 && Math.min(...b2) === 0, 'driehoeksnet: 12 randen');
const b3 = segsOf(24, 12).flat(), y3 = b3.filter((v, i) => i % 3 === 1);
assert(Math.min(...y3) === 5000 && Math.max(...y3) === 7000, 'mapped item: verschoven 5 m en 2× geschaald');
const rest = G.nseg - 36, b4 = segsOf(36, rest).flat(), z4 = b4.filter((v, i) => i % 3 === 2), yy = b4.filter((v, i) => i % 3 === 1);
assert(rest > 15 && Math.max(...z4) === 3000 && Math.min(...yy) > -1 && Math.max(...yy) > 999, 'extrusie van halve cirkel: ' + rest + ' lijnstukken, boog aan de +Y-kant');
// samenvoegen werkt nog steeds met de nieuwe voorbeeldmodellen
const T = IFC.load(IFC.demo('trap'), 't'); const M = IFC.load(new Uint8Array(Buffer.concat(IFC.merge(K, null, [{ m: T, T: [1,0,0,0,1,0,0,0,1,21600,5400,0] }]).map(p => Buffer.from(p.buffer, p.byteOffset, p.length)))), 'm');
const jm = run(M); run(T); assert(M.nseg === K.nseg + T.nseg && jm.products === 29 + 37, 'samengevoegd bestand: alle vormen aanwezig (' + M.nseg + ')');
