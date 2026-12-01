const IFC = require('../src/core.js');
const dec = new TextDecoder('latin1'), enc = new TextEncoder();
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const cat = parts => Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.length)));
const K = IFC.load(IFC.demo('klant'), 'klant.ifc'), T0 = IFC.load(IFC.demo('trap'), 'trap.ifc');
console.log('klant', K.count, 'entiteiten', K.placementIds.length, 'plaatsingen', K.grids.length, 'assen', K.schema, K.unit, 'roots', K.roots.length);
console.log('trap ', T0.count, T0.placementIds.length, T0.grids.length, 'bbox', T0.min, T0.max);
// 90 graden om Z, nulpunt naar (21600,5400,300) mm; bestandseenheid mm
const a = Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
const T = [c, s, 0, -s, c, 0, 0, 0, 1, 21600, 5400, 300];
const exp = (p) => [c * p[0] - s * p[1] + 21600, s * p[0] + c * p[1] + 5400, p[2] + 300];
// 1. los exporteren
const single = IFC.load(new Uint8Array(cat(IFC.exportSingle(T0, T))), 'trap_v.ifc');
let maxErr = 0;
for (let i = 0; i < T0.pts.length; i += 3) { const e = exp([T0.pts[i], T0.pts[i+1], T0.pts[i+2]]); for (let k = 0; k < 3; k++) maxErr = Math.max(maxErr, Math.abs(single.pts[i+k] - e[k])); }
assert(single.pts.length === T0.pts.length && maxErr < 1e-6, 'los: alle plaatsingen verplaatst, max afwijking ' + maxErr);
const ge = exp(T0.grids[1].pts[1]); assert(Math.hypot(...single.grids[1].pts[1].map((v,k)=>v-ge[k])) < 1e-6, 'los: stramien mee verplaatst');
assert(single.count === T0.count + 4 * T0.roots.length, 'los: 4 nieuwe entiteiten per wortelplaatsing');
// 2. ongewijzigd exporteren is byte-identiek
assert(cat(IFC.exportSingle(T0, null)).equals(Buffer.from(T0.bytes)), 'los zonder verplaatsing: byte-identiek');
// 3. samenvoegen
assert(IFC.check(K, [T0]).length === 0, 'controle: geen bezwaren');
const mergedBytes = new Uint8Array(cat(IFC.merge(K, null, [{ m: T0, T }, { m: T0, T: null }])));
const M = IFC.load(mergedBytes, 'samen.ifc');
const txt = dec.decode(mergedBytes);
assert((txt.replace(/\/\*[\s\S]*?\*\//g, '').match(/=IFCPROJECT\(/g) || []).length === 1, 'samen: precies 1 IfcProject');
assert(M.count === K.count + 2 * (T0.count - 1) + 4 * T0.roots.length, 'samen: aantal entiteiten klopt (' + M.count + ')');
assert(M.grids.length === K.grids.length + 2 * T0.grids.length, 'samen: alle stramienassen aanwezig');
const nK = K.pts.length, nT = T0.pts.length;
let e1 = 0, e2 = 0, e3 = 0;
for (let i = 0; i < nK; i++) e1 = Math.max(e1, Math.abs(M.pts[i] - K.pts[i]));
for (let i = 0; i < nT; i += 3) { const e = exp([T0.pts[i], T0.pts[i+1], T0.pts[i+2]]); for (let k = 0; k < 3; k++) e2 = Math.max(e2, Math.abs(M.pts[nK + i + k] - e[k])); }
for (let i = 0; i < nT; i++) e3 = Math.max(e3, Math.abs(M.pts[nK + nT + i] - T0.pts[i]));
assert(e1 === 0, 'samen: klantmodel onveranderd'); assert(e2 < 1e-6, 'samen: verplaatst model op de juiste plek (' + e2 + ')'); assert(e3 === 0, 'samen: onverplaatst model onveranderd');
// geen dubbele of ontbrekende verwijzingen
const defs = new Set(); let dup = 0; for (const x of txt.matchAll(/^#(\d+)=/gm)) { if (defs.has(x[1])) dup++; defs.add(x[1]); }
let missing = 0; for (const x of txt.slice(txt.indexOf('DATA;')).matchAll(/#(\d+)/g)) if (!defs.has(x[1])) missing++;
assert(dup === 0 && missing === 0, 'samen: geen dubbele id\'s (' + dup + ') of loze verwijzingen (' + missing + ')');
const pl = txt.split('\n').find(l => /=IFCPROJECT\(/.test(l)); console.log('     ', pl);
assert(/\(#\d+,#\d+,#\d+\)/.test(pl), 'samen: representatiecontexten van alle modellen aan project');
assert(/IFCRELAGGREGATES\('[^']+',\$,\$,\$,#8,\(#\d+\)\)/g.test(txt) && txt.match(/IFCRELAGGREGATES\('[^']+',\$,\$,\$,#8,/g).length === 3, 'samen: 3 terreinen hangen aan het ene project');
// 4. lastige opmaak: CRLF, meerregelig, tekst met ; en #, metersbestand, IFC2X3
const odd = "ISO-10303-21;\r\nHEADER;\r\nFILE_SCHEMA (('IFC2X3'));\r\nENDSEC;\r\nDATA;\r\n" +
 "#1= IFCCARTESIANPOINT((1.5,\r\n   2.,0.));\r\n#2 =IFCAXIS2PLACEMENT3D(#1,$,$);\r\n#3=IFCLOCALPLACEMENT($,#2);\r\n" +
 "#5=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);#6=IFCUNITASSIGNMENT((#5));\r\n" +
 "#7=IFCPROJECT('g',$,'a;b #3 it''s',$,$,$,$,$,#6);\r\n/* c #9; */\r\n#10=IFCWALL('w',$,'x #1; y',$,$,#3,$,$);\r\nENDSEC;\r\nEND-ISO-10303-21;\r\n";
const O = IFC.load(enc.encode(odd), 'odd.ifc');
assert(O.count === 7 && O.schema === 'IFC2X3' && O.unit === 1 && O.pts[0] === 1500 && O.pts[1] === 2000, 'lastig bestand goed gelezen');
assert(IFC.check(K, [O]).length === 2, 'controle: schema en eenheid gemeld');
const O2txt = dec.decode(cat(IFC.merge(O, null, [{ m: O, T: [1,0,0,0,1,0,0,0,1, 2,0,0] }])));
assert(O2txt.includes("'x #1; y'") && O2txt.includes("'a;b #3 it''s'"), 'tekstwaarden met # en ; blijven intact');
const O2 = IFC.load(enc.encode(O2txt), 'o2'); assert(O2.pts.length === 6 && O2.pts[3] === 3500 && O2.pts[0] === 1500, 'metersbestand verplaatst (2 m → 3500 mm)');
console.log(O2txt.split('DATA;')[1]);
// 5. zip
IFC.zip('test.ifc', IFC.exportSingle(T0, T)).then(async b => { require('fs').writeFileSync(require('path').join(require('os').tmpdir(), 'ifcpos-test.zip'), Buffer.from(await b.arrayBuffer())); });
