// Kopersopties: de wanden rond een kamer (voor de PDF met wanduitslagen per kamer): één aanzicht per wand, rondom op volgorde, met alles wat erin zit.
const { assert, uitApp } = require('./_hulp');
const G = { by: {}, storeys: [{ key: 'S0', name: 'begane grond', elev: 0 }], items: new Map() }, P = { options: [] }, M = [], UI = { storey: 'S0' };
const CATN = { '5.02': 'Extra dubbele wcd', '3.89': 'Afdekraam' };
const app = uitApp(['esc', 'pip', 'bb', 'segDist', 'polyDist', 'polyArea', 'cvxHull', 'wallAxis', 'demoPoly', 'wandAs', 'demoHeel', 'demoZ', 'doorDicht', 'sloop', 'spaceAt0', 'spaceAt', 'roomRename', 'roomH', 'wallPoly', 'optWalls', 'edgeIntervals', 'gatMaat', 'gatVol', 'deurGat', 'doorGap', 'gapMaat', 'inGat', 'dikteOp', 'deurDikte', 'deurVakken',
  'doorFrame', 'isSwingDoor', 'doorOpt', 'doorRm', 'doorByKey', 'doorFillsGap', 'doorInDemo', 'kozijnenInLijn', 'gevuld', 'faceFromEdge', 'faceU', 'faceD', 'sameFace', 'kamersVan', 'nieuweZijden', 'kamerVlakken', 'samenVlak', 'eigenVlak', 'rondom', 'uitslagData', 'puntRuimte', 'optById',
  'raamBezet', 'raamKids', 'raamVak', 'BOXW', 'BOXH', 'doosHalf', 'ueBad', 'frontMaat', 'frontSym', 'nummersUitElkaar', 'swingSvg', 'uitslagSvg', 'mm', 'upLetter', 'uitslagVol', 'kVolg', 'anchor', 'optieRuimtes', 'randZonderWand', 'isConstr', 'kamerBladen', 'aanzichtSymbolen'],
{ deurenWeg: () => [], G, P, M, UI, SLOOP: new WeakMap(), WANDAS: new WeakMap(), DEURGAT: new WeakMap(), DOORFR: new WeakMap(), DOORGAP: new WeakMap(), DEURVAK: new WeakMap(), BBOX: new WeakMap(), BUITEN: /balkon|terras|tuin|loggia/i, DOORMARGE: 30, FRONTL: { data: 'D' }, SYMDATA: { lab: {} }, WANDMAT: { 'metalstud-100': ['Metalstud met gips, 100 mm', 'metalstud', 100] },
  KVOLG: [/woon|keuken|eet/i, /slaap/i, /bad|douche/i, /toilet|w\.?\s?c\b/i, /hal|gang/i, /./], matOf: () => 'overig', optTag: (o) => o.code || '', optTags: (o) => o.code || '', optDesc: (o) => CATN[o.code] || '', doorHost: () => null, fullThick: () => [0, 0] });
