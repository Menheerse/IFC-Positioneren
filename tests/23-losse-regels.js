const IFC = require('../src/core.js'), fs = require('fs'), path = require('path');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// Uitsnede: regels waar niets naar verwijst vervallen en komen in het rapport; gegevens van (weggelaten) elementen horen daar niet bij.
const src = fs.readFileSync(path.join(__dirname, 'data', 'maten-test.ifc'), 'latin1');
const add = `#9001=IFCQUANTITYAREA('NetArea',$,$,12.5);
#9002=IFCQUANTITYAREA('NetVolume',$,$,2.5);
#9003=IFCQUANTITYAREA('NetArea',$,$,7.);
#9010=IFCPROPERTYSINGLEVALUE('Los',$,IFCLABEL('x'),$);
#9011=IFCPROPERTYSET('0LS0000000000000000001',#1,'Losse set',$,(#9010));
#9020=IFCQUANTITYVOLUME('NetVolume',$,$,3.);
#9021=IFCELEMENTQUANTITY('0LS0000000000000000002',#1,'Qto',$,$,(#9020));
#9022=IFCRELDEFINESBYPROPERTIES('0LS0000000000000000003',#1,$,$,(#54),#9021);
`;
const load = t => { const M = IFC.load(new Uint8Array(Buffer.from(t, 'latin1')), 'a.ifc'); const j = IFC.geometry(M); while (!j.step(500)); return M; };
const base = load(src), b0 = IFC.filter(base, base.prodIds.filter(i => i !== 27), { report: true }).loose;
assert(b0.n === 0, 'model zonder losse regels: niets te melden (' + JSON.stringify(b0.groups) + ')');
const M = load(src.replace(/ENDSEC;\s*END-ISO-10303-21;\s*$/, add + 'ENDSEC;\nEND-ISO-10303-21;\n'));
for (const [nm, drop] of [['alleen wand 27', M.prodIds.filter(i => i !== 27)], ['alles in de box', []]]) {
  const F = IFC.filter(M, drop, { report: true }), L = F.loose, out = Buffer.from(F.bytes).toString('latin1');
  assert(L.items.map(x => x.id).join() === '9001,9002,9003,9011', nm + ': precies de losse regels (' + L.items.map(x => x.id) + ')');
  assert(L.n === 4 && L.sub === 1 && L.items[3].sub === 1, nm + ': onderliggende regel van de losse set geteld');
  assert(L.groups[0].name === 'NetArea' && L.groups[0].n === 2, nm + ': aantal per soort');
  assert(L.items[0].value === 12.5 && L.items[3].name === 'Losse set', nm + ': naam en waarde');
  assert(![9001, 9002, 9003, 9010, 9011].some(i => out.includes(`#${i}=`)), nm + ': gemelde regels staan niet in de export');
  // sluitende telling: zonder losse regels vervalt alles alleen door weggelaten elementen
  if (!drop.length) assert(F.total - F.kept === L.n + L.sub, nm + ': alles wat verviel staat in het rapport (' + (F.total - F.kept) + ')');
}
assert(IFC.filter(M, []).loose === null, 'zonder report geen extra rekenwerk');
const RP = require('../plugins/toets/rapport.js'), L = IFC.filter(M, [], { report: true }).loose;
const h = RP.uitsnede({ naam: 'x<b>', bestanden: ['x.ifc'], modellen: [{ name: 'm<i>.ifc', loose: L }] });
assert(h.includes('4 losse regels') && h.includes('x&lt;b&gt;') && h.includes('m&lt;i&gt;.ifc') && h.includes('#9002') && h.includes('12,5') && h.includes('De naam zegt volume'), 'rapport in de vorm van Verkleinen, namen veilig getoond');
