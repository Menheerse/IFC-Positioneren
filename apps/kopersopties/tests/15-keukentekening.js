// Kopersopties: de keukeninstallatietekening. De goede wand, alle maten vanaf één binnenwand, water en afvoer uit het W-model en wat de gebruiker zelf invult.
const { assert, uitApp, lezer, eModel } = require('./_hulp');
const G = { by: {}, storeys: [{ key: 'S0', name: 'begane grond', elev: 0 }], items: new Map(), huis: {} }, P = { options: [] }, M = [], UI = { storey: 'S0' };
const app = uitApp(['esc', 'pip', 'bb', 'segDist', 'polyDist', 'polyArea', 'cvxHull', 'wallAxis', 'demoPoly', 'wandAs', 'demoHeel', 'demoZ', 'doorDicht', 'sloop', 'snap', 'laagOp', 'laagGeldt', 'waterPunten', 'spaceAt0', 'spaceAt', 'roomRename', 'roomH', 'wallPoly', 'optWalls', 'edgeIntervals', 'gatMaat', 'gatVol', 'deurGat', 'doorGap', 'gapMaat', 'inGat', 'dikteOp', 'deurDikte',
  'deurVakken', 'doorFrame', 'isSwingDoor', 'doorOpt', 'doorRm', 'doorByKey', 'doorFillsGap', 'doorInDemo', 'kozijnenInLijn', 'gevuld', 'faceFromEdge', 'faceU', 'faceD', 'sameFace', 'kamersVan', 'nieuweZijden', 'kamerVlakken', 'samenVlak', 'eigenVlak', 'rondom', 'uitslagData', 'puntRuimte', 'optById', 'raamBezet', 'raamKids', 'raamVak', 'BOXW', 'BOXH', 'doosHalf',
  'ueBad', 'frontMaat', 'frontSym', 'nummersUitElkaar', 'swingSvg', 'uitslagSvg', 'mm', 'upLetter', 'uitslagVol', 'kVolg', 'anchor', 'optieRuimtes', 'randZonderWand', 'isConstr', 'kamerBladen', 'aanslNaam', 'aanslOpm', 'aanslMet', 'vlakSleutel', 'keukenVan', 'keukenWanden', 'keukenPunten', 'keukenZij', 'keukenBoven', 'eenzijdig', 'keukenAanzicht', 'keukenOnder'],
{ deurenWeg: () => [], G, P, M, UI, SLOOP: new WeakMap(), WANDAS: new WeakMap(), DEURGAT: new WeakMap(), DOORFR: new WeakMap(), DOORGAP: new WeakMap(), DEURVAK: new WeakMap(), BBOX: new WeakMap(), BUITEN: /balkon|terras|tuin|loggia/i, DOORMARGE: 30, FRONTL: { data: 'D' }, SYMDATA: { lab: { perilex: ['', '2x230V'] } }, WANDMAT: {}, KVOLG: [/woon|keuken/i, /./],
  matOf: () => 'overig', optTag: (o) => o.code || '', optTags: (o) => o.code || '', optDesc: () => '', doorHost: () => null, FREE_SYM: /^(lp-plafond|rm|bm|vloerpot)/, KOOK: /^(perilex|kook3f)$/, KEUKEN: /keuken|kitchen/i, WNAAM: { 'w-koud': 'Koud water', 'w-warm': 'Warm water', 'w-water': 'Wateraansluiting' }, BESTEMMING: { ak: 'Afzuigkap', vw: 'Vaatwasser' },
  NAMES: { 'wcd-1': 'Enkele wcd', 'wcd-2': 'Dubbele wcd (2-voudig raam)', 'wcd-2x': 'Dubbele wcd (2× doos)', perilex: 'Perilex 2x230V (kookgroep, 2 groepen)', 'sch-1': 'Schakelaar', 'lp-plafond': 'Lichtpunt plafond', 'mv-out': 'Afvoerventiel ventilatie', rm: 'Rookmelder', data: 'Data-aansluiting' } });
