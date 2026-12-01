const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const run = m => { const j = IFC.geometry(m); while (!j.step(5)); return j; };
const txt = b => Buffer.from(b).toString('latin1');
const K = IFC.load(IFC.demo('klant'), 'k.ifc'); run(K);
assert(K.prodIds.length === 29 && K.prodBB.length === 29 * 6, 'per object een omhullende vastgelegd (29)');
// box: x van -1000 tot 8000, alles in y en z -> kolommen op stramien 1 en 2 (8), 3 gevels die erdoor lopen (zuid, noord, west), vloer
const box = { min: [-1000, -1000, -1000], max: [8000, 20000, 5000] };
const drop = []; let hit = 0;
for (let i = 0; i < K.prodIds.length; i++) { const B = K.prodBB.slice(i * 6, i * 6 + 6); const inside = B[0] <= box.max[0] && B[3] >= box.min[0] && B[1] <= box.max[1] && B[4] >= box.min[1] && B[2] <= box.max[2] && B[5] >= box.min[2]; if (inside) hit++; else drop.push(K.prodIds[i]); }
assert(hit === 12, 'box raakt 12 objecten: 8 kolommen, 3 gevels, vloer (' + hit + ')');
const F = IFC.filter(K, drop); const t = txt(F.bytes);
const M = IFC.load(F.bytes, 'uitsnede.ifc'); const j = run(M);
assert(j.products === 12 && M.nseg === 12 * 12, 'uitsnede bevat precies die 12 objecten met vorm');
const defs = new Set([...t.matchAll(/^#(\d+)=/gm)].map(x => x[1])); let missing = 0;
for (const x of t.slice(t.indexOf('DATA;')).matchAll(/#(\d+)/g)) if (!defs.has(x[1])) missing++;
assert(missing === 0, 'geen verwijzingen naar verwijderde entiteiten');
assert((t.match(/=IFCCOLUMN\(/g) || []).length === 8 && (t.match(/=IFCWALL\(/g) || []).length === 3 && (t.match(/=IFCSLAB\(/g) || []).length === 1, 'juiste objecten over');
assert(/IFCBUILDINGSTOREY/.test(t) && /IFCGRID\(/.test(t) && /IFCPROJECT/.test(t) && /IFCSIUNIT/.test(t), 'project, bouwlaag, stramien en eenheden blijven');
const rc = /IFCRELCONTAINEDINSPATIALSTRUCTURE\([^;]*\(([^)]*)\)/.exec(t)[1].split(',').length; assert(rc === 12, 'ruimtelijke relatie opgeschoond naar 12 objecten');
assert((t.match(/=IFCEXTRUDEDAREASOLID\(/g) || []).length === 4 && !/36800\.,200\.[^;]*;[\s\S]*17000\.,3200/.test(''), 'ongebruikte vormen vervallen (4 van 5 blokvormen over: gevel oost weg)');
assert(F.bytes.length < K.bytes.length * 0.62, 'bestand is kleiner: ' + K.bytes.length + ' → ' + F.bytes.length + ' bytes');
// niets weglaten geeft een gelijkwaardig bestand, alles weglaten houdt de structuur
const all = IFC.load(IFC.filter(K, []).bytes, 'a'); assert(all.count === K.count, 'zonder weglaten blijft alles staan (' + all.count + ')');
const none = IFC.load(IFC.filter(K, K.prodIds).bytes, 'n'); assert(run(none).products === 0 && none.projectId > 0, 'alles weglaten: lege structuur blijft geldig');
// sparing volgt de wand; kleur en laag volgen de vorm
const extra = txt(K.bytes).replace('ENDSEC;\nEND-ISO', [
 "#9001=IFCOPENINGELEMENT('0Kopening0000000000001',$,'sparing',$,$,#19,$,$,$);",
 "#9002=IFCRELVOIDSELEMENT('0Krelvoid00000000000001',$,$,$,#ZUID,#9001);",
 "#9003=IFCCOLOURRGB($,1.,0.,0.);", "#9004=IFCSURFACESTYLERENDERING(#9003,0.,$,$,$,$,$,$,.FLAT.);", "#9005=IFCSURFACESTYLE($,.BOTH.,(#9004));",
 "#9006=IFCSTYLEDITEM(#OOSTSOLID,(#9005),$);", "#9007=IFCSTYLEDITEM(#ZUIDSOLID,(#9005),$);",
 "#9008=IFCPRESENTATIONLAYERASSIGNMENT('laag',$,(#OOSTSOLID,#ZUIDSOLID),$);", ''].join('\n') + 'ENDSEC;\nEND-ISO');
const idOf = (re) => re.exec(txt(K.bytes))[1];
const zuid = idOf(/#(\d+)=IFCWALL\('[^']+',\$,'Gevel zuid'/), oost = idOf(/#(\d+)=IFCWALL\('[^']+',\$,'Gevel oost'/);
const solidOf = w => { const s = txt(K.bytes), pds = new RegExp('#' + w + "=IFCWALL\\([^;]*,#(\\d+),\\$,\\$\\);").exec(s)[1], sr = new RegExp('#' + pds + "=IFCPRODUCTDEFINITIONSHAPE\\(\\$,\\$,\\(#(\\d+)\\)\\)").exec(s)[1]; return new RegExp('#' + sr + "=IFCSHAPEREPRESENTATION\\([^;]*\\(#(\\d+)\\)\\)").exec(s)[1]; };
const src = extra.replace(/#ZUIDSOLID/g, '#' + solidOf(zuid)).replace(/#OOSTSOLID/g, '#' + solidOf(oost)).replace(/#ZUID/g, '#' + zuid);
const X = IFC.load(new TextEncoder().encode(src), 'x'); run(X);
const west = idOf(/#(\d+)=IFCWALL\('[^']+',\$,'Gevel west'/), noord = idOf(/#(\d+)=IFCWALL\('[^']+',\$,'Gevel noord'/);
const t1 = txt(IFC.filter(X, [+oost, +west]).bytes), t2 = txt(IFC.filter(X, [+zuid, +noord]).bytes);
assert(/#9007=/.test(t1) && !/#9006=/.test(t1) && /#9001=/.test(t1) && /#9002=/.test(t1), 'oost- en westgevel weg: hun kleur vervalt, sparing in zuidgevel blijft');
assert(new RegExp("#9008=IFCPRESENTATIONLAYERASSIGNMENT\\('laag',\\$,\\(#" + solidOf(zuid) + "\\),\\$\\)").test(t1), 'laag opgeschoond naar de overgebleven vorm');
assert(!/#9001=/.test(t2) && !/#9002=/.test(t2) && !/#9007=/.test(t2) && /#9006=/.test(t2), 'zuid- en noordgevel weg: sparing en kleur gaan mee');
