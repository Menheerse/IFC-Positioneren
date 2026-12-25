// Kopersopties: een hele woning in één klik een bouwnummer geven, als de ruimtes in het model er geen hebben. Verzonnen plattegrond.
const { assert, uitApp } = require('./_hulp');
const rh = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const G = { by: {}, storeys: [], bnrs: [], conflicts: [], items: new Map() };
const ctx = uitApp(['pip', 'bb', 'segDist', 'polyDist', 'polyArea', 'puntIn', 'doorFrame', 'deurGat', 'gatMaat', 'gatVol', 'isSwingDoor', 'anchor', 'deurParen', 'langsRuimtes', 'ruimteBasis', 'verbindingen', 'woningDelen', 'woningRuimtes', 'isWoonk', 'woningenZonder', 'volgendNr', 'puntRuimte', 'optiesMee', 'applyRooms'],
  { G, P: { options: [], rooms: [] }, DIRTY: false, BOXC: new Map(), PUNTIN: new WeakMap(), VERB: new WeakMap(), NOG: new WeakMap(), DOORFR: new WeakMap(), DEURGAT: new WeakMap(), DOORGAP: new WeakMap(), ALG: /lift|trappenhuis|corridor|galerij|fietsen|hydrofoor|verkeersruimte|centrale hal|entree|schacht/i, WOONV: /woon|keuken|slaap|bad|toilet|douche|\bw\.?\s?c\b/i,
    setTimeout: () => 0, toast() {}, optLabel: (o) => o.id, optById: () => null, descendants: () => [], entry: () => null, spaceAt: (k, x, y) => G.by[k].spaces.find((s) => !s.gbo && ctx.pip(x, y, s.poly)) || null });

/* twee woningen naast elkaar (A links, B rechts), muur van 300 mm ertussen, elk met: een hal, een woonkamer met open keuken, een slaapvleugel
   achter een doorgang zonder deur, een wc en een meterkast zonder herkenbare deur, en een balkon; ervoor een gang met de voordeuren */
function laag(contour) {
  const L = { walls: [], openings: [], doors: [], spaces: [], items: [], dalux: [] }; const r = (w, name, p, gbo = false) => { L.spaces.push({ w, name, nr: '', guid: `${name}|${w}`, bnr: '', gbo, poly: p, bb: ctx.bb(p) }); };
  const gat = (x, y, liggend, deur) => { const p = liggend ? rh(x - 450, y - 50, x + 450, y + 50) : rh(x - 50, y - 450, x + 50, y + 450); L.openings.push(p); if (deur) L.doors.push({ t: 'd', poly: p, key: 'D' + L.doors.length }); };
  ['A', 'B'].forEach((w, i) => { const x = i * 10000;
    r(w, 'hal', rh(x, 2100, x + 4000, 4000)); r(w, 'wc', rh(x + 4100, 2100, x + 5200, 4000)); r(w, 'meterkast', rh(x + 5300, 2100, x + 6000, 4000)); r(w, 'woonkamer', rh(x, 4100, x + 6000, 7000)); r(w, 'keuken', rh(x, 7000, x + 6000, 9000));
    r(w, 'overloop', rh(x + 6100, 2100, x + 9700, 4000)); r(w, 'slaapkamer 1', rh(x + 6100, 4100, x + 9700, 6500)); r(w, 'badkamer', rh(x + 6100, 6600, x + 9700, 9000)); r(w, 'balkon', rh(x + 500, 9400, x + 5500, 11000));
    gat(x + 2000, 4050, true, 1); gat(x + 8000, 4050, true, 1); gat(x + 8000, 6550, true, 1); // hal–woonkamer, overloop–slaapkamer, slaapkamer–badkamer
    gat(x + 6050, 5000, false, 0); gat(x + 2000, 2050, true, 1); // woonkamer–slaapkamer 1: doorgang zonder deur; voordeur naar de gang
    if (contour) r(w, 'GBO', rh(x, 2100, x + 9700, 9000), true); });
  r('', 'gang', rh(0, 0, 19700, 2000)); G.by = { S0: L }; G.storeys = [{ key: 'S0', name: 'begane grond', elev: 0 }]; return L;
}
const wie = (l) => l.filter((q) => !q.gbo).map((q) => `${q.w}:${q.name}`).sort().join(' '), alles = (L, w) => wie(L.spaces.filter((q) => q.w === w));

for (const contour of [true, false]) {
  const L = laag(contour), t = contour ? 'met contour' : 'zonder contour';
  let fout = 0; for (const s of L.spaces) if (!s.gbo && s.w) { const p = ctx.puntIn(s.poly); if (wie(ctx.woningRuimtes('S0', ...p)) !== alles(L, s.w)) fout++; }
  assert(fout === 0, `${t}: waar je ook klikt, precies de ruimtes van die woning (ook wc, meterkast, slaapvleugel en balkon)`);
  assert(wie(ctx.woningRuimtes('S0', 9850, 1000)) === ':gang', `${t}: de gemeenschappelijke gang hoort bij geen woning`);
}
assert(ctx.woningRuimtes('S0', 9850, 5000).length === 0, 'in de muur tussen de woningen: niets');