const rh = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], wand = (p) => ({ poly: p, bb: app.bb(p), name: 'wand', mat: 'cellenbeton', z0: 0, z1: 2600 }), ruimte = (name, p) => ({ name, bnr: 'A1', gbo: false, poly: p, bb: app.bb(p), z0: 0, z1: 2600 });
function laag(L) { L = { walls: [], openings: [], doors: [], spaces: [], items: [], glass: [], hinges: [], ops: [], furn: [], wpts: [], ...L, edges: [] };
  for (const w of L.walls) w.poly.forEach((a, i) => { const b = w.poly[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; if (app.pip((a[0] + b[0]) / 2 + nx * 3, (a[1] + b[1]) / 2 + ny * 3, w.poly)) { nx = -nx; ny = -ny; } L.edges.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], nx, ny, w }); });
  for (const s of L.storeys || []) void s; G.by.S0 = L; app.P.options = []; delete app.P.keuken; G.items = app.G.items = new Map(L.items.map((i) => [i.uid, i])); for (const s of G.storeys) if (!s.buren) Object.defineProperty(s, 'buren', { value: [] }); return L; }
const punt = (uid, x, y, dx, dy, h, kind = 'wcd-1', meer = {}) => ({ uid, kind, x, y, dx, dy, h, ceil: false, bnr: 'A1', ...meer });

/* Woonkamer en keuken met een open verbinding. Het keukenblok (vier kasten van 600) staat tegen de bovenwand, in de hoek rechts; x loopt naar rechts en y naar beneden.
   De bovenwand is 8000 lang, waarvan 3500 bij de keuken. */
const L1 = () => laag({ walls: [wand(rh(-100, -100, 8100, 0)), wand(rh(-100, 4000, 8100, 4100)), wand(rh(-100, 0, 0, 4000)), wand(rh(8000, 0, 8100, 4000))], spaces: [ruimte('Woonkamer', rh(0, 0, 4500, 4000)), ruimte('Keuken', rh(4500, 0, 8000, 4000))],
  furn: [{ name: 'keuken', poly: rh(5600, 0, 8000, 600), z0: 0, z1: 900, parts: [0, 1, 2, 3].map((i) => ({ poly: rh(5600 + i * 600, 0, 6200 + i * 600, 600), z0: 0, z1: 900 })) }],
  items: [punt('woon', 1000, 0, 0, 1, 300, 'wcd-2'), punt('vw', 7400, 0, 0, 1, 100, 'wcd-1', { best: 'VW' }), punt('kook', 6500, 0, 0, 1, 460, 'perilex'), punt('dub', 6000, 0, 0, 1, 1200, 'wcd-2x'), punt('vw2', 7400, 0, 0, 1, 100, 'wcd-1', { best: 'VW' }),
    punt('sch', 5700, 0, 0, 1, 1050, 'sch-1'), punt('lp', 6800, 1500, 0, -1, 2600, 'lp-plafond', { ceil: true }), punt('mv', 7000, 800, 0, -1, 2600, 'mv-out', { ceil: true, mv: true }), punt('eil', 6400, 2500, 0, -1, 460, 'wcd-1'), punt('rm', 6000, 2000, 0, -1, 2600, 'rm', { ceil: true })] });
