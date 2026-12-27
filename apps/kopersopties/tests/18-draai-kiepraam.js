// Draairuimte van een draai-kiepraam herkennen en het symbool voor de plattegrond.
const fs = require('fs'), path = require('path'); const { uitApp, assert } = require('./_hulp');
const src = fs.readFileSync(path.join(__dirname, '..', 'ifc-lezer.js'), 'utf8'), vorm = new Function(src.match(/function kiepVorm[\s\S]*?\n}\n/)[0] + ';return kiepVorm;')();
// scharnier op (sx, 0), gevel langs x, binnen = kant van y; gedraaid over hoek g
const maak = (z, binnen, g = 0, diep = 630, r = 1000) => { const R = ([x, y]) => [x * Math.cos(g) - y * Math.sin(g), x * Math.sin(g) + y * Math.cos(g)]; const boog = [[0, 0]]; for (let i = 0; i <= 12; i++) { const w = i * Math.PI / 24; boog.push([z * r * Math.cos(w), binnen * r * Math.sin(w)]); }
  return [{ poly: [[0, 0], [z * r, 0], [z * r, binnen * diep], [0, binnen * diep]].map(R) }, { poly: boog.map(R) }]; };
for (const [z, b, g] of [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0.2]]) { const k = vorm(maak(z, b, g)); const t = [z * Math.cos(g), z * Math.sin(g)], n = [-b * Math.sin(g), b * Math.cos(g)];
  assert(k && Math.hypot(...k.H) < 1 && Math.abs(k.r - 1000) < 1 && Math.hypot(k.t[0] - t[0], k.t[1] - t[1]) < 0.01 && Math.hypot(k.n[0] - n[0], k.n[1] - n[1]) < 0.01, `scharnier, gevel en binnenkant kloppen (${z}, ${b}, ${g})`); }
assert(vorm([maak(1, 1)[1]]) === null, 'alleen een kwartcirkel (binnendeur) is geen draai-kiepraam');
assert(vorm([maak(1, 1)[0], maak(1, 1)[0]]) === null, 'twee rechthoeken zijn geen draai-kiepraam');
const A = uitApp(['isSwingDoor', 'kiepPad'], { bb: () => [] });
const d = { t: 'd', z0: 0, z1: 2400, poly: Array.from({ length: 14 }, (_, i) => [i, 0]) };
assert(A.isSwingDoor(d) && !A.isSwingDoor({ ...d, kiep: {} }), 'een draai-kiepraam krijgt geen draaicirkel');
const q = A.kiepPad({ kiep: { H: [100, 0], t: [1, 0], n: [0, 1], r: 1000 } });
assert(q.kiep === 'M100 0L600 180L1100 0' && q.draai.startsWith('M100 0L1084 180M1100 0L'), 'raam op een kier en de kiepstand als driehoek');
