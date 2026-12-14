// Kopersopties: de IFC-lezer herkent elektrapunten en leest bouwlagen en wanden.
// Deze test legt het huidige gedrag vast, zodat het gelijk blijft als de lezer later (stap 7) de kern gaat gebruiken.
const IFC = require('../../../src/core.js');
const { lezer, eModel, assert } = require('./_hulp');

(async () => {
  const parse = lezer();
  const pts = [
    ['Wandcontactdoos 2-voudig', 'wcd-2'], ['WCD tweevoudig', 'wcd-2'], ['WCD dubbel boven elkaar', 'wcd-2v'], ['WCD drievoudig', 'wcd-3'],
    ['WCD enkel', 'wcd-1'], ['Stopcontact spatwaterdicht', 'wcd-1-sw'], ['WCD 2-voudig spatwaterdicht', 'wcd-2-sw'], ['WCD perilex', 'perilex'],
    ['Schakelaar enkelpolig', 'sch-1'], ['Wisselschakelaar', 'sch-2'], ['Rookmelder', 'rm'], ['Plafondlichtpunt', 'lp-plafond'],
    ['Wandlichtpunt', 'lp-wand'], ['Ruimtethermostaat', 'th'], ['Data-aansluiting cat6', 'data'], ['Wipper', null],
  ];
  const M = await parse(eModel(pts.map(([name], i) => ({ name, x: 1000 + i * 500, y: 0, z: 300 }))), 'e.ifc');
  assert(M.schema === 'IFC2X3' && M.storeys.length === 1 && M.storeys[0].elev === 2700, 'E-model: één bouwlaag op +2700 mm');
  const byName = new Map(M.items.map(it => [it.name, it]));
  for (const [name, kind] of pts) {
    const it = byName.get(name);
    assert(kind ? it && it.kind === kind : !it, `"${name}" → ${kind || 'genegeerd'}${it && it.kind !== kind ? ' (kreeg ' + it.kind + ')' : ''}`);
  }
  const w = byName.get('WCD enkel');
  assert(w && w.x === 3000 && w.y === 0 && w.z === 3000 && w.storey === M.storeys[0].id, 'positie in mm, hoogte = bouwlaag + 300 mm');

  // IFC4: IfcOutlet telt als wcd
  const M4 = await parse(eModel([{ name: 'Socket outlet', type: 'IFCOUTLET', x: 0, y: 0, z: 300 }], 'IFC4'), 'e4.ifc');
  assert(M4.items.length === 1 && M4.items[0].kind === 'wcd-1', 'IFC4: IfcOutlet "Socket outlet" → wcd-1');

  // bouwkundig voorbeeldmodel uit de kern: zelfde aantal bouwlagen, en wanden gevonden
  const bytes = IFC.demo('klant'); let t = ''; for (let i = 0; i < bytes.length; i += 32768) t += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  const B = await parse(t, 'klant.ifc');
  const kStoreys = (t.match(/=\s*IFCBUILDINGSTOREY\s*\(/g) || []).length;
  assert(B.schema === 'IFC4' && B.storeys.length > 0, `voorbeeldmodel klant: ${B.storeys.length} bouwlaag/bouwlagen`);
  assert(B.storeys.length === kStoreys, `alle ${kStoreys} IfcBuildingStorey-regels uit het bestand als bouwlaag`);
  assert(B.walls.length > 0, `voorbeeldmodel klant: ${B.walls.length} wanden`);
})().catch(e => { console.error('FAIL', e); process.exitCode = 1; });