L1();
let ws = app.keukenWanden('A1'), w = ws.find((q) => q.kies);
assert(ws.filter((q) => q.kies).length === 1 && w.f.ny > 0.9 && w.k.naam === 'Keuken', 'keukenwand: de wand met het keukenblok en de kookaansluiting, en alleen die');
assert(Math.round(w.L) === 8000 && w.k0 === 5600 && w.k1 === 8000 && w.D.kasten.length === 4, 'van hoek tot hoek, ook door de open woonkamer heen; de kasten blijven los');
let pts = app.keukenPunten(w), naam = (p) => `${p.naam}@${Math.round(p.u)}/${p.h}`;
assert(pts.filter((p) => p.aan).map(naam).join() === 'Dubbele wcd@6000/1200,Perilex 2x230V@6500/460,Enkele wcd@7400/100', 'aansluitingen op volgorde, een dubbel getekend punt één keer');
assert(!pts.find((p) => p.sym === 'sch-1').aan && !pts.find((p) => p.key === 'u:woon').aan, 'schakelaar en stopcontact in de woonkamer staan standaard uit');
assert(pts.find((p) => p.key === 'u:vw').opm === 'Vaatwasser' && pts.find((p) => p.sym === 'perilex').opm === 'Kookplaat' && pts.find((p) => p.sym === 'wcd-2x').opm === 'Huishoudelijk gebruik', 'opmerking uit de bestemming in het model, uit de soort of uit de plek boven het blad');
assert(app.keukenZij(w, pts) === 'r' && app.keukenZij(w, pts, { zij: { [w.sl]: 'l' } }) === 'l', 'maten vanaf de hoek waar de keuken tegenaan staat, om te zetten');

/* loopt het keukenblok door tot in de woonkamer, dan hebben beide kamers dezelfde wand: één keer, bij de keuken */
{ const L = L1(); L.furn[0].parts.push({ poly: rh(3400, 0, 5600, 600), z0: 0, z1: 900 }); L.furn[0].poly = rh(3400, 0, 8000, 600); L.items.push(punt('w2', 3900, 0, 0, 1, 1200, 'wcd-2'));
  const l = app.keukenWanden('A1'), k = l.filter((q) => q.kies); assert(k.length === 1 && k[0].k.naam === 'Keuken' && new Set(l.map((q) => q.sl)).size === l.length, 'een keukenwand die in twee kamers in beeld is, komt één keer op de tekening'); L1(); w = app.keukenWanden('A1').find((q) => q.kies); pts = app.keukenPunten(w); }
/* vlak bij een hoek: het punt hangt aan de wand waar het zelf naar staat, niet aan de dichtstbijzijnde */
{ const a = app.snap('S0', 7998, 20, 300, { model: true }), b = app.snap('S0', 7998, 20, 300, { model: true, n: [0, 1] }); assert(a.nx === -1 && b.ny === 1 && Math.round(b.d) === 20, 'wandvlak kiezen op de stand van het element'); }

/* tekening: elke aansluiting een eigen lijn met naam en afstand, de kortste boven; elke hoogte één keer */
const br = (t, g) => t.length * g * 0.5, breek = (t) => [t], tekst = (s) => [...s.matchAll(/<text x="(-?[\d.]+)" y="(-?[\d.]+)"[^>]*>([^<]*)</g)].map((m) => [+m[1], +m[2], m[3]]);
let a = app.keukenAanzicht(w, pts, 'r', 0.14, br, breek), tx = tekst(a.maten), rij = tx.filter((q) => / \d+$/.test(q[2]) && q[1] > 0).sort((p, q) => p[1] - q[1]).map((q) => q[2]);
assert(rij.join('|') === 'Enkele wcd 600|Perilex 2x230V 1500|Dubbele wcd 2000', 'afstanden vanaf de rechter binnenwand, onder elkaar');
assert(tx.filter((q) => /^\d+$/.test(q[2])).map((q) => +q[2]).sort((p, q) => p - q).join() === '100,460,1200' && tx.filter((q) => /^\d+$/.test(q[2])).every((q) => q[0] > 8000), 'hoogtes naast de wand, aan dezelfde kant');
assert(a.clip[0] === 8000 - 2850 && a.clip[1] === 8000 && /wand loopt door, totaal 8000 mm/.test(a.maten), 'van een lange wand alleen het stuk met de keuken, met de volle lengte erbij');
assert(tx.some((q) => q[2] === 'Vaatwasser' && q[0] > 8000), 'opmerking aan de buitenkant van de nullijn');
a = app.keukenAanzicht(w, pts, 'l', 0.14, br, breek); assert(tekst(a.maten).some((q) => q[2] === 'Enkele wcd 7400') && a.clip.join() === '0,8000', 'vanaf de andere kant');

