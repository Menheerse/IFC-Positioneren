const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const run = (m, o) => { const j = IFC.geometry(m, o); while (!j.step(5)); return j; };
const area = M => { let s = 0; for (let i = 0; i < M.length; i += 18) { const a = [M[i], M[i+1], M[i+2]], b = [M[i+6]-a[0], M[i+7]-a[1], M[i+8]-a[2]], c = [M[i+12]-a[0], M[i+13]-a[1], M[i+14]-a[2]]; s += Math.hypot(b[1]*c[2]-b[2]*c[1], b[2]*c[0]-b[0]*c[2], b[0]*c[1]-b[1]*c[0]) / 2; } return s; };
// triangulatie: vierkant met vierkant gat
const sq = (x0, y0, s) => [[x0, y0, 0], [x0 + s, y0, 0], [x0 + s, y0 + s, 0], [x0, y0 + s, 0]];
const T = IFC.triangulate([sq(0, 0, 10), sq(3, 3, 4).reverse()]);
let A = 0; for (const t of T) { const b = [t[1][0]-t[0][0], t[1][1]-t[0][1]], c = [t[2][0]-t[0][0], t[2][1]-t[0][1]]; A += Math.abs(b[0]*c[1]-b[1]*c[0]) / 2; }
assert(Math.abs(A - 84) < 1e-9, 'vierkant 10×10 met gat 4×4: oppervlak 84 (' + A + ')');
const L = IFC.triangulate([[[0,0,0],[6,0,0],[6,2,0],[2,2,0],[2,6,0],[0,6,0]]]); let A2 = 0; for (const t of L) { const b = [t[1][0]-t[0][0], t[1][1]-t[0][1]], c = [t[2][0]-t[0][0], t[2][1]-t[0][1]]; A2 += Math.abs(b[0]*c[1]-b[1]*c[0]) / 2; }
assert(L.length === 4 && Math.abs(A2 - 20) < 1e-9, 'L-vorm (hol): 4 driehoeken, oppervlak 20');
// voorbeeld: kolom 400×400×3200 → 12 driehoeken, oppervlak 2·0,16 + 4·0,4·3,2 m² = 5,44 m²
const K = IFC.load(IFC.demo('klant'), 'k'); run(K);
assert(K.prodSeg.length === K.prodIds.length * 2 && K.prodSeg[1] === 12, 'per object het bereik van zijn randen vastgelegd');
const ids = K.prodIds.slice(0, 3); const j = run(K, { mesh: true, ids });
const M0 = K.mesh.get(ids[0]);
assert(M0.length === 12 * 18, 'kolom: 12 driehoeken');
assert(Math.abs(area(M0) - 5.44e6) < 1, 'kolom: buitenoppervlak 5,44 m² (' + area(M0) / 1e6 + ')');
let zmax = -1e9; for (let i = 2; i < M0.length; i += 6) zmax = Math.max(zmax, M0[i] + K.meshOrigin[2]); assert(Math.abs(zmax - 3200) < 1e-3, 'kolom loopt tot 3200 mm hoog');
assert(j.products === 3 && K.memo === null && K.geomDone, 'alleen de gevraagde objecten verwerkt, geheugen vrijgegeven');
// brep-kubus en driehoeksnet uit de eerdere test
const enc = new TextEncoder();
const cube = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]], quads = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
let Ls = [], n = 100; const add = s => { n++; Ls.push('#' + n + '=' + s + ';'); return n; };
const pts = cube.map(c => add(`IFCCARTESIANPOINT((${c.map(v => v.toFixed(1)).join(',')}))`));
const faces = quads.map(q => { const lp = add(`IFCPOLYLOOP((${q.map(i => '#' + pts[i]).join(',')}))`); const b = add(`IFCFACEOUTERBOUND(#${lp},.T.)`); return add(`IFCFACE((#${b}))`); });
const sh = add(`IFCCLOSEDSHELL((${faces.map(i => '#' + i).join(',')}))`), brep = add(`IFCFACETEDBREP(#${sh})`);
const src = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n#1=IFCCARTESIANPOINT((0.,0.,0.));\n#2=IFCAXIS2PLACEMENT3D(#1,$,$);\n#3=IFCLOCALPLACEMENT($,#2);\n#4=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);\n#5=IFCUNITASSIGNMENT((#4));\n#6=IFCPROJECT('p',$,'x',$,$,$,$,$,#5);\n" + Ls.join('\n') +
 `\n#30=IFCSHAPEREPRESENTATION($,'Body','Brep',(#${brep}));\n#31=IFCPRODUCTDEFINITIONSHAPE($,$,(#30));\n#32=IFCBUILDINGELEMENTPROXY('a',$,'brep',$,$,#3,#31,$,$);\nENDSEC;\nEND-ISO-10303-21;\n`;
const G = IFC.load(enc.encode(src), 'g'); run(G); run(G, { mesh: true, ids: G.prodIds });
const MG = G.mesh.get(32); assert(MG.length === 12 * 18 && Math.abs(area(MG) - 6e6) < 1, 'brep-kubus 1 m: 12 driehoeken, 6 m²');
// bestaande tests blijven slagen
