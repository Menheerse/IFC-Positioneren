// Grondgebonden woningen: bouwnummer uit een groep, hoogtelijnen onder een schuin dak en losse draaicirkels.
const fs = require('fs'), path = require('path'); const { assert } = require('./_hulp');
const src = fs.readFileSync(path.join(__dirname, '..', 'ifc-lezer.js'), 'utf8'), fn = (n) => new Function(src.match(new RegExp('function ' + n + '[\\s\\S]*?\\n}\\n'))[0] + ';return ' + n + ';')();
const groep = new Function(src.match(/const bnrGroep = .*\n/)[0] + ';return bnrGroep;')();
assert(groep('Model Group:22 indeling type BG sp BWNR 41:1696699') === '41' && groep('Bouwnummer A12') === 'A12', 'bouwnummer uit de naam van een groep');
assert(groep('Model Group:22 indeling type BG:326619') === '' && groep('Gebruiksoppervlakte') === '', 'een andere groep geeft geen bouwnummer');
// dak loopt over 3 m op van 1000 naar 4000: twee driehoeken
const dak = [0, 0, 1000, 5000, 0, 1000, 5000, 3000, 4000, 0, 0, 1000, 5000, 3000, 4000, 0, 3000, 4000], l = fn('hoogteLijnen')(dak, 0, (v) => v);
assert(l.map((q) => q[0]).join() === '1500,2100,2600', 'elke hoogte één doorgaande lijn');
assert(l[0][2] === 500 && l[0][4] === 500 && Math.abs(l[0][3] - l[0][1]) === 5000, '1500 mm ligt 500 mm uit de lage kant, over de volle breedte');
assert(fn('hoogteLijnen')([0, 0, 2600, 5000, 0, 2600, 5000, 3000, 2600], 0, (v) => v).length === 0, 'een vlak plafond geeft geen lijnen');
const boog = [[0, 0]]; for (let i = 0; i <= 12; i++) boog.push([780 * Math.cos(i * Math.PI / 24), 780 * Math.sin(i * Math.PI / 24)]);
const deur = () => ({ t: 'd', z0: 0, z1: 2300, poly: [[0, -100], [780, -100], [780, 50], [0, 50]] }), d = deur(), ver = deur(); ver.poly = ver.poly.map(([x, y]) => [x + 5000, y]);
assert(fn('draaiLos')([d, ver], [{ poly: boog, z0: 0 }]) === 1 && d.poly === boog && ver.poly.length === 4, 'losse draaicirkel hoort bij de deur ernaast');
