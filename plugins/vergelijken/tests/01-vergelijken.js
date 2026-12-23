// Plugin vergelijken: verschillen per object, verschuiving van het hele model, vormen los van regelnummers, rapport en CSV.
const fs = require('fs'), path = require('path'), IFC = require('../../../src/core.js');
const { compare } = require('../compare.js'), R = require('../rapport.js'), S = require('../../toets/schemas.json');
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
const u = s => new Uint8Array(Buffer.from(s, 'latin1')), cat = a => Buffer.concat(a.map(p => Buffer.from(p))).toString('latin1'), C = (a, b, o) => compare(u(a), u(b), S, o || {}), ct = r => Object.values(r.counts).join('/');
const klant = Buffer.from(IFC.demo('klant')).toString('latin1');
const keys = r => r.items.flatMap(i => i.changes.map(c => c.cat + ':' + c.key));

let r = C(klant, klant); const N = r.counts.same;
assert(N > 10 && ct(r) === `${N}/0/0/0` && !r.shift, `zelfde bestand: ${N} objecten gelijk`);

// andere regelnummers en een andere volgorde van regels: geen verschil
const num = klant.replace(/#(\d+)/g, (_, n) => '#' + (+n * 3 + 1000)), [h, d] = [num.slice(0, num.indexOf('DATA;') + 5), num.slice(num.indexOf('DATA;') + 5, num.lastIndexOf('ENDSEC;'))];
r = C(klant, h + '\n' + d.trim().split(/;\r?\n/).map(x => x.replace(/;$/, '')).reverse().join(';\n') + ';\nENDSEC;\nEND-ISO-10303-21;\n');
assert(ct(r) === `${N}/0/0/0`, 'andere regelnummers en volgorde: geen verschillen');

// voorbeeldmodel: naam, eigenschap, vorm, object erbij en eraf
const v1 = fs.readFileSync(path.join(__dirname, '../../../apps/ifc-artifact/test/sample_ifc4.ifc'), 'latin1').trim();
const v2 = v1.replace("'Wand-001'", "'Wand-001 (nieuw)'").replace("'FireRating',$,IFCLABEL('60 min')", "'FireRating',$,IFCLABEL('90 min')").replace('#64=IFCEXTRUDEDAREASOLID(#63,#23,#21,2700.)', '#64=IFCEXTRUDEDAREASOLID(#63,#23,#21,3000.)').replace(/^#101=IFCCHIMNEY.*\n/m, '').replace(',#101,', ',').replace('ENDSEC;\nEND-ISO', "#9001=IFCSLAB('3vB2YO$MX4xv5uCqZZG05x',#5,'=1+1',$,$,#88,$,$,.FLOOR.);\nENDSEC;\nEND-ISO");
r = C(v1, v2);
assert(ct(r) === '9/1/1/1', 'voorbeeld: 9 gelijk, 1 gewijzigd, 1 toegevoegd, 1 verwijderd (' + ct(r) + ')');
assert(keys(r).join() === 'Attributen:Name,Eigenschappen:Pset_WallCommon.FireRating,Geometrie:Vorm (Body)', 'voorbeeld: naam, eigenschap en vorm (' + keys(r) + ')');
assert(r.view.objs.some(o => o.s === 'old') && r.view.objs.some(o => o.s === 'changed') && r.view.oid.length * 3 === r.view.pos.length, '3D: oude en nieuwe vorm aanwezig');
assert(ct(C(v1, v2, { ignore: { Attributen: 1, Eigenschappen: 1, Geometrie: 1 } })) === '10/0/1/1', 'onderdelen uitzetten werkt');
assert(ct(C(v1, v1.replace('#64=IFCEXTRUDEDAREASOLID(#63,#23,#21,2700.)', '#64=IFCEXTRUDEDAREASOLID(#63,#23,#21,2700.05)'))) === '11/0/0/0', 'vorm: 0,05 mm verschil valt binnen de marge');
assert(ct(C(v1, v1.replace('#64=IFCEXTRUDEDAREASOLID(#63,#23,#21,2700.)', '#64=IFCEXTRUDEDAREASOLID(#63,#23,#21,2700.2)'))) === '10/1/0/0', 'vorm: 0,2 mm verschil telt');

// export van de app: heel model verschoven, daarna ook één element
const M = IFC.load(u(klant), 'k.ifc'); { const j = IFC.geometry(M); while (!j.step(500)); }
const T = [1, 0, 0, 0, 1, 0, 0, 0, 1, -20040, -17430, 0], exp = cat(IFC.exportSingle(M, T));
r = C(klant, exp);
const ev = i => i.changes.filter(c => c.cat === 'Positie' || c.cat === 'Geometrie').length;
assert(r.shift && r.shift.used && r.shift.d.join() === '-20.04,-17.43,0' && r.shift.n === r.shift.placed, `verschuiving herkend: ${r.shift && r.shift.d} m, alle ${r.shift && r.shift.placed} objecten op de verwachte plek`);
assert(!r.items.some(ev) && !r.counts.added && !r.counts.removed, 'export van de app: plaats en vorm van elk object kloppen, niets erbij of eraf');
const los = C(klant, exp, { shift: false }); assert(los.byCat.Positie === r.shift.placed, 'zonder wegrekenen telt elk object als verplaatst (' + los.byCat.Positie + ')');
const w = M.prodIds.find(id => /IFCWALL/.test(exp.match(new RegExp(`#${id}=(\\w+)`))[1])), pl = +exp.match(new RegExp(`#${w}=[^;]*`))[0].split(',')[5].slice(1), ax = +exp.match(new RegExp(`#${pl}=[^;]*`))[0].split(',')[1].slice(1, -1), pt = +exp.match(new RegExp(`#${ax}=[^;]*`))[0].match(/\(#(\d+)/)[1];
const naast = exp.replace(new RegExp(`#${ax}=IFCAXIS2PLACEMENT3D\\(#${pt},`), `#${ax}=IFCAXIS2PLACEMENT3D(#987654,`).replace(/ENDSEC;\s*END-ISO/, m => `#987654=${exp.match(new RegExp(`#${pt}=(IFCCARTESIANPOINT\\(\\()([^,]*)([^;]*;)`)).slice(1).map((x, i) => i === 1 ? (+x + 250) + '.' : x).join('')}\n${m}`);
r = C(klant, naast); const P = r.items.filter(ev);
assert(P.length >= 1 && P.some(i => i.changes.some(c => c.key === 'Verplaatst 250 mm')) && r.shift.n === r.shift.placed - P.length, `één element 250 mm ernaast wordt gevonden naast de verschuiving (${P.map(i => i.name + ' ' + i.changes.map(c => c.key))})`);
assert(!C(klant, naast, { axes: { x: false, y: false } }).items.some(ev), 'assen uitzetten werkt');

// nieuwe GlobalId's: koppelen op klasse en Tag
const t2 = v1.replace("IFCWALL('CYvctVUKr0kugbFTf53O9L'", "IFCWALL('0YvctVUKr0kugbFTf53O9L'"), t1 = v1; assert(t1 !== t2, 'testwand gevonden');
r = C(t1, t2); assert(r.byTag === 1 && r.items.length === 1 && r.items[0].changes[0].key === 'GlobalId', 'nieuwe GlobalId met dezelfde Tag blijft hetzelfde object');
assert(ct(C(t1, t2, { tag: false })) === '10/0/1/1', 'zonder koppelen op Tag: verwijderd en toegevoegd');

// IFC2x3 en fouten
const x3 = Buffer.from(IFC.demo('trap')).toString('latin1'); assert(C(x3, x3).counts.changed === 0, 'tweede voorbeeldmodel ' + C(x3, x3).a.sid + ' met zichzelf: gelijk');
for (const [t, re] of [['geen ifc', /Nieuw model.*geen IFC-bestand/], [klant.replace(/FILE_SCHEMA\(\('[^']*'/, "FILE_SCHEMA(('IFC9'"), /IFC9/]]) { let e = ''; try { C(klant, t); } catch (x) { e = x.message; } assert(re.test(e), 'duidelijke fout: ' + e); }

// rapport en CSV
r = C(v1, v2.replace('Wand-001 (nieuw)', 'Wand <b>1</b>')); const doc = R.doc(r, { a: 'oud<i>.ifc', b: 'nieuw.ifc' }, 'vandaag', 'v1', '');
assert(doc.includes('oud&lt;i&gt;.ifc') && !doc.includes('Wand <b>1') && doc.includes('60 min') && doc.includes('90 min') && doc.includes('Gewijzigd (1)') && !/undefined|NaN/.test(doc), 'rapport: volledig en namen veilig getoond');
assert(R.doc(C(klant, exp), { a: 'a', b: 'b' }, '', '').replace(/&nbsp;|\u00a0/g, ' ').includes('X -20.040 mm, Y -17.430 mm en Z 0 mm'), 'rapport noemt de verschuiving');
const csv = R.csv(r); assert(csv.split('\r\n').length === 6 && csv.includes("\"'=1+1\"") && csv.includes('"Pset_WallCommon.FireRating";"60 min";"90 min"'), 'CSV: elke wijziging een regel, tekst wordt geen formule');

// voortgang: loopt op, telt mee en eindigt bijna op 1
{ const st = []; compare(u(klant), u(klant), S, {}, (s, p, x) => st.push([s, p, x])); assert(st.length >= 5 && st.every((x, i) => x[1] >= 0 && x[1] <= 1 && (!i || x[1] >= st[i - 1][1])) && st[st.length - 1][1] >= .99, 'voortgang loopt alleen op (' + st.map(x => Math.round(x[1] * 100) + '%').join(' ') + ')'); }
