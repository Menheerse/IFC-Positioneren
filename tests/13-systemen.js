const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// codes uit systeemtypes
const c1 = IFC.sysCode('W5501_Gekoeld water'), c2 = IFC.sysCode('W5610_CV'), c3 = IFC.sysCode('57.10 Luchttoevoer'), c4 = IFC.sysCode('cv 6');
assert(c1 && c1.code === '55.01' && c1.rest === 'Gekoeld water', 'W5501_Gekoeld water → 55.01 Gekoeld water');
assert(c2 && c2.code === '56.10' && c2.rest === 'CV', 'W5610_CV → 56.10 CV');
assert(c3 && c3.code === '57.10', '57.10 Luchttoevoer → 57.10');
assert(!c4, 'cv 6 geeft geen code');
// voorbeeldmodel met twee systemen erbij (zoals Revit: IfcSystem met het type in ObjectType)
let t = new TextDecoder('latin1').decode(IFC.demo('klant'));
const cols = [...t.matchAll(/^#(\d+)=IFCCOLUMN\(/gm)].map(x => +x[1]), walls = [...t.matchAll(/^#(\d+)=IFCWALL\(/gm)].map(x => +x[1]);
const extra = [
  "#90001=IFCSYSTEM('3sys0000000000000001',$,'gkw 973',$,'W5501_Gekoeld water');",
  "#90002=IFCSYSTEM('3sys0000000000000002',$,'cv 6',$,'W5610_CV');",
  "#90003=IFCZONE('3sys0000000000000003',$,'Zone A',$,$);",
  `#90004=IFCRELASSIGNSTOGROUP('3sys0000000000000004',$,$,$,(${walls.map(i => '#' + i).join(',')}),$,#90003);`,
  `#90005=IFCRELASSIGNSTOGROUP('3sys0000000000000005',$,$,$,(${cols.slice(0, 3).map(i => '#' + i).join(',')}),$,#90001);`,
  `#90006=IFCRELASSIGNSTOGROUP('3sys0000000000000006',$,$,$,(#${walls[0]},#${cols[3]}),$,#90002);`];
t = t.replace('\nENDSEC;\nEND-ISO', '\n' + extra.join('\n') + '\nENDSEC;\nEND-ISO');
const m = IFC.load(new TextEncoder().encode(t), 's'); const j = IFC.geometry(m); while (!j.step(1e9));
const S = IFC.systems(m), at = pid => S.of[m.prodIds.indexOf(pid)];
assert(S.sys.length === 2, 'twee systemen, de zone telt niet mee: ' + S.sys.length);
assert(S.sys[at(cols[0])].name === 'gkw 973' && S.sys[at(cols[0])].code === '55.01' && S.sys[at(cols[0])].label === 'Gekoeld water', 'kolom hoort bij gkw 973 (55.01)');
assert(S.sys[at(walls[0])].name === 'cv 6', 'wand in een zone en in een systeem: het systeem telt');
assert(at(walls[1]) === -1 && at(cols[5]) === -1, 'elementen zonder systeem: -1');
const inf = IFC.info(m, cols[1]);
assert(inf.system && inf.system.type === 'W5501_Gekoeld water', 'eigenschappen tonen het systeem');
// kleuren uit de ingebouwde kleurtabel
const K = (type, name) => { const r = IFC.sysColours([{ type, name: name || '' }])[0]; return r ? r.code + ' ' + r.rgb.toString(16).padStart(6, '0') : 'geen'; };
assert(K('W5501_Gekoeld water, aanvoer') === 'M5501 ff00ff', 'gekoeld water aanvoer: magenta (' + K('W5501_Gekoeld water, aanvoer') + ')');
assert(K('W5502_Gekoeld water, retour') === 'M5502 00ffff', 'gekoeld water retour: cyaan');
assert(K('W5610_CV, aanvoer') === 'M561F ff003f', 'CV aanvoer: rood (' + K('W5610_CV, aanvoer') + ')');
assert(K('W5610_CV, retour') === 'M561R 0000ff', 'CV retour: blauw (' + K('W5610_CV, retour') + ')');
assert(K('W5610_CV') === 'M561 ff003f', 'CV zonder richting (' + K('W5610_CV') + ')');
assert(K('W5700_Luchtbehandeling toevoer') === 'M570F 007f00', 'lucht toevoer (' + K('W5700_Luchtbehandeling toevoer') + ')');
assert(K('W5700_Luchtbehandeling retour') === 'M570R 007298', 'lucht retour (' + K('W5700_Luchtbehandeling retour') + ')');
assert(K('W5421_Perslucht') === 'M5421 00cccc', 'perslucht');
assert(K('W5230_Afvalwater') === 'M523 ff7f00', 'afvalwater (' + K('W5230_Afvalwater') + ')');
assert(K('Mechanical Supply Air') === 'geen', 'zonder code geen kleur');
