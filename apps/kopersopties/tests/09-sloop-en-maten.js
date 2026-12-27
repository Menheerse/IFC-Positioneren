// Kopersopties: na het verwijderen van een wand komt de wand waar hij tegenaan stond vrij, krijgt het deel dat blijft staan
// een kopse kant, en telt de gesloopte wand niet meer mee in de maatvoering.
const { assert, uitApp } = require('./_hulp');
const G = { by: {}, storeys: [{ key: 'S0', elev: 0 }] };
const app = uitApp(['pip', 'bb', 'segDist', 'polyDist', 'polyArea', 'wallAxis', 'demoPoly', 'hull2', 'minRect2', 'wandAs', 'demoHeel', 'doorDicht', 'sloop', 'opInWand', 'rayHit', 'dimsFor', 'spaceAt0', 'spaceAt', 'snap', 'edgeIntervals'],
  { deurenWeg: () => [], G, P: { options: [] }, SLOOP: new WeakMap(), WANDAS: new WeakMap(), OPWAND: new WeakMap(), WANDMAT: {}, optWalls: () => [], wallPoly: () => [], roomRename: () => null, isFree: () => false, doorOps: (L) => L.dops || [], doorRm: () => null, doorFillsGap: () => false, doorByKey: () => null, doorFrame: () => null, doorHost: () => null, fullThick: () => [0, 0],
    demoZ: (o) => ({ zb: o.zb || 0, zt: o.zt ?? 2600, part: !!(o.zb || o.zt) }) });
const { sloop, rayHit, dimsFor, snap, edgeIntervals, bb } = app;
const rh = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// twee slaapkamers (4000 en 2000 breed, 3000 diep) onder een gangwand; de tussenwand staat op x = 4000..4100
const wand = (p, name = 'cellenbeton') => ({ poly: p, bb: bb(p), name, mat: 'cellenbeton', z0: 0, z1: 2600 });
const gang = wand(rh(-100, -100, 6200, 0)), tussen = wand(rh(4000, 0, 4100, 3000)), links = wand(rh(-100, 0, 0, 3000)), rechts = wand(rh(6100, 0, 6200, 3000)), gevel = wand(rh(-100, 3000, 6200, 3100));
const ruimte = (name, p) => ({ name, bnr: 'A', gbo: false, poly: p, bb: bb(p) });
const L = { walls: [gang, tussen, links, rechts, gevel], openings: [], doors: [], spaces: [ruimte('Slaapkamer 1', rh(0, 0, 4000, 3000)), ruimte('Slaapkamer 2', rh(4100, 0, 6100, 3000)), ruimte('Hal', rh(0, -2000, 6100, -100))], edges: [] };
// wandvlakken zoals het model ze geeft: de gangwand is onderbroken waar de tussenwand ertegenaan staat
const vlak = (w, x1, y1, x2, y2, nx, ny) => L.edges.push({ x1, y1, x2, y2, nx, ny, w });
vlak(gang, 0, 0, 4000, 0, 0, 1); vlak(gang, 4100, 0, 6100, 0, 0, 1); vlak(gang, -100, -100, 6200, -100, 0, -1); vlak(tussen, 4000, 0, 4000, 3000, -1, 0); vlak(tussen, 4100, 0, 4100, 3000, 1, 0); vlak(links, 0, 0, 0, 3000, 1, 0); vlak(rechts, 6100, 0, 6100, 3000, -1, 0); vlak(gevel, 0, 3000, 4000, 3000, 0, -1); vlak(gevel, 4100, 3000, 6100, 3000, 0, -1);
G.by.S0 = L; const plek = (x, y) => { const s = snap('S0', x, y, 400); return s && { x: Math.round(s.x), y: Math.round(s.y), n: [Math.round(s.nx), Math.round(s.ny)], w: s.w }; };
const maten = (x, y, dx, dy) => dimsFor({ kind: 'add', st: 'S0', x, y, dx, dy }).map((d) => Math.round(d.d)).sort((a, b) => a - b).join(' ');
const sloopw = (y1, y2, meer = {}) => ({ id: 'w', kind: 'demo', st: 'S0', x1: 4050, y1, x2: 4050, y2, nx: 1, ny: 0, o1: -53, o2: 53, ...meer });

assert(plek(4050, 30).w === tussen, 'zonder sloop: waar de tussenwand staat, klikt een punt op de tussenwand');
assert(maten(2000, 0, 0, 1) === '2000 2000', 'zonder sloop: maat tot de tussenwand');

app.P = { options: [sloopw(0, 3000)] };
let p = plek(4050, 30);
assert(p.w === gang && p.x === 4050 && p.y === 0 && p.n.join() === '0,1', 'wand weg: punt op de gangwand, precies waar de tussenwand stond');
assert(maten(4050, 0, 0, 1) === '2050 4050', 'wand weg: maten lopen door tot de wanden die blijven staan');
assert(maten(2000, 0, 0, 1) === '2000 4100', 'wand weg: ook de maat van een punt ernaast loopt door');
assert(!sloop('S0').edges.some((e) => e.w === tussen), 'op de gesloopte wand zelf is niets meer te plaatsen');
const g = sloop('S0').edges.filter((e) => e.w === gang && e.ny > 0).sort((a, b) => a.x1 - b.x1);
assert(g.length === 1 && Math.abs(g[0].x1 - g[0].x2) > 6050, 'gangwand is weer één doorlopend vlak');
assert(edgeIntervals('S0', g[0]).length === 1, 'wanduitslag: geen onderbreking meer op de plek van de gesloopte wand');
assert(plek(4050, -130).n.join() === '0,-1', 'aan de kant van de hal verandert er niets');

app.P = { options: [sloopw(1200, 3000)] };
p = plek(4050, 1230);
assert(p.w === tussen && p.y === 1200 && p.n.join() === '0,1', 'wand deels weg: punt op de kopse kant van het deel dat blijft staan');
assert(plek(4110, 600).w === tussen && plek(4110, 600).x === 4100, 'wand deels weg: op het blijvende deel kan het nog');
assert(maten(4100, 600, 1, 0) === '600 600', 'wand deels weg: maat tot het einde van het blijvende deel');
assert(plek(4050, 30) && plek(4050, 30).w === tussen, 'wand deels weg: waar de wand nog staat, blijft de gangwand bezet');

app.P = { options: [sloopw(0, 3000, { zb: 900, zt: 1500 })] };
assert(plek(4110, 600).w === tussen && maten(2000, 0, 0, 1) === '2000 2000', 'alleen een sparing: de wand telt gewoon mee');

// sparing van een raam die ver de kamer in steekt
app.P = { options: [] }; const raam = rh(1000, 1500, 2200, 3400); L.dops = [{ poly: raam, d: { key: 'r' } }];
assert(Math.round(rayHit('S0', 15, 2000, 1, 0)) === 3985, 'sparing van een raam die de kamer in steekt: de maat loopt door tot de wand');
L.dops = [{ poly: rh(5000, -900, 5900, 800), d: { key: 'd' } }];
assert(rayHit('S0', 4500, 400, 1, 0) === 1600, 'sparing van een deur in de gangwand: geen maat tot midden in de kamer');
