const IFC = require('../src/core.js'), fs = require('fs'), path = require('path');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// Verplaatste elementen als apart bestand: alleen die elementen, rood, op de nieuwe plek, met nieuwe GlobalIds
const M = IFC.load(new Uint8Array(fs.readFileSync(path.join(__dirname, 'data', 'maten-test.ifc'))), 'x.ifc');
{ const j = IFC.geometry(M); while (!j.step(5)); }
const pid = M.prodIds[0], guid0 = M.bytes && new TextDecoder().decode(M.bytes.subarray(M.starts[pid], M.ends[pid])).match(/\('([^']{22})'/)[1];
const before = Array.from(M.prodBB.slice(0, 6));
const parts = IFC.movesExport(M, [[pid, 1000, 0, 500]], null, 0);
const txt = Buffer.concat(parts.map(p => Buffer.from(p))).toString('latin1');
const X = IFC.load(new Uint8Array(Buffer.from(txt, 'latin1')), 'y.ifc'); { const j = IFC.geometry(X); while (!j.step(5)); }
assert(X.prodIds.length === 1, 'alleen het verplaatste element (' + X.prodIds.length + ')');
const bb = Array.from(X.prodBB.slice(0, 6));
assert(Math.abs(bb[0] - before[0] - 1000) < 1 && Math.abs(bb[2] - before[2] - 500) < 1, 'op de nieuwe plek (+1000 x, +500 z)');
assert(/IFCCOLOURRGB\(\$,0\.860,0\.100,0\.100\)/.test(txt) && /IFCSTYLEDITEM/.test(txt), 'rood gekleurd');
assert(/'Edited by B-IM'/.test(txt) && txt.includes("'Originele GlobalId'") && txt.includes(guid0), 'eigenschappenset met de originele GlobalId');
assert(/IFCGROUP\([^;]*'Verplaatste elementen'/.test(txt), 'groep Verplaatste elementen');
assert(!new RegExp("=IFC[A-Z]+\\('" + guid0.replace(/\$/g, '\\$') + "'").test(txt), 'nieuwe GlobalId (naast het origineel te laden)');
