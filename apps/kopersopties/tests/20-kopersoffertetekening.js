// Kopersoffertetekening: bladmaat op 1:50, losse ruimtes, voordeur, balkonhek en optiestaat.
const { uitApp, assert } = require('./_hulp');
const bb = (p) => { const x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; }, rh = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
const pip = (x, y, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
const opp = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const sp = (name, bnr, a, b, c, d, extra = {}) => { const poly = rh(a, b, c, d); return { name, bnr, poly, bb: bb(poly), nr: `${bnr}.${name}`, ...extra }; };
const hek = (a, b, c, d) => { const poly = rh(a, b, c, d); return { c: 'h', z0: 0, z1: 1200, bb: bb(poly), parts: [{ poly }] }; };
const L = { spaces: [], doors: [], facade: [], walls: [], openings: [] }, L2 = { spaces: [], doors: [], facade: [] }, G = { storeys: [{ key: 'A', elev: 0 }, { key: 'B', elev: 3000 }], by: { A: L, B: L2 } }, BUITEN = /balkon|terras/i;
const A = uitApp(['OFMAAT', 'gevelRamen', 'woningKern', 'HEKV', 'hekVlak', 'balkonHek', 'voordeur', 'offerteVak', 'offerteVerdeling', 'offerteVlakken', 'OFKOP', 'OFTUS', 'laagNaam', 'lagenVan', 'laagKort', 'gatMaat', 'isSwingDoor'], { G, BUITEN, bb, pip, polyArea: opp, hoofd: (s) => s[0].toUpperCase() + s.slice(1), OFKOL: 318, OFM: 26, OFSCHAAL: 50, UPB: { pt: 72 / 25.4 }, doorFrame: () => null, spaceAt0: (k, x, y) => G.by[k].spaces.find((q) => !q.gbo && pip(x, y, q.poly)) || null });
// woning 1: woonkamer aan de onderkant, hal erboven; woning 2 ernaast
L.spaces = [sp('woonkamer', '1', 0, 3000, 6000, 9000), sp('hal', '1', 0, 0, 6000, 2900), sp('woonkamer', '2', 6200, 3000, 12000, 9000), sp('hal', '2', 6200, 0, 12000, 2900), sp('gang', '1', 40000, 0, 43000, 3000)];
L2.spaces = [sp('mk-k', '1', 0, 0, 400, 800), sp('gang', '9', 500, 0, 2000, 3000)];
const raam = (x0, x1, y) => ({ t: 'w', z0: 0, z1: 2400, poly: rh(x0, y, x1, y + 150) });
L.doors = [raam(1000, 4000, 9000), raam(7000, 10000, 9000), { t: 'w', z0: 0, z1: 2300, poly: rh(2000, -150, 3000, 0) }];
L.facade = [hek(0, 10500, 6000, 10560), hek(6200, 10500, 12000, 10560), hek(0, 14000, 6000, 14060)];
const k = A.woningKern('A', '1'); assert(k.sps.length === 2 && k.los.length === 1 && k.woon, 'een ruimte die ver van de woning ligt, telt niet mee en wordt gemeld');
assert(A.woningKern('B', '1').los.length === 1 && A.lagenVan('1').length === 1, 'een meterkast op een andere verdieping maakt er geen maisonnette van');
const h = A.balkonHek('A', '1'); assert(h.length === 1 && h[0] === L.facade[0], 'alleen het eigen balkonhek: niet dat van de buren en niet een hek erachter');
const v = A.voordeur('A', '1'); assert(v && v.n[1] < -0.9 && v.c[0] === 2500, 'voordeur: van de hal naar buiten');
const blad = () => { const l = A.offerteVlakken('1'); return A.offerteVerdeling(l.map((q) => q.v), l.map((q) => q.bijgebouw)); }; let o = blad(); assert(o.maat[0] === 'A3' && o.past && o.cel.length === 1, 'past op A3');
L.spaces[0] = sp('woonkamer', '1', 0, 3000, 6000, 14500); o = blad(); assert(o.maat[0] === 'A2' && o.past, 'te lang voor A3 op 1:50: A2');
L.spaces[0] = sp('woonkamer', '1', 0, 3000, 6000, 60000); o = blad(); assert(o.maat[0] === 'A1' && !o.past, 'past ook niet op A1: gemeld');
L.spaces[0] = sp('slaapkamer', '1', 0, 3000, 6000, 5000); L.spaces.push(sp('contour', '1', 0, 0, 6000, 9000, { gbo: true })); assert(!A.woningKern('A', '1').woon && A.offerteVak('A', '1').b[3] === 9000, 'geen woonkamer in het model: de woningcontour bepaalt de omvang');
assert(A.laagKort('05 vijfde verdieping') === '5e' && A.laagKort('00 begane grond') === 'begane grond' && A.laagKort('Zolder') === 'Zolder' && A.laagNaam('01 eerste verdieping') === 'Eerste verdieping', 'naam van de bouwlaag');
// grondgebonden woning: drie bouwlagen, techniekruimte op zolder en een vrijstaande berging in de tuin
G.storeys = [{ key: 'A', elev: 0, name: '00 begane grond' }, { key: 'B', elev: 3000, name: '01 eerste verdieping' }, { key: 'C', elev: 6000, name: '02 zolder' }]; const L3 = { spaces: [sp('cv-ruimte', '1', 200, 200, 1800, 2000)], doors: [], facade: [] }; G.by.C = L3;
L.spaces = [sp('hal', '1', 0, 0, 5400, 2900), sp('woonkamer', '1', 0, 3000, 5400, 10000), sp('berging', '1', 0, 18000, 2500, 21000), sp('woonkamer', '2', 5800, 3000, 11200, 10000)]; L2.spaces = [sp('slaapkamer 1', '1', 0, 0, 5400, 5000), sp('badkamer', '1', 0, 5100, 5400, 9000), sp('slaapkamer 1', '2', 5800, 0, 11200, 5000)];
const vl = A.offerteVlakken('1'); assert(vl.map((q) => q.naam).join('|') === 'Begane grond|Eerste verdieping|Zolder|Berging', 'begane grond, verdieping, zolder en losse berging: ' + vl.map((q) => q.naam).join('|'));
assert(A.woningKern('A', '1').los.length === 0 && A.woningKern('C', '1').sps.length === 1, 'berging in de tuin en techniekruimte op eigen zolder zijn geen fout');
assert(vl.filter((q) => q.vd).length === 1 && vl[0].vd, 'één voordeur, op de begane grond');
o = blad(); assert(o.past && o.cel.length === 4 && o.maat[0] === 'A2', `samen op één blad, de berging schuift op tot naast de woning: ${o.maat[0]}`);
const drie = A.offerteVerdeling([[0, 0, 6000, 10600], [0, 0, 6000, 10600], [0, 0, 6000, 7000]]); assert(drie.maat[0] === 'A2' && drie.cel[1].x === 6700 && drie.cel[2].x === 13400 && drie.cel.every((c) => c.y === 420), 'drie bouwlagen naast elkaar, op dezelfde hoogte');
const breed = A.offerteVerdeling([[0, 0, 12000, 5500], [0, 0, 12000, 5500]]); assert(breed.maat[0] === 'A3' && breed.cel[0].x === breed.cel[1].x && breed.cel[1].y > 6000, 'brede woning: onder elkaar op A3 in plaats van naast elkaar op A2');
