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

// randen voor snappen in 3D: een balk/kolom (12 driehoeken) geeft 12 randen, zonder diagonalen
{
  const IFC = require('../src/core.js');
  const P = (x, y, z) => [x, y, z];
  const box = [P(0,0,0),P(1,0,0),P(1,1,0),P(0,1,0),P(0,0,1),P(1,0,1),P(1,1,1),P(0,1,1)];
  const F = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
  const g = new Float32Array(F.length * 18);
  F.forEach((f, t) => { const [a, b, c] = f.map(i => box[i]); const u = [b[0]-a[0],b[1]-a[1],b[2]-a[2]], v = [c[0]-a[0],c[1]-a[1],c[2]-a[2]]; const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]; const l = Math.hypot(...n);
    [a, b, c].forEach((p, j) => { g.set([p[0]*1000, p[1]*1000, p[2]*1000, n[0]/l, n[1]/l, n[2]/l], t * 18 + j * 6); }); });
  const r = IFC.featureEdges(g, [0, 0, 0]);
  if (r.seg.length / 6 !== 12) throw new Error('featureEdges: verwacht 12 randen, kreeg ' + r.seg.length / 6);
  console.log('  ok  randen voor 3D-snappen (kubus: 12 randen, geen diagonalen)');
}

// isolatie zonder systeem krijgt het systeem van de leiding waar hij omheen zit (op ligging)
{
  const IFC = require('../src/core.js');
  // 0: leiding (systeem 0), 1: leiding (systeem 1) ernaast, 2: isolatie om leiding 0, 3: isolatie los in de ruimte, 4: bocht (systeem 1)
  const B = [0,0,0, 3000,50,50,   0,500,0, 3000,550,50,   0,-15,-15, 3000,65,65,   9000,9000,9000, 9100,9100,9100,   3000,500,0, 3100,600,50];
  const T = ['IFCFLOWSEGMENT','IFCFLOWSEGMENT','IFCCOVERING','IFCCOVERING','IFCFLOWFITTING'];
  const of = new Int32Array([0, 1, -1, -1, 1]), flag = new Uint8Array(5);
  const n = IFC.coverByBox(B, T, of, flag, [2, 3], 5);
  if (n !== 1 || of[2] !== 0 || of[3] !== -1 || !flag[2]) throw new Error('coverByBox: ' + JSON.stringify({ n, of: [...of] }));
  console.log('  ok  isolatie krijgt het systeem van de leiding eronder (op ligging)');
}