/* bovenaanzicht: plafond, ventilatie en kookeiland, gemeten vanaf de binnenwand en vanaf de keukenwand */
let b = app.keukenBoven(w); assert(b.pts.map((p) => `${p.aan ? '' : '-'}${p.naam} ${Math.round(p.u)} ${Math.round(p.v)}`).join() === '-Rookmelder 6000 2000,Enkele wcd (h 460) 6400 2500,Lichtpunt plafond 6800 1500,Afvoerventiel ventilatie 7000 800', 'punten voor het bovenaanzicht');
a = app.keukenOnder(w, b, 'r', 0.14, br, breek); tx = tekst(a.maten); assert(tx.some((q) => q[2] === 'Lichtpunt plafond 1200') && tx.some((q) => q[2] === '1500' && q[0] > 8000), 'afstand opzij in de lijn, afstand tot de keukenwand ernaast');

/* zelf ingevuld: opmerking, uitgezet punt en een waterpunt op 1470 mm van de rechterwand */
const d = { opm: { 'u:vw': '' }, aan: { 'u:kook': 0, 'u:sch': 1 } }; pts = app.keukenPunten(w, d); assert(pts.find((p) => p.key === 'u:vw').opm === '' && !pts.find((p) => p.key === 'u:kook').aan && pts.find((p) => p.key === 'u:sch').aan, 'keuzes van de gebruiker gaan voor');
app.P.keuken = [{ st: 'S0', x: 6000, y: 2000, extra: [{ id: 'k1', kind: 'w-koud', st: 'S0', x: 6530, y: 0, dx: 0, dy: 1, h: 600 }] }]; w = app.keukenWanden('A1').find((q) => q.kies); pts = app.keukenPunten(w, app.keukenVan('A1'));
const kw = pts.find((p) => p.key === 'x:k1'); assert(kw && kw.aan && kw.naam === 'Koud water' && Math.round(w.L - kw.u) === 1470, 'zelf toegevoegd waterpunt staat op de wand');
assert(pts.filter((p) => p.aan && Math.abs(p.u - 6515) < 20).length === 2 && !/w-koud/.test(app.uitslagSvg(w.f, w.D).s), 'en niet in de gewone wanduitslag');

G.by.S0.spaces.forEach((q) => { q.bnr = 'B7'; }); assert(app.keukenVan('B7') === app.P.keuken[0] && !app.keukenVan('A1'), 'krijgt de woning een ander bouwnummer, dan gaan de ingevulde gegevens mee');

/* opties: verplaatst punt op de nieuwe plek, vervallen punt niet, afdekraam met zijn inhoud */
L1(); app.P.options = [{ id: 'm', kind: 'move', code: '3.01', ref: 'vw', sym: 'wcd-1', bnr: 'A1', st: 'S0', room: 'Keuken', x: 7000, y: 0, dx: 0, dy: 1, h: 100 }, { id: 'x', kind: 'remove', ref: 'vw2', sym: 'wcd-1', bnr: 'A1', st: 'S0', x: 7400, y: 0, dx: 0, dy: 1, h: 100 }, { id: 'r', kind: 'raam', code: '3.89', sym: 'raam-3', n: 3, dir: 'h', st: 'S0', bnr: 'A1', x: 5800, y: 0, dx: 0, dy: 1, h: 1100 },
  { id: 'r1', kind: 'add', parent: 'r', inRaam: 1, slot: 0, sym: 'wcd-2', st: 'S0', bnr: 'A1', x: 5765, y: 0, dx: 0, dy: 1, h: 1100 }, { id: 'r2', kind: 'add', parent: 'r', inRaam: 1, slot: 2, sym: 'data', st: 'S0', bnr: 'A1', x: 5871, y: 0, dx: 0, dy: 1, h: 1100 }];
w = app.keukenWanden('A1').find((q) => q.kies); pts = app.keukenPunten(w).filter((p) => p.aan);
assert(pts.map(app.aanslMet).join('|') === '3.89 Afdekraam 3-voudig: dubbele wcd + data-aansluiting|Dubbele wcd|Perilex 2x230V|3.01 Enkele wcd'.replace('Afdekraam 3-voudig', app.aanslNaam({ sym: 'raam-3' })), 'opties met hun nummer, op de nieuwe plek');

