// Spaties en regeleinden rond haakjes en komma's (zoals SolidWorks ze schrijft) mogen volgens STEP en geven hetzelfde model.
const IFC = require('../src/core.js'), fs = require('fs'), path = require('path');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const u = t => new Uint8Array(Buffer.from(t, 'latin1')), s = b => Buffer.from(b).toString('latin1');
const load = b => { const M = IFC.load(b, 'a.ifc'); const j = IFC.geometry(M); while (!j.step(500)); return M; };
// witruimte toevoegen in de DATA-sectie, buiten teksten
const ruim = (t, nl) => { const k = t.indexOf('DATA;') + 5; let inS = false, o = ''; for (const c of t.slice(k)) { if (c === "'") inS = !inS; o += inS || c === "'" ? c : c === '(' ? ' ( ' : c === ')' ? ' ) ' : c === ',' ? (nl ? ',\r\n ' : ' , ') : c === '=' ? ' = ' : c; } return t.slice(0, k) + o; };
const bronnen = { klant: s(IFC.demo('klant')), trap: s(IFC.demo('trap')), maten: fs.readFileSync(path.join(__dirname, 'data', 'maten-test.ifc'), 'latin1') };
const kern = M => JSON.stringify([M.schema, M.count, M.maxId, M.unit, M.rootedIds, M.prodIds, [...M.pts], M.min, M.max, M.grids, IFC.tree(M), IFC.info(M), IFC.quantities(M, M.prodIds), IFC.propCatalog(M), IFC.classes(M)], (k, v) => v instanceof Map ? [...v] : ArrayBuffer.isView(v) ? [...v] : k === 'size' ? 0 : v);
for (const [nm, t] of Object.entries(bronnen)) {
  const A = load(u(t));
  for (const nl of [false, true]) {
    const bron = u(ruim(t, nl)), voor = s(bron), B = load(bron), w = nm + (nl ? ' met regeleinden' : ' met spaties');
    assert(A.prodIds.length > 0 && kern(A) === kern(B), `${w}: zelfde elementen, bouwlagen, kleuren, eigenschappen en hoeveelheden (${B.prodIds.length})`);
    assert(s(bron) === voor, `${w}: het ingelezen bestand zelf verandert niet`);
    const weg = A.prodIds.slice(0, 1), glad = x => x.replace(/\s+/g, '');
    assert(glad(s(IFC.filter(A, weg).bytes).split('DATA;')[1]) === glad(s(IFC.filter(B, weg).bytes).split('DATA;')[1]), `${w}: zelfde uitsnede`);
  }
}
const t = bronnen.maten.replace("'Site'", "'Site ( a , b )  x'").replace('DATA;', "DATA;\n/* let op ( 'dit' ; */"), C = load(u(ruim(t)));
assert(s(C.bytes).includes("'Site ( a , b )  x'") && s(C.bytes).includes("/* let op"), 'tekst en opmerkingen blijven staan');
