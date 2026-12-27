// Kopersopties: de IFC-lezer herkent elektrapunten en leest bouwlagen en wanden.
// Deze test legt het huidige gedrag vast, zodat het gelijk blijft als de lezer later (stap 7) de kern gaat gebruiken.
const IFC = require('../../../src/core.js');
const { lezer, eModel, assert } = require('./_hulp');

(async () => {
  const parse = lezer();
  const pts = [
    ['Wandcontactdoos 2-voudig', 'wcd-2'], ['WCD tweevoudig', 'wcd-2'], ['WCD dubbel boven elkaar', 'wcd-2v'], ['WCD drievoudig', 'wcd-3'],
    ['WCD enkel', 'wcd-1'], ['Stopcontact spatwaterdicht', 'wcd-1-sw'], ['WCD 2-voudig spatwaterdicht', 'wcd-2-sw'], ['WCD perilex', 'perilex'], ['Perilex wcd 2x230V', 'perilex'], ['Perilex 400V', 'kook3f'], ['Perilex 3-fase', 'kook3f'], ['CEE-form 400V 16A', 'cee'], ['CEE form 400V waterdicht IP44', 'cee-sw'],
    ['Schakelaar enkelpolig', 'sch-1'], ['Wisselschakelaar', 'sch-2'], ['Rookmelder', 'rm'], ['Plafondlichtpunt', 'lp-plafond'],
    ['Wandlichtpunt', 'lp-wand'], ['Ruimtethermostaat', 'th'], ['Data-aansluiting cat6', 'data'], ['E_Connection Point_1P-N-PE_X:Default', 'ap'], ['E_Connection Point_3P-N-PE_X:Default', 'ap3'], ['E_Connection Point_Not Wired_X:Default', 'll'], ['E_Detector_Flue Gas_X:Default', 'rm'], ['E_Bell_X:Default', 'gong'], ['E_Central Earth Point_X:Default', 'aard'], ['E_Push-button_Wall_X:Default', 'bel'], ['57_rond ventiel:125 wit toevoer', 'mv-in'], ['57_rond ventiel:125 wit afvoer', 'mv-out'], ['E_Connection_Point_Lighting_Centralbox_C100', 'lp-plafond'], ['Connection Point_Lighting', 'lp-plafond'], ['E_Connection_Point_Data', 'data'], ['E_Connection_Point_Centralbox_C80', null], ['Wipper', null],
    ['E_Connection Point_Wired_X:Data', 'data'], ['E_Connection Point_Wired_X:CAI', 'cai'], ['E_Connection Point_Wired_X:th', 'th'], ['E_Connection Point_Not Wired_X:mk', 'll'], ['E_Connection Point_Not Wired_X:WD', 'll'], ['E_Connection Point_Not Wired_X:Zonw', 'zonw'],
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

  // bouwnummer binnen de verdieping: het hele nummer komt uit het ruimtenummer
  { const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'ifc-lezer.js'), 'utf8'), vol = new Function(src.match(/function bnrVolledig[\s\S]*?\n}\n/)[0] + ';return bnrVolledig;')();
    const R = (rnr, bnr, name) => ({ rnr, nr: '', bnr, name }), na = (l) => { vol(l); return l.map((x) => x.bnr).join(' '); };
    assert(na([R('5.04.06', '04', 'woonkamer/keuken'), R('5.04.09', '04', 'badkamer'), R('6.04.06', '04', 'woonkamer/keuken'), R('Parking', '', 'berging')]) === '5.04 5.04 6.04 ', 'kort bouwnummer op meer verdiepingen: 5.04.06 wordt 5.04');
    assert(na([R('5.04.06', '04', 'woonkamer'), R('6.04.06', '04', 'woonkamer'), { ...R('', '04', 'GO van een woonfunctie'), gbo: true }]) === '5.04 6.04 5.04', 'een woningcontour krijgt het volledige nummer van zijn bouwlaag');
    assert(na([R('0.04.01', '04', 'woonkamer'), R('1.04.02', '04', 'slaapkamer')]) === '04 04', 'maisonnette met één woonkamer houdt het nummer uit het model');
    assert(na([R('5.04.06', '5.04', 'woonkamer'), R('6.04.06', '6.04', 'woonkamer')]) === '5.04 6.04', 'een volledig nummer verandert niet'); }

  // schakelletter: verschillende namen voor de eigenschap
  for (const nm of ['schakelcode', 'SWITCHCODE', 'Switch Code', 'Switch ID']) {
    const t = eModel([{ name: 'Plafondlichtpunt', x: 0, y: 0, z: 2600 }]), el = +t.match(/#(\d+)=IFCFLOWTERMINAL\(/)[1];
    const K = await parse(t.replace('ENDSEC;\nEND-ISO', `#9001=IFCPROPERTYSINGLEVALUE('${nm}',$,IFCTEXT('d'),$);\n#9002=IFCPROPERTYSET('0ps0000000000000000001',$,'Electrical',$,(#9001));\n#9003=IFCRELDEFINESBYPROPERTIES('0rp0000000000000000001',$,$,$,(#${el}),#9002);\nENDSEC;\nEND-ISO`), 'k.ifc');
    assert(K.items[0].code === 'd', `schakelletter uit de eigenschap ${nm}`);
  }

  // IFC4: eigen klassen voor armaturen, centraaldozen en ventielen
  const M5 = await parse(eModel([{ name: 'Centraaldoos lichtpunt', type: 'IFCJUNCTIONBOX', x: 0, y: 0, z: 2600 }, { name: 'Plafondarmatuur', type: 'IFCLIGHTFIXTURE', x: 1000, y: 0, z: 2600 }, { name: 'Afvoerventiel badkamer', type: 'IFCAIRTERMINAL', x: 2000, y: 0, z: 2600 }, { name: 'Aardlekschakelaar', type: 'IFCPROTECTIVEDEVICE', x: 3000, y: 0, z: 1500 }], 'IFC4'), 'e4.ifc');
  assert(M5.items.map((i) => i.kind).join(' ') === 'lp-plafond lp-plafond mv-out', 'IFC4: centraaldoos, armatuur en ventiel herkend; een aardlekschakelaar in de meterkast telt niet als lichtschakelaar');

  // draairichting in een gevelkozijn: het plattegrondsymbool (FootPrint) van een aanduiding zonder 3D-vorm
  const ifcR = eModel([{ name: 'WCD enkel', x: 0, y: 0, z: 300 }]).replace('ENDSEC;\nEND-ISO', [
    "#9001=IFCCARTESIANPOINT((0.,0.));", "#9002=IFCCARTESIANPOINT((1000.,0.));", "#9003=IFCPOLYLINE((#9001,#9002));",
    "#9004=IFCCARTESIANPOINT((0.,0.));", "#9005=IFCAXIS2PLACEMENT2D(#9004,$);", "#9006=IFCCIRCLE(#9005,1000.);",
    "#9007=IFCTRIMMEDCURVE(#9006,(IFCPARAMETERVALUE(0.)),(IFCPARAMETERVALUE(1.5707963267949)),.T.,.PARAMETER.);",
    "#9008=IFCGEOMETRICSET((#9003,#9007));", "#9009=IFCSHAPEREPRESENTATION($,'FootPrint','GeometricSet',(#9008));",
    "#9010=IFCCARTESIANPOINT((0.,0.,0.));", "#9011=IFCAXIS2PLACEMENT3D(#9010,$,$);", "#9012=IFCREPRESENTATIONMAP(#9011,#9009);",
    "#9013=IFCCARTESIANPOINT((0.,0.,0.));", "#9014=IFCCARTESIANTRANSFORMATIONOPERATOR3D($,$,#9013,1.,$);", "#9015=IFCMAPPEDITEM(#9012,#9014);",
    "#9016=IFCSHAPEREPRESENTATION($,'FootPrint','MappedRepresentation',(#9015));", "#9017=IFCPRODUCTDEFINITIONSHAPE($,$,(#9016));",
    "#9018=IFCCARTESIANPOINT((5000.,2000.,900.));", "#9019=IFCAXIS2PLACEMENT3D(#9018,$,$);", "#9020=IFCLOCALPLACEMENT($,#9019);",
    "#9021=IFCWINDOW('0win0000000000000000001',$,'31_WI_draairichting:BI links draai-kiep:1',$,$,#9020,#9017,$,$,$);",
    'ENDSEC;\nEND-ISO'].join('\n'));
  const MR = await parse(ifcR, 'r.ifc'), sw = MR.swings || [];
  assert(sw.length === 1 && sw[0].t === 'w' && sw[0].z === 900, 'draairichting-aanduiding van een raam: één plattegrondsymbool, op +900 mm');
  assert(sw[0] && sw[0].lines.length === 2 && sw[0].lines[0][0][0] === 5000 && sw[0].lines[0][1][0] === 6000 && sw[0].lines[0][0][1] === 2000, 'blad van 1000 mm, op de plek van het raam');
  const arc = sw[0] && sw[0].lines[1], end = arc && arc[arc.length - 1];
  assert(arc && arc.length > 4 && Math.abs(arc[0][0] - 6000) <= 1 && Math.abs(end[0] - 5000) <= 1 && Math.abs(end[1] - 3000) <= 1, 'draaicirkel van 90° met straal 1000 mm');
  assert(MR.doors.length === 0, 'aanduiding zonder 3D-vorm komt niet bij de deuren en ramen');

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
