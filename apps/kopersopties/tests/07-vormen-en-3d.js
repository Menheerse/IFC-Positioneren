// Kopersopties: vormen voor de 3D-weergave (bibliotheek met kleuren, gaten in profielen), de echte hoogte van een elektrapunt
// en het lezen van de eigenschappen van één element.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { eModel, assert } = require('./_hulp');
const root = path.join(__dirname, '..');
const ctx = { window: {}, self: { postMessage() {} }, console, setTimeout, TextDecoder, TextEncoder };
vm.createContext(ctx);
const html = fs.readFileSync(path.join(root, 'app.html'), 'utf8'), js = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const voor = html.slice(0, html.indexOf('/*__FILE:apps/kopersopties/ifc-lezer.js__*/'));
for (const m of voor.matchAll(/\/\*__FILE:([A-Za-z0-9_./-]+)__\*\//g)) vm.runInContext(fs.readFileSync(path.join(root, '..', '..', m[1]), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'ifc-lezer.js'), 'utf8') + '\n;globalThis.__f = { ear2, metGaten, opp2, vlakTri, prismaTri };', ctx);
const { ear2, metGaten, opp2, vlakTri } = ctx.__f;
const bestand = (t, name) => { const b = typeof t === 'string' ? new TextEncoder().encode(t) : new Uint8Array(t); return { name, arrayBuffer: async () => b.slice().buffer, slice: (a, z) => ({ text: async () => new TextDecoder().decode(b.slice(a, z)) }) }; };
const opp = (P, t) => { let a = 0; for (let i = 0; i < t.length; i += 3) { const [p, q, r] = [P[t[i]], P[t[i + 1]], P[t[i + 2]]]; a += Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2; } return a; };
const cirkel = (x, y, r, n) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(2 * Math.PI * i / n), y + r * Math.sin(2 * Math.PI * i / n)]);
const zbereik = (tri) => { let a = Infinity, b = -Infinity; for (let i = 2; i < tri.length; i += 3) { a = Math.min(a, tri[i]); b = Math.max(b, tri[i]); } return [a, b]; };

