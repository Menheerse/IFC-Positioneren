// Kopersopties: bouwnummer van een ruimte controleren via de deuren, aangewezen ruimtes, opties die meeverhuizen,
// en een tekening op de wandlijnen van een woning passen.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { assert } = require('./_hulp');
const js = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
// functies uit app.js halen: vanaf de naam tot de accolades weer kloppen
function haal(naam) {
  const m = new RegExp(`^(?:async )?function ${naam}\\(|^const ${naam} = `, 'm').exec(js); if (!m) assert(false, `${naam} staat in app.js`); let i = m.index, d = 0, z = false;
  for (; i < js.length; i++) { const c = js[i]; if (c === '{' || c === '(' || c === '[') { d++; z = z || c === '{'; } else if (c === '}' || c === ')' || c === ']') d--; if (d === 0 && ((c === '}' && z) || (c === ';' && js.startsWith('const', m.index)))) break; }
  return js.slice(m.index, i + 1);
}
const G = { by: {}, storeys: [], bnrs: [], conflicts: [], items: new Map() };
const ctx = { console, setTimeout: (f) => { f(); return 0; }, G, P: { options: [], rooms: [] }, DIRTY: false, BOXC: new Map(), DOORFR: new WeakMap(), DOORGAP: new WeakMap(), meld: [], entry: () => null, optLabel: (o) => o.id, spaceAt: () => null };
vm.createContext(ctx);
vm.runInContext(`var toast = (t) => meld.push(t); var optById = (id) => P.options.find((q) => q.id === id) || null; var kidsOf = (id) => P.options.filter((q) => q.parent === id);\n`
  + ['pip', 'bb', 'segDist', 'polyDist', 'polyArea', 'doorFrame', 'anchor', 'descendants', 'nextCode', 'bnrViaDeuren', 'optiesMee', 'applyRooms', 'fft1', 'fft2', 'rasterAs', 'p2', 'richtingen', 'hoofdRichting', 'asLijnen', 'eerste', 'perRichting', 'dekking', 'dekkingBij', 'lijnPassing', 'woningLijnen', 'MINDEK', 'besteplek'].map((n) => haal(n).replace(/^const (\w+) = /, 'var $1 = ')).join('\n'), ctx);
const { bnrViaDeuren, optiesMee, applyRooms, lijnPassing, woningLijnen, besteplek, dekkingBij, bb, MINDEK } = ctx;
const rh = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// drie woningen naast elkaar, elk met een hal waar vier kamers op uitkomen; de voordeur gaat naar een gang zonder bouwnummer
function laag(key, wijzig = {}) {
  const L = { walls: [], openings: [], doors: [], spaces: [], edges: [], dalux: [], items: [] }; const ruimte = (name, bnr, p) => { const s = { name, nr: name + ' ' + bnr, guid: 'g' + L.spaces.length, bnr, gbo: false, poly: p, bb: bb(p) }; L.spaces.push(s); return s; };
  const deur = (x, y, liggend) => { const p = liggend ? rh(x - 450, y - 50, x + 450, y + 50) : rh(x - 50, y - 450, x + 50, y + 450); L.openings.push(p); L.doors.push({ t: 'd', poly: p, key: 'D' + L.doors.length }); };
  ['A1', 'A2', 'A3'].forEach((b, i) => { const x = i * 10000;
    ruimte('Hal', b, rh(x, 3100, x + 9700, 4500)); ruimte('Woonkamer', b, rh(x, 4600, x + 6000, 10000)); ruimte('Slaapkamer', b, rh(x + 6100, 4600, x + 9700, 10000)); ruimte('Badkamer', b, rh(x, 0, x + 3000, 3000)); ruimte('Berging', b, rh(x + 3100, 0, x + 6000, 3000));
    deur(x + 3000, 4550, true); deur(x + 8000, 4550, true); deur(x + 1500, 3050, true); deur(x + 4500, 3050, true); deur(x + 8000, 3050, true); });
  ruimte('Gang', '', rh(6100, 0, 40000, 3000)); // hier komen de voordeuren op uit
  for (const [i, b] of Object.entries(wijzig)) L.spaces[i].bnr = b;
  G.by[key] = L; G.storeys = Object.keys(G.by).map((k) => ({ key: k, name: 'laag ' + k })); return L;
}
const nrs = (L) => L.spaces.map((s) => s.bnr).join(' ');

