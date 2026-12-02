const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// rapport: catalogus van eigenschappen en waarden per element (eigen set gaat voor die van het type)
const m = IFC.load(IFC.demo('klant'), 'r');
{ const j = IFC.geometry(m); while (!j.step(5)); }
const cat = IFC.propCatalog(m);
assert(Array.isArray(cat) && cat.length > 0, 'catalogus bevat eigenschappen (' + cat.length + ')');
const c0 = cat[0], k = c0.pset + '\u0001' + c0.prop;
assert(cat.every(c => c.n > 0 && c.n <= m.prodIds.length), 'aantallen per eigenschap kloppen met het aantal elementen');
const pids = m.prodIds.slice(0, 50);
const r = IFC.propValues(m, pids, [k, '@guid', '@name']);
assert(r.t.length === pids.length * 3 && r.n.length === pids.length * 3, 'een waarde per element en sleutel');
assert(pids.every((p, x) => /^[0-9A-Za-z_$]{22}$/.test(r.t[x * 3 + 1])), 'GlobalId van elk element');
const filled = pids.filter((p, x) => r.t[x * 3] !== '').length;
assert(filled > 0, `eigenschap ${c0.pset} › ${c0.prop} gevuld bij ${filled} elementen`);
const numK = cat.find(c => c.num > 0);
if (numK) { const r2 = IFC.propValues(m, m.prodIds, [numK.pset + '\u0001' + numK.prop]); assert([...r2.n].some(isFinite), 'getalwaarden worden als getal teruggegeven (' + numK.prop + ', eenheid ' + (r2.u[0] || '—') + ')'); }
// toets BIM basis ILS: kenmerken per element
const D = IFC.ilsData(m);
assert(D.flags.length === m.prodIds.length && D.storeys.length > 0, 'ILS-gegevens per element en bouwlagen (' + D.storeys.length + ')');
assert(D.st.every(k => k >= -1 && k < D.storeys.length), 'bouwlaag per element verwijst naar een bestaande bouwlaag');
assert(typeof D.project === 'string' && D.counts.building >= 1, 'project en gebouw gevonden');
