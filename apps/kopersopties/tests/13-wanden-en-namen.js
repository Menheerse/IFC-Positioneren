// Kopersopties: materiaal en brandwerendheid van wanden, inkorten van namen en het bouwnummer in de naam van een contour (GBO). Alles verzonnen.
const { assert, uitApp, lezer, eModel } = require('./_hulp');
const { matOf, naamKort } = uitApp(['MATCLS', 'matOf', 'naamKort'], {});

const mat = { 'Basic Wall:NLRS_21_WA_EPS 150_gen_ABC': 'isolatie', 'Basic Wall:NLRS_21_WA_PIR 150_gen_ABC': 'isolatie', 'binnenwand eps': 'isolatie', 'Glaswol 140': 'isolatie', 'glaswand kantoor': 'afwerking', 'stepsgewijs profiel': 'overig', 'WA_KZS_100': 'kzs', 'CLT 160': 'clt', 'Basic Wall:22.11 cellenbeton blok G4/600': 'cellenbeton',
  'aftimmering:Gipsvezelplaat 15x210mm': 'afwerking', 'Metalstud 100 met gipsplaat': 'metalstud', 'HSB 140 fermacell': 'hsb', '22.13_22-03_MS 100 DGS / 1.75.1': 'metalstud', '22.13_22-03_MS 100 DGS / 1.75.1 - geen isolatie': 'metalstud', 'voorzetwand MS 105 DGS V': 'metalstud', '42.12 Promatect HEM240 d=20mm': 'afwerking', 'MDF plaat, d=18': 'afwerking', 'systems 100': 'overig', 'Gipsblok 70': 'gipsblok', 'Gips 12.5x140mm': 'afwerking', 'Beton C28/35': 'beton', 'meterkastschot': 'overig', '': 'overig' };
for (const [n, m] of Object.entries(mat)) assert(matOf(n) === m, `materiaal van "${n}": ${m}`);
assert([naamKort('Basic Wall:NLRS_22_WA_HSB 140_gen_ABC:123456'), naamKort('NLRS_32_DO_WB_binnendeur_gen_ABC:930x2315 links:1234567'), naamKort('31_DO_terrasdeur_ABC:2 dorpels:99'), naamKort('Basic Wall:22.13 metal stud 100:55'), naamKort('wand_KZS'), naamKort(null)].join('|') === 'HSB 140|binnendeur:930x2315 links|terrasdeur:2 dorpels|22.13 metal stud 100|wand_KZS|', 'namen in de panelen: zonder element-ID en NLRS-codes, een materiaal achteraan blijft staan');

