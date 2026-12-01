const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// voorbeeldmodel met een RD-georeferentie (IFC4 IfcMapConversion), model in mm, kaart in m, assen 10° gedraaid
let t = new TextDecoder('latin1').decode(IFC.demo('klant'));
const ctx = +/^#(\d+)=IFCGEOMETRICREPRESENTATIONCONTEXT\(/m.exec(t)[1];
const th = 10 * Math.PI / 180;
t = t.replace('\nENDSEC;\nEND-ISO', `\n#90001=IFCPROJECTEDCRS('EPSG:28992','RD',$,$,$,$,#90003);\n#90003=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);\n` +
  `#90002=IFCMAPCONVERSION(#${ctx},#90001,155000.,463000.,-2.5,${Math.cos(th)},${Math.sin(th)},0.001);\nENDSEC;\nEND-ISO`);
const m = IFC.load(new TextEncoder().encode(t), 'g');
const mc = s => { const r = /IFCMAPCONVERSION\(#\d+,#\d+,([^,]+),([^,]+),([^,]+),([^,]+),([^,]+),([^,)]+)\)/.exec(s); return r.slice(1).map(Number); };
const toMap = (c, p) => { const L = Math.hypot(c[3], c[4]), ct = c[3] / L, st = c[4] / L; return [c[0] + c[5] * (ct * p[0] - st * p[1]), c[1] + c[5] * (st * p[0] + ct * p[1]), c[2] + c[5] * p[2]]; };
// verschuiving van 155 km / 463 km terug naar 0,0,0 plus 30° draaiing van de assen
const a = -30 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), tx = -1234567, ty = 7654321, tz = -500;
const T = [c, s, 0, -s, c, 0, 0, 0, 1, tx, ty, tz];
const out = new TextDecoder('latin1').decode(new Uint8Array(Buffer.concat(IFC.exportSingle(m, T).map(x => Buffer.from(x)))));
const before = mc(t), after = mc(out);
let worst = 0;
for (const p of [[0, 0, 0], [10000, 0, 0], [0, 25000, 3000], [-4321, 9876, 123]]) {
  const q = [c * p[0] - s * p[1] + tx, s * p[0] + c * p[1] + ty, p[2] + tz];
  const A = toMap(before, p), B = toMap(after, q);
  worst = Math.max(worst, Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]));
}
assert(worst < 1e-6, 'na verschuiven en draaien houdt elk punt dezelfde RD-coördinaat (afwijking ' + worst.toExponential(1) + ' m)');
assert(after[5] === 0.001, 'schaal blijft 0,001');
const same = new TextDecoder('latin1').decode(new Uint8Array(Buffer.concat(IFC.exportSingle(m, null).map(x => Buffer.from(x)))));
assert(/IFCMAPCONVERSION\(#\d+,#90001,155000\.,463000\.,-2\.5,/.test(same), 'zonder verschuiving blijft de georeferentie ongewijzigd');
// ligging uitlezen
const g = IFC.georef(m);
assert(g.map && Math.abs(g.map.E - 155000000) < 1e-6 && Math.abs(g.map.N - 463000000) < 1e-6 && Math.abs(g.map.rot - 10) < 1e-9, 'georef leest E/N in mm en de draaiing (10°)');
assert(Math.abs(g.map.s - 1) < 1e-12, 'schaal mm → kaart-mm is 1');
assert(g.site && g.site.p.every(v => Math.abs(v) < 1e-9), 'site-plaatsing gelezen');
