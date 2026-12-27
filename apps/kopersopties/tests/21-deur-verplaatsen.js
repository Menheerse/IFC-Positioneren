// Deur verplaatsen langs de wand: ruimte, stroken, wandvlakken, maten en dozen naast het nieuwe gat.
const { uitApp, assert } = require('./_hulp');
const bb = (p) => { const x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; }, rh = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
const pip = (x, y, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
const wand = (a, b, c, d, extra = {}) => { const poly = rh(a, b, c, d); return { t: 'w', name: 'Wand', mat: 'metalstud', poly, bb: bb(poly), ...extra }; };
// wand langs x van 0 tot 6000 (dikte 100), haakse wanden op 0 en 6000; deur 1000 breed op 1500..2500
const L = { walls: [wand(0, 0, 1500, 100), wand(2500, 0, 6000, 100), wand(-100, -3000, 0, 3000), wand(6000, -3000, 6100, 3000)], openings: [], doors: [], items: [], edges: [], spaces: [] }, G = { storeys: [{ key: 'S', elev: 0 }], by: { S: L }, items: new Map() }, P = { options: [] };
for (const w of L.walls) for (let i = 0; i < 4; i++) { const a = w.poly[i], b = w.poly[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; if (pip((a[0] + b[0]) / 2 + nx * 3, (a[1] + b[1]) / 2 + ny * 3, w.poly)) { nx = -nx; ny = -ny; } L.edges.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], nx, ny, w }); }
const d = { t: 'd', key: 'D1', name: 'Deur', z0: 0, z1: 2300, poly: rh(1500, 0, 2500, 100) }, fr = { c: [2000, 50], t: [1, 0], n: [0, 1], hw: 500, th: 100 }; L.doors = [d];
const A = uitApp(['deurStroken', 'doorMirror', 'deurPunt', 'DEURWEG', 'deurenWeg', 'strookPoly', 'deurMee', 'schuifPoly', 'deurRuimte', 'deurPunten', 'SLOOP', 'demoHeel', 'doorDicht', 'sloop', 'rayHit', 'doorHit', 'DOORMARGE'], { L, G, P, bb, pip, segDist: () => [0, 0, 0], doorByKey: () => d, doorFrame: () => fr, deurDikte: () => [-50, 50], doorHost: () => ({ w: L.walls[0], mat: 'metalstud' }), doorOps: () => [{ poly: d.poly, d }], opInWand: (l, op) => op, optWalls: () => [], doorRm: () => null, doorFillsGap: () => false, demoZ: () => ({}), wandAs: () => ({}), doorSwitches: () => [], BOXW: () => 71, BOXH: () => 71 });
const str = (q) => JSON.stringify(q);
assert(str(A.deurStroken(375, 500)) === '{"vul":[[-500,-125]],"gat":[[500,875]],"nw":[-125,875]}', 'gedeeltelijk opschuiven: strook dicht en strook erbij');
assert(str(A.deurStroken(-1500, 500)) === '{"vul":[[-500,500]],"gat":[[-2000,-1000]],"nw":[-2000,-1000]}', 'helemaal naast het oude gat');
const m = A.deurRuimte('S', d); assert(m.l === 1500 && m.r === 3500, `ruimte tot de hoeken: ${m.l} en ${m.r}`);
assert(str(A.deurPunt(fr, [1500, 50], { fh: true, dv: 300 })) === '[2800,50]', 'spiegelen en schuiven samen');
const it = { uid: 'w1', kind: 'wcd-1', x: 3200, y: 100, dx: 0, dy: 1, h: 300 }; L.items = [it, { ...it, uid: 'w2', x: 5000 }];
assert(A.doorHit({ st: 'S', x: 3200, y: 100, dx: 0, dy: 1, h: 300, sym: 'wcd-1' }) === null && !!A.doorHit({ st: 'S', x: 1600, y: 100, dx: 0, dy: 1, h: 300, sym: 'wcd-1' }), 'zonder verplaatsing telt de oude plek');
const o = { id: 'o1', kind: 'door', st: 'S', ref: 'D1', fh: false, fs: false, dv: 1200 }; P.options.push(o);
assert(!!A.doorHit({ st: 'S', x: 3200, y: 100, dx: 0, dy: 1, h: 300, sym: 'wcd-1' }) && A.doorHit({ st: 'S', x: 1600, y: 100, dx: 0, dy: 1, h: 300, sym: 'wcd-1' }) === null, 'na verplaatsen telt de nieuwe plek');
assert(str(A.deurPunten('S', d, o).inGat.map((q) => q.uid)) === '["w1"]', 'wcd in het nieuwe deurgat wordt gemeld, die ernaast niet');
const S = A.sloop('S'), boven = S.edges.filter((e) => e.ny > 0.9 && Math.abs(e.y1 - 100) < 1).map((e) => [Math.min(e.x1, e.x2), Math.max(e.x1, e.x2)]).sort((a, b) => a[0] - b[0]);
assert(str(boven) === '[[0,1500],[1500,2500],[2500,2700],[3700,6000]]', 'wandvlak: oude gat dicht, nieuw gat open');
assert(S.weg(L.walls[1], 3000, 50) && !S.weg(L.walls[1], 4500, 50), 'de wand is weg in het nieuwe gat');
P.options.push({ ...o, id: 'o2' }); P.options.length = 0; assert(A.sloop('S').edges.length === L.edges.length, 'optie weg: de wand is weer zoals in het model');
