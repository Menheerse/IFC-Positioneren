/* IFC-lezer (STEP, IFC2x3/IFC4) voor de kopersoptietool. Draait in een Web Worker.
   Haalt alleen op wat de plattegrond nodig heeft: verdiepingen, wand-/elementcontouren,
   openingen, ruimtes met bouwnummer, elektrapunten en Dalux-blokken. Alle maten naar mm.
   Het bestand wordt als bytes gelezen en geïndexeerd door de kern (IFC.scan uit src/core.js, staat vóór dit script);
   een entiteit wordt pas ontleed als hij nodig is. Zo hoeft een groot model niet eerst helemaal als tekst in het geheugen. */
'use strict';
let post = (o) => self.postMessage(o);
const IN_WORKER = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
if (!IN_WORKER) {
  // zelfde lezer in de hoofdthread, voor omgevingen waar Web Workers niet mogen
  let queue = Promise.resolve();
  window.__ifcParse = (file, id, cb) => { const run = queue.then(() => parseOne(file, id, cb)); queue = run.catch(() => {}); return run; };
  const parseOne = async (file, id, cb) => {
    post = cb;
    const bytes = new Uint8Array(await file.arrayBuffer());
    await new Promise((r) => setTimeout(r, 30));
    const m = new Model(bytes, id); const out = m.extract(DEFAULT_RULES); out.name = file.name; return out;
  };
  // bibliotheek-IFC: alleen de vormen van de objecten, niet als model in de plattegrond
  // vormen (driehoeken met kleur) van de objecten in een bibliotheek, voor de 3D-weergave: Map van representatie naar [{ kleur, naam, tri }]
  window.__ifcVorm = (lib) => {
    const txt = "ISO-10303-21;\nHEADER;\nFILE_SCHEMA(('IFC2X3'));\nENDSEC;\nDATA;\n" + Object.entries(lib.geo || {}).map(([k, v]) => `#${k}=${v};`).join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
    const p0 = post; post = () => {}; try { return new Model(new TextEncoder().encode(txt), 0).vormen(lib); } finally { post = p0; }
  };
  // eigenschappen van één element, pas gelezen als erom gevraagd wordt: alleen de benodigde regels uit het bestand
  window.__ifcEig = async (src, id) => {
    const { file, S, E } = src; const mem = new Map();
    const get = (q) => { if (!q || !S[q]) return Promise.resolve(null); let p = mem.get(q); if (!p) mem.set(q, p = file.slice(S[q], E[q]).text().then((t) => { const eq = t.indexOf('='), k = t.indexOf('(', eq); return { t: t.slice(eq + 1, k).trim().toUpperCase(), a: parseArgs(t.slice(k + 1, t.lastIndexOf(')'))) }; })); return p; };
    const str = (v) => (v == null ? '' : typeof v === 'object' ? '' : String(v)); const el = await get(id); if (!el) return null;
    const ty = await get(src.ty && src.ty[id]);
    const out = { klasse: el.t, guid: str(el.a[0]), naam: str(el.a[2]), type: ty ? str(ty.a[2]) : '', objecttype: str(el.a[4]), tag: str(el.a[7]), sets: [] };
    const eigen = (src.ps && src.ps[id]) || []; const ids = [...eigen, ...((ty && Array.isArray(ty.a[5]) && ty.a[5]) || []).map((r) => r && r.r)]; const seen = new Set();
    for (const [i, s] of (await Promise.all(ids.map(get))).entries()) {
      if (!s) continue; const naam = str(s.a[2]); const rows = [];
      if (s.t === 'IFCPROPERTYSET') { for (const q of await Promise.all((s.a[4] || []).map((r) => get(r.r)))) { if (!q) continue;
        const v = q.t === 'IFCPROPERTYSINGLEVALUE' ? q.a[2] : q.t === 'IFCPROPERTYENUMERATEDVALUE' ? (q.a[2] || []).join(', ') : q.t === 'IFCPROPERTYLISTVALUE' ? (q.a[2] || []).join(', ') : null; if (v != null && v !== '' && typeof v !== 'object') rows.push([str(q.a[0]), v]); } }
      else if (s.t === 'IFCELEMENTQUANTITY') { for (const q of await Promise.all((s.a[5] || []).map((r) => get(r.r)))) if (q && typeof q.a[3] === 'number') rows.push([str(q.a[0]), q.a[3]]); }
      if (!rows.length) continue; const k = naam + JSON.stringify(rows); if (seen.has(k)) continue; seen.add(k); out.sets.push({ naam, type: i >= eigen.length, rows });
    }
    return out;
  };
  window.__ifcLib = (file) => { const run = queue.then(async () => { post = () => {}; const out = new Model(new Uint8Array(await file.arrayBuffer()), 0).library(); out.name = file.name; return out; }); queue = run.catch(() => {}); return run; };
}
if (IN_WORKER) self.onmessage = async (e) => {
  const { file, rules, id } = e.data;
  try {
    post({ type: 'progress', id, msg: 'Bestand lezen', pct: 2 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const m = new Model(bytes, id);
    const out = m.extract(rules || DEFAULT_RULES);
    out.name = file.name;
    self.postMessage({ type: 'done', id, model: out }, [out.off.S.buffer, out.off.E.buffer]);
  } catch (err) {
    post({ type: 'error', id, message: String((err && err.message) || err) });
  }
};

/* ---------- herkenningsregels (eerste match wint) ---------- */
const DEFAULT_RULES = [
  { re: 'switch[ _]bimetal', kind: 'th', misc: 1 }, // de thermostaat in de Stabicad-bibliotheek
  { re: 'wipper|inbouwdoos|afdekraam|afdekplaat|blindplaat|bimetal|DaluxIdBlock|sokkel|lasdoos|kabeldoos|pvc[\\s_-]*bui[sz]|mantelbuis|installatiebuis|kabelgoot|kabelbaan', kind: 'ignore' },
  // aansluitpunten waarbij het typekenmerk achter de dubbele punt zegt waar de leiding voor is (Connection Point_Wired...:th)
  { re: 'connection[ _]point[ _]wired[^:]*:data\\b', kind: 'data', misc: 1 },
  { re: 'connection[ _]point[ _]wired[^:]*:cai\\b', kind: 'cai', misc: 1 },
  { re: 'connection[ _]point[ _]wired[^:]*:th\\b', kind: 'th', misc: 1 },
  { re: 'connection[ _]point[ _](not[ _])?wired[^:]*:zonw\\b', kind: 'zonw', misc: 1 },
  { re: 'connection[ _]point[ _]not[ _]wired[^:]*:(mk|wd|wm|ll|data|cai|th)\\b', kind: 'll', misc: 1 },
  // zonder typekenmerk ('Default')
  { re: 'connection[ _]point[ _]not[ _]wired', kind: 'll', misc: 1 },
  { re: 'connection[ _]point[ _]3p-', kind: 'ap3', misc: 1 },
  { re: 'connection[ _]point[ _]1p-', kind: 'ap', misc: 1 },
  { re: 'connection[ _]point[ _]outdoor[ _]lighting', kind: 'gk', misc: 1 },
  { re: 'ventilation valve.*_in\\b|valve_mepcontent_productcode_in|toevoerventiel|ventiel.*toevoer|inblaasventiel|luna s\\d|dvscp', kind: 'mv-in', mv: 1, ceil: 1 },
  { re: 'ventilation valve|afvoerventiel|afzuigventiel|ventiel.*afvoer|luna e\\d|dvsc\\d|air terminal', kind: 'mv-out', mv: 1, ceil: 1 },
  { re: 'rookmelder|smoke detector|smoke alarm|detector[_ -](?:smoke|flue[ _]gas)|rook-?/?warmtemelder', kind: 'rm', ceil: 1 },
  { re: 'thermostaat|thermostat|ruimtevoeler|klokthermostaat', kind: 'th', misc: 1 },
  { re: 'co2|co₂|co 2', kind: 'co2', misc: 1 },
  { re: 'wtw|ventilatieschakelaar|standenschakelaar|3-standen|bedieningsschakelaar ventilatie|mv-schakelaar|bedieningspaneel', kind: 'wtw', misc: 1 },
  { re: 'videofoon|intercom|binnenpost|huistelefoon', kind: 'vf', misc: 1 },
  { re: 'beldrukker|deurbel|push-button[ _]wall|belknop|bel drukker', kind: 'bel', misc: 1 },
  { re: 'central earth|centraal aardpunt', kind: 'aard', misc: 1 },
  { re: '(?:^|[ _])bell(?:[ _]|$)', kind: 'gong', misc: 1 },
  { re: 'data-?cat|cat ?6|\\butp\\b|connection[ _]point[ _]data|data-aansluiting|data aansluiting|datapunt|signaalleiding', kind: 'data', misc: 1 },
  { re: 'bewegingsmelder|aanwezigheidsdetector|\\bpir\\b', kind: 'bm', misc: 1, ceil: 1 },
  { re: 'melder|sensor|detector', kind: 'ignore' },
  { re: 'wandlichtpunt|wandarmatuur|wall light|lighting fixture_wall|wandlamp|wandverlichting', kind: 'lp-wand', lp: 1 },
  { re: 'centraald|centraaldoos|plafondlichtpunt|plafonddoos|connection[ _]point[ _]lighting|lichtpunt|armatuur|lighting fixture|downlight|inbouwspot|noodverlichting', kind: 'lp-plafond', lp: 1, ceil: 1 },
  { re: '(\\bcee\\b|cee-?form|krachtstroom).*(waterdicht|ip4\\d|ip5\\d|ip6\\d)|(waterdicht|ip4\\d|ip5\\d|ip6\\d).*(\\bcee\\b|cee-?form)', kind: 'cee-sw' },
  { re: '\\bcee\\b|cee-?form|krachtstroom(?!.*perilex)', kind: 'cee' },
  { re: 'perilex.*(400|3[\\s-]?fase|3f\\b|krachtstroom)|(400 ?v|3[\\s-]?fase|krachtstroom).*perilex|kookaansluiting.*(400|3[\\s-]?fase)', kind: 'kook3f' },
  { re: 'perilex', kind: 'perilex' },
  { re: '\\b3611\\b', kind: 'wcd-mk' },
  { re: '(waterproof|spatwaterdicht|ip4\\d|ip5\\d).*(2f|2-voudig|dubbel|duo)|(2f|2-voudig|dubbel|duo).*(waterproof|spatwaterdicht|ip4\\d|ip5\\d)', kind: 'wcd-2-sw', wcd: 1 },
  { re: 'waterproof|spatwaterdicht|ip4\\d|ip5\\d|klapdeksel|with lid', kind: 'wcd-1-sw', wcd: 1 },
  { re: 'compact|2f with earth 3|((?:^|[^0-9a-z])2\\s*-?\\s*(?:f|v|vd|voud(?:ige?)?)(?![a-z])|tweevoudig|dubbel|duo).*(boven elkaar|onder elkaar|verticaal)|(boven elkaar|onder elkaar|verticaal).*((?:^|[^0-9a-z])2\\s*-?\\s*(?:f|v|vd|voud(?:ige?)?)(?![a-z])|tweevoudig|dubbel|duo)', kind: 'wcd-2v', wcd: 1 },
  { re: '2 flush-fit|2x doos|2 x doos|2 losse|(?:2|twee) elementen', kind: 'wcd-2x', wcd: 1 },
  { re: '(?:^|[^0-9a-z])4\\s*-?\\s*(?:f|v|vd|voud(?:ige?)?)(?![a-z])|viervoudig', kind: 'wcd-4', wcd: 1 },
  { re: '(?:^|[^0-9a-z])3\\s*-?\\s*(?:f|v|vd|voud(?:ige?)?)(?![a-z])|drievoudig', kind: 'wcd-3', wcd: 1 },
  { re: '(?:^|[^0-9a-z])2\\s*-?\\s*(?:f|v|vd|voud(?:ige?)?)(?![a-z])|tweevoudig|duo|dubbel', kind: 'wcd-2', wcd: 1 },
  { re: '(?:^|[^0-9a-z])1\\s*-?\\s*(?:f|v|vd|voud(?:ige?)?)(?![a-z])|eenvoudig|enkel|socket|wcd|wandcontactdoos|stopcontact', kind: 'wcd-1', wcd: 1 },
  { re: 'serie|series|2-way|wissel|intermediate|kruis', kind: 'sch-2', sw: 1 },
  { re: 'switch|schakelaar', kind: 'sch-1', sw: 1 },
];
// aansluitingen in een W-model, voor de keukentekening (eerste match wint). Een muurplaat zegt meestal niet of het koud of warm water is
const WRULES = [
  [/ventiel|lucht|radiator|brandblus|hemelwater|spatwater|waterdicht|waterproof|verwarming|koeling|wasautomaat|wasmachine/i, ''],
  [/vaatwas|\bvwm\b|v\.w\.m/i, 'w-vw'],
  [/(muurplaat|wandplaat|tappunt|aansluit|kraan|water).*\b(warm|hot|ww)\b|\b(warm|hot|ww)[ _-]?(muurplaat|wandplaat|tappunt|aansluit|kraan|tapwater|water)/i, 'w-warm'],
  [/(muurplaat|wandplaat|tappunt|aansluit|kraan|water).*\b(koud|cold|kw)\b|\b(koud|cold|kw)[ _-]?(muurplaat|wandplaat|tappunt|aansluit|kraan|tapwater|water)/i, 'w-koud'],
  [/muurplaat|wandplaat|tappunt|tapkraan|hoekstopkraan|(tap)?water\s?-?aansluit|aansluit\w* (tap)?water|wall ?plate/i, 'w-water'],
  [/(afvoer|riool|riolerings?|lozings?)\s?-?(aansl|punt)|aansl\w* (afvoer|riool)|\bsifon\b|(bocht|knie|elbow|bend)\b.*\b(32|40|50)\s?mm/i, 'w-afvoer'],
];
const WTYPES = ['IFCFLOWTERMINAL', 'IFCFLOWFITTING', 'IFCFLOWCONTROLLER', 'IFCBUILDINGELEMENTPROXY', 'IFCDISTRIBUTIONELEMENT', 'IFCDISTRIBUTIONFLOWELEMENT', 'IFCSANITARYTERMINAL', 'IFCWASTETERMINAL', 'IFCPIPEFITTING', 'IFCVALVE'];
const WCDWORD = /socket|wcd|stopcontact|wandcontactdoos|outlet|3611/i;
const ELEC_TYPES = new Set(['IFCUNITARYCONTROLELEMENT', 'IFCSENSOR', 'IFCCONTROLLER', 'IFCACTUATOR', 'IFCALARM', 'IFCFLOWINSTRUMENT', 'IFCFLOWTERMINAL', 'IFCBUILDINGELEMENTPROXY', 'IFCFLOWCONTROLLER', 'IFCOUTLET', 'IFCSWITCHINGDEVICE',
  'IFCELECTRICAPPLIANCE', 'IFCCOMMUNICATIONSAPPLIANCE', 'IFCAUDIOVISUALAPPLIANCE', 'IFCDISTRIBUTIONCONTROLELEMENT', 'IFCDISTRIBUTIONELEMENT', 'IFCFLOWFITTING', 'IFCDISTRIBUTIONFLOWELEMENT',
  'IFCLIGHTFIXTURE', 'IFCLAMP', 'IFCJUNCTIONBOX', 'IFCAIRTERMINAL']); // IFC4 heeft eigen klassen voor armaturen, centraaldozen en ventielen
const SOLID_TYPES = new Set(['IFCWALL', 'IFCWALLSTANDARDCASE', 'IFCWALLELEMENTEDCASE', 'IFCCOLUMN', 'IFCCOLUMNSTANDARDCASE',
  'IFCMEMBER', 'IFCMEMBERSTANDARDCASE', 'IFCPLATE', 'IFCPLATESTANDARDCASE', 'IFCCURTAINWALL']);

// eigenschap met het bouwnummer; er mag een ILS-nummer of een bedrijfscode voor staan (bijv. '1.2 Bouwnummer' of 'ABC_Bouwnummer')
const BNRNAAM = /^(?:[\d.]+\s+)?(?:[a-z]{2,5}_)?(?:bouwnummer|bouwnr\.?|bwnr\.?|bnr|woningnummer|kavelnummer)$/i;
// brandwerendheid van een wand als tekst ('60', 'EI 60'); leeg, 0, nee of n.v.t. = geen eis
function brandTekst(v) { if (v === true) return 'ja'; const t = String(v == null || v === false ? '' : v).replace(/^[\s`'"]+|[\s`'"]+$/g, ''); return /^(0+([.,]0+)?(\s?min\w*\.?)?|-+|x|\?|nee|no|none|geen|false|n\.?\s*v\.?\s*t\.?)$/i.test(t) ? '' : t; }
const bnrUit = (p) => { for (const key in p) { if (p[key] == null || p[key] === '' || !BNRNAAM.test(key.split('.').pop()) && !BNRNAAM.test(key.slice(key.indexOf('.') + 1))) continue; return p[key]; } return ''; };
// een bouwnummer als 0.03 of 2.10 staat soms als getal in het model: overal evenveel cijfers achter de punt
// bouwnummer in de naam van een groep of zone, bijv. 'Model Group:22 indeling type BG BWNR 43:326619' of 'Bouwnummer 12'
const bnrGroep = (t) => { const m = /(?:^|[^a-z])(?:bouwnummer|bouwnr|bwnr|bnr|woningnummer|kavelnummer|kavel)[\s._:-]*([a-z]{0,2}\d[\w.]*)/i.exec(String(t || '').replace(/:\d{4,}$/, '')); return m ? m[1].replace(/\.+$/, '') : ''; };
function bnrTekst(l) { const nr = l.filter((v) => typeof v === 'number'); let d = 0; for (const v of nr) { const t = String(Math.round(v * 1e6) / 1e6); d = Math.max(d, t.includes('.') ? t.length - t.indexOf('.') - 1 : 0); } return (v) => (typeof v === 'number' ? v.toFixed(Math.min(d, 4)) : String(v == null ? '' : v).trim()); }
/* Soms is het bouwnummer alleen het nummer binnen de verdieping (04) en staat het hele nummer in het ruimtenummer (5.04.09). Dan wordt het 5.04.
   Alleen als hetzelfde korte nummer echt op meer verdiepingen een andere woning is: er staat op elk van die verdiepingen een woonkamer. Bij een
   maisonnette is dat niet zo, daar blijft het nummer uit het model staan. */
function bnrVolledig(sp) {
  const deel = (x) => { const b = String(x.bnr || ''), m = /^\d{1,3}$/.test(b) && [x.rnr, x.nr].map((t) => String(t || '').trim().match(/^(\d{1,2})\.(\d{1,3})\.\w*$/)).find((q) => q && q[2] === b); return m ? `${m[1]}.${b}` : ''; };
  const per = new Map(); for (const x of sp) { x.vol = deel(x); if (!x.vol) continue; let g = per.get(x.bnr); if (!g) per.set(x.bnr, g = { alle: new Set(), woon: new Set() }); g.alle.add(x.vol); if (/woon|living/i.test(x.name)) g.woon.add(x.vol); }
  const meer = [...per.values()].filter((g) => g.alle.size > 1), aan = meer.length && meer.filter((g) => g.woon.size > 1).length * 2 > meer.length;
  // een contour (GO, GBO) heeft geen ruimtenummer: die krijgt het deel voor de punt van de ruimtes op dezelfde bouwlaag
  const laag = new Map(); if (aan) for (const x of sp) if (x.vol) { const k = x.vol.split('.')[0], g = laag.get(x.storey) || laag.set(x.storey, new Map()).get(x.storey); g.set(k, (g.get(k) || 0) + 1); }
  for (const x of sp) { if (aan && x.vol) { x.bnr = x.vol; x.uitRnr = true; } else if (aan && x.gbo && /^\d{1,3}$/.test(x.bnr) && laag.has(x.storey)) x.bnr = `${[...laag.get(x.storey)].sort((a, b) => b[1] - a[1])[0][0]}.${x.bnr}`; delete x.vol; delete x.rnr; }
}
/* Treden van een trap uit de driehoeken van de vorm: horizontale vlakken, per hoogte samen. Van een trede met dikte telt alleen de bovenkant.
   Geeft per trede de hoogte, het midden en de randen (lijnstukken), van onder naar boven; null als het geen trap is. */
function trapTreden(meshes, sc) {
  const lagen = new Map(); let z0 = Infinity, z1 = -Infinity;
  for (const m of meshes) for (let i = 0; i + 8 < m.length; i += 9) {
    const p = [0, 3, 6].map((k) => [sc(m[i + k]), sc(m[i + k + 1]), sc(m[i + k + 2])]); for (const q of p) { z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); }
    if (Math.max(p[0][2], p[1][2], p[2][2]) - Math.min(p[0][2], p[1][2], p[2][2]) > 3) continue; const o = Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])) / 2; if (o < 50) continue;
    const z = p[0][2]; let g = null; for (const k of [z, z - 1, z + 1, z - 2, z + 2, z - 3, z + 3]) if (lagen.has(k)) { g = lagen.get(k); break; } if (!g) lagen.set(z, g = { z, o: 0, mx: 0, my: 0, r: new Map() });
    g.o += o; g.mx += o * (p[0][0] + p[1][0] + p[2][0]) / 3; g.my += o * (p[0][1] + p[1][1] + p[2][1]) / 3;
    for (const [a, b] of [[p[0], p[1]], [p[1], p[2]], [p[2], p[0]]]) { const ka = a[0] + ',' + a[1], kb = b[0] + ',' + b[1]; if (ka === kb) continue; const k = ka < kb ? ka + '|' + kb : kb + '|' + ka; if (g.r.has(k)) g.r.delete(k); else g.r.set(k, [a[0], a[1], b[0], b[1]]); } }
  let l = [...lagen.values()].filter((g) => g.o > 2e4 && g.r.size).map((g) => ({ z: g.z, c: [Math.round(g.mx / g.o), Math.round(g.my / g.o)], o: g.o, r: [...g.r.values()] })).sort((a, b) => a.z - b.z);
  l = l.filter((g, i) => !l.some((h, j) => j > i && h.z - g.z < 90 && Math.hypot(h.c[0] - g.c[0], h.c[1] - g.c[1]) < 60)); // onderkant van een trede
  { const gr = l.map((g) => g.o).sort((a, b) => a - b)[l.length >> 1]; l = l.filter((g) => g.o > gr * 0.35); const k = l.findIndex((g, i) => i && g.z - l[i - 1].z > 300); if (k > 2) l = l.slice(0, k); } // leuningen en palen boven de trap
  return l.length >= 3 && l.length < 80 && z1 - z0 > 400 ? { z0, z1, t: l } : null;
}
/* Draairuimte van een draai-kiepraam in de gevel: één object met een kwartcirkel (draaien) en over de volle breedte een ondiepe wig (kiepen).
   Geeft het scharnierpunt H, de richting t langs de gevel, n naar binnen en de breedte r; anders null. */
function kiepVorm(parts) {
  if (parts.length !== 2) return null;
  for (const [A, B] of [parts, [parts[1], parts[0]]]) {
    const P = A.poly.filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 1e-6); if (P.length < 6) continue; let H = null, r = 0, uit = 0.02;
    for (const h of P) { const d = P.filter((p) => Math.hypot(p[0] - h[0], p[1] - h[1]) > 1e-6).map((p) => Math.hypot(p[0] - h[0], p[1] - h[1])), hi = Math.max(...d), lo = Math.min(...d); if ((hi - lo) / hi < uit) { uit = (hi - lo) / hi; H = h; r = hi; } }
    if (!H) continue; const Q = P.filter((p) => Math.hypot(p[0] - H[0], p[1] - H[1]) > 1e-6).map((p) => [(p[0] - H[0]) / r, (p[1] - H[1]) / r]); let a = null, b = null, v = 0;
    for (const p of Q) for (const q of Q) { const l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (l > v) { v = l; a = p; b = q; } }
    if (!a || Math.abs(a[0] * b[0] + a[1] * b[1]) > 0.05) continue; // geen kwartcirkel
    const reik = (u) => { const l = B.poly.map((p) => ((p[0] - H[0]) * u[0] + (p[1] - H[1]) * u[1]) / r); return [Math.min(...l), Math.max(...l)]; };
    for (const [t, n] of [[a, b], [b, a]]) { const lt = reik(t), ln = reik(n); if (Math.abs(lt[0]) < 0.05 && Math.abs(lt[1] - 1) < 0.05 && Math.abs(ln[0]) < 0.1 && ln[1] > 0.1 && ln[1] < 0.85) return { H, t, n, r }; }
  }
  return null;
}
/* Deurblad zonder draaicirkel in het model, maar met de draairichting (L of R) achteraan in de naam van het kozijn ('... s926x2315 L'): teken de draaicirkel
   erbij. Het blad ligt gelijk met de kant van het kozijn waar de deur naartoe opent; L = scharnieren links als je de deur naar je toe trekt. */
