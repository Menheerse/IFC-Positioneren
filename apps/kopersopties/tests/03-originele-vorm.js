// Kopersopties: de IFC-lezer bewaart de originele vorm (Body) van elektrapunten en deuren als STEP-tekst,
// zodat de IFC-export de echte vorm kan overnemen in plaats van een blokje.
const { lezer, eModel, assert, uitApp } = require('./_hulp');

(async () => {
  const parse = lezer();
  const extra = (rep, ctx) => [
    `#9000=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#2,$);`,
    `#9001=IFCCARTESIANPOINT((0.,0.));`, `#9002=IFCAXIS2PLACEMENT2D(#9001,$);`, `#9003=IFCRECTANGLEPROFILEDEF(.AREA.,$,#9002,71.,50.);`,
    `#9004=IFCDIRECTION((0.,0.,1.));`, `#9005=IFCEXTRUDEDAREASOLID(#9003,#2,#9004,70.);`,
    `#9006=IFCSHAPEREPRESENTATION(#9000,'Body','SweptSolid',(#9005));`, `#9007=IFCREPRESENTATIONMAP(#2,#9006);`,
    `#9008=IFCCARTESIANTRANSFORMATIONOPERATOR3D($,$,#1,1.,$);`, `#9009=IFCMAPPEDITEM(#9007,#9008);`,
    `#9010=IFCSHAPEREPRESENTATION(#9000,'Body','MappedRepresentation',(#9009));`, ...rep,
    `#9020=IFCCARTESIANPOINT((2000.,500.,300.));`, `#9021=IFCAXIS2PLACEMENT3D(#9020,$,$);`, `#9022=IFCLOCALPLACEMENT(#11,#9021);`,
    `#9023=IFCFLOWTERMINAL('0vorm00000000000000001',$,'WCD enkel met vorm',$,$,#9022,#9011,$);`,
    `#9024=IFCRELCONTAINEDINSPATIALSTRUCTURE('0ct00000000000000000009',$,$,$,(#9023),#12);`];
  const add = (txt, lines) => txt.replace('ENDSEC;\nEND-ISO', lines.join('\n') + '\nENDSEC;\nEND-ISO');

  const M = await parse(add(eModel([{ name: 'WCD enkel', x: 0, y: 0, z: 300 }]), extra([`#9011=IFCPRODUCTDEFINITIONSHAPE($,$,(#9010));`])), 'v.ifc');
  const it = M.items.find((q) => q.name === 'WCD enkel met vorm'), zonder = M.items.find((q) => q.name === 'WCD enkel');
  assert(it && it.rep === 9010, 'elektrapunt met vorm: Body-representatie (mapped) onthouden');
  assert(zonder && zonder.rep == null, 'elektrapunt zonder vorm: geen representatie');
  assert(it && Array.isArray(it.R) && it.R.length === 9 && it.R[0] === 1 && it.R[8] === 1, 'rotatie van het element (9 getallen) bewaard');
  const g = M.geo || {};
  assert(['9010', '9009', '9007', '9006', '9005', '9003', '9001'].every((k) => typeof g[k] === 'string') && !g['9000'], 'alle onderdelen van de vorm als STEP-tekst, zonder de context');
  assert(/^IFCEXTRUDEDAREASOLID\(#9003,#2,#9004,70\.\)$/.test(g['9005'] || ''), 'STEP-tekst zonder nummer en puntkomma');
  assert(M.U === 1 && M.ang === 1, 'eenheid van het model (mm en radialen) meegegeven');

  // IFC4-vorm die niet in IFC2x3 bestaat: geen originele vorm (de export valt terug op een blokje)
  const M4 = await parse(add(eModel([{ name: 'WCD enkel', x: 0, y: 0, z: 300 }]), extra([
    `#9012=IFCCARTESIANPOINTLIST3D(((0.,0.,0.),(1.,0.,0.),(0.,1.,0.)));`, `#9013=IFCTRIANGULATEDFACESET(#9012,$,$,((1,2,3)),$);`,
    `#9014=IFCSHAPEREPRESENTATION(#9000,'Body','Tessellation',(#9013));`, `#9011=IFCPRODUCTDEFINITIONSHAPE($,$,(#9014));`])), 'v4.ifc');
  const i4 = M4.items.find((q) => q.name === 'WCD enkel met vorm');
  assert(i4 && i4.rep == null && !(M4.geo || {})['9013'], 'driehoeksnet (IFC4) wordt niet overgenomen');
})().catch(e => { console.error('FAIL', e); process.exitCode = 1; });

// bogen in de vorm: het bronmodel rekent in graden, de export in radialen
{
  const app = uitApp(['vormHoeken'], {}), gm = { ang: Math.PI / 180, geo: { 5: 'IFCCIRCLE(#1,4.)', 6: 'IFCLINE(#1,#2)' } }, boog = (b, v, w) => `IFCTRIMMEDCURVE(#${b},(IFCPARAMETERVALUE(${v})),(IFCPARAMETERVALUE(${w})),.T.,.PARAMETER.)`;
  assert(app.vormHoeken(gm, boog(5, '89.99999999999963', '180.')) === boog(5, '1.5707963267948901', '3.141592653589793'), 'boog in graden wordt een boog in radialen');
  assert(app.vormHoeken(gm, boog(5, '2.544443745170816E-13', '1.E-05')) === boog(5, '0.', '1.7453292519943297E-7'), 'heel kleine hoeken blijven geldige STEP-getallen');
  assert(app.vormHoeken(gm, boog(6, '0.', '180.')) === boog(6, '0.', '180.'), 'een lijn heeft geen hoek: niet omrekenen');
  assert(app.vormHoeken(gm, 'IFCREVOLVEDAREASOLID(#1,#2,#3,360.)') === 'IFCREVOLVEDAREASOLID(#1,#2,#3,6.283185307179586)' && app.vormHoeken(gm, 'IFCEXTRUDEDAREASOLID(#1,#2,#3,360.)') === 'IFCEXTRUDEDAREASOLID(#1,#2,#3,360.)', 'omwenteling wel, extrusie niet');
  assert(app.vormHoeken({ ...gm, ang: 1 }, boog(5, '1.5', '3.')) === boog(5, '1.5', '3.'), 'model in radialen: niets omrekenen');
}

// 3D-bibliotheek: elk symbool van de tool heeft een standaardvorm voor de IFC-export
{
  const fs = require('fs'), path = require('path'), vm = require('vm');
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const i = src.indexOf('/* ---------- 3D-bibliotheek'), j = src.indexOf('function buildIfc(');
  const ctx = {}; vm.createContext(ctx); vm.runInContext(src.slice(i, j) + '\nthis.lib3d = lib3d;', ctx);
  const keys = JSON.parse(src.match(/const SYMDATA = (\{.*?\});\n/s)[1]).keys;
  const mis = keys.filter((k) => { const P = ctx.lib3d(k); return !P || !P.length || P.some((q) => q.some((v, n) => n && !Number.isFinite(v))); });
  assert(!mis.length, `alle ${keys.length} symbolen hebben een standaardvorm${mis.length ? ' (mist: ' + mis.join(', ') + ')' : ''}`);
  const cee = ctx.lib3d('cee'), d = Math.max(...cee.filter((q) => q[0] === 'b').map((q) => q[5] + q[6]));
  assert(d >= 100, 'CEE 400V is een opbouwkast (minstens 100 mm diep)');
  const ramen = (k) => ctx.lib3d(k).filter((q) => q[0] === 'b' && q[5] === 0).map((q) => q[3]).join(); assert(ramen('wcd-2x') === '151' && ramen('wcd-2') === '151', 'dubbele wcd met twee dozen: één afdekraam');
}
