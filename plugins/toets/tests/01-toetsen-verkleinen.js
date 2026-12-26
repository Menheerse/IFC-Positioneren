// Plugin toets: toetsen aan het schema, verkleinen en bewijzen dat er niets verloren is, met de rekenkern uit de plugin.
const fs = require('fs'), path = require('path');
const IFC = require('../../../src/core.js');
const { start, parse } = require('../bsi/laad.js');   // rekenkern zoals in de Web Worker: engine.js + regels.js
const R = require('../rapport.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const go = (b, o) => start(b, Object.assign({}, o));
const n = (r, k) => (r.res.before.issues.find(x => x.key === k) || { count: 0 }).count;
const regel = (r, c) => r.res.before.regels.find(x => x.code === c).count;

// voorbeeld met drie ingebouwde fouten en acht gelijke wanden
const vb = new Uint8Array(fs.readFileSync(path.join(__dirname, '../voorbeeld.txt')));
const a = go(vb);
assert(regel(a, 'PJS003') === 1 && n(a, 'verplicht') === 1 && n(a, 'sel') === 1, 'voorbeeld: de drie ingebouwde fouten zijn gevonden');
assert(regel(a, 'SPS007') === 1 && regel(a, 'SPS005') === 1, 'voorbeeld: de wand die nergens aan hangt is gevonden (SPS005, SPS007)');
assert(R.tel(a.res.before, 'fout') === a.res.errB && a.res.errB > 0 && a.res.errA === a.res.errB, 'voorbeeld: verkleinen voegt geen fouten toe');
assert(a.res.ok && a.res.proof.lost === 0 && a.res.proof.added === 0, 'voorbeeld: niets verloren of bijgekomen');
assert(a.out.length < vb.length * .7, `voorbeeld: kleiner (${vb.length} -> ${a.out.length})`);
const again = go(new Uint8Array(a.out));
assert(again.res.ok && again.res.log.merged === 0, 'nog een keer verkleinen verandert niets meer');

// modellen van de kern: zelfde plaatsingen, GUID's en vormen na het verkleinen
for (const kind of ['klant', 'trap']) {
  const src = IFC.demo(kind), M = IFC.load(src, kind + '.ifc');
  for (const o of [{}, { round: true }]) {
    const r = go(new Uint8Array(src), o), t = kind + (o.round ? ' (afgerond)' : '');
    assert(r.res.ok, `${t}: controle geslaagd`);
    const N = IFC.load(new Uint8Array(r.out), kind + '.ifc');
    assert(N.schema === M.schema && N.placementIds.length === M.placementIds.length && N.prodIds.length === M.prodIds.length, `${t}: kern leest evenveel plaatsingen (${N.placementIds.length}) en producten (${N.prodIds.length})`);
    const g = b => (Buffer.from(b).toString('latin1').match(/\('[0-3][0-9A-Za-z_$]{21}'/g) || []).sort().join();
    assert(g(src) === g(r.out), `${t}: zelfde GlobalId's`);
  }
}
// een beschadigd bestand wordt getoetst, maar niet verkleind
const kapot = go(new Uint8Array(Buffer.from(Buffer.from(vb).toString('latin1').replace('#9);', '#99999);'), 'latin1')));
assert(!kapot.out && kapot.res.skipped && n(kapot, 'dang') > 0, 'verwijzing naar niets: wel getoetst, geen nieuw bestand');
let fout = ''; try { go(new Uint8Array(Buffer.from('geen ifc'))); } catch (e) { fout = e.message; }
assert(/geen IFC-bestand/.test(fout), 'geen IFC: duidelijke melding');
assert(parse(vb, null).schema === 'IFC2X3', 'schemaversie gelezen');

// rapport en de melding over de officiële validatie
const h = R.doc(a.res, 'model <b>.ifc', 'vandaag', 'v1');
assert(h.includes('Toets aan de IFC-standaard') && h.includes('Getoetste regels van buildingSMART') && h.includes('PJS003') && h.includes('Geen verschillen') && h.includes('model &lt;b&gt;.ifc'), 'rapport: onderdelen aanwezig en naam veilig getoond');
assert(!h.includes('Officiële validatie geannuleerd'), 'klein model: geen melding over de officiële validatie');
assert(R.report(Object.assign({}, a.res, { size: 3e8, newSize: 2.4e8 }), 'groot.ifc').includes('Officiële validatie geannuleerd'), 'boven 256 MB: melding dat de officiële validatie is geannuleerd');
// standaardplekken van Revit rond Boston
for (const [lat, lon, ja] of [['(42,24,53,508911)', '(-71,-15,-29,-58837)', 1], ['(42,23,13,199999)', '(-71,-14,-31,-199999)', 1], ['( 42, 21, 30 )', '( -71, -3, -35 )', 1], ['(52,22,25,687866)', '(4,53,27,364082)', 0], ['(42,53,0)', '(-78,-52,0)', 0]]) {
  const w = Buffer.from(IFC.demo('klant')).toString('latin1').replace(/=IFCSITE\([^;]*;/, `=IFCSITE('0SIT000000000000000001',$,'Terrein',$,$,$,$,$,.ELEMENT.,${lat},${lon},0.,$,$);`);
  assert(n(go(new Uint8Array(Buffer.from(w, 'latin1'))), 'boston') === ja, `locatie ${lat} ${lon}: ${ja ? 'wel' : 'geen'} melding`);
}
