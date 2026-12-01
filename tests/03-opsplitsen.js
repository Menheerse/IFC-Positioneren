const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const cat = parts => new Uint8Array(Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.length))));
const run = m => { const j = IFC.geometry(m); while (!j.step(5)); return j; };
const K = IFC.load(IFC.demo('klant'), 'Klant ë.ifc'), T = IFC.load(IFC.demo('trap'), 'trap */ raar.ifc'), T2 = IFC.load(IFC.demo('trap'), 'trap2.ifc');
const a = Math.PI / 6, Tm = [Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1, 21600, 5400, 0];
const merged = cat(IFC.merge(K, null, [{ m: T, T: Tm }, { m: T2, T: [1,0,0,0,1,0,0,0,1, 3000, 9000, 500] }]));
assert(IFC.split(IFC.demo('klant')) === null, 'gewoon IFC wordt niet opgedeeld');
const parts = IFC.split(merged);
assert(parts && parts.length === 3 && parts[0].name === 'Klant ë.ifc' && parts[1].name === 'trap */ raar.ifc', 'samengevoegd bestand valt uiteen in 3 onderdelen met de juiste namen');
const P = parts.map(q => IFC.load(q.bytes, q.name));
assert(Buffer.from(parts[0].bytes).toString('latin1').replace(/\s+/g, '') === Buffer.from(K.bytes).toString('latin1').replace(/\s+/g, ''), 'klantmodel komt exact terug');
assert(P[1].count === T.count + 4 && P[1].maxId === T.maxId + 4 && P[1].projectId === T.projectId, 'onderdeel heeft zijn eigen nummering en IfcProject terug');
const one = IFC.load(cat(IFC.exportSingle(T, Tm)), 'x'); let e = 0; for (let i = 0; i < one.pts.length; i++) e = Math.max(e, Math.abs(one.pts[i] - P[1].pts[i]));
assert(e < 1e-6, 'onderdeel staat op de verplaatste plek (' + e + ')');
run(P[1]); run(T); assert(P[1].nseg === T.nseg && P[1].nseg > 0, 'vormen van het onderdeel zijn compleet');
// opnieuw samenvoegen zonder wijziging geeft hetzelfde bestand
const again = cat(IFC.merge(P[0], null, [{ m: P[1], T: null }, { m: P[2], T: null }]));
const norm = b => Buffer.from(b).toString('latin1').replace(/\s+/g, '');
assert(norm(again) === norm(merged), 'opnieuw samenvoegen zonder wijziging geeft hetzelfde bestand');
// nogmaals verplaatsen en opnieuw samenvoegen
const again2 = IFC.load(cat(IFC.merge(P[0], null, [{ m: P[1], T: [1,0,0,0,1,0,0,0,1, 1000, 0, 0] }, { m: P[2], T: null }])), 'y');
let e2 = 0; const off = K.pts.length; for (let i = 0; i < one.pts.length; i += 3) e2 = Math.max(e2, Math.abs(again2.pts[off + i] - one.pts[i] - 1000), Math.abs(again2.pts[off + i + 1] - one.pts[i + 1]));
assert(e2 < 1e-6, 'onderdeel nogmaals 1000 mm verplaatst in tweede export (' + e2 + ')');
assert(IFC.split(cat(IFC.merge(P[0], null, [{ m: P[1], T: [1,0,0,0,1,0,0,0,1, 1000, 0, 0] }, { m: P[2], T: null }]))).length === 3, 'tweede export is weer op te delen');
