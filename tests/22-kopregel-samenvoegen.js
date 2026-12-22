// Samengevoegd bestand: regel in de kop met de versie van IFC Positioneren; bij het opdelen komt de kop exact terug.
const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const cat = parts => new Uint8Array(Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.length))));
const txt = b => Buffer.from(b).toString('latin1'), bytes = s => new Uint8Array(Buffer.from(s, 'latin1')), plat = b => txt(b).replace(/\s+/g, '');
const kop = b => txt(b).split('DATA;')[0], V = 'IFC Positioneren v5.06', R = `'Comment [Samengevoegd met ${V}]'`;
const revit = txt(IFC.demo('klant')).replace("'IFC Positioneren',''", "'Revit 2025',''"), T = IFC.load(IFC.demo('trap'), 'trap.ifc');
const samen = (s, v = V) => { const K = IFC.load(bytes(s), 'klant.ifc'); return cat(IFC.merge(K, null, [{ m: T, T: null, salt: 1, name: 'trap.ifc' }], v)); };

const A = samen(revit);
assert(kop(A).includes(`FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]',${R}),'2;1');`), 'regel achter de bestaande omschrijving');
assert(kop(A).includes("'Revit 2025',''"), 'naam van het oorspronkelijke programma blijft staan');
const delen = IFC.split(A);
assert(delen.length === 2 && plat(delen[0].bytes) === revit.replace(/\s+/g, ''), 'opdelen: klantmodel komt exact terug');
assert(delen.every(d => !txt(d.bytes).includes('Samengevoegd met')), 'opdelen: geen onderdeel houdt de regel');
// lastige koppen: lege omschrijving, haakjes en aanhalingstekens in de tekst, spaties, bijzondere tekens
for (const d of ["('')", '()', "('a (b), ''c'')','d')", "( 'x' ,\r\n 'caf\xe9 \x85' )"]) {
  const s = revit.replace("('ViewDefinition [ReferenceView_V1.2]')", () => d), B = samen(s);
  assert(kop(B).split(R).length === 2 && plat(IFC.split(B)[0].bytes) === s.replace(/\s+/g, ''), `kop ${JSON.stringify(d)}: regel erin en er weer uit`);
}
// een regel die er al staat wordt vervangen, niet herhaald
const C = kop(samen(revit.replace("V1.2]'", "V1.2]','Comment [Samengevoegd met IFC Positioneren v4.00]'")));
assert(C.split('Samengevoegd met').length === 2 && C.includes(R), 'oude regel wordt vervangen door de nieuwe versie');
// niet samengevoegd: geen regel
assert(!txt(cat(IFC.merge(IFC.load(bytes(revit), 'k'), null, [], V))).includes('Samengevoegd met'), 'één model: kop ongewijzigd');