(async () => {
  // vlakken vullen: inspringend, met één en met meer gaten
  const L = [[0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]];
  assert(Math.abs(opp(L, ear2(L)) - 6400) < 1e-6, 'L-vorm: driehoeken vullen precies het vlak');
  const vier = [[0, 0], [300, 0], [300, 100], [0, 100]], gaten = [cirkel(50, 50, 20, 32), cirkel(150, 50, 20, 32), cirkel(250, 50, 20, 32)];
  const Q = metGaten(vier, gaten), moet = 30000 - gaten.reduce((s, g) => s + Math.abs(opp2(g)), 0);
  assert(Math.abs(opp(Q, ear2(Q)) - moet) < 1e-6, 'plaat met drie ronde gaten: gaten blijven open');
  const m = []; vlakTri([[[0, 0, 5], [100, 0, 5], [100, 100, 5], [0, 100, 5]], [[25, 25, 5], [75, 25, 5], [75, 75, 5], [25, 75, 5]]], m);
  assert(m.length / 9 >= 8 && m.every((v, i) => i % 3 !== 2 || v === 5), 'vlak van een brep met een gat: gevuld rond het gat, in hetzelfde vlak');

  // bibliotheek: elk symbool heeft driehoeken met kleur; de wcd heeft randaarde
  const lib = await ctx.window.__ifcLib(bestand(fs.readFileSync(path.join(root, 'bibliotheek', 'elektra_bibliotheek.ifc')), 'elektra_bibliotheek.ifc'));
  const V = ctx.window.__ifcVorm(lib);
  const leeg = lib.items.filter((i) => { const d = V.get(i.rep); return !d || !d.length || d.some((p) => !p.tri.length || !p.kleur || p.tri.some((v) => !Number.isFinite(v))); });
  assert(!leeg.length, `alle ${lib.items.length} objecten hebben een vorm met kleuren voor 3D${leeg.length ? ' (mist: ' + leeg.map((i) => i.name).join(', ') + ')' : ''}`);
  const wcd = V.get(lib.items.find((i) => i.keys.includes('wcd-1')).rep), clips = wcd.filter((p) => p.naam === 'metaal').map((p) => zbereik(p.tri)).sort((a, b) => a[0] - b[0]);
  assert(clips.length === 2 && clips[0][1] < 0 && clips[1][0] > 0, 'enkele wcd: twee aardcontacten, onder en boven (randaarde)');
  assert(wcd.filter((p) => p.naam === 'donker').length === 2, 'enkele wcd: twee contactgaten');
  const dub = V.get(lib.items.find((i) => i.keys.includes('wcd-2')).rep);
  assert(dub.filter((p) => p.naam === 'metaal').length === 4, 'dubbele wcd: twee keer randaarde');

  // hoogte uit de vorm: invoegpunt op de vloer, schakelaar op 1050 mm
  const vorm = ["#9000=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#2,$);", '#9001=IFCCARTESIANPOINT((0.,0.));', '#9002=IFCAXIS2PLACEMENT2D(#9001,$);', '#9003=IFCRECTANGLEPROFILEDEF(.AREA.,$,#9002,80.,20.);',
    '#9004=IFCDIRECTION((0.,0.,1.));', '#9030=IFCCARTESIANPOINT((0.,0.,1010.));', '#9031=IFCAXIS2PLACEMENT3D(#9030,$,$);', '#9005=IFCEXTRUDEDAREASOLID(#9003,#9031,#9004,80.);',
    "#9006=IFCSHAPEREPRESENTATION(#9000,'Body','SweptSolid',(#9005));", '#9007=IFCREPRESENTATIONMAP(#2,#9006);', '#9008=IFCCARTESIANTRANSFORMATIONOPERATOR3D($,$,#1,1.,$);', '#9009=IFCMAPPEDITEM(#9007,#9008);',
    "#9010=IFCSHAPEREPRESENTATION(#9000,'Body','MappedRepresentation',(#9009));", '#9011=IFCPRODUCTDEFINITIONSHAPE($,$,(#9010));', '#9020=IFCCARTESIANPOINT((2000.,500.,0.));', '#9021=IFCAXIS2PLACEMENT3D(#9020,$,$);', '#9022=IFCLOCALPLACEMENT(#11,#9021);',
    "#9023=IFCFLOWCONTROLLER('0sch00000000000000001',$,'Schakelaar enkelpolig',$,'Type A',#9022,#9011,'4711');", "#9024=IFCRELCONTAINEDINSPATIALSTRUCTURE('0ct00000000000000000009',$,$,$,(#9023),#12);",
    "#9040=IFCPROPERTYSINGLEVALUE('Groepnummer',$,IFCLABEL('K3'),$);", "#9041=IFCPROPERTYSINGLEVALUE('Brandwerend',$,IFCBOOLEAN(.F.),$);", "#9042=IFCPROPERTYSET('0ps00000000000000000001',$,'Elektra',$,(#9040,#9041));", "#9043=IFCRELDEFINESBYPROPERTIES('0rp00000000000000000001',$,$,$,(#9023),#9042);",
    "#9044=IFCPROPERTYSINGLEVALUE('Fabrikant',$,IFCLABEL('merkloos'),$);", "#9045=IFCPROPERTYSET('0ps00000000000000000002',$,'Product',$,(#9044));", "#9046=IFCFLOWCONTROLLERTYPE('0ty00000000000000000001',$,'Schakelaar type A',$,$,(#9045),$,$,$);", "#9047=IFCRELDEFINESBYTYPE('0rt00000000000000000001',$,$,$,(#9023),#9046);"];
  const txt = eModel([{ name: 'WCD enkel', x: 0, y: 0, z: 300 }]).replace('ENDSEC;\nEND-ISO', vorm.join('\n') + '\nENDSEC;\nEND-ISO');
  const f = bestand(txt, 'h.ifc'), M = await ctx.window.__ifcParse(f, 1, () => {}), s = M.items.find((i) => i.name === 'Schakelaar enkelpolig');
  assert(s && s.z === 2700 && s.gz === 2700 + 1050 && s.gh === 80, 'schakelaar ingevoegd op de vloer: hart van de vorm op 1050 mm boven de bouwlaag');
  assert(M.items.find((i) => i.name === 'WCD enkel').gz === undefined, 'elektrapunt zonder vorm: hoogte van het invoegpunt');
  assert(/Math\.abs\(it\.gz - it\.z\) > 100 \? it\.gz : it\.z/.test(js), 'de tool gebruikt het hart van de vorm als het invoegpunt daar niet ligt');

  // eigenschappen van één element
  const e = await ctx.window.__ifcEig({ file: f, S: M.off.S, E: M.off.E, ps: M.ps, ty: M.ty }, s.id);
  assert(e && e.klasse === 'IFCFLOWCONTROLLER' && e.type === 'Schakelaar type A' && e.tag === '4711', 'eigenschappen: klasse, type en tag');
  const set = (n) => (e.sets.find((q) => q.naam === n) || { rows: [] });
  assert(JSON.stringify(set('Elektra').rows) === '[["Groepnummer","K3"],["Brandwerend",false]]' && !set('Elektra').type, 'eigenschappenset van het element');
  assert(JSON.stringify(set('Product').rows) === '[["Fabrikant","merkloos"]]' && set('Product').type, 'eigenschappenset van het type, als zodanig herkenbaar');

  // 3D: het beeld blijft staan als je iets aan- of uitvinkt; alleen bij Passend wordt het midden opnieuw bepaald
  const bouw = js.slice(js.indexOf('function v3Build(fit)'), js.indexOf('function v3Cam()'));
  assert((bouw.match(/V3\.tx/g) || []).length === 1 && /if \(!S\.empty && \(fit \|\| !V3\.fitted\)\) \{[^\n]*V3\.tx = V3\.ty = V3\.tz = 0/.test(bouw), '3D: verschuiving wordt alleen bij Passend teruggezet');
  // nieuwe soorten en inklappen
  assert(/\['wand', 'Wand plaatsen/.test(js) && /\['wandweg', 'Wand \(deels\) verwijderen/.test(js), 'Nieuwe optie: wand plaatsen en wand (deels) verwijderen');
  assert(['palette', 'palette-b'].every((k) => html.includes(`data-vouw="${k}" aria-expanded="true"`)), 'Elektra en Bouwkundig zijn in te klappen');
  const vak = vm.runInNewContext(js.match(/function raamVak\(sym\) \{.*\}/)[0] + ';raamVak');
  assert(vak('wcd-2') === 2 && vak('wcd-1') === 1 && vak('sch-2') === 1 && vak('wcd-3') === 3, 'afdekraam: een dubbele wcd neemt twee vakken in, een serieschakelaar één');
})().catch((e) => { console.error('FAIL', e); process.exitCode = 1; });
