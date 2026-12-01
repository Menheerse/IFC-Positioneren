const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const run = m => { const j = IFC.geometry(m); while (!j.step(5)); return j; };
// voorbeeld: kolom met Pset_ColumnCommon, NL-SfB en bouwlaag
const K = IFC.load(IFC.demo('klant'), 'k'); run(K);
const col = K.prodIds[K.prodType.indexOf('IFCCOLUMN')];
const I = IFC.info(K, col);
console.log(JSON.stringify(I));
assert(I.type === 'IFCCOLUMN' && I.name === 'Kolom A1' && /^[0-3][0-9A-Za-z_$]{21}$/.test(I.guid), 'attributen: type, naam, GlobalId');
assert(I.storey && I.storey.name === '00 begane grond' && I.storey.type === 'IFCBUILDINGSTOREY', 'bouwlaag gevonden');
const ps = I.psets.find(s => s.name === 'Pset_ColumnCommon');
assert(ps && ps.props.length === 3 && ps.props[0].value === 'Ja' && ps.props[2].value === 'K400', 'eigenschappen gelezen (Ja/Nee, tekst)');
const T = IFC.load(IFC.demo('trap'), 't'); run(T);
const st = IFC.info(T, T.prodIds[T.prodType.indexOf('IFCSTAIRFLIGHT')]).psets[0].props;
assert(st.find(p => p.name === 'RiserHeight').value === '175 mm' && st.find(p => p.name === 'NumberOfRiser').value === '16', 'maten met eenheid uit het project');
// type-eigenschappen, hoeveelheden, opsomming, samenstelling, IFC2x3 en metereenheden
const src = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC2X3'));\nENDSEC;\nDATA;\n#1=IFCCARTESIANPOINT((0.,0.,0.));\n#2=IFCAXIS2PLACEMENT3D(#1,$,$);\n#3=IFCLOCALPLACEMENT($,#2);\n" +
 "#4=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);\n#7=IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.);\n#8=IFCSIUNIT(*,.MASSUNIT.,.KILO.,.GRAM.);\n#5=IFCUNITASSIGNMENT((#4,#7,#8));\n#6=IFCPROJECT('p',$,'x',$,$,$,$,$,#5);\n" +
 "#9=IFCBUILDINGSTOREY('s',$,'01 eerste verdieping',$,$,#3,$,$,.ELEMENT.,3.);\n" +
 "#40=IFCSHAPEREPRESENTATION($,'Body','x',());\n#41=IFCPRODUCTDEFINITIONSHAPE($,$,(#40));\n" +
 "#10=IFCELEMENTASSEMBLY('a',$,'Spant 1',$,$,#3,#41,$,.NOTDEFINED.,.TRUSS.);\n#11=IFCBEAM('b',$,'Ligger HEA200',$,'HEA200',#3,#41,'L12');\n" +
 "#12=IFCRELAGGREGATES('r0',$,$,$,#10,(#11));\n#13=IFCRELCONTAINEDINSPATIALSTRUCTURE('r1',$,$,$,(#10),#9);\n" +
 "#20=IFCPROPERTYSINGLEVALUE('Material',$,IFCLABEL('S235'),$);\n#21=IFCPROPERTYSET('t1',$,'Pset_BeamCommon',$,(#20));\n#22=IFCBEAMTYPE('bt',$,'HEA200 type',$,$,(#21),$,$,$,.BEAM.);\n#23=IFCRELDEFINESBYTYPE('r2',$,$,$,(#11),#22);\n" +
 "#30=IFCQUANTITYLENGTH('Length',$,$,6.25);\n#31=IFCQUANTITYAREA('OuterSurfaceArea',$,$,7.1);\n#32=IFCQUANTITYWEIGHT('GrossWeight',$,$,265.5);\n#33=IFCELEMENTQUANTITY('q',$,'Qto_BeamBaseQuantities',$,$,(#30,#31,#32));\n" +
 "#34=IFCPROPERTYENUMERATEDVALUE('Status',$,(IFCLABEL('New'),IFCLABEL('Temporary')),$);\n#35=IFCPROPERTYSINGLEVALUE('Leeg',$,$,$);\n#36=IFCPROPERTYSET('t2',$,'Pset_Eigen',$,(#34,#35));\n" +
 "#37=IFCRELDEFINESBYPROPERTIES('r3',$,$,$,(#11),#33);\n#38=IFCRELDEFINESBYPROPERTIES('r4',$,$,$,(#11),#36);\nENDSEC;\nEND-ISO-10303-21;\n";
const M = IFC.load(new TextEncoder().encode(src), 'x'); run(M);
const B = IFC.info(M, 11);
console.log(JSON.stringify(B));
assert(B.objectType === 'HEA200' && B.tag === 'L12' && B.partOf.name === 'Spant 1' && B.storey.name === '01 eerste verdieping', 'objecttype, tag, samenstelling en bouwlaag via de samenstelling');
const q = B.psets.find(s => s.quantities).props;
assert(q[0].value === '6,25 m' && q[1].value === '7,1 m²' && q[2].value === '265,5 kg', 'hoeveelheden met eenheden (m, m², kg)');
const own = B.psets.find(s => s.name === 'Pset_Eigen').props;
assert(own[0].value === 'New, Temporary' && own[1].value === '', 'opsomming en lege waarde');
const ty = B.psets.find(s => s.fromType);
assert(B.typeObject.name === 'HEA200 type' && ty.name === 'Pset_BeamCommon' && ty.props[0].value === 'S235', 'eigenschappen van het elementtype');
