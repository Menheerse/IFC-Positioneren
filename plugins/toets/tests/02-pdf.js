// PDF van het rapport: tekens, breedtes en de plek waar een pagina ophoudt. Het opmaken zelf gebeurt in de browser.
const pdf = require('../pdf.js');
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
const st = t => JSON.stringify(pdf.stukken(t).map(x => x.ch || x.c));
assert(st('é€–’') === '[[233,128,150,146]]', 'tekens van WinAnsi');
assert(st('a ≤ ł') === '[[97,32],"≤",[32],"ł"]' && st('e\u0301\u200b') === '[[233]]', 'andere tekens blijven behouden en worden apart getekend');
assert(Math.abs(pdf.width(pdf.stukken('IFC')[0].c, false) - 1.611) < 1e-9 && pdf.width(pdf.stukken('IFC')[0].c, true) > 1.6, 'breedte van Helvetica');
const rows = Array.from({ length: 100 }, (_, i) => [20 + i * 30, 50 + i * 30]), t = { h0: 0, h1: 20, bottom: 3020 };
const P = pdf.breaks(3020, rows, rows, [t], 1000);
assert(P[0].y0 === 0 && P[P.length - 1].y1 === 3020 && P.every((p, i) => !i || p.y0 === P[i - 1].y1), 'pagina’s sluiten aan');
assert(P.every(p => !rows.some(r => r[0] < p.y1 - .5 && r[1] > p.y1 + .5)) && P.every(p => p.y1 - p.y0 + (p.head ? 20 : 0) <= 1000.01), 'geen rij wordt doorgesneden en alles past');
assert(!P[0].head && P.slice(1).every(p => p.head === t), 'kopregel van de tabel herhaald');
const L = [[0, 2500]], reg = Array.from({ length: 125 }, (_, i) => [i * 20, i * 20 + 18]), Q = pdf.breaks(2500, L, reg, [], 1000);
assert(Q.length === 3 && Q.every(p => !reg.some(r => r[0] < p.y1 - .5 && r[1] > p.y1 + .5)), 'te hoog blok: breekt tussen twee tekstregels');
