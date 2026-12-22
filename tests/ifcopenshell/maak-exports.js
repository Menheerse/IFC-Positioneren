// Maakt met de echte exportcode van de apps een reeks IFC-bestanden, die controle.py daarna met IfcOpenShell beoordeelt.
// Gebruik: node tests/ifcopenshell/maak-exports.js <map>. Alleen verzonnen modellen, geen projectgegevens.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..', '..');
const IFC = require('../../src/core.js');
const C = require('../../plugins/ifc2x3/convert.js');
const schemas = require('../../plugins/ifc2x3/ifc-schemas.json');
const toets = require('../../plugins/toets/engine.js'), toetsSchemas = require('../../plugins/toets/schemas.json');
const uit = process.argv[2];
if (!uit) { console.error('Gebruik: node tests/ifcopenshell/maak-exports.js <map>'); process.exit(1); }
fs.mkdirSync(uit, { recursive: true });

// lijst: per bestand het verwachte schema en (delen) uit welke bron met welke verplaatsing de objecten komen.
// Regels die de bron zelf al overtreedt, telt controle.py niet als fout van de export.
const lijst = [];
const schrijf = (bestand, data, extra = {}) => {
  const delen = (Array.isArray(data) ? data : [data]).map(p => Buffer.from(p) /* tekst: UTF-8, net als in de zip van de app */);
  fs.writeFileSync(path.join(uit, bestand), Buffer.concat(delen));
  lijst.push({ bestand, ...extra });
};
const laad = (bytes, naam) => { const m = IFC.load(bytes, naam); const j = IFC.geometry(m); while (!j.step(1e9)); return m; };

/* ---------- IFC Positioneren en de omzetter ---------- */
function kern() {
  const demo = { klant: IFC.demo('klant'), trap: IFC.demo('trap') };
  for (const k of Object.keys(demo)) schrijf(`bron-${k}.ifc`, demo[k], { schema: 'IFC4', bron: true });
  const K = laad(demo.klant, 'klant.ifc'), T = laad(demo.trap, 'trap.ifc');
  const a = Math.PI / 6, c = Math.cos(a), s = Math.sin(a), draai = [c, s, 0, -s, c, 0, 0, 0, 1, 21600, 5400, 300], schuif = [1, 0, 0, 0, 1, 0, 0, 0, 1, 3000, 9000, 500];

  schrijf('positioneren-los.ifc', IFC.exportSingle(T, draai), { schema: 'IFC4', delen: [{ bron: 'bron-trap.ifc', T: draai }] });
  schrijf('positioneren-samen.ifc', IFC.merge(K, null, [{ m: T, T: draai, salt: 1, name: 'trap 1' }, { m: T, T: schuif, salt: 2, name: 'trap 2' }]),
    { schema: 'IFC4', delen: [{ bron: 'bron-klant.ifc' }, { bron: 'bron-trap.ifc', T: draai }, { bron: 'bron-trap.ifc', T: schuif }] });
  const kolommen = K.prodIds.filter((p, i) => K.prodType[i] === 'IFCCOLUMN');
  schrijf('positioneren-uitsnede.ifc', IFC.filter(K, kolommen, { gridClip: { poly: [[5000, -1000], [16000, -1000], [16000, 6000], [5000, 6000]] } }).bytes, { schema: 'IFC4', bronnen: ['bron-klant.ifc'], producten: K.prodIds.length - kolommen.length });
  schrijf('toets-kleuren.ifc', IFC.colourExport(K, kolommen.map(p => [p, [0], 'reden']), [{ label: 'test', st: 'fail', rgb: [1, 0, 0] }]), { schema: 'IFC4', delen: [{ bron: 'bron-klant.ifc' }] });

  const latin = b => Buffer.from(b).toString('latin1');
  const zet = k => Buffer.from(C.createConverter(schemas).convert(latin(demo[k]), { fileName: k + '.ifc' }).ifc, 'latin1');
  const om = { klant: zet('klant'), trap: zet('trap') };
  for (const k of Object.keys(om)) schrijf(`omzetter-${k}.ifc`, om[k], { schema: 'IFC2X3', delen: [{ bron: `bron-${k}.ifc` }] });
  schrijf('omzetter-samen.ifc', IFC.merge(laad(new Uint8Array(om.klant), 'k.ifc'), null, [{ m: laad(new Uint8Array(om.trap), 't.ifc'), T: draai, salt: 1, name: 'trap' }]),
    { schema: 'IFC2X3', delen: [{ bron: 'bron-klant.ifc' }, { bron: 'bron-trap.ifc', T: draai }] });
}

