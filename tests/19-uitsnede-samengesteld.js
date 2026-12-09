const IFC = require('../src/core.js'), fs = require('fs'), path = require('path');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// Uitsnede (3D-box/filter): een samengesteld object zonder eigen vorm (bijv. een Revit-vloer met lagen als onderdelen)
// blijft met zijn hoeveelheden bewaard zolang minstens één van zijn onderdelen meegaat.
let t = fs.readFileSync(path.join(__dirname, 'data', 'maten-test.ifc'), 'latin1');
t = t.replace(/ENDSEC;\s*END-ISO-10303-21;\s*$/, `#9001=IFCSLAB('0AS0000000000000000001',#1,'Vloer samengesteld',$,$,#9002,$,$,.FLOOR.);
#9002=IFCLOCALPLACEMENT(#8,#9003);
#9003=IFCAXIS2PLACEMENT3D(#9004,$,$);
#9004=IFCCARTESIANPOINT((90000.,90000.,0.));
#9005=IFCRELAGGREGATES('0AS0000000000000000002',#1,$,$,#9001,(#27,#54));
#9006=IFCQUANTITYAREA('NetArea',$,$,10.);
#9007=IFCQUANTITYAREA('GrossArea',$,$,11.);
#9008=IFCQUANTITYVOLUME('NetVolume',$,$,2.);
#9009=IFCQUANTITYVOLUME('GrossVolume',$,$,2.2);
#9010=IFCELEMENTQUANTITY('0AS0000000000000000003',#1,'Qto_SlabBaseQuantities',$,$,(#9006,#9007,#9008,#9009));
#9011=IFCRELDEFINESBYPROPERTIES('0AS0000000000000000004',#1,$,$,(#9001),#9010);
#9012=IFCRELCONTAINEDINSPATIALSTRUCTURE('0AS0000000000000000005',#1,$,$,(#9001),#11);
ENDSEC;
END-ISO-10303-21;
`);
const M = IFC.load(new Uint8Array(Buffer.from(t, 'latin1')), 'a.ifc'); { const j = IFC.geometry(M); while (!j.step(500)); }
assert(!M.prodIds.includes(9001), 'vloer zonder eigen vorm telt niet mee voor de box');
// box raakt alleen wand #27: de rest (ook de vloer zelf, want zijn plaatsingspunt ligt buiten de box) valt weg
const drop = M.prodIds.filter(id => id !== 27);
const out = Buffer.from(IFC.filter(M, drop).bytes).toString('latin1');
assert(/#27=IFCWALLSTANDARDCASE/.test(out), 'wand in de box gaat mee');
assert(/#9001=IFCSLAB/.test(out), 'samengestelde vloer gaat mee omdat een onderdeel meegaat');
assert(['NetArea', 'GrossArea', 'NetVolume', 'GrossVolume'].every(n => out.includes(`IFCQUANTITY${/Area/.test(n) ? 'AREA' : 'VOLUME'}('${n}'`)), 'hoeveelheden van de vloer blijven');
assert(/#9005=IFCRELAGGREGATES\([^;]*#9001,\(#27\)\);/.test(out), 'onderdelenrelatie alleen met wat meegaat');
assert(!/#54=/.test(out), 'onderdeel buiten de box valt weg');