const rh = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const wand = (p, z1 = 2600, mat = 'cellenbeton', name = mat) => ({ poly: p, bb: app.bb(p), name, mat, z0: 0, z1 });
const ruimte = (name, p, bnr = 'A1') => ({ name, bnr, gbo: false, poly: p, bb: app.bb(p), z0: 0, z1: 2600 });
// vrije wandvlakken zoals de app ze uit het model haalt: de stukken van elke zijde waar geen andere wand tegenaan staat
function vlakken(L) {
  L.edges = []; for (const w of L.walls) w.poly.forEach((a, i) => { const b = w.poly[(i + 1) % w.poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; if (app.pip((a[0] + b[0]) / 2 + nx * 3, (a[1] + b[1]) / 2 + ny * 3, w.poly)) { nx = -nx; ny = -ny; }
    const n = Math.round(l / 50) || 1; let run = null; for (let k = 0; k <= n; k++) { const t = (k + 0.5) / n, vrij = k < n && !L.walls.some((q) => q !== w && app.pip(a[0] + (b[0] - a[0]) * t + nx * 15, a[1] + (b[1] - a[1]) * t + ny * 15, q.poly)); if (vrij && run == null) run = k / n;
      if (!vrij && run != null) { L.edges.push({ x1: a[0] + (b[0] - a[0]) * run, y1: a[1] + (b[1] - a[1]) * run, x2: a[0] + (b[0] - a[0]) * k / n, y2: a[1] + (b[1] - a[1]) * k / n, nx, ny, w }); run = null; } } });
  return L;
}
const laag = (L) => { G.by.S0 = vlakken({ walls: [], openings: [], doors: [], spaces: [], items: [], glass: [], hinges: [], ops: [], furn: [], ...L }); app.P.options = []; G.items = new Map(G.by.S0.items.map((i) => [i.uid, i])); app.G.items = G.items; return G.by.S0; };
const lengte = (f) => Math.round(Math.hypot(f.bx - f.ax, f.by - f.ay)), kant = (f) => `${Math.round(f.nx)},${Math.round(f.ny)}`;
const punt = (uid, x, y, dx, dy, h = 300, kind = 'wcd-2') => ({ uid, kind, x, y, dx, dy, h, ceil: false, bnr: 'A1', wcd: true });

/* slaapkamer (4000 × 3000) naast de hal; de tussenwand op x = 4000 is bij de deur opgeknipt en de deur zit tot vlak bij de hoek.
   Tegen de onderwand zit 1500 mm hoog tegelwerk, en in het midden van de linkerwand ligt een spouw achter een tweede wand. */
const slaap = ruimte('Slaapkamer', rh(0, 0, 4000, 3000)), hal = ruimte('Hal', rh(4100, 0, 6000, 3000));
const deur = { t: 'd', key: 'D1', z0: 0, z1: 2300, name: 'binnendeur', poly: [[3990, 1980], [3990, 2910], [4110, 2910], [4110, 2100], [4400, 2110], [4700, 2250], [4900, 2500], [5020, 2900], [5030, 2930], [4110, 2930], [3990, 2930]] };
const L1 = () => laag({ walls: [wand(rh(-100, -100, 6100, 0)), wand(rh(-100, 3000, 6100, 3100)), wand(rh(-100, 0, 0, 3000)), wand(rh(-300, 0, -150, 3000)), wand(rh(6000, 0, 6100, 3000)), wand(rh(4000, 0, 4100, 2000)), wand(rh(4000, 2930, 4100, 3000)), wand(rh(1000, 2990, 2500, 3000), 1500, 'afwerking')],
  doors: [deur], openings: [rh(4000, 2000, 4100, 2930)], spaces: [slaap, hal], items: [punt('a', 2000, 0, 0, 1), punt('b', 1700, 2990, 0, -1, 1050), punt('c', 4000, 1700, -1, 0, 1050, 'sch-2'), punt('d', 4100, 1000, 1, 0)] });
L1();
let fs = app.kamerVlakken('S0', [slaap]);
assert(fs.length === 4, 'slaapkamer: vier wanden, dus geen losse stukjes en geen spouwkant');
assert(fs.map(kant).join(' ') === '0,1 -1,0 0,-1 1,0', 'op volgorde met de klok mee, te beginnen boven');
assert(fs.map(lengte).join() === '4000,3000,4000,3000', 'elke wand van hoek tot hoek; de bovenwand stopt bij de tussenwand');
assert(fs[1].delen === undefined && app.uitslagData(fs[1]).doors.some((d) => d.t === 'd' && Math.round(d.u1 - d.u0) === 930), 'tussenwand: de deur bij de hoek hoort erbij');
assert(fs[2].delen && fs[2].delen.some((q) => q.z === 1500 && q.d === 10), 'tegelwerk op een deel van de wand is een stuk van dezelfde wand');
const op = fs.map((f) => app.uitslagData(f).pts.map((q) => q.key).join('+'));
assert(op.join() === 'u:a,u:c,u:b,', 'elk punt staat op zijn eigen wand, ook op het tegelwerk; het punt in de hal niet');
assert(app.uitslagData(fs[2]).pts[0].u === 2300, 'maat vanaf de linkerhoek, gezien vanuit de kamer');
fs = app.kamerVlakken('S0', [hal]);
assert(fs.map(lengte).join() === '1900,3000,1900,3000' && app.uitslagData(fs[3]).pts.map((q) => q.key).join() === 'u:d', 'hal: ook daar vier wanden, met het punt aan die kant van de tussenwand');

/* bladen: letters, opties per kamer en wat niet op een wand zit */
G.by.S0.items.push({ uid: 'p', kind: 'lp-plafond', x: 2000, y: 1500, dx: 0, dy: -1, h: 2600, ceil: true, bnr: 'A1' });
app.P.options = [{ id: 'o1', kind: 'add', code: '5.02', sym: 'wcd-2', bnr: 'A1', st: 'S0', room: 'Slaapkamer', x: 0, y: 1000, dx: 1, dy: 0, h: 300 }, { id: 'o2', kind: 'move', code: '3.01', ref: 'a', sym: 'wcd-2', bnr: 'A1', st: 'S0', room: 'Slaapkamer', x: 3000, y: 0, dx: 0, dy: 1, h: 300 }];
let ks = app.kamerBladen('A1');
assert(ks.map((k) => k.naam).join() === 'Slaapkamer,Hal' && ks[0].vl.map((v) => v.letter).join('') === 'ABCD', 'kamers op volgorde, wanden met een letter');
assert(ks[0].opties.length === 2 && ks[1].opties.length === 0 && ks[0].los['lp-plafond'] === 1, 'opties en plafondpunten bij de goede kamer');
assert(ks[0].vl[0].D.pts.some((q) => q.ghost && q.u === 2000) && ks[0].vl[0].D.pts.some((q) => q.red && q.u === 3000), 'verplaatst punt: de oude en de nieuwe plek');
assert(!ks[0].kaal && !ks[1].kaal, 'geen melding over ontbrekende wanden');
assert(app.upLetter(0) + app.upLetter(25) + app.upLetter(26) + app.upLetter(27) === 'AZAAAB', 'letters lopen door na Z');
assert(['Balkon', 'Woonkamer', 'w.c.', 'Slaapkamer 1'].sort((a, b) => app.kVolg(a) - app.kVolg(b)).join() === 'Woonkamer,Slaapkamer 1,w.c.,Balkon', 'volgorde van de kamers');

/* aanzichtsymbolen: bij elke wand één, in de kamer en niet over elkaar */
const sym = app.aanzichtSymbolen(ks, 150, [], () => 3), cir = [...sym.matchAll(/<circle cx="(-?\d+)" cy="(-?\d+)" r="(\d+)"/g)].map((m) => m.slice(1).map(Number));
assert(cir.length === 8 && (sym.match(/>3<\/text>/g) || []).length === 8, 'per wanduitslag één symbool met het bladnummer');
assert(cir.slice(0, 4).every(([x, y]) => app.pip(x, y, slaap.poly)) && cir.every((a, i) => cir.every((b, j) => i === j || Math.hypot(a[0] - b[0], a[1] - b[1]) > a[2] + b[2])), 'symbolen staan in hun kamer en raken elkaar niet');

/* wand tussen de kamers weg, met een nieuwe naam: één kamer */
L1(); app.P.options = [{ id: 'w', kind: 'demo', st: 'S0', bnr: 'A1', rooms: ['Slaapkamer', 'Hal'], newRoom: 'Grote kamer', x1: 4050, y1: 0, x2: 4050, y2: 3000, nx: 1, ny: 0, o1: -53, o2: 53 }];
ks = app.kamersVan('A1'); assert(ks.length === 1 && ks[0].naam === 'Grote kamer' && ks[0].sps.length === 2, 'samengevoegde kamers komen op één blad');
assert(app.kamerVlakken('S0', ks[0].sps).map(lengte).join() === '6000,3000,6000,3000', 'en de wanden lopen door waar de tussenwand stond');

/* open verbinding: woonkamer en keuken zonder wand ertussen. In de zijwand een doorgang zonder deur en een kozijn waarvoor het model geen sparing heeft */
const woon = ruimte('Woonkamer', rh(0, 0, 5000, 4000)), keuken = ruimte('Keuken', rh(5000, 0, 8000, 4000)), doorgang = Object.assign(rh(-100, 1000, 0, 2200), { z0: 0, z1: 2300 });
const L2 = () => laag({ walls: [wand(rh(-100, -100, 8100, 0)), wand(rh(-100, 4000, 8100, 4100)), wand(rh(-100, 0, 0, 4000)), wand(rh(8000, 0, 8100, 4000))], openings: [doorgang], doors: [{ t: 'w', key: 'R1', z0: 800, z1: 2400, name: 'kozijn', poly: rh(1000, 4020, 3500, 4090) }], spaces: [woon, keuken], items: [punt('k', 6000, 0, 0, 1), punt('w', 1000, 0, 0, 1)] });
L2(); fs = app.kamerVlakken('S0', [woon]);
assert(fs.map(lengte).join() === '5000,5000,4000' || fs.map(lengte).sort().join() === '4000,5000,5000', 'woonkamer: de doorlopende wanden tot aan de keuken');
const boven = fs.find((f) => f.ny > 0.9); assert(boven.open && boven.open.r && boven.open.r.mm === 3000 && boven.open.r.naam === 'Keuken' && !boven.open.l, 'met de lengte van de rest en waar die ligt');
assert(app.uitslagData(boven).pts.map((q) => q.key).join() === 'u:w' && app.uitslagData(app.kamerVlakken('S0', [keuken]).find((f) => f.ny > 0.9)).pts.map((q) => q.key).join() === 'u:k', 'elk punt staat alleen bij zijn eigen kamer');
let D = app.uitslagData(fs.find((f) => f.nx > 0.9)); assert(D.doors.length === 1 && D.doors[0].t === 'o' && D.doors[0].u1 - D.doors[0].u0 === 1200 && D.near.length === 1, 'doorgang zonder deur staat in het aanzicht, en daar past geen inbouwdoos');
const onder = fs.find((f) => f.ny < -0.9); D = app.uitslagData(onder); assert(D.doors.length === 1 && D.doors[0].t === 'w' && D.doors[0].u1 - D.doors[0].u0 === 2500 && D.doors[0].z0 === 800, 'raamkozijn zonder sparing in het model staat er ook in');

/* opties in het aanzicht: sparing, afdekraam met een nieuw en een bestaand punt, en een halfhoge nieuwe wand */
app.P.options = [{ id: 's', kind: 'demo', code: '1.20', st: 'S0', bnr: 'A1', x1: 2000, y1: -50, x2: 3200, y2: -50, nx: 0, ny: 1, o1: -53, o2: 53, zb: 900, zt: 2100 },
  { id: 'r', kind: 'raam', code: '3.89', sym: 'raam-4', n: 4, dir: 'h', st: 'S0', bnr: 'A1', x: 4000, y: 0, dx: 0, dy: 1, h: 300 }, { id: 'r1', kind: 'add', parent: 'r', inRaam: 1, slot: 0, code: '5.02', sym: 'wcd-2', st: 'S0', bnr: 'A1', x: 3929, y: 0, dx: 0, dy: 1, h: 300 },
  { id: 'r2', kind: 'raamitem', parent: 'r', inRaam: 1, slot: 2, ref: 'w', sym: 'wcd-1', st: 'S0', bnr: 'A1', x: 4035, y: 0, dx: 0, dy: 1, h: 300 }, { id: 'n', kind: 'wall', st: 'S0', bnr: 'A1', x1: 2500, y1: 4000, x2: 2500, y2: 2500, t: 100, mat: 'metalstud-100', hw: 1200, plaf: false }];
fs = app.kamerVlakken('S0', [woon]); D = app.uitslagData(fs.find((f) => f.ny > 0.9));
assert(D.spar.length === 1 && [D.spar[0].u0, D.spar[0].u1, D.spar[0].z0, D.spar[0].z1].join() === '2000,3200,900,2100', 'sparing in de wand: plek, breedte en hoogte');
const raam = D.pts.find((q) => q.sym === 'raam-4'); assert(raam && raam.u === 4000 && raam.leeg.join() === '3' && D.pts.filter((q) => q.inr).length === 2, 'afdekraam met zijn onderdelen en het lege vak');
assert(D.pts.some((q) => q.ghost && q.u === 1000) && D.pts.some((q) => q.inr && !q.red && q.u === 4035), 'bestaand punt in het raam: oude plek en de plek in het raam');
const nw = fs.filter((f) => f.nieuw && lengte(f) > 300); assert(nw.length === 2 && nw.every((f) => f.H === 1200 && lengte(f) === 1500) && nw[0].nx * nw[1].nx < 0, 'nieuwe halfhoge wand: beide kanten, op zijn eigen hoogte');
assert(fs.filter((f) => f.ny < -0.9 && !f.nieuw).map(lengte).sort().join() === '2450,2450', 'de wand waar hij tegenaan staat, is aan weerszijden een eigen aanzicht');

/* tekening: kleine maten schuiven een regel op, optienummers staan niet over elkaar */
D.pts.push({ u: 4100, h: 300, sym: 'wcd-1', opt: '5.03', red: 1, key: 'o:x' }); const T = app.uitslagSvg(fs.find((f) => f.ny > 0.9), D, 1, { pdf: 1 });
const nummers = D.pts.filter((q) => q.opt).map((q) => [q.u, q.h + app.frontMaat(q)[1] / 2 + q.ty]); assert(nummers.every((a, i) => nummers.every((b, j) => i === j || Math.abs(a[0] - b[0]) > 150 || Math.abs(a[1] - b[1]) > 60)), 'optienummers vallen niet over elkaar');
const maat = [...T.s.matchAll(/class="udt" x="(-?\d+)" y="(-?\d+)" text-anchor="middle"[^>]*>(\d+)</g)].map((m) => m.slice(1).map(Number)); assert(maat.reduce((a, q) => a + q[2], 0) === 5000 && maat.every((a, i) => maat.every((b, j) => i === j || a[1] !== b[1] || Math.abs(a[0] - b[0]) >= (String(a[2]).length + String(b[2]).length) * 21)), 'kettingmaat telt op tot de lengte en de getallen staan los van elkaar');
assert(/loopt 3000 mm door: Keuken/.test(T.s) && /1\.20 1200 × 1200/.test(T.s), 'bijschrift bij de open zijde en bij de sparing');

/* twee deuren vlak bij elkaar: elke deur krijgt zijn eigen sparing, ook als die later in het model staat */
const gA = rh(1000, 0, 1930, 100), gB = rh(2100, 0, 2200, 930), dA = { t: 'd', key: 'A', z0: 0, z1: 2300, poly: [[1000, 0], [1930, 0], [1930, 100], [1930, 1030], [1700, 1000], [1400, 850], [1200, 600], [1050, 300], [1000, 100]] };
assert(app.deurGat({ openings: [gB, gA], walls: [] }, dA) === gA, 'deur in zijn eigen sparing, niet in die van de deur ernaast');
const wijd = rh(0, 0, 7000, 300), smal = rh(1000, 0, 2176, 300); assert(app.deurGat({ openings: [wijd, smal], walls: [] }, { t: 'd', key: 'V', poly: rh(1040, 50, 2140, 150) }) === smal, 'voordeur in zijn eigen sparing, niet in de brede puisparing ernaast');

/* geen sparing in het model: de wand is bij de deur opgeknipt en de deur zit tot in de hoek. De omhullende van de wandkoppen ligt dan scheef; het kozijn niet */
const hk = { t: 'd', key: 'H', z0: 0, z1: 2300, name: 'deur', poly: [[3995, -5], [3995, 960], [4075, 960], [4960, 900], [4900, 500], [4600, 150], [4075, -5]] }, LH = () => laag({ walls: [wand(rh(-100, -100, 4070, 0)), wand(rh(4070, -100, 6100, -40)), wand(rh(-100, 3000, 6100, 3100)), wand(rh(-100, 0, 0, 3000)), wand(rh(4000, 950, 4070, 3000))], doors: [hk], spaces: [slaap, ruimte('Hal', rh(4070, 0, 6000, 3000))] });
LH(); const kf = app.doorFrame(G.by.S0, hk); assert(kf && Math.abs(Math.abs(kf.t[1]) - 1) < 1e-6 && Math.round(kf.hw * 2) === 950 && Math.round(kf.th) === 70 && Math.round(kf.c[0]) === 4035, 'deur zonder sparing: kozijn recht in de wand, met de vrije breedte en de dikte van de wand');
fs = app.kamerVlakken('S0', [slaap]); assert(lengte(fs.find((f) => f.ny > 0.9)) === 4000, 'de wand stopt in de hoek van de kamer en loopt niet de deuropening in');

/* tuindeur in een groot kozijn zonder sparing: een toevallig gat van 550 mm tussen twee wandstukjes is niet het kozijn van een deur van 923 mm */
const tuin = { t: 'd', key: 'T', z0: 25, z1: 2368, name: 'deur', poly: [[3065, -328], [3071, -225], [3117, -23], [3206, 163], [3335, 325], [3497, 454], [3683, 543], [3885, 589], [3988, 595], [3988, -332], [3968, -400], [3230, -458], [3102, -458], [3065, -332]] };
assert(app.doorFrame({ openings: [], walls: [wand(rh(3400, -300, 3510, -200)), wand(rh(4060, -300, 4200, -200))] }, tuin) === null, 'een gat dat te smal is voor de deur geldt niet als kozijn');

/* een rand zonder wand (constructiemodel niet geladen) wordt gemeld */
laag({ walls: [wand(rh(-100, -100, 4100, 0)), wand(rh(-100, 3000, 4100, 3100)), wand(rh(-100, 0, 0, 3000))], spaces: [slaap] }); assert(app.kamerBladen('A1')[0].kaal === true, 'ontbreekt er een wand in de geladen modellen, dan komt daar een melding over');