/* ---------- plugin IFC-toets en verkleiner ---------- */
function verkleinen() {
  const klein = (b, opt) => { const r = toets.run(new Uint8Array(b), toetsSchemas, opt, () => {}); if (!r.out) throw new Error('verkleinen gaf geen bestand'); return Buffer.from(r.out); };
  for (const k of ['klant', 'trap']) {
    schrijf(`verkleind-${k}.ifc`, klein(IFC.demo(k), {}), { schema: 'IFC4', delen: [{ bron: `bron-${k}.ifc` }] });
    schrijf(`verkleind-afgerond-${k}.ifc`, klein(IFC.demo(k), { round: true }), { schema: 'IFC4', delen: [{ bron: `bron-${k}.ifc` }] });
  }
}

/* ---------- Kopersopties elektra ---------- */
// app.js draait hier zonder browser: het scherm is een lege huls die alles accepteert
function kopersApp() {
  const huls = () => {
    const f = function () {};
    const p = new Proxy(f, {
      get(t, k) {
        if (k === Symbol.toPrimitive) return () => '';
        if (k === Symbol.iterator) return function* () {};
        if (k === 'then') return undefined;
        if (k === 'length') return 0;
        return k !== 'name' && k in t ? t[k] : p;
      },
      set(t, k, v) { t[k] = v; return true; }, apply: () => p, construct: () => p,
    });
    return p;
  };
  const ctx = { console, setTimeout, clearTimeout, TextDecoder, TextEncoder, performance, document: huls(), navigator: {}, location: { hash: '', search: '' }, localStorage: huls(),
    ResizeObserver: huls(), Blob: huls(), URL: huls(), Image: huls(), Worker: huls(), matchMedia: huls(), getComputedStyle: huls(), requestAnimationFrame() {}, addEventListener() {} };
  ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
  const html = fs.readFileSync(path.join(root, 'apps/kopersopties/app.html'), 'utf8');
  const scripts = new Set([...html.matchAll(/\/\*__FILE:([A-Za-z0-9_./-]+)__\*\//g)].map(m => m[1]).filter(f => !f.includes('/vendor/')));
  for (const f of scripts) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  return ctx.window;
}

async function kopersopties() {
  const { lezer, eModel } = require('../../apps/kopersopties/tests/_hulp.js');
  const w = kopersApp(), ko = w.__ko;
  const bestand = (naam, bytes) => ({ name: naam, size: bytes.length, text: async () => Buffer.from(bytes).toString('utf8'), arrayBuffer: async () => new Uint8Array(bytes).buffer });

  // E-model: een punt zonder vorm en een enkele wcd met een eigen vorm
  const txt = eModel([{ name: 'WCD dubbel', x: 1000, y: 60, z: 300 }]).replace('ENDSEC;\nEND-ISO', [
    `#9000=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#2,$);`, `#9001=IFCCARTESIANPOINT((0.,0.));`, `#9002=IFCAXIS2PLACEMENT2D(#9001,$);`,
    `#9003=IFCRECTANGLEPROFILEDEF(.AREA.,$,#9002,71.,50.);`, `#9004=IFCDIRECTION((0.,0.,1.));`, `#9005=IFCEXTRUDEDAREASOLID(#9003,#2,#9004,70.);`,
    `#9006=IFCSHAPEREPRESENTATION(#9000,'Body','SweptSolid',(#9005));`, `#9011=IFCPRODUCTDEFINITIONSHAPE($,$,(#9006));`,
    `#9020=IFCCARTESIANPOINT((2000.,60.,300.));`, `#9021=IFCAXIS2PLACEMENT3D(#9020,$,$);`, `#9022=IFCLOCALPLACEMENT(#11,#9021);`,
    `#9023=IFCFLOWTERMINAL('0vorm00000000000000001',$,'WCD enkel met vorm',$,$,#9022,#9011,$);`,
    `#9024=IFCRELCONTAINEDINSPATIALSTRUCTURE('0ct00000000000000000009',$,$,$,(#9023),#12);`].join('\n') + '\nENDSEC;\nEND-ISO');
  const E = await lezer()(txt, 'E-installatie.ifc'); // los van app.js, zoals in de Web Worker van de app
  // bouwkundig model, zoals de lezer het teruggeeft: een wand met een deur en een kamer van bouwnummer 7
  const vak = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], laag = { z0: 2700, z1: 5300 };
  const deur = { z0: 2700, z1: 5000, t: 'd', poly: [[3000, 0], ...Array.from({ length: 10 }, (_, i) => [3000 + 900 * Math.cos(i * Math.PI / 18), 900 * Math.sin(i * Math.PI / 18)])] };
  const B = { ...E, items: [], geo: {}, name: 'bouwkundig.ifc', dalux: [], walls: [{ poly: vak(0, -50, 6000, 50), ...laag, name: 'Metalstud 100' }],
    openings: [{ poly: vak(3000, -50, 3900, 50), z0: 2700, z1: 5000 }], doors: [{ ...deur, name: 'Binnendeur draai:501' }], spaces: [{ poly: vak(0, 50, 6000, 4000), ...laag, bnr: '7', name: 'Woonkamer' }] };
  ko.M.push({ id: 1, name: 'E-installatie.ifc', show: true, items: true, data: E }, { id: 2, name: 'bouwkundig.ifc', show: true, items: false, data: B });
  ko.rebuild();
  const st = ko.G.storeys[0].key, punten = [...ko.G.items.values()], metVorm = punten.find(i => i.rep != null), zonder = punten.find(i => i.rep == null), dk = ko.G.by[st].doors[0].key;
  if (!metVorm || !zonder || !Number.isFinite(metVorm.x + zonder.h)) throw new Error('testmodel: elektrapunten niet goed gelezen');
  ko.P.project = "Test 'ë' model";

  // van elke soort optie minstens één
  let n = 0; const o = (kind, x) => ({ id: 'opt' + ++n, role: kind, kind, st, bnr: '7', room: 'Woonkamer', desc: 'Test ' + kind, d: '2026-01-01', ...x });
  const plek = (it, x) => ({ ref: it.uid, x: it.x, y: it.y, dx: it.dx, dy: it.dy, h: it.h, ...x });
  const basis = (soort) => [
    o('add', { sym: 'wcd-1', x: 500, y: -50, dx: 0, dy: -1, h: 300, ag: true, bw: true, note: "let op: 'ë'" }),
    o('add', { sym: 'wcd-s', x: 4500, y: -50, dx: 0, dy: -1, h: 300, sw: { x: 4800, y: -50, dx: 0, dy: -1, h: 1050 } }),
    o('move', plek(metVorm, { sym: metVorm.kind, x: metVorm.x + 700 })), o('move', plek(zonder, { sym: zonder.kind, h: 1050 })),
    o('change', plek(metVorm, { sym: 'wcd-2' })), o('remove', plek(zonder, { sym: zonder.kind })),
    o('wall', { x1: 2000, y1: -50, x2: 2000, y2: -2500, t: 100, mat: 'metalstud-100', hw: 2600, plaf: true }),
    o('demo', { x1: 200, y1: 0, x2: 1200, y2: 0, nx: 0, ny: 1, o1: -50, o2: 50, wname: 'Metalstud 100', mat: 'metalstud' }),
    o('vlak', { poly: vak(500, -2000, 1500, -1000), offerte: '123' }),
    o('achterhout', { face: { ax: 0, ay: -50, bx: 6000, by: -50, nx: 0, ny: -1 }, u: 1000, w: 600, z: 1200, h: 400 }),
    o('door', { ref: dk, x: 3450, y: 0, fh: true, fs: false, mv: true }), o('doorrm', { ref: dk, x: 3450, y: 0, w: 900 }), o('doorfill', { ref: dk, x: 3450, y: 0, mat: 'metalstud-100' }),
    o('group', { x: 500, y: -500, sub: soort })];
  const export_ = (bestand, opties, boxes) => {
    ko.P.options = opties; const r = ko.buildIfc(opties, bestand, boxes);
    if (r.count !== opties.filter(q => q.kind !== 'group').length) throw new Error(`${bestand}: ${r.count} opties geëxporteerd van ${opties.length}`);
    schrijf(bestand, r.text, { schema: 'IFC2X3' });
  };
  const opties = basis(); opties[1].parent = opties[opties.length - 1].id; // moeder-kind: groep met een wcd erin
  export_('kopersopties-alle-soorten.ifc', opties, [{ st, bnr: '7', poly: vak(0, -4000, 6000, 50), z0: 2700, z1: 5300, src: 'test' }]);

  // alle symbolen als nieuw punt: eerst met de ingebouwde vormen, dan met de meegeleverde bibliotheek
  const keys = JSON.parse(fs.readFileSync(path.join(root, 'apps/kopersopties/app.js'), 'utf8').match(/const SYMDATA = (\{.*?\});\n/s)[1]).keys;
  const alle = () => keys.map((sym, i) => o('add', { sym, x: 300 + i * 400, y: -50, dx: 0, dy: -1, h: 300 }));
  export_('kopersopties-alle-symbolen.ifc', alle(), []);
  await ko.loadLib([bestand('elektra_bibliotheek.ifc', fs.readFileSync(path.join(root, 'apps/kopersopties/bibliotheek/elektra_bibliotheek.ifc')))]);
  if (!ko.LIBS.length) throw new Error('bibliotheek niet geladen');
  export_('kopersopties-bibliotheek.ifc', alle(), []);
}

(async () => {
  kern();
  verkleinen();
  await kopersopties();
  fs.copyFileSync(path.join(root, 'apps/kopersopties/bibliotheek/elektra_bibliotheek.ifc'), path.join(uit, 'elektra_bibliotheek.ifc'));
  lijst.push({ bestand: 'elektra_bibliotheek.ifc', schema: 'IFC2X3' });
  fs.writeFileSync(path.join(uit, 'lijst.json'), JSON.stringify(lijst, null, 1));
  console.log(`${lijst.length} bestanden gemaakt`);
  process.exit(0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
