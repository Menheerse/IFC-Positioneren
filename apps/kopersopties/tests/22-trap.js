// Treden van een trap uit de driehoeken van de vorm.
const fs = require('fs'), path = require('path'); const { assert } = require('./_hulp');
const src = fs.readFileSync(path.join(__dirname, '..', 'ifc-lezer.js'), 'utf8'), treden = new Function(src.match(/function trapTreden[\s\S]*?\n}\n/)[0] + ';return trapTreden;')();
const vlak = (x0, y0, x1, y1, z) => [x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z], wandje = (x, y0, y1, z0, z1) => [x, y0, z0, x, y1, z0, x, y1, z1, x, y0, z0, x, y1, z1, x, y0, z1];
const m = []; for (let i = 0; i < 14; i++) m.push(...vlak(i * 220, 0, i * 220 + 250, 900, 200 * (i + 1)), ...vlak(i * 220, 0, i * 220 + 250, 900, 200 * (i + 1) - 40), ...wandje(i * 220, 0, 900, 200 * i, 200 * (i + 1)));
const t = treden([m], (v) => v); assert(t && t.t.length === 14 && t.z0 === 0 && t.z1 === 2800, 'elke trede één keer, ook als hij dikte heeft');
assert(t.t[0].z === 200 && t.t[13].z === 2800 && t.t[13].c[0] > t.t[0].c[0], 'van onder naar boven');
assert(t.t[0].r.length === 4, 'alleen de randen, niet de diagonaal van de driehoeken');
assert(treden([[...vlak(0, 0, 3000, 3000, 0), ...vlak(0, 0, 3000, 3000, 200)]], (v) => v) === null, 'een plaat of bordes is geen trap');