/* water en afvoer uit het W-model: op de wand, het hoogste punt van een standleiding, alleen op aansluithoogte */
L1(); const wp = (kind, x, y, z, hx) => ({ kind, guid: kind + x + z, name: '', x, y: -y, z, ...(hx ? { hx } : {}) });
app.waterPunten([{ data: { wpts: [wp('w-afvoer', 6500, 50, 120), wp('w-afvoer', 6510, 50, 570), wp('w-water', 6400, 10, 600), wp('w-water', 6600, 10, 2600), wp('w-water', 6600, 2000, 600)] } }]);
assert(G.by.S0.wpts.map((q) => `${q.kind} ${q.x} ${q.h} ${Math.round(q.dy)}`).join() === 'w-afvoer 6500 570 1,w-water 6400 600 1', 'waterpunten: op de wand en op aansluithoogte, een standleiding één keer');
pts = app.keukenPunten(app.keukenWanden('A1').find((q) => q.kies)); assert(pts.some((p) => p.naam === 'Afvoer 40 mm' && p.aan) && pts.some((p) => p.naam === 'Wateraansluiting' && p.aan), 'en die komen vanzelf op de keukentekening');

(async () => {
  const parse = lezer(), MW = await parse(eModel([{ name: 'Muurplaat 16 x 1/2', type: 'IFCFLOWFITTING', x: 0, y: 0, z: 600 }, { name: 'Muurplaat koud water', type: 'IFCFLOWFITTING', x: 500, y: 0, z: 600 }, { name: 'Bocht 40mm 90gr', type: 'IFCFLOWFITTING', x: 1000, y: 0, z: 570 }, { name: 'Bocht 125 mm', type: 'IFCFLOWFITTING', x: 1500, y: 0, z: 570 }, { name: 'Wateraansluiting vaatwasser', x: 2000, y: 0, z: 500 }, { name: 'WCD spatwaterdicht', x: 2500, y: 0, z: 300 }, { name: 'Afvoerventiel', x: 3000, y: 0, z: 2600 }]), 'w.ifc');
  assert(MW.wpts.map((q) => q.kind).sort().join() === 'w-afvoer,w-koud,w-vw,w-water' && MW.items.length === 2, 'lezer: muurplaat, afvoerbocht en wateraansluiting; een waterdichte wcd en een ventiel blijven gewone punten');
  assert(MW.wpts.find((q) => q.kind === 'w-afvoer').d === 40 && MW.wpts.find((q) => q.kind === 'w-koud').z === 2700 + 600, 'met de diameter en de hoogte');
  // zonder naam telt de omschrijving; en waar een wcd voor is, staat bij 'bestemming'
  const ifc = eModel([{ name: 'X', type: 'IFCFLOWFITTING', x: 0, y: 0, z: 600 }, { name: 'WCD enkel', x: 500, y: 0, z: 100 }]).replace(/IFCFLOWFITTING\('([^']*)',\$,'X',\$/, "IFCFLOWFITTING('$1',$,$,'U-muurplaat 16-Rp1/2'").replace('ENDSEC;\nEND-ISO', "#9001=IFCPROPERTYSINGLEVALUE('bestemming',$,IFCLABEL('VW'),$);\n#9002=IFCPROPERTYSET('0ps00000000000000000001',$,'Electrical',$,(#9001));\n#9003=IFCRELDEFINESBYPROPERTIES('0rp00000000000000000001',$,$,$,(#WCD),#9002);\nENDSEC;\nEND-ISO");
  const nr = /#(\d+)=IFCFLOWTERMINAL/.exec(ifc)[1], MB = await parse(ifc.replace('#WCD', '#' + nr), 'b.ifc'); assert(MB.wpts.length === 1 && MB.items.length === 1 && MB.items[0].best === 'VW', 'omschrijving als naam ontbreekt, en de bestemming van een wcd');
})();