function draaiUitNaam(doors) {
  const mid = (p) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [(a + c) / 2, (b + d) / 2, a, b, c, d]; };
  const koz = doors.map((d) => ({ d, m: /[ _]([LR])(?::\d+)?$/.exec(d.name || '') })).filter((q) => q.m).map((q) => ({ ...q, b: mid(q.d.poly) })); if (!koz.length) return 0; let n = 0;
  for (const d of doors) { if (d.t !== 'd' || d.poly.length !== 4 || d.z1 - d.z0 < 1500) continue; const p = d.poly, e = [0, 1].map((i) => [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]]), l = e.map((q) => Math.hypot(...q)), i = l[0] > l[1] ? 0 : 1, br = l[i]; if (br < 500 || br > 1400 || l[1 - i] > 100) continue;
    const c = mid(p), u = [e[i][0] / br, e[i][1] / br], k = koz.find((q) => q.d !== d && Math.abs(q.d.z0 - d.z0) < 150 && c[0] > q.b[2] - 30 && c[0] < q.b[4] + 30 && c[1] > q.b[3] - 30 && c[1] < q.b[5] + 30); if (!k) continue;
    let nv = [-u[1], u[0]]; const s = (c[0] - k.b[0]) * nv[0] + (c[1] - k.b[1]) * nv[1]; if (Math.abs(s) < 10) continue; if (s < 0) nv = [-nv[0], -nv[1]];
    const li = [nv[1], -nv[0]], z = k.m[1] === 'L' ? 1 : -1, H = [c[0] + li[0] * z * br / 2, c[1] + li[1] * z * br / 2], t = [-li[0] * z, -li[1] * z], poly = [H]; // kijkend tegen nv in is links = (nv.y, -nv.x)
    for (let q = 0; q <= 12; q++) { const w = q * Math.PI / 24; poly.push([H[0] + (t[0] * Math.cos(w) + nv[0] * Math.sin(w)) * br, H[1] + (t[1] * Math.cos(w) + nv[1] * Math.sin(w)) * br]); }
    d.poly = poly; d.draai = k.m[1]; d.koz = k.d.poly; n++; }
  return n;
}
const RNRNAAM = /^(?:[\d.]+\s+)?(?:[a-z]{2,5}_)?ruimtenummer$/i;
const UTF8 = new TextDecoder('utf-8');
// geometrie-entiteiten die in IFC2x3 bestaan en dus mee kunnen naar de IFC2x3-export
const GEO_OK = /^IFC(SHAPEREPRESENTATION|MAPPEDITEM|REPRESENTATIONMAP|CARTESIANTRANSFORMATIONOPERATOR3D(NONUNIFORM)?|AXIS2PLACEMENT3D|AXIS2PLACEMENT2D|AXIS1PLACEMENT|CARTESIANPOINT|DIRECTION|VECTOR|LINE|POLYLINE|CIRCLE|ELLIPSE|TRIMMEDCURVE|COMPOSITECURVE|COMPOSITECURVESEGMENT|OFFSETCURVE2D|EXTRUDEDAREASOLID|REVOLVEDAREASOLID|SURFACECURVESWEPTAREASOLID|SWEPTDISKSOLID|FACETEDBREP|FACETEDBREPWITHVOIDS|CLOSEDSHELL|OPENSHELL|CONNECTEDFACESET|FACE|FACEBOUND|FACEOUTERBOUND|POLYLOOP|SHELLBASEDSURFACEMODEL|FACEBASEDSURFACEMODEL|ARBITRARYCLOSEDPROFILEDEF|ARBITRARYPROFILEDEFWITHVOIDS|ARBITRARYOPENPROFILEDEF|RECTANGLEPROFILEDEF|ROUNDEDRECTANGLEPROFILEDEF|RECTANGLEHOLLOWPROFILEDEF|CIRCLEPROFILEDEF|CIRCLEHOLLOWPROFILEDEF|ELLIPSEPROFILEDEF|ISHAPEPROFILEDEF|LSHAPEPROFILEDEF|TSHAPEPROFILEDEF|USHAPEPROFILEDEF|CSHAPEPROFILEDEF|ZSHAPEPROFILEDEF|DERIVEDPROFILEDEF|BOOLEANRESULT|BOOLEANCLIPPINGRESULT|HALFSPACESOLID|POLYGONALBOUNDEDHALFSPACE|BOXEDHALFSPACE|BOUNDINGBOX|PLANE|CSGSOLID|BLOCK|RIGHTCIRCULARCYLINDER|RIGHTCIRCULARCONE|SPHERE|GEOMETRICSET|GEOMETRICCURVESET|SURFACEOFLINEAREXTRUSION|SURFACEOFREVOLUTION|CURVEBOUNDEDPLANE)$/;
class Model {
  constructor(bytes, id) {
    this.id = id; this.cache = new Map(); this.pl = new Map();
    post({ type: 'progress', id, msg: 'Ontleden', pct: 5 });
    let x; try { x = IFC.scan(bytes); } catch (e) { throw new Error(/DATA/.test(String(e && e.message)) ? 'Geen geldig IFC-bestand (DATA-sectie ontbreekt)' : (e && e.message) || String(e)); }
    this.b = bytes; this.S = x.starts; this.E = x.ends; this.count = x.count;
    const head = UTF8.decode(bytes.subarray(0, Math.min(x.dataStart, 65536)));
    const sm = head.match(/FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i); this.schema = sm ? sm[1] : '?';
    const am = head.match(/FILE_NAME\s*\((?:[^,]*,){5}\s*'([^']*)'/i); this.app = am ? am[1] : '';
    // type per entiteit: alleen de typenaam uit de bytes (zonder de rest te ontleden), als nummer in een tabel
    post({ type: 'progress', id, msg: 'Typen indexeren', pct: 40 });
    const S = this.S, E = this.E, b = bytes, names = [], code = new Map(), T = new Uint16Array(x.maxId + 1);
    this.byType = new Map();
    for (let q = 1; q <= x.maxId; q++) {
      let p = S[q]; if (!p) continue; const e = E[q];
      while (p < e && b[p] !== 61) p++; p++;
      while (p < e && (b[p] === 32 || b[p] === 9 || b[p] === 10 || b[p] === 13)) p++;
      const ts = p; let d; while (p < e && (((d = b[p]) >= 65 && d <= 90) || (d >= 97 && d <= 122) || (d >= 48 && d <= 57) || d === 95)) p++;
      const nm = String.fromCharCode.apply(null, b.subarray(ts, p)).toUpperCase();
      let k = code.get(nm); if (k === undefined) { k = names.push(nm) - 1; code.set(nm, k); }
      T[q] = k + 1;
      let a = this.byType.get(names[k]); if (!a) this.byType.set(names[k], a = []); a.push(q);
    }
    this.names = names; this.T = T;
    post({ type: 'progress', id, msg: 'Ontleden', pct: 60 });
  }
  of(t) { return this.byType.get(t) || []; }
  get(id) {
    let v = this.cache.get(id); if (v) return v;
    const s = this.S[id]; if (!s) return null;
    const t = UTF8.decode(this.b.subarray(s, this.E[id]));
    const eq = t.indexOf('='), p = t.indexOf('(', eq); if (eq < 0 || p < 0) return null;
    v = parseArgs(t.slice(p + 1, t.lastIndexOf(')'))); this.cache.set(id, v); return v;
  }
  type(id) { const k = this.T[id]; return k ? this.names[k - 1] : undefined; }

