// IDS-toets: ook objecten zonder vorm (bouwlagen, sparingen), eigenschappen van type en element samen, en 'hoort bij'.
const IFC = require('../src/core.js'), assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const load = t => { const M = IFC.load(new Uint8Array(Buffer.from(t, 'latin1')), 'a.ifc'), j = IFC.geometry(M); while (!j.step(500)); return M; };
const bron = Buffer.from(IFC.demo('klant')).toString('latin1'), A = load(bron), p = A.prodIds[0], g = n => `'${('0ids' + n).padEnd(22, '0')}'`, h = A.maxId;
const own = (/IFCRELCONTAINEDINSPATIALSTRUCTURE\s*\('[^']*',([^,]*),/.exec(bron) || [])[1] || '$', k = bron.lastIndexOf('ENDSEC;');
const extra = `
#${h + 1}=IFCPROPERTYSINGLEVALUE('Dragend',$,IFCBOOLEAN(.T.),$);
#${h + 2}=IFCPROPERTYSINGLEVALUE('Merk',$,IFCLABEL('van het type'),$);
#${h + 3}=IFCPROPERTYSINGLEVALUE('Merk',$,IFCLABEL('van het element'),$);
#${h + 4}=IFCPROPERTYSET(${g(1)},${own},'Set A',$,(#${h + 1},#${h + 2}));
#${h + 5}=IFCPROPERTYSET(${g(2)},${own},'Set A',$,(#${h + 3}));
#${h + 6}=IFCBUILDINGELEMENTPROXYTYPE(${g(3)},${own},'Type',$,$,(#${h + 4}),$,$,$,.NOTDEFINED.);
#${h + 7}=IFCRELDEFINESBYTYPE(${g(4)},${own},$,$,(#${p}),#${h + 6});
#${h + 8}=IFCRELDEFINESBYPROPERTIES(${g(5)},${own},$,$,(#${p}),#${h + 5});
#${h + 9}=IFCOPENINGELEMENT(${g(6)},${own},'Sparing',$,$,$,$,$);
#${h + 10}=IFCOPENINGELEMENT(${g(7)},${own},$,$,$,$,$,$);
`;
const M = load(bron.slice(0, k) + extra + bron.slice(k)), ent = n => ({ t: 'entity', card: 'required', name: { eq: n } }), at = (n, v) => ({ t: 'attribute', card: 'required', name: { eq: n }, value: v }), pr = (b, v) => ({ t: 'property', card: 'required', pset: { eq: 'Set A' }, base: { eq: b }, value: v });
const een = (app, req) => IFC.idsCheck(M, [{ app, req }])[0], guid = at('GlobalId', { eq: /^'(.*)'$/.exec(Buffer.from(M.bytes).toString('latin1').match(new RegExp(`#${p}\\s*=\\s*IFC\\w+\\s*\\(\\s*('[^']*')`))[1])[1] });
let r = een([ent('IFCBUILDINGSTOREY')], [at('Name')]); assert(r.app.length === 0 && r.zonder.app > 0 && !r.zonder.fail[0].length, `bouwlagen tellen mee (${r.zonder.app})`);
r = een([ent('IFCOPENINGELEMENT')], [at('Name')]); assert(r.zonder.app >= 2 && r.zonder.fail[0].length === 1 && r.zonder.fail[0][0][1] === 'absent', 'sparing zonder naam: één fout, met reden');
r = een([guid], [pr('Dragend', { eq: 'true' })]); assert(r.app.length === 1 && !r.fail[0].length, 'eigenschap van het type telt ook als het element een set met dezelfde naam heeft');
r = een([guid], [pr('Merk', { eq: 'van het type' })]); assert(r.fail[0].length === 1, 'wat het element zelf invult, gaat voor');
const deel = (rel, n) => ({ t: 'partOf', card: 'required', rel, name: { eq: n } });
r = een([guid], [deel('IFCRELCONTAINEDINSPATIALSTRUCTURE', 'IFCBUILDINGSTOREY'), deel('IFCRELASSIGNSTOGROUP', 'IFCGROUP'), deel('IFCRELVOIDSELEMENT', 'IFCWALL')]);
assert(!r.fail[0].length && r.fail[1].length === 1 && r.relOk.join() === 'true,true,false', 'hoort bij bouwlaag en groep worden getoetst, andere relaties niet');
