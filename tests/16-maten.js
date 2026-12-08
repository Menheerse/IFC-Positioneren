const IFC = require('../src/core.js'), fs = require('fs'), path = require('path');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// maten (staat: hoogte, dikte, profiel) en materiaal per element, op een klein testmodel
const m = IFC.load(new Uint8Array(fs.readFileSync(path.join(__dirname, 'data', 'maten-test.ifc'))), 'test.ifc');
{ const j = IFC.geometry(m); while (!j.step(5)); }
const D = IFC.dims(m, m.prodIds), T = m.prodType;
const wall = T.findIndex(t => /WALL/.test(t)), pile = T.indexOf('IFCPILE'), slab = T.indexOf('IFCSLAB');
assert(Math.abs(D[wall * 7] - 2.8) < 1e-6 && Math.abs(D[wall * 7 + 1] - 250) < 1e-6, 'wand: hoogte 2,8 m en dikte 250 mm');
assert(Math.abs(D[pile * 7 + 3] - 300) < 1e-6 && Math.abs(D[pile * 7 + 4] - 300) < 1e-6, 'paal: profiel 300 × 300 mm');
assert(Math.abs(D[slab * 7 + 1] - 300) < 1e-6, 'vloer: dikte 300 mm');
const r = IFC.propValues(m, m.prodIds, ['@mat']);
assert(r.t.includes('Beton ihw C30/37') && r.t.includes('Kalkzandsteen'), 'materiaal per element');