  /* ---------- placements (4x4 als [r00,r01,r02,r10,r11,r12,r20,r21,r22,tx,ty,tz]) ---------- */
  axis3(id) {
    const a = this.get(id); if (!a) return I();
    const loc = this.pt(a[0]);
    const z = a[1] ? norm(this.get(a[1].r)[0]) : [0, 0, 1];
    let x = a[2] ? norm(this.get(a[2].r)[0]) : (Math.abs(z[2]) > 0.99 ? [1, 0, 0] : [0, 0, 1]);
    if (this.type(id) === 'IFCAXIS2PLACEMENT2D') {
      const d = a[1] ? norm(this.get(a[1].r)[0]) : [1, 0];
      return [d[0], -d[1], 0, d[1], d[0], 0, 0, 0, 1, loc[0], loc[1], 0];
    }
    const dz = dot(x, z); x = norm([x[0] - z[0] * dz, x[1] - z[1] * dz, x[2] - z[2] * dz]);
    const y = cross(z, x);
    return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2], loc[0], loc[1], loc[2] || 0];
  }
  pt(ref) { if (!ref) return [0, 0, 0]; const p = this.get(ref.r)[0]; return [p[0] || 0, p[1] || 0, p[2] || 0]; }
  place(id) {
    if (!id) return I();
    let M = this.pl.get(id); if (M) return M;
    const a = this.get(id);
    if (this.type(id) !== 'IFCLOCALPLACEMENT') { M = I(); this.pl.set(id, M); return M; }
    const rel = this.axis3(a[1].r);
    M = a[0] ? mul(this.place(a[0].r), rel) : rel;
    this.pl.set(id, M); return M;
  }
  prodPlace(id) { const a = this.get(id); return a && a[5] ? this.place(a[5].r) : I(); }

  /* ---------- units ---------- */
  units() {
    let len = 1, ang = 1;
    const proj = this.of('IFCPROJECT')[0];
    const ua = proj && this.get(proj)[8];
    const list = ua ? this.get(ua.r)[0] : [];
    for (const u of list) {
      const t = this.type(u.r), a = this.get(u.r);
      if (t === 'IFCSIUNIT' && a[1] === 'LENGTHUNIT') len = a[2] === 'MILLI' ? 1 : a[2] === 'CENTI' ? 10 : a[2] === 'DECI' ? 100 : 1000;
      if (t === 'IFCCONVERSIONBASEDUNIT' && a[1] === 'LENGTHUNIT') { const nm = String(a[2]).toUpperCase(); len = nm.includes('FOOT') ? 304.8 : nm.includes('INCH') ? 25.4 : 1000; }
      if (t === 'IFCCONVERSIONBASEDUNIT' && a[1] === 'PLANEANGLEUNIT') ang = Math.PI / 180;
    }
    return { len, ang };
  }

  /* ---------- property sets ---------- */
  // staat een van deze (ASCII-)woorddelen ergens in het bestand? Snel, zonder te ontleden
  bevat(delen) {
    const b = this.b, L = delen.map((t) => [...t].map((c) => c.charCodeAt(0))), eerste = new Uint8Array(256); for (const l of L) eerste[l[0]] = 1;
    for (let i = 0, n = b.length - 8; i < n; i++) { if (!eerste[b[i]]) continue; for (const l of L) { let k = 0; while (k < l.length && b[i + k] === l[k]) k++; if (k === l.length) return true; } }
    return false;
  }
  buildPsets(want) {
    this.ps = new Map();
    for (const r of this.of('IFCRELDEFINESBYPROPERTIES')) {
      const a = this.get(r); const objs = a[4] || []; const pd = a[5];
      if (!pd) { this.cache.delete(r); continue; }
      for (const o of objs) if (want.has(o.r)) { let l = this.ps.get(o.r); if (!l) this.ps.set(o.r, l = []); l.push(pd.r); }
      this.cache.delete(r);
    }
  }
  props(o, l = this.ps && this.ps.get(o)) {
    const out = {}; if (!l) return out;
    for (const p of l) {
      if (this.type(p) !== 'IFCPROPERTYSET') continue;
      const a = this.get(p); const pn = a[2] || '';
      for (const r of (a[4] || [])) {
        if (this.type(r.r) !== 'IFCPROPERTYSINGLEVALUE') continue;
        const b = this.get(r.r); out[pn + '.' + b[0]] = b[2];
      }
    }
    return out;
  }

  /* ---------- geometrie ---------- */
  curve(id, U) {
    const t = this.type(id), a = this.get(id);
    if (t === 'IFCPOLYLINE') return a[0].map((r) => { const p = this.get(r.r)[0]; return [p[0], p[1]]; });
    if (t === 'IFCINDEXEDPOLYCURVE') { // IFC4: puntenlijst (bogen worden via hun tussenpunten benaderd)
      const pl = this.get(a[0].r); const L = pl && pl[0] || []; return L.map((p) => [p[0], p[1]]);
    }
    if (t === 'IFCCOMPOSITECURVE') {
      let pts = [];
      for (const s of a[0]) {
        const sa = this.get(s.r); let c = this.curve(sa[2].r, U) || [];
        if (sa[1] === false) c = c.slice().reverse();
        pts = pts.concat(c);
      }
      return pts;
    }
    if (t === 'IFCTRIMMEDCURVE') {
      const bt = this.type(a[0].r), b = this.get(a[0].r);
      if (bt === 'IFCLINE') {
        const p1 = trimPt(this, a[1]), p2 = trimPt(this, a[2]);
        return p1 && p2 ? [p1, p2] : null;
      }
      if (bt === 'IFCCIRCLE' || bt === 'IFCELLIPSE') {
        const M = this.axis3(b[0].r), r = b[1], r2 = bt === 'IFCELLIPSE' ? b[2] : r;
        const inv = (p) => { const dx = p[0] - M[9], dy = p[1] - M[10]; return Math.atan2((dx * M[1] + dy * M[4]) / r2, (dx * M[0] + dy * M[3]) / r); };
        let t1 = trimAng(this, a[1], inv, U), t2 = trimAng(this, a[2], inv, U);
        if (t1 == null || t2 == null) return null;
        const ccw = a[3] !== false;
        if (ccw) { while (t2 <= t1) t2 += 2 * Math.PI; } else { while (t2 >= t1) t2 -= 2 * Math.PI; }
        const n = Math.max(4, Math.ceil(Math.abs(t2 - t1) / (Math.PI / 16))); const pts = [];
        for (let k = 0; k <= n; k++) { const th = t1 + (t2 - t1) * k / n; const x = r * Math.cos(th), y = r2 * Math.sin(th); pts.push([M[9] + M[0] * x + M[1] * y, M[10] + M[3] * x + M[4] * y]); }
        return pts;
      }
      return null;
    }
    if (t === 'IFCCIRCLE') {
      const M = this.axis3(a[0].r), r = a[1]; const pts = [];
      for (let k = 0; k < 24; k++) { const th = k * Math.PI / 12; pts.push([M[9] + M[0] * r * Math.cos(th) + M[1] * r * Math.sin(th), M[10] + M[3] * r * Math.cos(th) + M[4] * r * Math.sin(th)]); }
      return pts;
    }
    return null;
  }
  profile(id, U) {
    const t = this.type(id), a = this.get(id);
    if (t === 'IFCARBITRARYCLOSEDPROFILEDEF' || t === 'IFCARBITRARYPROFILEDEFWITHVOIDS') return this.curve(a[2].r, U);
    const P = a[2] ? this.axis3(a[2].r) : I();
    const tr = (pts) => pts.map(([x, y]) => [P[9] + P[0] * x + P[1] * y, P[10] + P[3] * x + P[4] * y]);
    if (t === 'IFCCIRCLEPROFILEDEF' || t === 'IFCCIRCLEHOLLOWPROFILEDEF') {
      const r = a[3], pts = []; for (let k = 0; k < 16; k++) pts.push([r * Math.cos(k * Math.PI / 8), r * Math.sin(k * Math.PI / 8)]); return tr(pts);
    }
    if (typeof a[3] === 'number' && typeof a[4] === 'number') { const x = a[3] / 2, y = a[4] / 2; return tr([[-x, -y], [x, -y], [x, y], [-x, y]]); }
    return null;
  }
  // binnenlijnen (gaten) van een profiel
  gaten(id, U) {
    const t = this.type(id), a = this.get(id); if (!a) return [];
    if (t === 'IFCARBITRARYPROFILEDEFWITHVOIDS') return (a[3] || []).map((r) => this.curve(r.r, U)).filter((c) => c && c.length >= 3);
    if (t !== 'IFCCIRCLEHOLLOWPROFILEDEF' && t !== 'IFCRECTANGLEHOLLOWPROFILEDEF') return [];
    const P = a[2] && a[2].r ? this.axis3(a[2].r) : I(); const tr = (pts) => pts.map(([x, y]) => [P[9] + P[0] * x + P[1] * y, P[10] + P[3] * x + P[4] * y]);
    if (t === 'IFCCIRCLEHOLLOWPROFILEDEF' && a[4] > 0 && a[4] < a[3]) { const r = a[3] - a[4], pts = []; for (let k = 0; k < 16; k++) pts.push([r * Math.cos(k * Math.PI / 8), r * Math.sin(k * Math.PI / 8)]); return [tr(pts)]; }
    if (t === 'IFCRECTANGLEHOLLOWPROFILEDEF' && a[5] > 0) { const x = a[3] / 2 - a[5], y = a[4] / 2 - a[5]; if (x > 0 && y > 0) return [tr([[-x, -y], [x, -y], [x, y], [-x, y]])]; }
    return [];
  }
  // geeft lijst van {poly:[[x,y]...], z0, z1} in wereldcoördinaten (modeleenheden)
  solids(item, W, U, depth = 0) {
    const t = this.type(item), a = this.get(item); const out = [];
    if (depth > 4 || !a) return out;
    if (t === 'IFCEXTRUDEDAREASOLID' || t === 'IFCEXTRUDEDAREASOLIDTAPERED') {
      const prof = this.profile(a[0].r, U); if (!prof || prof.length < 2) return out;
      const M = mul(W, a[1] ? this.axis3(a[1].r) : I());
      const d = this.get(a[2].r)[0], L = a[3];
      const dv = [d[0] * L, d[1] * L, (d[2] || 0) * L];
      const wd = [M[0] * dv[0] + M[1] * dv[1] + M[2] * dv[2], M[3] * dv[0] + M[4] * dv[1] + M[5] * dv[2], M[6] * dv[0] + M[7] * dv[1] + M[8] * dv[2]];
      const base = prof.map(([x, y]) => ap(M, [x, y, 0]));
      const top = base.map((p) => [p[0] + wd[0], p[1] + wd[1], p[2] + wd[2]]);
      const all = base.concat(top);
      let z0 = Infinity, z1 = -Infinity; for (const p of all) { if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; }
      const vert = Math.abs(wd[2]) > 0.98 * Math.hypot(wd[0], wd[1], wd[2]) && Math.abs(M[8]) > 0.98;
      const part = { poly: vert ? base.map((p) => [p[0], p[1]]) : hull(all.map((p) => [p[0], p[1]])), z0, z1 }; if (this.omtrek && vert) part.vorm = part.poly;
      if (this.mesh) { const m = []; let gt = this.gaten(a[0].r, U); if (gt.length > 12) { part.perf = 1; gt = []; } /* geperforeerde plaat: dicht tekenen, maar doorschijnend */ const lijnen = [prof, ...gt].map(zonderDubbel).filter((l) => l.length >= 3); const q = lijnen.length > 1 ? metGaten(lijnen[0], lijnen.slice(1)) : lijnen[0] || [];
        const op = (p, w) => { const v = ap(M, [p[0], p[1], 0]); return w ? [v[0] + wd[0], v[1] + wd[1], v[2] + wd[2]] : v; }; const b0 = q.map((p) => op(p)), t0 = q.map((p) => op(p, 1)); const tri = ear2(q);
        for (let i = 0; i < tri.length; i += 3) { for (const k of [tri[i], tri[i + 1], tri[i + 2]]) m.push(...b0[k]); for (const k of [tri[i], tri[i + 2], tri[i + 1]]) m.push(...t0[k]); }
        for (const l of lijnen) { const lb = l.map((p) => op(p)), lt = l.map((p) => op(p, 1)); for (let i = 0; i < l.length; i++) { const j = (i + 1) % l.length; m.push(...lb[i], ...lb[j], ...lt[j], ...lb[i], ...lt[j], ...lt[i]); } }
        part.mesh = m; }
      out.push(part);
      return out;
    }
    if (t === 'IFCBOOLEANCLIPPINGRESULT' || t === 'IFCBOOLEANRESULT') return this.solids(a[1].r, W, U, depth + 1);
    if (t === 'IFCFACETEDBREP' || t === 'IFCFACETEDBREPWITHVOIDS') {
      const shell = this.get(a[0].r); const pts = []; const m = this.mesh ? [] : null; let plat = null, platA = 0;
      for (const f of shell[0]) { const bs = this.get(f.r)[0]; const lus = []; for (let bi = 0; bi < bs.length; bi++) { const lp = this.get(this.get(bs[bi].r)[0].r); const fp = lp[0].map((p) => ap(W, this.pt(p))); for (const p of fp) pts.push(p);
        if (this.omtrek && bi === 0 && fp.length >= 3 && fp.every((p) => Math.abs(p[2] - fp[0][2]) * U.len < 1)) { let A = 0; for (let i = 0; i < fp.length; i++) { const u = fp[i], v = fp[(i + 1) % fp.length]; A += u[0] * v[1] - v[0] * u[1]; } A = Math.abs(A) / 2; if (A > platA) { platA = A; plat = fp; } } // grootste liggende vlak
        if (m && fp.length >= 3) { if (this.type(bs[bi].r) === 'IFCFACEOUTERBOUND') lus.unshift(fp); else lus.push(fp); } }
        if (m && lus.length && m.length < 600000) vlakTri(lus, m); }
      if (pts.length < 3) return out;
      let z0 = Infinity, z1 = -Infinity; for (const p of pts) { if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; }
      const H = hull(pts.map((p) => [p[0], p[1]])), P2 = plat && plat.map((p) => [p[0], p[1]]), doos = (l) => [0, 1].flatMap((k) => [Math.min(...l.map((p) => p[k])), Math.max(...l.map((p) => p[k]))]);
      out.push({ poly: H, z0, z1, ...(m && m.length ? { mesh: m } : {}), ...(P2 && doos(P2).every((v, i) => Math.abs(v - doos(H)[i]) * U.len < 5) ? { vorm: P2 } : {}) }); return out; // vorm = de echte omtrek, bijv. van een hoekblad
    }
    if (t === 'IFCTRIANGULATEDFACESET' || t === 'IFCPOLYGONALFACESET' || t === 'IFCTRIANGULATEDIRREGULARNETWORK') { // IFC4 driehoeksnetten
      const pl = this.get(a[0].r); const L = pl && pl[0] || []; const pts = L.map((p) => ap(W, [p[0], p[1], p[2] || 0]));
      if (pts.length < 3) return out;
      let z0 = Infinity, z1 = -Infinity; for (const p of pts) { if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; }
      const H = hull(pts.map((p) => [p[0], p[1]]));
      if (this.mesh && t === 'IFCTRIANGULATEDFACESET' && Array.isArray(a[3])) { const m = []; for (const f of a[3]) { if (!Array.isArray(f) || f.length < 3) continue; const q = f.slice(0, 3).map((k) => pts[k - 1]); if (q.some((v) => !v)) continue; for (const v of q) m.push(...v); if (m.length > 600000) break; }
        if (m.length) return [{ poly: H, z0, z1, mesh: m }]; }
      // niet-convexe vormen (bijv. een L-wand): de onderste driehoeken vormen de plattegrond
      const idx = t === 'IFCTRIANGULATEDFACESET' ? a[3] : null;
      if (Array.isArray(idx) && idx.length) {
        const tol = Math.max(1, (z1 - z0) * 0.01); const tris = [];
        for (const f of idx) { if (!Array.isArray(f) || f.length < 3) continue; const k3 = f.slice(0, 3); const q = k3.map((k) => pts[k - 1]); if (q.some((v) => !v)) continue; if (q.every((v) => v[2] - z0 < tol)) tris.push(k3); }
        // omtrek van de onderkant: randen die maar één keer voorkomen, aan elkaar geregen
        if (tris.length > 1) {
          const cnt = new Map(); const K = (i, j) => (i < j ? i + ',' + j : j + ',' + i);
          for (const [i, j, k] of tris) for (const [u, v] of [[i, j], [j, k], [k, i]]) cnt.set(K(u, v), (cnt.get(K(u, v)) || 0) + 1);
          const nxt = new Map(); for (const [i, j, k] of tris) for (const [u, v] of [[i, j], [j, k], [k, i]]) if (cnt.get(K(u, v)) === 1) nxt.set(u, v);
          let best = []; const used = new Set();
          for (const st of nxt.keys()) { if (used.has(st)) continue; const loop = []; let c = st, g = 0; while (c !== undefined && !used.has(c) && g++ < 10000) { used.add(c); loop.push(c); c = nxt.get(c); } if (loop.length > best.length) best = loop; }
          if (best.length >= 3) { out.push({ poly: best.map((k) => [pts[k - 1][0], pts[k - 1][1]]), z0, z1 }); return out; }
        }
      }
      out.push({ poly: H, z0, z1 }); return out;
    }
    if (t === 'IFCADVANCEDBREP' || t === 'IFCADVANCEDBREPWITHVOIDS' || t === 'IFCSHELLBASEDSURFACEMODEL' || t === 'IFCFACEBASEDSURFACEMODEL') {
      const pts = []; const seen = new Set();
      const walk = (r, d) => { if (d > 7 || seen.has(r) || pts.length > 20000) return; seen.add(r); const tt = this.type(r), aa = this.get(r); if (!aa) return;
        if (tt === 'IFCCARTESIANPOINT') { const p = aa[0]; pts.push(ap(W, [p[0], p[1], p[2] || 0])); return; }
        if (tt === 'IFCAXIS2PLACEMENT3D' || tt === 'IFCDIRECTION' || tt.endsWith('SURFACE') || tt === 'IFCPLANE') return;
        const go = (v) => { if (v && v.r) walk(v.r, d + 1); else if (Array.isArray(v)) for (const q of v) go(q); }; for (const v of aa) go(v); };
      walk(item, 0); if (pts.length < 3) return out;
      let z0 = Infinity, z1 = -Infinity; for (const p of pts) { if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2]; }
      const m = []; if (this.vlakken && t.endsWith('SURFACEMODEL')) try { // vlakken met rechte randen (zo zet Revit trappen in een IFC2x3)
        for (const sh of a[0]) for (const f of (this.get(sh.r) || [])[0] || []) { const lus = []; for (const b of this.get(f.r)[0]) { const lp = this.get(this.get(b.r)[0].r)[0]; if (!Array.isArray(lp)) continue; const fp = lp.map((p) => ap(W, this.pt(p))); if (fp.length < 3) continue; if (this.type(b.r) === 'IFCFACEOUTERBOUND') lus.unshift(fp); else lus.push(fp); } if (lus.length && m.length < 600000) vlakTri(lus, m); }
      } catch { m.length = 0; }
      out.push({ poly: hull(pts.map((p) => [p[0], p[1]])), z0, z1, ...(m.length ? { mesh: m } : {}) }); return out;
    }
    if (t === 'IFCMAPPEDITEM') {
      const src = this.get(a[0].r); const M = this.mapM(a, W);
      const rep = this.get(src[1].r);
      for (const it of rep[3]) out.push(...this.solids(it.r, M, U, depth + 1));
      return out;
    }
    return out;
  }
  // plaatsing van een IfcMappedItem: W × doeloperator × oorsprong van de representatiemap
  mapM(a, W) {
    const src = this.get(a[0].r); const O = this.axis3(src[0].r);
    const tg = this.get(a[1].r); // CartesianTransformationOperator3D(Axis1,Axis2,LocalOrigin,Scale,Axis3)
    const x = tg[0] ? norm(this.get(tg[0].r)[0]) : [1, 0, 0], y0 = tg[1] ? norm(this.get(tg[1].r)[0]) : [0, 1, 0];
    const z = tg[4] ? norm(this.get(tg[4].r)[0]) : cross(x, y0); const y = cross(z, x); const o = this.pt(tg[2]); const s = tg[3] || 1;
    const T = [x[0] * s, y[0] * s, z[0] * s, x[1] * s, y[1] * s, z[1] * s, x[2] * s, y[2] * s, z[2] * s, o[0], o[1], o[2]];
    return mul(mul(W, T), O);
  }
  // 2D-symbool uit de representatie 'FootPrint' (bijv. blad en draaicirkel van een draaiend raam of deur in een kozijn): lijnen in modelmaat
  footprint(prod, W, U) {
    const a = this.get(prod); if (!a || !a[6]) return null;
    const pds = this.get(a[6].r); const lines = [];
    const walk = (id, M, depth) => {
      if (depth > 5 || lines.length > 60) return; const t = this.type(id), b = this.get(id); if (!b) return;
      if (t === 'IFCMAPPEDITEM') { const rep = this.get(this.get(b[0].r)[1].r); const M2 = this.mapM(b, M); for (const x of (rep && rep[3]) || []) walk(x.r, M2, depth + 1); return; }
      if (t === 'IFCGEOMETRICSET' || t === 'IFCGEOMETRICCURVESET') { for (const x of b[0] || []) if (x && x.r) walk(x.r, M, depth + 1); return; }
      const c = this.curve(id, U); if (c && c.length >= 2) lines.push(c.map((p) => ap(M, [p[0], p[1], 0])));
    };
    for (const r of (pds && pds[2]) || []) { const rep = this.get(r.r); if (!rep || rep[1] !== 'FootPrint') continue; for (const it of rep[3] || []) walk(it.r, W, 0); }
    return lines.length ? lines : null;
  }
  body(prod, W, U) {
    const a = this.get(prod); if (!a || !a[6]) return [];
    const pds = this.get(a[6].r); const out = []; let axis = null;
    for (const r of pds[2] || []) {
      const rep = this.get(r.r); if (!rep) continue;
      const idn = rep[1];
      if (idn === 'Body' || idn === 'Facetation' || idn === 'Body-FallBack' || idn === 'Mesh') for (const it of rep[3]) out.push(...this.solids(it.r, W, U));
      if (idn === 'Axis' && rep[3] && rep[3][0]) { const c = this.curve(rep[3][0].r, U); if (c && c.length >= 2) axis = [ap(W, [c[0][0], c[0][1], 0]), ap(W, [c[c.length - 1][0], c[c.length - 1][1], 0])]; }
    }
    return { parts: out, axis };
  }

  // omhullende van de vorm van een element: [z0, z1] en daarna in de plattegrond x0, y0, x1, y1; de vorm van een type wordt één keer gemeten en daarna alleen verplaatst
  zBereik(prod, W, U) {
    const a = this.get(prod); if (!a || !a[6]) return null; const pds = this.get(a[6].r); const B = [Infinity, -Infinity, Infinity, Infinity, -Infinity, -Infinity]; const mem = this.zmem || (this.zmem = new Map());
    const neem = (x, y, z) => { if (z < B[0]) B[0] = z; if (z > B[1]) B[1] = z; if (x < B[2]) B[2] = x; if (y < B[3]) B[3] = y; if (x > B[4]) B[4] = x; if (y > B[5]) B[5] = y; };
    for (const r of (pds && pds[2]) || []) { const rep = this.get(r.r); if (!rep || !/^(Body|Facetation|Body-FallBack|Mesh)$/.test(rep[1] || '')) continue;
      for (const it of rep[3] || []) {
        if (this.type(it.r) !== 'IFCMAPPEDITEM') { for (const p of this.solids(it.r, W, U)) for (const v of p.poly) { neem(v[0], v[1], p.z0); neem(v[0], v[1], p.z1); } continue; }
        const b = this.get(it.r), key = b[0].r; let k = mem.get(key);
        if (k === undefined) { const src = this.get(key); let x0 = Infinity, y0 = Infinity, c0 = Infinity, x1 = -Infinity, y1 = -Infinity, c1 = -Infinity;
          for (const q of (this.get(src[1].r) || [])[3] || []) for (const p of this.solids(q.r, I(), U)) { for (const v of p.poly) { if (v[0] < x0) x0 = v[0]; if (v[0] > x1) x1 = v[0]; if (v[1] < y0) y0 = v[1]; if (v[1] > y1) y1 = v[1]; } if (p.z0 < c0) c0 = p.z0; if (p.z1 > c1) c1 = p.z1; }
          k = x1 > -Infinity ? [x0, y0, c0, x1, y1, c1] : null; mem.set(key, k); }
        if (!k) continue; const M = this.mapM(b, W); for (const x of [k[0], k[3]]) for (const y of [k[1], k[4]]) for (const z of [k[2], k[5]]) neem(...ap(M, [x, y, z]));
      } }
    return B[1] > -Infinity ? B : null;
  }
  // driehoeken met kleur per object van een bibliotheek (lib.kleur: kleur per vormdeel)
  vormen(lib) {
    this.mesh = true; const U = { len: 1, ang: lib.ang || 1 }, uit = new Map(); const K = lib.kleur || {}; const s = lib.U || 1;
    for (const it of lib.items || []) { if (uit.has(it.rep)) continue; const L = []; let n = 0;
      const loop = (id, M, kl, d) => { if (d > 5 || n > 400000) return; const c = K[id] || kl; const t = this.type(id), a = this.get(id); if (!a) return;
        if (t === 'IFCMAPPEDITEM') { const src = this.get(a[0].r), rp = src && this.get(src[1].r); const M2 = this.mapM(a, M); for (const q of (rp && rp[3]) || []) loop(q.r, M2, c, d + 1); return; }
        for (const p of this.solids(id, M, U)) { let tri = p.mesh; if (!tri) { tri = []; prismaTri(p.poly, p.z0, p.z1, tri); } if (!tri.length) continue; n += tri.length; L.push({ kleur: c ? c.slice(0, 3) : null, naam: c ? c[3] : '', tri: s === 1 ? tri : tri.map((v) => v * s) }); } };
      try { for (const q of (this.get(it.rep) || [])[3] || []) loop(q.r, I(), null, 0); } catch { /* vorm niet te lezen: blokje */ }
      uit.set(it.rep, L); }
    this.mesh = false; return uit;
  }

  /* ---------- originele vorm (Body) als STEP-tekst, voor de IFC-export van opties ----------
     Verzamelt de vorm van een element met alles waar die naar verwijst (representatie, mapped items, solids, punten),
     alleen geometrie die ook in IFC2x3 bestaat. De contexten worden in de export vervangen door die van het exportbestand. */
  geoRep(q, G) {
    const a = this.get(q); if (!a || !a[6] || !a[6].r) return null;
    const pds = this.get(a[6].r); const reps = (pds && pds[2]) || []; let pick = null;
    for (const r of reps) { if (!r || !r.r || this.type(r.r) !== 'IFCSHAPEREPRESENTATION') continue; const idf = String((this.get(r.r) || [])[1] || '');
      if (idf === 'Body') { pick = r.r; break; } if (!pick && !/axis|footprint|box|annotation|plan|profile|clearance|lighting|survey/i.test(idf)) pick = r.r; }
    if (!pick) return null;
    const tmp = new Map(); const stack = [pick];
    while (stack.length) {
      const id = stack.pop(); if (tmp.has(id) || G.has(id)) continue; const t = this.type(id) || '';
      if (t === 'IFCGEOMETRICREPRESENTATIONCONTEXT' || t === 'IFCGEOMETRICREPRESENTATIONSUBCONTEXT') continue;
      if (!GEO_OK.test(t) || (/SHAPEPROFILEDEF$/.test(t) && !/2X3/i.test(this.schema || ''))) return null; // IFC4-profielen hebben extra kenmerken
      const s = this.S[id]; if (s == null) return null; let txt = UTF8.decode(this.b.subarray(s, this.E[id])); txt = txt.slice(txt.indexOf('=') + 1).trim(); if (txt.endsWith(';')) txt = txt.slice(0, -1);
      tmp.set(id, txt); if (tmp.size > 40000) return null;
      const walk = (v) => { if (Array.isArray(v)) { for (const x of v) walk(x); } else if (v && typeof v === 'object' && v.r) stack.push(v.r); };
      walk(this.get(id));
    }
    for (const [k, v] of tmp) G.set(k, v);
    return pick;
  }

  /* ---------- bibliotheek-IFC ----------
     Elk geplaatst object met een bruikbare vorm, met de teksten waaraan het symbool te herkennen is
     (Tag, ObjectType, eigenschap Symbool, naam). De plaatsing van het object telt niet mee: de vorm staat in zijn eigen stelsel. */
  library() {
    const U = this.units().len, geo = new Map(), items = [], ids = new Set(); let skip = 0;
    for (const r of this.of('IFCRELCONTAINEDINSPATIALSTRUCTURE')) for (const o of this.get(r)[4] || []) ids.add(o.r);
    this.buildPsets(ids);
    const str = (v) => (typeof v === 'string' ? v : v && typeof v.v === 'string' ? v.v : '');
    for (const q of ids) {
      const a = this.get(q); if (!a || !a[6]) continue;
      let rep = null; try { rep = this.geoRep(q, geo); } catch { /* vorm niet te lezen */ }
      if (rep == null) { skip++; continue; }
      const pr = this.props(q); const ps = Object.keys(pr).filter((k) => /\.symbool$/i.test(k)).map((k) => str(pr[k]));
      items.push({ name: str(a[2]) || str(a[4]) || 'object ' + q, keys: [...ps, str(a[7]), str(a[4]), str(a[2])].filter(Boolean), rep });
    }
    // kleur per vormdeel (IfcStyledItem), alleen voor de 3D-weergave
    const kleur = {};
    for (const q of this.of('IFCSTYLEDITEM')) { const a = this.get(q); if (!a || !a[0] || !geo.has(a[0].r)) continue; const st = [...(a[1] || [])]; let c = null;
      for (let d = 0; d < 40 && st.length && !c; d++) { const r = st.shift(); if (!r || !r.r) continue; const t = this.type(r.r), b = this.get(r.r); if (!b) continue;
        if (t === 'IFCPRESENTATIONSTYLEASSIGNMENT') st.push(...(b[0] || [])); else if (t === 'IFCSURFACESTYLE') { st.push(...(b[2] || []).map((x) => ({ ...x, nm: b[0] }))); }
        else if (/^IFCSURFACESTYLE(RENDERING|SHADING)$/.test(t) && b[0]) { const k = this.get(b[0].r); if (k) c = [k[1], k[2], k[3], str(r.nm)]; } }
      if (c) kleur[a[0].r] = c; }
    return { schema: this.schema, U, ang: this.units().ang, items, skip, kleur, geo: Object.fromEntries(geo) };
  }

  extract(rules) {
    const U = this.units(); const S = U.len; const id = this.id;
    post({ type: 'progress', id, msg: 'Verdiepingen en relaties', pct: 62 });
    const R = rules.map((r) => ({ ...r, rx: new RegExp(r.re, 'i') }));
    const sc = (v) => Math.round(v * S);
    // verdiepingen
    const storeys = this.of('IFCBUILDINGSTOREY').map((s) => {
      const a = this.get(s); const M = this.place(a[5] && a[5].r);
      return { id: s, name: a[2] || a[7] || ('Verdieping ' + s), elev: sc(M[11]) };
    }).sort((p, q) => p.elev - q.elev);
    // containment
    const cont = new Map();
    for (const r of this.of('IFCRELCONTAINEDINSPATIALSTRUCTURE')) { const a = this.get(r); for (const o of a[4] || []) cont.set(o.r, a[5].r); this.cache.delete(r); }
    { const n = new Map(); for (const id of cont.values()) n.set(id, (n.get(id) || 0) + 1); for (const s of storeys) s.n = n.get(s.id) || 0; }
    const parent = new Map();
    for (const r of this.of('IFCRELAGGREGATES')) { const a = this.get(r); for (const o of a[5] || []) parent.set(o.r, a[4].r); this.cache.delete(r); }

    // kandidaten verzamelen
    const want = new Set(), metBnr = this.bevat(['ouwn', 'OUWN', 'oningn', 'ONINGN', 'aveln', 'AVELN', 'wnr', 'WNR', "'bnr", "'BNR", "'Bnr"]); // bouwnummers op installatie-elementen: alleen opzoeken als het woord in het bestand staat
    const metBest = this.bevat(['estemming', 'ESTEMMING']); // waar een wcd voor is (bijv. vaatwasser, wasemkap)
    const wallLike = new Set(); const elec = [], solids = [], slabIds = [], spaces = this.of('IFCSPACE'), dalux = [], onb = new Map(); let nonb = 0;
    for (const [t, ids] of this.byType) {
      if (ELEC_TYPES.has(t)) for (const q of ids) {
        const a = this.get(q); const nm = String(a[2] || '').replace(/:\d{4,}$/, '') + ' ' + (a[4] || ''); // zonder het element-ID van Revit: dat kan toevallig 3611 of 400 bevatten
        if (/DaluxIdBlock/i.test(nm)) { dalux.push(q); want.add(q); continue; }
        const isW = WCDWORD.test(nm) || t === 'IFCOUTLET';
        const rule = R.find((r) => r.rx.test(nm) && (!r.wcd || isW));
        if (!rule || rule.kind === 'ignore') { if (!rule && !/0-?punt|referentie|nulpunt|recess|sparing|goot|distribution panel|verdeel(inrichting|kast)|1116A4C|groepenkast|meterkast/i.test(nm) /* geen punt: sparingen, goten en kasten */) { nonb++; const k = String(a[2] || '').replace(/:\d{4,}$/, '') || '(zonder naam)'; onb.set(k, (onb.get(k) || 0) + 1); } this.cache.delete(q); continue; }
        elec.push([q, rule, nm]); if (rule.sw || rule.lp || rule.kind === 'rm' || metBnr || (metBest && (rule.wcd || /^(perilex|kook3f|cee|data|ll)/.test(rule.kind)))) want.add(q);
      }
      if (SOLID_TYPES.has(t)) for (const q of ids) { solids.push(q); if (t.startsWith('IFCWALL')) want.add(q); }
      // constructiemodellen (Tekla e.d.): prefab betonwanden komen vaak als proxy of onderdeel; alleen als de naam op een wand wijst
      if (t === 'IFCBUILDINGELEMENTPROXY' || t === 'IFCBUILDINGELEMENTPART') for (const q of ids) { const a = this.get(q) || []; const nm = String(a[2] || '') + ' ' + String(a[4] || '') + ' ' + String(a[7] || '');
        if (/wand|wall|muur|kern|stabiliteit|betonelement|prefab/i.test(nm) && !/punt|licht|lamp|armatuur|contact|doos|leiding|kozijn|deur|raam|meubel|keuken|sanitair|wcd|schakel|vloer|balk|kolom|latei|trap|bordes|tegel|afwerk|plint/i.test(nm)) { solids.push(q); wallLike.add(q); want.add(q); } else this.cache.delete(q); }
      if (t === 'IFCSLAB' || t === 'IFCSLABSTANDARDCASE' || t === 'IFCSLABELEMENTEDCASE') for (const q of ids) slabIds.push(q);
    }
    for (const q of spaces) want.add(q);
    post({ type: 'progress', id, msg: 'Eigenschappen', pct: 68 });
    this.buildPsets(want);

    // elektrapunten
    post({ type: 'progress', id, msg: 'Elektrapunten', pct: 74 });
    let items = []; const geo = new Map(), hart = new Map();
    for (const [q, rule, nm] of elec) {
      const a = this.get(q); const M = this.prodPlace(q);
      // schakelletter(s): schakelcode, schakelcode 2, SWITCHCODE, Switch ID, Schakelletter
      let code = '';
      if (rule.sw || rule.lp) { const pr = this.props(q); const vals = [];
        for (const k of Object.keys(pr)) { const kk = k.split('.').pop().toLowerCase(); if (/^(schakelcode( \d)?|switch ?code( ?\d)?|switch id|schakelletter|schakel ?code)$/.test(kk)) { const v = String(pr[k] ?? '').trim(); if (v && v.toLowerCase() !== 'x' && v !== '-' && !vals.includes(v)) vals.push(v); } }
        code = vals.join('/'); }
      // hart van de vorm: in sommige modellen ligt het invoegpunt op de vloer en zit de hoogte in de vorm zelf
      let zb = null; try { zb = this.zBereik(q, M, U); } catch { zb = null; } if (zb) hart.set(q, { x: sc((zb[2] + zb[4]) / 2), y: sc((zb[3] + zb[5]) / 2), b: sc(Math.max(zb[4] - zb[2], zb[5] - zb[3])) });
      const bn = metBnr ? bnrUit(this.props(q)) : '', bnOk = bn !== '' && !(+bn === 0) && !/^\s*(-+|x|\?|n\.?\s*v\.?\s*t\.?|geen|algemeen|cvz|div(ersen)?)\s*$/i.test(String(bn));
      let best = ''; if (metBest && want.has(q)) { const pr = this.props(q); for (const k of Object.keys(pr)) if (/(^|\.)bestemming$/i.test(k) && !/^\s*(-+|x|\?|n\.?\s*v\.?\s*t\.?|geen)?\s*$/i.test(String(pr[k] ?? ''))) { best = String(pr[k]).trim().slice(0, 60); break; } }
      items.push({ code, id: q, ...(best ? { best } : {}), ...(bnOk ? { bnr0: bn } : {}), ...(zb ? { gz: sc((zb[0] + zb[1]) / 2), gh: sc(zb[1] - zb[0]) } : {}),
        guid: a[0], name: a[2] || '', otype: a[4] || '', kind: rule.kind, sw: !!rule.sw, wcd: !!rule.wcd, lp: !!rule.lp, ceil: !!rule.ceil, misc: !!rule.misc, mv: !!rule.mv,
        bw: /(^|[:_\s])bw(\b|$)/i.test(nm), x: sc(M[9]), y: sc(M[10]), z: sc(M[11]),
        lx: [M[0], M[3]], ly: [M[1], M[4]], lz: [M[2], M[5]], storey: cont.get(q) || null,
        R: M.slice(0, 9), rep: (() => { try { return this.geoRep(q, geo); } catch { return null; } })(),
      });
    }
    // staat er op dezelfde plek al een thermostaat of leiding voor een thermostaat, dan is de bimetaalschakelaar geen eigen punt
    items = items.filter((i) => !/bimetal/i.test(i.name) || !items.some((q) => q !== i && q.kind === 'th' && !/bimetal/i.test(q.name) && Math.hypot(q.x - i.x, q.y - i.y) < 150 && Math.abs(q.z - i.z) < 400));
    { const t = bnrTekst(items.map((i) => i.bnr0)); for (const i of items) if (i.bnr0 != null) i.bnr0 = t(i.bnr0); }
    items = eenProduct(items, hart);
    // water- en afvoeraansluitingen (staat er geen naam bij, dan zegt de omschrijving wat het is)
    const wpts = [], isE = new Set(elec.map((e) => e[0]));
    for (const t of WTYPES) for (const q of this.of(t)) { if (isE.has(q)) continue; const a = this.get(q); const nm = [a[2], a[4], a[3]].filter((v) => typeof v === 'string' && v).join(' '), w = nm && WRULES.find((r) => r[0].test(nm)); if (!w || !w[1]) { this.cache.delete(q); continue; }
      const M = this.prodPlace(q), d = nm.match(/\b(\d{2,3})\s?mm\b/i); wpts.push({ kind: w[1], guid: a[0], name: nm.slice(0, 80), ...(d && w[1] === 'w-afvoer' ? { d: +d[1] } : {}), x: sc(M[9]), y: sc(M[10]), z: sc(M[11]), hx: [M[0], M[3]] }); this.cache.delete(q); }
    // Dalux-blokken (bouwnummer + huisnummer)
    const dx = dalux.map((q) => {
      const p = this.props(q); const M = this.prodPlace(q);
      const g = (k) => { for (const key in p) if (key.split('.').pop().toLowerCase() === k) return p[key]; return null; };
      return { bnr: String(g('bnr') ?? g('bouwnummer') ?? ''), huisnr: String(g('huisnr') ?? g('huisnummer') ?? ''), x: sc(M[9]), y: sc(M[10]), z: sc(M[11]) };
    }).filter((d) => d.bnr);

    // ruimtes
    post({ type: 'progress', id, msg: 'Ruimtes', pct: 80 });
    const sp = [], groep = new Map(); // ruimte → bouwnummer van de groep waar hij in zit
    { const S = new Set(spaces); for (const q of this.of('IFCRELASSIGNSTOGROUP')) { const a = this.get(q); this.cache.delete(q); const g = a && a[6] && a[6].r ? this.get(a[6].r) : null, n = g ? bnrGroep(g[2]) || bnrGroep(g[3]) || bnrGroep(g[4]) : ''; if (n) for (const o of a[4] || []) if (o && S.has(o.r)) groep.set(o.r, n); } }
    for (const q of spaces) {
      const a = this.get(q); const W = this.prodPlace(q); let b; this.omtrek = this.mesh = true; try { b = this.body(q, W, U); } finally { this.omtrek = this.mesh = false; }
      const part = b.parts && b.parts[0]; if (!part) continue; const hl = part.mesh ? hoogteLijnen(part.mesh, part.z0, sc) : [];
      const p = this.props(q);
      let bnr = bnrUit(p); if (bnr === '' || bnr == null) bnr = groep.get(q) || '';
      const nmLong = a[7] || '', nm = a[2] || '';
      let label = nmLong || nm;
      for (const key in p) if (/identity data\.name$/i.test(key) && p[key]) label = p[key];
      // oppervlakten volgens NEN 2580 zijn geen kamers. Het gebruiksoppervlak van een woning is de contour van die woning, de rest (BVO, VVO) slaat de lezer over.
      // Hetzelfde geldt voor voorwerpen die als IfcSpace zijn uitgevoerd (naam 'Familie:Type:ID', bijv. fietsenrekken) en andere vlakken ('Area:ID')
      const go = /^GO\b.*woon|gebruiksoppervlak\w*.*woon/i, gbo = [label, nmLong].some((t) => /\bGBO\b/i.test(t) || go.test(t));
      if (!gbo && (/:\d{4,}$/.test(nm) || [label, nmLong].some((t) => /^(GO|BVO|VVO|NVO|GVO|TO)\b/.test(t) || /(vloer|gebruiks|verhuur)\w*oppervlak/i.test(t)))) continue;
      if (!bnr && gbo) { const mm = [label, nmLong, nm].map((t) => String(t).match(/(?:^|\s)(\S*\d\S*)\s+GBO\b/i) || String(t).match(/^\s*(\d{2,4})(?![\d.,])\b/)).find(Boolean); if (mm) bnr = mm[1]; } // '501 GBO', 'C103 GBO', '0.01 GBO'
      let rnr = ''; for (const key in p) if (RNRNAAM.test(key.slice(key.indexOf('.') + 1)) && p[key]) rnr = p[key];
      // oppervlakte (netto uit de hoeveelheden, anders uit een eigenschap) en woningtype, voor op de tekening
      let m2 = 0, wt = ''; for (const s of (this.ps && this.ps.get(q)) || []) { if (this.type(s) !== 'IFCELEMENTQUANTITY') continue; for (const r of (this.get(s) || [])[5] || []) { const h = r && r.r && this.type(r.r) === 'IFCQUANTITYAREA' ? this.get(r.r) : null; if (h && /^net(to)?\s?floor\s?area$/i.test(h[0] || '')) m2 = +h[3] || 0; } }
      for (const key in p) { const k = key.slice(key.indexOf('.') + 1); if (!m2 && /^(area|oppervlakte?)$/i.test(k)) m2 = +p[key] || 0; if (/^(?:[\d.]+\s+)?(?:[a-z]{2,5}_)?woningtype$|^[\d.]+\s+type$/i.test(k) && p[key] != null && String(p[key]).length < 13) wt = String(p[key]); }
      sp.push({ ...(m2 > 0 ? { m2: m2 > 2000 ? m2 / 1e6 : m2 } : {}), ...(wt ? { wt } : {}), name: String(label), nr: String(nm), rnr, guid: a[0] || '', bnr, gbo, ...(hl.length ? { hl } : {}), poly: (part.vorm || part.poly).map(([x, y]) => [sc(x), sc(y)]), z0: sc(part.z0), z1: sc(part.z1), storey: cont.get(q) || parent.get(q) || null });
    }
    { const t = bnrTekst(sp.map((x) => x.bnr)); for (const x of sp) x.bnr = t(x.bnr); bnrVolledig(sp); }
    // wanden en overige doorsneden
    post({ type: 'progress', id, msg: 'Wanden', pct: 86 });
    // eigenschappen kunnen ook op het wandtype staan; wat bij de wand zelf is ingevuld, gaat voor
    const wandType = new Map(), typeProps = new Map(); { const W = new Set(solids); for (const r of this.of('IFCRELDEFINESBYTYPE')) { const a = this.get(r); this.cache.delete(r); if (a && a[5] && a[5].r) for (const o of a[4] || []) if (o && W.has(o.r)) wandType.set(o.r, a[5].r); } }
    const vanType = (q) => { const t = wandType.get(q); if (!t) return {}; if (!typeProps.has(t)) { const a = this.get(t) || []; typeProps.set(t, this.props(t, Array.isArray(a[5]) ? a[5].filter((x) => x && x.r).map((x) => x.r) : [])); } return typeProps.get(t); };
    const walls = [];
    for (const q of solids) {
      const t = this.type(q); const W = this.prodPlace(q);
      const b = this.body(q, W, U); if (!b.parts || !b.parts.length) continue;
      const isWall = t.startsWith('IFCWALL') || wallLike.has(q);
      if (wallLike.has(q)) { let z0 = Infinity, z1 = -Infinity; for (const pt of b.parts) { z0 = Math.min(z0, pt.z0); z1 = Math.max(z1, pt.z1); } if (sc(z1) - sc(z0) < 1200) { this.cache.delete(q); continue; } } // alleen staande elementen
      const p = isWall ? { ...vanType(q), ...this.props(q) } : {};
      let lb = false, lbo = isWall, ext = false, fire = ''; // lbo: in het model staat niet of de wand dragend is
      for (const key in p) { const k = key.split('.').pop(); if (k === 'LoadBearing' && p[key] != null) { lbo = false; if (p[key] === true) lb = true; } if (k === 'IsExternal' && p[key] === true) ext = true; if (/^FireRating$|brandwerend|WBDBO/i.test(k)) fire = brandTekst(p[key]) || fire; }
      const a = this.get(q);
      for (const part of b.parts) {
        if (part.poly.length < 3) continue;
        walls.push({ id: q, t: isWall ? 'w' : 'm', name: a[2] || '', lb, ...(lbo ? { lbo } : {}), ext, fire, poly: part.poly.map(([x, y]) => [sc(x), sc(y)]), z0: sc(part.z0), z1: sc(part.z1) });
      }
      this.cache.delete(q);
    }
    // vloeren (alleen voor de 3D-weergave)
    const slabs = [];
    for (const q of slabIds) {
      const W = this.prodPlace(q); const b = this.body(q, W, U); if (!b.parts) continue;
      for (const part of b.parts) { if (part.poly.length < 3 || sc(part.z1 - part.z0) > 1500) continue; slabs.push({ id: q, name: String((this.get(q) || [])[2] || ''), poly: part.poly.map(([x, y]) => [sc(x), sc(y)]), z0: sc(part.z0), z1: sc(part.z1) }); }
      this.cache.delete(q);
    }
    // openingen (sparingen in wanden) om deurgaten in de doorsnede te tonen
    post({ type: 'progress', id, msg: 'Openingen', pct: 93 });
    const openings = [];
    for (const r of this.of('IFCRELVOIDSELEMENT')) {
      const a = this.get(r); const o = a[5] && a[5].r; if (!o) continue;
      const host = this.type(a[4].r); if (!host || !host.startsWith('IFCWALL')) continue;
      const W = this.prodPlace(o); const b = this.body(o, W, U);
      for (const part of b.parts || []) if (part.poly.length >= 3) openings.push({ poly: part.poly.map(([x, y]) => [sc(x), sc(y)]), z0: sc(part.z0), z1: sc(part.z1) });
    }
    // deuren en ramen: hun contour sluit deuropeningen af bij het aanwijzen van ruimtes
    post({ type: 'progress', id, msg: 'Deuren en ramen', pct: 96 });
    const doors = [], swings = [];
    for (const T of ['IFCDOOR', 'IFCWINDOW', 'IFCDOORSTANDARDCASE', 'IFCWINDOWSTANDARDCASE']) for (const q of this.of(T)) {
      try {
        const W = this.prodPlace(q); const nm = String((this.get(q) || [])[2] || '');
        // aanduiding van de draairichting in een (gevel)kozijn: het 2D-symbool voor de plattegrond, ook als er geen 3D-vorm is
        if (/draairichting/i.test(nm)) { const fp = this.footprint(q, W, U); if (fp) swings.push({ name: nm, t: T.includes('DOOR') ? 'd' : 'w', z: sc(W[11]), lines: fp.map((l) => l.map(([x, y]) => [sc(x), sc(y)])) }); }
        const b = this.body(q, W, U); if (!b.parts || !b.parts.length) continue;
        const pts = []; let z0 = Infinity, z1 = -Infinity; for (const pt of b.parts) { for (const p of pt.poly) pts.push(p); if (pt.z0 < z0) z0 = pt.z0; if (pt.z1 > z1) z1 = pt.z1; }
        const kv = kiepVorm(b.parts), h = hull(pts); if (h.length >= 3) doors.push({ id: q, ...(kv ? { kiep: { H: kv.H.map(sc), t: kv.t, n: kv.n, r: sc(kv.r) } } : {}), poly: h.map(([x, y]) => [sc(x), sc(y)]), z0: sc(z0), z1: sc(z1), t: T.includes('DOOR') ? 'd' : 'w', name: nm, np: b.parts.length, R: W.slice(0, 9), org: [sc(W[9]), sc(W[10]), sc(W[11])], rep: T.includes('DOOR') || (/kozijn/i.test(nm) && sc(z1 - z0) > 1800 && sc(z1 - z0) < 3200 && h.every((p) => Math.hypot(p[0] - h[0][0], p[1] - h[0][1]) * U.len < 1500)) /* binnendeurkozijn: gaat mee als de deur verplaatst wordt */ ? (() => { try { return this.geoRep(q, geo); } catch { return null; } })() : null });
      } catch { /* deur zonder bruikbare geometrie */ }
      this.cache.delete(q);
    }
    // kozijnen en gevelelementen voor de 3D-weergave: per onderdeel een omhullende met hoogte
    post({ type: 'progress', id, msg: 'Kozijnen en gevelelementen', pct: 97 });
    const facade = []; let nhek = 0, nfp = 0, nmesh = 0; this.mesh = true;
    const FCLS = (T, nm) => {
      if (/draairichting|deurkruk|kruk|symbool|2d|annotat|maatvoer|elektra|afdekraam|wcd|schakel|regeling|mv.?unit|inbouwdoos|leiding/i.test(nm)) return null;
      if (/glas|glass|vlakvulling|beglazing/i.test(nm) && !/paneel|panel/i.test(nm)) return 'g';
      if (T === 'IFCRAILING' || /hekwerk|balustrade|railing|leuning/i.test(nm)) return 'h';
      if (T === 'IFCMEMBER' || T === 'IFCPLATE' || T.startsWith('IFCWINDOW') || /kozijn|dorpel|mullion|stijl|\bregel\b|\braam|bovenlicht|aftimmering|vensterbank/i.test(nm)) return T.startsWith('IFCDOOR') ? 'd' : 'k';
      if (T.startsWith('IFCDOOR')) return /onderdorpel|kozijn/i.test(nm) ? 'k' : 'd';
      if (/waterslag|strip|zetwerk|rekwerk|bamboe|buitenblad|gevel|lamel|luifel|boeideel|daktrim|trim|bekleding|beplating|gevelpaneel|metselwerk|steenstrip/i.test(nm) && !/spouwlat|constructiehout|isolatie|elektra|leiding/i.test(nm)) return 'f';
      return null;
    };
    const fq = [], fl = []; // gevelbekleding en dergelijke (f) als laatste, zodat kozijnen en hekwerken voorgaan als het model erg fijn is
    for (const T of ['IFCMEMBER', 'IFCPLATE', 'IFCWINDOW', 'IFCWINDOWSTANDARDCASE', 'IFCDOOR', 'IFCDOORSTANDARDCASE', 'IFCRAILING', 'IFCCURTAINWALL', 'IFCCOVERING', 'IFCBUILDINGELEMENTPROXY']) for (const q of this.of(T)) {
      const a = this.get(q) || []; const c = FCLS(T, String(a[2] || '') + ' ' + String(a[4] || '')); if (!c || (T === 'IFCCOVERING' && c !== 'f')) { if (T === 'IFCBUILDINGELEMENTPROXY') this.cache.delete(q); continue; }
      (c === 'f' ? fl : fq).push([q, c]);
    }
    for (const [q, c] of fq.concat(fl)) {
      if (nfp > 400000) break;
      try {
        const a = this.get(q) || [];
        const W = this.prodPlace(q); const b = this.body(q, W, U); if (!b.parts || !b.parts.length) { this.cache.delete(q); continue; }
        const parts = []; let z0 = Infinity, z1 = -Infinity;
        for (const pt of b.parts.slice(0, 400)) { if (pt.poly.length < 3 || !(pt.z1 > pt.z0)) continue; const h = hull(pt.poly); if (h.length < 3) continue; const bbh = c === 'h' && pt.mesh && sc(Math.max(...h.map((p) => p[0])) - Math.min(...h.map((p) => p[0]))) > 300 && sc(Math.max(...h.map((p) => p[1])) - Math.min(...h.map((p) => p[1]))) > 300; /* hekwerk om de hoek of schuin: de omhullende is te grof voor de plattegrond, dus altijd met de echte vorm */
          const ms = pt.mesh && (nmesh + pt.mesh.length < 9e6 || (bbh && (nhek += pt.mesh.length) < 2e6)) ? Int32Array.from(pt.mesh, sc) : null; if (ms) nmesh += ms.length; parts.push({ poly: h.map(([x, y]) => [sc(x), sc(y)]), z0: sc(pt.z0), z1: sc(pt.z1), ...(ms ? { mesh: ms } : {}), ...(pt.perf ? { perf: 1 } : {}) }); if (pt.z0 < z0) z0 = pt.z0; if (pt.z1 > z1) z1 = pt.z1; }
        if (parts.length) { facade.push({ id: q, c, name: String(a[2] || ''), z0: sc(z0), z1: sc(z1), parts }); nfp += parts.length; }
      } catch { /* zonder geometrie */ }
      this.cache.delete(q);
    }
    this.mesh = false;
    // keukenblok (en ander vast meubilair): contour en hoogte, voor een gestippelde weergave
    // trappen: de treden van boven gezien (randen van de horizontale vlakken, per hoogte)
    const trap = []; this.mesh = this.vlakken = true;
    for (const T of ['IFCSTAIRFLIGHT', 'IFCSTAIR']) for (const q of this.of(T)) {
      try { if (trap.length > 3000) break; const W = this.prodPlace(q), b = this.body(q, W, U); if (b.parts && b.parts.length) { const t = trapTreden(b.parts.flatMap((p) => (p.mesh ? [p.mesh] : [])), sc); if (t) trap.push({ id: q, name: String((this.get(q) || [])[2] || ''), ...t }); } } catch { /* trap zonder bruikbare geometrie */ }
      this.cache.delete(q);
    }
    this.mesh = this.vlakken = false;
    const furn = [];
    for (const T of ['IFCFURNISHINGELEMENT', 'IFCFURNITURE', 'IFCSYSTEMFURNITUREELEMENT']) for (const q of this.of(T)) {
      try {
        const a = this.get(q) || []; const nm = String(a[2] || '') + ' ' + String(a[4] || ''); let ps = {}; try { ps = this.props(q) || {}; } catch { ps = {}; }
        const all = nm + ' ' + Object.values(ps).join(' '); if (!/keuken|kitchen|aanrecht|73\.10|kook/i.test(all)) { this.cache.delete(q); continue; }
        const W = this.prodPlace(q); this.omtrek = true; let b; try { b = this.body(q, W, U); } finally { this.omtrek = false; } if (!b.parts || !b.parts.length) continue;
        const pts = []; let z0 = Infinity, z1 = -Infinity; for (const pt of b.parts) { for (const p of pt.poly) pts.push(p); if (pt.z0 < z0) z0 = pt.z0; if (pt.z1 > z1) z1 = pt.z1; }
        const h = hull(pts); if (h.length >= 3) furn.push({ poly: h.map(([x, y]) => [sc(x), sc(y)]), z0: sc(z0), z1: sc(z1), name: String(a[2] || ''), parts: b.parts.length > 1 && b.parts.length < 400 ? b.parts.map((pt) => ({ poly: (pt.vorm || hull(pt.poly)).map(([x, y]) => [sc(x), sc(y)]), z0: sc(pt.z0), z1: sc(pt.z1) })) : null });
      } catch { /* zonder geometrie */ }
      this.cache.delete(q);
    }
    // welke eigenschappensets en welk type horen bij de getoonde elementen (de inhoud wordt pas gelezen als erom gevraagd wordt)
    const toon = new Set(); for (const l of [items, items.flatMap((i) => i.delen || []), walls, slabs, doors, facade]) for (const x of l) toon.add(x.id);
    const ps = {}, ty = {};
    for (const [T, k] of [['IFCRELDEFINESBYPROPERTIES', 0], ['IFCRELDEFINESBYTYPE', 1]]) for (const r of this.of(T)) { const a = this.get(r); this.cache.delete(r); if (!a || !a[5] || !a[5].r) continue;
      for (const o of a[4] || []) if (o && toon.has(o.r)) { if (k) ty[o.r] = a[5].r; else (ps[o.r] || (ps[o.r] = [])).push(a[5].r); } }
    const stName = new Map(storeys.map((s) => [s.id, s]));
    for (const it of items.flatMap((i) => [i, ...(i.delen || [])])) { const s = stName.get(it.storey); it.storeyElev = s ? s.elev : null; }
    const counts = {};
    for (const it of items) counts[it.kind] = (counts[it.kind] || 0) + 1;
    post({ type: 'progress', id, msg: 'Klaar', pct: 100 });
    { const los = []; for (const q of this.of('IFCBUILDINGELEMENTPROXY')) { const nm = String((this.get(q) || [])[2] || ''); if (!/^(operation|swing|draaicirkel|deurzwaai)/i.test(nm)) continue; try { const b = this.body(q, this.prodPlace(q), U); for (const p of b.parts || []) los.push({ poly: p.poly.map(([x, y]) => [sc(x), sc(y)]), z0: sc(p.z0) }); } catch { /* zonder vorm */ } } if (los.length) draaiLos(doors, los); }
    draaiUitNaam(doors);
    return { schema: this.schema, app: this.app, onb: elec.length > nonb ? [...onb].sort((a, b) => b[1] - a[1]) : [], /* namen die de app niet herkent, alleen bij een model dat vooral uit elektrapunten bestaat */ entities: this.count, storeys, items, wpts, spaces: sp, walls, openings, doors, swings, trap, slabs, furn, facade, dalux: dx, counts, U: S, ang: U.ang, geo: Object.fromEntries(geo), ps, ty, off: { S: this.S.slice(0, this.T.length), E: this.E.slice(0, this.T.length) } };
  }
}

