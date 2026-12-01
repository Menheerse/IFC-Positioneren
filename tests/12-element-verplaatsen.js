const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const txt = parts => Buffer.concat(parts.map(p => Buffer.from(p))).toString('latin1');
const m = IFC.load(IFC.demo('klant'), 'k'); const j = IFC.geometry(m); while (!j.step(1e9));
const i = m.prodType.indexOf('IFCCOLUMN'), pid = m.prodIds[i];
const bb0 = m.prodBB.slice(i * 6, i * 6 + 6);
// verplaats de kolom 1000 mm in X en 500 mm in Z
m.elMove = new Map([[pid, [1000 / m.f, 0, 500 / m.f]]]);
const out = txt(IFC.exportSingle(m, null, 0));
const m2 = IFC.load(new TextEncoder().encode(out), 'k2'); const j2 = IFC.geometry(m2); while (!j2.step(1e9));
const i2 = m2.prodIds.indexOf(pid), bb = m2.prodBB.slice(i2 * 6, i2 * 6 + 6);
assert(Math.abs(bb[0] - bb0[0] - 1000) < 1e-6 && Math.abs(bb[2] - bb0[2] - 500) < 1e-6 && Math.abs(bb[1] - bb0[1]) < 1e-6, 'kolom verschoven in de export: ' + (bb[0] - bb0[0]) + ', ' + (bb[2] - bb0[2]));
const k2 = m2.prodIds.findIndex((p, k) => p !== pid && m2.prodType[k] === 'IFCCOLUMN'), k1 = m.prodIds.indexOf(m2.prodIds[k2]);
assert(Math.abs(m2.prodBB[k2 * 6] - m.prodBB[k1 * 6]) < 1e-6, 'andere kolommen blijven staan');
const defs = new Set([...out.matchAll(/^#(\d+)=/gm)].map(x => x[1])); let miss = 0; for (const x of out.slice(out.indexOf('DATA;')).matchAll(/#(\d+)/g)) if (!defs.has(x[1])) miss++;
assert(miss === 0, 'geen loze verwijzingen');
// samen met verplaatsen van het hele model (wortelplaatsing) en samenvoegen
const t = IFC.load(IFC.demo('trap'), 't'); const jt = IFC.geometry(t); while (!jt.step(1e9));
const T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 5000 / t.f, 0, 0];
const ti = t.prodType.indexOf('IFCSTAIRFLIGHT'), tp = t.prodIds[ti], tb0 = t.prodBB.slice(ti * 6, ti * 6 + 6);
t.elMove = new Map([[tp, [0, 300 / t.f, 0]]]);
const merged = txt(IFC.merge(m, null, [{ m: t, T, salt: 7, name: 't' }]));
const mm = IFC.load(new TextEncoder().encode(merged), 'mm'); const jm = IFC.geometry(mm); while (!jm.step(1e9));
const ids = new Set([...merged.matchAll(/^#(\d+)=/gm)].map(x => +x[1]));
assert(ids.size === [...merged.matchAll(/^#(\d+)=/gm)].length, 'geen dubbele nummers na samenvoegen');
const hits = mm.prodType.map((ty, k) => ty === 'IFCSTAIRFLIGHT' ? mm.prodBB[k * 6 + 1] : null).filter(v => v !== null);
assert(hits.some(y => Math.abs(y - tb0[1] - 300) < 1e-6), 'trapdeel verschoven binnen het verplaatste model');
const ds = new Set([...merged.matchAll(/^#(\d+)=/gm)].map(x => x[1])); let ms = 0; for (const x of merged.slice(merged.indexOf('DATA;')).matchAll(/#(\d+)/g)) if (!ds.has(x[1])) ms++;
assert(ms === 0, 'geen loze verwijzingen na samenvoegen');
