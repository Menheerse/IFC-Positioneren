const IFC = require('../src/core.js'), fs = require('fs'), path = require('path');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// Solibri: standaardclassificaties en uittrekstaten (uit src/solibri-std.json) op een klein testmodel
const STD = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'solibri-std.json'), 'utf8'));
assert(STD.cls.length >= 10 && STD.itos.length === 6 && Object.keys(STD.sfbNames || {}).length > 500, 'standaardset: ' + STD.cls.length + ' classificaties, ' + STD.itos.length + ' uittrekstaten');
const m = IFC.load(new Uint8Array(fs.readFileSync(path.join(__dirname, 'data', 'solibri-test.ifc'))), 'test.ifc');
{ const j = IFC.geometry(m); while (!j.step(5)); }
const N = m.prodIds.length, L = new Map(STD.cls.map(c => [c.name, c]));
// NL-SfB zoals de app hem vindt (hier rechtstreeks uit de classificatie)
const cl = IFC.classes(m), sfb = m.prodIds.map((_, i) => { const k = (cl[i] || [])[0], c = k ? k.split('\u0001')[1] : null; return c ? STD.sfbNames[c] || c : null; });
const memo = new Map([['3.6 NL-SfB classificatie prestatie', sfb]]);
const lev = IFC.solibriClassify(m, L.get('00 leverancier prestatie'), 'test.ifc', n => L.get(n), memo);
const names = new Set(lev.filter(Boolean));
assert(names.has('22.*_binnenwanden - beton ihwg') && names.has('17.*_paalfundering') && names.has('23.*_vloeren - beton ihwg'), 'leverancier prestatie: wanden, palen en vloer herkend (' + [...names].join(', ') + ')');
const st = IFC.solibriClassify(m, L.get('3.3 bouwlaagindeling en - naamgeving'), 'test.ifc', n => L.get(n), new Map());
assert(st.includes('00 begane grond') && st.includes('01 eerste verdieping'), 'bouwlaagindeling');
const sk = IFC.solibriClassify(m, L.get('4.4 sterkteklasse beton/staal'), 'test.ifc', n => L.get(n), new Map());
assert(sk.filter(v => v === 'C30/37').length >= 4, 'sterkteklasse uit Pset_ConcreteElementGeneral (' + sk.filter(Boolean).join(', ') + ')');
// maten: hoogte en dikte uit de hoeveelheden, profiel uit de vorm
const D = IFC.dims(m, m.prodIds), wall = m.prodIds.findIndex((_, i) => lev[i] === '22.*_binnenwanden - beton ihwg');
assert(Math.abs(D[wall * 7] - 2.8) < 1e-6 && Math.abs(D[wall * 7 + 1] - 250) < 1e-6, 'wand: hoogte 2,8 m en dikte 250 mm');
const pile = lev.indexOf('17.*_paalfundering');
assert(Math.abs(D[pile * 7 + 3] - 300) < 1e-6 && Math.abs(D[pile * 7 + 4] - 300) < 1e-6, 'paal: profiel 300 × 300 mm');
// materiaal als rapportkolom
const r = IFC.propValues(m, m.prodIds, ['@mat']);
assert(r.t.includes('Beton ihw C30/37') && r.t.includes('Kalkzandsteen'), 'materiaal per element');
// ITO-parser: kolommen en selectie blijven bewaard in de standaardset
const w = STD.itos.find(i => i.name === 'Wanden - beton ihwg');
assert(w && w.cols.some(c => c.t === 'cls' && c.cls === '4.4 milieuklasse beton') && w.cols.some(c => c.t === 'q' && c.q === 'thickness') && w.filters[0].cls === '00 leverancier prestatie', 'ITO: classificatie- en maatkolommen en selectie');
assert(sfb.some(v => /^22\.21 - /.test(v || '')), 'NL-SfB-code krijgt de Solibri-naam (' + sfb.find(v => /^22\.21/.test(v || '')) + ')');
const lb = IFC.solibriClassify(m, L.get('4.3 dragend/niet dragend (LoadBearing)'), 'test.ifc', n => L.get(n), new Map());
assert(Array.isArray(lb), 'nieuwste eigenschapsclassificaties (4.3 dragend) toepasbaar');