/* ---------- één product, meer elementen ----------
   Sommige elektrapunten bestaan in het model uit losse elementen: een dubbele wcd als raam ("dmv twee elementen") met de enkele wcd's
   er los in, of een data-aansluiting als leiding met de jack erbij. Voor de koper is dat één punt. Het raam (of de leiding) blijft over,
   op het midden van de onderdelen; delen = alle elementen zoals ze in het model staan, het raam eerst. hart = midden (x, y) en breedte
   van de vorm per element: het invoegpunt van een raam ligt soms aan de zijkant. */
const RAAMVAK = { 'wcd-2': 2, 'wcd-2x': 2, 'wcd-2v': 2, 'wcd-3': 3, 'wcd-4': 4 }, JACK = /jack|rj\s?-?45|connector/i;
function eenProduct(items, hart) {
  const weg = new Set(), hz = (i) => (i.gz != null && i.gh <= 600 ? i.gz : i.z), hm = (i) => (Math.abs(hz(i) - i.z) > 100 ? hz(i) : i.z), gem = (l, f) => Math.round(l.reduce((a, i) => a + f(i), 0) * 10 / l.length) / 10;
  // één element per plek: ligt alles dubbel in het model, dan krijgt elk raam zijn eigen wcd's
  const perPlek = (l) => { const u = []; for (const e of l) if (!u.some((q) => Math.hypot(q.x - e.x, q.y - e.y, hz(q) - hz(e)) < 15)) u.push(e); return u; };
  const samen = (r, l) => { for (const e of l) weg.add(e); const delen = [{ ...r }, ...l]; r.delen = delen; r.x = gem(l, (e) => e.x); r.y = gem(l, (e) => e.y); r.z = gem(l, hm); if (r.gz != null) r.gz = r.z;
    if (Math.hypot(r.lz[0], r.lz[1]) < 0.7) r.lz = l[0].lz; for (const k of ['bnr0', 'best']) { const e = !r[k] && l.find((q) => q[k]); if (e) r[k] = e[k]; } r.bw = r.bw || l.some((e) => e.bw); };
  const een = items.filter((i) => i.kind === 'wcd-1');
  if (een.length) for (const r of items) {
    const n = RAAMVAK[r.kind]; if (!n) continue; const h = hart.get(r.id), v = h && h.b < 450 ? h : null, c = v || r, ver = v ? n * 36 + 25 : 170; // zonder bruikbare vorm telt het invoegpunt, met meer speling
    const l = perPlek(een.filter((e) => !weg.has(e) && Math.abs(e.x - c.x) < ver && Math.abs(e.y - c.y) < ver && Math.hypot(e.x - c.x, e.y - c.y) < ver && Math.abs(hz(e) - hz(r)) < n * 36 + 20)); if (l.length !== n) continue;
    // naast of boven elkaar met de maat van een inbouwdoos ertussen, en hun midden is het midden van het raam
    let a = l[0], b = l[1], ver2 = 0; for (const p of l) for (const q of l) { const d = Math.hypot(p.x - q.x, p.y - q.y, hz(p) - hz(q)); if (d > ver2) { ver2 = d; a = p; b = q; } } if (ver2 < (n - 1) * 55 || ver2 > (n - 1) * 110) continue;
    const mx = gem(l, (e) => e.x) - c.x, my = gem(l, (e) => e.y) - c.y, k = Math.hypot(b.x - a.x, b.y - a.y), opzij = k > 30 ? Math.abs(mx * (b.y - a.y) - my * (b.x - a.x)) / k : Math.hypot(mx, my);
    if (opzij < 45 && Math.hypot(mx, my) < (v ? 45 : 130)) samen(r, l);
  }
  const data = items.filter((i) => i.kind === 'data');
  for (const r of data) { if (JACK.test(r.name)) continue; const l = perPlek(data.filter((e) => JACK.test(e.name) && !weg.has(e) && Math.hypot(e.x - r.x, e.y - r.y) < 40 && Math.abs(hz(e) - hz(r)) < 90)); if (l.length) samen(r, l); }
  return weg.size ? items.filter((i) => !weg.has(i)) : items;
}