// twee contouren voor één woning, met een deur ertussen
{ const L = laag(false); const c = (w, p) => L.spaces.push({ w, name: 'GBO', guid: 'c' + p[0], bnr: '', gbo: true, poly: p, bb: ctx.bb(p) }); c('A', rh(0, 2100, 6000, 9000)); c('A', rh(6100, 2100, 9700, 9000)); c('B', rh(10000, 2100, 19700, 9000));
  const g = ctx.woningRuimtes('S0', 3000, 6000); assert(wie(g) === alles(L, 'A') && g.filter((q) => q.gbo).length === 2, 'een woning met twee contouren: beide delen'); }

// een rij bergingen naast de woning hoort er niet bij
{ const L = laag(false); for (let i = 0; i < 4; i++) { const p = rh(-1500, 2100 + i * 1550, -100, 3650 + i * 1550); L.spaces.push({ w: '', name: 'berging', guid: 'b' + i, bnr: '', gbo: false, poly: p, bb: ctx.bb(p) }); } assert(wie(ctx.woningRuimtes('S0', 3000, 6000)) === alles(L, 'A'), 'een rij bergingen tegen de woning aan blijft van het gebouw'); }

// nog te nummeren woningen: een tweede woonkamer telt niet als extra woning
{ const L = laag(true); L.spaces.find((q) => q.w === 'A' && q.name === 'slaapkamer 1').name = 'woonkamer 2'; const eerst = ctx.woningenZonder(); for (const q of L.spaces) if (q.w === 'A') q.bnr = '0.01'; const dan = ctx.woningenZonder(); for (const q of L.spaces) if (q.w === 'B') q.bnr = '0.02'; assert(`${eerst} ${dan} ${ctx.woningenZonder()}` === '2 1 0', 'aantal woningen zonder nummer: 2, dan 1, dan 0'); }

// nummer geven: op GlobalId, naam uit het model blijft; punten en opties gaan mee
{ const L = laag(true); G.items = new Map([['p', { st: 'S0', x: 3000, y: 6000, bnr: '' }]]); ctx.P.ruimteNr = {}; for (const q of ctx.woningRuimtes('S0', 3000, 6000)) ctx.P.ruimteNr[q.guid] = { b: '0.09' }; ctx.applyRooms(true);
  assert(L.spaces.filter((q) => q.w === 'A').every((q) => q.bnr === '0.09') && L.spaces.filter((q) => q.w !== 'A').every((q) => !q.bnr), 'nummer gegeven: alleen deze woning, met de contour');
  assert(G.items.get('p').bnr === '0.09' && G.items.get('p').room === 'woonkamer' && G.bnrs.join() === '0.09', 'het elektrapunt hoort meteen bij de woning en de ruimtenaam blijft');
  assert(ctx.woningRuimtes('S0', 1000, 3000).length === 10, 'nog een keer klikken vindt dezelfde woning, nu op nummer');
  ctx.P.options = [{ id: 'o', st: 'S0', bnr: '0.09', x: 3000, y: 6000, kind: 'vlak' }]; for (const q of Object.values(ctx.P.ruimteNr)) q.b = '0.10'; ctx.applyRooms(true);
  assert(ctx.P.options[0].bnr === '0.10' && G.items.get('p').bnr === '0.10', 'nummer gewijzigd: een vastgelegde optie verhuist mee');
  ctx.P.ruimteNr['wc|A'].n = 'toilet'; ctx.applyRooms(true); assert(L.spaces.find((q) => q.guid === 'wc|A').name === 'toilet', 'eigen ruimtenaam'); ctx.P.ruimteNr = {}; ctx.P.options = []; ctx.applyRooms(true);
  assert(L.spaces.every((q) => !q.bnr) && L.spaces.find((q) => q.guid === 'wc|A').name === 'wc', 'aanwijzing weggehaald: het model is weer zoals het was'); }

G.bnrs = ['0.02', '0.03', 'C104.Bk']; assert([ctx.volgendNr('0.01'), ctx.volgendNr('0.09'), ctx.volgendNr('C103.Bk'), ctx.volgendNr('501'), ctx.volgendNr('blok')].join(' ') === '0.04 0.10 C105.Bk 502 ', 'volgend nummer: 0.01 → 0.04 (0.02 en 0.03 bestaan al), 0.09 → 0.10, C103.Bk → C105.Bk');
{ const p = [[0, 0], [10000, 0], [10000, 1000], [1000, 1000], [1000, 10000], [0, 10000]], q = ctx.puntIn(p); assert(ctx.pip(...q, p) && ctx.polyDist(...q, p) >= 300, 'L-vormige ruimte: het gekozen punt ligt in de ruimte'); }
