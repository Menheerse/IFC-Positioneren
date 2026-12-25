// Kopersopties: een dubbele wcd of data-aansluiting die in het model uit losse elementen bestaat, is overal één punt.
const { assert, uitApp, lezer, eModel } = require('./_hulp');
const DUB = '2-voudige WCD horizontaal dmv twee elementen', ENK = '1-voudige WCD element', soort = (l) => l.map((i) => i.kind).sort().join(' ');

(async () => {
  const parse = lezer(), lees = async (p, schema) => (await parse(eModel(p, schema), 'e.ifc')).items;

  /* raam met twee losse wcd's: het raam blijft over, op het midden van de twee en op hun hoogte. Het invoegpunt van het raam ligt aan de zijkant (42 en 113 mm) */
  const raam = (x, y, z = 1160) => [{ name: DUB, x, y, z }, { name: ENK, x: x + 42, y, z: z + 40 }, { name: ENK, x: x + 113, y, z: z + 40 }];
  let l = await lees([...raam(1000, 500), { name: 'WCD enkel', x: 1500, y: 500, z: 300 }]);
  assert(soort(l) === 'wcd-1 wcd-2x', 'raam met twee losse wcd\'s telt als één dubbele wcd; een andere wcd blijft staan');
  const d = l.find((i) => i.kind === 'wcd-2x');
  assert(d.x === 1077.5 && d.y === 500 && d.z === 2700 + 1200, 'op het midden van de twee wcd\'s, op hun hoogte');
  assert(d.delen.length === 3 && d.delen[0].guid === d.guid && d.delen[0].x === 1000 && d.delen[0].z === 2700 + 1160 && soort(d.delen) === 'wcd-1 wcd-1 wcd-2x' && d.delen.every((q) => q.storeyElev === 2700), 'de losse elementen blijven bekend zoals ze in het model staan, het raam eerst');
  l = await lees(raam(1000, 500), 'IFC4'); assert(l.length === 1, 'ook in IFC4');

  /* ligt alles dubbel in het model (gekopieerd), dan krijgt elk raam zijn eigen wcd's: twee dubbele wcd's op dezelfde plek, geen losse */
  l = await lees([...raam(1000, 500), ...raam(1000, 500)]); assert(soort(l) === 'wcd-2x wcd-2x' && l.every((i) => i.delen.length === 3) && new Set(l.flatMap((i) => i.delen.map((q) => q.guid))).size === 6, 'dubbel getekend: elk raam met zijn eigen twee wcd\'s');

  /* boven elkaar, en een drievoudig raam */
  l = await lees([{ name: '2-voudige WCD verticaal dmv 2 elementen', x: 0, y: 0, z: 300 }, { name: ENK, x: 0, y: 0, z: 265 }, { name: ENK, x: 0, y: 0, z: 336 }]); assert(soort(l) === 'wcd-2v' && l[0].delen.length === 3, 'boven elkaar');
  l = await lees([{ name: '3-voudige WCD dmv 3 elementen', x: 0, y: 0, z: 300 }, ...[-71, 0, 71].map((x) => ({ name: ENK, x, y: 0, z: 300 }))]); assert(soort(l) === 'wcd-3' && l[0].delen.length === 4, 'drie in een drievoudig raam');

  /* geen samenvoeging: één losse wcd, wcd's die ernaast zitten, of aan de andere kant van de wand */
  l = await lees(raam(1000, 500).slice(0, 2)); assert(l.length === 2, 'raam met maar één losse wcd blijft zoals het is');
  l = await lees([{ name: '2-voudige WCD, Duo', x: 0, y: 0, z: 300 }, { name: ENK, x: 110, y: 0, z: 300 }, { name: ENK, x: 320, y: 0, z: 300 }]); assert(l.length === 3, 'dubbele wcd met losse wcd\'s ernaast: drie punten');
  l = await lees([{ name: DUB, x: 0, y: 0, z: 300 }, { name: ENK, x: -35, y: 100, z: 300 }, { name: ENK, x: 36, y: 100, z: 300 }]); assert(l.length === 3, 'wcd\'s aan de andere kant van de wand horen er niet bij');
  l = await lees([{ name: ENK, x: 0, y: 0, z: 300 }, { name: ENK, x: 71, y: 0, z: 300 }]); assert(l.length === 2 && !l.some((i) => i.delen), 'twee enkele wcd\'s naast elkaar zonder raam blijven twee enkele');

  /* met een vorm telt het midden van de vorm: hier ligt het invoegpunt van het raam 200 mm naast het raam zelf */
  const vorm = (txt, i, x0) => txt.replace(/(IFCFLOWTERMINAL\('0el0{18}0',.*?,)\$,\$\);/, '$1#9011,$);').replace('ENDSEC;\nEND-ISO', [`#9000=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#2,$);`, `#9001=IFCCARTESIANPOINT((${x0}.,0.));`, '#9002=IFCAXIS2PLACEMENT2D(#9001,$);', '#9003=IFCRECTANGLEPROFILEDEF(.AREA.,$,#9002,151.,10.);', '#9004=IFCDIRECTION((0.,0.,1.));', '#9015=IFCCARTESIANPOINT((0.,0.,-40.));', '#9016=IFCAXIS2PLACEMENT3D(#9015,$,$);', '#9005=IFCEXTRUDEDAREASOLID(#9003,#9016,#9004,80.);', `#9006=IFCSHAPEREPRESENTATION(#9000,'Body','SweptSolid',(#9005));`, '#9011=IFCPRODUCTDEFINITIONSHAPE($,$,(#9006));'].join('\n') + '\nENDSEC;\nEND-ISO');
  const p = [{ name: DUB, x: 800, y: 0, z: 300 }, { name: ENK, x: 965, y: 0, z: 300 }, { name: ENK, x: 1036, y: 0, z: 300 }];
  l = (await parse(vorm(eModel(p), 0, 200), 'v.ifc')).items; assert(l.length === 1 && l[0].x === 1000.5 && l[0].rep === 9006, 'midden van de vorm van het raam, niet het invoegpunt');
  l = (await parse(vorm(eModel(p), 0, 0), 'v.ifc')).items; assert(l.length === 3, 'staat het raam zelf ergens anders, dan horen de wcd\'s er niet bij');

  /* data: leiding met jack op dezelfde plek is één aansluiting; twee gelijke leidingen op elkaar blijven twee */
  const LEI = 'Signaalleiding:Data-CAT6', JAC = 'Modular Jack connector Element:Modular Jack connector RJ45, CAT6';
  l = await lees([{ name: LEI, x: 0, y: 0, z: 300 }, { name: JAC, x: 0, y: 0, z: 300 }, { name: LEI, x: 2000, y: 0, z: 300 }]);
  assert(soort(l) === 'data data' && l[0].delen.length === 2 && l[0].name === LEI && !l[1].delen, 'data-aansluiting: leiding en jack samen één, een leiding zonder jack blijft gewoon staan');
  l = await lees([{ name: LEI, x: 0, y: 0, z: 300 }, { name: LEI, x: 0, y: 0, z: 300 }]); assert(l.length === 2, 'twee gelijke leidingen op dezelfde plek zijn een fout in het model, geen onderdelen van elkaar');

  /* app: opties uit een eerder opgeslagen project */
  const P = { options: [] }, G = { storeys: [{ key: 'S2700', name: '1e', elev: 2700 }], by: { S2700: { spaces: [] } } }; Object.defineProperty(G.storeys[0], 'buren', { value: [] });
  const app = uitApp(['pip', 'bb', 'segDist', 'polyDist', 'ruimteAfstand', 'laagGeldt', 'laagOp', 'puntLaag', 'losseDelen', 'optiesNaarMidden', 'deelStelsel'], { P, G });
  const dt = (await lees([{ name: LEI, x: 0, y: 0, z: 300 }, { name: JAC, x: 0, y: 0, z: 300 }]))[0]; dt.delen = dt.delen.map((q, i) => ({ ...q, guid: 'data' + i })); dt.guid = 'data0';
  const punten = () => { const f = app.losseDelen([{ data: { items: [d, dt] } }]); return [f(d).length, f(dt).length].join(); };
  assert(punten() === '1,1', 'zonder oude opties: één punt');
  P.options = [{ id: 'a', kind: 'remove', ref: d.delen[2].guid }]; assert(punten() === '3,1' && P.options[0].ref === d.delen[2].guid, 'optie op één wcd van de twee: dan blijven het losse punten en houdt de optie zijn punt');
  P.options = [{ id: 'a', kind: 'move', ref: 'data1' }]; assert(punten() === '1,1' && P.options[0].ref === 'data0', 'optie op de jack geldt voor de hele data-aansluiting');
  const o = { ...d, uid: d.guid, y: -d.y, h: 1200 }, t = G.storeys[0];
  P.options = [{ id: 'b', kind: 'remove', ref: d.guid, x: 1000, y: -500, h: 1160, hStd: 1160 }, { id: 'c', kind: 'move', ref: d.guid, x: 3000, y: -500, h: 1050, hStd: 1160 }, { id: 'd', kind: 'move', ref: d.guid, x: 3000, y: -500, h: 1160, hStd: 1200 }];
  app.optiesNaarMidden(o, t); const [b, c, e] = P.options;
  assert(b.x === 1077.5 && b.h === 1200 && b.hStd === 1200, 'optie op het raam verhuist van het invoegpunt naar het midden van de wcd\'s');
  assert(c.x === 3000 && c.h === 1050 && c.hStd === 1200 && e.h === 1160, 'een gekozen plek of hoogte blijft staan');

  /* export: een onderdeel komt vanuit het raam weer precies op zijn eigen plek en in zijn eigen stand */
  const keer = (R, v) => [0, 1, 2].map((k) => R[3 * k] * v[0] + R[3 * k + 1] * v[1] + R[3 * k + 2] * v[2]), F = { R: [0, -1, 0, 1, 0, 0, 0, 0, 1], x: 21535, y: -43705, z: 1200 }, W = { R: [0, 0, -1, -1, 0, 0, 0, 1, 0], x: 21535, y: 43740, z: 1200 };
  const q = app.deelStelsel(F, W), fout = [[0, 0, 0], [30, 0, 0], [0, 20, 5], [7, -8, 9]].map((v) => { const lok = [0, 1, 2].map((k) => q.o[k] + q.x[k] * v[0] + q.y[k] * v[1] + q.z[k] * v[2]), a = keer(F.R, lok), w = keer(W.R, v); return Math.hypot(a[0] + F.x - w[0] - W.x, a[1] - F.y - w[1] - W.y, a[2] + F.z - w[2] - W.z); });
  assert(Math.max(...fout) < 1e-9, 'onderdeel in de export op zijn eigen plek en in zijn eigen stand');
})().catch((e) => { console.error('FAIL', e); process.exitCode = 1; });