/* ---------- hulpfuncties ---------- */
function I() { return [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; }
function mul(A, B) {
  return [
    A[0] * B[0] + A[1] * B[3] + A[2] * B[6], A[0] * B[1] + A[1] * B[4] + A[2] * B[7], A[0] * B[2] + A[1] * B[5] + A[2] * B[8],
    A[3] * B[0] + A[4] * B[3] + A[5] * B[6], A[3] * B[1] + A[4] * B[4] + A[5] * B[7], A[3] * B[2] + A[4] * B[5] + A[5] * B[8],
    A[6] * B[0] + A[7] * B[3] + A[8] * B[6], A[6] * B[1] + A[7] * B[4] + A[8] * B[7], A[6] * B[2] + A[7] * B[5] + A[8] * B[8],
    A[0] * B[9] + A[1] * B[10] + A[2] * B[11] + A[9], A[3] * B[9] + A[4] * B[10] + A[5] * B[11] + A[10], A[6] * B[9] + A[7] * B[10] + A[8] * B[11] + A[11]];
}
function ap(M, p) { const z = p[2] || 0; return [M[0] * p[0] + M[1] * p[1] + M[2] * z + M[9], M[3] * p[0] + M[4] * p[1] + M[5] * z + M[10], M[6] * p[0] + M[7] * p[1] + M[8] * z + M[11]]; }
function norm(v) { const l = Math.hypot(v[0], v[1], v[2] || 0) || 1; return [v[0] / l, v[1] / l, (v[2] || 0) / l]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
// opeenvolgende dubbele punten (ook het sluitpunt) weghalen
function zonderDubbel(p) { const u = []; for (const q of p) { const l = u[u.length - 1]; if (!l || Math.abs(l[0] - q[0]) > 1e-9 || Math.abs(l[1] - q[1]) > 1e-9) u.push(q); } while (u.length > 1 && Math.abs(u[0][0] - u[u.length - 1][0]) < 1e-9 && Math.abs(u[0][1] - u[u.length - 1][1]) < 1e-9) u.pop(); return u; }
const opp2 = (p) => { let A = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; A += p[i][0] * q[1] - q[0] * p[i][1]; } return A / 2; };
// gaten met een brug aan de buitenlijn knopen, zodat de veelhoek met oorknippen gevuld kan worden
function metGaten(buiten, gaten) {
  if (buiten.length + gaten.reduce((n, g) => n + g.length, 0) > 1500) return buiten; // heel fijn vlak: zonder gaten, anders duurt het laden te lang
  let P = opp2(buiten) < 0 ? buiten.slice().reverse() : buiten.slice(); const G = gaten.map((g) => (opp2(g) > 0 ? g.slice().reverse() : g.slice())); const maxX = (g) => Math.max(...g.map((p) => p[0]));
  G.sort((a, b) => maxX(b) - maxX(a));
  const kruist = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); const s1 = o(a, b, c), s2 = o(a, b, d), s3 = o(c, d, a), s4 = o(c, d, b); return s1 * s2 < 0 && s3 * s4 < 0; };
  const snijdt = (a, b, l) => { const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    for (let k = 0; k < l.length; k++) { const c = l[k], d = l[k + 1 === l.length ? 0 : k + 1]; if ((c[0] < x0 && d[0] < x0) || (c[0] > x1 && d[0] > x1) || (c[1] < y0 && d[1] < y0) || (c[1] > y1 && d[1] > y1)) continue; if (kruist(a, b, c, d)) return true; } return false; };
  for (let gi = 0; gi < G.length; gi++) { const g = G[gi]; let i = 0; for (let k = 1; k < g.length; k++) if (g[k][0] > g[i][0]) i = k; const m = g[i];
    // van dichtbij naar ver: het eerste punt van de buitenlijn dat zonder kruising te bereiken is
    const af = P.map((q, j) => [(q[0] - m[0]) ** 2 + (q[1] - m[1]) ** 2, j]).sort((x, y) => x[0] - y[0]); let best = -1;
    for (let k = 0; k < af.length && k < 60; k++) { const q = P[af[k][1]]; if (snijdt(m, q, P)) continue; let vrij = true; for (let h = gi; h < G.length && vrij; h++) if (snijdt(m, q, G[h])) vrij = false; if (vrij) { best = af[k][1]; break; } }
    if (best >= 0) P = [...P.slice(0, best + 1), ...g.slice(i), ...g.slice(0, i + 1), ...P.slice(best)]; }
  return P;
}
// vlak in 3D (buitenlijn en eventuele gaten) naar driehoeken; bolle vlakken als waaier
/* Hoogtelijnen onder een schuin dak: waar is het plafond 1500, 2100 en 2600 mm boven de vloer? Snijdt de schuine vlakken van de ruimte op die hoogtes
   en voegt stukken in elkaars verlengde samen. Geeft [hoogte, x1, y1, x2, y2] in mm. */
