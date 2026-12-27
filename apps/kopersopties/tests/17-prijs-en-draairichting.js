// Prijs per soort verplaatsing (wandpunt, plafondlichtpunt, rookmelder) en de draairichting uit de naam van het kozijn.
const fs = require('fs'), path = require('path'); const { uitApp, assert } = require('./_hulp');
{
  const CAT = [{ key: 'move', role: 'move', code: '3.01', desc: 'Verplaatsen wand elektrapunt', price: 100 }, { key: 'move~2', role: 'move', code: '3.02', desc: 'Verplaatsen van een plafondlichtpunt', price: 125 }, { key: 'move~3', role: 'move', code: '3.04', desc: 'Verplaatsen van een rookmelder', price: 130 }];
  const O = (n, ck) => Array.from({ length: n }, (_, i) => ({ id: ck + i, bnr: 'A', role: 'move', kind: 'move', ck }));
  const P = { options: [...O(5, 'move'), ...O(4, 'move~2'), ...O(1, 'move~3')] };
  const A = uitApp(['C', 'entry', 'moveEntryFor', 'optCode', 'optPrice', 'calc'], { CAT, P, UI: {}, ROLES: { move: 'Verplaatsen' }, descendants: () => [], optById: () => null, eur: String, isExample: () => false, sluitDate: () => '', bwAllowed: () => false, optTag: () => '', optLabel: () => '' });
  const c = A.calc('A');
  assert(c.lines.map((l) => `${l.n}x${l.code}@${l.p}`).join(' ') === '5x3.01@100 4x3.02@125 1x3.04@130' && c.total === 1130, 'elke soort verplaatsing heeft een eigen regel en prijs');
  assert(A.optPrice(P.options[5]) === 125, 'prijs van één verplaatst lichtpunt');
  CAT.push({ key: 'staffel', role: 'staffel', code: '3.03', desc: 'Verplaatsen 5 of meer', price: 400, vanaf: 5 });
  assert(A.calc('A').lines.map((l) => `${l.n}x${l.code}`).join(' ') === '4x3.02 1x3.03 1x3.04', 'de staffel telt de wandpunten; lichtpunt en rookmelder houden hun eigen prijs');
  CAT.length = 1; for (const o of P.options) o.ck = 'move';
  assert(A.calc('A').total === 1000, 'lijst met één verplaatsoptie: alles op die regel');
}
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'ifc-lezer.js'), 'utf8'), draai = new Function(src.match(/function draaiUitNaam[\s\S]*?\n}\n/)[0] + ';return draaiUitNaam;')();
  // kozijn 1000 x 120 langs x; het blad ligt aan de kant van +y, dus de deur opent naar +y
  const maak = (naam, y0, y1) => [{ t: 'w', name: naam, z0: 0, z1: 2380, poly: [[0, 0], [1000, 0], [1000, 120], [0, 120]] }, { t: 'd', name: 'Blad:Blad:1', z0: 30, z1: 2340, poly: [[40, y0], [960, y0], [960, y1], [40, y1]] }];
  const hoek = (d) => { const xs = d.poly.map((p) => p[0]), ys = d.poly.map((p) => p[1]), v = d.poly[d.poly.length - 1]; return { ver: Math.max(...ys) > 900 ? '+y' : Math.min(...ys) < -700 ? '-y' : '', schar: v[0] < 500 ? 'x0' : 'x1', n: d.poly.length }; };
  let l = maak('Kozijn 926 L:4362329', 78, 118); assert(draai(l) === 1 && JSON.stringify(hoek(l[1])) === '{"ver":"+y","schar":"x1","n":14}' && l[1].koz === l[0].poly, 'L, opent naar +y: scharnieren links voor wie aan die kant staat (x = 960)');
  l = maak('Kozijn 926 R:4362329', 78, 118); draai(l); assert(hoek(l[1]).schar === 'x0', 'R: scharnieren aan de andere kant');
  l = maak('Kozijn 926 L', 2, 42); draai(l); assert(hoek(l[1]).ver === '-y' && hoek(l[1]).schar === 'x0', 'blad aan de andere kant van het kozijn: opent daarheen, links blijft links');
  l = maak('Kozijn 926', 78, 118); assert(draai(l) === 0 && l[1].poly.length === 4, 'zonder L of R in de naam verandert er niets');
}
