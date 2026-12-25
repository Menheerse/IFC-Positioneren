// Kopersopties: gebouwdelen met een eigen vloerpeil (maisonnette naast een flat), bouwnummers die alleen in een installatiemodel
// staan en de nummering vergelijken met de verkooptekeningen. Alle gegevens zijn verzonnen.
const { assert, uitApp, lezer, eModel } = require('./_hulp');
const rh = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/* ---------- de lezer ---------- */
async function lezen() {
  const parse = lezer(); let n = 9000; const L = []; const e = (s) => { L.push(`#${++n}=${s};`); return n; };
  const kamer = (naam, lang, x, z) => { // ruimte van 4 × 3 m
    const p = [[0, 0], [4000, 0], [4000, 3000], [0, 3000], [0, 0]].map(([a, b]) => e(`IFCCARTESIANPOINT((${a}.,${b}.))`)); const pl = e(`IFCPOLYLINE((${p.map((q) => '#' + q).join(',')}))`), pr = e(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,#${pl})`);
    const o = e('IFCCARTESIANPOINT((0.,0.,0.))'), ax = e(`IFCAXIS2PLACEMENT3D(#${o},$,$)`), d = e('IFCDIRECTION((0.,0.,1.))'), ex = e(`IFCEXTRUDEDAREASOLID(#${pr},#${ax},#${d},2600.)`), sr = e(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#${ex}))`), ps = e(`IFCPRODUCTDEFINITIONSHAPE($,$,(#${sr}))`);
    const q = e(`IFCCARTESIANPOINT((${x}.,0.,${z}.))`), a2 = e(`IFCAXIS2PLACEMENT3D(#${q},$,$)`), lp = e(`IFCLOCALPLACEMENT($,#${a2})`); return e(`IFCSPACE('0sp${String(n).padStart(19, '0')}',$,'${naam}',$,$,#${lp},#${ps},'${lang}',.ELEMENT.,.INTERNAL.,$)`);
  };
  const eig = (id, naam, waarde) => { const v = e(`IFCPROPERTYSINGLEVALUE('${naam}',$,${waarde},$)`), s = e(`IFCPROPERTYSET('0ps${String(n).padStart(19, '0')}',$,'ILS',$,(#${v}))`); e(`IFCRELDEFINESBYPROPERTIES('0rp${String(n).padStart(19, '0')}',$,$,$,(#${id}),#${s})`); };
  kamer('12', 'woonkamer', 0, 0); const go = kamer('Area:1234567', 'GO van een woonfunctie', 5000, 0); kamer('Area:1234568', 'BVO van een gebouw', 10000, 0); kamer('A0.01', 'GO van een overige functie', 15000, 0); kamer('fietsenrek:enkel:1234569', 'fietsenrek:enkel:1234569', 20000, 0);
  const genummerd = kamer('13', 'keuken', 25000, 0); eig(genummerd, 'ABC_Bouwnummer', "IFCTEXT('K12.b')");
  const pts = [{ name: 'Toevoerventiel', x: 1000, y: 1000, z: 2600 }, { name: 'Toevoerventiel', x: 2000, y: 1000, z: 2600 }, { name: 'Toevoerventiel', x: 3000, y: 1000, z: 2600 }, { name: '2-voudige WCD dmv twee elementen', x: 0, y: 0, z: 300 }, { name: '2-voudige WCD', x: 0, y: 0, z: 300 }, { name: 'WCD enkel:WCD enkel:3611999', x: 0, y: 0, z: 300 }, { name: 'HAF 3611 doos met WCD', x: 0, y: 0, z: 300 }, { name: 'PVC_buizen perilex', x: 0, y: 0, z: 0 }, { name: 'Lasdoos 3611', x: 0, y: 0, z: 0 }];
  const basis = eModel(pts), el = [...basis.matchAll(/#(\d+)=IFCFLOWTERMINAL\(/g)].map((m) => +m[1]);
  eig(el[0], '1.2 Bouwnummer', 'IFCREAL(0.029999999999999999)'); eig(el[1], '1.2 Bouwnummer', 'IFCREAL(2.1)'); eig(el[2], '1.2 Bouwnummer', 'IFCREAL(0.)');
  const M = await parse(basis.replace('ENDSEC;\nEND-ISO', L.join('\n') + '\nENDSEC;\nEND-ISO'), 'm.ifc');
  assert(M.items.slice(0, 3).map((i) => i.bnr0 || '-').join(' ') === '0.03 2.10 -', 'bouwnummer op een ventiel, als getal met afrondingsfout: 0.03 en 2.10 (even veel cijfers); 0 is geen bouwnummer');
  assert(M.items.slice(3).map((i) => i.kind).join(' ') === 'wcd-2x wcd-2 wcd-1 wcd-mk', 'namen: 2-voudige, twee elementen, 3611 in de naam wel en in het element-ID niet; buizen en lasdozen zijn geen punten');
  assert(M.spaces.map((s) => s.name).join('|') === 'woonkamer|GO van een woonfunctie|keuken', 'BVO, overige functies en fietsenrekken zijn geen ruimtes van een woning');
  assert(M.spaces[1].gbo && !M.spaces[0].gbo && M.spaces[2].bnr === 'K12.b' && go > 0, 'gebruiksoppervlak van een woonfunctie = contour van een woning; bouwnummer als tekst blijft gelijk');
}

/* ---------- een flat (peil 0, 3000, 6000) met ernaast een woning van twee lagen (peil 0 en 3560) ---------- */
const kamers = (bnr, x, y, z, extra = []) => [['hal', '', rh(x, y + 3100, x + 9700, y + 4500)], ['woonkamer', bnr, rh(x, y + 4600, x + 6000, y + 10000)], ['slaapkamer', bnr, rh(x + 6100, y + 4600, x + 9700, y + 10000)], ['badkamer', bnr, rh(x, y, x + 3000, y + 3000)], ['berging', '', rh(x + 3100, y, x + 6000, y + 3000)], ...extra].map(([name, b, poly]) => ({ name, nr: '', guid: name + x + z, bnr: '', gbo: false, poly, z0: z, z1: z + 2600, test: bnr, vol: b }));
const G = { by: {}, storeys: [], bnrs: [], conflicts: [], items: new Map() }, M = [];
const ctx = uitApp(['pip', 'bb', 'segDist', 'polyDist', 'polyArea', 'flip', 'doorFrame', 'deurGat', 'gatMaat', 'gatVol', 'isSwingDoor', 'bouwlagen', 'ruimteAfstand', 'laagGeldt', 'laagOp', 'puntLaag', 'puntRuimte', 'optiesLaag', 'storeyTop', 'bnrVanPunten', 'deurParen', 'langsRuimtes', 'puntIn', 'bnrViaDeuren', 'bnrVerspreiden', 'bnrBronTel', 'bnrAlgemeen', 'bnrVertaal', 'modelWoningen', 'ruimteBasis', 'bladScore', 'bladR', 'bladPastBij', 'bladNr', 'pageBnr', 'bnrMatch', 'nummerVoorstel', 'bladRuimtes'],
  { G, M, UL: {}, P: { options: [], rooms: [] }, DOORFR: new WeakMap(), DEURGAT: new WeakMap(), DOORGAP: new WeakMap(), PUNTIN: new WeakMap(), spaceAt: (k, x, y) => G.by[k].spaces.find((s) => !s.gbo && ctx.pip(x, y, s.poly)) || null });
const laag0 = () => ({ walls: [], openings: [], doors: [], spaces: [], items: [], edges: [], dalux: [] });
const model = (naam, storeys, spaces = [], items = [], walls = 0) => ({ name: naam, data: { storeys: storeys.map(([name, elev]) => ({ name, elev, id: naam + elev })), spaces, items, walls: Array(walls).fill({}) } });

const flat = [0, 3000, 6000].flatMap((z, i) => [...kamers(`${i}.02`, 0, 0, z), ...kamers(`${i}.03`, 10000, 0, z)]), huis = [...kamers('0.01', 40000, 0, 0), ...kamers('1.01', 40000, 0, 3560)];
const BK = model('bouwkundig', [['00 begane grond', 0], ['01 eerste verdieping', 3000], ['02 tweede verdieping', 6000]], [...flat, ...huis], [], 500);
const CO = model('constructie woning', [['basis', -11000], ['00 begane grond', 80], ['01 eerste verdieping', 3563], ['02 tweede verdieping', 7990], ['03 derde verdieping', 10500]], [], [], 20);

function bouwen(mods) {
  M.length = 0; M.push(...mods); G.storeys = ctx.bouwlagen(mods); G.by = {}; for (const s of G.storeys) G.by[s.key] = laag0(); G.conflicts = [];
  for (const m of mods) for (const s of m.data.spaces) { const t = G.storeys.filter((q) => q.elev <= s.z0 + 200).pop(); G.by[t.key].spaces.push({ ...s, bnrIfc: s.bnr, poly: ctx.flip(s.poly), bb: ctx.bb(ctx.flip(s.poly)), src: m.name }); }
  for (const s of G.storeys) { const L = G.by[s.key]; for (const h of L.spaces.filter((q) => q.name === 'hal')) { const x = h.bb[0], y = -h.bb[3] - 3100; // deuren van de hal naar de vertrekken
    for (const [dx, dy] of [[3000, 4550], [8000, 4550], [1500, 3050], [4500, 3050]]) { const p = ctx.flip(rh(x + dx - 450, y + dy - 50, x + dx + 450, y + dy + 50)); L.openings.push(p); L.doors.push({ t: 'd', poly: p, key: 'D' + L.doors.length }); } } }
}

(async () => {
  await lezen();

  bouwen([BK, CO]);
  assert(G.storeys.map((s) => s.key).join(' ') === 'S0 S3000 S3560 S6000', 'bouwlagen: die van het model met de ruimtes, plus het eigen peil van de woning ernaast; losse peilen uit de constructie tellen niet mee');
  assert(G.storeys[2].name === '01 eerste verdieping (+3560)' && G.storeys[1].name === '01 eerste verdieping', 'twee bouwlagen met dezelfde naam zijn uit elkaar te houden');
  assert(ctx.bouwlagen([BK]).map((s) => s.key).join(' ') === 'S0 S3000 S3560 S6000', 'zonder het constructiemodel blijven de bouwlagen gelijk (peil komt van de ruimtes)');
  assert(ctx.bouwlagen([CO]).length === 5, 'alleen een constructiemodel: alle bouwlagen daaruit');
  const op = (z, x, y) => ctx.laagOp(z, x, -y).key;
  assert([op(4600, 2000, 6000), op(4600, 42000, 6000), op(3300, 42000, 6000), op(3300, 2000, 6000), op(300, 42000, 6000), op(6300, 2000, 6000)].join(' ') === 'S3000 S3560 S0 S3000 S0 S6000', 'op +4600 en +3300 mm: in de flat en in de woning ernaast elk hun eigen bouwlaag');
  const pt = (o) => ctx.puntLaag({ y: 0, storeyElev: null, ...o }).t.key;
  assert(pt({ x: 90000, z: 4600, storeyElev: 3000 }) === 'S3000' && pt({ x: 90000, z: 4600, storeyElev: 3563 }) === 'S3560', 'ver van elke ruimte beslist de bouwlaag uit het model zelf');
  assert(pt({ x: 2000, y: 6000, z: 5600, ceil: true, storeyElev: 6000 }) === 'S3000', 'ventiel in het plafond dat bij de laag erboven is ingedeeld: hoort bij de ruimte eronder');
  assert(ctx.storeyTop('S0') === 3000 && ctx.storeyTop('S3000') === 6000, 'bovenkant van een bouwlaag slaat het tussenpeil van het andere gebouwdeel over');

  // bouwnummers alleen op de ventielen
  const punten = [...flat, ...huis].filter((s) => s.vol).map((s, i) => ({ guid: 'v' + i, name: 'ventiel', mv: true, ceil: true, bnr0: s.vol, x: s.poly[0][0] + 500, y: s.poly[0][1] + 500, z: s.z1, storeyElev: s.z0, storey: 'x' }));
  punten[1].bnr0 = '9.99'; // kopieerfout in de slaapkamer van 0.02
  const goVlak = (b, x, z) => ({ name: 'GO', bnr: '', gbo: true, poly: rh(x, 0, x + 9700, 10000), z0: z, z1: z + 3000 });
  const metGO = model('bouwkundig', BK.data.storeys.map((s) => [s.name, s.elev]), [...flat, ...huis, goVlak('0.02', 0, 0)], [], 500), MV = model('ventilatie', [['00', 0]], [], punten);
  bouwen([metGO, MV]); ctx.bnrVanPunten(M);
  assert(G.by.S0.spaces.find((s) => s.gbo).bnr === '0.02', 'contour van een woning krijgt het nummer van de meeste punten erin (één kopieerfout telt niet)');
  bouwen([BK, MV]); punten[1].bnr0 = '0.02'; ctx.bnrVanPunten(M); for (const s of G.storeys) ctx.bnrVerspreiden(s); ctx.bnrBronTel(); ctx.bnrVertaal();
  const alle = Object.values(G.by).flatMap((L) => L.spaces);
  assert(alle.every((s) => s.bnr === s.test), 'ruimtes zonder ventiel (hal, berging) volgen via de deuren: elke ruimte het juiste nummer');
  assert(G.bnrBron.woningen === 8 && G.bnrBron.ruimtes === alle.length && G.bnrBron.modellen.join() === 'ventilatie', 'en de app weet uit welk model de nummers komen');
  G.bnrs = [...new Set(alle.map((s) => s.bnr))].sort();

  // gang buiten de woning en een balkon
  const L = G.by.S0; const gang = { name: 'gang', bnr: '', poly: ctx.flip(rh(6100, 0, 40000, 3000)), z0: 0, z1: 2600 }, balkon = { name: 'balkon', bnr: '', poly: ctx.flip(rh(0, 10400, 6000, 12000)), z0: 0, z1: 2600 }; for (const s of [gang, balkon]) { s.bb = ctx.bb(s.poly); L.spaces.push(s); }
  for (const x of [8000, 18000]) { const p = ctx.flip(rh(x - 450, 3000, x + 450, 3100)); L.openings.push(p); L.doors.push({ t: 'd', poly: p, key: 'V' + x }); } ctx.bnrVerspreiden(G.storeys[0]);
  assert(gang.bnr === '' && balkon.bnr === '0.02', 'gemeenschappelijke gang blijft zonder nummer; een balkon hoort bij de woning waar het tegenaan ligt');
  assert(ctx.puntRuimte('S0', { kind: 'bel', x: 9780, y: -3800 }).bnr === '0.02', 'beldrukker net buiten de ruimtes: de dichtstbijzijnde woning');

  const inGang = { kind: 'bel', x: 9600, y: -2900 }; assert(ctx.puntRuimte('S0', inGang).bnr === '0.02' && ctx.puntRuimte('S0', { ...inGang, kind: 'lp-plafond' }).name === 'gang', 'beldrukker in de gang: bij de woning ernaast; een lamp in de gang niet');

  // opties uit een ouder project, toen het punt nog op de verkeerde bouwlaag stond
  G.items.set('p1', { st: 'S3000' }); ctx.P.options = [{ id: 'a', ref: 'p1', st: 'S3560', h: 490, hStd: 490 }, { id: 'b', st: 'S3563', h: 300 }, { id: 'c', st: 'S0', h: 300 }]; ctx.optiesLaag();
  assert(ctx.P.options.map((o) => o.st + ' ' + o.h).join(' | ') === 'S3000 1050 | S3560 300 | S0 300', 'opties uit een ouder project volgen hun punt naar de juiste bouwlaag, met de juiste hoogte'); ctx.P.options = [];

  // heeft het bouwkundig model wel nummers, dan blijft een ruimte zonder nummer een algemene ruimte
  const genr = model('bouwkundig', BK.data.storeys.map((s) => [s.name, s.elev]), flat.map((s) => ({ ...s, bnr: s.name === 'berging' ? '' : s.test })), [], 500); bouwen([genr, model('elektra', [['00', 0]], [], [{ guid: 'e', name: 'wcd', bnr0: '0.02', x: 4000, y: 1000, z: 300, storeyElev: 0 }])]); ctx.bnrVanPunten(M);
  assert(G.bnrBron === null && G.by.S0.spaces.filter((s) => s.name === 'berging').every((s) => !s.bnr), 'bouwkundig model met nummers: niets overnemen uit een ander model');

  // centrale entree met het bouwnummer van een woning een laag hoger
  const ent = (deurNaar) => { bouwen([genr]); const L = G.by.S6000, a = { name: 'Entree', bnr: '0.02', gbo: false, poly: ctx.flip(rh(30000, 0, 34000, 4000)) }, b = { name: 'Fietsenstalling', bnr: deurNaar, gbo: false, poly: ctx.flip(rh(34100, 0, 38000, 4000)) }; for (const s of [a, b]) { s.bb = ctx.bb(s.poly); L.spaces.push(s); } const p = ctx.flip(rh(34000, 1000, 34100, 1900)); L.openings.push(p); L.doors.push({ t: 'd', poly: p, key: 'E' }); ctx.bnrAlgemeen(); return a.bnr; };
  assert(ent('') === '' && G.conflicts[0].gbo === 'geen' && G.conflicts[0].bron === 'algemene ruimte', 'centrale entree met een bouwnummer: gemeld en niet meer bij die woning'); assert(ent('0.02') === '0.02', 'eigen entree van een bovenwoning: blijft bij de woning');

  // verkooptekeningen: het model telt de verdieping van de woning ernaast mee (1.01), de tekeningen niet
  bouwen([BK, MV]); ctx.bnrVanPunten(M); for (const s of G.storeys) ctx.bnrVerspreiden(s); ctx.bnrVertaal(); G.bnrs = [...new Set(Object.values(G.by).flatMap((l) => l.spaces.map((s) => s.bnr)))].sort();
  const maat = (b, f) => ctx.modelWoningen().find((w) => w.nr === b).r.map(([n, a]) => [n, Math.round(a * f * 10) / 10]);
  for (const L of Object.values(G.by)) for (const s of L.spaces) { const f = s.bnr === '0.01' ? 0.8 : s.bnr === '1.01' ? 0.9 : /\.03$/.test(s.bnr) ? 1.2 : 1; s.poly = s.poly.map(([x, y]) => [x, y * f]); } // verschillende woningtypes
  ctx.UL.pdf = { ptext: [, 'Bouwnummer A2 schaal 1:50 0.01', '0.02', '0.03', '1.01', '1.02', '2.02', '2.03'], prm: [, [...maat('0.01', 1), ...maat('1.01', 1).map(([n, a]) => [n === 'hal' ? 'gang' : n, a])], maat('0.02', 1), maat('0.03', 1), maat('1.02', 1), maat('1.03', 1), maat('2.02', 1), maat('2.03', 1)] };
  assert(ctx.bladNr('hoogte 2600+ 1.01 blad') === '1.01' && ctx.bladNr('0.01 en 0.02') === null, 'bouwnummer op een blad: alleen als er precies één op staat');
  assert(ctx.bnrMatch('1') === null && ctx.bnrMatch('1.02') === '1.02', '"1" is niet 1.01 als er meer woningen met een 1 beginnen');
  const v = ctx.nummerVoorstel(), uit = v.uit.map((q) => `${q.w.nr}>${q.nr}`).sort().join(' ');
  assert(v.passen === 7 && uit === '1.01>0.01 1.02>1.01 1.03>1.02', `voorstel uit ruimtes en m²: ${uit}`);
  ctx.P.bnrMap = Object.fromEntries(v.uit.map((q) => [q.w.nr, q.nr])); for (const l of Object.values(G.by)) for (const s of l.spaces) s.bnr = s.bnrModel || s.bnr; ctx.bnrVertaal();
  assert(ctx.modelWoningen().filter((w) => w.nu === '0.01').length === 2 && G.by.S3560.spaces.every((s) => s.bnr === '0.01') && G.by.S3000.spaces.some((s) => s.bnr === '1.01'), 'overgenomen: de woning ernaast is één woning met twee lagen en de rest schuift op');
  assert(ctx.nummerVoorstel().uit.every((q) => q.w.nu === q.nr), 'daarna valt er niets meer te wijzigen');
  assert(ctx.bladPastBij('pdf', 7).join(' ') === '2.03 0.03 1.02' || ctx.bladPastBij('pdf', 7).includes('2.03'), 'bij een los blad kan de app zeggen bij welke woningen het past');

  // tekst van een blad: oppervlakte met de naam erboven of eronder, ook op een gedraaid blad
  const tk = (str, x, y, a = 0) => ({ str, width: 20, transform: [Math.cos(a) * 6, Math.sin(a) * 6, -Math.sin(a) * 6, Math.cos(a) * 6, x, y] });
  assert(JSON.stringify(ctx.bladRuimtes([tk('46,1 m²', 100, 92), tk('woonkamer', 98, 100), tk('◄ 5515 ►', 100, 108), tk('keuken', 300, 100), tk('8 m²', 300, 92), tk('1:50', 300, 80)])) === '[["woonkamer",46.1],["keuken",8]]', 'ruimtenaam en m² van het blad gelezen; maten en schaal niet');
  assert(ctx.bladRuimtes([tk('12,5 m²', 92, 100, Math.PI / 2), tk('hal', 84, 100, Math.PI / 2)]).length === 1, 'ook als het blad een kwartslag gedraaid is');
})().catch((e) => { console.error('FAIL', e); process.exitCode = 1; });