function hoogteLijnen(m, vloer, sc) {
  const uit = [], v0 = sc(vloer);
  for (const h of [1500, 2100, 2600]) { const z = v0 + h, l = [];
    for (let i = 0; i + 8 < m.length; i += 9) { const p = [0, 3, 6].map((k) => [sc(m[i + k]), sc(m[i + k + 1]), sc(m[i + k + 2])]);
      const u = [0, 1, 2].map((k) => p[1][k] - p[0][k]), w = [0, 1, 2].map((k) => p[2][k] - p[0][k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], s = Math.abs(n[2]) / (Math.hypot(...n) || 1); if (s < 0.1 || s > 0.995) continue; // recht of plat vlak
      const X = []; for (let k = 0; k < 3; k++) { const a = p[k], b = p[(k + 1) % 3]; if ((a[2] > z) !== (b[2] > z)) { const t = (z - a[2]) / (b[2] - a[2]); X.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
      if (X.length === 2 && Math.hypot(X[0][0] - X[1][0], X[0][1] - X[1][1]) > 1) l.push(X); }
    for (let klaar = false; !klaar;) { klaar = true;
      for (let i = 0; i < l.length && klaar; i++) for (let j = i + 1; j < l.length; j++) { const [a, b] = l[i], [c, d] = l[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], pr = (q) => (q[0] - a[0]) * t[0] + (q[1] - a[1]) * t[1], af = (q) => Math.abs((q[1] - a[1]) * t[0] - (q[0] - a[0]) * t[1]);
        if (af(c) > 5 || af(d) > 5 || Math.max(pr(c), pr(d)) < -5 || Math.min(pr(c), pr(d)) > L + 5) continue; const q = [0, L, pr(c), pr(d)], lo = Math.min(...q), hi = Math.max(...q); l[i] = [[a[0] + t[0] * lo, a[1] + t[1] * lo], [a[0] + t[0] * hi, a[1] + t[1] * hi]]; l.splice(j, 1); klaar = false; break; } }
    for (const [a, b] of l) if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 300) uit.push([h, ...[...a, ...b].map(Math.round)]); }
  return uit;
}
/* Draaicirkels die als los object naast de deur in het model staan (Revit-familie 'Operation'): een kwartcirkel van deurbreed, aan het scharnier van de deur.
   De deur krijgt die vorm, net als deuren waar de draaicirkel in zit. Geeft het aantal. */
function draaiLos(doors, los) {
  const kw = los.filter((q) => { const p = q.poly; if (p.length < 7) return false; return p.some((h) => { const d = p.filter((e) => e !== h).map((e) => Math.hypot(e[0] - h[0], e[1] - h[1])).filter((e) => e > 1), hi = Math.max(...d), lo = Math.min(...d); return hi > 500 && hi < 1500 && (hi - lo) / hi < 0.02; }); }); let n = 0;
  const box = (p) => [Math.min(...p.map((e) => e[0])), Math.min(...p.map((e) => e[1])), Math.max(...p.map((e) => e[0])), Math.max(...p.map((e) => e[1]))], koz = doors.filter((d) => d.t === 'w').map((d) => [d, box(d.poly)]);
  for (const d of doors) { if (d.t !== 'd' || d.z1 - d.z0 < 1500) continue; const b = box(d.poly), br = Math.max(b[2] - b[0], b[3] - b[1]); if (Math.min(b[2] - b[0], b[3] - b[1]) > 400) continue; // heeft al een draaicirkel
    const q = kw.find((k) => { const c = box(k.poly), br2 = Math.max(c[2] - c[0], c[3] - c[1]); return !k.weg && Math.abs(k.z0 - d.z0) < 300 && Math.abs(br2 - br) < 150 && c[0] < b[2] + 60 && c[2] > b[0] - 60 && c[1] < b[3] + 60 && c[3] > b[1] - 60 && Math.max(Math.min(b[2], c[2]) - Math.max(b[0], c[0]), Math.min(b[3], c[3]) - Math.max(b[1], c[1])) > br * 0.8; }); if (!q) continue;
    q.weg = 1; const m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], k = koz.find(([w, c]) => Math.abs(w.z0 - d.z0) < 300 && m[0] > c[0] - 30 && m[0] < c[2] + 30 && m[1] > c[1] - 30 && m[1] < c[3] + 30); d.koz = k ? k[0].poly : d.poly; d.poly = q.poly; n++; }
  return n;
}
function vlakTri(lus, m) {
  const f = lus[0], n = f.length; let nx = 0, ny = 0, nz = 0; for (let i = 0; i < n; i++) { const a = f[i], b = f[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
  const X = Math.abs(nx), Y = Math.abs(ny), Z = Math.abs(nz); const u = X >= Y && X >= Z ? 1 : 0, v = Z >= X && Z >= Y ? 1 : 2; const p2 = (l) => l.map((q) => [q[u], q[v], q]);
  let bol = lus.length === 1; if (bol && n > 3) { let sg = 0; const p = p2(f); for (let i = 0; i < n && bol; i++) { const a = p[i], b = p[(i + 1) % n], c = p[(i + 2) % n]; const k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(k) < 1e-9) continue; if (!sg) sg = Math.sign(k); else if (Math.sign(k) !== sg) bol = false; } }
  if (bol) { for (let k = 1; k + 1 < n; k++) m.push(...f[0], ...f[k], ...f[k + 1]); return; }
  const L = lus.map(p2).map(zonderDubbel).filter((l) => l.length >= 3); if (!L.length) return; const q = L.length > 1 ? metGaten(L[0], L.slice(1)) : L[0]; for (const k of ear2(q)) m.push(...q[k][2]);
}
function prismaTri(poly, z0, z1, m) { const t = ear2(poly); for (let i = 0; i < t.length; i += 3) for (const z of [z0, z1]) for (const k of [t[i], t[i + 1], t[i + 2]]) m.push(poly[k][0], poly[k][1], z);
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; m.push(a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z0, b[0], b[1], z1, a[0], a[1], z1); } }
// driehoeken van een (concave) veelhoek via oorknippen; indexen
function ear2(p) {
  const n = p.length; if (n < 3) return []; if (n === 3) return [0, 1, 2]; let A = 0; for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; A += p[i][0] * q[1] - q[0] * p[i][1]; }
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); const tri = [];
  // gesloten lijst van punten; in = inspringend (alleen die kunnen in een oor liggen)
  const nx = new Int32Array(n), pv = new Int32Array(n), inn = new Uint8Array(n); const d = A < 0 ? -1 : 1; for (let i = 0; i < n; i++) { nx[i] = (i + d + n) % n; pv[i] = (i - d + n) % n; }
  const meet = (i) => { inn[i] = cr(p[pv[i]], p[i], p[nx[i]]) <= 0 ? 1 : 0; }; for (let i = 0; i < n; i++) meet(i);
  let R = []; for (let i = 0; i < n; i++) if (inn[i]) R.push(i); const weg = new Uint8Array(n); let over = n, i = 0, mis = 0;
  while (over > 3 && mis <= over) {
    const ia = pv[i], ic = nx[i]; let oor = !inn[i];
    if (oor) { const a = p[ia], b = p[i], c = p[ic]; for (const j of R) { if (weg[j] || !inn[j] || j === ia || j === i || j === ic) continue; const q = p[j];
      if ((q[0] === a[0] && q[1] === a[1]) || (q[0] === b[0] && q[1] === b[1]) || (q[0] === c[0] && q[1] === c[1])) continue; if (cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0) { oor = false; break; } } }
    if (!oor) { i = ic; mis++; continue; }
    tri.push(ia, i, ic); weg[i] = 1; nx[ia] = ic; pv[ic] = ia; over--; mis = 0; meet(ia); meet(ic); i = ic; if (R.length > 32 && over % 64 === 0) R = R.filter((j) => !weg[j] && inn[j]);
  }
  // rest: driehoek, of (bij een lastige vorm) een waaier
  const rest = [i]; for (let j = nx[i]; j !== i && rest.length < over; j = nx[j]) rest.push(j); for (let k = 1; k + 1 < rest.length; k++) tri.push(rest[0], rest[k], rest[k + 1]);
  return tri;
}
function hull(P) {
  const pts = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (pts.length < 3) return pts;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop(); return lo.concat(up);
}
function trimPt(m, list) { for (const v of list || []) if (v && v.r) { const p = m.get(v.r)[0]; return [p[0], p[1]]; } return null; }
function trimAng(m, list, inv, U) {
  for (const v of list || []) if (v && v.r) { const p = m.get(v.r)[0]; return inv([p[0], p[1]]); }
  for (const v of list || []) if (typeof v === 'number') return v * U.ang;
  return null;
}