(async () => {
  const goed = nrs(laag('S0')); bnrViaDeuren(G.storeys[0]);
  assert(nrs(G.by.S0) === goed && !G.conflicts.length, 'model klopt: geen enkele ruimte verandert van bouwnummer');

  let L = laag('S0', { 5: 'A1' }); bnrViaDeuren(G.storeys[0]); // hal van A2 staat op A1
  assert(nrs(L) === goed && L.spaces[5].bnrProp === 'A1', 'hal met het bouwnummer van de buren: volgt de deuren');
  assert(G.conflicts.length === 1 && G.conflicts[0].prop === 'A1' && G.conflicts[0].gbo === 'A2' && G.conflicts[0].bron === 'deuren' && G.conflicts[0].guid === 'g5', 'de afwijking wordt gemeld, met GlobalId');

  // opties in die hal gaan mee, met hun kinderen; opties in de eigen woning blijven staan
  ctx.P.options = [{ id: 'hal', st: 'S0', bnr: 'A1', x: 12000, y: 3110, dx: 0, dy: 1, kind: 'add' }, { id: 'kind', parent: 'hal', st: 'S0', bnr: 'A1', x: 12000, y: 3110, dx: 0, dy: 1, kind: 'add' }, { id: 'eigen', st: 'S0', bnr: 'A1', x: 2000, y: 3110, dx: 0, dy: 1, kind: 'add' }, { id: 'deur', st: 'S0', bnr: 'A1', x: 13000, y: 4550, kind: 'doorrm' }];
  optiesMee();
  assert(ctx.P.options.map((o) => o.bnr).join(' ') === 'A2 A2 A1 A2', 'opties in de verbeterde ruimte gaan mee naar de juiste woning, met hun kinderen');
  assert(ctx.meld.some((t) => /2 opties horen/.test(t)) && G.mee.length === 2, 'en dat wordt gemeld');
  optiesMee(); assert(G.mee.length === 2, 'een tweede keer verandert er niets');

  G.conflicts.length = 0; ctx.P.options = [];
  L = laag('S0', { 5: 'A1' }); L.spaces.push({ name: 'GBO', bnr: 'A2', gbo: true, poly: rh(10000, 0, 19700, 10000), bb: [10000, 0, 19700, 10000] }); bnrViaDeuren(G.storeys[0]);
  assert(!G.conflicts.length, 'bouwlaag met GBO-contouren: die gaan voor, geen controle via de deuren');
  L = laag('S0', { 15: 'A1' }); bnrViaDeuren(G.storeys[0]); // gemeenschappelijke gang met een bouwnummer: verbindt drie woningen
  assert(nrs(L).split(' ').slice(5, 15).join(' ') === goed.split(' ').slice(5, 15).join(' ') && !G.conflicts.length, 'gemeenschappelijke gang met een bouwnummer: de woningen eraan blijven zoals ze zijn');
  L = laag('S0', { 5: 'A9' }); bnrViaDeuren(G.storeys[0]);
  assert(L.spaces[5].bnr === 'A9', 'onbekend bouwnummer zonder eigen woning op de laag: niet gokken');

  // een aangewezen ruimte vervangt de ruimte uit het model
  L = laag('S0'); ctx.P.rooms = [{ id: 'r1', st: 'S0', bnr: 'A3', name: 'Hal', poly: rh(10000, 3100, 19700, 4500) }]; applyRooms(false);
  assert(L.spaces.filter((s) => s.name === 'Hal').map((s) => s.bnr).sort().join(' ') === 'A1 A3 A3' && L.spaces.length === 16, 'aangewezen ruimte vervangt de ruimte eronder: die plek hoort nog bij één woning');
  ctx.P.rooms = []; applyRooms(false); assert(L.spaces.filter((s) => s.name === 'Hal').map((s) => s.bnr).join(' ') === 'A1 A2 A3', 'aanwijzing gewist: de ruimte uit het model is terug');

  // tekening passen: wandranden van een woning, op een blad met een kozijnstaat ernaast, in schaal 1:50 en gedraaid
  const W = [rh(-300, -300, 10000, 0), rh(-300, 10000, 10000, 10300), rh(-300, 0, 0, 10000), rh(9700, 0, 10000, 10000), rh(0, 3000, 9700, 3100), rh(0, 4500, 9700, 4600), rh(6000, 4600, 6100, 10000), rh(3000, 0, 3100, 3000), rh(6000, 0, 6100, 3000)];
  const rand = (p) => p.map((a, i) => [a, p[(i + 1) % p.length]]); const wand = W.flatMap(rand); const omtrek = [rh(0, 0, 9700, 10000)];
  const s50 = 50 * 25.4 / 72; const blad = (rot, x, y) => { const c = Math.cos(rot), s = Math.sin(rot); const f = (p) => [(c * p[0] - s * p[1]) / s50 + x, (s * p[0] + c * p[1]) / s50 + y]; const uit = wand.map(([a, b]) => [f(a), f(b)]);
    for (let i = 0; i < 60; i++) uit.push([[1500, 50 + i * 12], [1900, 50 + i * 12]]); for (let i = 0; i < 9; i++) uit.push([[1500 + i * 50, 50], [1500 + i * 50, 758]]); return uit; };
  const eigen = woningLijnen(wand.concat(wand.map(([a, b]) => [[a[0] + 30000, a[1]], [b[0] + 30000, b[1]]])), omtrek); assert(eigen.length === wand.length, 'alleen de wandlijnen van de gekozen woning doen mee');
  for (const [n, rot] of [['recht', 0], ['kwartslag gedraaid', Math.PI / 2], ['schuin op het blad (14°)', 14 * Math.PI / 180]]) {
    const r = besteplek(await lijnPassing(eigen, blad(rot, 700, 300), [{ n: 50, s: s50 }, { n: 500, s: s50 * 10 }]), [4850, 5000]); assert(r && r.n === 50 && r.dek > 0.95, `${n}: gevonden in schaal 1:50, ook als er 1:500 op het blad staat`);
    const c = Math.cos(rot), s = Math.sin(rot), p = [(c * 9700 - s * 10000) / s50 + 700, (s * 9700 + c * 10000) / s50 + 300], q = [r.z[0] * p[0] - r.z[1] * p[1] + r.t[0], r.z[1] * p[0] + r.z[0] * p[1] + r.t[1]];
    assert(Math.hypot(q[0] - 9700, q[1] - 10000) < 12, `${n}: hoek van de woning binnen 12 mm (${Math.hypot(q[0] - 9700, q[1] - 10000).toFixed(1)} mm)`);
    assert(dekkingBij(eigen, blad(rot, 700, 300), r.z, r.t) > 0.95 && dekkingBij(eigen, blad(rot, 700, 300), r.z, [r.t[0] + 400, r.t[1]]) < MINDEK + 0.1, `${n}: dekking zakt als het blad 400 mm verschuift`);
  }
  const ander = [rh(-300, -300, 7000, 0), rh(-300, 13000, 7000, 13300), rh(-300, 0, 0, 13000), rh(6700, 0, 7000, 13000), rh(0, 5200, 6700, 5270), rh(2400, 5270, 2470, 13000), rh(0, 7900, 2400, 7970), rh(4100, 0, 4170, 5200)].flatMap(rand);
  assert(!besteplek(await lijnPassing(ander, blad(0, 700, 300), [{ n: 50, s: s50 }]), [3350, 6500]), 'tekening van een ander woningtype: wordt geweigerd');
})().catch((e) => { console.error(e); process.exit(1); });
