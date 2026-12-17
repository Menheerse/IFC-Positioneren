const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// Uitsnede met een box: alleen de stramienassen die door het gebied lopen gaan mee, ingekort tot het gebied.
const M = IFC.load(IFC.demo('klant'), 'k.ifc'); { const j = IFC.geometry(M); while (!j.step(500)); }
const f = M.f, box = (x0, x1, y0, y1) => ({ poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
const axes = X => X.grids.map(g => ({ tag: g.tag, a: g.pts[0], b: g.pts[g.pts.length - 1] }));
assert(M.grids.length === 10, 'klantmodel heeft 10 stramienassen');
const X = IFC.load(IFC.filter(M, [], { gridClip: box(5000, 16000, -1000, 6000) }).bytes, 'x.ifc');
const A = axes(X), tags = A.map(a => a.tag).sort().join(',');
assert(tags === '2,3,A,B', 'alleen assen 2, 3, A en B lopen door het gebied (' + tags + ')');
const near = (v, w) => Math.abs(v - w) < 0.5;
const a2 = A.find(a => a.tag === '2'), aA = A.find(a => a.tag === 'A');
assert(near(a2.a[0], 7200) && near(Math.min(a2.a[1], a2.b[1]), -1000) && near(Math.max(a2.a[1], a2.b[1]), 6000), 'as 2 ingekort tot het gebied');
assert(near(Math.min(aA.a[0], aA.b[0]), 5000) && near(Math.max(aA.a[0], aA.b[0]), 16000) && near(aA.a[1], 0), 'as A ingekort tot het gebied');
const out = Buffer.from(IFC.filter(M, [], { gridClip: box(5000, 16000, -1000, 6000) }).bytes).toString('latin1');
assert(!/IFCGRIDAXIS\('5'/.test(out), 'weggevallen as staat niet meer in het bestand');
{ const j = IFC.geometry(X); while (!j.step(500)); } assert(X.prodIds.length === M.prodIds.length, 'elementen blijven gelijk (' + X.prodIds.length + ')');
// gebied rond alles: stramien ongewijzigd
const Y = IFC.load(IFC.filter(M, [], { gridClip: box(-1e6, 1e6, -1e6, 1e6) }).bytes, 'y.ifc');
assert(JSON.stringify(axes(Y)) === JSON.stringify(axes(M)), 'gebied rond alles: stramien ongewijzigd');
// gebied raakt geen enkele as in één richting: het hele stramien valt weg
const Z = IFC.load(IFC.filter(M, [], { gridClip: box(1000, 2000, 1000, 2000) }).bytes, 'z.ifc');
assert(Z.grids.length === 0, 'geen assen in beide richtingen: geen stramien');
// zonder gridClip: alles zoals het was
const W = IFC.load(IFC.filter(M, []).bytes, 'w.ifc');
assert(W.grids.length === 10, 'zonder bijknippen blijft het hele stramien');