(async () => {
  let n = 9000; const L = [], e = (s) => { L.push(`#${++n}=${s};`); return n; }, gid = () => `0gd${String(n).padStart(19, '0')}`;
  const vorm = (b, d, h) => { const p = [[0, 0], [b, 0], [b, d], [0, d], [0, 0]].map(([x, y]) => e(`IFCCARTESIANPOINT((${x}.,${y}.))`)), pr = e(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,#${e(`IFCPOLYLINE((${p.map((q) => '#' + q).join(',')}))`)})`), ax = e(`IFCAXIS2PLACEMENT3D(#${e('IFCCARTESIANPOINT((0.,0.,0.))')},$,$)`);
    return e(`IFCPRODUCTDEFINITIONSHAPE($,$,(#${e(`IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#${e(`IFCEXTRUDEDAREASOLID(#${pr},#${ax},#${e('IFCDIRECTION((0.,0.,1.))')},${h}.)`)}))`)}))`); };
  const plek = (x) => e(`IFCLOCALPLACEMENT($,#${e(`IFCAXIS2PLACEMENT3D(#${e(`IFCCARTESIANPOINT((${x}.,0.,2700.))`)},$,$)`)})`);
  const wand = (naam, x, props) => { const w = e(`IFCWALLSTANDARDCASE('${gid()}',$,'${naam}',$,$,#${plek(x)},#${vorm(4000, 100, 2600)},$)`), v = Object.entries(props).map(([k, q]) => '#' + e(`IFCPROPERTYSINGLEVALUE('${k}',$,${q},$)`)); e(`IFCRELDEFINESBYPROPERTIES('${gid()}',$,$,$,(#${w}),#${e(`IFCPROPERTYSET('${gid()}',$,'Pset_WallCommon',$,(${v.join(',')}))`)})`); return w; };
  const contour = (naam, x) => e(`IFCSPACE('${gid()}',$,'Area:1234567',$,$,#${plek(x)},#${vorm(9000, 9000, 2600)},'${naam}',.ELEMENT.,.INTERNAL.,$)`);
  const F = { a: "IFCLABEL('60')", b: "IFCLABEL('`60')", c: "IFCLABEL('0')", d: "IFCLABEL('n.v.t.')", e: "IFCLABEL('EI 30')" }; Object.entries(F).forEach(([k, q], i) => wand('wand ' + k, i * 5000, { FireRating: q, LoadBearing: k === 'a' ? 'IFCBOOLEAN(.T.)' : 'IFCBOOLEAN(.F.)' })); wand('wand f', 30000, { IsExternal: 'IFCBOOLEAN(.T.)' }); wand('wand g', 35000, { Brandwerend: 'IFCBOOLEAN(.T.)' }); wand('wand h', 40000, { Brandwerend: 'IFCBOOLEAN(.F.)' });
  // twee wanden van een type met FireRating 30 en LoadBearing: bij de tweede staat zelf 60
  const tp = [e("IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('30'),$)"), e("IFCPROPERTYSINGLEVALUE('LoadBearing',$,IFCBOOLEAN(.T.),$)")], ty = e(`IFCWALLTYPE('${gid()}',$,'type',$,$,(#${e(`IFCPROPERTYSET('${gid()}',$,'Pset_WallCommon',$,(#${tp[0]},#${tp[1]}))`)}),$,$,$,.NOTDEFINED.)`), van = [wand('wand i', 45000, { IsExternal: 'IFCBOOLEAN(.F.)' }), wand('wand j', 50000, { FireRating: "IFCLABEL('60')", LoadBearing: 'IFCBOOLEAN(.F.)' })]; e(`IFCRELDEFINESBYTYPE('${gid()}',$,$,$,(#${van[0]},#${van[1]}),#${ty})`);
  ['501 GBO', '502 GBO balkon', 'C103 GBO', '10.01 GBO', 'GBO', 'GBO 85 m2'].forEach((t, i) => contour(t, i * 10000));
  const M = await lezer()(eModel([{ name: 'WCD', x: 0, y: 0, z: 300 }]).replace('ENDSEC;\nEND-ISO', L.join('\n') + '\nENDSEC;\nEND-ISO'), 'bk.ifc');
  assert(M.walls.map((w) => w.fire || '-').join(' ') === '60 60 - - EI 30 - ja - 30 60', 'brandwerendheid: 60 en `60 tellen, 0 en n.v.t. niet; ook een ja/nee-eigenschap en een waarde op het wandtype');
  assert(M.walls.map((w) => (w.lb ? 'd' : '') + (w.ext ? 'b' : '') || '-').join(' ') === 'd - - - - b - - d -', 'dragend en buitenwand, ook op het wandtype; de waarde bij de wand zelf gaat voor');
  assert(M.walls.map((w) => (w.lbo ? '?' : '.')).join('') === '.....???..', 'wanden waarbij niet is ingevuld of ze dragend zijn, zijn te herkennen');
  assert(M.spaces.every((s) => s.gbo) && M.spaces.map((s) => s.bnr || '-').join(' ') === '501 502 C103 10.01 - -', 'bouwnummer in de naam van een contour: 501, C103 en 10.01, een oppervlak niet');
})();