/* ---------- STEP-argumenten ---------- */
function parseArgs(s) {
  let i = 0; const n = s.length;
  function ws() { while (i < n) { const c = s.charCodeAt(i); if (c === 32 || c === 10 || c === 13 || c === 9) i++; else break; } }
  function val() {
    ws(); const c = s[i];
    if (c === '(') { i++; const arr = []; ws(); while (i < n && s[i] !== ')') { arr.push(val()); ws(); if (s[i] === ',') i++; ws(); } i++; return arr; }
    if (c === "'") {
      i++; let out = '';
      for (;;) { const j = s.indexOf("'", i); if (j < 0) { out += s.slice(i); i = n; break; } if (s[j + 1] === "'") { out += s.slice(i, j + 1); i = j + 2; continue; } out += s.slice(i, j); i = j + 1; break; }
      return dec(out);
    }
    if (c === '#') { i++; let j = i; while (j < n) { const d = s.charCodeAt(j); if (d < 48 || d > 57) break; j++; } const r = +s.slice(i, j); i = j; return { r }; }
    if (c === '$' || c === '*') { i++; return null; }
    if (c === '.') { const j = s.indexOf('.', i + 1); const v = s.slice(i + 1, j); i = j + 1; return v === 'T' ? true : v === 'F' ? false : v === 'U' ? null : v; }
    const cc = s.charCodeAt(i);
    if ((cc >= 65 && cc <= 90) || (cc >= 97 && cc <= 122)) { const j = s.indexOf('(', i); i = j + 1; const v = val(); ws(); if (s[i] === ')') i++; return v; }
    let j = i; while (j < n && s[j] !== ',' && s[j] !== ')') j++; const v = parseFloat(s.slice(i, j)); i = j; return v;
  }
  const out = []; ws();
  while (i < n) { out.push(val()); ws(); if (s[i] === ',') i++; else break; }
  return out;
}
function dec(s) {
  if (s.indexOf('\\') < 0) return s;
  return s.replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, h) => { let o = ''; for (let k = 0; k < h.length; k += 4) o += String.fromCharCode(parseInt(h.substr(k, 4), 16)); return o; })
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\S\\(.)/g, (_, ch) => String.fromCharCode(ch.charCodeAt(0) + 128));
}
