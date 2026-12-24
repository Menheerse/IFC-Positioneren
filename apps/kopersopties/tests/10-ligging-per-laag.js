// Kopersopties: de ligging van een tekening per bouwlaag (maisonnette: twee plattegronden op één blad).
const { assert, uitApp } = require('./_hulp');
const { ulKeep, ulLig } = uitApp(['ulKeep', 'ulLig'], {});
const c = { st: 'S0', s: 17.6, rot: 0, dx: 10, dy: 20, n: 50, page: 3 };
ulKeep(c); assert(ulLig(c, 'S0') === c && ulLig(c, 'S1') === null, 'uitgelijnd op één laag: op de andere laag is er nog geen ligging');
c.ps[3].S1 = { s: 17.6, rot: 0, dx: 500, dy: 20, n: 50 };
assert(ulLig(c, 'S1').dx === 500 && ulLig(c, 'S1').st === 'S1', 'tweede plattegrond op hetzelfde blad: eigen ligging voor de andere laag');
Object.assign(c, ulLig(c, 'S1')); c.dx = 505; ulKeep(c);
assert(ulLig(c, 'S1').dx === 505 && ulLig(c, 'S0').dx === 10, 'verschuiven op de ene laag laat de andere laag staan');
assert(ulLig(c, 'S0', 4) === null, 'ander blad: geen ligging');
const los = { st: 'S0', s: 17.6, dx: 1, dy: 1, los: 1 }; ulKeep(los);
assert(ulLig(los, 'S0') === null && !los.ps && los.pp[1].los === 1, 'alleen in het midden gelegd: telt nog niet als uitgelijnd');
const oud = { st: 'S0', page: 2, s: 17.6, dx: 1, dy: 1, pp: { 1: { s: 17.6, rot: 0, dx: 7, dy: 8, st: 'S2', n: 50 } } };
assert(ulLig(oud, 'S2', 1).dx === 7, 'projectbestand van een oudere versie: opgeslagen ligging per pagina blijft werken');
