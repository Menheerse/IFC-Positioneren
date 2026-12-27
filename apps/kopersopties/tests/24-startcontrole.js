// Startcontrole: vlag per woning, wat er mist en wie het oplost.
const { uitApp, assert } = require('./_hulp');
const rh = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], S = { key: 'S0', name: '00 begane grond', elev: 0 }, L = { spaces: [], items: [], walls: [] }, G = { storeys: [S], by: { S0: L }, bnrs: ['1'], conflicts: [] }, P = { options: [], underlays: {} };
let x = 0; const ruimte = (name, bnr = '1') => { L.spaces.push({ name, bnr, nr: name, poly: rh(x, 0, x + 3000, 3000), bb: [x, 0, x + 3000, 3000] }); x += 3000; }, punt = (kind, o = {}) => L.items.push({ kind, bnr: '1', x: L.items.length * 500, y: 0, h: 300, ...o });
const A = uitApp(['ergste', 'meerv', 'startWoning'], { G, P, woningKern: () => ({ los: [] }) }), txt = () => A.startWoning('1').l.map((q) => `${q.s}:${q.t}`).join('|');
for (const n of ['woonkamer/keuken', 'badkamer', 'toilet', 'gang']) ruimte(n); punt('wcd-2', { wcd: true }); punt('sch-1', { sw: true }); punt('lp-plafond', { lp: true }); punt('rm'); punt('perilex');
assert(A.startWoning('1').s === 'goed' && !txt(), 'complete woning is groen');
punt('sch-1', { sw: true, x: 500 }); assert(A.startWoning('1').s === 'let' && /dubbel/.test(txt()), 'dubbel punt: oranje'); L.items.pop();
const w = L.spaces.shift(); assert(A.startWoning('1').s === 'fout' && /fout:Geen woonkamer/.test(txt()) && /fout:Geen keuken/.test(txt()), 'zonder woonkamer en keuken: rood'); L.spaces.unshift(w);
ruimte('woonkamer'); assert(/fout:Twee woonkamers/.test(txt()), 'twee woonkamers op één bouwlaag: rood'); L.spaces.pop();
L.items.splice(1, 1); assert(/fout:Geen schakelaars/.test(txt()), 'geen schakelaars: rood');
P.underlays = { a: { linked: true, pb: { 2: 1 } } }; assert(/let:Geen verkooptekening/.test(txt()), 'andere woningen hebben wel een tekening');
