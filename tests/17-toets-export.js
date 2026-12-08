const IFC = require('../src/core.js'), fs = require('fs'), path = require('path');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// Toets-export: alleen de afwijkende elementen blijven over. Een weggelaten object dat rechtstreeks de plaatsing
// van de bouwlaag gebruikt (zoals een raster of proxy), mag de rest niet meenemen.
let txt = fs.readFileSync(path.join(__dirname, 'data', 'solibri-test.ifc'), 'latin1');
const st = txt.match(/#(\d+)=IFCBUILDINGSTOREY\('[^']*',#\d+,'[^']*',\$,\$,#(\d+)/), own = txt.match(/#(\d+)=IFCOWNERHISTORY/)[1];
txt = txt.replace('ENDSEC;\nEND-ISO', `#90001=IFCBUILDINGELEMENTPROXY('0PX0000000000000000001',#${own},'Proxy',$,$,#${st[2]},$,$,$);\n#90002=IFCRELCONTAINEDINSPATIALSTRUCTURE('0PX0000000000000000002',#${own},$,$,(#90001),#${st[1]});\nENDSEC;\nEND-ISO`);
const M = IFC.load(new Uint8Array(Buffer.from(txt, 'latin1')), 'x'); { const j = IFC.geometry(M); while (!j.step(5)); }
const walls = M.prodIds.slice(0, 3);
const keep = new Set(walls), drop = [...M.prodIds.filter(p => !keep.has(p)), 90001];
const X = IFC.load(IFC.filter(M, drop).bytes, 'x');
const out = Buffer.concat(IFC.colourExport(X, walls.map(p => [p, [0], 'reden']), [{ label: 'test', st: 'fail', rgb: [1, 0, 0] }]).map(p => Buffer.from(p))).toString('latin1');
const kept = walls.filter(p => new RegExp('#' + p + '=IFC').test(out)).length;
assert(kept === 3, `de 3 afwijkende elementen staan in de export (${kept})`);
assert(!/#90001=/.test(out), 'het weggelaten object staat er niet in');
