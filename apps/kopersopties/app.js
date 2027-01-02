/* Kopersopties elektra — hoofdapplicatie */
{
const BOXC = new Map(); // contour per verdieping|bouwnummer
const SYMDATA = {"lab": {"wcd-1-sw": ["", ""], "perilex": ["", "2x230V"], "wcd-s": ["", "S"], "kook3f": ["", "400V"], "cee": ["", "400V"], "cee-sw": ["", "400V"], "zonw": ["", "ZW"], "ap": ["", "230V"], "ap3": ["", "400V"], "cai": ["", "CAI"], "aard": ["", "CAP"], "gk": ["", "GK"], "gong": ["", "S"], "wcd-wd": ["", "WD"], "wcd-wm": ["", "WM"], "wcd-er": ["", "ER"], "wcd-ak": ["", "AK"], "wcd-kk": ["", "KK"], "wcd-mv": ["", "MV"], "wcd-vw": ["", "VW"], "wcd-combi": ["", "Combi"], "wcd-oven": ["", "Oven"], "wcd-q": ["", "Q"], "wcd-cd": ["", "CD"], "wcd-wp": ["", "WP"], "sch-t": ["", "T"], "sch-dim": ["", "D"], "wcd-2-duo": ["", "duo"], "lp-verhuisfitting": ["", "VHF"], "data-ll": ["", "LL"], "ev-lader": ["", "LS"], "pv-omvormer": ["", ""], "aardlek": ["", ""]}, "keys": ["wcd-1", "wcd-2", "wcd-2v", "wcd-2x", "wcd-3", "wcd-mk", "wcd-4", "wcd-1-sw", "wcd-2-sw", "sch-1", "sch-2", "wcd-sch", "wcd-s", "lp-plafond", "lp-wand", "rm", "th", "co2", "wtw", "vf", "bel", "data", "ll", "bm", "vloerpot-1", "vloerpot-2", "vloerpot-2d", "perilex", "sch-w", "sch-k", "sch-t", "sch-dim", "lp-buiten", "lap", "zonw", "ap", "ap3", "cai", "aard", "ev", "gk", "gong", "kook3f", "cee", "cee-sw", "vloerpot-2c", "vloerpot-2dc", "wcd-wd", "wcd-wm", "wcd-er", "wcd-ak", "wcd-kk", "wcd-mv", "wcd-vw", "wcd-combi", "wcd-oven", "wcd-q", "wcd-cd", "wcd-wp", "mv-in", "mv-out", "wcd-2-duo", "sch-1x2", "lp-verhuisfitting", "data-ll", "ibd-brandwerend", "aardlek", "ev-lader", "pv-paneel", "pv-omvormer", "raam-1", "raam-2", "raam-3", "raam-4", "raam-5"]};
// $ zoekt ook in het losse uitslagvenster (tweede scherm)
let UPOP = null;
const $ = (s, el = document) => el.querySelector(s) || (el === document && UPOP && !UPOP.closed ? UPOP.document.querySelector(s) : null);
// documentbrede handlers bijhouden, zodat ze ook in het losse venster werken
const DOCH = []; { const ael = document.addEventListener.bind(document); document.addEventListener = (t, f, o) => { DOCH.push([t, f, o]); ael(t, f, o); }; }
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (v) => '€ ' + (Math.round(v * 100) / 100).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

// materiaalklassen voor bestaande wanden (op naam van het wandtype)
const MATCLS = [
  ['afwerking', 'Afwerking (stuc, tegel, gips, beplating)', /tegel|stuc|pleister|gips 1\d|rockpanel|douchewand|glas(?!wol)|multiplex|akupanel|gevel?bekleding|staalplaat|promatect|(^|[^a-z])mdf([^a-z]|$)/i],
  ['isolatie', 'Isolatie', /isolatie|kooltherm|rockwool|glaswol|steenwol|isover|(^|[^a-z])eps([^a-z]|$)|pir([^a-z]|$)|minera(al|le wol)/i],
  ['cellenbeton', 'Cellenbeton', /cellenbeton|gasbeton|ytong/i],
  ['kzs', 'Kalkzandsteen', /kalkzandsteen|(^|[^a-z])kzs([^a-z]|$)/i],
  ['beton', 'Beton', /beton|c\d\d\/\d\d/i],
  ['metsel', 'Metselwerk', /metsel|baksteen|structeau|gevelsteen/i],
  ['gipsblok', 'Gipsblokken', /gipsblok|gibo/i],
  ['metalstud', 'Metalstud', /metal ?stud|(^|[^a-z])ms ?\d{2,3}(\D|$)/i],
  ['hsb', 'Houtskeletbouw', /hsb|houtskelet/i],
  ['clt', 'Massief hout (CLT)', /(^|[^a-z])clt([^a-z]|$)|cross.?laminated|kruislaag|massief ?hout/i],
  ['overig', 'Overig', /.*/],
];
const ahMat = (m) => m === 'metalstud' || m === 'hsb'; // achterhout alleen in metalstud- en houtskeletwanden
// een plaat telt alleen als er verder geen materiaal in de naam staat (metalstud met gipsplaat blijft metalstud)
const matOf = (name) => { if (MATCLS.find((q) => q[0] === 'metalstud')[2].test(name || '')) return 'metalstud'; /* 'MS 100 - geen isolatie', 'metalstud met tegels' */ for (const [k, , re] of MATCLS) if (k !== 'overig' && re.test(name || '')) return k; return /gipsvezel|gipsplaat|gipskarton|fermacell/i.test(name || '') ? 'afwerking' : 'overig'; };
// naam van een wand of deur voor in de panelen: zonder 'Basic Wall:' en het element-ID van Revit, en bij een NLRS-naam zonder de codes vooraan (NLRS_22_WA_) en achteraan (_gen_ABC)
const naamKort = (n) => { const t = String(n || '').replace(/^Basic Wall:/, '').replace(/:\d+$/, ''); return /^(NLRS_)?\d\d_[A-Z]{2}_/.test(t) ? t.replace(/^(NLRS_)?\d\d_[A-Z]{2}_(WB_|UN_|WPB_)?/, '').replace(/_(gen_)?[A-Z]{2,4}(?=\d*(:|$))/, '') : t; };
// materialen voor een nieuwe wand (kopersoptie 1.14)
const WANDMAT = { 'metalstud-100': ['Metalstud met gips, 100 mm', 'metalstud', 100], 'cellenbeton-70': ['Cellenbeton, 70 mm', 'cellenbeton', 70], 'cellenbeton-100': ['Cellenbeton, 100 mm', 'cellenbeton', 100], 'gipsblok-70': ['Gipsblokken, 70 mm', 'gipsblok', 70], 'gipsblok-100': ['Gipsblokken, 100 mm', 'gipsblok', 100], 'kzs-100': ['Kalkzandsteen, 100 mm', 'kzs', 100] };
function wallPoly(o) { const dx = o.x2 - o.x1, dy = o.y2 - o.y1, L = Math.hypot(dx, dy) || 1; const nx = -dy / L * o.t / 2, ny = dx / L * o.t / 2; return [[o.x1 + nx, o.y1 + ny], [o.x2 + nx, o.y2 + ny], [o.x2 - nx, o.y2 - ny], [o.x1 - nx, o.y1 - ny]]; }
function optWalls(key) { return P.options.filter((o) => o.kind === 'wall' && o.st === key); }
/* ---------- optielijst: import uit Excel/CSV; zonder lijst een voorbeeldset ---------- */
const ROLES = { raam: 'Afdekraam (componenten combineren)', deurweg: 'Deur verwijderen', deurgat: 'Deurgat vullen', vlak: 'Vlak (offerte)', wijzig: 'Wijzigen', move: 'Verplaatsen', staffel: 'Verplaatsen (staffel)', dubbel: 'Enkel → dubbel', bij3: 'Enkele erbij (3-voudig raam)', bijsch: 'Wcd naast schakelaar', vier: 'Meterkast → 4-voudig', vervalt: 'Vervalt', add: 'Nieuw punt', bw: 'Brandwerende doos', aardlek: 'Extra aardlekschakelaar', laat: 'Na sluitingsdatum', wand: 'Extra wand', wandweg: 'Wand verwijderen', groep: 'Samengestelde optie', achterhout: 'Achterhout', draairichting: 'Draairichting deur wijzigen', bedraden: 'Loze leiding bedraden', co2: 'CO2-gestuurde bediening' };
const SHORT = { raam: 'raam', deurweg: 'deur weg', deurgat: 'dicht', move: 'verpl.', staffel: 'verpl.', dubbel: 'dubbel', bij3: '+1', bijsch: '+wcd', vier: '4-v', vervalt: 'vervalt', add: 'nieuw', wand: 'wand', wandweg: 'sloop', groep: 'samen', achterhout: 'AH', vlak: 'vlak', wijzig: 'wijz.', draairichting: 'draai', bedraden: 'bedr.', co2: 'CO2' };
// voorbeeldset: geen optienummers en geen prijzen
const EXAMPLE = [
  { role: 'move', desc: 'Wand elektrapunt verplaatsen' },
  { role: 'dubbel', desc: 'Enkele wcd wijzigen in dubbele wcd' },
  { role: 'bij3', desc: 'Enkele wcd naast bestaande dubbele wcd (3-voudig raam)' },
  { role: 'bijsch', desc: 'Enkele wcd naast bestaande schakelaar (2-voudig raam)' },
  { role: 'vier', desc: 'Dubbele wcd meterkast wijzigen in 4-voudige wcd' },
  { role: 'vervalt', desc: 'Elektrapunt vervalt' },
  { role: 'add', desc: 'Extra enkele wcd', sym: 'wcd-1', h: 300 },
  { role: 'add', desc: 'Extra dubbele wcd', sym: 'DUBBEL', h: 300 },
  { role: 'add', desc: 'Extra enkele wcd op aparte groep', sym: 'wcd-1', h: 300, ag: 1 },
  { role: 'add', desc: 'Extra dubbele wcd op aparte groep', sym: 'DUBBEL', h: 300, ag: 1 },
  { role: 'add', desc: 'Spatwaterdichte buiten-wcd, enkel', sym: 'wcd-1-sw', h: 400, ext: 1 },
  { role: 'add', desc: 'Spatwaterdichte buiten-wcd, dubbel', sym: 'wcd-2-sw', h: 400, ext: 1 },
  { role: 'add', desc: 'Schakelbare wcd met schakelaar', sym: 'wcd-s', h: 300, sw: 1 },
  { role: 'add', desc: 'Perilex 2x230V (kookgroep, 2 groepen)', sym: 'perilex', h: 300 },
  { role: 'add', desc: 'Perilex 400V (3-fase)', sym: 'kook3f', h: 300 },
  { role: 'add', desc: 'CEE-form 400V', sym: 'cee', h: 1200 },
  { role: 'add', desc: 'CEE-form 400V waterdicht', sym: 'cee-sw', h: 1200, ext: 1 },
  { role: 'add', desc: 'Vloerpot met enkele wcd', sym: 'vloerpot-1', h: 0, free: 1 },
  { role: 'add', desc: 'Vloerpot met dubbele wcd', sym: 'vloerpot-2', h: 0, free: 1 },
  { role: 'add', desc: 'Vloerpot met dubbele wcd en data', sym: 'vloerpot-2d', h: 0, free: 1 },
  { role: 'bw', desc: 'Brandwerende inbouwdoos' },
  { role: 'deurweg', desc: 'Binnendeur en kozijn laten vervallen' },
  { role: 'raam', desc: 'Componenten combineren onder een meervoudig afdekraam' },
  { role: 'deurgat', desc: 'Deurgat vullen (wand doorzetten)' },
  { role: 'wand', desc: 'Extra wand' },
  { role: 'wandweg', desc: 'Bestaande wand (deels) verwijderen' },
  { role: 'achterhout', desc: 'Achterhout in metalstud wand' },
  { role: 'draairichting', desc: 'Draairichting binnendeur wijzigen (incl. verplaatsen schakelaar)' },
];
let CAT = [];
const slug = (v) => String(v).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const isExample = () => !(P.lijst && P.lijst.rows && P.lijst.rows.length);
function buildCat() {
  const src0 = (isExample() ? EXAMPLE : P.lijst.rows).concat((P.eigen || []).map((r) => ({ ...r, eigen: 1 }))); const seen = new Set();
  // dezelfde optie met meerdere codes (1e, 2e, 3e extra wcd in de slaapkamer...) wordt één knop; bij plaatsen de eerstvolgende vrije code
  const src = [], byK = new Map();
  for (const r of src0) { const gk = r.code && r.role !== 'wand' && !r.eid ? r.role + '|' + String(r.desc).toLowerCase().trim() + '|' + (r.price ?? '') : null;
    if (gk && byK.has(gk)) { byK.get(gk).codes.push(r.code); continue; } const c = { ...r }; if (gk) { c.codes = [r.code]; byK.set(gk, c); } src.push(c); }
  for (const c of src) if (c.codes && c.codes.length < 2) delete c.codes;
  CAT = src.map((r, i) => {
    let key = r.eid ? (r.role === 'add' ? 'add:' : r.role + ':') + 'eigen-' + r.eid : r.role === 'add' ? 'add:' + (r.code || slug(r.desc)) : r.role === 'wand' ? 'wand:' + (r.code || i) : r.role;
    let k = key, n = 2; while (seen.has(k)) k = key + '~' + n++; seen.add(k);
    return { ...r, code: r.code || '', price: r.price == null || r.price === '' || +r.price === 0 ? null : +r.price, key: k };
  });
}
const C = (role) => CAT.find((e) => e.role === role) || null;
const entry = (k) => CAT.find((e) => e.key === k) || null;
const lbl = (e) => (e && e.code ? e.code + ' ' : '');
const snapRole = (role) => { const e = role === 'move' && UI.moveCk ? entry(UI.moveCk) || C(role) : C(role); return { role, ck: e ? e.key : role, code: e ? e.code : '', desc: e ? e.desc : ROLES[role] }; };
// welke verplaatsoptie hoort bij dit punt (wand-elektrapunt, plafondlichtpunt, rookmelder)
function moveEntryFor(it) { const ms = CAT.filter((e) => e.role === 'move'); if (!ms.length) return null; const k = it.kind || '';
  const f = (rx) => ms.find((e) => rx.test(e.desc.toLowerCase()));
  return (k === 'rm' ? f(/rookmelder/) : k === 'lp-plafond' ? f(/plafond/) : null) || ms.find((e) => !/plafond|rookmelder/.test(e.desc.toLowerCase())) || ms[0]; }
// wijzigoptie (bijv. dimmer i.p.v. schakelaar) past bij dit punt? kolom "Toepassen op" (sch, wcd, lp, data, ...), anders uit de omschrijving
function wijzigOn(e, it) { const k = it.kind || ''; const on = e.on && e.on.length ? e.on : (() => { const d = e.desc.toLowerCase(); const r = []; if (/schakel|dimmer/.test(d)) r.push('sch'); if (/wandcontact|wcd/.test(d)) r.push('wcd'); if (/lichtpunt|fitting/.test(d)) r.push('lp'); if (/data|cat\s?\d/.test(d)) r.push('data'); if (/kook/.test(d)) r.push('perilex'); if (/videofoon/.test(d)) r.push('vf'); return r; })();
  return on.some((p) => k === p || k.startsWith(p + '-') || (p === 'sch' && it.sw) || (p === 'wcd' && it.wcd) || (p === 'lp' && it.lp)); }
function wandFor(L) { const ws0 = CAT.filter((e) => e.role === 'wand'); const ws = ws0.filter((e) => !e.eigen).length ? ws0.filter((e) => !e.eigen) : ws0; return ws.find((e) => (e.min == null || L >= e.min) && (e.max == null || L < e.max)) || ws[0] || null; }
// regel uit de lijst voor een nieuwe wand: de gekozen eigen optie, anders de lengteklasse uit de optielijst
function wandVan(o) { return (o.ck && entry(o.ck)) || wandFor(Math.hypot(o.x2 - o.x1, o.y2 - o.y1)); }
function optCode(o) { if (o.kind === 'wall') { const e = wandVan(o); return e ? e.code : ''; } const e = o.ck && entry(o.ck); if (e && e.codes && o.code && e.codes.includes(o.code)) return o.code; return e ? e.code : (o.code || ''); }
// eerstvolgende vrije code van een optie met meerdere codes, per bouwnummer
function nextCode(def, bnr, skipId) { if (!def || !def.codes) return def ? def.code : ''; const used = new Set(P.options.filter((q) => q.bnr === bnr && q.ck === def.key && q.id !== skipId).map((q) => q.code)); return def.codes.find((c) => !used.has(c)) || null; }
function optDesc(o) { if (o.kind === 'wall') { const e = wandVan(o); return e ? e.desc : 'Extra wand'; } const e = o.ck && entry(o.ck); return e ? e.desc : (o.desc || ROLES[o.role] || ''); }
const optTag = (o) => optCode(o) || SHORT[o.role] || '';
/* Meer opties op één bestaand punt: één hoofdoptie (ref = het punt: verplaatsen, wijzigen of vervalt) en de andere als kind 'bij' (bijRef = het punt).
   Een bij-optie telt mee in prijs en lijst en staat in het label van de hoofdoptie; tekenen en exporteren gaat via de hoofdoptie. */
const bijVan = (uid) => P.options.filter((q) => q.bijRef === uid);
const optTags = (o) => [optTag(o), ...(o.ref ? bijVan(o.ref).map(optTag) : [])].filter(Boolean).join(' · ');
// tekst voor de IFC-export: de andere opties op hetzelfde punt, met prijs
const ookOpPunt = (o) => (o.ref ? bijVan(o.ref).map((q) => `${optTag(q)} ${optDesc(q)}`.trim() + (optPrice(q) ? ` (${eur(optPrice(q))})` : '')).join('; ') : null);
const TELROL = /^(dubbel|bij3|vier)$/; // één punt kan maar één van deze worden
// kunnen twee opties niet samen op één punt? Dezelfde optie, twee keer het aantal wcd's wijzigen of een leiding twee keer bedraden
function botst(a, b) { if (a.kind === 'remove' || b.kind === 'remove') return true; const p = (o) => /^(move|raamitem)$/.test(o.kind); if (p(a) !== p(b)) return false; return p(a) || (!!a.ck && a.ck === b.ck) || (TELROL.test(a.role) && TELROL.test(b.role)) || (a.role === 'bedraden' && b.role === 'bedraden'); }
// nieuwe optie op een bestaand punt; wat niet samen kan vervalt en komt terug als antwoord
function metPunt(uid, nw) {
  const er = [...P.options.filter((q) => q.ref === uid), ...bijVan(uid)], weg = er.filter((q) => botst(q, nw)); P.options = P.options.filter((q) => !weg.includes(q));
  { const e = nw.ck && entry(nw.ck); if (e && e.codes) nw.code = nextCode(e, nw.bnr) || nw.code; }
  const hoofd = P.options.find((q) => q.ref === uid); if (hoofd || bijVan(uid).length) { if (nw.kind === 'change') naarBij(nw); else if (hoofd) naarBij(hoofd); }
  P.options.push(nw); puntSync(); return weg;
}
function naarBij(o) { o.bijRef = o.ref; delete o.ref; o.was = o.kind; o.kind = 'bij'; o.eigen = o.eigen || o.sym; for (const k of ['bw', 'bwWhy']) delete o[k]; }
// hoofdoptie weg: de eerste bij-optie neemt het over. Het symbool volgt de laatst gekozen wijziging, de plek die van de hoofdoptie
function puntSync() {
  for (const uid of new Set(P.options.filter((q) => q.bijRef).map((q) => q.bijRef))) {
    const it = G.items.get(uid); let h = P.options.find((q) => q.ref === uid); const bij = bijVan(uid);
    if (h && h.kind === 'remove') { P.options = P.options.filter((q) => !bij.includes(q)); continue; }
    if (!h) { h = bij.shift(); h.ref = uid; h.kind = h.was || 'change'; delete h.bijRef; delete h.was; if (it) { Object.assign(h, { x: it.x, y: it.y, dx: it.dx, dy: it.dy, h: it.h, hStd: it.h, room: it.room, st: it.st }); const b = bwAt(it.st, it.x, it.y, it.dx, it.dy, it.wall); h.bw = b.bw; h.bwWhy = b.why; } }
    if (h.kind === 'change') h.eigen = h.eigen || h.sym; else if (h.kind === 'move') h.eigen = it ? it.kind : h.eigen || h.sym; const oud = it ? it.kind : null, l = [...(h.kind === 'change' ? [h] : []), ...bij].map((q) => q.eigen || q.sym).filter((q) => q && q !== oud);
    if (h.kind !== 'raamitem' && (l.length || oud)) h.sym = l.length ? l[l.length - 1] : oud;
    for (const q of bij) { q.x = h.x; q.y = h.y; q.dx = h.dx; q.dy = h.dy; q.h = h.h; q.room = h.room; q.st = h.st; }
  }
  for (const o of P.options) if (o.eigen && o.ref && !P.options.some((q) => q.bijRef === o.ref)) { o.sym = o.eigen; delete o.eigen; }
}

// rol en eigenschappen herkennen uit de omschrijving (kolom "Soort" gaat voor)
const SOORT = [[/negeer|overslaan/, 'skip'], [/afdekraam|combineren/, 'raam'], [/deurgat|deuropening|dichtzet/, 'deurgat'], [/deur.*(verwijder|vervall|vervalt|weg)/, 'deurweg'], [/achterhout|regelwerk|versterking/, 'achterhout'], [/draairichting|draaiing|omdraaien|deur.*verplaats|verplaats\w* .*\bdeur/, 'draairichting'], [/samengesteld|pakket|samenvoeg|moeder/, 'groep'], [/staffel/, 'staffel'], [/hoogte|verplaats/, 'move'], [/enkel.*dubbel|→\s*dubbel|naar dubbel/, 'dubbel'], [/3-?voudig|naast dubbel/, 'bij3'], [/naast schakelaar/, 'bijsch'], [/4-?voudig/, 'vier'], [/vervalt|vervallen/, 'vervalt'], [/brandwerend/, 'bw'], [/aardlek/, 'aardlek'], [/sluitingsdatum/, 'laat'], [/sloop|wand.*(weg|verwijder|vervall)/, 'wandweg'], [/vlak|gebied|zone/, 'vlak'], [/bedraden|afmonteren/, 'bedraden'], [/wijzig|vervang|in plaats/, 'wijzig'], [/wand/, 'wand'], [/extra|nieuw|toevoeg|punt/, 'add']];
function detect(desc, soort, symbool) {
  const d = String(desc || '').toLowerCase(); const so = String(soort || '').toLowerCase().trim();
  let role = null;
  if (so) { const m = SOORT.find(([re]) => re.test(so)); role = m ? m[1] : null; if (role === 'skip') return null; }
  const wcd = /\bwcd|wandcontactdoos|stopcontact/.test(d);
  if (!role) {
    if (/verplaats/.test(d) && /(\d+)\s*(of|en)\s*meer/.test(d)) role = 'staffel';
    else if (/verplaats/.test(d) && /elektra|wcd|wandcontact|schakel|punt|aansluit/.test(d)) role = 'move';
    else if (/enkel\w*.*\b(in|naar)\b.*dubbel/.test(d) && wcd) role = 'dubbel';
    else if (/naast.*dubbel/.test(d) && wcd) role = 'bij3';
    else if (/naast.*schakelaar/.test(d) && wcd) role = 'bijsch';
    else if (/4-?voudig/.test(d) && wcd) role = 'vier';
    else if (/achterhout|houten regel|regelwerk|versterking/.test(d)) role = 'achterhout';
    else if ((/draairichting|draaiing/.test(d) && /deur/.test(d)) || /\b(binnen)?deur\w*\b.*verplaats|verplaats\w*\b.*\b(binnen)?deur(combinatie)?\b/.test(d)) role = 'draairichting';
    else if (/afdekraam/.test(d) && /combiner|meervoud|onder (een|één)/.test(d)) role = 'raam';
    else if (/deurgat|deuropening/.test(d) || (/deur/.test(d) && /dichtzet|dicht zetten|dichtmaken|vullen/.test(d))) role = 'deurgat';
    else if (/deur/.test(d) && /verwijder|vervall|vervalt|weghalen/.test(d) && !/draairichting|kruk|beslag/.test(d)) role = 'deurweg';
    else if (/wand/.test(d) && /verwijder|vervall|vervalt|slopen|sloop|weghalen/.test(d)) role = 'wandweg';
    else if (/samenvoeg|samengesteld|pakket|vergroten (van )?(de )?(slaap|woon)kamer/.test(d)) role = 'groep';
    else if (/vervalt|vervallen|laten vervallen/.test(d) && (wcd || /elektra|punt/.test(d))) role = 'vervalt';
    else if (/brandwerend/.test(d) && /doos|inbouw/.test(d)) role = 'bw';
    else if (/aardlek/.test(d)) role = 'aardlek';
    else if (/sluitingsdatum/.test(d) && /elektr|e-install|bouwkundig|meerwerk|wijziging|aanpassen/.test(d)) role = 'laat';
    else if (/(extra|nieuwe|toevoegen)\s+(binnen)?wand|wand toevoegen/.test(d) && !/lichtpunt|wandcontact|wand-?\s*\//.test(d)) role = 'wand';
    else if (/bedraden/.test(d) && /loze leiding|leiding/.test(d)) role = 'bedraden';
    else if (/co2/.test(d) && /hoofdbediening|bediening|sensor|gestuurd/.test(d)) role = 'co2';
    else if (/lichtpunt|loze leiding|bedrade leiding/.test(d) && !/verplaats|vervalt/.test(d)) role = 'add';
    else if (/^(extra )?ruimtethermostaat|thermostaat\b.*(extra|volgend)/.test(d) && !/regeling|master/.test(d)) role = 'add';
    else if (/\bcee\b|krachtstroom|perilex|kookaansluiting/.test(d) && !/verplaats|vervalt|vervallen|wijzig/.test(d)) role = 'add';   // perilex 2x230V / 400V, CEE-form 400V
    else if (wcd && !/perilex|verplaats|wijzig/.test(d)) role = 'add';
  }
  if (!role) return null;
  const e = { role };
  { const rm = d.match(/\b(slaapkamer|woonkamer|zolder|meterkast|keuken|badkamer|hal|toilet|berging|overloop)\b/); if (rm && !/eigen keuze/.test(d)) e.room = rm[1]; }
  if (role === 'staffel') { const m = d.match(/(\d+)\s*(of|en)\s*meer/); e.vanaf = m ? +m[1] : 15; }
  if (role === 'wand') {
    const f = (v) => { const x = parseFloat(String(v).replace(',', '.')); return x < 50 ? Math.round(x * 1000) : Math.round(x); };
    let m = d.match(/(\d+(?:[.,]\d+)?)\s*(?:m1|m|mm)?\s*tot\s*(\d+(?:[.,]\d+)?)/);
    if (m) { e.min = f(m[1]); e.max = f(m[2]); }
    else if ((m = d.match(/vanaf\s*(\d+(?:[.,]\d+)?)/))) e.min = f(m[1]);
    else if ((m = d.match(/tot\s*(\d+(?:[.,]\d+)?)/))) e.max = f(m[1]);
  }
  if (role === 'add') {
    const sy = String(symbool || '').toLowerCase(); const t = sy || d;
    const dub = /dubbel|2-?voudig|duo/.test(t);
    const sy0 = sy.split('+')[0].trim(); const symOk = (SYMDATA.keys || []).includes(sy0) || sy0 === 'dubbel';
    if (symOk) { e.sym = sy0 === 'dubbel' ? 'DUBBEL' : sy0; if (/\+\s*sch/.test(sy)) e.sw = 1; if (/\+\s*buiten/.test(sy) || /buiten|gevel/.test(d) && /lp-buiten|ev|gk|zonw|-sw$/.test(sy0)) e.ext = 1; if (/\+\s*(plafond|vrij)/.test(sy) || FREE_SYM.test(sy0)) e.free = 1; }
    else if (/lichtpunt/.test(t)) { if (/buiten|gevel/.test(t)) { e.sym = 'lp-wand'; e.ext = 1; e.h = 2200; } else if (/plafond/.test(t)) { e.sym = 'lp-plafond'; e.free = 1; e.h = 2600; } else { e.sym = 'lp-wand'; e.h = 2000; }
      if (/incl\.?\s*(nieuwe\s*)?schakelaar|met (nieuwe )?schakelaar/.test(t) && !/bestaande schakelaar/.test(t)) e.sw = 1; }
    else if (/loze leiding|bedrade leiding/.test(t)) { e.sym = 'll'; if (/zonwering|screen|rolluik|terrasscherm/.test(t)) e.h = 2300; if (/gevel|buiten/.test(t)) e.ext = 1; }
    else if (/thermostaat/.test(t)) { e.sym = 'th'; e.h = 1500; }
    else if (/vloerpot/.test(t)) { e.sym = /data|utp|cai|internet|netwerk/.test(t) ? 'vloerpot-2d' : dub ? 'vloerpot-2' : 'vloerpot-1'; e.free = 1; }
    else if (/\bcee\b|krachtstroom/.test(t)) { e.sym = /waterdicht|ip4|ip5|ip6|buiten/.test(t) ? 'cee-sw' : 'cee'; e.ext = /buiten|gevel/.test(t) ? 1 : 0; if (e.h == null) e.h = 1200; }
    else if (/perilex|kookaansluiting/.test(t)) e.sym = /400|3[\s-]?fase/.test(t) ? 'kook3f' : 'perilex';
    else if (/spatwaterdicht|buiten|ip4/.test(t)) { e.sym = dub ? 'wcd-2-sw' : 'wcd-1-sw'; e.ext = /buiten|gevel/.test(t) ? 1 : 0; }
    else if (/schakelba/.test(t)) { e.sym = 'wcd-s'; e.sw = 1; }
    else e.sym = dub ? 'DUBBEL' : 'wcd-1';
    if (/^vloerpot/.test(e.sym)) e.free = 1;
    if (/aparte groep/.test(d)) e.ag = 1;
    const hm = d.match(/(\d{3,4})\s*mm/); if (e.h == null) e.h = hm ? +hm[1] : e.free ? 0 : e.ext ? 400 : 300;

  }
  return e;
}
function num(v) {
  if (typeof v === 'number') return v;
  const t = String(v ?? '').trim(); if (!t || /n\.?\s?t\.?\s?b|calc|aanvraag|nvt|n\.v\.t/i.test(t)) return null;
  const c = t.replace(/[€\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); const f = parseFloat(c); return isNaN(f) ? null : f;
}
// symbolen die vrij in de ruimte staan (plafond, vloer, dak)
const FREE_SYM = /^(lp-plafond|lp-verhuisfitting|rm|bm|vloerpot|pv-paneel)/;
const isCode = (v) => /^\s*(\d{1,2}(\.(\d{1,3}|[a-z])){0,3}[a-z]?|[a-z]{1,3}[-.]?\d{2,6}[a-z]?)\s*$/i.test(String(v ?? ''));
function rowsToCat(rows) {
  rows = rows.filter((r) => r && r.some((c) => String(c ?? '').trim() !== ''));
  let hi = -1, col = {};
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const r = Array.from(rows[i], (c) => String(c ?? '').toLowerCase().trim());
    const di = r.findIndex((c) => c.length <= 40 && /^(omschrijving|beschrijving|optie$|optie ?omschrijving|optieomschrijving)/.test(c));
    if (di >= 0) { hi = i; col.desc = di; r.forEach((c, k) => { if (k === di) return; if (/^ifc.?component/.test(c)) col.ifc = k; else if (col.code == null && /code|nummer|^nr|optienr/.test(c)) col.code = k; else if (col.price == null && /prijs|bedrag|incl|€|^totaal|verkoop/.test(c)) col.price = k; else if (/soort|type|actie|rol/.test(c)) col.soort = k; else if (/symbool/.test(c)) col.sym = k; else if (/fase|sluiting/.test(c)) col.fase = k; else if (/^hoogte/.test(c)) col.h = k; else if (/toepassen|^op /.test(c)) col.on = k; }); break; }
  }
  if (hi < 0) { // geen kopregel: kolommen raden
    const w = Math.max(...rows.map((r) => r.length)); const sc = (f) => [...Array(w).keys()].map((k) => rows.filter((r) => f(r[k])).length);
    const codes = sc(isCode), txt = sc((v) => typeof v === 'string' && v.trim().length > 12), nums = sc((v) => num(v) != null && !isCode(v));
    col.code = codes.indexOf(Math.max(...codes)); col.desc = txt.indexOf(Math.max(...txt)); const np = nums.map((n, k) => (k === col.code || k === col.desc ? -1 : n)); col.price = np.indexOf(Math.max(...np));
  }
  const out = [], skipped = []; let curFase = '';
  for (const r of rows.slice(hi + 1)) {
    const desc = String(r[col.desc] ?? '').replace(/\s+/g, ' ').trim(); if (!desc) continue;
    const code = col.code != null && isCode(r[col.code]) ? String(r[col.code]).trim() : '';
    if (!code && /^(ruwbouw|afbouw)\b/i.test(desc)) { curFase = /^afbouw/i.test(desc) ? 'afbouw' : 'ruwbouw'; continue; } // kopje Ruwbouw / Afbouw
    const ifc = col.ifc != null ? String(r[col.ifc] ?? '').toLowerCase().split(/[;,\s]+/).map((s) => s.replace(/\.ifc$/, '').trim()).filter((s) => (SYMDATA.keys || []).includes(s)) : [];
    let e = detect(desc, col.soort != null ? r[col.soort] : '', col.sym != null ? r[col.sym] : '');
    // 'negeer' met een plaatsbaar IFC-component (bijv. PV-paneel): als nieuw punt
    if (!e && ifc.length && /negeer|overslaan/.test(String(col.soort != null ? r[col.soort] : '').toLowerCase())) e = { role: 'add', sym: ifc[0], ...(FREE_SYM.test(ifc[0]) ? { free: 1 } : {}), h: 0 };
    if (!e) { skipped.push((code ? code + ' ' : '') + desc); continue; }
    if (e.role === 'wijzig' && /afdekraam/i.test(desc) && /combiner|meervoud/i.test(desc)) { e.role = 'raam'; delete e.to; e.sym = 'raam-2'; }
    if (ifc.length) { e.ifc = ifc;
      if (e.role === 'add' && ifc.length === 1 && (!e.sym || (VAR_OF[ifc[0]] && varBase(ifc[0]) === varBase(e.sym)))) e.sym = ifc[0];
      if (e.role === 'wijzig' && ifc.length === 1) e.to = ifc[0];
      if (ifc.every((k) => /^raam-/.test(k)) && (e.role === 'wijzig' || e.role === 'add')) { e.role = 'raam'; delete e.to; e.sym = 'raam-2'; } }
    const fv = col.fase != null ? String(r[col.fase] ?? '').toLowerCase() : ''; const fase = /afbouw/.test(fv) ? 'afbouw' : /ruwbouw/.test(fv) ? 'ruwbouw' : curFase || (/afbouw/i.test(desc) ? 'afbouw' : '');
    const hv = col.h != null ? num(r[col.h]) : null; if (hv != null && hv >= 0 && hv < 5000) e.h = hv;
    if (col.on != null && String(r[col.on] ?? '').trim()) e.on = String(r[col.on]).toLowerCase().split(/[\s,;/]+/).filter(Boolean);
    if ((e.role === 'wijzig' || e.role === 'bedraden') && col.sym != null && !(e.role === 'wijzig' && ifc.length === 1) && e.role !== 'raam') { const sy = String(r[col.sym] ?? '').trim().toLowerCase(); if ((SYMDATA.keys || []).includes(sy)) e.to = sy; }
    out.push({ ...e, code, desc, price: col.price != null ? num(r[col.price]) : null, ...(fase ? { fase } : {}) });
  }
  return { rows: out, skipped };
}
// minimale xlsx-lezer (zip + XML), zonder externe bibliotheek
async function readXlsx(buf) {
  const u = new Uint8Array(buf), dv = new DataView(buf); let e = -1;
  for (let i = u.length - 22; i >= Math.max(0, u.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('geen geldig Excel-bestand (.xlsx)');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {}; const td = new TextDecoder();
  for (let k = 0; k < n; k++) { const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true); files[td.decode(u.subarray(p + 46, p + 46 + nl))] = { method, csize, off }; p += 46 + nl + xl + cl; }
  const get = async (name) => { const f = files[name]; if (!f) return null; const ln = dv.getUint16(f.off + 26, true), lx = dv.getUint16(f.off + 28, true); const d = u.subarray(f.off + 30 + ln + lx, f.off + 30 + ln + lx + f.csize); if (f.method === 0) return td.decode(d); return new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); };
  const X = (t) => new DOMParser().parseFromString(t, 'application/xml');
  const ss = []; const sst = await get('xl/sharedStrings.xml');
  if (sst) for (const si of X(sst).getElementsByTagName('si')) { let t = ''; for (const tt of si.getElementsByTagName('t')) t += tt.textContent; ss.push(t); }
  const ci = (ref) => { let c = 0; for (const ch of ref.replace(/\d+/g, '')) c = c * 26 + ch.charCodeAt(0) - 64; return c - 1; };
  const names = {}; const wb = await get('xl/workbook.xml'); const rel = await get('xl/_rels/workbook.xml.rels');
  if (wb && rel) { const R = {}; for (const r of X(rel).getElementsByTagName('Relationship')) R[r.getAttribute('Id')] = r.getAttribute('Target'); for (const sh of X(wb).getElementsByTagName('sheet')) { const id = sh.getAttribute('r:id'); const tg = R[id]; if (tg) names['xl/' + tg.replace(/^\/?xl\//, '').replace(/^\//, '')] = sh.getAttribute('name'); } }
  const sheets = Object.keys(files).filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
  const out = [];
  for (const f of sheets) {
    const doc = X(await get(f)); const rows = [];
    for (const r of doc.getElementsByTagName('row')) {
      const row = [];
      for (const c of r.getElementsByTagName('c')) {
        const t = c.getAttribute('t'); const ve = c.getElementsByTagName('v')[0]; let v = '';
        if (t === 's') v = ve ? ss[+ve.textContent] ?? '' : '';
        else if (t === 'inlineStr') v = [...c.getElementsByTagName('t')].map((x) => x.textContent).join('');
        else if (ve) { v = ve.textContent; if (t !== 'str' && t !== 'b' && v !== '' && !isNaN(+v)) v = +v; }
        row[ci(c.getAttribute('r') || 'A1')] = v;
      }
      rows[(+r.getAttribute('r') || rows.length + 1) - 1] = row;
    }
    out.push({ name: names[f] || f.replace(/.*\//, ''), rows: rows.filter(Boolean) });
  }
  return out;
}
function readCSV(text) {
  const first = text.split(/\r?\n/)[0]; const dl = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : (first.includes('\t') ? '\t' : ',');
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const ch = text[i]; if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === dl) { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; } else cur += ch; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return [{ name: 'CSV', rows }];
}
async function importLijst(file) {
  try {
    const sheets = /\.csv$|\.txt$/i.test(file.name) ? readCSV((await file.text()).replace(/^﻿/, '')) : await readXlsx(await file.arrayBuffer());
    // het blad met de meeste echte opties (unieke code met prijs); rekenbladen met kostenregels tellen zo minder
    const score = (r) => new Set(r.rows.filter((x) => x.code && x.price != null).map((x) => x.code)).size * 2 + r.rows.length * 0.1;
    const cands = []; for (const sh of sheets) { let r; try { r = rowsToCat(sh.rows); } catch { continue; } if (r.rows.length) cands.push({ ...r, sheet: sh.name, sc: score(r) - (/calc|kost|inkoop|bron|opslag/i.test(sh.name) ? 50 : 0) }); }
    cands.sort((a, b) => b.sc - a.sc); let best = cands[0] || null;
    // meer bladen met opties: laten kiezen welk blad de optielijst is
    if (cands.length > 1) { const r = await dialog('Welk blad is de optielijst?', `<p>${esc(file.name)} heeft meer bladen met opties. Kies het blad met de optielijst van dit project.</p>`, [...cands.slice(0, 5).map((c, i) => ({ label: `${c.sheet} (${c.rows.length} opties)`, cls: i ? '' : 'primary' })), { label: 'Annuleren' }]);
      if (r.i < 0 || r.i >= Math.min(5, cands.length)) return; best = cands[r.i]; }
    if (!best || !best.rows.length) { toast('Geen bruikbare elektra- of wandopties gevonden in ' + file.name); return; }
    P.lijst = { naam: file.name, blad: best.sheet, datum: today(), rows: best.rows, skipped: best.skipped.length, skippedList: best.skipped.slice(0, 200) };
    buildCat(); persist(); renderSide(); renderItems();
    toast(`${best.rows.length} opties ingelezen uit ${file.name}${best.skipped.length ? `, ${best.skipped.length} regels overgeslagen` : ''}`);
  } catch (err) { toast('Optielijst kon niet gelezen worden: ' + (err && err.message || err)); }
}
function lijstSjabloon() {
  const SO = { move: 'verplaatsen', dubbel: 'enkel naar dubbel', bij3: '3-voudig', bijsch: 'naast schakelaar', vier: '4-voudig', vervalt: 'vervalt', add: 'extra', bw: 'brandwerend', wand: 'wand' };
  const rows = [['Optiecode', 'Omschrijving', 'Prijs incl. btw', 'Soort (optioneel)', 'Symbool (optioneel)']];
  rows.push(['', 'Verplaatsen 15 of meer wand elektrapunten (excl. badkamer/keuken)', '', 'staffel', '']);
  for (const e of EXAMPLE) rows.push(['', e.desc, '', SO[e.role] || '', e.role === 'add' ? (e.sym === 'DUBBEL' ? 'dubbel' : e.sym) : '']);
  rows.push(['', 'Extra aardlekschakelaar in de meterkast', '', 'aardlek', ''], ['', 'Verwerken meerwerk E-installatie na sluitingsdatum', '', 'na sluitingsdatum', '']);
  return '﻿' + rows.map((r) => r.map((v) => (/[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v)).join(';')).join('\r\n');
}
/* ---------- eigen (nieuwe) opties die niet in de optielijst staan ---------- */
const EIGENSOORT = [['groep', 'Samengestelde hoofdoptie (bijv. twee slaapkamers samenvoegen)'], ['add', 'Nieuw elektrapunt (symbool plaatsen)'], ['vlak', 'Vlak tekenen met verwijzing naar offerte'], ['wijzig', 'Bestaand punt wijzigen naar ander symbool'], ['wand', 'Wand plaatsen (bijv. wandje inloopkast)'], ['wandweg', 'Wand (deels) verwijderen of sparing maken'], ['deurweg', 'Deur verwijderen (deurgat dicht in materiaal van de wand)']];
function eigenSymOpts(sel) { const ks = (SYMDATA.keys || []).filter((k) => !/^mv-/.test(k)); return ['DUBBEL', ...ks].map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(k === 'DUBBEL' ? 'Dubbele wcd (volgens instelling)' : NAMES[k] || (SYMDATA.lab || {})[k] || k)}</option>`).join(''); }
function eigenForm(e) {
  e = e || { role: 'add', sym: 'wcd-1', h: 300 }; const plc = e.free ? 'vrij' : e.ext ? 'buiten' : 'wand';
  return `<div class="eigenf">
  <div class="row2"><label>Optiecode<input id="no-code" type="text" maxlength="20" value="${esc(e.code || '')}" placeholder="bijv. 3.99"></label><label>Prijs incl. btw<input id="no-price" type="text" inputmode="decimal" value="${e.price != null ? String(e.price).replace('.', ',') : ''}" placeholder="leeg = n.t.b."></label></div>
  <label>Omschrijving<input id="no-desc" type="text" maxlength="160" value="${esc(e.desc || '')}" placeholder="bijv. Extra wcd boven aanrecht"></label>
  <div class="row2"><label>Soort<select id="no-role">${EIGENSOORT.map(([k, v]) => `<option value="${k}" ${k === e.role ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label>Fase<select id="no-fase"><option value="">Geen</option><option value="ruwbouw" ${e.fase === 'ruwbouw' ? 'selected' : ''}>Ruwbouw</option><option value="afbouw" ${e.fase === 'afbouw' ? 'selected' : ''}>Afbouw</option></select></label></div>
  <div class="row2" data-nofor="add wijzig"><label><span data-nofor="add">Symbool</span><span data-nofor="wijzig">Wordt</span><select id="no-sym">${eigenSymOpts(e.role === 'wijzig' ? e.to : e.sym)}</select></label><span class="nosym"><svg viewBox="-16 -22 32 26" width="48" height="40"><use id="no-symuse" href="#s-${(e.role === 'wijzig' ? e.to : e.sym) === 'DUBBEL' || !(e.role === 'wijzig' ? e.to : e.sym) ? dubbel() : (e.role === 'wijzig' ? e.to : e.sym)}"/></svg></span></div>
  <div class="row2" data-nofor="add"><label>Plaatsing<select id="no-plc"><option value="wand" ${plc === 'wand' ? 'selected' : ''}>Op een binnenwand</option><option value="buiten" ${plc === 'buiten' ? 'selected' : ''}>Op de gevel (buiten)</option><option value="vrij" ${plc === 'vrij' ? 'selected' : ''}>Vrij in de ruimte (plafond, vloer)</option></select></label><label>Hoogte (mm +vl)<input id="no-h" type="number" min="0" max="4000" step="10" value="${e.h ?? 300}"></label></div>
  <div data-nofor="add"><label class="ck"><input id="no-sw" type="checkbox" ${e.sw ? 'checked' : ''}> Inclusief schakelaar</label><label class="ck"><input id="no-ag" type="checkbox" ${e.ag ? 'checked' : ''}> Op aparte groep (telt mee voor de aardlekcontrole)</label></div>
  <label data-nofor="wijzig">Toepassen op<input id="no-on" type="text" value="${esc((e.on || []).join(', '))}" placeholder="bijv. sch, wcd, lp, data"></label>
  <div class="row2" data-nofor="wand"><label>Materiaal<select id="no-mat">${Object.entries(WANDMAT).map(([k, v]) => `<option value="${k}" ${k === (e.mat || P.wandMat || 'metalstud-100') ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label><label>Hoogte (mm)<input id="no-hw" type="number" min="300" max="6000" step="10" value="${e.hw ?? ''}" placeholder="leeg = tot plafond"></label></div>
  <div class="row2" data-nofor="wandweg"><label>Onderkant (mm +vl)<input id="no-zb" type="number" min="0" max="6000" step="10" value="${e.zb ?? ''}" placeholder="leeg = vloer"></label><label>Bovenkant (mm +vl)<input id="no-zt" type="number" min="0" max="6000" step="10" value="${e.zt ?? ''}" placeholder="leeg = plafond"></label></div>
  <p class="muted" data-nofor="wandweg">Leeg laten = de hele hoogte vervalt. Met een onderkant en bovenkant maak je een sparing (bijv. doorgeefluik) of een verlaagde wand. Na het toevoegen klik je op de wand en kies je deze optie.</p>
  <p class="muted" data-nofor="wand">Na het toevoegen klik je het begin- en eindpunt van de wand.</p>
  <p class="muted" data-nofor="deurweg">Daarna klik je op een deur in de tekening; de optie staat in het selectiepaneel.</p>
  <p class="muted" data-nofor="groep">Na het toevoegen klik je in de kamer. Daarna voeg je de onderdelen toe: het stuk wand dat vervalt, en de app stelt voor wat er met de elektrapunten en deuren op die wand moet gebeuren en welke deur dicht kan.</p>
  <p class="muted" data-nofor="vlak">Na het toevoegen teken je het vlak in de tekening; bij de optie vul je de offerte in.</p>
  <p class="muted" data-nofor="wijzig">De optie verschijnt in het selectiepaneel bij punten van het gekozen type.</p>
  </div>`;
}
function eigenToggle() { const r = $('#no-role'); if (!r) return; for (const el of document.querySelectorAll('#dlgB [data-nofor]')) el.hidden = !el.dataset.nofor.split(' ').includes(r.value); }
document.addEventListener('change', (ev) => {
  if (ev.target.dataset && ev.target.dataset.rslot != null && ev.target.value) { const v = ev.target.value, rid = ev.target.dataset.id, i = +ev.target.dataset.rslot; if (v.startsWith('n:')) raamAddNew(rid, i, v.slice(2)); else if (v.startsWith('u:')) raamAddItem(rid, i, v.slice(2)); return; }
  if (ev.target.id === 'no-role') eigenToggle();
  if (ev.target.id === 'no-sym') { const u = $('#no-symuse'); if (u) u.setAttribute('href', '#s-' + (ev.target.value === 'DUBBEL' ? dubbel() : ev.target.value)); }
  if (ev.target.id === 'no-plc') { const h = $('#no-h'); if (h) h.value = ev.target.value === 'vrij' ? 0 : ev.target.value === 'buiten' ? 400 : 300; }
});
async function eigenOptie(eid, preset) {
  const old = eid ? (P.eigen || []).find((q) => q.eid === eid) : null;
  const pr = dialog(old ? 'Eigen optie wijzigen' : 'Nieuwe optie', eigenForm(old || (preset ? { role: preset, desc: preset === 'deurweg' ? 'Binnendeur en kozijn laten vervallen' : preset === 'deurgat' ? 'Deurgat vullen (wand doorzetten)' : '' } : null)), [{ label: old ? 'Opslaan' : 'Toevoegen', cls: 'primary' }, { label: 'Annuleren' }]);
  eigenToggle(); const de = $('#no-desc'); if (de) de.focus();
  const r = await pr; if (r.i !== 0) return;
  const v = (id) => { const el = $('#' + id); return el ? (el.type === 'checkbox' ? el.checked : el.value.trim()) : ''; };
  const desc = v('no-desc'); if (!desc) { toast('Vul een omschrijving in.'); return eigenOptie(eid, preset); }
  const role = v('no-role'); const e = { eid: old ? old.eid : Date.now().toString(36) + Math.random().toString(36).slice(2, 5), role, code: v('no-code'), desc, price: num(v('no-price')) };
  const f = v('no-fase'); if (f) e.fase = f;
  if (role === 'add') { e.sym = v('no-sym') || 'wcd-1'; const plc = v('no-plc'); if (plc === 'vrij') e.free = 1; if (plc === 'buiten') e.ext = 1; const h = num(v('no-h')); e.h = h != null && h >= 0 ? Math.round(h) : (e.free ? 0 : 300); if (v('no-sw')) e.sw = 1; if (v('no-ag')) e.ag = 1; }
  if (role === 'wand') { e.mat = v('no-mat') || 'metalstud-100'; const hw = num(v('no-hw')); if (hw != null && hw >= 300) e.hw = Math.round(hw); }
  if (role === 'wandweg') { const zb = num(v('no-zb')), zt = num(v('no-zt')); if (zb != null && zb > 0) e.zb = Math.round(zb); if (zt != null && zt > 0) e.zt = Math.round(zt); if (e.zb != null && e.zt != null && e.zt <= e.zb) { toast('Bovenkant moet hoger zijn dan onderkant.'); return eigenOptie(eid, preset); } }
  if (role === 'wijzig') { e.to = v('no-sym') || 'sch-dim'; if (e.to === 'DUBBEL') e.to = dubbel(); const on = v('no-on'); if (on) e.on = on.toLowerCase().split(/[\s,;/]+/).filter(Boolean); }
  if (e.code && CAT.some((q) => q.code === e.code && !(old && q.eid === old.eid))) toast(`Let op: optiecode ${e.code} bestaat al in de optielijst.`);
  P.eigen = (P.eigen || []).filter((q) => q.eid !== e.eid).concat([e]);
  // bestaande punten van deze optie volgen een gewijzigde soort niet: alleen code en omschrijving lopen mee via de sleutel
  buildCat(); persist(); renderSide(); renderItems();
  const def = CAT.find((q) => q.eid === e.eid);
  if (old) { toast('Eigen optie bijgewerkt.'); return; }
  if (!def || !G.storeys.length) { toast(`Optie "${desc}" toegevoegd${G.storeys.length ? '' : '; laad een model om hem te plaatsen'}.`); return; }
  setTab('opties');
  if (role === 'add') { const sym = def.sym === 'DUBBEL' ? dubbel() : def.sym; startMode({ type: 'add', def, sym, hint: def.free ? `${lbl(def)}${def.desc}: klik in de woning (Esc = stoppen)` : `${lbl(def)}${def.desc}: klik op een wand (Esc = stoppen)` }); }
  else if (role === 'vlak') startMode({ type: 'vlak', def, pts: [], marks: [], hint: `${lbl(def)}${def.desc}: klik de hoekpunten van het vlak (Enter of klik op het eerste punt = sluiten, Backspace = punt terug, Esc = stoppen)` });
  else if (role === 'wand') startMode({ type: 'wall', def, hint: `${lbl(def)}${def.desc}: klik het beginpunt van de wand (klikt vast op wanden en hoeken)` });
  else if (role === 'wandweg') toast(`Optie "${desc}" toegevoegd. Klik op een wand en kies de optie in het selectiepaneel.`);
  else if (role === 'groep') startMode({ type: 'group', def, hint: `${lbl(def)}${def.desc}: klik in de kamer (daarna onderdelen kiezen)` });
  else if (role === 'deurweg' || role === 'deurgat') { const so = UI.sel && UI.sel.o && optById(UI.sel.o); if (role === 'deurgat' && so && so.kind === 'doorrm') { toggleDoorFill(so.id, def.key); toast('Deurgat vullen toegevoegd aan de verwijderde deur.'); } else if (role === 'deurweg' && UI.sel && UI.sel.d) setDoorRm(UI.storey, UI.sel.d, def.key); else toast(`Optie "${desc}" toegevoegd. Klik op een deur; de optie staat in het selectiepaneel.`); }
  else toast(`Optie "${desc}" toegevoegd. Klik op een punt; de optie staat in het selectiepaneel.`);
}
async function eigenWeg(eid) {
  const e = (P.eigen || []).find((q) => q.eid === eid); if (!e) return; const def = CAT.find((q) => q.eid === eid); const used = def ? P.options.filter((o) => o.ck === def.key) : [];
  const r = await dialog('Eigen optie verwijderen', `<p><b>${esc(lbl(e) + e.desc)}</b></p>${used.length ? `<p>Deze optie is ${used.length}× vastgelegd. Die punten worden ook verwijderd.</p>` : ''}`, [{ label: 'Verwijderen', cls: 'primary' }, { label: 'Annuleren' }]);
  if (r.i !== 0) return; if (used.length) { pushUndo(); P.options = P.options.filter((o) => !used.includes(o)); }
  P.eigen = P.eigen.filter((q) => q.eid !== eid); buildCat(); persist(); renderSide(); renderItems(); toast('Eigen optie verwijderd.');
}
function eigenLijst() {
  const es = P.eigen || [];
  const SK = { groep: 'Samengestelde hoofdoptie', add: 'Elektrapunt', vlak: 'Vlak (offerte)', wijzig: 'Punt wijzigen', deurweg: 'Deur verwijderen', deurgat: 'Deurgat vullen' };
  return `<h4 class="eigenh">Eigen opties</h4>${es.length ? `<ul class="eigent">${es.map((e) => { const def = CAT.find((q) => q.eid === e.eid); const n = def ? P.options.filter((o) => o.ck === def.key).length : 0;
    return `<li><div class="et">${e.code ? `<b class="code">${esc(e.code)}</b> ` : ''}${esc(e.desc)}</div><div class="em"><span>${SK[e.role] || e.role}${e.fase ? ' · ' + e.fase : ''}${n ? ' · ' + n + '× vastgelegd' : ''} · ${e.price != null ? eur(e.price) : 'n.t.b.'}</span><span><button type="button" class="lnk" data-eigen-edit="${esc(e.eid)}">Wijzigen</button><button type="button" class="lnk danger" data-eigen-del="${esc(e.eid)}">Verwijderen</button></span></div></li>`; }).join('')}</ul>` : '<p class="muted">Nog geen eigen opties. Maak een optie aan die niet in de optielijst staat.</p>'}
  <div class="acts"><button type="button" data-newopt="1">+ Nieuwe optie</button></div>`;
}
function renderLijst() {
  const el = $('#lijst'); if (!el) return;
  const inp = '<label class="btn pri">Optielijst importeren (Excel)<input id="lijst-in" type="file" accept=".xlsx,.xlsm,.csv,.txt" hidden></label>';
  if (isExample()) { el.innerHTML = `<p class="muted">Geen optielijst geladen. Je werkt met een voorbeeldset zonder optienummers en prijzen.</p><div class="acts">${inp}<button id="lijst-tpl" type="button">Sjabloon</button></div>${eigenLijst()}`; return; }
  const L = P.lijst;
  el.innerHTML = `<p class="lijst-ok"><b>${esc(L.naam)}</b><small>${L.rows.length} opties herkend${L.skipped ? ` · ${L.skipped} regels overgeslagen` : ''} · ${esc(L.datum)}</small></p>
  <details><summary>Herkende opties bekijken</summary><table>${CAT.map((e) => `<tr><td class="code">${esc(e.code)}</td><td>${esc(e.desc)}<small>${esc(ROLES[e.role])}${e.vanaf ? ' vanaf ' + e.vanaf : ''}${e.min != null || e.max != null ? ` ${e.min != null ? 'vanaf ' + e.min / 1000 + ' m' : ''} ${e.max != null ? 'tot ' + e.max / 1000 + ' m' : ''}` : ''}</small></td><td class="n">${e.price ? eur(e.price) : 'n.t.b.'}</td></tr>`).join('')}</table></details>
  ${L.skipped ? `<details><summary>Overgeslagen regels</summary><p class="muted" style="font-size:12px">${(L.skippedList || []).map(esc).join('<br>')}</p></details>` : ''}
  <div class="acts">${inp.replace('Optielijst importeren (Excel)', 'Andere lijst')}<button id="lijst-del" type="button" class="danger">Lijst verwijderen</button></div>${eigenLijst()}`;
}

const TBV = ['', 'AK', 'KK', 'WM', 'WD', 'VW', 'MV', 'Combi', 'ER', 'WP', 'afl'];
const DUBBELS = { 'wcd-2': 'duo horizontaal', 'wcd-2v': 'verticaal (compact)', 'wcd-2x': '2× doos' };
const NAMES = { 'wcd-2-duo': 'Dubbele wcd duo (op enkele inbouwdoos)', 'sch-1x2': 'Twee enkele schakelaars (2-voudig raam)', 'lp-verhuisfitting': 'Verhuisfitting met LED-lamp', 'data-ll': 'Data-leiding, niet afgemonteerd', 'ibd-brandwerend': 'Brandwerende inbouwdoos', aardlek: 'Aardlekschakelaar (meterkast)', 'ev-lader': 'Laadstation wandmodel', 'pv-paneel': 'PV-paneel', 'pv-omvormer': 'PV-omvormer', 'raam-1': 'Afdekraam 1-voudig', 'raam-2': 'Afdekraam 2-voudig', 'raam-3': 'Afdekraam 3-voudig', 'raam-4': 'Afdekraam 4-voudig', 'raam-5': 'Afdekraam 5-voudig', 'wcd-s': 'Schakelbare wcd', 'wcd-sch': 'Wcd en schakelaar (2-voudig raam)', 'vloerpot-1': 'Vloerpot enkele wcd', 'vloerpot-2': 'Vloerpot dubbele wcd', 'vloerpot-2d': 'Vloerpot dubbele wcd en data', 'mv-in': 'Toevoerventiel ventilatie', 'mv-out': 'Afvoerventiel ventilatie', 'sch-w': 'Wisselschakelaar', 'sch-k': 'Kruisschakelaar', 'sch-t': 'Trekschakelaar', 'sch-dim': 'Dimmer', 'lp-buiten': 'Buitenlichtpunt met armatuur', lap: 'Lichtaansluitpunt wand', zonw: 'Aansluitpunt zonwering', ap: 'Aansluitpunt 230V', ap3: 'Aansluitpunt 400V (3-fase)', cai: 'CAI-aansluiting', aard: 'Centraal aardpunt', ev: 'Aansluitpunt laadpaal', gk: 'Grondkabel tuinverlichting', gong: 'Schel', kook3f: 'Perilex 400V (3-fase)', cee: 'CEE-form 400V', 'cee-sw': 'CEE-form 400V waterdicht', 'vloerpot-2c': 'Vloerpot dubbele wcd en CAI', 'vloerpot-2dc': 'Vloerpot dubbele wcd, data en CAI', 'wcd-wd': 'Wcd droger', 'wcd-wm': 'Wcd wasmachine', 'wcd-er': 'Wcd elektrische radiator', 'wcd-ak': 'Wcd wasemkap', 'wcd-kk': 'Wcd koelkast', 'wcd-mv': 'Wcd MV-box', 'wcd-vw': 'Wcd vaatwasser', 'wcd-combi': 'Wcd combi-oven', 'wcd-oven': 'Wcd oven', 'wcd-q': 'Wcd quooker/close-in boiler', 'wcd-cd': 'Wcd condensdroger', 'wcd-wp': 'Wcd warmtepomp', ll: 'Loze leiding', th: 'Ruimtethermostaat', co2: 'CO2-sensor', wtw: 'Bediening ventilatie (WTW)', vf: 'Videofoon / intercom', bel: 'Beldrukker', data: 'Data-aansluiting', bm: 'Bewegingsmelder', 'lp-plafond': 'Lichtpunt plafond', 'lp-wand': 'Wandlichtpunt', rm: 'Rookmelder', 'wcd-1': 'Enkele wcd', 'wcd-2': 'Dubbele wcd (2-voudig raam)', 'wcd-2v': 'Dubbele wcd verticaal', 'wcd-2x': 'Dubbele wcd (2× doos)', 'wcd-3': '3-voudige wcd', 'wcd-4': '4-voudige wcd', 'wcd-mk': 'Dubbele wcd opbouw meterkast', 'wcd-1-sw': 'Enkele spatwaterdichte wcd', 'wcd-2-sw': 'Dubbele spatwaterdichte wcd', 'sch-1': 'Schakelaar', 'sch-2': 'Wissel-/serieschakelaar', 'perilex': 'Perilex 2x230V (kookgroep, 2 groepen)' };

/* ---------- staat ---------- */
const LSKEY = 'ko-elektra-v1';
let P = load() || { project: '', sluit: '', groepen: '', dubbel: 'wcd-2', schaal: 12, mat: true, lijst: null, options: [], underlays: {} };   // standaard: symboolgrootte 12, wanden per materiaal aan
P.options = P.options || []; P.underlays = P.underlays || {}; delete P.prijzen;
// opties uit een eerdere versie (met vaste optienummers) omzetten naar rollen
{ const LEG = { '3.01': 'move', '3.10': 'dubbel', '3.07': 'bij3', '3.16': 'vier', '3.12': 'bijsch', '3.00': 'vervalt', '1.14': 'wand' };
  for (const o of P.options) if (!o.role) { o.role = o.kind === 'add' ? 'add' : o.kind === 'wall' ? 'wand' : (LEG[o.code] || o.kind); if (o.role === 'add') o.ck = 'add:' + o.code; else if (o.role !== 'wand') o.ck = o.role; } }
buildCat();
const M = []; // geladen modellen
const isConstr = (m) => !m.data.spaces.length && !m.data.items.length && !(m.data.doors || []).length; // alleen wanden, vloeren en kolommen: een constructiemodel
const G = { storeys: [], by: {}, items: new Map(), bnrs: [], huis: {} };
const UI = { storey: null, bnr: '', sel: null, mode: null, vb: null, hover: null, undo: [] };
// De app onthoudt niets tussen sessies: elke keer opnieuw inlezen. Werk bewaren gaat via Project > Opslaan.
function load() { try { localStorage.removeItem(LSKEY); localStorage.removeItem('ko-snap-v1'); localStorage.removeItem('ko-3d-v1'); } catch { /* */ } return null; }
let DIRTY = false;
function persist() { try { puntSync(); raamSync(); } catch { /* geen ramen */ } DIRTY = true; for (const c of Object.values(P.underlays || {})) ulKeep(c); try { alWatch(); } catch { /* monitor */ } }
// ligging van de onderlegger per pagina bewaren (gaat mee in Project opslaan)
function ulKeep(c) { if (!c || c.s == null) return; const pg = c.page || 1, l = { s: c.s, rot: c.rot || 0, dx: c.dx || 0, dy: c.dy || 0, n: c.n }; c.pp = c.pp || {}; c.pp[pg] = { ...l, st: c.st, ...(c.los ? { los: 1 } : {}) }; if (!c.los && c.st) { c.ps = c.ps || {}; (c.ps[pg] = c.ps[pg] || {})[c.st] = l; } }
// ligging van een blad op een bouwlaag. Eén blad kan er meer hebben: bij een maisonnette staan de plattegronden van beide lagen naast elkaar
function ulLig(c, st, pg = c.page || 1) {
  if ((c.page || 1) === pg && c.st === st && c.s != null) return c.los ? null : c;
  const l = c.ps && c.ps[pg] && c.ps[pg][st]; if (l) return { ...l, st }; const p = c.pp && c.pp[pg]; return !c.ps && p && !p.los && p.s != null && (p.st || c.st) === st ? p : null;
}
window.addEventListener('beforeunload', (e) => { if (DIRTY && P.options.length) { e.preventDefault(); e.returnValue = ''; } });
const dubbel = () => P.dubbel || 'wcd-2';
const K = () => +P.schaal || 12;

/* ---------- worker ---------- */
const wurl = URL.createObjectURL(new Blob([$('#wsrc').textContent], { type: 'text/javascript' }));
let mid = 0;
/* ---------- bibliotheek-IFC: eigen of merkobjecten als vorm voor de IFC-export ----------
   Volgorde in de export: voorbeeld uit het model → bibliotheek-IFC → ingebouwde 3D-bibliotheek.
   Afspraak voor de objecten: 0,0,0 = hart op het wandvlak (plafond/vloer: op het plafond- of vloervlak), voorkant naar -Y, boven = +Z.
   Wordt niet onthouden tussen sessies, wel bewaard in het projectbestand. */
let LIBS = [];
const libSym = (it, fname) => { const K = SYMDATA.keys; for (const k of it.keys) { const q = k.trim().toLowerCase(); if (K.includes(q)) return q; } const f = fname.replace(/\.ifc$/i, '').toLowerCase(); return K.includes(f) ? f : ''; };
async function loadLib(files) {
  let n = 0, skip = 0; const fout = [];
  for (const f of files) {
    try {
      const d = await window.__ifcLib(f); const one = d.items.length === 1; skip += d.skip;
      if (!d.items.length) { fout.push(f.name); continue; }
      const lib = { name: f.name, U: d.U, ang: d.ang, kleur: d.kleur, geo: d.geo, items: d.items.map((it) => ({ name: it.name, rep: it.rep, sym: libSym(it, one ? f.name : '') })) };
      const seen = new Set(); for (const it of lib.items) { if (it.sym && seen.has(it.sym)) it.sym = ''; seen.add(it.sym); }
      LIBS = LIBS.filter((l) => l.name !== f.name).concat(lib); n += lib.items.filter((it) => it.sym).length;
    } catch { fout.push(f.name); }
  }
  DIRTY = true; renderLibs();
  toast(!n && files.length > fout.length ? 'Bibliotheek geladen, maar geen symbool herkend. Kies het symbool bij Project › Bibliotheek.' : `${n} objecten uit de bibliotheek gekoppeld aan een symbool${skip ? `, ${skip} zonder bruikbare vorm` : ''}${fout.length ? '. Geen bruikbare vormen in: ' + fout.join(', ') : ''}`);
}
// ingebouwde merkloze bibliotheek (bibliotheek/elektra_bibliotheek.ifc, in de pagina meegebouwd); pas ingelezen als hij nodig is
let STDLIB = null;
async function stdLib() {
  if (STDLIB !== null) return STDLIB;
  try { const el = document.getElementById('libstd'); const txt = el ? el.textContent : ''; if (!txt || txt.length < 200) { STDLIB = false; return STDLIB; }
    const d = await window.__ifcLib(new File([txt], 'elektra_bibliotheek.ifc'));
    STDLIB = { name: 'ingebouwde bibliotheek', U: d.U, ang: d.ang, kleur: d.kleur, geo: d.geo, items: d.items.map((it) => ({ name: it.name, rep: it.rep, sym: libSym(it, '') })) };
  } catch { STDLIB = false; }
  return STDLIB;
}
// eigen bibliotheek gaat voor (laatst geladen bestand eerst), dan de ingebouwde; daarna hetzelfde product onder een ander symbool
function libItem(sym) { const L = STDLIB ? [STDLIB, ...LIBS] : LIBS; for (const s of [sym, LIB_ALIAS[sym]]) if (s) for (let i = L.length - 1; i >= 0; i--) { const it = L[i].items.find((q) => q.sym === s); if (it) return { lib: L[i], it }; } return null; }
function renderLibs() {
  if (typeof V3 !== 'undefined') { V3.shapes.clear(); if (V3.on) queueMicrotask(v3Refresh); }
  const el = $('#libs'); if (!el) return; const K = SYMDATA.keys; const nm = (k) => `${NAMES[k] || k} (${k})`;
  const opts = K.map((k) => [k, nm(k)]).sort((a, b) => a[1].localeCompare(b[1], 'nl'));
  const heeft = new Set(LIBS.flatMap((l) => l.items.map((i) => i.sym))); const mist = [];
  el.innerHTML = LIBS.map((l, i) => `<div class="mdl"><div class="mn" title="${esc(l.name)}">${esc(l.name)}</div><div class="mi">${l.items.filter((q) => q.sym).length} van ${l.items.length} objecten gekoppeld</div>
    <details><summary>Koppeling bekijken of wijzigen</summary>${l.items.map((q, j) => `<label>${esc(q.name)}<select data-libi="${i}" data-libj="${j}"><option value="">niet gekoppeld</option>${opts.map(([k, t]) => `<option value="${k}" ${k === q.sym ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`).join('')}</details>
    <div class="mc"><button class="lnk" data-libdel="${i}">verwijderen</button></div></div>`).join('')
  + `<p class="muted">Volgorde in de IFC-export: het element uit het geladen model, dan een bibliotheek die je hier laadt, dan de ingebouwde merkloze bibliotheek (alle symbolen).</p>`
  + '<label class="btn small" title="IFC met losse objecten. Koppelt automatisch op het symbool in Tag, ObjectType, eigenschap Symbool of de bestandsnaam (bijv. cee.ifc)"><input class="vh" id="lib-in" type="file" accept=".ifc,.ifczip,.zip" multiple>Bibliotheek laden (IFC)</label>';
}
document.addEventListener('change', (e) => { const t = e.target; if (!t || !t.matches) return;
  if (t.id === 'lib-in') { const f = [...t.files]; t.value = ''; if (f.length) ifcUit(f).then((u) => { if (u.length) loadLib(u); }); return; }
  if (t.matches('select[data-libi]')) { const l = LIBS[+t.dataset.libi]; if (t.value) for (const q of l.items) if (q.sym === t.value) q.sym = ''; l.items[+t.dataset.libj].sym = t.value; DIRTY = true; const open = t.closest('.mdl'); const ix = +t.dataset.libi; renderLibs(); if (open) { const d = $('#libs').querySelectorAll('details')[ix]; if (d) d.open = true; } } });
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-libdel]'); if (b) { LIBS.splice(+b.dataset.libdel, 1); DIRTY = true; renderLibs(); } });

// .ifczip en .zip: de IFC's eruit halen (src/zip.js); andere bestanden blijven zoals ze zijn
async function ifcUit(files) { const u = await IfcZip.ifcFiles(files, { busy: (n) => toast(`${n} uitpakken…`) }); if (u.errs.length) toast(u.errs.join(' ')); return u.files; }
function loadIFC(file) {
  if (/bibliotheek/i.test(file.name)) { loadLib([file]); return; }
  const id = ++mid; const m = { id, file, name: file.name, size: file.size, show: true, items: false, status: 'Laden', pct: 0, data: null };
  const old = M.findIndex((q) => q.name === file.name); if (old >= 0) M.splice(old, 1); // zelfde bestand opnieuw = vervangen, niet dubbel
  M.push(m); renderModels();
  const onDone = (model) => { m.data = model; m.status = 'Geladen'; m.items = m.data.items.length > 0 && (m.data.walls.length < 50 || /install|elektr/i.test(m.name)); autoItems(); rebuild(); renderModels(); cacheModel(m); ulHerkoppel(); };
  const mainThread = async () => {
    m.status = 'Lezen (kan even duren)'; m.pct = 10; renderModels(); await new Promise((r) => setTimeout(r, 50));
    try { onDone(await window.__ifcParse(file, id, (d) => { if (d.type === 'progress' && d.msg !== 'Klaar') { m.status = d.msg; m.pct = d.pct; } })); }
    catch (err) { m.status = 'Fout: ' + (err && err.message || err); m.err = 1; renderModels(); }
  };
  let w = null; let got = false;
  try { w = new Worker(wurl); } catch { mainThread(); return; }
  w.onmessage = (e) => { got = true; handle(e); };
  const handle = (e) => {
    const d = e.data;
    if (d.type === 'progress') { m.status = d.msg; m.pct = d.pct; renderModels(); }
    if (d.type === 'error') { m.status = 'Fout: ' + d.message; m.err = 1; renderModels(); w.terminate(); }
    if (d.type === 'done') {
      m.data = d.model; m.status = 'Geladen'; w.terminate();
      // E-model: heeft elektrapunten en (vrijwel) geen wanden, of heet zo
      m.items = m.data.items.length > 0 && (m.data.walls.length < 50 || /install|elektr/i.test(m.name));
      autoItems(); rebuild(); renderModels(); cacheModel(m); ulHerkoppel();
    }
  };
  w.onerror = (e) => { if (!got) { w.terminate(); mainThread(); return; } m.status = 'Fout: ' + (e.message || 'onbekend'); m.err = 1; renderModels(); };
  w.postMessage({ file, id });
}
function autoItems() {
  // elektrapunten uit het E-model; zijn er geen E-modellen, dan uit alle modellen
  const anyE = M.some((m) => m.data && m.items);
  if (!anyE) for (const m of M) if (m.data && m.data.items.length) m.items = true;
  else for (const m of M) if (m.data && m.items && m.data.walls.length >= 50 && !/install|elektr/i.test(m.name)) m.items = false;
  // een paar losse wcd's in bijv. een cv-model zijn aansluitingen van toestellen: staan uit als het echte E-model erbij zit
  const mx = Math.max(0, ...M.map((m) => (m.data && m.items ? m.data.items.length : 0)));
  for (const m of M) if (m.data && m.items && !m.hand && m.data.items.length < mx / 10 && m.data.items.every((i) => i.wcd) && new Set(m.data.items.map((i) => i.kind)).size === 1) m.items = false;
}

/* ---------- IndexedDB-cache van ontlede modellen ---------- */
function idb() { return new Promise((res, rej) => { try { const r = indexedDB.open('ko-elektra', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }); }
async function cacheModel() { /* modellen worden niet meer bewaard tussen sessies */ }
async function cachedList() { try { const db = await idb(); return await new Promise((res) => { const r = db.transaction('m').objectStore('m').getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); }); } catch { return []; } }
setTimeout(() => clearCache(), 0); // oude bewaarde modellen opruimen
async function clearCache() { try { const db = await idb(); db.transaction('m', 'readwrite').objectStore('m').clear(); } catch { /* */ } }

/* ---------- geometrie ---------- */
function pip(x, y, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [x1, y1] = poly[i], [x2, y2] = poly[j]; if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) c = !c; } return c; }
function bb(poly) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of poly) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; }
function segDist(px, py, x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1; const L = dx * dx + dy * dy || 1; let t = ((px - x1) * dx + (py - y1) * dy) / L; t = Math.max(0, Math.min(1, t)); const qx = x1 + t * dx, qy = y1 + t * dy; return [Math.hypot(px - qx, py - qy), qx, qy, t]; }
function polyDist(x, y, poly) { let m = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const d = segDist(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1])[0]; if (d < m) m = d; } return m; }
const flip = (poly) => poly.map(([x, y]) => [x, -y]);
// een punt dat zeker in een ruimte ligt, ook als die L-vormig is: het midden, anders het punt van een raster dat het verst van de rand ligt
const PUNTIN = new WeakMap();
function puntIn(poly) {
  if (PUNTIN.has(poly)) return PUNTIN.get(poly); const b = bb(poly); let p = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  if (!pip(...p, poly) || polyDist(...p, poly) < 200) { let m = -1; for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const x = b[0] + (b[2] - b[0]) * i / 16, y = b[1] + (b[3] - b[1]) * j / 16; if (!pip(x, y, poly)) continue; const d = polyDist(x, y, poly); if (d > m) { m = d; p = [x, y]; } } }
  PUNTIN.set(poly, p); return p;
}
const pathOf = (poly) => 'M' + poly.map((p) => p[0] + ' ' + p[1]).join('L') + 'Z';
// keukenblok op de plattegrond: de kasten en het blad, zonder kleine onderdelen zoals een kraan en zonder vormen waarvan alleen de omhullende bekend is (schuine lijn bij een hoekkeuken)
const kitRecht = (poly) => { let r = null; return poly.every((a, i) => { const b = poly[(i + 1) % poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 150) return true; const h = Math.atan2(b[1] - a[1], b[0] - a[0]) * 2 / Math.PI; if (r == null) { r = h; return true; } const d = Math.abs(h - r) % 1; return d < 0.04 || d > 0.96; }); };
const kitPad = (k) => { const l = (k.parts || []).filter((q) => { const b = bb(q.poly); return Math.min(b[2] - b[0], b[3] - b[1]) > 200 && kitRecht(q.poly); }); return (l.length ? l : [k]).map((q) => pathOf(q.poly)).join(''); };

/* ---------- deuren en ramen: hulpobjecten en draairichting ---------- */
// geen echte deur/raam: deurkruk, scharnier, glasvlak, draairichting-aanduiding (die gebruiken we wel voor het symbool)
function DOORACC(nm) { if (/draairichting/i.test(nm)) return 'op'; if (/scharnier|hinge/i.test(nm)) return 'hinges'; if (/vlakvulling/i.test(nm)) return 'glass'; if (/deurkruk|loopslot|\bkruk\b|sparingskruis/i.test(nm)) return 'skip'; return null; }
// draai / kiep / draai-kiep, links/rechts, naar binnen of buiten draaiend (uit de naam van het type)
function parseOp(nm) { nm = String(nm || ''); const k = /draai[\s_-]*kiep|tilt.?and.?turn/i.test(nm) ? 'dk' : /kiep|valraam|bottom.?hung/i.test(nm) ? 'k' : /draai|turn|side.?hung|actieve deur/i.test(nm) ? 'd' : null; if (!k) return null;
  return { k, hand: /links|left/i.test(nm) ? 'L' : /rechts|right/i.test(nm) ? 'R' : '', out: /\bBU\b|naar buiten|buitendraai/i.test(nm) }; }

// sparing: midden, richting langs de wand (t), normaal (n), halve breedte en diepte: de kleinste omsluitende rechthoek, de lange zijde ligt langs de wand
function gatMaat(op) {
  let best = Infinity, t = null; for (let i = 0; i < op.length; i++) { const a = op[i], b = op[(i + 1) % op.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1) continue; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v = [-u[1], u[0]];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const p of op) { const x = p[0] * u[0] + p[1] * u[1], y = p[0] * v[0] + p[1] * v[1]; a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); }
    const A = (a1 - a0) * (b1 - b0); if (A < best - 1) { best = A; t = a1 - a0 >= b1 - b0 ? u : v; } }
  if (!t) return null; const n = [-t[1], t[0]]; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const p of op) { const a = p[0] * t[0] + p[1] * t[1], b = p[0] * n[0] + p[1] * n[1]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  const am = (a0 + a1) / 2, bm = (b0 + b1) / 2; return { c: [t[0] * am + n[0] * bm, t[1] * am + n[1] * bm], t, n, hw: (a1 - a0) / 2, th: b1 - b0 };
}
/* De sparing waar een deur of raam in zit. Liggen er meer in de buurt (deuren vlak bij elkaar, of een gebouw dat schuin op de assen staat), dan de sparing
   waar het kozijn over de grootste breedte in ligt. Geen als er alleen een sparing van een deur ernaast is: dan geldt het gat tussen de wanden (doorGap). */
const DEURGAT = new WeakMap();
// welk deel van de breedte van een sparing vult deze deur of dit raam
function gatVol(g, d) { const m = Math.max(9, Math.min(120, Math.round(g.hw / 30))); let n = 0; for (let i = 0; i < m; i++) { const a = g.hw * ((2 * i + 1) / m - 1), x = g.c[0] + g.t[0] * a, y = g.c[1] + g.t[1] * a; if (pip(x, y, d.poly) || polyDist(x, y, d.poly) < g.th / 2 + 60) n++; } return n / m; }
function deurGat(L, d) {
  if (DEURGAT.has(d)) return DEURGAT.get(d); const db = bb(d.poly); let r = null, best = 0, vol = 0, m = null;
  for (const q of L.openings || []) { const b = bb(q); if (b[2] < db[0] - 50 || b[0] > db[2] + 50 || b[3] < db[1] - 50 || b[1] > db[3] + 50 || polyArea(q) <= 5e4) continue; const g = gatMaat(q); if (!g || (d.t === 'd' && g.hw < 250)) continue; const v = gatVol(g, d), k = v * v * g.hw; if (k > best) { best = k; vol = v; r = q; m = g; } }
  if (r && vol < 0.65 && (isSwingDoor(d) || d.kiep)) { const w = doorGap(L, d), g = w && gatMaat(w); if (g && gatVol(g, d) > 0.95 && Math.hypot(g.c[0] - m.c[0], g.c[1] - m.c[1]) > 500) r = null; }
  DEURGAT.set(d, r); return r;
}
// deurkozijn: midden, richting langs de wand (t), normaal (n) en halve breedte van de opening
const DOORFR = new WeakMap();
function doorFrame(L, d) {
  if (DOORFR.has(d)) return DOORFR.get(d);
  const op = deurGat(L, d) || doorGap(L, d);
  let res = null;
  if (op) { res = gatMaat(op); if (res && op === DOORGAP.get(d)) { res = gapMaat(L, d, res) || res; if (!inGat(res, d)) res = null; } }
  if (!res && d.koz) res = gatMaat(d.koz); // geen sparing in de wand: het kozijn zelf (de draairichting komt uit de naam ervan)
  DOORFR.set(d, res); return res;
}
// past de deur in dit gat? Ter hoogte van de wand mag de deurvorm niet veel breder zijn dan het gat (anders is het een toevallig gat naast een deur in een groot kozijn)
function inGat(g, d) { let a = Infinity, b = -Infinity; for (const p of d.poly) { const x = p[0] - g.c[0], y = p[1] - g.c[1]; if (Math.abs(x * g.n[0] + y * g.n[1]) > g.th / 2 + 60) continue; const u = x * g.t[0] + y * g.t[1]; a = Math.min(a, u); b = Math.max(b, u); } return !(b - a > 2 * g.hw + 150); }
/* Geen sparing in het model: de wand is bij de deur opgeknipt. De omhullende van de wandkoppen ligt dan vaak een paar graden scheef (er doen hoeken van
   andere wanden mee). De richting komt daarom van de wand zelf, de diepte van de wand naast de deur en de breedte van het vrije stuk tussen de wandkoppen.
   Lukt dat niet vanuit het midden van de omhullende, dan vanuit de lange zijden van de deurvorm: het kozijn is de zijde die precies tussen twee wanden past. */
function gapMaat(L, d, g) {
  const r = g.hw + 700, bij = L.walls.filter((w) => !(w.bb[2] < g.c[0] - r || w.bb[0] > g.c[0] + r || w.bb[3] < g.c[1] - r || w.bb[1] > g.c[1] + r)), inW = (x, y) => bij.some((w) => x >= w.bb[0] && x <= w.bb[2] && y >= w.bb[1] && y <= w.bb[3] && pip(x, y, w.poly));
  const wandR = (c0, t0) => { let t = null, lang = 250; for (const w of bij) for (let i = 0; i < w.poly.length; i++) { const a = w.poly[i], b = w.poly[(i + 1) % w.poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l <= lang) continue; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], c = u[0] * t0[0] + u[1] * t0[1]; if (Math.abs(c) < 0.95 || segDist(c0[0], c0[1], a[0], a[1], b[0], b[1])[0] > r - 300) continue; lang = l; t = c < 0 ? [-u[0], -u[1]] : u; } return t; };
  const past = (c0, t, hw, tol) => { const n = [-t[1], t[0]], [a, b] = deurDikte(L, { c: c0, t, n, hw, th: g.th }), th = b - a; if (!(th > 30 && th < 600)) return null;
    const c = [c0[0] + n[0] * (a + b) / 2, c0[1] + n[1] * (a + b) / 2], dicht = (s) => [-0.35, 0, 0.35].some((q) => inW(c[0] + t[0] * s + n[0] * q * th, c[1] + t[1] * s + n[1] * q * th)); if (dicht(0)) return null;
    const tot = (z) => { let s = 0; const m = hw + tol; while (s < m && !dicht(z * (s + 10))) s += 10; if (s >= m) return null; let e = s + 10; for (let k = 0; k < 8; k++) { const h = (s + e) / 2; if (dicht(z * h)) e = h; else s = h; } return s; }, p = tot(1), m = tot(-1); if (p == null || m == null || Math.abs((p + m) / 2 - hw) > tol) return null;
    return { c: [c[0] + t[0] * (p - m) / 2, c[1] + t[1] * (p - m) / 2], t, n, hw: (p + m) / 2, th }; };
  { const t = wandR(g.c, g.t), f = t && past(g.c, t, g.hw, 160); if (f && gatVol(f, d) >= gatVol(g, d) - 0.1) return f; }
  let best = null, fout = 46; if (d.t === 'd') for (let i = 0; i < d.poly.length; i++) { const a = d.poly[i], b = d.poly[(i + 1) % d.poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 500 || l > 3000) continue; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t = wandR(m, [(b[0] - a[0]) / l, (b[1] - a[1]) / l]); if (!t || Math.abs(t[0] * (b[0] - a[0]) + t[1] * (b[1] - a[1])) < 0.999 * l) continue;
    for (const q of [0, 40, -40, 90, -90, 140, -140]) { const f = past([m[0] - t[1] * q, m[1] + t[0] * q], t, l / 2, fout); if (f && gatVol(f, d) > 0.8) { best = f; fout = Math.abs(f.hw - l / 2); } } }
  return best;
}
const doorOpt = (st, key) => P.options.find((o) => o.kind === 'door' && o.st === st && o.ref === key) || null;
const doorRm = (st, key) => P.options.find((o) => o.kind === 'doorrm' && o.st === st && o.ref === key) || null;
// rechthoek van het kozijn (voor deur verwijderen en deurgat vullen)
function doorRect(st, key) { const d = doorByKey(st, key); const fr = d && doorFrame(G.by[st], d); if (!fr) return null; const { c, t, n, hw } = fr; const th = Math.max(fr.th, 50) / 2;
  return [[c[0] - t[0] * hw - n[0] * th, c[1] - t[1] * hw - n[1] * th], [c[0] + t[0] * hw - n[0] * th, c[1] + t[1] * hw - n[1] * th], [c[0] + t[0] * hw + n[0] * th, c[1] + t[1] * hw + n[1] * th], [c[0] - t[0] * hw + n[0] * th, c[1] - t[1] * hw + n[1] * th]]; }
// wand waar een deur in zit: daarmee wordt het deurgat dichtgezet (zelfde materiaal)
function doorHost(st, key) { const L = G.by[st]; const d = doorByKey(st, key); const fr = d && L && doorFrame(L, d); if (!fr) return null; let best = null, bd = fr.hw + 300;
  for (const w of L.walls) { if (w.bb[2] < fr.c[0] - 800 || w.bb[0] > fr.c[0] + 800 || w.bb[3] < fr.c[1] - 800 || w.bb[1] > fr.c[1] + 800) continue; if (/deur|kozijn|door/i.test(w.name || '')) continue;
    const dd = pip(fr.c[0], fr.c[1], w.poly) ? 0 : polyDist(fr.c[0], fr.c[1], w.poly); if (dd < bd) { bd = dd; best = w; } }
  return best ? { w: best, name: String(best.name || '').replace(/:\d+$/, ''), mat: best.mat || matOf(best.name) } : null; }
const matName = (k) => (MATCLS.find((m) => m[0] === k) || [k, k])[1];
// deur ligt in een wanddeel dat (ook) vervalt: dan geen deurgat dichtzetten
function doorInDemo(o) { const dd = doorByKey(o.st, o.ref); const fr = dd && doorFrame(G.by[o.st], dd); if (!fr) return false; return P.options.some((q) => q.kind === 'demo' && q.st === o.st && (() => { const pg = demoPoly(q); return pip(fr.c[0], fr.c[1], pg) || polyDist(fr.c[0], fr.c[1], pg) < 120; })()); }
const doorFillsGap = (o) => o.kind === 'doorrm' && !doorInDemo(o) && !P.options.some((k) => k.parent === o.id && k.kind === 'doorfill');
function setDoorRm(st, key, ck) {
  const d = doorByKey(st, key); const fr = d && doorFrame(G.by[st], d); if (!fr) { toast('Van deze deur is het kozijn niet te bepalen.'); return; }
  const e = entry(ck) || C('deurweg'); pushUndo();
  { const od = doorOpt(st, key); if (od) { const ids = new Set([od.id, ...descendants(od.id)]); P.options = P.options.filter((q) => !ids.has(q.id)); } }
  const sp = spaceAt(st, fr.c[0] + fr.n[0] * 600, fr.c[1] + fr.n[1] * 600) || spaceAt(st, fr.c[0] - fr.n[0] * 600, fr.c[1] - fr.n[1] * 600);
  const o = { id: newId(), parent: UI.childOf || null, role: 'deurweg', ck: e ? e.key : 'deurweg', code: e ? e.code : '', desc: e ? e.desc : ROLES.deurweg, kind: 'doorrm', ref: key, st, ...(() => { const h = doorHost(st, key); return h ? { fmat: h.mat, fwand: h.name } : {}; })(), bnr: (sp && sp.bnr) || UI.bnr, room: sp ? sp.name : '', x: Math.round(fr.c[0]), y: Math.round(fr.c[1]), w: Math.round(fr.hw * 2), dname: d.name || '', d: today() };
  P.options.push(o);
  save(); select({ o: o.id }); renderPlan();
}
function doorFillOf(o, e) { return { id: newId(), parent: o.id, role: 'deurgat', ck: e.key, code: e.code, desc: e.desc, kind: 'doorfill', ref: o.ref, st: o.st, bnr: o.bnr, room: o.room, x: o.x, y: o.y, mat: P.wandMat || 'metalstud-100', d: today() }; }
function toggleDoorFill(oid, ck) {
  const o = optById(oid); if (!o) return; pushUndo(); const kid = P.options.find((q) => q.parent === o.id && q.kind === 'doorfill');
  P.options = P.options.filter((q) => q !== kid); if (!kid || kid.ck !== ck) { const e = entry(ck); if (e) P.options.push(doorFillOf(o, e)); }
  save(); select({ o: o.id }); renderPlan();
}
function doorRmForm(o) {
  const d = doorByKey(o.st, o.ref); const nm = naamKort(o.dname || (d && d.name));
  const kid = P.options.find((q) => q.parent === o.id && q.kind === 'doorfill'); const gs = CAT.filter((q) => q.role === 'deurgat');
  const sws = d ? new Set([...doorSwitches(o.st, d, false), ...doorSwitches(o.st, d, true)].filter((it) => it.sw)).size : 0;
  return `<div class="selh"><svg viewBox="0 0 30 22" class="r"><path d="M3 20H27M5 20V4M5 4A16 16 0 0 1 21 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/><path d="M8 6L22 18M22 6L8 18" stroke="currentColor" stroke-width="1.8"/></svg><div><b>${esc(lbl({ code: optCode(o) }))}${esc(optDesc(o))}</b><small>${esc(nm || 'deur')} · bnr ${esc(o.bnr)}${o.room ? ' · ' + esc(o.room) : ''}${o.w ? ' · breedte kozijn ' + mm(o.w) + ' mm' : ''}</small></div></div>${srcLine(d && d.src)}
  <p class="muted">Deur en kozijn vervallen (rood in de tekening).</p>
  ${kid ? `<p class="muted">Deurgat wordt gevuld met ${esc((WANDMAT[kid.mat] || [kid.mat])[0])} (keuze uit een eerdere versie). Verwijder die kind-optie om het deurgat dicht te zetten met het materiaal van de wand.</p>`
    : doorInDemo(o) ? '<p class="muted">Deze deur zit in een wanddeel dat vervalt: er is geen deurgat om dicht te zetten.</p>'
    : `<p class="muted">Het deurgat wordt dichtgezet met hetzelfde materiaal als de wand${o.fmat ? ': ' + esc(matName(o.fmat)) + (o.fwand ? ' (' + esc(o.fwand) + ')' : '') : ''}. Dit hoort bij deze optie.</p>`}
  ${sws ? `<p class="muted">${sws} schakelaar(s) naast deze deur: verplaatsen of laten vervallen kies je apart.</p>` : ''}
  <div class="acts"><button class="danger" data-oact="del" data-id="${o.id}">Optie verwijderen${kid ? ' (met deurgat vullen)' : ''}</button></div>`;
}
const doorByKey = (st, key) => ((G.by[st] || {}).doors || []).find((d) => d.key === key) || null;
// spiegelen in het kozijn: fh = scharnierkant om, fs = andere kant op draaien
function doorMirror(fr, p, fh, fs) { const vx = p[0] - fr.c[0], vy = p[1] - fr.c[1]; let a = vx * fr.t[0] + vy * fr.t[1], b = vx * fr.n[0] + vy * fr.n[1]; if (fh) a = -a; if (fs) b = -b; return [fr.c[0] + a * fr.t[0] + b * fr.n[0], fr.c[1] + a * fr.t[1] + b * fr.n[1]]; }
const isSwingDoor = (d) => d.t === 'd' && !d.kiep && d.poly.length >= 9 && d.z1 - d.z0 > 1500;
// draai-kiepraam in de plattegrond: het raam op een kier met een boogje (draai) en een gestreepte driehoek (kiep), zoals op een verkooptekening
function kiepPad(d) { const { H, t, n, r } = d.kiep, h = 0.18, p = (a, b) => `${Math.round(H[0] + (t[0] * a + n[0] * b) * r)} ${Math.round(H[1] + (t[1] * a + n[1] * b) * r)}`, g = Math.asin(h);
  return { draai: `M${p(0, 0)}L${p(Math.cos(g), h)}M${[0, 1, 2, 3, 4, 5].map((i) => p(Math.cos(g * i / 5), Math.sin(g * i / 5))).join('L')}`, kiep: `M${p(0, 0)}L${p(0.5, h)}L${p(1, 0)}` }; }
/* ---------- deur verplaatsen langs de wand ----------
   Een optie op een deur (kind 'door') heeft naast draairichting (fh, fs) een verschuiving dv in mm langs fr.t. Het oude deurgat wordt dichtgezet voor zover
   de deur er niet meer zit, en in de wand komt een nieuw gat. 'vul' en 'gat' zijn die stroken, gemeten vanaf het midden van het oude kozijn. */
function deurStroken(dv, hw) { const min = (a, b) => [[a[0], Math.min(a[1], b[0])], [Math.max(a[0], b[1]), a[1]]].filter((q) => q[1] - q[0] > 1), oud = [-hw, hw], nw = [dv - hw, dv + hw]; return { vul: min(oud, nw), gat: min(nw, oud), nw }; }
const deurPunt = (fr, p, o) => { const q = doorMirror(fr, p, o.fh, o.fs), v = o.dv || 0; return [q[0] + fr.t[0] * v, q[1] + fr.t[1] * v]; };
// verschoven deuren van een bouwlaag, met kozijn en wanddikte
const DEURWEG = new WeakMap();
function deurenWeg(st) { const L = G.by[st], uit = []; if (!L) return uit; const os = P.options.filter((o) => o.kind === 'door' && o.st === st && o.dv), c = DEURWEG.get(L); if (!os.length) return uit; if (c && c.n === os.length && c.uit.every((q, i) => q.o === os[i] && q.o.dv === q.dv)) return c.uit; for (const o of P.options) { if (o.kind !== 'door' || o.st !== st || !o.dv) continue; const d = doorByKey(st, o.ref), fr = d && doorFrame(L, d); if (!fr) continue; const [a, b] = deurDikte(L, fr); uit.push({ o, dv: o.dv, d, fr, a, b, ...deurStroken(o.dv, fr.hw) }); } DEURWEG.set(L, { n: os.length, uit }); return uit; }
const strookPoly = (q, u0, u1, r = 0) => { const p = (u, v) => [q.fr.c[0] + q.fr.t[0] * u + q.fr.n[0] * v, q.fr.c[1] + q.fr.t[1] * u + q.fr.n[1] * v]; return [p(u0, q.a - r), p(u1, q.a - r), p(u1, q.b + r), p(u0, q.b + r)]; };
// hoort een sparing of kozijn bij een verschoven deur? Dan schuift die mee
function deurMee(st, poly) { const b = bb(poly), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; for (const q of deurenWeg(st)) { const vx = x - q.fr.c[0], vy = y - q.fr.c[1]; if (Math.abs(vx * q.fr.t[0] + vy * q.fr.t[1]) < q.fr.hw * 0.6 && Math.abs(vx * q.fr.n[0] + vy * q.fr.n[1]) < 600) return q; } return null; }
const schuifPoly = (st, poly) => { const q = deurMee(st, poly); return q ? poly.map((p) => [p[0] + q.fr.t[0] * q.o.dv, p[1] + q.fr.t[1] * q.o.dv]) : poly; };
// hoeveel ruimte heeft de deur langs de wand: tot de eerste hoek aan een van beide kanten, het einde van de wand of een andere deur
function deurRuimte(st, d) {
  const L = G.by[st], fr = doorFrame(L, d); if (!fr) return null; const [a, b] = deurDikte(L, fr), uit = {};
  const inW = (u) => [0.25, 0.5, 0.75].some((k) => { const v = a + (b - a) * k, x = fr.c[0] + fr.t[0] * u + fr.n[0] * v, y = fr.c[1] + fr.t[1] * u + fr.n[1] * v; return L.walls.some((w) => x >= w.bb[0] && x <= w.bb[2] && y >= w.bb[1] && y <= w.bb[3] && pip(x, y, w.poly)); });
  for (const [k, s] of [['l', -1], ['r', 1]]) { let m = 6000; for (const v of [a - 15, b + 15]) { const h = rayHit(st, fr.c[0] + fr.n[0] * v, fr.c[1] + fr.n[1] * v, fr.t[0] * s, fr.t[1] * s); if (h != null) m = Math.min(m, h); }
    for (let u = fr.hw + 60; u < m; u += 20) if (!inW(u * s)) { m = u - 20; break; }
    for (const { poly, d: e } of doorOps(L)) { if (e === d) continue; const us = [], vs = []; for (const p of poly) { const x = p[0] - fr.c[0], y = p[1] - fr.c[1]; us.push((x * fr.t[0] + y * fr.t[1]) * s); vs.push(x * fr.n[0] + y * fr.n[1]); } const u0 = Math.min(...us), v0 = Math.min(...vs), v1 = Math.max(...vs); if ((v0 + v1) / 2 > a - 60 && (v0 + v1) / 2 < b + 60 && u0 > fr.hw - 5 && u0 - 100 < m && Math.max(...us) - u0 > v1 - v0) m = u0 - 100; }
    uit[k] = Math.max(0, Math.floor(m - fr.hw)); }
  return uit;
}
// elektrapunten in of vlak naast het nieuwe deurgat, en de schakelaars die bij de oude plek achterblijven
function deurPunten(st, d, o) {
  const L = G.by[st], fr = doorFrame(L, d); if (!fr || !o.dv) return { inGat: [], achter: [] }; const [a, b] = deurDikte(L, fr), nw = [o.dv - fr.hw, o.dv + fr.hw];
  const los = (it) => !P.options.some((q) => q.ref === it.uid && /^(move|remove|raamitem)$/.test(q.kind)), rel = (it) => { const x = it.x - fr.c[0], y = it.y - fr.c[1]; return [x * fr.t[0] + y * fr.t[1], x * fr.n[0] + y * fr.n[1]]; };
  const inGat = L.items.filter((it) => { if (it.ceil || it.dx == null || it.kind === 'ignore' || !los(it) || Math.abs(it.dx * fr.n[0] + it.dy * fr.n[1]) < 0.7) return false; const [u, v] = rel(it), m = BOXW(it.kind) / 2 + DOORMARGE; return v > a - 80 && v < b + 80 && u > nw[0] - m && u < nw[1] + m; });
  return { inGat, achter: doorSwitches(st, d, o.fs).filter((it) => it.sw && los(it) && !inGat.includes(it)) };
}
// schakelaars (en wat op dezelfde plek zit) naast de deur
// kant van de wand waar de deur naartoe draait (+1/-1 langs fr.n), uit de draaicirkel
function doorSwingSide(fr, d) { let bmax = 0; for (const p of d.poly) { const b = (p[0] - fr.c[0]) * fr.n[0] + (p[1] - fr.c[1]) * fr.n[1]; if (Math.abs(b) > Math.abs(bmax)) bmax = b; } return Math.sign(bmax) || 1; }
function doorSwitches(st, d, fs) {
  const L = G.by[st]; const fr = L && doorFrame(L, d); if (!fr) return [];
  const rel = (x, y) => { const vx = x - fr.c[0], vy = y - fr.c[1]; return [vx * fr.t[0] + vy * fr.t[1], vx * fr.n[0] + vy * fr.n[1]]; };
  const side = doorSwingSide(fr, d) * (fs ? -1 : 1); // alleen de ruimte waar de deur in draait
  const sws = L.items.filter((it) => { if (!it.sw || it.dx == null) return false; const [a, b] = rel(it.x, it.y); return Math.abs(b) < fr.th / 2 + 250 && b * side > 0 && Math.abs(a) > fr.hw - 20 && Math.abs(a) < fr.hw + 600; });
  const out = new Set(sws); for (const it of L.items) if (!it.ceil && sws.some((q) => Math.hypot(q.x - it.x, q.y - it.y) < 40)) out.add(it);
  return [...out];
}
function setDoorOpt(st, key, ch) {
  const d = doorByKey(st, key); if (!d) return; const L = G.by[st]; const fr = doorFrame(L, d); if (!fr) { toast('Van deze deur is het kozijn niet te bepalen.'); return; }
  pushUndo(); let o = doorOpt(st, key);
  if (!o) { const sp = spaceAt(st, fr.c[0] + fr.n[0] * 600, fr.c[1] + fr.n[1] * 600) || spaceAt(st, fr.c[0] - fr.n[0] * 600, fr.c[1] - fr.n[1] * 600);
    o = { id: newId(), parent: UI.childOf || null, ...snapRole('draairichting'), kind: 'door', ref: key, st, bnr: (sp && sp.bnr) || UI.bnr, room: sp ? sp.name : '', x: Math.round(fr.c[0]), y: Math.round(fr.c[1]), fh: false, fs: false, mv: UI.doorMv === true, d: today() }; P.options.push(o); }
  Object.assign(o, ch);
  // automatisch meeverplaatste schakelaars opnieuw bepalen
  const old = P.options.filter((q) => q.parent === o.id && q.auto); P.options = P.options.filter((q) => !(q.parent === o.id && q.auto));
  if (o.dv) { const m = deurRuimte(st, d), v = Math.round(Math.max(-m.l, Math.min(m.r, o.dv))); if (v !== Math.round(o.dv)) toast(`Verder dan ${mm(Math.abs(v))} mm kan de deur niet: daar zit een hoek, het einde van de wand of een andere deur.`); o.dv = v; }
  if (!o.dv) delete o.dv; else { const h = doorHost(st, key), e = CAT.find((q) => q.role === 'draairichting' && /verplaats/i.test(q.desc)); if (e) Object.assign(o, { ck: e.key, code: e.code, desc: e.desc }); if (h) { o.fmat = h.mat; o.lb = !!h.w.lb; o.lbg = !!h.w.lbg; } }
  if (!o.fh && !o.fs && !o.dv) { P.options = P.options.filter((q) => q !== o); save(); select({ d: key }); renderPlan(); return; }
  const bad = [];
  if (o.fh && o.mv === true) for (const it of doorSwitches(st, d, o.fs)) {
    if (P.options.some((q) => q.ref === it.uid)) continue; const pos = doorMovePos(st, o.dv ? { ...fr, c: [fr.c[0] + fr.t[0] * o.dv / 2, fr.c[1] + fr.t[1] * o.dv / 2] } : fr, it); const was = old.find((q) => q.ref === it.uid);
    if (!pos) { bad.push(NAMES[it.kind] || it.kind); continue; } const bwr = bwAt(st, pos.x, pos.y, pos.dx, pos.dy, null);
    P.options.push({ id: was ? was.id : newId(), parent: o.id, auto: 1, ...snapRole('move'), kind: 'move', ref: it.uid, sym: it.kind, bnr: it.bnr || o.bnr, st, room: it.room || o.room, x: pos.x, y: pos.y, dx: pos.dx, dy: pos.dy, h: it.h, hStd: it.h, tbv: '', bw: bwr.bw, bwWhy: bwr.why, wet: /badkamer|keuken$/i.test(it.room || ''), d: today() });
  }
  if (bad.length) toast(`Geen plek in de wand gevonden voor: ${[...new Set(bad)].join(', ')}. Leg die verplaatsing zelf vast.`);
  save(); select({ o: o.id }); renderPlan();
}
// nieuwe plek aan de krukzijde: gespiegeld in het kozijn, dan de dichtstbijzijnde plek op een wand in dezelfde ruimte
// waar de doos helemaal in de wand past (niet in/tegen de deur, niet over een hoek)
function doorMovePos(st, fr, it) {
  const [mx, my] = doorMirror(fr, [it.x, it.y], true, false); const room = spaceAt(st, it.x + it.dx * 300, it.y + it.dy * 300);
  const sgn = Math.sign((mx - fr.c[0]) * fr.t[0] + (my - fr.c[1]) * fr.t[1]) || 1; const hw = BOXW(it.kind) / 2 + 10; let best = null;
  for (let s2 = 0; s2 <= 900 && !best; s2 += 25) for (const back of [0, 1]) {
    const bx = mx + fr.t[0] * sgn * s2 - (back ? it.dx * 150 : 0), by = my + fr.t[1] * sgn * s2 - (back ? it.dy * 150 : 0); const sn = snap(st, bx + it.dx * 30, by + it.dy * 30, 260); if (!sn) continue;
    const sp = spaceAt(st, sn.x + sn.nx * 300, sn.y + sn.ny * 300); if (room && (!sp || sp.name !== room.name || sp.bnr !== room.bnr)) continue;
    const tx = -sn.ny, ty = sn.nx; const ok = [-1, 1].every((k) => [hw, hw + 100].every((r) => { const e = snap(st, sn.x + tx * r * k + sn.nx * 2, sn.y + ty * r * k + sn.ny * 2, 8); return e && e.nx * sn.nx + e.ny * sn.ny > 0.99; })); if (!ok) continue; // niet op een wandkop
    const p = { st, x: Math.round(sn.x), y: Math.round(sn.y), dx: sn.nx, dy: sn.ny, h: it.h, sym: it.kind }; if (doorHit(p)) continue; best = p; break;
  }
  return best;
}
const srcLine = (nm) => nm ? `<p class="src" title="${esc(nm)}"><span>Model</span>${esc(nm)}</p>` : '';
function doorForm(d, o) {
  const st = o ? o.st : UI.storey; const fh = !!(o && o.fh), fs = !!(o && o.fs); const nm = naamKort(d && d.name);
  const sws = d ? doorSwitches(st, d, o && o.fs) : []; const mvN = o ? P.options.filter((q) => q.parent === o.id && q.auto).length : 0; const e = C('draairichting');
  return `<div class="selh"><svg viewBox="0 0 30 22"><path d="M3 20H27M5 20V4M5 4A16 16 0 0 1 21 20" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><div><b>${o ? esc(lbl({ code: optCode(o) })) + esc(optDesc(o)) : 'Deur'}</b><small>${esc(nm || 'deur')}${o ? ' · bnr ' + esc(o.bnr) + (o.room ? ' · ' + esc(o.room) : '') : ''}</small></div></div>${srcLine(d && d.src)}
  ${!e ? '<p class="muted">De optielijst heeft geen regel voor de draairichting van een deur; de wijziging wordt zonder optienummer vastgelegd.</p>' : ''}
  <div class="acts"><button data-door="fh" data-key="${esc(d ? d.key : o.ref)}" aria-pressed="${fh}">Scharnierkant omdraaien (links ↔ rechts)${fh ? ' ✓' : ''}</button><button data-door="fs" data-key="${esc(d ? d.key : o.ref)}" aria-pressed="${fs}">Andere kant op draaien${fs ? ' ✓' : ''}</button></div>
  ${(() => { const m = d && deurRuimte(st, d); if (!m) return ''; const dv = (o && o.dv) || 0, k = esc(d.key), pt = o ? deurPunten(st, d, o) : { inGat: [], achter: [] }, nmn = (l) => l.map((it) => esc((NAMES[it.kind] || it.kind).toLowerCase()) + (it.room ? ` (${esc(it.room)})` : '')).join(', ');
    return `<h4 class="subh">Deur verplaatsen langs de wand</h4><div class="frm"><label>Verschuiving (mm)<input type="number" step="10" min="${-m.l}" max="${m.r}" value="${dv}" data-doordv="${k}"></label></div><div class="acts"><button data-doorschuif="${k}">Nieuwe plek aanwijzen</button>${dv ? `<button data-doorterug="${k}">Terug naar de oude plek</button>` : ''}</div>
    <p class="muted">Ruimte: ${mm(m.l)} mm de ene kant op (min) en ${mm(m.r)} mm de andere kant op. Het oude deurgat wordt dichtgezet met hetzelfde materiaal als de wand.</p>${o && o.dv && o.lb ? `<p class="muted"><b class="danger">${o.lbg ? 'Waarschijnlijk dragend' : 'Dragende wand'}</b>: verplaatsen alleen na akkoord constructeur.</p>` : ''}${pt.inGat.length ? `<p class="danger"><b>Let op:</b> in of vlak naast het nieuwe deurgat zit nog: ${nmn(pt.inGat)}. Verplaats die apart of laat ze vervallen.</p>` : ''}${pt.achter.length ? `<p class="muted">Blijft op de oude plek: ${nmn(pt.achter)}.</p>` : ''}`; })()}
  <label class="chk"><input type="checkbox" data-door="mv" data-key="${esc(d ? d.key : o.ref)}" ${o ? (o.mv === true ? 'checked' : '') : (UI.doorMv === true ? 'checked' : '')}> Ook schakelaar(s) naast de deur verplaatsen naar de krukzijde (aparte optie verplaatsen)</label>
  <p class="muted">${sws.length ? `${sws.length} punt(en) naast deze deur aan de kant waar hij naartoe draait${o && o.fh && o.mv === true ? `; ${mvN} verplaatst als aparte optie verplaatsen` : o && o.fh ? '; die blijven staan. Vink hierboven aan om ze als aparte optie mee te verplaatsen' : ''}.` : 'Geen schakelaar naast deze deur gevonden.'}${o && o.fs ? ' Bij andere kant op draaien blijven de schakelaars aan deze kant; controleer of ze buiten de draaicirkel vallen.' : ''}</p>
  ${o ? `<div class="acts"><button class="danger" data-oact="del" data-id="${o.id}">Optie verwijderen</button></div>` : (() => { const rs = CAT.filter((q) => q.role === 'deurweg'); const k = esc(d ? d.key : '');
    return `<h4 class="subh">Deur verwijderen</h4>${rs.length ? `<div class="acts">${rs.map((e) => `<button data-doorrm="${k}" data-ck="${esc(e.key)}">${esc(lbl(e))}${esc(e.desc)}${e.price ? ' (' + eur(e.price) + ')' : ''}</button>`).join('')}</div>` : `<div class="acts"><button data-newopt="deurweg">+ Optie deur verwijderen aanmaken</button></div>`}`; })()}`;
}

/* ---------- bouwlagen ----------
   Het model met de ruimtes bepaalt de bouwlagen (zonder ruimtes: het model met de meeste wanden). Een bouwlaag die alleen in een
   ander model staat, telt pas mee als er op dat peil ruimtes liggen (of, zonder ruimtes, als er installatiepunten bij horen):
   anders krijgt elk gebouwdeel de peilen van alle andere erbij. */
function bouwlagen(loaded) {
  const kamers = loaded.flatMap((m) => m.data.spaces.filter((s) => !s.gbo)); let hoofd = loaded.filter((m) => m.data.spaces.some((s) => !s.gbo));
  if (!hoofd.length) hoofd = loaded.filter((m) => m.data.walls.length >= 50).sort((a, b) => b.data.walls.length - a.data.walls.length).slice(0, 1);
  if (!hoofd.length) hoofd = loaded;
  const all = []; for (const m of hoofd) for (const s of m.data.storeys) all.push({ ...s, geo: m.data.walls.length > 0 });
  all.sort((a, b) => a.elev - b.elev); const st = [];
  for (const s of all) { const l = st[st.length - 1]; if (l && Math.abs(l.elev - s.elev) < 400) { if (s.geo && !l.geo) { l.name = s.name; l.geo = true; } continue; } st.push({ key: 'S' + Math.round(s.elev), name: s.name, elev: s.elev, geo: s.geo }); }
  const vrij = (z) => !st.some((s) => Math.abs(s.elev - z) < 400), rest = loaded.filter((m) => !hoofd.includes(m)).flatMap((m) => m.data.storeys.map((s) => ({ ...s, n0: m.data.items.filter((i) => i.storey === s.id).length })));
  const extra = (elev, name) => st.push({ key: 'S' + Math.round(elev), name, elev, geo: true, extra: true });
  if (kamers.length) { // peil van de ruimtes zelf: dan blijft de bouwlaag gelijk, welke modellen er ook bij geladen zijn
    const z = kamers.map((s) => s.z0).filter(vrij).sort((a, b) => a - b);
    while (z.length) { const g = z.filter((v) => v - z[0] < 400); z.splice(0, g.length); if (g.length < 2) continue; const e = g[g.length >> 1]; if (!vrij(e)) continue; const q = rest.find((s) => Math.abs(s.elev - e) < 400), onder = st.filter((s) => s.elev < e).sort((a, b) => b.elev - a.elev)[0]; extra(e, q ? q.name : onder ? onder.name : 'Bouwlaag'); }
  } else for (const s of rest.sort((a, b) => a.elev - b.elev)) if (s.n0 && vrij(s.elev)) extra(s.elev, s.name);
  st.sort((a, b) => a.elev - b.elev);
  for (const s of st) if (s.extra && st.some((q) => q !== s && q.name.trim().toLowerCase() === s.name.trim().toLowerCase())) s.name += ` (${s.elev < 0 ? '' : '+'}${Math.round(s.elev)})`;
  for (const s of st) Object.defineProperty(s, 'buren', { value: st.filter((q) => q !== s && Math.abs(q.elev - s.elev) < 1800) });
  return st;
}
// afstand van een plek tot de dichtstbijzijnde ruimte op een bouwlaag (tot 3 m)
function ruimteAfstand(s, x, y) { let m = 3000; for (const q of G.by[s.key].spaces) { if (q.gbo) continue; const b = q.bb; if (x < b[0] - m || x > b[2] + m || y < b[1] - m || y > b[3] + m) continue; if (pip(x, y, q.poly)) return 0; m = Math.min(m, polyDist(x, y, q.poly)); } return m < 3000 ? m : Infinity; }
/* De bouwlaag op een plek en hoogte. Liggen twee bouwlagen minder dan een halve verdieping uit elkaar (split-level, of twee gebouwdelen
   met een eigen peil), dan geldt op één plek maar één van de twee: die met de dichtstbijzijnde ruimte. Zonder ruimte in de buurt
   beslist de bouwlaag die het model zelf opgeeft (eigen). */
function laagGeldt(s, x, y, eigen) { if (!s.buren.length) return true; const a = ruimteAfstand(s, x, y); return !s.buren.some((n) => { const b = ruimteAfstand(n, x, y); return b < a - 1 || (a === Infinity && b === Infinity && n === eigen); }); }
function laagOp(z, x, y, eigen) { let r = null, r0 = null; for (const s of G.storeys) if (s.elev <= z + 150) { r0 = s; if (laagGeldt(s, x, y, eigen)) r = s; } return r || r0 || G.storeys[0]; }
// bouwlaag en hoogte van een installatiepunt
function puntLaag(it) {
  // hoogte: het invoegpunt, behalve als dat ergens anders ligt dan de vorm zelf (bijv. schakelaars die in het model op de vloer
  // of op de laag erboven zijn ingevoegd, met de montagehoogte in de vorm): dan het hart van de vorm
  const zt = it.gz != null && it.gh <= 600 && Math.abs(it.gz - it.z) > 100 ? it.gz : it.z, z = it.ceil ? zt - 700 : zt; // plafondpunten horen bij de verdieping eronder
  const eigen = it.storeyElev == null ? null : G.storeys.filter((s) => Math.abs(s.elev - it.storeyElev) < 400).sort((a, b) => Math.abs(a.elev - it.storeyElev) - Math.abs(b.elev - it.storeyElev))[0] || null; let t = laagOp(z, it.x, -it.y, eigen);
  if (eigen && eigen !== t && eigen.elev <= z + 150 && z - eigen.elev < 4000 && ruimteAfstand(t, it.x, -it.y) === Infinity) t = eigen; // op de gevonden bouwlaag ligt hier niets: het model beslist
  return { t, zt };
}
// ruimte (en dus woning) van een punt. Een beldrukker hangt aan de buitenkant van de voordeurwand: de dichtstbijzijnde woning. Een punt in het
// trapgat van een woning met meer bouwlagen hoort bij die woning: daar ligt op een andere laag een eigen ruimte onder of boven
function puntRuimte(key, it) {
  const sp = spaceAt(key, it.x, it.y); if (sp && (sp.bnr || it.kind !== 'bel')) return sp; const R = G.by[key].spaces.filter((q) => q.bnr && !q.gbo);
  if (it.kind === 'bel') { let d = 1000, w = null; for (const q of R) { const b = q.bb; if (it.x < b[0] - d || it.x > b[2] + d || it.y < b[1] - d || it.y > b[3] + d) continue; const e = polyDist(it.x, it.y, q.poly); if (e < d) { d = e; w = q; } } return w || sp; }
  for (const s of G.storeys) { if (s.key === key) continue; const q = G.by[s.key].spaces.find((x) => x.bnr && !x.gbo && !BUITEN.test(x.name) && it.x >= x.bb[0] && it.x <= x.bb[2] && it.y >= x.bb[1] && it.y <= x.bb[3] && pip(it.x, it.y, x.poly) && R.some((r) => r.bnr === x.bnr)); if (q) return { ...q, name: 'trap' }; }
  return null;
}
// opties uit een eerder opgeslagen project: staat hun punt nu op een andere bouwlaag (of bestaat de bouwlaag niet meer), dan gaan ze mee, op dezelfde plek
function optiesLaag() {
  for (const q of P.options) { const it = q.ref && G.items.get(q.ref), oud = +String(q.st || '').slice(1); if (!q.st || !isFinite(oud)) continue;
    const t = it ? it.st : G.by[q.st] ? q.st : (G.storeys.find((s) => Math.abs(s.elev - oud) < 400) || {}).key; if (!t || t === q.st) continue;
    const dh = oud - G.storeys.find((s) => s.key === t).elev; q.st = t; if (Math.abs(dh) > 5) for (const k of ['h', 'hStd']) if (typeof q[k] === 'number') q[k] = Math.round((q[k] + dh) / 10) * 10; }
}
/* ---------- bouwnummers uit een ander model ----------
   Hebben de ruimtes in het bouwkundig model geen bouwnummer, dan neemt de app het over van genummerde installatiepunten die erin
   liggen (bijv. de ventielen): eerst per contour van een woning, anders per ruimte. De andere ruimtes van de woning volgen via de deuren. */
function bnrVanPunten(loaded) {
  G.bnrBron = null; const R0 = Object.values(G.by).flatMap((L) => L.spaces.filter((s) => !s.gbo)); if (!R0.length || R0.filter((s) => s.bnr).length > R0.length / 10) return; // heeft het bouwkundig model wel nummers, dan is een ruimte zonder nummer een algemene ruimte
  const stem = new Map(), P0 = []; // ruimte of contour → aantal punten per bouwnummer
  for (const m of loaded) { const l = m.data.items.filter((i) => i.bnr0); if (!l.length) continue; const helft = l.length > m.data.items.length / 2;
    for (const it of m.data.items) { if (!it.bnr0 && !helft) continue; const { t } = puntLaag(it); if (!t) continue; const x = it.x, y = -it.y; const hits = G.by[t.key].spaces.filter((s) => !s.bnr && x >= s.bb[0] && x <= s.bb[2] && y >= s.bb[1] && y <= s.bb[3] && pip(x, y, s.poly));
      for (const s of hits) { if (!it.bnr0) { if (!s.gbo) s.zonder = (s.zonder || 0) + 1; continue; } let c = stem.get(s); if (!c) stem.set(s, c = {}); c[it.bnr0] = (c[it.bnr0] || 0) + 1; P0.push({ m, it, s }); } } }
  if (!stem.size) return;
  const kies = (c, min) => { const l = Object.entries(c).sort((a, b) => b[1] - a[1]), n = l.reduce((a, q) => a + q[1], 0); return l[0][1] >= min && l[0][1] >= n * 0.6 ? l[0][0] : ''; };
  for (const [s, c] of stem) if (s.gbo) { s.bnr = kies(c, 2); s.vanPunt = !!s.bnr; }
  for (const [s, c] of stem) if (!s.gbo) { s.bnr = kies(c, 1); s.vanPunt = !!s.bnr; }
  G.bnrBron = { modellen: [...new Set(P0.map((q) => q.m.name))], punten: new Set(P0.map((q) => q.it)).size, P0 };
}
// paren ruimtes met een deur ertussen
function deurParen(L, R, doors = L.doors) {
  const op = (x, y) => R.find((q) => x >= q.bb[0] && x <= q.bb[2] && y >= q.bb[1] && y <= q.bb[3] && pip(x, y, q.poly)), uit = [];
  for (const d of doors) {
    if (d.t !== 'd') continue; const f = doorFrame(L, d); if (!f) continue;
    const [a, b] = [1, -1].map((k) => { for (const m of [150, 300, 450]) { const e = (f.th / 2 + m) * k, q = op(f.c[0] + f.n[0] * e, f.c[1] + f.n[1] * e); if (q) return q; } return null; });
    if (a && b && a !== b) uit.push([a, b]);
  }
  return uit;
}
// langs welke ruimtes ligt de rand van een ruimte, met hooguit max mm ertussen: per ruimte het aantal stukjes van 20 cm
// (800 mm = een gevel, dus balkons; 200 mm = een binnenwand; 60 mm = geen wand, een open verbinding)
function langsRuimtes(x, R, max = 800) {
  const uit = new Map(); for (let i = 0; i < x.poly.length; i++) { const a = x.poly[i], b = x.poly[(i + 1) % x.poly.length], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 200));
    for (let j = 0; j < k; j++) { const px = a[0] + (b[0] - a[0]) * (j + 0.5) / k, py = a[1] + (b[1] - a[1]) * (j + 0.5) / k; let d = max, w = null; for (const q of R) { if (q === x) continue; const c = q.bb; if (px < c[0] - d || px > c[2] + d || py < c[1] - d || py > c[3] + d) continue; const e = polyDist(px, py, q.poly); if (e < d) { d = e; w = q; } } if (w) uit.set(w, (uit.get(w) || 0) + 1); } }
  return uit;
}
/* Ruimtes zonder nummer volgen de woning waar ze met deuren aan vastzitten: als er alleen ruimtes van die ene woning aan grenzen, of
   minstens twee. Een gang of trappenhuis buiten de woning grenst er met één deur aan en verder aan andere algemene ruimtes. */
function bnrVerspreiden(s) {
  const L = G.by[s.key], R = L.spaces.filter((x) => !x.gbo), nb = new Map(); if (!R.some((x) => x.bnr) || R.every((x) => x.bnr)) return;
  for (const [a, b] of deurParen(L, R)) for (const [p, q] of [[a, b], [b, a]]) { if (!nb.has(p)) nb.set(p, new Set()); nb.get(p).add(q); }
  for (let klaar = false; !klaar;) { klaar = true;
    for (const [x, B] of nb) { if (x.bnr || x.zonder) continue; const met = [...B].filter((q) => q.bnr), nrs = new Set(met.map((q) => q.bnr)); if (nrs.size !== 1 || (met.length < 2 && met.length < B.size)) continue; x.bnr = met[0].bnr; x.vanPunt = true; klaar = false; } }
  // een balkon of terras hoort bij de woning waar het tegenaan ligt (gevel ertussen), als dat er maar één is
  const wn = R.filter((q) => q.bnr && !BUITEN.test(q.name)), om = []; for (const x of R) { if (x.bnr || !BUITEN.test(x.name)) continue; const n = {}; let t = 0;
    for (const [q, k] of langsRuimtes(x, wn)) { n[q.bnr] = (n[q.bnr] || 0) + k; t += k; }
    const [b, k] = Object.entries(n).sort((a, c) => c[1] - a[1])[0] || []; if (b && k >= 5 && k >= t * 0.8) om.push([x, b]); }
  for (const [x, b] of om) { x.bnr = b; x.vanPunt = true; }
}
function bnrBronTel() {
  const b = G.bnrBron; const R = Object.entries(G.by).flatMap(([k, L]) => L.spaces.filter((x) => !x.gbo && x.vanPunt).map((x) => ({ k, x }))); b.ruimtes = R.length; b.woningen = new Set(R.map((q) => q.x.bnr)).size;
  delete b.P0;
}

/* ---------- opbouw van de gecombineerde plattegrond ---------- */
function rebuild() {
  BOXC.clear();
  const loaded = M.filter((m) => m.data && m.show);
  const st = bouwlagen(loaded); G.storeys = st; G.by = {};
  for (const s of st) G.by[s.key] = { walls: [], openings: [], doors: [], spaces: [], items: [], edges: [], dalux: [], slabs: [], furn: [], facade: [], kswing: [], trap: [], wpts: [] };
  const atZ = (z) => { let r = null; for (const s of st) if (s.elev <= z + 150) r = s; return r || st[0]; };
  // eerst de ruimtes: die bepalen welke bouwlaag er op een plek geldt (laagOp)
  for (const m of loaded) for (const s of m.data.spaces) { if (s.gbo) continue; const t = atZ(s.z0 + 50); if (!t) continue; const p = flip(s.poly); G.by[t.key].spaces.push({ ...s, ...(s.hl ? { hl: s.hl.map(([h, a, b, c, d]) => [h, a, -b, c, -d]) } : {}), bnrIfc: s.bnr, poly: p, bb: bb(p), src: m.name }); }
  const mid = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const cutKeys = (z0, z1) => st.filter((s) => s.elev + 1000 >= z0 && s.elev + 1000 <= z1).map((s) => s.key);
  for (const m of loaded) {
    const constr = isConstr(m);
    for (const w of m.data.walls) { const p = flip(w.poly); const o = { ...w, poly: p, bb: bb(p), src: m.name, ...(w.lbo && constr ? { constr } : {}) }; for (const k of cutKeys(w.z0, w.z1)) G.by[k].walls.push(o); }
    // vloeren: bij de verdieping waarvan de vloerpas het dichtst bij de bovenkant ligt
    for (const f of m.data.slabs || []) { let best = null, bd = 700; for (const s2 of st) { const d = Math.abs(f.z1 - s2.elev); if (d < bd) { bd = d; best = s2; } } if (!best) continue; const p = flip(f.poly); G.by[best.key].slabs.push({ ...f, poly: p, bb: bb(p), src: m.name }); }
    for (const w of m.data.openings) { const p = flip(w.poly); p.z0 = w.z0; p.z1 = w.z1; for (const k of cutKeys(w.z0, w.z1)) G.by[k].openings.push(p); }
    for (const fa of m.data.facade || []) { const parts = fa.parts.map((q) => ({ ...q, poly: flip(q.poly), mesh: q.mesh ? q.mesh.map((v, i) => (i % 3 === 1 ? -v : v)) : null })).filter((q) => fa.c === 'f' || fa.c === 'h' || minRect2(q.poly).t <= 450); if (!parts.length) continue; const b = bb(parts.flatMap((q) => q.poly)), t = laagOp(fa.z0 + 50, ...mid(b)); if (!t) continue; G.by[t.key].facade.push({ id: fa.id, c: fa.c, name: fa.name, z0: fa.z0, z1: fa.z1, parts, bb: b, src: m.name }); }
    for (const w of m.data.doors || []) { const p = flip(w.poly); const nm = w.name || ''; const ac = DOORACC(nm);
      if (ac) { if (ac === 'skip') continue; const b = bb(p), t = laagOp(w.z0, ...mid(b)); if (!t) continue; const o = { poly: p, bb: b, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, z0: w.z0, z1: w.z1, name: nm, t: w.t, op: ac === 'op' ? parseOp(nm) : null }; (G.by[t.key][ac === 'op' ? 'ops' : ac] ||= []).push(o); continue; }
      const b0 = bb(p); const o = { id: w.id, poly: p, z0: w.z0, z1: w.z1, t: w.t, name: nm, src: m.name, rep: w.rep, R: w.R, org: w.org, op: parseOp(nm), ...(w.kiep ? { kiep: { H: flip([w.kiep.H])[0], t: flip([w.kiep.t])[0], n: flip([w.kiep.n])[0], r: w.kiep.r } } : {}), ...(w.koz ? { koz: w.koz.map(([x, y]) => [x, -y]) } : {}), key: (nm.match(/:(\d+)$/) || [])[1] ? 'D' + nm.match(/:(\d+)$/)[1] : 'D' + Math.round((b0[0] + b0[2]) / 2) + '_' + Math.round((b0[1] + b0[3]) / 2) }; for (const k of cutKeys(w.z0, w.z1)) G.by[k].doors.push(o); }
    // draairichting in gevelkozijnen: het plattegrondsymbool uit het model (blad en draaicirkel), bij de bouwlaag van het kozijn
    for (const k of m.data.swings || []) { const lines = k.lines.map(flip), t = lines.length && laagOp(k.z, ...mid(bb(lines.flat()))); if (t) G.by[t.key].kswing.push({ ...k, lines }); }
    for (const tr of m.data.trap || []) { const q = { ...tr, src: m.name, t: tr.t.map((e) => ({ ...e, c: [e.c[0], -e.c[1]], r: e.r.map((l) => [l[0], -l[1], l[2], -l[3]]) })) }, t = laagOp(tr.z0 + 50, ...mid(bb(q.t.map((e) => e.c)))); if (t) G.by[t.key].trap.push(q); }
    for (const fu of m.data.furn || []) { const p = flip(fu.poly), t = laagOp(fu.z0 + 50, ...mid(bb(p))); if (!t) continue; G.by[t.key].furn.push({ ...fu, poly: p, bb: bb(p), parts: fu.parts ? fu.parts.map((q) => ({ ...q, poly: flip(q.poly) })) : null }); }
    // contour van een woning (GBO): bij de bouwlaag waar de ruimtes erbinnen op liggen
    for (const s of m.data.spaces) { if (!s.gbo) continue; let t = atZ(s.z0 + 50); if (!t) continue; const p = flip(s.poly);
      if (t.buren.length) { const n = (l) => G.by[l.key].spaces.filter((q) => !q.gbo && pip(...puntIn(q.poly), p)).length; for (const l of t.buren) if (n(l) > n(t)) t = l; }
      const z = Math.abs(s.z0 - t.elev) < 400 ? {} : { z0: t.elev, z1: Math.max(t.elev + 2000, ...G.by[t.key].spaces.filter((q) => !q.gbo && pip(...puntIn(q.poly), p)).map((q) => q.z1 || 0)) };
      G.by[t.key].spaces.push({ ...s, ...z, poly: p, bb: bb(p), src: m.name }); }
    for (const d of m.data.dalux) { const t = laagOp(d.z, d.x, -d.y); if (t) G.by[t.key].dalux.push({ ...d, y: -d.y }); }
  }
  bnrVanPunten(M.filter((m) => m.data)); // ook als dat model zelf niet getoond wordt
  // bouwnummer controleren tegen GBO-contouren (gebruiksoppervlak per woning)
  G.conflicts = [];
  for (const s of st) {
    const sps = G.by[s.key].spaces;
    // een contour zonder nummer krijgt dat van de ruimtes erbinnen, als die het eens zijn
    for (const g of sps) { if (!g.gbo || g.bnr) continue; const n = new Set(sps.filter((x) => !x.gbo && x.bnr && pip(...puntIn(x.poly), g.poly)).map((x) => x.bnr)); if (n.size === 1) g.bnr = [...n][0]; }
    const gbos = sps.filter((x) => x.gbo && x.bnr);
    if (!gbos.length) continue;
    // zijn alle ruimtenummers binnen een contour het eens (5.04.01, 5.04.02...), dan is het nummer van de contour fout en volgt die de ruimtes
    for (const g of gbos) { const nrs = sps.filter((x) => !x.gbo && x.bnr && pip(...puntIn(x.poly), g.poly)); if (nrs.length > 2 && nrs.every((x) => x.uitRnr && x.bnr === nrs[0].bnr)) g.bnr = nrs[0].bnr; }
    for (const x of sps) {
      if (x.gbo) continue;
      const g = gbos.find((q) => pip(...puntIn(x.poly), q.poly)); if (!g) continue;
      if (x.bnr !== g.bnr) { if (g.vanPunt) x.vanPunt = true; if (x.bnr && !x.vanPunt) G.conflicts.push({ st: s.name, key: s.key, room: x.name, nr: x.nr || '', guid: x.guid || '', prop: x.bnr, gbo: g.bnr, bron: 'GBO-contour' }); x.bnrProp = x.bnr; x.bnr = g.bnr; }
    }
  }
  // wandvlakken met normaal naar buiten, alleen vrijliggende zijden
  for (const s of st) {
    const L = G.by[s.key]; const walls = L.walls;
    // staat er niet bij of een wand dragend is, dan geldt een betonwand of een wand uit het constructiemodel als dragend (lbg = aangenomen)
    for (const w of walls) { w.mat = matOf(w.name); if (w.lbo && !w.lb && w.t === 'w' && (w.constr || w.mat === 'beton')) w.lb = w.lbg = true; }
    const hist = new Array(90).fill(0);
    // ruimtelijk raster van de wanden, zodat de dekkingscontrole snel blijft
    const GC = 2000, grid = new Map(); const gk = (i, j) => i * 100003 + j;
    for (const w of walls) { const q = w.bb; for (let i = Math.floor(q[0] / GC); i <= Math.floor(q[2] / GC); i++) for (let j = Math.floor(q[1] / GC); j <= Math.floor(q[3] / GC); j++) { const k2 = gk(i, j); let l = grid.get(k2); if (!l) grid.set(k2, l = []); l.push(w); } }
    const coveredAt = (w, x, y) => { const l = grid.get(gk(Math.floor(x / GC), Math.floor(y / GC))); if (!l) return false; for (const o of l) { if (o === w) continue; const q = o.bb; if (x < q[0] || x > q[2] || y < q[1] || y > q[3]) continue; if (pip(x, y, o.poly)) return true; } return false; };
    for (const w of walls) {
      const p = w.poly;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length]; const dx = b[0] - a[0], dy = b[1] - a[1]; const len = Math.hypot(dx, dy); if (len < 40) continue;
        let nx = dy / len, ny = -dx / len; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        if (pip(mx + nx * 3, my + ny * 3, p)) { nx = -nx; ny = -ny; }
        // de zijde in stukken controleren: alleen de stukken waar geen andere wand tegenaan ligt worden wandvlak
        // (eerder telde alleen het midden, waardoor een lange gevel verdween als daar een tussenwand aansloot)
        const n = Math.max(1, Math.min(300, Math.round(len / 50))); let run = null;
        const flush = (t1) => { if (run != null && (t1 - run) * len >= 40) L.edges.push({ x1: a[0] + dx * run, y1: a[1] + dy * run, x2: a[0] + dx * t1, y2: a[1] + dy * t1, nx, ny, w }); run = null; };
        for (let k = 0; k <= n; k++) { const t = k / n, tc = (k + 0.5) / n; if (k === n) { flush(1); break; }
          const cov = coveredAt(w, a[0] + dx * tc + nx * 15, a[1] + dy * tc + ny * 15); if (cov) flush(t); else if (run == null) run = t; }
        hist[((Math.round(Math.atan2(dy, dx) * 180 / Math.PI) % 90) + 90) % 90] += len;
      }
    }
    L.ang = hist.indexOf(Math.max(...hist)) * Math.PI / 180;
  }
  for (const s of st) bnrViaDeuren(s);
  bnrAlgemeen();
  if (G.bnrBron) { for (const s of st) bnrVerspreiden(s); bnrBronTel(); }
  bnrVertaal(); applyRooms(false);
  // elektrapunten
  G.items = new Map(); const los = losseDelen(loaded);
  for (const m of loaded) {
    if (!m.items) continue;
    for (const it of m.data.items.flatMap(los)) {
      const { t, zt } = puntLaag(it); if (!t) continue;
      if (it.mv && (zt - t.elev < 1500 || (it.storeyElev != null && zt - it.storeyElev > 100 && zt - it.storeyElev < 1500))) continue; // geen ventiel in het plafond, maar een aansluiting op de unit of een gevelrooster vlak boven de vloer
      const o = { ...it, uid: it.guid, y: -it.y, st: t.key, h: Math.round((zt - t.elev) / 10) * 10, model: m.name };
      // opties uit een eerder opgeslagen project die de oude hoogte (van het invoegpunt) hadden overgenomen: gelijk trekken
      if (zt !== it.z) { const t0 = laagOp(it.ceil ? it.z - 700 : it.z, it.x, -it.y); const h0 = t0 ? Math.round((it.z - t0.elev) / 10) * 10 : null; if (t0 === t && h0 !== o.h) for (const q of P.options) if (q.ref === o.uid && q.h === h0) { q.h = o.h; if (q.hStd === h0) q.hStd = o.h; } }
      if (it.delen) optiesNaarMidden(o, t);
      if (it.ceil) { o.dx = 0; o.dy = -1; const sp = puntRuimte(t.key, o); o.bnr = sp ? sp.bnr : ''; o.room = sp ? sp.name : ''; G.items.set(o.uid, o); G.by[t.key].items.push(o); continue; }
      let sn = snap(t.key, o.x, o.y, 300, { model: true }); const kant = it.lz && Math.hypot(it.lz[0], it.lz[1]) > 0.7 ? [it.lz[0], -it.lz[1]] : null;
      if (sn && kant && Math.abs(sn.nx * kant[0] + sn.ny * kant[1]) < 0.5) sn = snap(t.key, o.x, o.y, 300, { model: true, n: kant }); // vlak bij een hoek: niet de wand die haaks op het element zelf staat
      if (sn && sn.d < 300) { o.dx = sn.nx; o.dy = sn.ny; o.wall = sn.w; if (o.bw && sn.w) sn.w.bwItem = true; }
      else if (kant) [o.dx, o.dy] = kant;
      else { o.dx = 0; o.dy = -1; }
      const sp = puntRuimte(t.key, o); o.bnr = sp ? sp.bnr : ''; o.room = sp ? sp.name : '';
      G.items.set(o.uid, o); G.by[t.key].items.push(o);
    }
  }
  waterPunten(loaded);
  optiesLaag(); optiesMee();
  // bouwnummers
  const set = new Set(); G.huis = {};
  for (const s of st) { for (const sp of G.by[s.key].spaces) if (sp.bnr) set.add(sp.bnr); for (const d of G.by[s.key].dalux) { set.add(d.bnr); if (d.huisnr) G.huis[d.bnr] = d.huisnr; } }
  for (const o of P.options) if (o.bnr) set.add(o.bnr);
  G.bnrs = [...set].sort((a, b) => (parseFloat(a) - parseFloat(b)) || a.localeCompare(b));
  if (!UI.storey || !G.by[UI.storey]) { const withGeo = st.filter((s) => G.by[s.key].walls.length); UI.storey = (withGeo[1] || withGeo[0] || st[0] || {}).key || null; }
  renderSide(); fitView(); renderPlan();
}
/* Een dubbele wcd of data-aansluiting die in het model uit losse elementen bestaat, is één punt (it.delen, zie eenProduct in de lezer).
   Staat er in een eerder opgeslagen project al een optie op een los onderdeel, dan geldt die voor het hele punt als het onderdeel op dezelfde plek zit (de jack
   van een data-aansluiting). Zit het ernaast (één wcd van de twee), dan blijven het daar losse punten: anders raakt die optie zijn punt kwijt. */
function losseDelen(loaded) {
  const refs = new Map(P.options.filter((q) => q.ref).map((q) => [q.ref, q]));
  for (const q of P.options) if (q.bijRef && !refs.has(q.bijRef)) refs.set(q.bijRef, q);
  if (refs.size) for (const m of loaded) for (const it of m.data.items) { if (!it.delen || refs.has(it.guid)) continue; const l = it.delen.slice(1).filter((d) => refs.has(d.guid)); if (l.length !== 1 || Math.hypot(l[0].x - it.x, l[0].y - it.y) > 5) continue;
    const q = refs.get(l[0].guid); for (const w of P.options) for (const k of ['ref', 'bijRef']) if (w[k] === l[0].guid) w[k] = it.guid; refs.delete(l[0].guid); refs.set(it.guid, q); }
  return (it) => (it.delen && it.delen.some((d, i) => i && refs.has(d.guid)) ? it.delen : [it]);
}
// opties uit een eerder project die op het raam zelf staan: van het invoegpunt van het raam naar het midden van de wcd's
function optiesNaarMidden(o, t) {
  const d = o.delen[0], h0 = Math.round((puntLaag(d).zt - t.elev) / 10) * 10; for (const q of P.options) { if (q.ref !== o.uid || q.hStd !== h0) continue; // hStd = de hoogte in het model toen de optie werd vastgelegd
    if (Math.abs(q.x - d.x) < 2 && Math.abs(q.y + d.y) < 2) { q.x = o.x; q.y = o.y; } if (q.h === h0) q.h = o.h; q.hStd = o.h; }
}
// water- en afvoeraansluitingen uit een W-model, op de wand waar ze bij horen (alleen voor de keukentekening). Van een standleiding telt het hoogste punt
function waterPunten(loaded) {
  for (const m of loaded) for (const w of m.data.wpts || []) {
    const x = w.x, y = -w.y, t = laagOp(w.z, x, y); if (!t) continue; const h = Math.round((w.z - t.elev) / 10) * 10; if (h < 50 || h > 1500) continue; const L = G.by[t.key], sn = snap(t.key, x, y, 250, { model: true }); if (!sn || sn.d > 250) continue;
    let dx = sn.nx, dy = sn.ny; if (w.hx && L.walls.some((q) => pip(x, y, q.poly))) { const c = w.hx[0] * dx - w.hx[1] * dy; if (c < -0.9) { dx = -dx; dy = -dy; } } // midden in een dunne wand: de kant waar de muurplaat naartoe wijst
    const al = L.wpts.find((q) => q.kind === w.kind && Math.hypot(q.x - x, q.y - y) < 60 && q.dx * dx + q.dy * dy > 0.5); if (al) { if (h > al.h) al.h = h; continue; }
    L.wpts.push({ kind: w.kind, uid: w.guid, name: w.name, d: w.d, x, y, dx, dy, h }); }
}
/* ---------- bouwnummer van een ruimte controleren via de deuren ----------
   Ruimtes die met deuren aan elkaar zitten, horen bij dezelfde woning. Staat er in zo'n groep een enkele ruimte met het bouwnummer
   van een woning die ergens anders op de bouwlaag ligt, dan is dat een fout in het model (vaak na het kopiëren of spiegelen van een
   groep). De app volgt dan de deuren en meldt het. Alleen op bouwlagen zonder GBO-contouren: die gaan voor. */
function bnrViaDeuren(s) {
  const L = G.by[s.key]; const R = L.spaces.filter((x) => x.bnr); if (!R.length || L.spaces.some((x) => x.gbo && x.bnr)) return;
  const boven = new Map(R.map((x) => [x, x])); const kop = (x) => { while (boven.get(x) !== x) x = boven.get(x); return x; };
  for (const [a, b] of deurParen(L, R)) boven.set(kop(a), kop(b));
  const groep = new Map(); for (const x of R) { const k = kop(x); if (!groep.has(k)) groep.set(k, []); groep.get(k).push(x); }
  for (const g of groep.values()) {
    const n = {}; for (const x of g) n[x.bnr] = (n[x.bnr] || 0) + 1; const [hoofd, hn] = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    if (hn === g.length || hn < 3 || hn < g.length * 0.6) continue;
    for (const [b, k] of Object.entries(n)) {
      if (b === hoofd || k > 2 || k > g.length / 3) continue;
      if (R.filter((x) => x.bnr === b && !g.includes(x)).length < 3) continue; // de eigen woning van dit bouwnummer moet elders liggen
      for (const x of g) if (x.bnr === b) { if (!x.vanPunt) G.conflicts.push({ st: s.name, key: s.key, room: x.name, nr: x.nr || '', guid: x.guid || '', prop: b, gbo: hoofd, bron: 'deuren' }); x.bnrProp = b; x.bnr = hoofd; }
    }
  }
}
/* Algemene ruimtes met het bouwnummer van een woning (bijv. de centrale entree met de kasten eraan): de woning zelf ligt op een andere
   bouwlaag, hier heeft hij geen enkel woonvertrek en de entree zit met een deur vast aan andere algemene ruimtes. De eigen entree van
   een bovenwoning heeft zo'n deur niet. */
function bnrAlgemeen() {
  for (const s of G.storeys) { const L = G.by[s.key], R = L.spaces.filter((x) => !x.gbo); let paren = null;
    for (const b of new Set(R.map((x) => x.bnr))) {
      const g = R.filter((x) => x.bnr === b); if (!b || g.some((x) => x.vanPunt || /woon|keuken|slaap|bad|toilet|w\.?c\.?|\bhal\b|gang|overloop|wasr|berging|techn|\bkast\b/i.test(x.name))) continue;
      const alg = g.filter((x) => /entree|lifthal|trappenhuis|corridor|galerij|fietsen|hydrofoor|verkeersruimte|centrale hal/i.test(x.name)); if (!alg.length) continue;
      if (!G.storeys.some((q) => q !== s && G.by[q.key].spaces.filter((y) => !y.gbo && y.bnr === b).length >= 3)) continue;
      paren = paren || deurParen(L, R); if (!paren.some(([x, y]) => (alg.includes(x) && !y.bnr) || (alg.includes(y) && !x.bnr))) continue;
      for (const x of g) { G.conflicts.push({ st: s.name, key: s.key, room: x.name, nr: x.nr || '', guid: x.guid || '', prop: b, gbo: 'geen', bron: 'algemene ruimte' }); x.bnrProp = b; x.bnr = ''; }
    } }
}
// opties die waren vastgelegd in een ruimte waarvan het bouwnummer is verbeterd, gaan mee naar de juiste woning (met hun kinderen)
function optiesMee() {
  const om = [];
  for (const o of P.options) {
    const L = G.by[o.st]; if (!L || !o.bnr || (o.parent && optById(o.parent))) continue; const [x, y] = anchor(o) || []; if (!isFinite(x) || !isFinite(y)) continue;
    const vrij = (q) => !q.gbo; let bij = o.dx || o.dy ? L.spaces.filter((q) => vrij(q) && pip(x + o.dx * 100, y + o.dy * 100, q.poly)) : [];
    if (!bij.length) bij = L.spaces.filter((q) => vrij(q) && (pip(x, y, q.poly) || polyDist(x, y, q.poly) < 300));
    if (bij.some((q) => q.bnr === o.bnr)) continue; const q = bij.find((r) => r.bnrProp === o.bnr && r.bnr); if (q) om.push([o, q.bnr, o.bnr]);
  }
  for (const [o, naar, van] of om) for (const q of [o, ...descendants(o.id).map(optById)]) { if (!q || q.bnr !== van) continue; q.bnr = naar; const e = q.ck && entry(q.ck); if (e && e.codes && P.options.some((r) => r !== q && r.bnr === naar && r.ck === q.ck && r.code === q.code)) q.code = nextCode(e, naar, q.id) || q.code; }
  if (G.meeVan !== P) { G.meeVan = P; G.mee = []; }
  if (!om.length) return; DIRTY = true; const t = om.map(([o, naar, van]) => `${optLabel(o)} (${van} → ${naar})`);
  G.mee.push(...t); setTimeout(() => toast(`${om.length === 1 ? '1 optie hoort' : om.length + ' opties horen'} bij een andere woning en ${om.length === 1 ? 'is' : 'zijn'} omgezet: ${t.slice(0, 3).join(', ')}${t.length > 3 ? ' …' : ''}`), 4200);
}
/* ---------- ruimtes aanwijzen (als het model geen of onvolledige ruimtes heeft) ---------- */
function applyRooms(full) {
  BOXC.clear();
  for (const s of G.storeys) { const L = G.by[s.key]; L.spaces = L.ifcSpaces ||= L.spaces.filter((x) => !x.manual); }
  // P.ruimteNr: bouwnummer (en eventueel naam) die in de app aan een ruimte uit het model is gegeven, op GlobalId
  for (const s of G.storeys) for (const x of G.by[s.key].spaces) {
    if (x.b0 === undefined) { x.b0 = x.bnr || ''; x.n0 = x.name; } const q = (x.guid && (P.ruimteNr || {})[x.guid]) || null, b = q ? q.b : x.b0;
    if (b !== (x.bnr || '')) { x.bnrProp = x.bnr; x.bnr = b; } x.name = q && q.n ? q.n : x.n0; x.hand = !!q; }
  // een aangewezen ruimte vervangt de ruimte uit het model die eronder ligt: anders hoort die plek bij twee woningen
  const vervangt = (r, x) => { const b = x.bb; let n = 0, k = 0; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const px = b[0] + (b[2] - b[0]) * (i + 0.5) / 8, py = b[1] + (b[3] - b[1]) * (j + 0.5) / 8; if (!pip(px, py, x.poly)) continue; n++; if (pip(px, py, r.poly)) k++; } return n > 0 && k / n > 0.7; };
  for (const r of P.rooms || []) { const L = G.by[r.st]; if (!L) continue; const weg = L.spaces.filter((x) => !x.manual && !x.gbo && vervangt(r, x)); const was = weg.find((x) => x.bnr && x.bnr !== r.bnr); // opties op die plek gaan mee
    L.spaces = [{ ...r, manual: true, gbo: false, bb: bb(r.poly), bnrProp: was ? was.bnr : '' }, ...L.spaces.filter((x) => !weg.includes(x))]; }
  if (!full) return;
  optiesMee();
  for (const it of G.items.values()) { const sp = puntRuimte(it.st, it); it.bnr = sp ? sp.bnr : ''; it.room = sp ? sp.name : ''; }
  const set = new Set(G.bnrs.filter((b) => P.options.some((o) => o.bnr === b) || Object.values(G.by).some((L) => L.spaces.some((x) => x.bnr === b) || L.dalux.some((d) => d.bnr === b))));
  for (const s of G.storeys) for (const sp of G.by[s.key].spaces) if (sp.bnr) set.add(sp.bnr);
  G.bnrs = [...set].sort((a, b) => (parseFloat(a) - parseFloat(b)) || a.localeCompare(b));
}
/* ---------- welke ruimtes vormen samen een woning ----------
   Per bouwlaag één keer bepaald: verbindingen (deur, doorgang zonder deur, of geen wand ertussen) en welke ruimtes hooguit een binnenwand schelen. */
const VERB = new WeakMap(), ALG = /lift|trappenhuis|corridor|galerij|fietsen|hydrofoor|verkeersruimte|centrale hal|entree|schacht/i, WOONV = /woon|keuken|slaap|bad|toilet|douche|\bw\.?\s?c\b/i;
function verbindingen(L) {
  if (VERB.has(L)) return VERB.get(L); const R = (L.ifcSpaces || L.spaces).filter((q) => !q.gbo && !q.manual), deur = new Map(R.map((q) => [q, new Set()])), leg = (a, b) => { deur.get(a).add(b); deur.get(b).add(a); };
  for (const [a, b] of deurParen(L, R)) leg(a, b); for (const [a, b] of deurParen(L, R, L.openings.map((poly) => ({ t: 'd', poly })))) leg(a, b);
  for (const q of R) for (const [w, k] of langsRuimtes(q, R, 60)) if (k >= 4) leg(q, w);
  const v = { deur, dun: new Map(R.map((q) => [q, langsRuimtes(q, R, 200)])) }; VERB.set(L, v); return v;
}
// de ruimtes zonder nummer op een bouwlaag, verdeeld in woningen (zonder contouren)
function woningDelen(L) {
  const { deur, dun } = verbindingen(L), vrij = [...deur.keys()].filter((q) => !q.bnr && !ALG.test(q.name) && !BUITEN.test(q.name)), over = new Set(vrij), delen = [], woonk = (l) => l.filter((q) => /woonk/i.test(q.name)).length;
  for (const s of [...vrij].sort((a, b) => WOONV.test(b.name) - WOONV.test(a.name))) { // vertrekken eerst: een gang waar alleen voordeuren op uitkomen, blijft dan apart
    if (!over.has(s)) continue; const g = [s]; over.delete(s);
    for (let i = 0; i < g.length; i++) for (const q of deur.get(g[i])) { if (!over.has(q)) continue; if (!WOONV.test(q.name) && ![...deur.get(q)].some((w) => WOONV.test(w.name)) && ![...deur.get(q)].every((w) => g.includes(w) || ALG.test(w.name))) continue; over.delete(q); g.push(q); }
    const berg = g.filter((q) => /^berging$/i.test(q.name.trim())); if (berg.length > 2) { delen.push(g.filter((q) => !berg.includes(q)), berg); continue; } // een rij bergingen is van het gebouw, niet van één woning
    delen.push(g); }
  // een groep zonder woonkamer (slaapvleugel, wc, meterkast) hoort bij de woning waar hij alleen door binnenwanden van gescheiden is; een rij bergingen niet
  const kern = delen.some(woonk) ? (g) => woonk(g) > 0 : (g) => g.length > 2; const rij = (q) => /^berging$/i.test(q.name.trim()) && [...dun.get(q).keys()].some((w) => /^berging$/i.test(w.name.trim())), losse = delen.filter((g) => !kern(g) && (g.length === 1 ? !rij(g[0]) : g.some((q) => WOONV.test(q.name))));
  for (let door = true; door;) { door = false; for (const g of losse) { if (!g.length) continue; const n = new Map(); let t = 0;
    for (const q of g) for (const [w, k] of dun.get(q)) { const d = delen.find((l) => kern(l) && l.includes(w)); if (d) { t += k; n.set(d, (n.get(d) || 0) + k); } }
    const [d, k] = [...n].sort((a, b) => b[1] - a[1])[0] || []; if (d && k >= 3 && k >= t * 0.9) { d.push(...g.splice(0)); door = true; } } }
  return delen.filter((g) => g.length);
}
/* Alle ruimtes van de woning op een plek. Heeft de ruimte al een nummer: alles met dat nummer. Anders wat binnen dezelfde contour (GBO)
   ligt, en zonder contour het deel van woningDelen. De balkons die alleen aan deze woning liggen, horen erbij. */
function woningRuimtes(key, x, y) {
  const L = G.by[key], R = L.spaces.filter((q) => !q.gbo), klik = R.find((q) => pip(x, y, q.poly)); if (!klik) return [];
  if (klik.bnr) return Object.values(G.by).flatMap((l) => l.spaces.filter((q) => q.bnr === klik.bnr)); if (klik.manual || ALG.test(klik.name)) return [klik];
  const { deur } = verbindingen(L), buiten = (q) => BUITEN.test(q.name), binnen = R.filter((q) => !buiten(q) && !q.manual);
  // de ruimtes binnen waar een balkon bij hoort: via de deur, anders waar het langs ligt
  const kern = (q) => { const D = [...(deur.get(q) || [])].filter((w) => !buiten(w)); return D.length ? new Map(D.map((w) => [w, 9])) : langsRuimtes(q, binnen); };
  const start = buiten(klik) ? ([...kern(klik)].sort((a, b) => b[1] - a[1])[0] || [])[0] : klik; if (!start || start.bnr) return [klik];
  const woonk = (l) => l.filter((q) => /woonk/i.test(q.name)).length, C = L.spaces.filter((q) => q.gbo && !q.bnr), in1 = (c) => binnen.filter((q) => !q.bnr && pip(...puntIn(q.poly), c.poly)), cs = C.filter((c) => pip(...puntIn(start.poly), c.poly)).slice(0, 1); let g;
  if (cs.length) { g = in1(cs[0]); // een woning kan uit meer contouren bestaan: die zitten met een deur aan elkaar
    for (let door = true; door;) { door = false; for (const c of C) { if (cs.includes(c)) continue; const r = in1(c); if (r.length && woonk(g) + woonk(r) < 2 && r.some((q) => [...deur.get(q) || []].some((w) => g.includes(w)))) { cs.push(c); g.push(...r.filter((q) => !g.includes(q))); door = true; } } } }
  else g = (woningDelen(L).find((d) => d.includes(start)) || [start]).slice();
  if (!g.includes(start)) g.push(start); if (g.length < 3) return g.includes(klik) ? [...cs, ...g] : [klik]; if (!cs.length && woonk(g) > 1) return [klik];
  for (const q of R) if (buiten(q) && !q.bnr && !q.manual) { let n = 0, t = 0; for (const [w, k] of kern(q)) { t += k; if (g.includes(w)) n += k; } if (n >= 5 && n >= t * 0.8) g.push(q); }
  return g.includes(klik) ? [...cs, ...g] : [klik];
}
// hoeveel woningen hebben nog geen nummer; de verdeling in woningen wordt één keer per geladen model bepaald (een woning met twee woonkamers telt één keer)
const NOG = new WeakMap();
const isWoonk = (q) => /^woonk/i.test(q.name);
function woningenZonder() {
  if (!NOG.has(G.by)) { const gezien = new Set(), l = []; for (const s of G.storeys) for (const x of G.by[s.key].spaces) { if (x.gbo || gezien.has(x) || !isWoonk(x)) continue; const g = [x, ...woningRuimtes(s.key, ...puntIn(x.poly))].filter(isWoonk); for (const q of g) gezien.add(q); l.push(g); } NOG.set(G.by, l); }
  return NOG.get(G.by).filter((g) => g.some((q) => !q.bnr)).length;
}
// 0.02 → 0.03, C103 → C104: het eerstvolgende nummer dat nog niet bestaat
function volgendNr(b) { const m = String(b).match(/^(.*?)(\d+)(\D*)$/); if (!m) return ''; for (let n = +m[2] + 1; n < +m[2] + 200; n++) { const v = m[1] + String(n).padStart(m[2].length, '0') + m[3]; if (!(G.bnrs || []).includes(v)) return v; } return ''; }
const hasIfcSpaces = () => Object.values(G.by).some((L) => (L.ifcSpaces || L.spaces).some((x) => !x.manual));
function rdp(pts, eps) {
  if (pts.length < 4) return pts;
  const d = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / L; };
  const rec = (a, b) => { let mi = -1, md = 0; for (let i = a + 1; i < b; i++) { const v = d(pts[i], pts[a], pts[b]); if (v > md) { md = v; mi = i; } } return md > eps ? rec(a, mi).slice(0, -1).concat(rec(mi, b)) : [pts[a], pts[b]]; };
  let far = 0, fd = 0; for (let i = 1; i < pts.length; i++) { const v = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (v > fd) { fd = v; far = i; } }
  const ring = pts.concat([pts[0]]); const A = rec(0, far); const B = (() => { const sub = ring.slice(far); const save = pts; pts = sub; const r = rec(0, sub.length - 1); pts = save; return r; })();
  return A.slice(0, -1).concat(B.slice(0, -1));
}
function traceMask(f, N) {
  const F = (i, j) => i >= 0 && j >= 0 && i < N && j < N && f[j * N + i]; const K = (i, j) => j * (N + 1) + i; const nxt = new Map();
  const add = (a, b) => { const l = nxt.get(a); if (l) l.push(b); else nxt.set(a, [b]); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (f[j * N + i]) {
    if (!F(i, j - 1)) add(K(i, j), K(i + 1, j)); if (!F(i + 1, j)) add(K(i + 1, j), K(i + 1, j + 1));
    if (!F(i, j + 1)) add(K(i + 1, j + 1), K(i, j + 1)); if (!F(i - 1, j)) add(K(i, j + 1), K(i, j));
  }
  let best = [];
  for (const [st, l] of nxt) while (l.length) { const loop = [st]; let b = l.pop(), g = 0; while (b !== undefined && b !== st && g++ < 4e6) { loop.push(b); const l2 = nxt.get(b); b = l2 && l2.length ? l2.pop() : undefined; } if (loop.length > best.length) best = loop; }
  return best.map((k) => [k % (N + 1), Math.floor(k / (N + 1))]);
}
// opening van een deur = omhullende van de wandkoppen die binnen de deurvorm liggen
const DOORGAP = new WeakMap();
function cvxHull(P) { const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p; const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1)); }
function doorGap(L, d) {
  if (DOORGAP.has(d)) return DOORGAP.get(d);
  const db = bb(d.poly); const pts = [];
  for (const w of L.walls) { if (w.bb[2] < db[0] - 100 || w.bb[0] > db[2] + 100 || w.bb[3] < db[1] - 100 || w.bb[1] > db[3] + 100) continue;
    for (const v of w.poly) if (pip(v[0], v[1], d.poly) || polyDist(v[0], v[1], d.poly) < 80) pts.push(v); }
  let res = null;
  if (pts.length >= 3) { const h = cvxHull(pts); const A = polyArea(h); if (A > 1e4 && A < 2.5e6) res = h; }
  if (!res && pts.length >= 2) { let a = pts[0], b = pts[1], m = 0; for (const p of pts) for (const q of pts) { const l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (l > m) { m = l; a = p; b = q; } }
    if (m > 300 && m < 2000) { const nx = -(b[1] - a[1]) / m * 40, ny = (b[0] - a[0]) / m * 40; res = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]; } }
  DOORGAP.set(d, res); return res;
}
const DOORBAR = new WeakMap();
function doorBar(L, d) {
  if (DOORBAR.has(d)) return DOORBAR.get(d);
  const db = bb(d.poly); const cx = (db[0] + db[2]) / 2, cy = (db[1] + db[3]) / 2; let res = null;
  const near = L.walls.filter((w) => !(w.bb[2] < db[0] - 300 || w.bb[0] > db[2] + 300 || w.bb[3] < db[1] - 300 || w.bb[1] > db[3] + 300));
  // de wand waar de deur in zit: de wand met een lange zijde die het dichtst bij de deur ligt
  let best = null, bw = null, bs = Infinity; for (const w of near) for (let i = 0; i < w.poly.length; i++) { const a = w.poly[i], b = w.poly[(i + 1) % w.poly.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 300) continue; const dd = segDist(cx, cy, a[0], a[1], b[0], b[1])[0]; const sc = dd - Math.min(l, 2000) * 0.1; if (dd < 1200 && sc < bs) { bs = sc; best = [a, b]; bw = w; } }
  if (best) {
    const th = Math.atan2(best[1][1] - best[0][1], best[1][0] - best[0][0]); const ux = Math.cos(th), uy = Math.sin(th), nx = -uy, ny = ux;
    const pu = d.poly.map(([x, y]) => x * ux + y * uy), pn = d.poly.map(([x, y]) => x * nx + y * ny); const u0 = Math.min(...pu), u1 = Math.max(...pu); const nc = (Math.min(...pn) + Math.max(...pn)) / 2;
    const ns = []; for (const [x, y] of bw.poly) ns.push(x * nx + y * ny);
    // alleen evenwijdige wanden in het verlengde (andere kant van de deuropening) mogen de strook verbreden
    for (const w of near) { if (w === bw) continue; const wn = w.poly.map(([x, y]) => x * nx + y * ny), wu = w.poly.map(([x, y]) => x * ux + y * uy); if (Math.max(...wn) - Math.min(...wn) < 400 && Math.max(...wu) > u0 - 400 && Math.min(...wu) < u1 + 400) ns.push(...wn); }
    // wandstrook: de dichtstbijzijnde wanddikte rond de deur
    if (ns.length >= 2) { ns.sort((a, b) => a - b); let n0 = ns[0], n1 = ns[ns.length - 1]; if (n1 - n0 > 450) { const m = (n0 + n1) / 2; n0 = m - 150; n1 = m + 150; }
      const P = (u, n) => [u * ux + n * nx, u * uy + n * ny]; res = [P(u0, n0), P(u1, n0), P(u1, n1), P(u0, n1)]; }
  }
  DOORBAR.set(d, res); return res;
}
// zoek de door wanden omsloten ruimte rond een klikpunt (deuropeningen tellen als dicht)
function detectRoom(key, x, y) {
  const L = G.by[key]; if (!L || !L.walls.length) return { err: 'Geen wanden op deze verdieping' };
  for (const [half, res] of [[9000, 25], [20000, 50]]) {
    const N = Math.ceil(2 * half / res), x0 = x - half, y0 = y - half;
    let cv; try { cv = new OffscreenCanvas(N, N); } catch { cv = document.createElement('canvas'); cv.width = N; cv.height = N; }
    const c = cv.getContext('2d', { willReadFrequently: true }); c.fillStyle = '#000'; c.strokeStyle = '#000'; c.lineWidth = 0.5;
    // wanden, nieuw getekende wanden en sparingen (deuren/ramen) tellen als dicht
    const walls = L.walls.concat(optWalls(key).map((o) => ({ poly: wallPoly(o), bb: bb(wallPoly(o)) })), L.openings.map((p) => ({ poly: p, bb: bb(p) })));
    const drawP = (list) => { c.beginPath(); for (const w of list) { const q = w.bb; if (q[2] < x0 || q[0] > x0 + 2 * half || q[3] < y0 || q[1] > y0 + 2 * half) continue; w.poly.forEach((p, i) => { const px = (p[0] - x0) / res, py = (p[1] - y0) / res; if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.closePath(); } c.fill('nonzero'); c.stroke(); };
    drawP(walls);
    const a = c.getImageData(0, 0, N, N).data; const wall = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) wall[i] = a[i * 4 + 3] > 90 ? 1 : 0;
    // deuren/ramen: alleen de strook in de wand dicht maken, niet de draaicirkel van de deur in de kamer
    let dh = null;
    if ((L.doors || []).length) { // deuropeningen dichten tussen de wandkoppen; de draaicirkel van het deursymbool telt niet
      const bars = L.doors.map((d) => doorGap(L, d)).filter(Boolean).map((p) => ({ poly: p, bb: bb(p) }));
      c.clearRect(0, 0, N, N); drawP(bars); const da = c.getImageData(0, 0, N, N).data; for (let i = 0; i < N * N; i++) if (da[i * 4 + 3] > 60) wall[i] = 1;
    }
    let si = Math.floor((x - x0) / res), sj = Math.floor((y - y0) / res);
    const wall0 = wall; if (dh) { for (let i = 0; i < N * N; i++) if (dh[i]) wall[i] = 2; }
    // kieren tot ca. 12 cm dichten: wanden 2 cellen verdikken, vullen, daarna de vulling weer 2 cellen laten groeien tot de echte wand
    const R = Math.max(1, Math.round(60 / res)); const thick = wall.slice();
    for (let r = 0; r < R; r++) { const src = thick.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!src[k] && (src[k - 1] || src[k + 1] || src[k - N] || src[k + N])) thick[k] = 1; } }
    if (thick[sj * N + si]) { // vlak bij of op een wand geklikt: dichtstbijzijnde vrije plek binnen 40 cm zoeken
      let found = false; const rr = Math.round(400 / res);
      for (let d = 1; d <= rr && !found; d++) for (let dj = -d; dj <= d && !found; dj++) for (let di = -d; di <= d; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== d) continue; const k = (sj + dj) * N + si + di; if (k > 0 && k < N * N && !thick[k]) { si += di; sj += dj; found = true; break; } }
      if (!found) return { err: 'Je klikte op een wand; klik midden in de kamer' };
    }
    const fill = new Uint8Array(N * N); const stack = [sj * N + si]; fill[sj * N + si] = 1; let border = false, cnt = 0;
    while (stack.length) { const k = stack.pop(); const i = k % N, j = (k - i) / N; if (i === 0 || j === 0 || i === N - 1 || j === N - 1) { border = true; break; } for (const nk of [k - 1, k + 1, k - N, k + N]) if (!fill[nk] && !thick[nk]) { fill[nk] = 1; stack.push(nk); } }
    if (border) continue;
    if (dh) for (let r = 0; r < R + 1; r++) { const src = fill.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!src[k] && !wall[k] && (src[k - 1] || src[k + 1] || src[k - N] || src[k + N])) fill[k] = 1; } }
    if (dh) { // per deur: de draaicirkel aan de kant van deze kamer weer bij de kamer rekenen
      const at = (x, y) => { const i = Math.floor((x - x0) / res), j = Math.floor((y - y0) / res); return i >= 0 && j >= 0 && i < N && j < N ? fill[j * N + i] : 0; };
      for (const d of L.doors) {
        const db = bb(d.poly); if (db[2] < x0 || db[0] > x0 + 2 * half || db[3] < y0 || db[1] > y0 + 2 * half) continue;
        const bar = doorBar(L, d); if (!bar) continue;
        const ul = Math.hypot(bar[1][0] - bar[0][0], bar[1][1] - bar[0][1]) || 1, nl = Math.hypot(bar[3][0] - bar[0][0], bar[3][1] - bar[0][1]) || 1;
        const ux = (bar[1][0] - bar[0][0]) / ul, uy = (bar[1][1] - bar[0][1]) / ul, nx = (bar[3][0] - bar[0][0]) / nl, ny = (bar[3][1] - bar[0][1]) / nl;
        const mx = (bar[0][0] + bar[2][0]) / 2, my = (bar[0][1] + bar[2][1]) / 2;
        // kant waar de deur opendraait (waar de deurvorm buiten de wandstrook uitsteekt)
        let sw = 0; for (const [px, py] of d.poly) { const n = (px - mx) * nx + (py - my) * ny; if (Math.abs(n) > nl / 2 + 50) sw += n; } const sg = Math.sign(sw); if (!sg) continue;
        let other = 0; for (const t of [-0.4, 0, 0.4]) if (at(mx + ux * ul * t - sg * nx * (nl / 2 + 120), my + uy * ul * t - sg * ny * (nl / 2 + 120))) other = 1;
        if (other) continue; // deze kamer ligt aan de andere kant: draaicirkel hoort bij de buurkamer
        const bx = mx + sg * nx * nl / 2, by = my + sg * ny * nl / 2;
        const H = [[bx - ux * 3000, by - uy * 3000], [bx + ux * 3000, by + uy * 3000], [bx + ux * 3000 + sg * nx * 3000, by + uy * 3000 + sg * ny * 3000], [bx - ux * 3000 + sg * nx * 3000, by - uy * 3000 + sg * ny * 3000]];
        c.clearRect(0, 0, N, N); c.save(); c.beginPath(); H.forEach((p, i) => { const px = (p[0] - x0) / res, py = (p[1] - y0) / res; if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.closePath(); c.clip();
        drawP([{ poly: d.poly, bb: db }]); c.restore();
        const m = c.getImageData(0, 0, N, N).data; let touch = false;
        for (let k = N; k < N * N - N && !touch; k++) if (m[k * 4 + 3] > 90 && wall[k] === 2 && (fill[k - 1] || fill[k + 1] || fill[k - N] || fill[k + N])) touch = true;
        if (!touch) continue;
        for (let i = 0; i < N * N; i++) if (wall[i] === 2 && m[i * 4 + 3] > 90) fill[i] = 1;
      }
      for (let i = 0; i < N * N; i++) if (wall[i] === 2) wall[i] = 0;
    }
    for (let r = 0; r < R + 1; r++) { const src = fill.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!src[k] && !wall[k] && (src[k - 1] || src[k + 1] || src[k - N] || src[k + N])) fill[k] = 1; } }
    for (let k = 0; k < N * N; k++) if (fill[k]) cnt++;
    const poly = rdp(traceMask(fill, N).map(([i, j]) => [Math.round(x0 + i * res), Math.round(y0 + j * res)]), res * 1.3);
    return { poly, area: cnt * res * res };
  }
  return { err: 'Geen gesloten ruimte gevonden: deze kamer is niet rondom door wanden omsloten' };
}
function startRooms() {
  if (!G.storeys.length) { toast('Laad eerst het bouwkundig model.'); return; }
  startMode({ type: 'room', hint: '' });
  const rb = $('#roombar'); rb.hidden = false; $('#rb-heelL').hidden = !hasIfcSpaces(); $('#rb-draw').setAttribute('aria-pressed', 'false'); if (!$('#rb-bnr').value && UI.bnr) $('#rb-bnr').value = UI.bnr; roomBalk(); $('#rb-bnr').focus(); renderPlan();
}
// de ruimtenaam is alleen nodig als je per ruimte aanwijst of tekent
function roomBalk() { $('#rb-name').hidden = heelAan() && !(UI.mode && UI.mode.draw); $('#hint').textContent = roomHint(); }
const roomHint = () => (UI.mode && UI.mode.draw ? 'Klik de hoekpunten van de ruimte (klikt vast op wandhoeken)' : heelAan() ? 'Vul het bouwnummer in en klik in de woning; het volgende nummer staat daarna klaar (Esc of Klaar = stoppen)' : 'Klik midden in een kamer om die het bouwnummer te geven (Esc of Klaar = stoppen)');
// voorbeeld van de ruimtegrens onder de muis (voordat je klikt)
let RPT = null;
const heelAan = () => hasIfcSpaces() && $('#rb-heel').checked;
function roomFind(x, y) {
  const L = G.by[UI.storey]; if (!L) return null;
  if (heelAan()) { const g = woningRuimtes(UI.storey, x, y), r = g.filter((q) => !q.gbo); if (r.length > 1) { const hier = r.filter((q) => L.spaces.includes(q)); return { poly: hier.find((q) => pip(x, y, q.poly)).poly, meer: hier.map((q) => q.poly), area: r.reduce((a, q) => a + polyArea(q.poly), 0), src: `hele woning${r[0].bnr ? ' ' + r[0].bnr : ''}, ${r.length} ruimtes` }; } }
  const man = L.spaces.find((q) => q.manual && pip(x, y, q.poly)); if (man) return { poly: man.poly, src: man.name + ' (al aangewezen)' };
  const ifc = L.spaces.find((q) => !q.manual && !q.gbo && pip(x, y, q.poly)); if (ifc) return { poly: ifc.poly, src: `${ifc.name || 'Ruimte'}${ifc.bnr ? ' van ' + ifc.bnr : ''} uit het model` };
  const r = detectRoom(UI.storey, x, y); if (r.err) return { err: r.err }; return { poly: r.poly, src: 'bepaald uit de wanden' };
}
function roomPreview(x, y) {
  clearTimeout(RPT); RPT = setTimeout(() => {
    if (!UI.mode || UI.mode.type !== 'room' || UI.mode.draw) { UI.roomPrev = null; return; }
    const pv = UI.roomPrev; if (pv && (pv.meer || [pv.poly]).some((q) => q && pip(x, y, q))) return; // nog in dezelfde ruimte of woning
    const r = roomFind(x, y); UI.roomPrev = r && r.poly ? { ...r, area: r.area || polyArea(r.poly) } : null; renderItems();
  }, 110);
}
function assignRoom(x, y) {
  const inB = $('#rb-bnr'), inN = $('#rb-name'), bnr = inB.value.trim(), autoB = !!inB.dataset.auto, nm = inN.dataset.auto ? '' : inN.value.trim(); // een naam die de app zelf klaarzette, gaat niet over de naam uit het model heen
  if (!bnr) { toast('Vul eerst een bouwnummer in.'); inB.focus(); return; }
  P.rooms = P.rooms || []; P.ruimteNr = P.ruimteNr || {};
  const L = G.by[UI.storey], klaar = (t) => { persist(); applyRooms(true); renderSide(); renderPlan(); toast(t); ulHerkoppel(); };
  if (heelAan()) {
    const g = woningRuimtes(UI.storey, x, y), r = g.filter((q) => !q.gbo), oud = r.length ? r[0].bnr || '' : '';
    if (oud && oud === bnr) { toast(`Deze woning heeft al bouwnummer ${bnr}.`); return; }
    if (oud && autoB) { toast(`Deze woning heeft al bouwnummer ${oud}. Typ een nummer om het te wijzigen.`); inB.focus(); inB.select(); return; }
    if (r.length > 2) { // een hele woning; het nummer mag niet al van een andere woning op deze bouwlagen zijn
      const dubbel = G.storeys.find((s) => { const S = G.by[s.key].spaces; return S.some((q) => g.includes(q)) && S.filter((q) => q.bnr === bnr && !q.gbo && !g.includes(q)).length > 2; });
      if (dubbel) { toast(`Bouwnummer ${bnr} is al van een andere woning op ${dubbel.name}.`); return; }
      if (oud) { hernoemWoning(oud, bnr); return; }
      for (const q of g) if (q.guid) P.ruimteNr[q.guid] = { b: bnr }; klaar(`${bnr}: ${r.length} ruimtes (${(r.reduce((a, q) => a + polyArea(q.poly), 0) / 1e6).toFixed(1).replace('.', ',')} m²)`);
      const v = volgendNr(bnr); if (v) { inB.value = v; inB.dataset.auto = '1'; } return;
    }
  }
  const man = L.spaces.find((q) => q.manual && pip(x, y, q.poly));
  if (man) { const r = P.rooms.find((q) => q.id === man.id); if (r) { r.bnr = bnr; if (nm) r.name = nm; klaar(`${r.name} → bnr ${bnr}`); } return; }
  const ifc = L.spaces.find((q) => !q.manual && !q.gbo && pip(x, y, q.poly));
  if (ifc && ifc.guid) { P.ruimteNr[ifc.guid] = { b: bnr, ...(nm && nm !== ifc.n0 ? { n: nm } : {}) }; inN.value = ''; klaar(`${nm || ifc.n0 || 'Ruimte'} (${(polyArea(ifc.poly) / 1e6).toFixed(1).replace('.', ',')} m²) → bnr ${bnr}`); return; }
  let poly, area, name = inN.value.trim() || (ifc ? ifc.name : '');
  if (ifc) { poly = ifc.poly.map(([a, b]) => [Math.round(a), Math.round(b)]); area = polyArea(poly); }
  else { const r = detectRoom(UI.storey, x, y); if (r.err) { toast(r.err); return; } poly = r.poly; area = r.area; }
  if (area < 5e5) { toast('Gevonden ruimte is kleiner dan 0,5 m²; klik midden in de kamer.'); return; }
  const n = P.rooms.filter((q) => q.bnr === bnr).length + 1; name = name || 'Ruimte ' + n;
  P.rooms.push({ id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), st: UI.storey, poly, bnr, name });
  klaar(`${name} (${(area / 1e6).toFixed(1).replace('.', ',')} m²) → bnr ${bnr}`);
  nextName(bnr, name);
}
// een woning in één keer een ander nummer geven: ruimtes uit het model via de nummering, aangewezen ruimtes rechtstreeks
function hernoemWoning(oud, nieuw) {
  const map = Object.fromEntries(modelWoningen().map((w) => [w.nr, w.nu === oud ? nieuw : w.nu])); return zetNummers(map, { [oud]: nieuw });
}
// volgende naam klaarzetten: Slaapkamer 1 → Slaapkamer 2; andere namen leegmaken
function nextName(bnr, name) {
  const m = String(name || '').match(/^(.*?)(\d+)$/); const inp = $('#rb-name'); inp.dataset.auto = '1';
  if (!m) { inp.value = ''; return; }
  let n = +m[2] + 1; const used = new Set((P.rooms || []).filter((r) => r.bnr === bnr).map((r) => r.name));
  while (used.has(m[1] + n)) n++; inp.value = m[1] + n;
}
const ROOMNAMES = ['Woonkamer', 'Keuken', 'Woonkamer/Keuken', 'Slaapkamer 1', 'Slaapkamer 2', 'Slaapkamer 3', 'Slaapkamer 4', 'Badkamer', 'Toilet', 'Hal', 'Entree', 'Gang', 'Overloop', 'Berging', 'Meterkast', 'Techniek', 'Berging/Techniek', 'Wasruimte', 'Bijkeuken', 'Werkkamer', 'Zolder', 'Trapkast', 'Buitenberging', 'Balkon', 'Loggia'];
// ruimte tekenen door hoekpunten aan te klikken (als een kamer niet rondom gesloten is)
// vlak-optie (bijv. sanitair via de showroom): polylijn tekenen in badkamer of toilet, met verwijzing naar de offerte
function vlakClick(x, y) {
  const m = UI.mode; const p = [x, y];
  if (m.pts.length >= 3 && Math.hypot(p[0] - m.pts[0][0], p[1] - m.pts[0][1]) < pxToMm(14)) { finishVlak(); return; }
  m.pts.push(p); m.marks = m.pts.slice(); renderItems();
  $('#hint').textContent = m.pts.length < 3 ? 'Klik de hoekpunten van het vlak' : 'Klik op het eerste punt of druk Enter om te sluiten (Backspace = punt terug)';
}
function finishVlak() {
  const m = UI.mode; const pts = (m.pts || []).map(([a, b]) => [Math.round(a), Math.round(b)]); if (pts.length < 3) { toast('Klik minstens 3 punten.'); return; }
  const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length; const sp = spaceAt(UI.storey, cx, cy); const bnr = (sp && sp.bnr) || UI.bnr; const def = m.def;
  pushUndo(); const o = { id: newId(), parent: UI.childOf || null, role: 'vlak', ck: def.key, code: nextCode(def, bnr) || def.code, desc: def.desc, kind: 'vlak', st: UI.storey, bnr, room: sp ? sp.name : '', poly: pts, x: Math.round(cx), y: Math.round(cy), offerte: '', d: today() };
  P.options.push(o); persist(); endMode(); select({ o: o.id }); renderPlan(); toast('Vlak getekend. Vul de verwijzing naar de offerte in.');
}
function vlakSvg(o, cls, attr) { const k = K(); const area = Math.abs(o.poly.reduce((s2, p, i) => { const q = o.poly[(i + 1) % o.poly.length]; return s2 + p[0] * q[1] - q[0] * p[1]; }, 0) / 2) / 1e6;
  return `<g class="${cls} ovlak"${attr}><path d="${pathOf(o.poly)}"/><text x="${o.x}" y="${o.y - k * 3}" font-size="${k * 8}" text-anchor="middle" class="vlt">${esc(optTag(o) || 'vlak')}</text><text x="${o.x}" y="${o.y + k * 7}" font-size="${k * 6}" text-anchor="middle" class="vls">${esc(o.offerte ? 'offerte ' + o.offerte : 'offerte: nog invullen')} · ${area.toFixed(1).replace('.', ',')} m²</text></g>`; }
function vlakForm(o) {
  return `<div class="selh"><svg viewBox="0 0 32 26" class="r"><path d="M4 20L8 5L26 8L28 21Z" fill="rgba(200,21,138,.15)" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/></svg><div><b>${esc(lbl({ code: optCode(o) }))}${esc(optDesc(o))}</b><small>bnr ${esc(o.bnr)} · ${esc(o.room || '')}</small></div></div>
  <div class="frm"><label class="wide">Verwijzing offerte (nummer, leverancier, datum)<input type="text" value="${esc(o.offerte || '')}" data-of="offerte" data-id="${o.id}" maxlength="120" placeholder="bijv. offerte 2026-0412 showroom, d.d. 12-03-2026"></label>
  <label class="wide">Opmerking<input type="text" value="${esc(o.note || '')}" data-of="note" data-id="${o.id}" maxlength="160"></label></div>
  <div class="acts"><button data-vlakre="${o.id}">Vlak opnieuw tekenen</button><button class="danger" data-oact="del" data-id="${o.id}">Optie verwijderen</button></div>`;
}
function drawRoomClick(x, y) {
  const m = UI.mode; const c = cornerSnap(UI.storey, x, y, pxToMm(14)); const p = c ? [c[0], c[1]] : [x, y];
  m.pts = m.pts || [];
  if (m.pts.length >= 3 && Math.hypot(p[0] - m.pts[0][0], p[1] - m.pts[0][1]) < pxToMm(14)) { finishDraw(); return; }
  m.pts.push(p); m.marks = m.pts.slice(); renderItems();
  $('#hint').textContent = m.pts.length < 3 ? 'Klik de hoekpunten van de ruimte' : 'Klik op het eerste punt of druk Enter om te sluiten (Backspace = punt terug)';
}
function finishDraw() {
  const m = UI.mode; const pts = (m.pts || []).map(([a, b]) => [Math.round(a), Math.round(b)]); if (pts.length < 3) return;
  const bnr = $('#rb-bnr').value.trim(); const nm = $('#rb-name').value.trim(); if (!bnr) { toast('Vul eerst een bouwnummer in.'); $('#rb-bnr').focus(); return; }
  const area = Math.abs(pts.reduce((s2, p, i) => { const q = pts[(i + 1) % pts.length]; return s2 + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
  const n = (P.rooms || []).filter((q) => q.bnr === bnr).length + 1; P.rooms = P.rooms || [];
  P.rooms.push({ id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), st: UI.storey, poly: pts, bnr, name: nm || 'Ruimte ' + n });
  m.pts = []; m.marks = []; persist(); applyRooms(true); renderSide(); renderPlan();
  toast(`${nm || 'Ruimte ' + n} (${(area / 1e6).toFixed(1).replace('.', ',')} m²) → bnr ${bnr}`); nextName(bnr, nm);
  $('#hint').textContent = 'Klik de hoekpunten van de volgende ruimte';
}
// melding bij de gekozen woning als een ruimte in het model een verkeerd bouwnummer heeft
function cfHint() {
  const nm = (c) => esc([c.room, c.nr !== c.room && c.nr].filter(Boolean).join(' ')); const via = (c) => (c.bron === 'deuren' ? 'via de deuren' : 'volgens de GBO-contour');
  const l = (G.conflicts || []).filter((c) => UI.bnr && c.prop !== c.gbo && (c.prop === UI.bnr || c.gbo === UI.bnr)); if (!l.length || l.length > 6) return '';
  return `<p class="has">${l.map((c) => (c.gbo === 'geen' ? `<b>${nm(c)}</b> staat in het model op ${esc(c.prop)}, maar is een algemene ruimte.` : c.prop === UI.bnr ? `<b>${nm(c)}</b> staat in het model op ${esc(c.prop)}, maar hoort ${via(c)} bij ${esc(c.gbo)}.` : `<b>${nm(c)}</b> hoort ${via(c)} bij deze woning; in het model staat ${esc(c.prop)}.`)).join('<br>')}</p>`;
}
function renderRooms() {
  const el = $('#rooms'); if (!el) return; const rs = P.rooms || [];
  const by = {}; for (const r of rs) (by[r.bnr] = by[r.bnr] || []).push(r);
  const uitModel = {}; for (const s of G.storeys) for (const x of G.by[s.key].ifcSpaces || []) if (x.hand && !x.gbo) (uitModel[x.bnr] ||= []).push(x); const nrs = Object.keys(uitModel).sort((a, b) => a.localeCompare(b, 'nl', { numeric: true }));
  el.innerHTML = `${!hasIfcSpaces() && M.some((m) => m.data && m.data.walls.length) ? '<p class="has">Het bouwkundig model heeft geen ruimtes. Wijs de ruimtes aan en geef ze een bouwnummer.</p>' : ''}
  ${rs.length ? Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b)).map((b) => `<details><summary><b>${esc(b)}</b> · ${by[b].length} ruimte${by[b].length > 1 ? 's' : ''}</summary><ul class="kids rooml">${by[b].map((r) => `<li><input type="text" list="roomnames" value="${esc(r.name)}" data-rname="${r.id}" aria-label="Ruimtenaam"><input type="text" value="${esc(r.bnr)}" data-rbnr="${r.id}" aria-label="Bouwnummer" class="rb"><button class="x" data-delroom="${r.id}" aria-label="Verwijderen" title="Verwijderen">⨯</button></li>`).join('')}</ul></details>`).join('') : nrs.length ? '' : '<p class="muted">Nog geen ruimtes aangewezen.</p>'}
  ${nrs.map((b) => `<details><summary><b>${esc(b)}</b> · ${uitModel[b].length} ruimte${uitModel[b].length > 1 ? 's' : ''} uit het model</summary><p class="muted">${uitModel[b].map((x) => esc(x.name)).join(', ')}</p><div class="acts"><button type="button" class="danger" data-delnr="${esc(b)}">Nummer weghalen</button></div></details>`).join('')}
  <div class="acts"><button type="button" class="primary" data-rooms="1">Ruimtes aanwijzen</button>${rs.length || nrs.length ? '<button type="button" class="danger" data-delrooms="1">Alle aanwijzingen wissen</button>' : ''}</div>`;
  const nog = G.bnrs.length ? woningenZonder() : 0;
  const zonder = hasIfcSpaces() && !G.bnrs.length, wh = $('#woninghint'); if (wh) wh.innerHTML = zonder ? `<p class="has">De ruimtes in het model hebben geen bouwnummer. Laad ook het installatiemodel waarin de punten een bouwnummer hebben, of <button class="lnk" data-rooms="1">geef de woningen zelf een nummer</button> (één klik per woning).</p>` : !hasIfcSpaces() && M.some((m) => m.data && m.data.walls.length) ? `<p class="has">Geen ruimtes in het model. <button class="lnk" data-rooms="1">Ruimtes aanwijzen</button></p>` : `${cfHint()}${nog ? `<p class="muted">Nog ${nog} ${nog === 1 ? 'woning' : 'woningen'} zonder bouwnummer.</p>` : ''}<button class="lnk" data-rooms="1">Ruimtes aanwijzen of bouwnummer wijzigen</button>${hasIfcSpaces() ? ' · <button class="lnk" data-nummers="1">Nummering aanpassen</button>' : ''}`;
}
// ruimte op een punt, met de nieuwe naam als een wand is weggehaald en de samengevoegde ruimte een naam kreeg
function spaceAt(key, x, y) { const s0 = spaceAt0(key, x, y); const nm = s0 && roomRename(key, s0); return nm ? { ...s0, name: nm } : s0; }
function roomRename(key, sp) { if (!sp || !sp.name) return null; for (const o of P.options) { if (o.kind !== 'demo' || !o.newRoom || o.st !== key || (o.bnr && sp.bnr && o.bnr !== sp.bnr)) continue; if ((o.rooms || String(o.room || '').split(' / ')).includes(sp.name)) return o.newRoom; } return null; }
function spaceAt0(key, x, y, strict) {
  const L = G.by[key]; if (!L) return null; let best = null, gbo = null, near = null, nd = strict ? 0 : 450;
  for (const s of L.spaces) if (s.manual) { const q = s.bb; if (x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3] && pip(x, y, s.poly)) return s; }
  for (const s of L.spaces) {
    const q = s.bb; if (x >= q[0] - 450 && x <= q[2] + 450 && y >= q[1] - 450 && y <= q[3] + 450) {
      if (pip(x, y, s.poly)) { if (s.gbo) gbo = gbo || s; else if (s.bnr || !best) best = s; continue; }
      const d = polyDist(x, y, s.poly); if (d < nd && s.bnr && !s.gbo) { nd = d; near = s; }
    }
  }
  if (best && !best.bnr && gbo && gbo.bnr) return { ...best, bnr: gbo.bnr };
  return best && best.bnr ? best : (near || gbo || best);
}
/* ---------- wandvlakken na sloop ----------
   Een wand die helemaal vervalt telt niet meer mee: zijn eigen vlakken verdwijnen, de wand waar hij tegenaan stond komt daar weer vrij
   en het deel dat blijft staan krijgt een kopse kant. Een verwijderde deur met dichtgezet deurgat wordt een doorlopend wandvlak.
   Een sparing of verlaagde wand (niet de hele hoogte weg) verandert de vlakken niet. */
const SLOOP = new WeakMap(), WANDAS = new WeakMap();
const wandAs = (w) => { let a = WANDAS.get(w); if (!a) WANDAS.set(w, a = wallAxis(w)); return a; };
const demoHeel = (o) => { const z = demoZ(o); return !z.part || (z.zb <= 100 && z.zt >= 2000); };
const doorDicht = (st, key) => { const o = doorRm(st, key); return !!o && doorFillsGap(o); };
function sloop(key) {
  const L = G.by[key]; if (!L) return { d: [], edges: [], kops: [], weg: () => false, vol: () => false };
  const sig = P.options.filter((o) => o.st === key && (o.kind === 'demo' || o.kind === 'doorrm' || o.kind === 'doorfill' || (o.kind === 'door' && o.dv))).map((o) => [o.kind, o.ref, o.dv, o.x1, o.y1, o.x2, o.y2, o.o1, o.o2, o.zb, o.zt, o.parent].join()).join('|');
  const c = SLOOP.get(L); if (c && c.sig === sig && c.n === L.edges.length) return c;
  const D = [];
  for (const o of P.options) { if (o.kind !== 'demo' || o.st !== key || !demoHeel(o)) continue; const l = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); if (l < 1) continue; const poly = demoPoly(o);
    D.push({ o, l, b: bb(poly), u: [(o.x2 - o.x1) / l, (o.y2 - o.y1) / l], n: [o.nx, o.ny], ws: new Set() }); }
  const inD = (d, x, y, m) => { const vx = x - d.o.x1, vy = y - d.o.y1, a = vx * d.u[0] + vy * d.u[1], b = vx * d.n[0] + vy * d.n[1]; return a > -m && a < d.l + m && b > d.o.o1 - m && b < d.o.o2 + m; };
  // welke wanden horen bij het gesloopte stuk: evenwijdig en binnen de dikte (ook stuc- en tegellagen), of er helemaal in
  for (const d of D) for (const w of L.walls) { if (w.bb[2] < d.b[0] - 5 || w.bb[0] > d.b[2] + 5 || w.bb[3] < d.b[1] - 5 || w.bb[1] > d.b[3] + 5) continue;
    const a = wandAs(w), m = (a.c[0] - d.o.x1) * d.n[0] + (a.c[1] - d.o.y1) * d.n[1];
    if ((Math.abs(a.u[0] * d.u[0] + a.u[1] * d.u[1]) > 0.995 && m > d.o.o1 - 1 && m < d.o.o2 + 1) || w.poly.every((q) => inD(d, q[0], q[1], 10))) d.ws.add(w); }
  const DV = deurenWeg(key), inGat = (x, y) => DV.some((q) => { const vx = x - q.fr.c[0], vy = y - q.fr.c[1], u = vx * q.fr.t[0] + vy * q.fr.t[1], v = vx * q.fr.n[0] + vy * q.fr.n[1]; return v > q.a - 6 && v < q.b + 6 && u > q.nw[0] && u < q.nw[1]; });
  const weg = (w, x, y, m = 6) => D.some((d) => d.ws.has(w) && inD(d, x, y, m)) || (DV.length > 0 && inGat(x, y));
  const vol = (x, y, niet) => L.walls.some((w) => w !== niet && x >= w.bb[0] && x <= w.bb[2] && y >= w.bb[1] && y <= w.bb[3] && pip(x, y, w.poly) && !weg(w, x, y, 0));
  const strook = (x, y) => D.some((d) => inD(d, x, y, 1)); // op de plek van een gesloopte wand
  let edges = L.edges; const kops = [];
  if (D.length) {
    const nabij = new Set(L.walls.filter((w) => D.some((d) => d.ws.has(w) || !(w.bb[2] < d.b[0] - 60 || w.bb[0] > d.b[2] + 60 || w.bb[3] < d.b[1] - 60 || w.bb[1] > d.b[3] + 60))));
    edges = L.edges.filter((e) => !nabij.has(e.w));
    for (const w of nabij) for (let i = 0; i < w.poly.length; i++) {
      const a = w.poly[i], b = w.poly[(i + 1) % w.poly.length]; const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < 40) continue;
      let nx = dy / len, ny = -dx / len; if (pip((a[0] + b[0]) / 2 + nx * 3, (a[1] + b[1]) / 2 + ny * 3, w.poly)) { nx = -nx; ny = -ny; }
      const n = Math.max(1, Math.min(2000, Math.round(len / 10))); let run = null;
      for (let k = 0; k <= n; k++) { const t = (k + 0.5) / n, x = a[0] + dx * t, y = a[1] + dy * t; const vrij = k < n && !weg(w, x - nx * 8, y - ny * 8) && !vol(x + nx * 15, y + ny * 15, w);
        if (vrij && run == null) run = k / n; if (!vrij && run != null) { if ((k / n - run) * len >= 40) edges.push({ x1: a[0] + dx * run, y1: a[1] + dy * run, x2: a[0] + dx * k / n, y2: a[1] + dy * k / n, nx, ny, w }); run = null; } }
    }
    // kopse kant van het deel dat blijft staan
    for (const d of D) for (const [ex, ey, s] of [[d.o.x1, d.o.y1, -1], [d.o.x2, d.o.y2, 1]]) {
      const ux = d.u[0] * s, uy = d.u[1] * s; let run = null, wie = null; const st = (m) => { const x = ex + d.n[0] * m + ux * 15, y = ey + d.n[1] * m + uy * 15; return [...d.ws].find((w) => pip(x, y, w.poly) && !weg(w, x, y, 0)) || null; };
      for (let m = d.o.o1; m <= d.o.o2 + 5; m += 5) { const w = m <= d.o.o2 ? st(m) : null; if (w && run == null) { run = m; wie = w; } if (w && !/afwerking/.test(w.mat || '')) wie = w;
        if (!w && run != null) { if (m - run >= 40) kops.push({ x1: ex + d.n[0] * run, y1: ey + d.n[1] * run, x2: ex + d.n[0] * (m - 5), y2: ey + d.n[1] * (m - 5), nx: -ux, ny: -uy, w: wie, kop: 1 }); run = null; } }
    }
    edges = edges.concat(kops);
  }
  // dichtgezet deurgat: wandvlak aan beide kanten, op dezelfde diepte als de wand ernaast
  for (const o of P.options) { if (o.st !== key || !(o.kind === 'doorfill' || (o.kind === 'doorrm' && doorFillsGap(o)))) continue; const d = doorByKey(key, o.ref), f = d && doorFrame(L, d), h = f && doorHost(key, o.ref); if (!f || !h || !h.w) continue;
    const [a, b] = deurDikte(L, f);
    for (const [m, s] of [[a, -1], [b, 1]]) edges = edges.concat([{ x1: f.c[0] - f.t[0] * f.hw + f.n[0] * m, y1: f.c[1] - f.t[1] * f.hw + f.n[1] * m, x2: f.c[0] + f.t[0] * f.hw + f.n[0] * m, y2: f.c[1] + f.t[1] * f.hw + f.n[1] * m, nx: f.n[0] * s, ny: f.n[1] * s, w: h.w }]); }
  // verplaatste deur: in de wandvlakken een nieuw gat, en het oude gat dicht
  for (const q of DV) { const { fr } = q, h = doorHost(key, q.o.ref); edges = edges.flatMap((e) => { if (Math.abs(e.nx * fr.t[0] + e.ny * fr.t[1]) > 0.1) return [e]; const v = (e.x1 - fr.c[0]) * fr.n[0] + (e.y1 - fr.c[1]) * fr.n[1]; if (v < q.a - 8 || v > q.b + 8) return [e]; const u = (x, y) => (x - fr.c[0]) * fr.t[0] + (y - fr.c[1]) * fr.t[1], u1 = u(e.x1, e.y1), u2 = u(e.x2, e.y2), lo = Math.min(u1, u2), hi = Math.max(u1, u2); if (hi <= q.nw[0] || lo >= q.nw[1]) return [e];
      const op = (z) => { const k = (z - u1) / (u2 - u1); return [e.x1 + (e.x2 - e.x1) * k, e.y1 + (e.y2 - e.y1) * k]; }, stuk = (p, z) => { const [x1, y1] = op(p), [x2, y2] = op(z); return { ...e, x1, y1, x2, y2 }; }, uit = []; if (q.nw[0] - lo > 40) uit.push(u1 < u2 ? stuk(lo, q.nw[0]) : stuk(q.nw[0], lo)); if (hi - q.nw[1] > 40) uit.push(u1 < u2 ? stuk(q.nw[1], hi) : stuk(hi, q.nw[1])); return uit; });
    if (h && h.w) for (const [p, z] of q.vul) for (const [m, s] of [[q.a, -1], [q.b, 1]]) edges = edges.concat([{ x1: fr.c[0] + fr.t[0] * p + fr.n[0] * m, y1: fr.c[1] + fr.t[1] * p + fr.n[1] * m, x2: fr.c[0] + fr.t[0] * z + fr.n[0] * m, y2: fr.c[1] + fr.t[1] * z + fr.n[1] * m, nx: fr.n[0] * s, ny: fr.n[1] * s, w: h.w }]); }
  const r = { sig, n: L.edges.length, dv: DV.length, d: D, edges, kops, weg, vol, strook }; SLOOP.set(L, r); return r;
}
function snap(key, x, y, tol, opt = {}) {
  const L = G.by[key]; if (!L) return null; let best = null;
  const extra = [];
  for (const o of optWalls(key)) { const p = wallPoly(o); for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; let nx = dy / l, ny = -dx / l; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (pip(mx + nx * 3, my + ny * 3, p)) { nx = -nx; ny = -ny; } extra.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], nx, ny, w: { name: WANDMAT[o.mat] ? WANDMAT[o.mat][0] : 'nieuwe wand', fire: '', lb: false, ext: false, oid: o.id } }); } }
  // voorkeur voor het wandvlak aan de kant van de ruimte waar je klikt (binnenblad, niet de spouw- of buitenkant)
  const here = spaceAt0(key, x, y, true); let bs = Infinity; const S = opt.model ? null : sloop(key);
  for (const e of (S ? S.edges : L.edges).concat(extra)) {
    if (opt.n && Math.abs(e.nx * opt.n[0] + e.ny * opt.n[1]) < 0.5) continue; // alleen wandvlakken met deze voorkant (of recht ertegenover)
    if (x < Math.min(e.x1, e.x2) - tol || x > Math.max(e.x1, e.x2) + tol || y < Math.min(e.y1, e.y2) - tol || y > Math.max(e.y1, e.y2) + tol) continue;
    const [d, qx, qy] = segDist(x, y, e.x1, e.y1, e.x2, e.y2); if (d >= tol) continue;
    let sc = d; const fx = qx + e.nx * 25, fy = qy + e.ny * 25;
    if (S ? S.vol(fx, fy) : L.walls.some((w) => fx >= w.bb[0] && fx <= w.bb[2] && fy >= w.bb[1] && fy <= w.bb[3] && pip(fx, fy, w.poly))) sc += tol * 2; // voorkant zit tegen een andere wand/laag
    else if (S && S.d.length && S.strook(qx + e.nx * 40, qy + e.ny * 40)) { /* op de plek van een gesloopte wand: hoort bij beide kamers */ }
    else { const fs0 = spaceAt0(key, qx + e.nx * 150, qy + e.ny * 150, true); const fs = fs0 && !fs0.gbo ? fs0 : null;
      if (opt.ext) { if (fs) sc += tol; } // buitenpunt: de buitenkant van de gevel
      else if (here && !here.gbo) { if (!fs || fs.name !== here.name || fs.bnr !== here.bnr) sc += tol; }
      else { if (!fs) sc += tol; else if (opt.bnr && fs.bnr && fs.bnr !== opt.bnr) sc += tol / 2; } } // klik op de wand zelf: de kant in de woning
    if (sc < bs) { bs = sc; best = { d, x: qx, y: qy, nx: e.nx, ny: e.ny, w: e.w }; }
  }
  return best;
}

/* ---------- weergave ---------- */
const svg = $('#plan');
function fitView(bbox) {
  const L = G.by[UI.storey]; if (!L) { UI.vb = [0, 0, 10000, 8000]; return; }
  let b = bbox;
  if (!b && UI.bnr) { const ps = L.spaces.filter((s) => s.bnr === UI.bnr && !s.gbo); if (ps.length) b = bb(ps.flatMap((s) => s.poly)); }
  if (!b) { const pts = L.walls.length ? L.walls.flatMap((w) => w.poly) : L.items.map((i) => [i.x, i.y]); if (!pts.length) { UI.vb = [0, 0, 10000, 8000]; return; } b = bb(pts); }
  const r = svg.getBoundingClientRect(); const ar = (r.width || 800) / (r.height || 600);
  let w = b[2] - b[0] + 2400, h = b[3] - b[1] + 2400; if (w / h > ar) h = w / ar; else w = h * ar;
  UI.vb = [(b[0] + b[2]) / 2 - w / 2, (b[1] + b[3]) / 2 - h / 2, w, h];
}
function setVB() { svg.setAttribute('viewBox', UI.vb.map((v) => Math.round(v)).join(' ')); }

function symG(sym, x, y, dx, dy, cls, opt = {}) {
  const k = K(); const th = Math.atan2(dx, -dy) * 180 / Math.PI;
  const lab = SYMDATA.lab[sym] || ['', ''];
  let s = `<g class="${cls}"${opt.attr || ''}><g transform="translate(${Math.round(x)} ${Math.round(y)}) rotate(${th.toFixed(1)}) scale(${k})"><circle class="hit" cx="0" cy="-9" r="12"/><use href="#s-${sym}"/></g>`;
  const at = (lx, ly) => { const c = Math.cos(th * Math.PI / 180), sn = Math.sin(th * Math.PI / 180); return [x + k * (lx * c - ly * sn), y + k * (lx * sn + ly * c)]; };
  const fs = k * 7;
  // spanning (2x230V, 400V) haaks op de wand, in het verlengde van het symbool; altijd leesbaar (niet op zijn kop)
  const volt = /^(perilex|kook3f|cee|cee-sw)$/.test(sym) && !opt.tbv ? lab[1] : '';
  if (volt) { const [tx, ty] = at(0, -25); let a = th - 90, anc = 'start'; while (a > 180) a -= 360; while (a <= -180) a += 360; if (a > 90 || a < -90) { a += 180; anc = 'end'; }
    s += `<text class="lab" x="${Math.round(tx)}" y="${Math.round(ty)}" font-size="${fs}" text-anchor="${anc}" dominant-baseline="central" transform="rotate(${a.toFixed(1)} ${Math.round(tx)} ${Math.round(ty)})">${esc(volt)}</text>`; }
  const right = [opt.tbv || (volt ? '' : lab[1]), opt.h != null ? 'h=' + opt.h : ''].filter(Boolean).join(' ');
  // langere tekst (2x230V, h=…) verder van het symbool
  if (right) { const [tx, ty] = at(Math.max(13, 8 + right.length * 2.1), -10); s += `<text class="lab" x="${Math.round(tx)}" y="${Math.round(ty)}" font-size="${fs}" text-anchor="middle">${esc(right)}</text>`; }
  if (opt.code && P.showCode !== false && sym === 'sch-2') { const cs = String(opt.code).split('/'); const pos = cs.length > 1 ? [at(-14, -21), at(14, -21)] : [at(0, -24)];
    cs.slice(0, 2).forEach((c2, i) => { const [tx, ty] = pos[i] || pos[0]; s += `<text class="slet" x="${Math.round(tx)}" y="${Math.round(ty + fs * 0.4)}" font-size="${Math.round(fs * 1.15)}" text-anchor="middle">${esc(c2)}</text>`; }); }
  else if (opt.code && P.showCode !== false) { const ce = /^(lp-plafond|rm)$/.test(sym); const [tx, ty] = ce ? [x + k * 9, y - k * 7] : at(-11, -16); s += `<text class="slet" x="${Math.round(tx)}" y="${Math.round(ty)}" font-size="${Math.round(fs * 1.15)}" text-anchor="${ce ? 'start' : 'middle'}">${esc(opt.code)}</text>`; }
  if (opt.ag) { const [tx, ty] = at(-13, -10); s += `<text class="lab" x="${Math.round(tx)}" y="${Math.round(ty)}" font-size="${fs}" text-anchor="middle">AG</text>`; }
  return s + '</g>';
}
function tag(x, y, dx, dy, code, cls = '') {
  const k = K(); const tx = x + dx * k * 30, ty = y + dy * k * 30; const w = (code.length * 5.6 + 10) * k * 0.9, h = 13 * k * 0.9;
  return `<g class="tag${cls ? ' ' + cls : ''}"><path d="M${Math.round(x + dx * k * 18)} ${Math.round(y + dy * k * 18)}L${Math.round(tx)} ${Math.round(ty)}"/><rect x="${Math.round(tx - w / 2)}" y="${Math.round(ty - h / 2)}" width="${Math.round(w)}" height="${Math.round(h)}" rx="${Math.round(h / 2)}"/><text x="${Math.round(tx)}" y="${Math.round(ty + h * 0.3)}" font-size="${Math.round(k * 8)}" text-anchor="middle">${esc(code)}</text></g>`;
}
function renderPlan() {
  if (typeof V3 !== 'undefined' && V3.on && !renderPlan.stil) queueMicrotask(v3Refresh);
  const L = G.by[UI.storey];
  if (!UI.vb) fitView(); setVB();
  if (!L) { $('#lyr-static').innerHTML = ''; $('#lyr-items').innerHTML = ''; $('#empty').hidden = M.length > 0; return; }
  $('#empty').hidden = true; $('#statleg').hidden = false;
  // onderlegger
  renderUnderlay();
  // ruimtes
  let s = '';
  for (const sp of L.spaces) {
    if (sp.gbo) continue;
    const on = UI.bnr && sp.bnr === UI.bnr;
    s += `<path class="sp${on ? ' on' : ''}${UI.bnr && !on ? ' off' : ''}${sp.bnr && UI.mode && UI.mode.type === 'room' ? ' met' : ''}" d="${pathOf(sp.poly)}"/>`;
  }
  if (P.mat) {
    const by = {}; for (const w of L.walls) (by[w.mat] = by[w.mat] || []).push(pathOf(w.poly));
    for (const [k] of MATCLS) if (by[k]) s += `<path class="mw" fill="url(#pat-${k})" d="${by[k].join('')}"/>`;
  } else {
    s += `<path class="wall" d="${L.walls.map((w) => pathOf(w.poly)).join('')}"/>`;
    s += `<path class="lb" d="${L.walls.filter((w) => w.lb).map((w) => pathOf(w.poly)).join('')}"/>`;
  }
  s += `<clipPath id="wclip"><path d="${L.walls.map((w) => pathOf(w.poly)).join('')}"/></clipPath><path class="open" clip-path="url(#wclip)" d="${L.openings.map(pathOf).join('')}"/>`;
  s += trapSvg(UI.storey, '', (n) => n * 22) + hoogteSvg(UI.storey, '', (n) => n * 22, true);
  // keukenblok gestippeld, deuren met hun draaicirkel
  if ((L.furn || []).length) s += `<path class="kitchen" d="${L.furn.map(kitPad).join('')}"/>`;
  { const dp = (L.doors || []).filter(isSwingDoor); const keep = [], chg = [];
    for (const d of dp) (doorOpt(UI.storey, d.key) || doorRm(UI.storey, d.key) ? chg : keep).push(d);
    if (keep.length) s += `<path class="dswing" d="${keep.map((d) => pathOf(d.poly)).join('')}"/>`;
    if (chg.length) s += `<path class="dswing old" d="${chg.map((d) => pathOf(d.poly)).join('')}"/>`;
  }
  { const kp = (L.doors || []).filter((d) => d.kiep).map(kiepPad); if (kp.length) s += `<path class="kswing raam" d="${kp.map((q) => q.draai).join('')}"/><path class="kswing raam kiep" d="${kp.map((q) => q.kiep).join('')}"/>`; }
  { const lp = (l) => 'M' + l.map((p) => Math.round(p[0]) + ' ' + Math.round(p[1])).join('L');   // draairichting in gevelkozijnen (symbool uit het model)
    const ks = L.kswing || [], kd = ks.filter((q) => q.t === 'd'), kw = ks.filter((q) => q.t !== 'd');
    if (kd.length) s += `<path class="kswing" d="${kd.flatMap((q) => q.lines.map(lp)).join('')}"/>`;
    if (kw.length) s += `<path class="kswing raam" d="${kw.flatMap((q) => q.lines.map(lp)).join('')}"/>`; }
  const k = K();
  for (const sp of L.spaces) {
    if (sp.gbo) continue; if (UI.bnr && sp.bnr !== UI.bnr && !(UI.mode && UI.mode.type === 'room')) continue;
    const q = sp.bb; const cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2; if (q[2] - q[0] < 1500 || q[3] - q[1] < 900) continue;
    s += `<text class="room" x="${Math.round(cx)}" y="${Math.round(cy)}" font-size="${Math.round(k * 9)}" text-anchor="middle">${esc(roomRename(UI.storey, sp) || sp.name)}</text>`;
    if ((UI.mode && UI.mode.type === 'room' && sp.bnr) || (!UI.bnr && sp.bnr && /woon/i.test(sp.name))) s += `<text class="room bn" x="${Math.round(cx)}" y="${Math.round(cy + k * 14)}" font-size="${Math.round(k * 12)}" text-anchor="middle">${esc(sp.bnr)}</text>`;
  }
  $('#lyr-static').innerHTML = s;
  const present = new Set(L.walls.map((w) => w.mat)); for (const o of optWalls(UI.storey)) present.add(WANDMAT[o.mat] ? WANDMAT[o.mat][1] : 'overig');
  $('#matleg').hidden = !P.mat; if (P.mat) $('#matleg').innerHTML = MATCLS.filter(([k]) => present.has(k)).map(([k, n]) => `<span><svg viewBox="0 0 20 12"><rect width="20" height="12" fill="url(#pat-${k}-ui)" stroke="#59616a" stroke-width=".8"/></svg>${n}</span>`).join('');
  renderItems();
}
const mm = (v) => String(Math.round(v)); // hele millimeters, zoals op tekening
/* ---------- bestaande wand (deels) verwijderen ---------- */
function wallAxis(w) {
  const p = w.poly; let best = 0, u = [1, 0];
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } }
  const n = [-u[1], u[0]]; const c = [p.reduce((s2, q) => s2 + q[0], 0) / p.length, p.reduce((s2, q) => s2 + q[1], 0) / p.length];
  let t0 = Infinity, t1 = -Infinity; for (const q of p) { const t = (q[0] - c[0]) * u[0] + (q[1] - c[1]) * u[1]; if (t < t0) t0 = t; if (t > t1) t1 = t; }
  return { u, n, c, t0, t1 };
}
function onAxis(ax, x, y) { let t = (x - ax.c[0]) * ax.u[0] + (y - ax.c[1]) * ax.u[1]; t = Math.max(ax.t0, Math.min(ax.t1, t)); return [ax.c[0] + ax.u[0] * t, ax.c[1] + ax.u[1] * t, t]; }
// volle wanddikte (alle lagen: kern, stuc, tegel) loodrecht op de as
const fullThick = (key, x, y, n) => dikteOp(G.by[key], x, y, n);
function dikteOp(L, x, y, n) {
  const inAny = (px, py) => L.walls.some((q) => px >= q.bb[0] && px <= q.bb[2] && py >= q.bb[1] && py <= q.bb[3] && pip(px, py, q.poly));
  let a = 0, b = 0; while (a > -600 && inAny(x + n[0] * (a - 5), y + n[1] * (a - 5))) a -= 5; while (b < 600 && inAny(x + n[0] * (b + 5), y + n[1] * (b + 5))) b += 5;
  return [a - 3, b + 3];
}
function demoPoly(o) { const { x1, y1, x2, y2, nx, ny, o1, o2 } = o; return [[x1 + nx * o1, y1 + ny * o1], [x2 + nx * o1, y2 + ny * o1], [x2 + nx * o2, y2 + ny * o2], [x1 + nx * o2, y1 + ny * o2]]; }
function itemsOnDemo(o) { const p = demoPoly(o); const L = G.by[o.st]; if (!L) return []; const z = demoZ(o); return L.items.filter((it) => (pip(it.x, it.y, p) || polyDist(it.x, it.y, p) < 60) && (!z.part || it.h == null || (it.h >= z.zb - 60 && it.h <= z.zt + 60))); }
function demoSvg(o, cls, attr) {
  const p = demoPoly(o); const L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); const k = K();
  const mx = (o.x1 + o.x2) / 2, my = (o.y1 + o.y2) / 2; let ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
  const off = o.o2 + k * 9; const tx = mx + o.nx * off, ty = my + o.ny * off;
  let s2 = `<g class="demo ${cls}"${attr}><path class="dmf" d="${pathOf(p)}"/><path class="dmx" d="M${p[0][0]} ${p[0][1]}L${p[2][0]} ${p[2][1]}M${p[1][0]} ${p[1][1]}L${p[3][0]} ${p[3][1]}"/><path class="dmo" d="${pathOf(p)}"/>`;
  s2 += `<text class="dimt" x="${Math.round(tx)}" y="${Math.round(ty)}" font-size="${Math.round(k * 8)}" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${Math.round(tx)} ${Math.round(ty)})">${mm(L)}${o.id && demoHz(o) ? ' · sparing ' + demoHz(o) : ''}</text></g>`;
  if (o.id) s2 += tag(mx, my, -o.nx, -o.ny, optTag(o), 'rm');
  if (o.id && maatOn()) {
    const ux = (o.x2 - o.x1) / (L || 1), uy = (o.y2 - o.y1) / (L || 1);
    for (const [ex, ey, sg] of [[o.x1, o.y1, -1], [o.x2, o.y2, 1]]) {
      const px = ex + o.nx * (o.o2 + 15), py = ey + o.ny * (o.o2 + 15); if (sloop(o.st).vol(px + ux * sg * 20, py + uy * sg * 20)) continue; // loopt tot tegen een andere wand: geen maat nodig
      const d = rayHit(o.st, px, py, ux * sg, uy * sg); if (d != null && d > 30 && d < 12000) s2 += dimSvg({ side: 'd', d, x0: ex, y0: ey, ux: ux * sg, uy: uy * sg, nx: o.nx, ny: o.ny }, cls.includes('dim') ? 'dim' : '');
    }
  }
  return s2;
}
function startCut(w, whole, ck) {
  const e = (ck && entry(ck)) || C('wandweg'); if (!e) return; UI.cutCk = e.key;
  const ax = wallAxis(w);
  if (whole) { commitCut(w, ax, [ax.c[0] + ax.u[0] * ax.t0, ax.c[1] + ax.u[1] * ax.t0], [ax.c[0] + ax.u[0] * ax.t1, ax.c[1] + ax.u[1] * ax.t1]); return; }
  startMode({ type: 'cut', w, ax, hint: 'Klik het begin van het stuk wand dat weg gaat (Esc = annuleren)' });
}
// hoogte van een te verwijderen wanddeel: onderkant (zb) en bovenkant (zt, leeg = plafond)
const demoZ = (o) => { const sp = spaceAt(o.st, (o.x1 + o.x2) / 2 + o.nx * (o.o1 - 200), (o.y1 + o.y2) / 2 + o.ny * (o.o1 - 200)) || spaceAt(o.st, (o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2); const H = roomH(sp); const zb = Math.max(0, o.zb || 0); const zt = o.zt != null ? Math.min(o.zt, H + 400) : H; return { zb, zt: Math.max(zt, zb + 10), H, part: zb > 0 || (o.zt != null && o.zt < H) }; };
const demoHz = (o) => { const z = demoZ(o); return z.part ? `${mm(z.zb)}–${o.zt != null ? mm(z.zt) : 'plafond'} mm` : ''; };
function commitCut(w, ax, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 100) { toast('Stuk wand is korter dan 10 cm'); return; }
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; const [o1, o2] = fullThick(UI.storey, mx, my, ax.n);
  const s1 = spaceAt(UI.storey, mx + ax.n[0] * (o1 - 200), my + ax.n[1] * (o1 - 200)), s2 = spaceAt(UI.storey, mx + ax.n[0] * (o2 + 200), my + ax.n[1] * (o2 + 200));
  const bnr = (s1 && s1.bnr) || (s2 && s2.bnr) || UI.bnr; if (!bnr) { toast('Deze wand ligt niet in een woning; kies eerst een bouwnummer.'); return; }
  pushUndo();
  const ce = (UI.cutCk && entry(UI.cutCk)) || C('wandweg'); UI.cutCk = null;
  const o = { id: newId(), parent: UI.childOf || null, role: 'wandweg', ck: ce ? ce.key : 'wandweg', code: ce ? ce.code : '', desc: ce ? ce.desc : ROLES.wandweg, ...(ce && ce.zb ? { zb: ce.zb } : {}), ...(ce && ce.zt ? { zt: ce.zt } : {}), kind: 'demo', bnr, st: UI.storey, room: [...new Set([s1 && s1.name, s2 && s2.name].filter(Boolean))].join(' / '), rooms: [...new Set([s1 && s1.name, s2 && s2.name].filter(Boolean))], x1: Math.round(a[0]), y1: Math.round(a[1]), x2: Math.round(b[0]), y2: Math.round(b[1]), nx: ax.n[0], ny: ax.n[1], o1, o2, lb: !!w.lb, ...(w.lbg ? { lbg: 1 } : {}), wname: w.name, mat: w.mat, d: today() };
  P.options.push(o); save(); if (UI.mode) endMode(); const mo = o.parent && optById(o.parent); select({ o: mo && mo.kind === 'group' ? mo.id : o.id });
}
function demoForm(o) {
  const L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); const its = itemsOnDemo(o); const nm = naamKort(o.wname);
  return `<div class="selh"><svg viewBox="0 0 30 18" class="r"><rect x="1" y="3" width="28" height="12" fill="#fff" stroke="currentColor" stroke-dasharray="3 2"/><path d="M1 3L29 15M29 3L1 15" stroke="currentColor"/></svg><div><b>${esc(lbl({ code: optCode(o) }))}${esc(optDesc(o))}</b><small>bnr ${esc(o.bnr)} · ${esc(o.room || '')} · lengte ${mm(L)} mm · dikte ${Math.round(o.o2 - o.o1)} mm</small></div></div>
  <p class="muted">${esc(nm)}${o.lb ? ` · <b class="danger">${o.lbg ? 'waarschijnlijk dragende wand' : 'dragende wand'}</b>: alleen na akkoord constructeur` : ''}</p>
  ${its.length ? `<p class="has">${its.length} elektrapunt(en) op dit stuk wand. Leg daarvoor verplaatsen of vervalt vast.</p>` : ''}
  <div class="frm"><label class="wide">Lengte (mm)<input type="number" step="10" min="100" value="${Math.round(L)}" data-of="dlen" data-id="${o.id}"></label>
  <label>Onderkant (mm +vl)<input type="number" step="10" min="0" value="${o.zb || ''}" placeholder="vloer" data-of="zb" data-id="${o.id}"></label>
  <label>Bovenkant (mm +vl)<input type="number" step="10" min="0" value="${o.zt ?? ''}" placeholder="plafond" data-of="zt" data-id="${o.id}"></label>
  <p class="muted wide" style="margin:0 0 8px">${demoHz(o) ? 'Sparing / deels: ' + demoHz(o) + '. De rest van de wand blijft staan.' : 'De hele hoogte vervalt. Vul onderkant of bovenkant in voor een sparing of een verlaagde wand.'}</p>
  <label class="wide">Nieuwe naam samengevoegde ruimte<input type="text" value="${esc(o.newRoom || '')}" placeholder="bijv. ${esc((o.rooms || String(o.room || '').split(' / ')).join(' + '))}" data-of="newRoom" data-id="${o.id}" maxlength="60"></label>
  <label class="wide">Opmerking<input type="text" value="${esc(o.note || '')}" data-of="note" data-id="${o.id}" maxlength="120"></label></div>
  ${!o.parent && CAT.some((e) => e.role === 'groep') ? `<div class="mkg"><label>Onderdeel maken van<select id="mkg-${o.id}">${CAT.filter((e) => e.role === 'groep').map((e) => `<option value="${esc(e.key)}">${esc(lbl(e) + e.desc)}</option>`).join('')}</select></label><button data-mkgroup="${o.id}">Samengestelde optie maken</button></div>` : ''}
  <div class="acts"><button class="danger" data-oact="del" data-id="${o.id}">Sloopoptie verwijderen${kidsOf(o.id).length ? ' (met kind-opties)' : ''}</button></div>
  ${famHtml(o)}`;
}
/* ---------- maatvoering aan optiesymbolen ---------- */
const maatOn = () => P.maat !== false;
const isFree = (o) => /^vloerpot/.test(o.sym || '');
// sparing bijgeknipt op de dikte van de wand waar hij in zit: in het model steekt een sparing soms ver de kamer in, en dan zou een maat daar stoppen
const OPWAND = new WeakMap();
function opInWand(L, op) {
  if (OPWAND.has(op)) return OPWAND.get(op); const r = minRect2(op), b = bb(op); let best = null;
  const span = (p, u) => { let a = Infinity, z = -Infinity; for (const q of p) { const v = q[0] * u[0] + q[1] * u[1]; if (v < a) a = v; if (v > z) z = v; } return [a, z]; };
  for (const u of [[r.ux, r.uy], [-r.uy, r.ux]]) { const n = [-u[1], u[0]], ou = span(op, u), on = span(op, n); let n0 = Infinity, n1 = -Infinity, w8 = 0;
    for (const w of L.walls) { if (w.bb[2] < b[0] - 60 || w.bb[0] > b[2] + 60 || w.bb[3] < b[1] - 60 || w.bb[1] > b[3] + 60) continue; const a = wandAs(w).u; if (Math.abs(a[0] * u[0] + a[1] * u[1]) < 0.99) continue;
      const wu = span(w.poly, u), wn = span(w.poly, n); if (on[0] > wn[0] + 20 || on[1] < wn[1] - 20 || wu[0] - 60 > ou[1] || wu[1] + 60 < ou[0]) continue;
      n0 = Math.min(n0, wn[0]); n1 = Math.max(n1, wn[1]); w8 += (1 + Math.max(0, Math.min(wu[1], ou[1]) - Math.max(wu[0], ou[0]))) * (wn[1] - wn[0]); }
    if (w8 > 0 && n1 - n0 < 700 && (!best || w8 > best.w8)) best = { w8, p: [[ou[0], n0], [ou[1], n0], [ou[1], n1], [ou[0], n1]].map(([a, c]) => [u[0] * a + n[0] * c, u[1] * a + n[1] * c]) }; }
  const p = best ? best.p : r.t < 700 ? op : null; OPWAND.set(op, p); return p; // null: geen sparing van een deur of raam, bijv. een uitgespaarde voorzetwand
}
// afstand langs een straal tot de eerste wand (bestaand of nieuw getekend)
function rayHit(key, x, y, dx, dy, max = 15000) {
  const L = G.by[key]; if (!L) return null; let best = max; const S = sloop(key);
  const test = (p, w) => { for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ax = p[j][0], ay = p[j][1], ex = p[i][0] - ax, ey = p[i][1] - ay; const den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue; const t = ((ax - x) * ey - (ay - y) * ex) / den, u = ((ax - x) * dy - (ay - y) * dx) / den; if (t > 1 && t < best && u >= 0 && u <= 1 && !(w && (S.d.length || S.dv) && S.weg(w, x + dx * t, y + dy * t))) best = t; } };
  const minX = Math.min(x, x + dx * max), maxX = Math.max(x, x + dx * max), minY = Math.min(y, y + dy * max), maxY = Math.max(y, y + dy * max);
  for (const w of L.walls) { const q = w.bb; if (q[2] < minX || q[0] > maxX || q[3] < minY || q[1] > maxY) continue; test(w.poly, w); }
  for (const e of S.kops) test([[e.x1, e.y1], [e.x2, e.y2]]); // kopse kant van een wand die deels blijft staan
  for (const o of optWalls(key)) test(wallPoly(o));
  // kozijn van een deur in een haakse wand telt ook als eindpunt (de maat loopt niet door de deuropening)
  for (const { poly: op, d } of doorOps(L)) { const q0 = bb(S.dv ? schuifPoly(key, op) : op); if (q0[2] < minX || q0[0] > maxX || q0[3] < minY || q0[1] > maxY) continue; const poly0 = opInWand(L, op); if (!poly0) continue; const poly = S.dv ? schuifPoly(key, poly0) : poly0, q = bb(poly); if (doorDicht(key, d.key) || (S.d.length && S.strook((q[0] + q[2]) / 2, (q[1] + q[3]) / 2))) continue; test(poly); }
  return best < max ? best : null;
}
// maten van een optie: links/rechts langs de wand (gezien vanuit de kamer), of haaks op twee wanden bij een vloerpot
function dimsFor(o) {
  if (!(o.kind === 'add' || o.kind === 'move' || o.kind === 'raam') || (o.dim || 'both') === 'none') return [];
  const out = [];
  if (isFree(o)) {
    const ang = (G.by[o.st] || {}).ang || 0; const u = [Math.cos(ang), Math.sin(ang)], v = [-u[1], u[0]];
    for (const ax of [u, v]) { const a = rayHit(o.st, o.x, o.y, ax[0], ax[1]), b = rayHit(o.st, o.x, o.y, -ax[0], -ax[1]); const pick = a != null && (b == null || a <= b) ? [a, ax] : b != null ? [b, [-ax[0], -ax[1]]] : null; if (pick) out.push({ side: ax === u ? 'x' : 'y', d: pick[0], x0: o.x, y0: o.y, ux: pick[1][0], uy: pick[1][1], nx: -pick[1][1], ny: pick[1][0], free: 1 }); }
    return out;
  }
  const n = [o.dx, o.dy], right = [o.dy, -o.dx], left = [-o.dy, o.dx]; const x0 = o.x + n[0] * 15, y0 = o.y + n[1] * 15;
  const mode = o.dim || 'both'; const kops = sloop(o.st).kops;
  // tot de eerstvolgende wand, of tot het einde van de wand zelf als die daar is afgekort
  const maat = (r) => { let d = rayHit(o.st, x0, y0, r[0], r[1]); for (const e of kops) if (e.nx * r[0] + e.ny * r[1] > 0.99) for (const [x, y] of [[e.x1, e.y1], [e.x2, e.y2]]) { const t = (x - o.x) * r[0] + (y - o.y) * r[1]; if (Math.abs((x - o.x) * n[0] + (y - o.y) * n[1]) < 10 && t > 1 && (d == null || t < d)) d = t; } return d; };
  if (mode === 'both' || mode === 'left') { const d = maat(left); if (d != null) out.push({ side: 'left', d, x0: o.x, y0: o.y, ux: left[0], uy: left[1], nx: n[0], ny: n[1] }); }
  if (mode === 'both' || mode === 'right') { const d = maat(right); if (d != null) out.push({ side: 'right', d, x0: o.x, y0: o.y, ux: right[0], uy: right[1], nx: n[0], ny: n[1] }); }
  return out;
}
function measSvg(a, b, cls = '') {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) return ''; const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
  return dimSvg({ d: L, x0: a[0], y0: a[1], ux, uy, nx: -uy, ny: ux, free: 1 }, 'meet' + cls);
}
function dimSvg(dm, cls) {
  const k = K(); const off = dm.free ? 0 : k * 15; const ext = k * 3;
  const ax = dm.x0 + dm.nx * off, ay = dm.y0 + dm.ny * off, bx = ax + dm.ux * dm.d, by = ay + dm.uy * dm.d;
  const ex = dm.x0 + dm.ux * dm.d, ey = dm.y0 + dm.uy * dm.d; const tk = k * 3;
  const tick = (x, y) => { const tx = (dm.ux + dm.nx) * tk / 1.414, ty = (dm.uy + dm.ny) * tk / 1.414; return `M${Math.round(x - tx)} ${Math.round(y - ty)}L${Math.round(x + tx)} ${Math.round(y + ty)}`; };
  let d = `M${Math.round(ax)} ${Math.round(ay)}L${Math.round(bx)} ${Math.round(by)}${tick(ax, ay)}${tick(bx, by)}`;
  if (!dm.free) d += `M${Math.round(ex)} ${Math.round(ey)}L${Math.round(bx + dm.nx * ext)} ${Math.round(by + dm.ny * ext)}`;
  let ang = Math.atan2(dm.uy, dm.ux) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
  const mx = (ax + bx) / 2 + dm.nx * k * 4, my = (ay + by) / 2 + dm.ny * k * 4;
  return `<g class="maat ${cls}"><path d="${d}"/><text x="${Math.round(mx)}" y="${Math.round(my)}" font-size="${Math.round(k * 7.5)}" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${Math.round(mx)} ${Math.round(my)})">${Math.round(dm.d)}</text></g>`;
}
function setDim(o, side, v) {
  const cur = dimsFor({ ...o, dim: 'both' }).find((q) => q.side === side); if (!cur || isNaN(v)) return;
  const delta = cur.d - v; o.x = Math.round(o.x + cur.ux * delta); o.y = Math.round(o.y + cur.uy * delta);
}
/* ---------- samengestelde optie (moeder zonder eigen tekening) ---------- */
function groupSvg(o, cls, attr) {
  const k = K(); const txt = optTag(o); const w = (txt.length * 5.6 + 12) * k, h = 15 * k;
  return `<g class="grp ${cls}"${attr}><rect class="hitg" x="${Math.round(o.x - w / 2)}" y="${Math.round(o.y - h / 2)}" width="${Math.round(w)}" height="${Math.round(h)}" rx="${Math.round(k * 3)}"/><text x="${Math.round(o.x)}" y="${Math.round(o.y + h * 0.3)}" font-size="${Math.round(k * 9)}" text-anchor="middle">${esc(txt)}</text><text class="gd" x="${Math.round(o.x)}" y="${Math.round(o.y + h * 1.25)}" font-size="${Math.round(k * 7)}" text-anchor="middle">${esc(optDesc(o))}</text></g>`;
}
/* ---------- afdekraam als hoofdoptie: componenten (kinderen) in de vakken ----------
   Vakken 71 mm hart op hart; horizontaal langs de wand (vak 1 links gezien vanuit de kamer) of verticaal (vak 1 boven).
   Kind 'add' = nieuw component met eigen optie en prijs; kind 'raamitem' = bestaand punt uit het model, telt niet als losse verplaatsing. */
const RAAM_STEP = 71;
const raamKids = (r) => P.options.filter((q) => q.parent === r.id && q.inRaam);
function raamSlotPos(r, i) {
  const n = r.n || 2, s = (i - (n - 1) / 2) * RAAM_STEP;
  if (r.dir === 'v') return { x: r.x, y: r.y, h: Math.round((r.h || 0) - s) };
  return { x: Math.round(r.x - r.dy * s), y: Math.round(r.y + r.dx * s), h: r.h };
}
function raamSync() {
  for (const r of P.options) { if (r.kind !== 'raam') continue; r.sym = 'raam-' + (r.n || 2);
    // componenten schuiven op tot ze naast elkaar passen (een dubbele wcd neemt twee vakken in); past het niet, dan wordt het raam groter
    const ks = raamKids(r).sort((p, q) => p.slot - q.slot); let vrij = 0; for (const c of ks) { c.slot = Math.max(c.slot, vrij); vrij = c.slot + raamVak(c.sym); }
    if (vrij > (r.n || 2)) { let eind = Math.min(5, Math.max(r.n || 2, ks.reduce((s, c) => s + raamVak(c.sym), 0))); r.n = eind; for (const c of ks.slice().reverse()) { const v = raamVak(c.sym); if (c.slot + v > eind) c.slot = Math.max(0, eind - v); eind = c.slot; } r.sym = 'raam-' + r.n; }
    for (const c of ks) { const p = raamSlotPos(r, c.slot + (raamVak(c.sym) - 1) / 2); Object.assign(c, { x: p.x, y: p.y, h: p.h, dx: r.dx, dy: r.dy, st: r.st, bnr: r.bnr, room: r.room }); } }
}
// aantal vakken dat een component inneemt: een dubbele wcd heeft twee inzetten naast elkaar
function raamVak(sym) { return sym === 'wcd-3' ? 3 : /^(wcd-2|wcd-2x|wcd-2v|wcd-sch|sch-1x2)$/.test(sym || '') ? 2 : 1; }
function raamBezet(r) { const s = new Set(); for (const c of raamKids(r)) for (let i = 0; i < raamVak(c.sym); i++) s.add(c.slot + i); return s; }
function raamFree(r, v = 1) { const s = raamBezet(r), n = r.n || 2; for (let i = 0; i + v <= n; i++) { let k = 0; while (k < v && !s.has(i + k)) k++; if (k === v) return i; } return -1; }
// plek voor een component van v vakken: het gekozen vak, anders het eerste vrije stuk, anders een groter raam (tot 5-voudig)
function raamPlek(r, slot, v) { const s = raamBezet(r), n = r.n || 2; let k = 0; while (k < v && slot + k < n && !s.has(slot + k)) k++; if (k === v) return slot; const f = raamFree(r, v); if (f >= 0) return f; const e = Math.max(-1, ...s) + 1; if (e + v > 5) { toast('Het afdekraam heeft daar geen plek voor (maximaal 5 vakken).'); return -1; } r.n = Math.max(n, e + v); return e; }
function raamAddNew(rid, slot, ck) {
  const r = optById(rid), e = entry(ck); if (!r || !e) return; pushUndo();
  const sym = e.sym === 'DUBBEL' ? dubbel() : e.sym; slot = raamPlek(r, slot, raamVak(sym)); if (slot < 0) { UI.undo.pop(); return; }
  P.options.push({ id: newId(), parent: r.id, inRaam: 1, slot, role: 'add', ck: e.key, code: nextCode(e, r.bnr) || e.code, desc: e.desc, kind: 'add', sym, bnr: r.bnr, st: r.st, room: r.room, x: r.x, y: r.y, dx: r.dx, dy: r.dy, h: r.h, hStd: r.h, ag: !!e.ag, tbv: '', bw: r.bw, bwWhy: r.bwWhy, lb: r.lb, ext: r.ext, d: today() });
  save(); select({ o: r.id });
}
function raamAddItem(rid, slot, uid, noUndo) {
  const r = optById(rid), it = G.items.get(uid); if (!r || !it) return; if (!noUndo) pushUndo();
  slot = raamPlek(r, slot, raamVak(it.kind)); if (slot < 0) { if (!noUndo) UI.undo.pop(); return; }
  metPunt(uid, { id: newId(), parent: r.id, inRaam: 1, slot, role: 'raamitem', kind: 'raamitem', ref: uid, sym: it.kind, desc: 'Bestaand punt in afdekraam', bnr: r.bnr, st: r.st, room: r.room, x: r.x, y: r.y, dx: r.dx, dy: r.dy, h: r.h, d: today() });
  save(); select({ o: r.id });
}
function makeRaam(def, pl, extra = {}) {
  const sp = spaceAt(UI.storey, pl.x, pl.y); const bnr = (sp && sp.bnr) || UI.bnr; if (!bnr) { toast('Klik binnen een woning, of kies eerst een bouwnummer.'); return null; }
  const f = wallFlags(pl.w); const bwr = bwAt(UI.storey, pl.x, pl.y, pl.dx, pl.dy, pl.w);
  const o = { id: newId(), parent: UI.childOf || null, role: 'raam', ck: def.key, code: nextCode(def, bnr) || def.code, desc: def.desc, kind: 'raam', n: 2, dir: 'h', sym: 'raam-2', bnr, st: UI.storey, room: sp ? sp.name : '', x: Math.round(pl.x), y: Math.round(pl.y), dx: pl.dx, dy: pl.dy, h: def.h ?? 300, hStd: def.h ?? 300, bw: bwr.bw, bwWhy: bwr.why, lb: f.lb, ext: f.ext, d: today(), ...extra };
  P.options.push(o); return o;
}
// bestaand punt in een afdekraam zetten: in een raam vlakbij met een vrij vak, anders een nieuw raam om het punt heen
function itemToRaam(uid) {
  const it = G.items.get(uid); const def = CAT.find((e) => e.role === 'raam'); if (!it || !def) return;
  const near = P.options.find((r) => r.kind === 'raam' && r.st === it.st && Math.hypot(r.x - it.x, r.y - it.y) < 400 && Math.abs((r.h || 0) - (it.h || 0)) < 400 && raamFree(r, raamVak(it.kind)) >= 0);
  if (near) { raamAddItem(near.id, raamFree(near, raamVak(it.kind)), uid); return; }
  pushUndo(); const prevSt = UI.storey; UI.storey = it.st;
  const r = makeRaam(def, { x: it.x, y: it.y, dx: it.dx, dy: it.dy, w: it.wall }, { h: it.h, hStd: it.h, n: Math.min(5, raamVak(it.kind) + 1) }); UI.storey = prevSt; if (!r) { UI.undo.pop(); return; }
  raamAddItem(r.id, 0, uid, true);
}
function raamSvg(o, cls, attr) {
  const k = K(); const n = o.n || 2; const th = Math.atan2(o.dx, -o.dy); const c = Math.cos(th), sn = Math.sin(th); const step = 24;
  const kids = raamKids(o); let s = `<g class="${cls} oraam"${attr}><g transform="translate(${Math.round(o.x)} ${Math.round(o.y)}) rotate(${(th * 180 / Math.PI).toFixed(1)}) scale(${k})"><rect class="hit" x="${-n * step / 2 - 2}" y="-26" width="${n * step + 4}" height="30"/><rect class="rframe" x="${-n * step / 2}" y="-25" width="${n * step}" height="27" rx="2"/>`;
  const vol = raamBezet(o); for (let i = 0; i < n; i++) if (!vol.has(i)) { const lx = (i - (n - 1) / 2) * step; s += `<rect class="rblind" x="${lx - 5}" y="-15" width="10" height="10" rx="1"/>`; }
  s += '</g>';
  for (const q of kids) { const lx = (q.slot + (raamVak(q.sym) - 1) / 2 - (n - 1) / 2) * step; s += symG(q.sym, o.x + k * lx * c, o.y + k * lx * sn, o.dx, o.dy, 'opt' + (q.kind === 'raamitem' ? ' rexist' : ''), {}); }
  if (o.dir === 'v') { const lx = n * step / 2 + 7; s += `<text class="lab" x="${Math.round(o.x + k * lx * c)}" y="${Math.round(o.y + k * lx * sn)}" font-size="${k * 6}" text-anchor="middle">vert.</text>`; }
  return s + '</g>';
}
function raamForm(o) {
  const n = o.n || 2; const kids = raamKids(o); const L = G.by[o.st];
  const adds = CAT.filter((e) => e.role === 'add' && !e.free && !/^(vloerpot|pv-|ev|cee|gk|lp-buiten|aard|gong|vf)/.test(e.sym || ''));
  const taken = new Set(P.options.filter((q) => q.ref).map((q) => q.ref));
  const near = (L ? L.items : []).filter((it) => !it.ceil && it.kind !== 'ignore' && (it.wcd || it.sw || /^(data|cai|ll|th|wtw|co2|sch)/.test(it.kind)) && !taken.has(it.uid) && Math.hypot(it.x - o.x, it.y - o.y) < 2500).sort((p, q) => Math.hypot(p.x - o.x, p.y - o.y) - Math.hypot(q.x - o.x, q.y - o.y)).slice(0, 12);
  const slot = (i) => { const c = kids.find((q) => q.slot <= i && i < q.slot + raamVak(q.sym)); if (c && c.slot !== i) return '';
    if (c) return `<li><b>Vak ${i + 1}${raamVak(c.sym) > 1 ? '–' + (i + raamVak(c.sym)) : ''}</b> <svg viewBox="-16 -22 32 26" width="22" height="18"><use href="#s-${c.sym}"/></svg> ${esc(c.kind === 'raamitem' ? (NAMES[c.sym] || c.sym) + ' (bestaand punt)' : lbl({ code: optCode(c) }) + optDesc(c))} <button type="button" class="lnk danger" data-rkid="${esc(c.id)}">uit het raam</button></li>`;
    return `<li><b>Vak ${i + 1}</b> blindplaat <select data-rslot="${i}" data-id="${o.id}"><option value="">+ component in dit vak…</option>${adds.length ? `<optgroup label="Nieuw component (optie uit de lijst)">${adds.map((e) => `<option value="n:${esc(e.key)}">${esc(lbl(e) + e.desc)}${e.price ? ' (' + eur(e.price) + ')' : ''}</option>`).join('')}</optgroup>` : ''}${near.length ? `<optgroup label="Bestaand punt in de buurt">${near.map((it) => `<option value="u:${esc(it.uid)}">${esc(NAMES[it.kind] || it.kind)} · ${Math.round(Math.hypot(it.x - o.x, it.y - o.y))} mm · h=${it.h}</option>`).join('')}</optgroup>` : ''}</select></li>`; };
  return `<div class="selh"><svg viewBox="-20 -22 40 26"><use href="#s-raam-${n}"/></svg><div><b>${esc(lbl({ code: optCode(o) }))}${esc(optDesc(o))}</b><small>bnr ${esc(o.bnr)}${o.room ? ' · ' + esc(o.room) : ''} · afdekraam ${n}-voudig${o.dir === 'v' ? ', verticaal' : ''} · telt 1× in de berekening</small></div></div>
  <div class="fields"><label>Vakken<select data-of="rn" data-id="${o.id}">${[1, 2, 3, 4, 5].map((v) => `<option value="${v}" ${v === n ? 'selected' : ''} ${v < Math.max(1, ...kids.map((q) => q.slot + raamVak(q.sym))) ? 'disabled' : ''}>${v}-voudig</option>`).join('')}</select></label>
  <label>Richting<select data-of="rdir" data-id="${o.id}"><option value="h" ${o.dir !== 'v' ? 'selected' : ''}>horizontaal</option><option value="v" ${o.dir === 'v' ? 'selected' : ''}>verticaal</option></select></label>
  <label>Hoogte hart raam (mm +vl)<input type="number" step="10" min="0" max="3000" value="${o.h}" data-of="h" data-id="${o.id}"></label></div>
  <ul class="rslots">${Array.from({ length: n }, (_, i) => slot(i)).join('')}</ul>
  ${raamFree(o) < 0 && n < 5 ? `<p class="muted">Het raam is vol. <button type="button" class="lnk" data-rgrow="${o.id}">Eén vak erbij (${n + 1}-voudig)</button></p>` : ''}
  <p class="muted">Een leeg vak krijgt een blindplaat; een dubbele wcd neemt twee vakken in. Een bestaand punt schuift in het vak; de oude plek wordt rood. Dat telt niet als losse verplaatsing.</p>
  <div class="acts"><button data-oact="rre" data-id="${o.id}">Raam opnieuw plaatsen</button><button class="danger" data-oact="rdel" data-id="${o.id}">Optie verwijderen</button></div>`;
}
function makeGroup(def, x, y, kidId) {
  const sp = spaceAt(UI.storey, x, y); const bnr = (sp && sp.bnr) || UI.bnr; if (!bnr) { toast('Klik in een woning, of kies eerst een bouwnummer.'); return null; }
  pushUndo(); const o = { id: newId(), parent: null, role: 'groep', ck: def.key, code: def.code, desc: def.desc, kind: 'group', incl: true, bnr, st: UI.storey, room: sp ? sp.name : '', x: Math.round(x), y: Math.round(y), d: today() };
  P.options.push(o); if (kidId) { const k = optById(kidId); if (k) { k.parent = o.id; k.bnr = o.bnr; } }
  save(); return o;
}
// wat er bij een samengestelde optie nog geregeld moet worden: punten en deuren op de te verwijderen wand, en deuren die dicht kunnen
function groupSuggest(g) {
  const all = new Set([g.id, ...descendants(g.id)]); const kids = P.options.filter((q) => all.has(q.id));
  const demos = kids.filter((q) => q.kind === 'demo'); const L = G.by[g.st]; const out = { items: [], wallDoors: [], roomDoors: [] }; if (!L) return out;
  const taken = new Set(P.options.filter((q) => q.ref).map((q) => q.ref));
  for (const d of demos) for (const it of itemsOnDemo(d)) if (!taken.has(it.uid) && it.kind !== 'ignore' && !out.items.some((q) => q.it === it)) out.items.push({ it, d });
  const onDemo = (fr) => demos.some((d) => { const p = demoPoly(d); return pip(fr.c[0], fr.c[1], p) || polyDist(fr.c[0], fr.c[1], p) < 120; });
  const rooms = new Set(demos.flatMap((d) => d.rooms || []).concat(g.room ? [g.room] : []));
  const sps = (L.spaces || []).filter((s) => s.bnr === g.bnr && rooms.has(s.name));
  for (const d of L.doors || []) { if (d.t !== 'd' || taken.has(d.key) || doorRm(g.st, d.key) || doorOpt(g.st, d.key)) continue; const fr = doorFrame(L, d); if (!fr) continue;
    if (onDemo(fr)) { out.wallDoors.push(d); continue; }
    const inR = (x, y) => sps.some((s) => pip(x, y, s.poly)); if (inR(fr.c[0] + fr.n[0] * 600, fr.c[1] + fr.n[1] * 600) || inR(fr.c[0] - fr.n[0] * 600, fr.c[1] - fr.n[1] * 600)) out.roomDoors.push(d); }
  return out;
}
function groupSuggestHtml(g) {
  const s = groupSuggest(g); const demos = descendants(g.id).map(optById).filter((q) => q && q.kind === 'demo');
  const dn = (d) => naamKort(d.name || 'deur');
  const hasGat = CAT.some((q) => q.role === 'deurgat'), hasWeg = CAT.some((q) => q.role === 'deurweg');
  let h = '<h4 class="subh">Voorstellen</h4><p class="muted">De koper bepaalt wat bij deze optie hoort. Een voorstel wordt pas een kind-optie als je erop klikt. Andere kind-opties voeg je toe onder Moeder-kind.</p>';
  if (!demos.length) h += `<p class="muted">Voeg het stuk wand toe dat vervalt: klik op <b>+ Kind-optie toevoegen</b> en daarna op de wand (Wand verwijderen). De app stelt dan voor wat er met de punten en deuren moet gebeuren.</p>`;
  if (s.items.length) h += `<p><b>Elektrapunten op de wand die vervalt</b></p><ul class="gsug">${s.items.map(({ it }) => `<li><svg viewBox="-16 -22 32 26" width="22" height="18"><use href="#s-${it.kind}"/></svg> ${esc(NAMES[it.kind] || it.kind)}${it.room ? ' · ' + esc(it.room) : ''} <span class="acts2"><button type="button" class="lnk" data-gmv="${esc(g.id)}" data-u="${esc(it.uid)}">Verplaatsen</button><button type="button" class="lnk danger" data-grm="${esc(g.id)}" data-u="${esc(it.uid)}">Vervalt</button></span></li>`).join('')}</ul>`;
  if (s.wallDoors.length) h += `<p><b>Deur in de wand die vervalt</b></p><ul class="gsug">${s.wallDoors.map((d) => `<li>${esc(dn(d))} <span class="acts2">${hasWeg ? `<button type="button" class="lnk danger" data-gdoor="${esc(g.id)}" data-key="${esc(d.key)}">Deur en kozijn vervallen</button>` : '<span class="muted">geen optie deur verwijderen in de lijst</span>'}</span></li>`).join('')}</ul>`;
  if (s.roomDoors.length && demos.length) h += `<p><b>Deur die kan vervallen</b> <span class="muted">(na samenvoegen is er vaak één te veel)</span></p><ul class="gsug">${s.roomDoors.map((d) => `<li>${esc(dn(d))} <span class="acts2">${hasWeg ? `<button type="button" class="lnk" data-gdicht="${esc(g.id)}" data-key="${esc(d.key)}">Deur verwijderen (deurgat dicht)</button>` : '<span class="muted">geen optie deur verwijderen in de lijst</span>'}</span></li>`).join('')}</ul>`;
  if (demos.length && !s.items.length && !s.wallDoors.length) h += '<p class="muted">Op de wand die vervalt staan geen elektrapunten of deuren meer zonder keuze.</p>';
  return h;
}
function groupForm(o) {
  return `<div class="selh"><svg viewBox="0 0 30 18" class="r"><rect x="2" y="3" width="26" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><div><b>${esc(lbl({ code: optCode(o) }))}${esc(optDesc(o))}</b><small>bnr ${esc(o.bnr)} · ${esc(o.room || '')} · samengestelde optie</small></div></div>
  <label class="ck"><input type="checkbox" ${o.incl !== false ? 'checked' : ''} data-of="incl" data-id="${o.id}"> Onderdelen zitten in de prijs van deze optie</label>
  <div class="frm"><label class="wide">Opmerking<input type="text" value="${esc(o.note || '')}" data-of="note" data-id="${o.id}" maxlength="120"></label></div>
  ${groupSuggestHtml(o)}
  ${famHtml(o)}
  <div class="acts"><button class="danger" data-oact="del" data-id="${o.id}">Optie verwijderen${kidsOf(o.id).length ? ' (met onderdelen)' : ''}</button></div>`;
}
/* ---------- wanduitslag (aanzicht van een wandvlak vanuit de kamer) ---------- */
const BBOX = new WeakMap(); // omsluitende rechthoek per vorm, voor snel overslaan
// wandvlak bepalen: dichtstbijzijnde vrije wandzijde bij het klikpunt; links → rechts gezien vanuit de kamer
function faceAt(key, x, y) {
  const sn = snap(key, x, y, 1500); if (!sn) return null;
  let e = null, bd = Infinity;
  for (const q of sloop(key).edges) { const d = segDist(sn.x, sn.y, q.x1, q.y1, q.x2, q.y2)[0]; if (d < bd) { bd = d; e = q; } }
  let ex = null; if (!e || bd > 5) for (const o of optWalls(key)) for (const z of nieuweZijden(o)) { const d = segDist(sn.x, sn.y, z.x1, z.y1, z.x2, z.y2)[0]; if (d < bd) { bd = d; ex = z; } }
  const q = ex || e; if (!q) return null;
  return faceFromEdge(key, q, ex ? null : { x: sn.x, y: sn.y });
}
// hoe dik is de wand naast een deur: [van, tot] langs de normaal van het kozijn. Sluit er naast de deur een haakse wand aan, dan is daar geen dikte te meten: dan telt een plek iets verderop
function deurDikte(L, f) {
  const inW = (x, y) => L.walls.some((w) => x >= w.bb[0] && x <= w.bb[2] && y >= w.bb[1] && y <= w.bb[3] && pip(x, y, w.poly)), l = [];
  for (const v of [60, 20, 150, 270]) for (const s of [1, -1]) for (const d of [0, 60, -60, 120, -120]) { if (Math.abs(d) > f.th / 2) continue; const x = f.c[0] + f.t[0] * s * (f.hw + v) + f.n[0] * d, y = f.c[1] + f.t[1] * s * (f.hw + v) + f.n[1] * d; if (!inW(x, y)) continue;
    let [a, b] = dikteOp(L, x, y, f.n); a += 3; b -= 3; const fijn = (wel, niet) => { for (let k = 0; k < 7; k++) { const m = (wel + niet) / 2; if (inW(x + f.n[0] * m, y + f.n[1] * m)) wel = m; else niet = m; } return wel; }; a = fijn(a, a - 5); b = fijn(b, b + 5); l.push([a + d, b + d]); break; }
  const m = Math.min(...l.map((q) => q[1] - q[0]).filter((q) => q > 30)), z = l.find((q) => q[1] - q[0] > 30 && q[1] - q[0] <= m + 60); return z && z[1] - z[0] < f.th + 200 ? z : [-f.th / 2, f.th / 2];
}
// deuropeningen als vlak, zo diep als de wand waar ze in zitten (alleen de deuren in een wand die haaks op de gevraagde richting staat)
const DEURVAK = new WeakMap();
function deurVakken(key, ux, uy) {
  const L = G.by[key]; if (!L) return []; let l = DEURVAK.get(L);
  if (!l) { l = []; for (const d of L.doors || []) { const f = d.t === 'd' && doorFrame(L, d); if (!f || f.hw > 1500) continue; const [a, b] = deurDikte(L, f); if (b - a > 500) continue; l.push({ poly: [[-1, a], [1, a], [1, b], [-1, b]].map(([s, m]) => [f.c[0] + f.t[0] * s * f.hw + f.n[0] * m, f.c[1] + f.t[1] * s * f.hw + f.n[1] * m]), t: f.t, c: f.c }); } DEURVAK.set(L, l); }
  const S = sloop(key); return l.filter((v) => Math.abs(v.t[0] * ux + v.t[1] * uy) < 0.5 && !(S.d.length && S.strook(v.c[0], v.c[1])));
}
// zichtbare stukken van een wandvlak: tussen de wanden die er haaks tegenaan staan (binnenwanden)
function edgeIntervals(key, q) {
  const L = G.by[key]; const len = Math.hypot(q.x2 - q.x1, q.y2 - q.y1); if (!L || len < 1) return [[0, len]];
  const ux = (q.x2 - q.x1) / len, uy = (q.y2 - q.y1) / len; const qb = bb([[q.x1, q.y1], [q.x2, q.y2]]); const S = sloop(key);
  const dicht = L.walls.filter((w) => w !== q.w && !(w.bb[2] < qb[0] - 100 || w.bb[0] > qb[2] + 100 || w.bb[3] < qb[1] - 100 || w.bb[1] > qb[3] + 100)), nieuw = optWalls(key).map(wallPoly);
  const step = 20, n = Math.max(1, Math.ceil(len / step)), vrij = (t) => { const x = q.x1 + ux * t + q.nx * 30, y = q.y1 + uy * t + q.ny * 30; return !dicht.some((w) => pip(x, y, w.poly) && !(S.d.length && S.weg(w, x, y))) && !nieuw.some((p) => pip(x, y, p)); };
  const free = Array.from({ length: n + 1 }, (_, k) => vrij(Math.min(len, k * step))), grens = (wel, niet) => { for (let i = 0; i < 6; i++) { const m = (wel + niet) / 2; if (vrij(m)) wel = m; else niet = m; } return Math.round(wel); }; // op de millimeter
  const out = []; let s0 = null;
  for (let k = 0; k <= n; k++) { if (free[k] && s0 === null) s0 = k; if ((!free[k] || k === n) && s0 !== null) { const e = free[k] ? k : k - 1; const t0 = s0 === 0 ? 0 : grens(s0 * step, (s0 - 1) * step), t1 = e === n ? len : grens(e * step, Math.min(len, (e + 1) * step)); if (t1 - t0 > 150) out.push([Math.max(0, t0), Math.min(len, t1)]); s0 = null; } }
  return out.length ? out : [[0, len]];
}
// waar in de lijn van een wandvlak een deur of raam zit: [van, tot] langs de lijn, vanaf het begin van q
function kozijnenInLijn(L, q, ux, uy, key) {
  const weg = key ? deurenWeg(key) : []; // een verplaatste deur staat op zijn nieuwe plek
  const uit = []; for (const d of L.doors || []) { let b = BBOX.get(d.poly); if (!b) BBOX.set(d.poly, b = bb(d.poly)); if (Math.abs(((b[0] + b[2]) / 2 - q.x1) * q.nx + ((b[1] + b[3]) / 2 - q.y1) * q.ny) > 1500) continue;
    if (d.t === 'd') { const fr = doorFrame(L, d); if (!fr || Math.abs(fr.t[0] * ux + fr.t[1] * uy) < 0.99 || Math.abs((fr.c[0] - q.x1) * q.nx + (fr.c[1] - q.y1) * q.ny) > 400) continue; const w = weg.find((v) => v.d === d), a = (fr.c[0] - q.x1) * ux + (fr.c[1] - q.y1) * uy + (w ? w.o.dv * (fr.t[0] * ux + fr.t[1] * uy) : 0); uit.push([a - fr.hw, a + fr.hw]); continue; }
    let a0 = Infinity, a1 = -Infinity, goed = true; for (const p of weg.length ? schuifPoly(key, d.poly) : d.poly) { const n = (p[0] - q.x1) * q.nx + (p[1] - q.y1) * q.ny, a = (p[0] - q.x1) * ux + (p[1] - q.y1) * uy; if (n > 120 || n < -500) { goed = false; break; } a0 = Math.min(a0, a); a1 = Math.max(a1, a); } if (goed && a1 - a0 >= 400) uit.push([a0, a1]); }
  return uit;
}
// vullen de kozijnen samen het stuk van a tot b (hooguit 15 cm ertussen, bijv. een stijl)
const gevuld = (l, a, b) => { let t = a; for (const [p, q] of l.slice().sort((x, y) => x[0] - y[0])) { if (p > t + 150) break; t = Math.max(t, q); } return t >= b; };
function faceFromEdge(key, q, ref) {
  // alleen het stuk tussen de aansluitende binnenwanden (rond ref, of het langste stuk)
  const len = Math.hypot(q.x2 - q.x1, q.y2 - q.y1) || 1; const ux = (q.x2 - q.x1) / len, uy = (q.y2 - q.y1) / len;
  const ivs = edgeIntervals(key, q); let iv = ivs[0];
  if (Array.isArray(ref) && ref.length === 2 && typeof ref[0] === 'number' && ref[0] <= len + 1 && ivs.some((v) => v[0] === ref[0] && v[1] === ref[1])) iv = ref;
  else if (ref && ref.x != null) { const tr = (ref.x - q.x1) * ux + (ref.y - q.y1) * uy; iv = ivs.slice().sort((a, b) => Math.max(0, a[0] - tr, tr - a[1]) - Math.max(0, b[0] - tr, tr - b[1]))[0]; }
  else iv = ivs.slice().sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0];
  // doorlopen over wandvlakken in het verlengde (bijv. kopse kant van een wand die gelijk ligt met de aansluitende wand)
  const wm = (w) => (w ? w.mat || matOf(w.name) : 'overig'); let t0 = iv[0], t1 = iv[1]; const joints = []; let m0 = wm(q.w), m1 = m0; { const L2 = G.by[key], S2 = sloop(key), nw2 = optWalls(key).map(wallPoly); const used = new Set([q]), dwars = (x, y) => nw2.some((p) => pip(x, y, p)) || S2.vol(x, y); let koz = null;
    for (let it = 0; it < 8 && L2; it++) { let grew = false;
      for (const e of sloop(key).edges) { if (used.has(e) || e.nx * q.nx + e.ny * q.ny < 0.999) continue; const off = (e.x1 - q.x1) * q.nx + (e.y1 - q.y1) * q.ny; if (Math.abs(off) > 5) continue;
        const ea = (e.x1 - q.x1) * ux + (e.y1 - q.y1) * uy, eb = (e.x2 - q.x1) * ux + (e.y2 - q.y1) * uy; const e0 = Math.min(ea, eb), e1 = Math.max(ea, eb); let tolJ = 25; if (e1 < t0 - 20 || e0 > t1 + 20) { // ook over een deuropening heen (wand die bij de deur is opgeknipt)
          const g0 = e0 > t1 ? t1 : e1, g1 = e0 > t1 ? e0 : t0; if (g1 - g0 > 9000 || !gevuld(koz || (koz = kozijnenInLijn(L2, q, ux, uy, key)), g0 + 120, g1 - 120)) continue;
          // niet langs een tussenwand die naast de deur tegen deze wand staat
          let vrij = true; for (let t = g0 + 10; vrij && t < g1; t += 20) vrij = !dwars(q.x1 + ux * t + q.nx * 30, q.y1 + uy * t + q.ny * 30); if (!vrij) continue; tolJ = g1 - g0 + 60; }
        const el = Math.hypot(e.x2 - e.x1, e.y2 - e.y1) || 1; const sgn = ea <= eb ? 1 : -1; const tj = e0 > t0 ? t0 : t1; // aansluitpunt
        const jv = edgeIntervals(key, e).map(([a, b]) => sgn > 0 ? [ea + a, ea + b] : [ea - b, ea - a]).filter(([a, b]) => a <= t1 + tolJ && b >= t0 - tolJ).sort((p, q2) => Math.max(0, p[0] - t1, t0 - p[1]) - Math.max(0, q2[0] - t1, t0 - q2[1]))[0]; used.add(e); if (!jv) continue;
        const me = wm(e.w); // naad alleen tellen tussen wanden van verschillend materiaal
        if (jv[0] < t0 - 1) { if (me !== m0) joints.push(t0); m0 = me; t0 = jv[0]; grew = true; } if (jv[1] > t1 + 1) { if (me !== m1) joints.push(t1); m1 = me; t1 = jv[1]; grew = true; } void el; void tj; }
      if (!grew) break; }
    // het einde precies op de hoek: de losse vlakken zijn in stappen van ongeveer 5 cm bepaald
    if (L2) for (const z of [-1, 1]) { const e = z > 0 ? t1 : t0, door = (d) => { const x = q.x1 + ux * (e + z * d), y = q.y1 + uy * (e + z * d); return !dwars(x + q.nx * 30, y + q.ny * 30) && !dwars(x + q.nx * 8, y + q.ny * 8) && dwars(x - q.nx * 6, y - q.ny * 6); }; let a = 0; while (a < 80 && door(a + 10)) a += 10; for (const s of [5, 2, 1, 1, 1]) if (door(a + s)) a += s; if (z > 0) t1 += a; else t0 -= a; }
    // een deur of raam tot in de hoek (de wand is daar in het model opgeknipt): het aanzicht loopt door tot de wand die er haaks op staat
    if (L2) for (const z of [-1, 1]) for (let n = 0; n < 4; n++) { const e = z > 0 ? t1 : t0, k = (koz || (koz = kozijnenInLijn(L2, q, ux, uy, key))).filter(([a, b]) => (z > 0 ? a < e + 120 && b > e + 200 : b > e - 120 && a < e - 200)).map(([a, b]) => (z > 0 ? b : -a)); if (!k.length) break;
      const tot = Math.max(...k), raakt = (t) => dwars(q.x1 + ux * t * z + q.nx * 30, q.y1 + uy * t * z + q.ny * 30); let t = e * z + 5; while (t < tot + 150 && !raakt(t)) t += 10; const hoek = t < tot + 150; if (hoek) while (raakt(t - 1)) t--; const nieuw = Math.max(e * z, hoek ? t - 1 : tot); if (z > 0) t1 = nieuw; else t0 = -nieuw; if (hoek) break; }
    // een einde in de deuropening van een wand die er haaks op staat: terug tot de hoek van de kamer
    if (L2) { const dv = deurVakken(key, ux, uy), inDeur = (t) => [30, 70, 120].some((h) => dv.some((v) => pip(q.x1 + ux * t + q.nx * h, q.y1 + uy * t + q.ny * h, v.poly))); for (const z of [-1, 1]) { const e = z > 0 ? t1 : t0; let a = 3; if (!inDeur(e - z * a)) continue; while (a < 400 && inDeur(e - z * (a + 10))) a += 10; while (a < 400 && inDeur(e - z * (a + 1))) a++; { let h = a + 1; for (let k = 0; k < 7; k++) { const m = (a + h) / 2; if (inDeur(e - z * m)) a = m; else h = m; } a = h; } if (a < 400 && t1 - t0 - a > 150) { if (z > 0) t1 -= a; else t0 += a; } } } }
  q = { ...q, x1: q.x1 + ux * t0, y1: q.y1 + uy * t0, x2: q.x1 + ux * t1, y2: q.y1 + uy * t1 };
  const nx = q.nx, ny = q.ny, rx = ny, ry = -nx; // rechts gezien vanuit de kamer
  let A = [q.x1, q.y1], B = [q.x2, q.y2]; if ((B[0] - A[0]) * rx + (B[1] - A[1]) * ry < 0) [A, B] = [B, A];
  const mid = [(A[0] + B[0]) / 2 + nx * 300, (A[1] + B[1]) / 2 + ny * 300]; const sp = spaceAt(key, mid[0], mid[1]);
  return { jt: joints.map((t) => { const px = q.x1 - ux * t0 + ux * t, py = q.y1 - uy * t0 + uy * t; return Math.round(Math.hypot(px - A[0], py - A[1])); }).filter((u) => u > 20), ax: Math.round(A[0]), ay: Math.round(A[1]), bx: Math.round(B[0]), by: Math.round(B[1]), nx, ny, st: key, wname: q.w ? q.w.name : '', mat: q.w ? (q.w.mat || matOf(q.w.name)) : 'overig', lb: !!(q.w && q.w.lb), lbg: !!(q.w && q.w.lbg), H: q.w && q.w.hw && q.w.hw < roomH(sp) - 10 ? q.w.hw : roomH(sp), room: sp ? sp.name : '', bnr: sp ? sp.bnr : '', ...(q.w && q.w.oid ? { nieuw: q.w.oid } : {}), zt: q.w && q.w.z1 != null ? Math.round(q.w.z1 - ((G.storeys.find((s2) => s2.key === key) || {}).elev || 0)) : null };
}
const faceU = (f, x, y) => { const L = Math.hypot(f.bx - f.ax, f.by - f.ay) || 1; return ((x - f.ax) * (f.bx - f.ax) + (y - f.ay) * (f.by - f.ay)) / L; };
const faceD = (f, x, y) => (x - f.ax) * f.nx + (y - f.ay) * f.ny; // afstand voor het vlak, de kamer in
const sameFace = (a, b) => a && b && a.st === b.st && Math.hypot(a.ax - b.ax, a.ay - b.ay) < 30 && Math.hypot(a.bx - b.bx, a.by - b.by) < 30;
// de zijden van een bestaande wand, met de ruimte en het bouwnummer ervoor
function wallSides(w) {
  const key = UI.storey; const L = G.by[key]; if (!L) return [];
  const out = [];
  for (const e of sloop(key).edges) { if (e.w !== w) continue; const len = Math.hypot(e.x2 - e.x1, e.y2 - e.y1); if (len < 300) continue; const ux = (e.x2 - e.x1) / len, uy = (e.y2 - e.y1) / len;
    for (const iv of edgeIntervals(key, e)) { const l = iv[1] - iv[0]; if (l < 300) continue; const tm = (iv[0] + iv[1]) / 2; const mx = e.x1 + ux * tm, my = e.y1 + uy * tm; const sp = spaceAt(key, mx + e.nx * 300, my + e.ny * 300);
      out.push({ e, iv, l, mx, my, x1: e.x1 + ux * iv[0], y1: e.y1 + uy * iv[0], x2: e.x1 + ux * iv[1], y2: e.y1 + uy * iv[1], bnr: sp ? sp.bnr : '', room: sp ? sp.name : '' }); } }
  return out;
}
// wandvlak kiezen aan de kant van het gekozen bouwnummer (side 1 = de andere kant)
function wallFace(w, p, side) {
  const fs = wallSides(w); if (!fs.length) return null;
  const dist = (f) => segDist(p[0], p[1], f.x1, f.y1, f.x2, f.y2)[0];
  const mine = fs.filter((f) => UI.bnr && f.bnr === UI.bnr).sort((a, b) => dist(a) - dist(b) || b.l - a.l);
  let f = mine[0] || fs.slice().sort((a, b) => dist(a) - dist(b))[0];
  if (side) { const opp = fs.filter((q) => q.e.nx * f.e.nx + q.e.ny * f.e.ny < -0.5).sort((a, b) => dist(a) - dist(b)); const other = opp.length ? opp : fs.filter((q) => q !== f).sort((a, b) => dist(a) - dist(b)); if (!other[0]) return null; f = other[0]; }
  return faceFromEdge(UI.storey, f.e, f.iv);
}
/* ---------- de kamers van een woning en de wandvlakken eromheen (voor de wanduitslagen per kamer) ---------- */
// is een wand weggehaald en kreeg de samengevoegde ruimte een nieuwe naam, dan is dat één kamer
function kamersVan(bnr) {
  const uit = [];
  for (const s of G.storeys) { const van = uit.length;
    for (const sp of G.by[s.key].spaces) { if (sp.gbo || !sp.bnr || sp.bnr !== bnr) continue; const nieuw = roomRename(s.key, sp), al = nieuw && uit.slice(van).find((k) => k.nieuw === nieuw);
      if (al) al.sps.push(sp); else uit.push({ st: s.key, laag: s.name, naam: nieuw || sp.name || 'ruimte', nieuw, sps: [sp] }); }
    const n = {}; for (const k of uit.slice(van)) (n[k.naam] ||= []).push(k); for (const l of Object.values(n)) if (l.length > 1) l.forEach((k, i) => { k.naam += ` (${i + 1})`; }); }
  return uit;
}
// de vier zijden van een nieuwe wand (optie) als wandvlak
function nieuweZijden(o) { const p = wallPoly(o), m = WANDMAT[o.mat]; return p.map((a, i) => { const b = p[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; if (pip((a[0] + b[0]) / 2 + nx * 3, (a[1] + b[1]) / 2 + ny * 3, p)) { nx = -nx; ny = -ny; }
  return { x1: a[0], y1: a[1], x2: b[0], y2: b[1], nx, ny, w: { name: m ? m[0] : 'nieuwe wand', mat: m ? m[1] : 'metalstud', oid: o.id, hw: o.hw } }; }); }
/* Alle wandvlakken aan een kamer, per wand samengevoegd en op volgorde rondom. In het model bestaat één wand vaak uit losse stukken: tegelwerk
   op een deel, een koker in de hoek, een voorzetwand voor het reservoir. Stukken die dezelfde kant op kijken en naast elkaar (tot 700 mm diepteverschil)
   of vlak voor elkaar (tot 350 mm) staan, vormen samen één aanzicht. */
function kamerVlakken(key, sps) {
  const L = G.by[key]; if (!L || !sps.length) return []; const B = bb(sps.flatMap((q) => q.poly)), S = sloop(key), nw = optWalls(key), nieuw = nw.map(wallPoly);
  const inK = (x, y) => sps.some((q) => pip(x, y, q.poly)), bij = L.walls.filter((w) => !(w.bb[2] < B[0] - 600 || w.bb[0] > B[2] + 600 || w.bb[3] < B[1] - 600 || w.bb[1] > B[3] + 600));
  const muur = (x, y) => nieuw.some((p) => pip(x, y, p)) || bij.some((w) => x >= w.bb[0] && x <= w.bb[2] && y >= w.bb[1] && y <= w.bb[3] && pip(x, y, w.poly) && !(S.d.length && S.weg(w, x, y)));
  const uit = [];
  for (const e of S.edges.concat(nw.flatMap(nieuweZijden))) {
    if (Math.max(e.x1, e.x2) < B[0] - 400 || Math.min(e.x1, e.x2) > B[2] + 400 || Math.max(e.y1, e.y2) < B[1] - 400 || Math.min(e.y1, e.y2) > B[3] + 400) continue;
    const l = Math.hypot(e.x2 - e.x1, e.y2 - e.y1); if (l < 40) continue; const ux = (e.x2 - e.x1) / l, uy = (e.y2 - e.y1) / l, voor = (t, d) => [e.x1 + ux * t + e.nx * d, e.y1 + uy * t + e.ny * d];
    // zichtbaar vanuit de kamer: 15 cm voor het vlak is het de kamer en tot 30 cm staat er niets voor (dus geen spouwkant en niet de binnenkant van een voorzetwand)
    for (const iv of edgeIntervals(key, e)) { const len = iv[1] - iv[0], n = Math.max(1, Math.round(len / 100)); let c = 0;
      for (let i = 0; i < n; i++) { const t = iv[0] + len * (i + 0.5) / n; if (inK(...voor(t, 150)) && ![20, 60, 100, 140, 190, 240, 290].some((d) => muur(...voor(t, d)))) c++; }
      if (len * c / n < Math.min(300, len * 0.5)) continue; const f = faceFromEdge(key, e, iv), i = uit.findIndex((q) => sameFace(q, f)); if (i < 0) { uit.push(f); continue; }
      // een dunne laag (tegels) vlak voor de wand: de maten van de laag, de gegevens van de wand zelf
      const q = uit[i], d = faceD(q, f.ax, f.ay), kern = q.mat === 'afwerking' ? f : q; if (d > 1 || (d > -1 && kern === f)) uit[i] = { ...(d > 1 ? f : q), wname: kern.wname, mat: kern.mat, lb: kern.lb, lbg: kern.lbg }; } }
  // loopt een wand verder langs een open verbonden kamer, dan alleen het stuk aan deze kamer; de rest staat erbij als lengte (open)
  const kort = (f) => { const l = Math.hypot(f.bx - f.ax, f.by - f.ay), ux = (f.bx - f.ax) / l, uy = (f.by - f.ay) / l, dl = f.delen || [{ u0: 0, u1: l, d: 0 }], plek = (u, d) => [f.ax + ux * u + f.nx * d, f.ay + uy * u + f.ny * d];
    const vlak = (u) => Math.max(...(dl.filter((q) => u >= q.u0 && u <= q.u1).map((q) => q.d)), -1e4), zicht = (u) => { const d = vlak(u); return d > -1e4 && inK(...plek(u, d + 150)); }; const st = l / Math.max(1, Math.ceil(l / 50)); let a = null, b = null;
    for (let u = st / 2; u < l; u += st) if (zicht(u)) { if (a == null) a = u; b = u; } if (a == null) return { ...f, H: roomH(sps[0]) };
    const grens = (niet, wel) => { for (let i = 0; i < 12; i++) { const m = (niet + wel) / 2; if (zicht(m)) wel = m; else niet = m; } return Math.round(wel); }, ander = (u0, u1) => { for (const t of [0.5, 0.2, 0.8]) { const u = u0 + (u1 - u0) * t, d = vlak(u); const r = d > -1e4 && spaceAt(key, ...plek(u, d + 150)); if (r && !r.gbo && !sps.some((q) => q.poly === r.poly)) return r; } return null; };
    // staat daar een andere wand van deze kamer haaks op, dan is dat de hoek (deze wand loopt erachter door)
    const hoek = (u, z) => { for (const g of uit) if ((g.nx * ux + g.ny * uy) * z < -0.99) for (const [x, y] of [[g.ax, g.ay], [g.bx, g.by]]) { const v = (x - f.ax) * ux + (y - f.ay) * uy; if (Math.abs(v - u) < 70 && Math.abs((x - f.ax) * f.nx + (y - f.ay) * f.ny - Math.max(0, vlak(u))) < 60) return Math.round(v); } return null; };
    const hl = a > 60 ? hoek(a, -1) : null, hr = l - b > 60 ? hoek(b, 1) : null, gevel = sps.some((q) => BUITEN.test(q.name)) && { name: '' }, rl = hl == null && (a > 60 && ander(0, a) || a > 250 && gevel), rr = hr == null && (l - b > 60 && ander(b, l) || l - b > 250 && gevel), u0 = hl != null ? hl : rl ? grens(a - st, a) : 0, u1 = hr != null ? hr : rr ? grens(b + st, b) : l; const H = f.nieuw ? f.H : roomH(sps[0]); if (u0 === 0 && u1 === l) return { ...f, H };
    const stuk = (a0, a1) => { const [ax, ay] = plek(a0, 0), [bx, by] = plek(a1, 0); return { ax: Math.round(ax), ay: Math.round(ay), bx: Math.round(bx), by: Math.round(by), jt: (f.jt || []).map((u) => u - a0).filter((u) => u > 20 && u < a1 - a0 - 20), ...(f.delen ? { delen: f.delen.map((q) => ({ ...q, u0: Math.max(0, q.u0 - a0), u1: Math.min(a1, q.u1) - a0 })).filter((q) => q.u1 - q.u0 > 30) } : {}) }; };
    return { ...f, H, ...stuk(u0, u1), ...(rl || rr ? { open: { ...(rl ? { l: { mm: u0, naam: rl.name } } : {}), ...(rr ? { r: { mm: Math.round(l - u1), naam: rr.name } } : {}) }, heel: stuk(rl ? 0 : u0, rr ? l : u1) } : {}) }; }; // heel = van hoek tot hoek
  let klaar = samenVlak(uit, muur).map(kort);
  // punten van deze kamer die op geen van deze wanden staan (kolom, wand achter een lage voorzetwand, buitengevel): hun eigen wandvlak erbij
  const zien = () => new Set(klaar.flatMap((f) => uitslagData(f).pts.map((q) => q.key))), hoort = (q) => { const r = q.dx != null && !/^vloerpot/.test(`${q.kind} ${q.sym}`) && puntRuimte(key, q); return r && sps.some((w) => w.poly === r.poly); };
  const pts = [...L.items.filter((it) => !it.ceil && !P.options.some((o) => o.ref === it.uid && /^(move|raamitem)$/.test(o.kind))).map((it) => ['u:' + it.uid, it]), ...P.options.filter((o) => o.st === key && /^(add|move|raam)$/.test(o.kind) && !o.inRaam).map((o) => ['o:' + o.id, o])]
    .filter(([, q]) => q.x > B[0] - 1500 && q.x < B[2] + 1500 && q.y > B[1] - 1500 && q.y < B[3] + 1500 && hoort(q)); let gezien = zien(); const erbij = [];
  for (const [k, q] of pts) if (!gezien.has(k)) { const f = eigenVlak(key, q, sps); if (f && !erbij.some((w) => sameFace(w, f))) erbij.push(f); }
  const binnen = erbij.filter((f) => !f.buiten); if (binnen.length) { klaar = samenVlak(uit.concat(binnen.filter((f) => !uit.some((q) => sameFace(q, f)))), muur).map(kort); gezien = zien(); }
  for (const f of erbij) if (f.buiten && uitslagData(f).pts.some((q) => q.key && !gezien.has(q.key))) { klaar.push({ ...f, H: roomH(sps[0]) }); gezien = zien(); }
  return rondom(klaar);
}
// het wandvlak waar een punt zelf op zit. Buiten (geen ruimte ervoor) loopt de gevel door langs andere woningen: dan alleen het stuk van deze kamer
function eigenVlak(key, p, sps) {
  const n = Math.hypot(p.dx, p.dy) || 1, dx = p.dx / n, dy = p.dy / n; let e = null, bd = Infinity;
  for (const q of sloop(key).edges.concat(optWalls(key).flatMap(nieuweZijden))) { if (q.nx * dx + q.ny * dy < 0.7) continue; const d = (p.x - q.x1) * q.nx + (p.y - q.y1) * q.ny; if (d < (p.lp ? -320 : -60) || d > 250) continue; const [a] = segDist(p.x, p.y, q.x1, q.y1, q.x2, q.y2); if (a < bd) { bd = a; e = q; } }
  if (!e || bd > 330) return null; const f = faceFromEdge(key, e, { x: p.x, y: p.y }); const l = Math.hypot(f.bx - f.ax, f.by - f.ay), r0 = spaceAt0(key, p.x + e.nx * 300, p.y + e.ny * 300, true), r = r0 && !r0.gbo ? r0 : spaceAt0(key, p.x + e.nx * 300, p.y + e.ny * 300); if (r && !r.gbo && !BUITEN.test(r.name)) return sps.some((q) => q.poly === r.poly) ? f : null; // binnen, maar bij een andere ruimte
  const us = sps.flatMap((q) => q.poly).map((q) => faceU(f, q[0], q[1])), u0 = Math.max(0, Math.min(...us) - 100), u1 = Math.min(l, Math.max(...us) + 100); if (u1 - u0 < 300) return { ...f, buiten: 1 }; const ux = (f.bx - f.ax) / l, uy = (f.by - f.ay) / l;
  return { ...f, buiten: 1, ax: Math.round(f.ax + ux * u0), ay: Math.round(f.ay + uy * u0), bx: Math.round(f.ax + ux * u1), by: Math.round(f.ay + uy * u1), jt: (f.jt || []).map((u) => u - u0).filter((u) => u > 20 && u < u1 - u0 - 20), open: { ...(u0 > 50 ? { l: { mm: Math.round(u0), naam: '' } } : {}), ...(l - u1 > 50 ? { r: { mm: Math.round(l - u1), naam: '' } } : {}) } };
}
// stukken van dezelfde wand samen: het langste stuk is de basis, 'delen' zijn de losse vlakken
function samenVlak(fs, muur) {
  const l = (f) => Math.hypot(f.bx - f.ax, f.by - f.ay), over = fs.slice().sort((a, b) => l(b) - l(a)), uit = [];
  while (over.length) { const b = over.shift(), g = [{ f: b, u0: 0, u1: l(b), d: 0 }];
    for (let door = true; door;) { door = false;
      for (const f of over) { if (f.nx * b.nx + f.ny * b.ny < 0.999) continue; const u0 = faceU(b, f.ax, f.ay), u1 = faceU(b, f.bx, f.by), d = faceD(b, f.ax, f.ay); if (Math.max(d, ...g.map((q) => q.d)) - Math.min(d, ...g.map((q) => q.d)) > 700) continue;
        const dwars = (u, h) => { const x = b.ax + (b.bx - b.ax) * u / l(b) + b.nx * h, y = b.ay + (b.by - b.ay) * u / l(b) + b.ny * h; return muur(x, y); }; // staat er een tussenwand in de ruimte ertussen
        if (!g.some((q) => { const a = Math.max(u0, q.u0), e = Math.min(u1, q.u1), ov = e - a; return ov > -200 && (ov < 60 || Math.abs(d - q.d) <= 350) && !(ov < -30 && dwars((a + e) / 2, Math.max(d, q.d) + 40)); })) continue;
        g.push({ f, u0, u1, d }); over.splice(over.indexOf(f), 1); door = true; break; } }
    if (g.length === 1) { uit.push(b); continue; } const a0 = Math.min(...g.map((q) => q.u0)), a1 = Math.max(...g.map((q) => q.u1)), lb = l(b), ux = (b.bx - b.ax) / lb, uy = (b.by - b.ay) / lb;
    uit.push({ ...b, ax: Math.round(b.ax + ux * a0), ay: Math.round(b.ay + uy * a0), bx: Math.round(b.ax + ux * a1), by: Math.round(b.ay + uy * a1), delen: g.sort((p, q) => p.u0 - q.u0).map((q) => ({ u0: q.u0 - a0, u1: q.u1 - a0, d: Math.round(q.d), z: q.f.zt })), jt: g.flatMap((q) => (q.f.jt || []).map((u) => Math.round(u + q.u0 - a0))) }); }
  return uit;
}
// op volgorde: rechts naast het ene vlak begint het volgende; te beginnen bij de bovenste wand op tekening
function rondom(fs) {
  const over = fs.slice(), uit = []; let nu = null; const top = (f) => (f.ny > 0.7 ? 0 : 1e7) + (f.ay + f.by) / 2 + (f.ax + f.bx) / 2e3;
  while (over.length) { over.sort((a, b) => (nu ? Math.hypot(a.ax - nu.bx, a.ay - nu.by) - Math.hypot(b.ax - nu.bx, b.ay - nu.by) : top(a) - top(b))); nu = over.shift(); uit.push(nu); }
  return uit;
}
let US = null; // open uitslag
function openUitslag(face) {
  if (!face) { toast('Geen wandvlak gevonden.'); return; }
  US = { face, draw: false, sel: null }; for (const q of uitslagData().ah) { const o = optById(q.id); if (o && o !== q) { o.face = { ax: face.ax, ay: face.ay, bx: face.bx, by: face.by, nx: face.nx, ny: face.ny }; o.u = q.u; } } // zelfde plek, gemeten vanaf dit wandvlak
  if (UPOP && !UPOP.closed) { renderUitslag(); UPOP.focus(); } else { $('#uitslag').hidden = false; renderUitslag(); }
}
function uitslagData(f = US.face) {
  const L = Math.hypot(f.bx - f.ax, f.by - f.ay); const G2 = G.by[f.st] || { items: [], doors: [] }; const elev = (G.storeys.find((s2) => s2.key === f.st) || {}).elev || 0;
  // een samengesteld aanzicht (delen) heeft stukken op verschillende diepte: de afstand telt vanaf het stuk dat daar staat
  const diep = (u0, u1 = u0) => { if (!f.delen) return [0]; const l = f.delen.filter((q) => u1 > q.u0 - 60 && u0 < q.u1 + 60); return (l.length ? l : f.delen).map((q) => q.d); }, dVan = (u, d) => diep(u).map((q) => d - q).reduce((m, q) => (Math.abs(q) < Math.abs(m) ? q : m), Infinity);
  // alleen elementen aan deze kant van de wand: voor het vlak en met de voorkant naar deze ruimte (het invoegpunt van een buitenlamp ligt soms diep in de gevel)
  const on = (x, y, dx, dy, in1 = 45) => { const u = faceU(f, x, y), d = faceD(f, x, y); if (!(u > -60 && u < L + 60 && diep(u).some((q) => d - q > -in1 && d - q < 250))) return null;
    if (dx != null && dy != null && (dx || dy)) { const l = Math.hypot(dx, dy); if ((dx * f.nx + dy * f.ny) / l < 0.5) return null; } return u; };
  const pts = [];
  const byRef = new Map(P.options.filter((o) => o.ref).map((o) => [o.ref, o]));
  for (const it of G2.items) { if (it.ceil || it.kind === 'ignore') continue; const u = on(it.x, it.y, it.dx, it.dy, it.lp ? 320 : 45); if (u == null) continue; const o = byRef.get(it.uid); if (o && (o.kind === 'move' || o.kind === 'raamitem')) { if (o.kind === 'move' || Math.hypot(it.x - o.x, it.y - o.y) > 100 || Math.abs(it.h - o.h) > 100) pts.push({ u, h: it.h, sym: it.kind, ghost: 1 }); continue; } pts.push({ u, h: it.h, sym: o && o.kind === 'change' ? o.sym : it.kind, opt: o ? optTags(o) : '', rem: o && o.kind === 'remove', key: 'u:' + it.uid }); }
  for (const o of P.options) { if (o.st !== f.st || !/^(add|move|raam|raamitem)$/.test(o.kind)) continue; const u = on(o.x, o.y, o.dx, o.dy); if (u == null || /^vloerpot/.test(o.sym)) continue;
    if (o.inRaam && optById(o.parent)) { pts.push({ u, h: o.h, sym: o.sym === 'wcd-2' && optById(o.parent).dir === 'v' ? 'wcd-2v' : o.sym, ...(o.kind === 'raamitem' ? {} : { opt: optTag(o), red: 1 }), inr: 1, key: 'o:' + o.parent }); continue; } // onderdeel van een afdekraam: het raam heeft de maat
    pts.push({ u, h: o.h, sym: o.sym, opt: optTags(o), red: 1, key: 'o:' + o.id, ...(o.kind === 'raam' ? { v: o.dir === 'v', leeg: Array.from({ length: o.n || 2 }, (_, i) => i).filter((i) => !raamBezet(o).has(i)) } : {}) }); if (o.sw) { const u2 = on(o.sw.x, o.sw.y, o.sw.dx, o.sw.dy); if (u2 != null) pts.push({ u: u2, h: o.sw.h, sym: 'sch-1', red: 1, key: 's:' + o.id }); } }
  // water en afvoer: uit het W-model en met de hand toegevoegd (keukentekening); in het aanzicht op het scherm staan ze niet
  const wat = [...(G2.wpts || []).map((q) => ['w:' + q.uid, q]), ...(P.keuken || []).flatMap((k) => k.extra || []).filter((q) => q.st === f.st).map((q) => ['x:' + q.id, q])].map(([key, q]) => { const u = on(q.x, q.y, q.dx, q.dy, 120); return u == null ? null : { u, h: q.h, sym: q.kind, key, ...(q.d ? { d: q.d } : {}), ...(q.naam ? { naam: q.naam } : {}) }; }).filter(Boolean);
  const doors = [], near = [], dweg = [], DVU = deurenWeg(f.st);
  // aan beide kanten een kamer binnen: een kozijn vanaf de vloer is daar een deurkozijn, ook als het in het model als raam staat
  const binnen = (u) => { const x = f.ax + (f.bx - f.ax) * u / L, y = f.ay + (f.by - f.ay) * u / L, kamer = (l) => { for (const d of l) { const r = spaceAt0(f.st, x + f.nx * d, y + f.ny * d, true); if (r && !r.gbo) return !BUITEN.test(r.name); } return false; }; return kamer([150, 300]) && kamer([-150, -250, -400, -600]); };
  // een sparing/opening ligt ín deze wand als hij binnen de wanddikte achter het vlak ligt en langs het vlak loopt
  const inWall = (poly) => { let un = Infinity, ux = -Infinity, dn = Infinity, dx2 = -Infinity; for (const p of poly) { const u = faceU(f, p[0], p[1]), dd = faceD(f, p[0], p[1]); un = Math.min(un, u); ux = Math.max(ux, u); dn = Math.min(dn, dd); dx2 = Math.max(dx2, dd); }
    return diep(un, ux).some((q) => dx2 - q < 80 && dn - q > -700) && ux - un >= 400 && dx2 - dn < ux - un ? [un, ux] : null; };
  // sparing of verlaagd stuk (de wand blijft verder staan)
  const spar = [];
  for (const o of P.options) { if (o.kind !== 'demo' || o.st !== f.st || demoHeel(o)) continue; const q = demoPoly(o).map((w) => [faceU(f, w[0], w[1]), faceD(f, w[0], w[1])]), us = q.map((w) => w[0]), ds = q.map((w) => w[1]), u0 = Math.max(0, Math.min(...us)), u1 = Math.min(L, Math.max(...us)), dn = Math.min(...ds), dx = Math.max(...ds);
    if (u1 - u0 < 50 || Math.abs(o.nx * f.nx + o.ny * f.ny) < 0.99 || !diep(u0, u1).some((w) => dx - w > -60 && dx - w < 80 && dn - w > -700)) continue; const z = demoZ(o); spar.push({ u0, u1, z0: z.zb, z1: Math.min(f.H, z.zt), opt: optTag(o) }); }
  const fb = bb([[f.ax, f.ay], [f.bx, f.by]]), ver = (poly) => { const b = BBOX.get(poly) || (BBOX.set(poly, bb(poly)), BBOX.get(poly)); return b[2] < fb[0] - 1500 || b[0] > fb[2] + 1500 || b[3] < fb[1] - 1500 || b[1] > fb[3] + 1500; };
  const ops = (G2.openings || []).filter((op) => !ver(op)).map((op) => ({ op, r: inWall(op) })).filter((q) => q.r);
  for (const d of G2.doors || []) {
    if (ver(d.poly)) continue; // alleen deuren die ín deze wand zitten (niet de deur of het deurblad van een haaks aansluitende wand)
    // de sparing van deze deur, of die op dezelfde plek in een andere laag van de wand; zit zijn sparing in een andere wand, dan hoort hij hier niet
    let r = null; const gat = deurGat(G2, d), gu = gat && gat.map((p) => faceU(f, p[0], p[1])), o = gat && (ops.find((q) => q.op === gat) || ops.find((q) => Math.min(q.r[1], Math.max(...gu)) - Math.max(q.r[0], Math.min(...gu)) > 0.7 * Math.max(q.r[1] - q.r[0], Math.max(...gu) - Math.min(...gu)) && Math.abs(faceD(f, ...gatMaat(gat).c)) < 900));
    const dd = d.poly.map((p) => { const u = faceU(f, p[0], p[1]); return [u, dVan(u, faceD(f, p[0], p[1]))]; }), deel = (a, b, min) => { const l = dd.filter((q) => q[1] > a && q[1] < b).map((q) => q[0]); return l.length > 1 && Math.max(...l) - Math.min(...l) >= min ? [Math.min(...l), Math.max(...l)] : null; };
    if (o) r = o.r;
    else { // geen sparing in deze wand: een raamkozijn dat er wel helemaal in zit, telt met zijn eigen maat (ook een hoekkozijn)
      if (d.t === 'w' && dd.every((q) => q[1] > -700 && q[1] < 80)) r = deel(-700, 80, 400);
      if (!r && gat) { // een sparing die in het model ver door de wand heen steekt: dan zegt de ligging van het kozijn zelf in welke wand hij zit
        if (gatMaat(gat).th <= 700 || !dd.every((q) => q[1] < 80 && q[1] > -700)) continue; r = [Math.min(...gu), Math.max(...gu)]; if (r[1] - r[0] < 400) continue; }
      // geen sparing in het model: het gat tussen de wanden, of het deel van het deurkozijn dat in de wand zit
      if (!r) { const fr = doorFrame(G2, d), gp = fr && [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [fr.c[0] + fr.t[0] * p * fr.hw + fr.n[0] * q * fr.th / 2, fr.c[1] + fr.t[1] * p * fr.hw + fr.n[1] * q * fr.th / 2]); r = gp ? inWall(gp) : d.t === 'd' ? deel(-600, -20, 450) || ((G2.openings || []).length ? null : deel(-450, 60, 450)) : null; } }
    if (!r) continue; let mn = r[0], mx = r[1]; if (d.key && doorDicht(f.st, d.key)) { if (Math.min(L, mx) - Math.max(0, mn) > 300) dweg.push({ u0: Math.max(0, mn), u1: Math.min(L, mx), z0: Math.max(0, d.z0 - elev), z1: Math.min(f.H, d.z1 - elev) }); continue; } // deur weg, wand loopt door
    let sh = 0; { const w = (DVU.length && DVU.find((q) => { const u = faceU(f, q.fr.c[0], q.fr.c[1]), dd = faceD(f, q.fr.c[0], q.fr.c[1]); return u > mn && u < mx && Math.abs(q.fr.n[0] * f.nx + q.fr.n[1] * f.ny) > 0.9 && dd < 80 && dd > -700; })) || null; if (w) { const s = Math.sign((f.bx - f.ax) * w.fr.t[0] + (f.by - f.ay) * w.fr.t[1]); sh = s * w.o.dv; const m0 = faceU(f, w.fr.c[0], w.fr.c[1]); for (const v of w.vul) { const a = m0 + Math.min(v[0] * s, v[1] * s), b = m0 + Math.max(v[0] * s, v[1] * s); if (Math.min(L, b) - Math.max(0, a) > 20 && !dweg.some((q) => Math.abs(q.u0 - Math.max(0, a)) < 5)) dweg.push({ txt: 'deurgat dicht', u0: Math.max(0, a), u1: Math.min(L, b), z0: Math.max(0, d.z0 - elev), z1: Math.min(f.H, d.z1 - elev) }); } } }
    if (mx + sh > -60 && mn + sh < L + 60) near.push({ u0: mn + sh, u1: mx + sh, z0: d.z0 - elev, z1: d.z1 - elev }); if (mx + sh < 0 || mn + sh > L || Math.min(L, mx + sh) - Math.max(0, mn + sh) < 300) continue;
    // dubbele deuren in één sparing: elk deurblad op zijn eigen plek in het kozijn
    const blad = o && d.t === 'd' && deel(-600, -20, 450); if (blad && blad[1] - blad[0] < 0.75 * (mx - mn)) { doors.push({ u0: Math.max(0, mn), u1: Math.min(L, mx), z0: Math.max(0, d.z0 - elev), z1: Math.min(f.H, d.z1 - elev), t: 'k', rawU: [mn, mx] }); mn = Math.max(mn, blad[0]); mx = Math.min(mx, blad[1]); if (mx < 0 || mn > L) continue; }
    // draairichting: uit de naam, anders uit de draaicirkel in de deurgeometrie (het verste punt buiten de wand ligt aan de scharnierkant)
    let sw = null; const dop = d.key ? doorOpt(f.st, d.key) : null; if (d.op) sw = { ...d.op };
    else if (d.t === 'd') { let fu = 0, fd = -Infinity, bu = 0, bd2 = Infinity; const vlak = Math.max(...diep(mn, mx)); for (const p of d.poly) { const u = faceU(f, p[0], p[1]), dd = faceD(f, p[0], p[1]) - vlak; if (dd > fd) { fd = dd; fu = u; } if (dd < bd2) { bd2 = dd; bu = u; } }
      const back = o ? Math.min(...o.op.map((p) => faceD(f, p[0], p[1]) - vlak)) : -300;
      if (fd > 400) sw = { k: 'd', hu: fu, out: false }; else if (bd2 < back - 400) sw = { k: 'd', hu: bu, out: true }; }
    if (sh) { mn += sh; mx += sh; if (sw && sw.hu != null) sw.hu += sh; }
    if (sw && dop) { sw.fh = !!dop.fh; if (dop.fs) sw.out = !sw.out; sw.opt = 1; }
    doors.push({ u0: Math.max(0, mn), u1: Math.min(L, mx), z0: Math.max(0, d.z0 - elev), z1: Math.min(f.H, d.z1 - elev), t: d.t === 'w' && d.z0 - elev < 100 && binnen((mn + mx) / 2) ? 'd' : d.t, sw, rawU: [mn, mx] }); }
  // sparing zonder deur of raam: een doorgang (vanaf de vloer) of een gat in de wand
  for (const q of ops) { const ds = q.op.map((p) => faceD(f, p[0], p[1])), u0 = Math.max(0, q.r[0]), u1 = Math.min(L, q.r[1]), z0 = q.op.z0 == null ? 0 : Math.max(0, q.op.z0 - elev), z1 = q.op.z1 == null ? f.H : Math.min(f.H, q.op.z1 - elev);
    if (u1 - u0 < 300 || z1 - z0 < 100 || !diep(u0, u1).some((w) => Math.max(...ds) - w > -60) || [...doors, ...dweg].some((d) => Math.min(d.u1, u1) - Math.max(d.u0, u0) > 0.5 * Math.min(d.u1 - d.u0, u1 - u0) && d.z0 < z1 && d.z1 > z0)) continue; doors.push({ u0, u1, z0, z1, t: 'o', rawU: q.r }); near.push({ u0: q.r[0], u1: q.r[1], z0, z1 }); }
  // aanduidingen van de draairichting (hulpobjecten in het raamkozijn) op de vakken van deze wand
  const near2 = (o) => { const u = faceU(f, o.x, o.y), dd = dVan(u, faceD(f, o.x, o.y)); return dd > -900 && dd < 120 && u > -50 && u < L + 50 ? u : null; };
  const glass = (G2.glass || []).map((g) => ({ g, u: near2(g) })).filter((q) => q.u != null).map(({ g }) => { let a = Infinity, b = -Infinity; for (const p of g.poly) { const u = faceU(f, p[0], p[1]); a = Math.min(a, u); b = Math.max(b, u); } return { u0: a, u1: b, z0: g.z0 - elev, z1: g.z1 - elev }; }).filter((g) => g.u1 - g.u0 > 150);
  const hinges = (G2.hinges || []).map((h) => ({ u: near2(h), z: (h.z0 + h.z1) / 2 - elev })).filter((h) => h.u != null);
  const swings = [];
  for (const d of doors) if (d.sw && d.sw.hu != null) { const hg = Math.abs(d.sw.hu - d.rawU[0]) < Math.abs(d.sw.hu - d.rawU[1]) ? 0 : 1; swings.push({ u0: d.u0, u1: d.u1, z0: d.z0, z1: d.z1, k: d.sw.k, hinge: d.sw.fh ? 1 - hg : hg, out: d.sw.out, opt: d.sw.opt }); }
  const opOn = [...(G2.ops || []).map((m) => ({ u: near2(m), z: (m.z0 + m.z1) / 2 - elev, op: m.op })).filter((m) => m.u != null && m.op),
    ...doors.filter((d) => d.sw && d.sw.hu == null).map((d) => ({ u: (d.u0 + d.u1) / 2, z: (d.z0 + d.z1) / 2, op: d.sw, whole: d }))];
  for (const m of opOn) {
    // het vak: het glasvlak waar de aanduiding in valt, anders de hele deur/het hele raam
    const box = m.whole || glass.filter((g) => m.u > g.u0 - 120 && m.u < g.u1 + 120 && m.z > g.z0 - 400 && m.z < g.z1 + 400).sort((a, b) => Math.abs((a.u0 + a.u1) / 2 - m.u) - Math.abs((b.u0 + b.u1) / 2 - m.u))[0] || doors.find((d) => m.u >= d.u0 - 50 && m.u <= d.u1 + 50 && m.z >= d.z0 - 200 && m.z <= d.z1 + 200);
    if (!box || swings.some((q) => Math.abs(q.u0 - box.u0) < 30 && Math.abs(q.u1 - box.u1) < 30 && Math.abs(q.z0 - box.z0) < 30)) continue;
    const u0 = Math.max(0, box.u0), u1 = Math.min(L, box.u1), z0 = Math.max(0, box.z0), z1 = Math.min(f.H, box.z1); if (u1 - u0 < 150 || z1 - z0 < 150) continue;
    // scharnierkant: de scharnieren in het kozijn, anders links/rechts uit de naam (gezien vanaf de kant waar hij naartoe draait)
    const hs = hinges.filter((h) => h.u > u0 - 150 && h.u < u1 + 150 && h.z > z0 - 300 && h.z < z1 + 300); let hinge;
    const side = hs.filter((h) => Math.min(Math.abs(h.u - u0), Math.abs(h.u - u1)) < 150); if (side.length) hinge = side.reduce((a, h) => a + h.u, 0) / side.length < (u0 + u1) / 2 ? 0 : 1;
    else if (m.op.hand) hinge = (m.op.hand === 'L') !== !!m.op.out ? 0 : 1; else hinge = m.u > (u0 + u1) / 2 ? 0 : 1; // aanduiding (greep) zit aan de slotkant
    swings.push({ u0, u1, z0, z1, k: m.op.k, hinge, out: !!m.op.out });
  }
  // ramen zonder aanduiding: uit de scharnieren in het glasvlak (zijkant = draai, onderkant = kiep, beide = draai-kiep)
  for (const g of glass) {
    const u0 = Math.max(0, g.u0), u1 = Math.min(L, g.u1), z0 = Math.max(0, g.z0), z1 = Math.min(f.H, g.z1); if (u1 - u0 < 150 || z1 - z0 < 150) continue;
    if (swings.some((q) => q.u0 < u1 - 50 && q.u1 > u0 + 50 && q.z0 < z1 - 50 && q.z1 > z0 + 50)) continue;
    const hs = hinges.filter((h) => h.u > u0 - 150 && h.u < u1 + 150 && h.z > z0 - 200 && h.z < z1 + 200);
    const side = hs.filter((h) => Math.min(Math.abs(h.u - u0), Math.abs(h.u - u1)) < 150 && h.z > z0 + 80 && h.z < z1 - 80), bot = hs.filter((h) => Math.abs(h.z - z0) < 200 && h.u > u0 + 80 && h.u < u1 - 80);
    if (!side.length && !bot.length) continue;
    const hinge = side.length ? (side.reduce((a, h) => a + h.u, 0) / side.length < (u0 + u1) / 2 ? 0 : 1) : 0;
    swings.push({ u0, u1, z0, z1, k: side.length && bot.length ? 'dk' : side.length ? 'd' : 'k', hinge, out: false });
  }
  // achterhout hoort bij het wandvlak waarop het getekend is; in een ander aanzicht van dezelfde wand schuift de maat vanaf links mee
  const ah = P.options.filter((o) => o.kind === 'achterhout' && o.st === f.st).map((o) => { const g = o.face; if (sameFace({ ...g, st: o.st }, f)) return o; if (g.nx * f.nx + g.ny * f.ny < 0.999) return null;
    const lg = Math.hypot(g.bx - g.ax, g.by - g.ay) || 1, x = g.ax + (g.bx - g.ax) * o.u / lg, y = g.ay + (g.by - g.ay) * o.u / lg, u = Math.round(faceU(f, x, y)); return u + o.w > 20 && u < L - 20 && diep(u, u + o.w).some((q) => Math.abs(faceD(f, x, y) - q) < 30) ? { ...o, u } : null; }).filter(Boolean);
  // keukenblok voor deze wand (tot ca. 90 cm de kamer in): per onderdeel een rechthoek in aanzicht
  const kit = [], kasten = [];
  for (const k of G2.furn || []) { if (ver(k.poly)) continue; const prts = k.parts && k.parts.length ? k.parts : [k];
    for (const q of prts) { let a = Infinity, b = -Infinity, dn = Infinity; for (const p of q.poly) { const u = faceU(f, p[0], p[1]), dd = dVan(u, faceD(f, p[0], p[1])); if (dd < -60 || dd > 950) continue; a = Math.min(a, u); b = Math.max(b, u); dn = Math.min(dn, dd); }
      if (!(b - a > 120) || dn > 250) continue; const r = { u0: Math.max(0, a), u1: Math.min(L, b), z0: Math.max(0, q.z0 - elev), z1: Math.min(f.H, q.z1 - elev) }; if (r.u1 - r.u0 < 120 || r.z1 - r.z0 < 60) continue; kasten.push({ ...r });
      const m = kit.find((x) => Math.abs(x.z0 - r.z0) < 60 && Math.abs(x.z1 - r.z1) < 60 && x.u0 < r.u1 + 30 && x.u1 > r.u0 - 30); if (m) { m.u0 = Math.min(m.u0, r.u0); m.u1 = Math.max(m.u1, r.u1); } else kit.push(r); } }
  return { L, pts, wat, doors, dweg, spar, ah, near, swings, kit, kasten, jt: (f.jt || []).filter((u) => u > 20 && u < L - 20) };
}
// letters voor elementen zonder contactdoos of schakelaar; de andere elementen krijgen zo nodig een aanduiding onder de doos (WM, KK, 2x230V)
const FRONTL = { th: 'T', co2: 'CO2', wtw: 'V', vf: 'VF', bel: 'B', data: 'D', 'data-ll': 'LL', ll: 'LL', cai: 'CAI', ev: 'EV', 'ev-lader': 'LS', zonw: 'ZW', ap: '230', ap3: '400', gk: 'GK', aard: 'CAP', gong: 'S', lap: 'X', bm: 'BM', rm: 'R', aardlek: 'ALS', 'pv-omvormer': 'PV' };
// breedte en hoogte van een element in aanzicht; het afdekraam steekt 7 mm buiten de vakken, een onderdeel erin (inr) vult zijn eigen vakken
function frontMaat(p) {
  const r = /^raam-(\d)/.exec(p.sym); if (r) { const l = 71 * r[1] + 14; return p.v ? [85, l] : [l, 85]; }
  if (p.inr) { const n = raamVak(p.sym) * 71; return p.sym === 'wcd-2v' ? [71, n] : [n, 71]; }
  if (/^lp-(wand|buiten)$/.test(p.sym)) return [110, 110]; if (/^w-/.test(p.sym)) return [90, 90]; if (/^mv-/.test(p.sym)) return [130, 130]; if (FRONTL[p.sym]) return [FRONTL[p.sym].length > 1 ? 150 : 110, 100];
  return p.sym === 'wcd-2v' ? [85, 160] : [/^wcd-3/.test(p.sym) ? 230 : /^wcd-4/.test(p.sym) ? 300 : /^wcd-(2|mk|sch)|^sch-1x2/.test(p.sym) ? 160 : 85, 85];
}
// element in aanzicht op ware grootte; t = tekstgrootte (1 = scherm), p.ty = extra hoogte van het optienummer als er al een staat
function frontSym(p, t = 1) {
  const kl = p.ghost ? 'fg' : p.red || p.opt ? 'fr' : /^w-/.test(p.sym) ? 'fw' : 'fb', kleur = { fg: '#d91c1c', fr: '#c8158a', fb: '#1e8a3e', fw: '#1565a8' }[kl], [w, hh] = frontMaat(p), x = p.u - w / 2, y = -p.h - hh / 2, m = -p.h, L = FRONTL[p.sym];
  const letter = (cls, ty, n, s) => `<text x="${p.u}" y="${ty}" text-anchor="middle"${cls ? ` class="${cls}"` : ` font-weight="700"`} style="${cls && t === 1 ? '' : `font-size:${Math.round(n)}px;`}${cls ? '' : `fill:${kleur};stroke:none`}">${esc(s)}</text>`, knop = (cx) => `<rect x="${cx}" y="${m - 24}" width="${p.sym === 'sch-2' ? 24 : 32}" height="48" rx="3"/>`, gat = (cx, cy = m) => `<circle cx="${cx}" cy="${cy}" r="22"/>`;
  let s2 = `<g class="${kl}${p.key && !p.ghost ? ' fed' : ''}${p.sel ? ' fsel' : ''}"${p.key && !p.ghost ? ` data-ue="${esc(p.key)}"` : ''}>`;
  if (/^lp-(wand|buiten)$/.test(p.sym)) s2 += `<circle cx="${p.u}" cy="${m}" r="55"/><path d="M${p.u - 39} ${m - 39}L${p.u + 39} ${m + 39}M${p.u + 39} ${m - 39}L${p.u - 39} ${m + 39}" style="stroke:${kleur};stroke-width:8"/>`;
  else if (p.sym === 'w-afvoer') s2 += `<circle cx="${p.u}" cy="${m}" r="45"/><circle cx="${p.u}" cy="${m}" r="20"/><path d="M${p.u - 45} ${m}H${p.u + 45}M${p.u} ${m - 45}V${m + 45}" class="fwk"/>`;
  else if (/^w-/.test(p.sym)) s2 += `<circle cx="${p.u}" cy="${m}" r="45"/>${letter('', m + 21, 58, { 'w-koud': 'K', 'w-warm': 'W', 'w-vw': 'V' }[p.sym] || '')}`;
  else if (/^mv-/.test(p.sym)) s2 += `<circle cx="${p.u}" cy="${m}" r="65"/><circle cx="${p.u}" cy="${m}" r="32"/>`;
  else if (L) { const n = Math.min(62, (w - 8) / (0.7 * L.length)); s2 += `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="10"/>${letter('', m + n * 0.36, n, L)}`; }
  else { s2 += `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="8"/>`;
    if (/^raam-/.test(p.sym)) for (const i of p.leeg || []) { const q = 7 + 35.5 + 71 * i, [cx, cy] = p.v ? [p.u, y + q] : [x + q, m]; s2 += `<rect class="fblind" x="${cx - 24}" y="${cy - 24}" width="48" height="48" rx="4"/>`; }
    else if (p.sym === 'sch-2') s2 += knop(p.u - 28) + knop(p.u + 4); else if (p.sym === 'sch-1x2') s2 += knop(p.u - w / 4 - 16) + knop(p.u + w / 4 - 16); else if (p.sym === 'wcd-sch') s2 += gat(p.u - w / 4) + knop(p.u + w / 4 - 16); else if (/^sch/.test(p.sym)) s2 += knop(p.u - 16); else if (p.sym === 'wcd-2v') s2 += gat(p.u, m - hh / 4) + gat(p.u, m + hh / 4);
    else { const n = Math.max(1, Math.round(w / 76)); for (let i = 0; i < n; i++) s2 += gat(x + (i + 0.5) * w / n); } const lab = (SYMDATA.lab[p.sym] || [])[1]; if (lab) s2 += letter('', y + hh + 14 + 46 * t, 54 * t, lab); }
  if (p.rem) s2 += `<path d="M${x - 20} ${y - 20}L${x + w + 20} ${y + hh + 20}M${x + w + 20} ${y - 20}L${x - 20} ${y + hh + 20}" class="frx"/>`;
  if (p.opt && !p.ghost) s2 += letter('ftag', y - 30 * t - (p.ty || 0), 78 * t, p.opt);
  return s2 + '</g>';
}
const doosHalf = (sym, v) => { const a = BOXW(sym || '') / 2, b = BOXH(sym || '') / 2; return v ? [b, a] : [a, b]; }; // halve breedte en hoogte van de inbouwdoos
// past de doos (u = midden, h = hoogte) helemaal in de wand? niet in/tegen een deur, niet over een wandaansluiting, niet buiten het vlak
function ueBad(D, sym, u, h, v) { const [hw, hh] = doosHalf(sym, v);
  if (u - hw < -1 || u + hw > D.L + 1) return 'eind';
  if ((D.near || D.doors).some((d) => !(h - hh > d.z1 || h + hh < d.z0) && u + hw + DOORMARGE > d.u0 && u - hw - DOORMARGE < d.u1)) return 'deur';
  if ((D.jt || []).some((j) => u + hw > j - 5 && u - hw < j + 5)) return 'naad'; return null; }
// legenda: de componenten die op deze wanduitslag staan
function uLegend(D) {
  const m = new Map();
  for (const p of D.pts.slice().sort((a, b) => a.u - b.u)) {
    const st = p.ghost ? 'g' : p.rem ? 'x' : p.red || p.opt ? 'o' : 'b'; const k = p.sym + '|' + st;
    if (!m.has(k)) m.set(k, { sym: p.sym, st, n: 0, hs: new Set(), tags: new Set() }); const e = m.get(k); e.n++; e.hs.add(Math.round(p.h)); if (p.opt) e.tags.add(p.opt); }
  const ST = { b: 'bestaand', o: 'kopersoptie', x: 'vervalt (optie)', g: 'oude plek (verplaatst)' };
  const rows = [...m.values()].map((e) => ({ ...e, name: NAMES[e.sym] || e.sym, stl: ST[e.st], hl: [...e.hs].sort((a, b) => a - b).join(' / '), tl: [...e.tags].join(', ') }));
  const extra = [];
  const cnt = (ds) => new Set(ds.map((d) => Math.round(d.u0 / 50) + '|' + Math.round(d.u1 / 50))).size; // één opening = één deur, ook als het model er twee in heeft
  const dd = D.doors.filter((d) => d.t === 'd'), ww = D.doors.filter((d) => d.t === 'w');
  if (dd.length) extra.push({ k: 'deur', name: 'Deur', n: cnt(dd) }); if (ww.length) extra.push({ k: 'raam', name: 'Raam', n: cnt(ww) });
  const SWN = { d: 'Draairichting draaiend', k: 'Kiepraam', dk: 'Draai-kiepraam' };
  for (const k of ['d', 'k', 'dk']) { const ss = D.swings.filter((q) => q.k === k); if (ss.length) extra.push({ k: 'sw-' + k, name: SWN[k] + (ss.some((q) => q.out) ? ' (gestreept = draait van je af)' : ''), n: 0 }); }
  if (D.kit.length) extra.push({ k: 'kit', name: 'Keukenblok', n: 0 });
  if ((D.spar || []).length) extra.push({ k: 'spar', name: 'Sparing: dit deel van de wand vervalt', n: D.spar.length });
  if (D.ah.length) extra.push({ k: 'ah', name: 'Achterhout', n: D.ah.length });
  if (D.jt.length) extra.push({ k: 'naad', name: 'Naad tussen wanden van verschillend materiaal', n: D.jt.length });
  return { rows, extra };
}
function legSym(r) { return frontSym({ u: 0, h: 0, sym: r.sym, ghost: r.st === 'g', rem: r.st === 'x', red: r.st === 'o' || r.st === 'x' }); }
function legExtra(k) { if (k === 'spar') return '<path class="uweg" d="M-110 -80H110V80H-110ZM-110 -80L110 80M110 -80L-110 80"/>'; if (k === 'kit') return '<rect class="ukit" x="-130" y="-80" width="260" height="160"/>'; if (/^sw-/.test(k)) return '<rect class="udoor" x="-90" y="-95" width="180" height="190"/>' + swingSvg({ u0: -90, u1: 90, z0: -95, z1: 95, k: k.slice(3), hinge: 0 }); return k === 'deur' || k === 'raam' ? '<rect class="udoor" x="-110" y="-80" width="220" height="160"/>' : k === 'ah' ? '<g class="uah"><rect x="-120" y="-70" width="240" height="140"/></g>' : '<path class="ujoint" d="M0 -90V90"/>'; }
function renderLegend(D) {
  const { rows, extra } = uLegend(D); const el = $('#uLeg'); if (!el) return;
  if (!rows.length && !extra.length) { el.innerHTML = ''; return; }
  const ic = (inner) => `<svg viewBox="-190 -115 380 230" aria-hidden="true">${inner}</svg>`;
  el.innerHTML = `<b>Legenda</b><ul>${rows.map((r) => `<li>${ic(legSym(r))}<span><b>${r.n}×</b> ${esc(r.name)}<small>${esc(r.stl)} · h ${esc(r.hl)} mm${r.tl ? ' · ' + esc(r.tl) : ''}</small></span></li>`).join('')}${extra.map((x) => `<li>${ic(legExtra(x.k))}<span>${x.n > 1 && x.k !== 'naad' ? '<b>' + x.n + '×</b> ' : ''}${esc(x.name)}</span></li>`).join('')}</ul>`;
}
// draairichtingssymbool in aanzicht: de punt wijst naar de scharnieren; gestreept = draait van je af
function swingSvg(q) { const { u0, u1 } = q, z0 = -q.z0, z1 = -q.z1, zm = (z0 + z1) / 2, um = (u0 + u1) / 2; const h = q.hinge ? u1 : u0, l = q.hinge ? u0 : u1; let d = '';
  if (q.k === 'd' || q.k === 'dk') d += `M${l} ${z1}L${h} ${zm}L${l} ${z0}`; if (q.k === 'k' || q.k === 'dk') d += `M${u0} ${z1}L${um} ${z0}L${u1} ${z1}`;
  return `<path class="uswing${q.out ? ' away' : ''}${q.opt ? ' opt' : ''}" d="${d}"/>`; }
/* Het aanzicht als SVG, voor het scherm en voor de PDF. t = grootte van tekst en maatlijnen ten opzichte van het scherm (in de PDF hangt die van de schaal af);
   voor de PDF (o.pdf) alleen een rood kader om nieuwe punten die niet passen, en een korte vloerlijn. */
function uitslagSvg(f, D, t = 1, o2 = {}) {
  const { L, pts, doors, ah } = D, H = f.H, LR = Math.round(L), px = (n) => (t === 1 ? '' : ` style="font-size:${Math.round(n * t)}px"`), rand = o2.pdf ? 40 * t : 450, tekst = (cls, x, y, s, anc = 'middle', n = 78, extra = '') => `<text class="${cls}" x="${Math.round(x)}" y="${Math.round(y)}" text-anchor="${anc}"${px(n)}${extra}>${esc(s)}</text>`;
  const open = f.open || {}; let s2 = `<rect class="ufloor" x="${-rand}" y="0" width="${L + 2 * rand}" height="60"/><rect class="uwall${f.nieuw ? ' nw' : ''}" x="0" y="${-H}" width="${L}" height="${H}"${open.l || open.r ? ' style="stroke:none"' : ''}/>`;
  // de wand loopt verder langs een open verbonden kamer: daar geen hoek maar een stippellijn, met de rest van de lengte
  if (open.l || open.r) { s2 += `<path class="urand" d="M0 ${open.l ? -H : `0V${-H}`}H${L}${open.r ? '' : 'V0'}"/>`;
    for (const [k, x, d] of [['l', 0, -1], ['r', L, 1]]) if (open[k]) { const tx = x + d * 60 * t; s2 += `<path class="uopen" d="M${x} 0V${-H}"/>` + tekst('ulab', tx, -H / 2, open[k].naam ? `loopt ${Math.round(open[k].mm)} mm door: ${open[k].naam}` : 'gevel loopt door', 'middle', 60, ` transform="rotate(${d < 0 ? -90 : 90} ${Math.round(tx)} ${Math.round(-H / 2)})"`); } }
  // stukken op een andere diepte (koker, voorzetwand) en stukken die niet tot het plafond komen
  for (const q of f.delen || [{ u0: 0, u1: L, d: 0, z: f.zt }]) { const u0 = Math.max(0, q.u0), u1 = Math.min(L, q.u1), z = q.z && q.z < H - 300 ? q.z : H; if (u1 - u0 < 30 || (Math.abs(q.d) < 20 && z === H)) continue; s2 += `<path class="udeel" d="M${Math.round(u0)} 0V${-z}H${Math.round(u1)}V0"/>`; }
  const gaten = []; for (const d of doors) { const q = gaten.find((w) => Math.abs(w.u0 - d.u0) < 25 && Math.abs(w.u1 - d.u1) < 25 && w.z0 < d.z1 && w.z1 > d.z0); if (q) { q.z0 = Math.min(q.z0, d.z0); q.z1 = Math.max(q.z1, d.z1); if (d.t === 'd') q.t = 'd'; } else gaten.push({ ...d }); } // kozijn, deurblad en stelkozijn in dezelfde opening als één
  for (const d of gaten.sort((a, b) => b.u1 - b.u0 - (a.u1 - a.u0))) s2 += `<rect class="udoor" x="${d.u0}" y="${-d.z1}" width="${d.u1 - d.u0}" height="${d.z1 - d.z0}"/>` + tekst('ulab', (d.u0 + d.u1) / 2, -d.z1 + 60 + 60 * t, d.t === 'w' ? 'raam' : d.t === 'd' ? 'deur' : d.t === 'k' ? '' : d.z0 < 100 ? 'doorgang' : 'sparing', 'middle', 60);
  for (const d of D.dweg) s2 += `<rect class="uweg" x="${d.u0}" y="${-d.z1}" width="${d.u1 - d.u0}" height="${d.z1 - d.z0}"/>` + tekst('ulab uwegt', (d.u0 + d.u1) / 2, -d.z1 + 60 + 60 * t, d.txt || 'deur vervalt', 'middle', 60);
  for (const d of D.spar || []) s2 += `<rect class="uweg" x="${d.u0}" y="${-d.z1}" width="${d.u1 - d.u0}" height="${d.z1 - d.z0}"/><path class="uweg" d="M${d.u0} ${-d.z0}L${d.u1} ${-d.z1}M${d.u0} ${-d.z1}L${d.u1} ${-d.z0}"/>` + tekst('ulab uwegt', (d.u0 + d.u1) / 2, -d.z1 + 60 + 60 * t, `${d.opt ? d.opt + ' ' : ''}${mm(d.u1 - d.u0)} × ${mm(d.z1 - d.z0)}`, 'middle', 60);
  for (const o of ah) s2 += `<g class="uah${o2.sel === o.id ? ' sel' : ''}" data-ah="${o.id}"><rect x="${o.u}" y="${-(o.z + o.h)}" width="${o.w}" height="${o.h}"/>${tekst('', o.u + o.w / 2, -(o.z + o.h / 2) + 35 * t, optTag(o), 'middle', 70)}</g>`;
  nummersUitElkaar(pts, t); for (const p of pts) if (/^raam-/.test(p.sym)) s2 += frontSym(p, t); for (const p of pts) if (!/^raam-/.test(p.sym)) s2 += frontSym(p, t);
  for (const q of D.kit) s2 += `<rect class="ukit${o2.kaal ? ' vast' : ''}" x="${q.u0}" y="${-q.z1}" width="${q.u1 - q.u0}" height="${q.z1 - q.z0}"/>`;
  for (const q of D.swings) s2 += swingSvg(q);
  for (const j of D.jt) s2 += `<path class="ujoint" d="M${j} 0V${-H}"/>`;
  // dozen die (deels) in een deuropening of tegen het kozijn zitten: rood markeren
  let nBad = 0; for (const p of pts) { if (p.ghost || p.rem || p.inr || (o2.pdf && !p.red)) continue; const [hw, hh] = doosHalf(p.sym, p.v); if (!ueBad(D, p.sym, p.u, p.h, p.v)) continue; nBad++; s2 += `<rect class="ubad" x="${p.u - hw - 25}" y="${-(p.h + hh + 25)}" width="${hw * 2 + 50}" height="${hh * 2 + 50}"/>`; }
  if (o2.kaal) return { s: s2, nBad }; // de keukentekening heeft eigen maatlijnen
  // maatvoering: kettingmaat onder; getallen die niet naast elkaar passen, gaan een regel lager
  const mp = pts.filter((p) => !p.inr), xs = [...new Set([0, LR, ...mp.map((p) => Math.round(p.u)), ...ah.flatMap((o) => [Math.round(o.u), Math.round(o.u + o.w)]), ...(D.spar || []).concat(doors, D.dweg, (f.delen || []).filter((q) => Math.abs(q.d) >= 40)).flatMap((d) => [Math.round(d.u0), Math.round(d.u1)])])].filter((v) => v >= 0 && v <= LR).sort((a, b) => a - b);
  const enkel = xs.length === 2, dy = 60 + 170 * t, k = 50 * t, kd = 25 * t, rij = [-Infinity, -Infinity, -Infinity, -Infinity], ry = [-40 * t, 90 * t, 170 * t, 250 * t]; if (!enkel) s2 += `<path class="udim" d="M0 ${dy}H${L}${xs.map((x) => `M${x} ${dy - k}V${dy + k}M${x - kd} ${dy + kd}L${x + kd} ${dy - kd}`).join('')}"/>`;
  for (let i = 0; i < xs.length - 1; i++) { const v = xs[i + 1] - xs[i], m = (xs[i] + xs[i + 1]) / 2, b = String(v).length * 22 * t + 16 * t; if (v < 20 || enkel) continue; let r = rij.findIndex((e) => m - b >= e); if (r < 0) r = rij.indexOf(Math.min(...rij)); rij[r] = m + b; s2 += tekst('udt', m, dy + ry[r], v); }
  const dt = dy + (enkel ? 0 : rij[3] > 0 ? 420 : rij[2] > 0 ? 340 : rij[1] > 0 ? 260 : 200) * t; s2 += `<path class="udim" d="M0 ${dt}H${L}M0 ${dt - k}V${dt + k}M${L} ${dt - k}V${dt + k}"/>` + tekst('udt b', L / 2, dt - 30 * t, LR);
  // hoogtes links, met genoeg ruimte ertussen
  const hs = [...new Set([...mp.map((p) => Math.round(p.h)), ...ah.flatMap((o) => [o.z, o.z + o.h]), ...(D.spar || []).flatMap((d) => [Math.round(d.z0), Math.round(d.z1)])])].filter((h) => h > 0 && h < H).sort((a, b) => a - b), hp = hs.slice(); const st = 82 * t;
  for (let i = 0; i < hp.length; i++) hp[i] = Math.max(hp[i], (i ? hp[i - 1] : -Infinity) + st); for (let i = hp.length - 1; i >= 0; i--) hp[i] = Math.min(hp[i], (i < hp.length - 1 ? hp[i + 1] : H) - st);
  const hx = -(o2.pdf ? 130 * t : 200) - (open.l ? 90 * t : 0); s2 += `<path class="udim" d="M${hx} 0V${-H}${[0, ...hs, H].map((h) => `M${hx - k} ${-h}H${hx + k}`).join('')}${hs.map((h, i) => (Math.abs(hp[i] - h) > 8 * t ? `M${hx - k} ${-h}L${hx - k - 40 * t} ${-hp[i]}` : '')).join('')}"/>`;
  const los = hs.some((h, i) => Math.abs(hp[i] - h) > 8 * t) ? 100 * t : 60 * t; hs.forEach((h, i) => { s2 += tekst('udt', hx - los, -hp[i] + 27 * t, h, 'end'); }); s2 += tekst('udt', hx - los, -H + 27 * t, H, 'end');
  return { s: s2, nBad, links: -hx + los + 190 * t, rechts: (open.r ? 130 : 50) * t, onder: dt + 60 * t, boven: Math.max(0, ...pts.filter((p) => p.opt && !p.ghost).map((p) => p.h + frontMaat(p)[1] / 2 + (p.ty || 0) + 110 * t - H)) };
}
// optienummers die over elkaar vallen, gaan een regel hoger; bij een afdekraam staan ze boven het raam
function nummersUitElkaar(pts, t = 1) {
  const los = [], l = pts.filter((p) => p.opt && !p.ghost), top = (p) => { const r = p.inr && pts.find((q) => q.key === p.key && /^raam-/.test(q.sym)); return r ? r.h + frontMaat(r)[1] / 2 : p.h + frontMaat(p)[1] / 2; };
  for (const p of l.sort((a, b) => (/^raam-/.test(a.sym) ? 1 : 0) - (/^raam-/.test(b.sym) ? 1 : 0) || top(a) - top(b) || a.u - b.u)) { const w = String(p.opt).length * 21 * t + 14 * t; let y = top(p); while (los.some((q) => Math.abs(q.u - p.u) < q.w + w && Math.abs(q.y - y) < 80 * t)) y += 84 * t; los.push({ u: p.u, y, w }); p.ty = y - (p.h + frontMaat(p)[1] / 2); }
}
function renderUitslag() {
  if (!US) return; const f = US.face; const D = uitslagData(); const { L, pts, ah } = D; const H = f.H;
  for (const p of pts) { if (p.key && US.drag && p.key === US.drag.key) { p.u = US.drag.u; p.h = US.drag.h; } if (p.key && p.key === US.selE) p.sel = 1; }
  US.pts = pts; const T = uitslagSvg(f, D, 1, { sel: US.sel }), nBad = T.nBad; let s2 = T.s;
  const pad = Math.max(450, T.links), top = Math.max(380, T.boven + 60), vb = [-pad, -(H + top), L + pad + 450, H + top + Math.max(520, T.onder + 30)];
  if (US.ghost) { const g = US.ghost; s2 += `<rect class="uah ghost" x="${Math.min(g.u0, g.u1)}" y="${-Math.max(g.z0, g.z1)}" width="${Math.abs(g.u1 - g.u0)}" height="${Math.abs(g.z1 - g.z0)}"/>`; }
  const sv = $('#usvg'); sv.setAttribute('viewBox', vb.map(Math.round).join(' ')); sv.innerHTML = s2; renderUEdit(); US.D = D; renderLegend(D);
  const nm = naamKort(f.wname);
  $('#uT').textContent = `Wanduitslag${f.room ? ' · ' + f.room : ''}${f.bnr ? ' · bnr ' + f.bnr : ''}`;
  const okMat = ahMat(f.mat);
  $('#uInfo').innerHTML = `${esc(nm || 'wand')} · ${esc((MATCLS.find((m) => m[0] === f.mat) || [])[1] || f.mat)} · lengte ${Math.round(L)} mm · hoogte ${H} mm${f.lb ? ` · <b class="danger">${f.lbg ? 'waarschijnlijk dragend' : 'dragend'}</b>` : ''}${nBad ? `<br><span class="danger">Let op: ${nBad === 1 ? 'één inbouwdoos zit' : nBad + ' inbouwdozen zitten'} (deels) in een deuropening, op de aansluiting kozijn/wand, over de naad tussen twee wanden of buiten het wandvlak (rood omkaderd). Sleep ${nBad === 1 ? 'hem' : 'ze'} naar een plek in de wand.</span>` : ''}`;
  if (!okMat) US.draw = false; $('#uDraw').hidden = $('#uAdd').hidden = !okMat;
  $('#uDraw').setAttribute('aria-pressed', US.draw ? 'true' : 'false'); $('#uDraw').disabled = !C('achterhout');
  $('#uList').innerHTML = ah.length ? `<table class="ahl"><thead><tr><th>Optie</th><th>Van links</th><th>Breedte</th><th>Onderkant</th><th>Hoogte</th><th></th></tr></thead><tbody>${ah.map((o) => `<tr class="${US.sel === o.id ? 'on' : ''}"><td class="code">${esc(optTag(o))}</td>${['u', 'w', 'z', 'h'].map((k) => `<td><input type="number" step="10" min="0" value="${o[k]}" data-ahf="${k}" data-id="${o.id}"></td>`).join('')}<td><button class="x" data-ahdel="${o.id}" aria-label="Verwijderen">×</button></td></tr>`).join('')}</tbody></table>`
    : !okMat ? '' : `<p class="muted">${C('achterhout') ? 'Nog geen achterhout op deze wand. Klik op "Achterhout tekenen" en sleep een rechthoek, of gebruik de knop eronder.' : 'De optielijst heeft geen optie voor achterhout (zet "achterhout" in de kolom Soort of in de omschrijving).'}</p>`;
}
// wanduitslag in een los venster (bijv. op een tweede monitor)
function popUitslag() {
  if (UPOP && !UPOP.closed) { UPOP.focus(); return; }
  let w = null; try { w = window.open('', 'ko_wanduitslag', 'popup=yes,width=1280,height=820'); } catch { w = null; }
  if (!w || !w.document) { toast('Een los venster wordt hier niet toegestaan door de browser. Open de app in een eigen tabblad of sta pop-ups toe.'); return; }
  const d = w.document; d.open(); d.write('<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><title>Wanduitslag</title></head><body class="upop"></body></html>'); d.close();
  for (const st of document.querySelectorAll('style')) d.head.appendChild(d.importNode(st, true));
  for (const ln of document.querySelectorAll('link[rel="stylesheet"]')) d.head.appendChild(d.importNode(ln, true));
  const css = d.createElement('style'); css.textContent = 'body.upop{margin:0;background:#fff;font-family:"IBM Plex Sans",Arial,sans-serif}body.upop .ubox{position:static;max-width:none;width:auto;height:100vh;box-sizing:border-box;border-radius:0;box-shadow:none;display:flex;flex-direction:column}body.upop .usvg{flex:1 1 auto;height:auto;min-height:0}#uPop{display:none}'; d.head.appendChild(css);
  // symbolen (defs) meenemen voor eventuele verwijzingen
  const box = $('#uitslag .dlgbox'); d.body.appendChild(d.adoptNode(box));
  for (const [t, f, o] of DOCH) d.addEventListener(t, f, o);
  $('#uitslag').hidden = true; UPOP = w; renderUitslag();
  w.addEventListener('beforeunload', () => { try { const b = w.document.querySelector('.dlgbox'); if (b) document.getElementById('uitslag').appendChild(document.adoptNode(b)); } catch { /* */ } UPOP = null; US = null; });
  toast('Wanduitslag staat in een los venster; sleep het naar je tweede scherm. Nieuwe wanduitslagen verschijnen daar.');
}
// element in de uitslag: gegevens en bewerken
function ueInfo(key) {
  const [t, id] = [key.slice(0, 1), key.slice(2)];
  if (t === 'u') { const it = G.items.get(id); if (!it) return null; const o = optsFor(id)[0]; return { t, it, o, sym: o && o.kind === 'change' ? o.sym : it.kind, name: NAMES[it.kind] || it.kind, x: it.x, y: it.y, h: it.h }; }
  const o = optById(id); if (!o) return null;
  if (t === 's') return o.sw ? { t, o, sym: 'sch-1', name: 'Schakelaar bij ' + (optTag(o) || optDesc(o)), x: o.sw.x, y: o.sw.y, h: o.sw.h } : null;
  return { t, o, sym: o.sym, name: (optTag(o) ? optTag(o) + ' ' : '') + optDesc(o), x: o.x, y: o.y, h: o.h };
}
function renderUEdit() {
  const el = $('#uEdit'); if (!el) return; const k = US && US.selE; const inf = k && ueInfo(k);
  if (!inf) { el.innerHTML = '<p class="muted">Klik op een wcd of schakelaar in het aanzicht om hem te verplaatsen of de hoogte aan te passen; je kunt hem ook verslepen.</p>'; return; }
  const p = (US.pts || []).find((q) => q.key === k); const u = p ? Math.round(p.u) : 0;
  const it = inf.t === 'u' ? inf.it : null; const o = inf.o;
  const acts = [];
  if (it && !(o && o.kind === 'remove')) { if (it.kind === 'wcd-1' && C('dubbel')) acts.push(['dubbel', 'Enkel → dubbel']); if (it.wcd && C('vervalt')) acts.push(['vervalt', 'Vervalt']); }
  el.innerHTML = `<div class="uedit"><b>${esc(inf.name)}</b>${o && it ? ` <span class="muted">· optie ${esc(optTag(o) || o.kind)}</span>` : ''}
   <label>Van links (mm)<input type="number" step="10" value="${u}" data-ue-u="${esc(k)}"></label><label>Hoogte (mm +vl)<input type="number" step="10" value="${Math.round(inf.h || 0)}" data-ue-h="${esc(k)}"></label>
   ${acts.map(([a, l]) => `<button data-act="${a}" data-u="${esc(it.uid)}" data-ue-act="1">${esc(l)}</button>`).join('')}
   ${it && o ? `<button data-ue-reset="${esc(k)}">Optie op dit punt vervalt (terug naar origineel)</button>` : ''}${!it && o && inf.t === 'o' ? `<button class="danger" data-ue-del="${esc(o.id)}">Optie verwijderen</button>` : ''}</div>`;
}
// verplaatsen langs het wandvlak / andere hoogte
function ueMove(key, u, h) {
  const f = US.face; const L = Math.hypot(f.bx - f.ax, f.by - f.ay) || 1; const inf = ueInfo(key); if (!inf) return false;
  h = Math.max(0, Math.min(f.H, Math.round(h / 10) * 10)); const [hw, hb] = doosHalf(inf.sym, inf.o && inf.o.kind === 'raam' && inf.o.dir === 'v');
  // de doos moet helemaal in de wand zitten: niet over het eind van het wandvlak en niet in/tegen een deuropening
  { const hh = hb * 2; const mg = hw + DOORMARGE; let tries = 0; u = Math.max(hw, Math.min(L - hw, u));
    const D = uitslagData(); const blk = [...D.near.filter((dr) => !(h - hh / 2 > dr.z1 || h + hh / 2 < dr.z0)).map((dr) => [dr.u0 - mg, dr.u1 + mg]), ...D.jt.map((j) => [j - hw - 5, j + hw + 5])];
    let dir = 0; for (let k = 0; k < 4; k++) { let moved = false; for (const [a, b] of blk) { if (u > a && u < b) { const toA = (u - a < b - u && a >= hw) || b > L - hw; u = toA ? a : b; dir = toA ? -1 : 1; tries++; moved = true; } } if (!moved) break; }
    if (dir) u = dir < 0 ? Math.floor((u - 1) / 10) * 10 : Math.ceil((u + 1) / 10) * 10; // afronden van de deur/naad af
    if (u < hw - 1 || u > L - hw + 1) { toast('Hier past de inbouwdoos niet helemaal in de wand.'); return false; }
    if (tries) toast('Verschoven: een inbouwdoos moet helemaal in één wand zitten, niet in/tegen een deur of over de naad tussen wanden van verschillend materiaal.'); }
  u = Math.round(u / 10) * 10;
  const x = Math.round(f.ax + (f.bx - f.ax) * u / L), y = Math.round(f.ay + (f.by - f.ay) * u / L); const dx = f.nx, dy = f.ny;
  if (inf.t === 'u') {
    const it = inf.it; const same = Math.hypot(x - it.x, y - it.y) < 15 && h === it.h;
    if (b2bBlock({ st: f.st, x, y, dx, dy, h, sym: inf.sym }, new Set([it.uid, ...optsFor(it.uid).map((q) => q.id)]))) return false;
    pushUndo(); const prev = optsFor(it.uid)[0]; let weg = []; if (same) P.options = P.options.filter((q) => !(q.ref === it.uid && q.kind === 'move'));
    else { const sp = spaceAt(f.st, x + dx * 300, y + dy * 300); const bwr = bwAt(f.st, x, y, dx, dy, null);
      weg = metPunt(it.uid, { id: prev && prev.kind === 'move' ? prev.id : newId(), parent: (prev && prev.parent) || UI.childOf || null, ...snapRole('move'), kind: 'move', ref: it.uid, sym: it.kind, bnr: it.bnr || (sp && sp.bnr) || UI.bnr, st: f.st, room: (sp && sp.name) || it.room, x, y, dx, dy, h, hStd: it.h, tbv: '', d: today(), bw: bwr.bw, bwWhy: bwr.why, wet: /badkamer|keuken$/i.test(it.room || '') });
      vervangen(weg.filter((q) => q.kind !== 'move')); }
    US.selE = same ? key : (() => { const m = optsFor(it.uid)[0]; return m ? 'o:' + m.id : key; })();
  } else {
    const o = inf.o; const skip = new Set([o.id, o.ref, inf.t === 's' ? o.id + '|sw' : null].filter(Boolean));
    if (b2bBlock({ st: f.st, x, y, dx, dy, h, sym: inf.sym }, skip)) return false;
    pushUndo();
    if (inf.t === 's') Object.assign(o.sw, { x, y, dx, dy, h }); else { Object.assign(o, { x, y, dx, dy, h }); const sp = spaceAt(f.st, x + dx * 300, y + dy * 300); if (sp) o.room = sp.name;
      if (o.kind === 'move') { const it = G.items.get(o.ref); if (it && Math.hypot(x - it.x, y - it.y) < 15 && h === it.h) { P.options = P.options.filter((q) => q !== o); US.selE = 'u:' + it.uid; } } }
  }
  save(); renderPlan(); return true;
}
{
  document.addEventListener('change', (e) => { const t = e.target; if (!t.dataset) return;
    if (t.dataset.ueU || t.dataset.ueH) { const k = t.dataset.ueU || t.dataset.ueH; const p = (US.pts || []).find((q) => q.key === k); if (!p) return;
      const u = t.dataset.ueU ? +t.value : p.u, h = t.dataset.ueH ? +t.value : p.h; if (Math.round(u) === Math.round(p.u) && Math.round(h) === Math.round(p.h)) return; setTimeout(() => { ueMove(k, u, h); renderUitslag(); }, 0); } });
  document.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('[data-ue-del],[data-ue-reset],[data-ue-act]'); if (!t || !US) return;
    if (t.dataset.ueDel) { delOpt(t.dataset.ueDel); US.selE = null; renderUitslag(); renderPlan(); }
    if (t.dataset.ueReset) { const id = t.dataset.ueReset.slice(2); pushUndo(); P.options = P.options.filter((q) => q.ref !== id && q.bijRef !== id); save(); renderPlan(); renderUitslag(); }
    if (t.dataset.ueAct) setTimeout(() => renderUitslag(), 0); });
}
function addAchterhout(u, z, w, h) {
  const f = US.face, L = Math.hypot(f.bx - f.ax, f.by - f.ay); const e = C('achterhout'); if (!e || !ahMat(f.mat)) return;
  u = Math.max(0, Math.round(u / 10) * 10); w = Math.max(50, Math.min(L - u, Math.round(w / 10) * 10)); z = Math.max(0, Math.round(z / 10) * 10); h = Math.max(50, Math.min(f.H - z, Math.round(h / 10) * 10));
  pushUndo(); const o = { id: newId(), parent: UI.childOf || null, ...snapRole('achterhout'), kind: 'achterhout', bnr: f.bnr || UI.bnr, st: f.st, room: f.room, face: { ax: f.ax, ay: f.ay, bx: f.bx, by: f.by, nx: f.nx, ny: f.ny }, mat: f.mat, u, w, z, h, d: today() };
  const [ax, ay] = anchor(o); o.x = Math.round(ax); o.y = Math.round(ay); P.options.push(o); US.sel = o.id; save(); renderUitslag(); renderPlan();
}
function achterhoutSvg(o, cls, attr) {
  const f = o.face, L = Math.hypot(f.bx - f.ax, f.by - f.ay) || 1; const ux = (f.bx - f.ax) / L, uy = (f.by - f.ay) / L; const t = 45;
  const a = [f.ax + ux * o.u, f.ay + uy * o.u], b = [f.ax + ux * (o.u + o.w), f.ay + uy * (o.u + o.w)];
  const p = [a, b, [b[0] - f.nx * t, b[1] - f.ny * t], [a[0] - f.nx * t, a[1] - f.ny * t]];
  return `<g class="ahp ${cls}"${attr}><path d="${pathOf(p)}"/></g>` + tag((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, f.nx, f.ny, optTag(o));
}
async function exportUitslag() {
  if (!US) return; const css = $('#ucss').textContent; const sv = $('#usvg').cloneNode(true); sv.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const vb = sv.getAttribute('viewBox').split(' ').map(Number); const title = `<text x="${vb[0] + 40}" y="${vb[1] + 120}" font-size="110" font-weight="600" font-family="Arial">${esc($('#uT').textContent)} · ${esc(P.project || '')}</text><text x="${vb[0] + 40}" y="${vb[1] + 240}" font-size="70" font-family="Arial">${esc($('#uInfo').textContent)}</text>`;
  let leg = ''; if (US.D) { const { rows, extra } = uLegend(US.D); const all = [...rows.map((r) => ({ g: legSym(r), t: `${r.n}× ${r.name}`, s: `${r.stl} · h ${r.hl} mm${r.tl ? ' · ' + r.tl : ''}` })), ...extra.map((x) => ({ g: legExtra(x.k), t: (x.n > 1 && x.k !== 'naad' ? x.n + '× ' : '') + x.name, s: '' }))];
    if (all.length) { const cw = 1500, rh = 260, cols = Math.max(1, Math.floor((vb[2] - 80) / cw)); const nr = Math.ceil(all.length / cols); const y0 = vb[1] + vb[3] + 60;
      leg = `<text x="${vb[0] + 40}" y="${y0 + 80}" font-size="90" font-weight="600" font-family="Arial">Legenda</text>` + all.map((a, i) => { const x = vb[0] + 40 + (i % cols) * cw, y = y0 + 230 + Math.floor(i / cols) * rh; return `<g transform="translate(${x + 170} ${y})">${a.g}</g><text x="${x + 380}" y="${y + 5}" font-size="70" font-family="Arial">${esc(a.t)}</text>${a.s ? `<text x="${x + 380}" y="${y + 85}" font-size="55" fill="#5b6870" font-family="Arial">${esc(a.s)}</text>` : ''}`; }).join('');
      vb[3] += 60 + 160 + nr * rh; sv.setAttribute('viewBox', vb.join(' ')); } }
  const out = `<?xml version="1.0" encoding="UTF-8"?>\n${sv.outerHTML.replace(/^<svg([^>]*)>/, (m) => m + `<style>${css}</style>` + title).replace(/<\/svg>$/, leg + '</svg>')}`;
  await download(fname(`_wanduitslag${US.face.bnr ? '_bnr' + US.face.bnr : ''}.svg`), out);
}
// slepen in de uitslag
{
  const sv = $('#usvg'); let dr = null;
  const pt = (e) => { const p = sv.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(sv.getScreenCTM().inverse()); return { u: q.x, z: -q.y }; };
  let ed = null;
  sv.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('[data-ue]'); if (g && US && !US.draw) { const k = g.dataset.ue; const p = (US.pts || []).find((q) => q.key === k); US.selE = k; US.sel = null; if (p) { const q = pt(e); ed = { k, du: p.u - q.u, dh: p.h - q.z, u0: p.u, h0: p.h, moved: false }; sv.setPointerCapture(e.pointerId); } renderUitslag(); return; }
    const t = e.target.closest('[data-ah]'); if (t && !US.draw) { US.sel = t.dataset.ah; US.selE = null; renderUitslag(); return; }
    if (!US || !US.draw) return; const q = pt(e); dr = { u0: q.u, z0: q.z, u1: q.u, z1: q.z }; sv.setPointerCapture(e.pointerId);
  });
  sv.addEventListener('pointermove', (e) => { if (ed) { const q = pt(e); const u = Math.round((q.u + ed.du) / 10) * 10, h = Math.round((q.z + ed.dh) / 10) * 10; if (Math.abs(u - ed.u0) > 20 || Math.abs(h - ed.h0) > 20) ed.moved = true; if (ed.moved) { US.drag = { key: ed.k, u, h }; renderUitslag(); } return; }
    if (!dr) return; const q = pt(e); dr.u1 = q.u; dr.z1 = q.z; US.ghost = dr; renderUitslag(); });
  sv.addEventListener('pointerup', () => { if (ed) { const d = US.drag; const k = ed.k; ed = null; US.drag = null; if (d) ueMove(k, d.u, d.h); renderUitslag(); return; }
    if (!dr) return; const g = dr; dr = null; US.ghost = null; const w = Math.abs(g.u1 - g.u0), h = Math.abs(g.z1 - g.z0); if (w < 40 || h < 40) { renderUitslag(); return; } addAchterhout(Math.min(g.u0, g.u1), Math.min(g.z0, g.z1), w, h); US.draw = false; renderUitslag(); });
}
/* ---------- moeder-kind ---------- */
const optById = (id) => P.options.find((q) => q.id === id) || null;
const kidsOf = (id) => P.options.filter((q) => q.parent === id);
function descendants(id) { const out = []; const walk = (x) => { for (const k of kidsOf(x)) { out.push(k.id); walk(k.id); } }; walk(id); return out; }
function anchor(o) { if (o.kind === 'achterhout') { const f = o.face, L = Math.hypot(f.bx - f.ax, f.by - f.ay) || 1, t = (o.u + o.w / 2) / L; return [f.ax + (f.bx - f.ax) * t, f.ay + (f.by - f.ay) * t]; } return o.kind === 'wall' || o.kind === 'demo' ? [(o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2] : [o.x, o.y]; }
function optPrice(o) { if (o.kind === 'wall') { const e = wandVan(o); return e ? e.price : null; } const e = (o.ck && entry(o.ck)) || (o.role === 'move' ? C('move') : null); return e ? e.price : null; }
function optLabel(o) { return `${optTag(o)} ${optDesc(o)}`.trim(); }
function delOpt(id) {
  const o = optById(id); if (!o) return; pushUndo(); const ids = new Set([id, ...descendants(id)]);
  P.options = P.options.filter((q) => !ids.has(q.id)); UI.sel = null;
  if (UI.childOf && ids.has(UI.childOf)) stopKids();
  save(); if (ids.size > 1) toast(`${optLabel(o)} en ${ids.size - 1} kind-optie(s) verwijderd (Ctrl+Z = herstellen)`);
}
async function raamDel(id) {
  const r = optById(id); if (!r) return; const kids = raamKids(r);
  if (!kids.length) { delOpt(id); return; }
  const a = await dialog('Afdekraam verwijderen', `<p>In dit raam zitten ${kids.length} component(en). Moeten die ook weg?</p><p class="muted">Kies je "alleen het raam", dan blijven nieuwe componenten als losse optie staan en gaan bestaande punten terug naar hun oude plek.</p>`, [{ label: 'Alles verwijderen', cls: 'primary' }, { label: 'Alleen het raam' }, { label: 'Annuleren' }]);
  if (a.i === 0) { delOpt(id); return; }
  if (a.i !== 1) return;
  pushUndo(); for (const c of kids) { if (c.kind === 'raamitem') P.options = P.options.filter((q) => q.id !== c.id); else { delete c.inRaam; delete c.slot; c.parent = r.parent || null; } }
  P.options = P.options.filter((q) => q.id !== id); UI.sel = null; save(); toast('Afdekraam verwijderd; de componenten zijn losse opties geworden.');
}
function startKids(id) { UI.childOf = id; const o = optById(id); const b = $('#kidbar'); b.hidden = false; $('#kidtxt').textContent = `Kind-opties toevoegen aan ${o ? optLabel(o) : ''}: kies links een optie of klik op een elektrapunt.`; }
function stopKids() { UI.childOf = null; $('#kidbar').hidden = true; }
function famHtml(o) {
  const mom = o.parent && optById(o.parent); const kids = kidsOf(o.id);
  const cands = P.options.filter((q) => q.bnr === o.bnr && q.id !== o.id && !descendants(o.id).includes(q.id));
  return `<div class="fam"><h5>Moeder-kind</h5>
  ${mom ? `<p>Hoort bij <button class="lnk" data-sel-o="${mom.id}">${esc(optLabel(mom))}</button> · <button class="lnk" data-unlink="${o.id}">loskoppelen</button></p>`
    : cands.length ? `<label>Koppelen aan moeder<select data-of="parent" data-id="${o.id}"><option value="">—</option>${cands.map((q) => `<option value="${q.id}">${esc(optLabel(q))}${q.room ? ' · ' + esc(q.room) : ''}</option>`).join('')}</select></label>` : ''}
  ${kids.length ? `<ul class="kids">${kids.map((k) => `<li><button class="lnk" data-sel-o="${k.id}">${esc(optLabel(k))}</button><button class="x" data-unlink="${k.id}" aria-label="Loskoppelen" title="Loskoppelen">⨯</button></li>`).join('')}</ul>` : ''}
  ${(() => { const anc = new Set(); for (let q = o.parent && optById(o.parent); q; q = q.parent && optById(q.parent)) anc.add(q.id);
    const free = P.options.filter((q) => q.bnr === o.bnr && q.id !== o.id && !q.parent && !anc.has(q.id) && q.kind !== 'raamitem' && !q.inRaam);
    return free.length ? `<label>Bestaande optie als kind toevoegen<select data-adopt="${o.id}"><option value="">—</option>${free.map((q) => `<option value="${q.id}">${esc(optLabel(q))}${q.room ? ' · ' + esc(q.room) : ''}</option>`).join('')}</select></label>` : ''; })()}
  <button type="button" data-kids="${o.id}">${UI.childOf === o.id ? 'Bezig met kind-opties…' : '+ Nieuwe kind-optie toevoegen'}</button></div>`;
}
function wallSvg(o, cls, attr = '') {
  const p = wallPoly(o); const L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); const k = K();
  const mc = WANDMAT[o.mat] ? WANDMAT[o.mat][1] : 'overig';
  const mx = (o.x1 + o.x2) / 2, my = (o.y1 + o.y2) / 2; const dx = (o.x2 - o.x1) / (L || 1), dy = (o.y2 - o.y1) / (L || 1);
  let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
  const off = o.t / 2 + k * 9; const tx = mx - dy * off, ty = my + dx * off;
  let s = `<g class="nw ${cls}"${attr}><path class="nwp" fill="url(#pat-${mc})" d="${pathOf(p)}"/><path class="nwo" d="${pathOf(p)}"/>`;
  s += `<text class="dimt" x="${Math.round(tx)}" y="${Math.round(ty)}" font-size="${Math.round(k * 8)}" text-anchor="middle" transform="rotate(${ang.toFixed(1)} ${Math.round(tx)} ${Math.round(ty)})">${mm(L)}${o.hw ? ' × h ' + mm(o.hw) : ''}</text></g>`;
  if (o.id) s += tag(mx, my, dy, -dx, optTag(o));
  if (o.id && maatOn()) s += wallDims(o, cls.includes('dim') ? 'dim' : '');
  return s;
}
// positie van een nieuwe wand: afstand van beide wandvlakken tot de eerstvolgende wand
function wallDims(o, cls) {
  const L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 1; const ux = (o.x2 - o.x1) / L, uy = (o.y2 - o.y1) / L; const nx = -uy, ny = ux; let s3 = '';
  for (const sg of [1, -1]) for (const f of [0.25, 0.75]) {
    if (f === 0.75 && L < 1500) continue;
    const px = o.x1 + ux * L * f + nx * sg * (o.t / 2 + 2), py = o.y1 + uy * L * f + ny * sg * (o.t / 2 + 2);
    const d = rayHit(o.st, px, py, nx * sg, ny * sg); if (d == null || d > 12000) continue;
    s3 += dimSvg({ side: 'w', d, x0: px, y0: py, ux: nx * sg, uy: ny * sg, nx: ux, ny: uy, free: 1 }, cls);
    break;
  }
  return s3;
}
function crossSvg(x, y, cls) { const r = pxToMm(10); return `<g class="${cls}"><circle cx="${Math.round(x)}" cy="${Math.round(y)}" r="${Math.round(r * 0.6)}"/><path d="M${Math.round(x - r)} ${Math.round(y)}H${Math.round(x + r)}M${Math.round(x)} ${Math.round(y - r)}V${Math.round(y + r)}"/></g>`; }
const ALIGNHINT = ['1/4 Klik punt A op de PDF/DXF, bijv. een buitenhoek (klikt vast op lijnen; Shift = vrij, Esc = stoppen)', '2/4 Klik hetzelfde punt A in het model (klikt vast op wandhoeken)', '3/4 Klik punt B op de PDF/DXF, zo ver mogelijk van A', '4/4 Klik hetzelfde punt B in het model; de onderlegger draait mee'];
function optsFor(uid) { return P.options.filter((o) => o.ref === uid); }
// punten op dezelfde plek maar op verschillende hoogte: de onderste tegen de wand, hogere haaks op de wand ervoor
function stackOffsets(L, byRef) {
  const E = [];
  for (const it of L.items) { if (it.kind === 'ignore' || it.ceil) continue; const o = byRef.get(it.uid); if (o && o.kind === 'change') continue; E.push({ k: 'u' + it.uid, x: it.x, y: it.y, dx: it.dx, dy: it.dy, h: it.h || 0 }); }
  for (const o of P.options) { if (o.st !== UI.storey || o.x == null || !(o.kind === 'add' || o.kind === 'move' || o.kind === 'change')) continue; if (/^vloerpot/.test(o.sym || '')) continue; E.push({ k: 'o' + o.id, x: o.x, y: o.y, dx: o.dx, dy: o.dy, h: o.h || 0 }); }
  const cl = []; const OFF = new Map();
  for (const e of E) { const l = Math.hypot(e.dx || 0, e.dy || 0) || 1; e.nx = (e.dx || 0) / l; e.ny = (e.dy || 0) / l;
    const c = cl.find((q) => Math.abs(q.x - e.x) < 80 && Math.abs(q.y - e.y) < 80 && q.nx * e.nx + q.ny * e.ny > 0.7); if (c) c.m.push(e); else cl.push({ x: e.x, y: e.y, nx: e.nx, ny: e.ny, m: [e] }); }
  const S = 13.5 * K();
  for (const c of cl) { if (c.m.length < 2) continue; const hs = [...new Set(c.m.map((e) => Math.round(e.h / 50)))]; if (hs.length < 2) continue;
    c.m.sort((a, b) => a.h - b.h || (a.k < b.k ? -1 : 1)); c.m.forEach((e, i) => { if (i) OFF.set(e.k, [c.nx * S * i, c.ny * S * i]); }); }
  return OFF;
}
// verplaatste deur: oude gat dicht in het materiaal van de wand, nieuw gat met kozijn, en de vrije maat tot de dichtstbijzijnde hoek
function deurSvg(o, cls = '') {
  const q = deurenWeg(o.st).find((w) => w.o === o); if (!q) return ''; const mc = o.fmat || 'overig'; let s = '<g class="nw">' + q.vul.map(([a, b]) => `<path class="nwp" fill="url(#pat-${mc})" d="${pathOf(strookPoly(q, a, b))}"/><path class="nwo" d="${pathOf(strookPoly(q, a, b))}"/>`).join('') + '</g>';
  s += `<path d="${pathOf(strookPoly(q, ...q.nw, 2))}" style="fill:#fff;stroke:none"/><g class="${cls} odoor"><path d="${pathOf(strookPoly(q, ...q.nw))}"/></g>`;
  if (maatOn()) { const m = deurRuimte(o.st, q.d), l = m.l + o.dv, r = m.r - o.dv, links = l >= 150 && (l <= r || r < 150), k = links ? [q.nw[0] - l, q.nw[0]] : [q.nw[1], q.nw[1] + r], v = q.b + K() * 10, p = (u) => [q.fr.c[0] + q.fr.t[0] * u + q.fr.n[0] * v, q.fr.c[1] + q.fr.t[1] * u + q.fr.n[1] * v]; if (k[1] - k[0] >= 150 && k[1] - k[0] < 6000 - q.fr.hw) s += measSvg(p(k[0]), p(k[1])).replace('meet', 'deurmaat'); }
  return s;
}
function renderItems() {
  const L = G.by[UI.storey]; if (!L) return;
  let s = ''; const byRef = new Map(); for (const o of P.options) if (o.ref) byRef.set(o.ref, o);
  const OFF = stackOffsets(L, byRef); const sh = (k, x, y) => { const d = OFF.get(k); return d ? [x + d[0], y + d[1]] : [x, y]; };
  for (const it of L.items) {
    if (it.kind === 'ignore') continue;
    if ((it.lp && P.showLp === false) || (it.kind === 'rm' && P.showRm === false) || (it.misc && P.showMisc === false) || (it.mv && P.showMv === false)) continue;
    const o = byRef.get(it.uid); const dim = UI.bnr && it.bnr !== UI.bnr;
    const cls = 'it' + (it.sw ? ' sw' : '') + (dim ? ' dim' : '') + (UI.sel && UI.sel.u === it.uid ? ' sel' : '');
    const [ix, iy] = sh('u' + it.uid, it.x, it.y);
    if (o && (o.kind === 'move' || o.kind === 'remove' || o.kind === 'raamitem')) { s += symG(it.kind, ix, iy, it.dx, it.dy, cls + ' ghost', { attr: ` data-u="${esc(it.uid)}"` }); if (o.kind === 'remove') { const r = K() * 9; s += `<path class="x" d="M${it.x - r} ${it.y - r}L${it.x + r} ${it.y + r}M${it.x + r} ${it.y - r}L${it.x - r} ${it.y + r}"/>`; } continue; }
    if (o && o.kind === 'change') continue;
    s += symG(it.kind, ix, iy, it.dx, it.dy, cls, { attr: ` data-u="${esc(it.uid)}"`, ag: false, code: it.code });
  }
  // opties van deze verdieping
  // familie van de geselecteerde optie
  const fam = new Set(); const so = UI.sel && UI.sel.o && optById(UI.sel.o);
  if (so) { let top = so; while (top.parent && optById(top.parent)) top = optById(top.parent); fam.add(top.id); for (const d of descendants(top.id)) fam.add(d); }
  for (const o of P.options) {
    if (o.st !== UI.storey || !o.parent || !fam.has(o.id)) continue; const mo = optById(o.parent); if (!mo || mo.st !== o.st) continue;
    const [ax, ay] = anchor(o), [bx, by] = anchor(mo); s += `<path class="famlink" d="M${Math.round(ax)} ${Math.round(ay)}L${Math.round(bx)} ${Math.round(by)}"/>`;
  }
  for (const o of P.options) {
    if (o.st !== UI.storey) continue;
    const dim = UI.bnr && o.bnr !== UI.bnr; const cls = 'opt' + (dim ? ' dim' : '') + (UI.sel && UI.sel.o === o.id ? ' sel' : fam.has(o.id) ? ' famsel' : '');
    const attr = ` data-o="${esc(o.id)}"`;
    if (o.inRaam && optById(o.parent)) continue; // getekend in het raam
    if (o.kind === 'raamitem' || o.kind === 'bij') continue;
    if (o.kind === 'raam') { const sel = UI.sel && UI.sel.o && optById(UI.sel.o); const cl = cls + (sel && sel.inRaam && sel.parent === o.id ? ' sel' : ''); s += raamSvg(o, cl, attr); if (maatOn()) for (const dm of dimsFor(o)) s += dimSvg(dm, dim ? 'dim' : ''); s += tag(o.x, o.y, o.dx, o.dy, [optTag(o), ...raamKids(o).flatMap((q) => (q.kind === 'add' ? [optTag(q)] : bijVan(q.ref).map(optTag)))].filter(Boolean).join(' · ')); continue; }
    if (o.kind === 'wall') { s += wallSvg(o, cls, attr); continue; }
    if (o.kind === 'demo') { s += demoSvg(o, cls, attr); continue; }
    if (o.kind === 'group') { s += groupSvg(o, cls, attr); continue; }
    if (o.kind === 'achterhout') { s += achterhoutSvg(o, cls, attr); continue; }
    if (o.kind === 'vlak') { s += vlakSvg(o, cls, attr); continue; }
    if (o.kind === 'door') { const d = doorByKey(o.st, o.ref); const fr = d && doorFrame(G.by[o.st], d); if (fr) { const p = d.poly.map((q) => deurPunt(fr, q, o)); if (o.dv) s += deurSvg(o, cls); s += `<g class="${cls} odoor"${attr}><path d="${pathOf(p)}"/></g>`; s += tag(fr.c[0] + fr.t[0] * (o.dv || 0), fr.c[1] + fr.t[1] * (o.dv || 0), fr.n[0], fr.n[1], optTag(o)); } continue; }
    if (o.kind === 'doorrm') { const r = doorRect(o.st, o.ref); const d = doorByKey(o.st, o.ref); if (r) { if (doorFillsGap(o)) { const mc = o.fmat || 'overig'; s += `<g class="nw"><path class="nwp" fill="url(#pat-${mc})" d="${pathOf(r)}"/></g>`; } s += `<g class="${cls} odoorrm"${attr}><path d="${pathOf(r)}"/>${d ? `<path class="hit" d="${pathOf(d.poly)}"/>` : ''}</g>`; const fr = doorFrame(G.by[o.st], d); s += tag(fr.c[0], fr.c[1], -fr.n[0], -fr.n[1], optTag(o), 'rm'); } continue; }
    if (o.kind === 'doorfill') { const r = doorRect(o.st, o.ref); if (r) { const mc = WANDMAT[o.mat] ? WANDMAT[o.mat][1] : 'overig'; s += `<g class="nw ${cls}"${attr}><path class="nwp" fill="url(#pat-${mc})" d="${pathOf(r)}"/><path class="nwo" d="${pathOf(r)}"/></g>`; const fr = doorFrame(G.by[o.st], doorByKey(o.st, o.ref)); s += tag(fr.c[0], fr.c[1], fr.n[0], fr.n[1], optTag(o)); } continue; }
    if (o.kind === 'remove') { s += tag(o.x, o.y, o.dx, o.dy, optTag(o), 'rm'); continue; }
    if (o.kind === 'move') { const it = G.items.get(o.ref); if (it && Math.hypot(it.x - o.x, it.y - o.y) > 60) s += `<path class="arrow" d="M${Math.round(it.x)} ${Math.round(it.y)}L${Math.round(o.x)} ${Math.round(o.y)}" marker-end="url(#ah)"/>`; }
    if (o.sw) { s += `<path class="link" d="M${Math.round(o.x)} ${Math.round(o.y)}L${Math.round(o.sw.x)} ${Math.round(o.sw.y)}"/>`; s += symG('sch-1', o.sw.x, o.sw.y, o.sw.dx, o.sw.dy, cls, { attr, h: o.sw.h !== 1050 ? o.sw.h : null }); }
    { const [ox, oy] = sh('o' + o.id, o.x, o.y); s += symG(o.sym, ox, oy, o.dx, o.dy, cls, { attr, ag: o.ag, tbv: o.tbv, h: o.h !== o.hStd ? o.h : null }); }
    if (maatOn()) for (const dm of dimsFor(o)) s += dimSvg(dm, dim ? 'dim' : '');
    if (o.bw) { const k = K(); s += `<text class="lab bw" x="${Math.round(o.x - o.dx * k * 4)}" y="${Math.round(o.y - o.dy * k * 4 + k * 12)}" font-size="${k * 6}" text-anchor="middle">BW</text>`; }
    s += tag(o.x, o.y, o.dx, o.dy, optTags(o));
  }
  // geselecteerd element laten oplichten: gloed en een pulserende ring
  if (UI.sel) { const k = K(), r = Math.round(k * 12); const ring = (x, y) => `<g class="selhalo"><circle cx="${Math.round(x)}" cy="${Math.round(y)}" r="${r}" class="sh1" style="stroke-width:${Math.max(1, k * 2.2)}"/><circle cx="${Math.round(x)}" cy="${Math.round(y)}" r="${r}" class="sh2" style="stroke-width:${Math.max(1, k * 1.6)}"/></g>`;
    if (UI.sel.u) { const it = G.items.get(UI.sel.u); if (it && it.st === UI.storey) { const [ix, iy] = sh('u' + it.uid, it.x, it.y); s += ring(ix, iy); } }
    if (UI.sel.o) { const o = optById(UI.sel.o); if (o && o.st === UI.storey) {
      if (o.kind === 'wall' || o.kind === 'demo') s += `<path class="selglow" style="stroke-width:${Math.max(2, k * 5)}" d="M${o.x1} ${o.y1}L${o.x2} ${o.y2}"/>`;
      else if (o.x != null && o.kind !== 'door') { const [ox, oy] = o.kind === 'door' || o.kind === 'group' || o.kind === 'achterhout' ? [o.x, o.y] : sh('o' + o.id, o.x, o.y); s += ring(ox, oy); if (o.sw) s += ring(o.sw.x, o.sw.y); } } }
    if (UI.sel.d) { const d = (G.by[UI.storey].doors || []).find((q) => q.key === UI.sel.d); if (d) s += `<path class="selglow dsg" style="stroke-width:${Math.max(2, k * 3)}" d="${pathOf(d.poly)}"/>`; }
    { const o = UI.sel.o && optById(UI.sel.o); if (o && o.kind === 'door' && o.st === UI.storey) { const d = doorByKey(o.st, o.ref); const fr = d && doorFrame(G.by[o.st], d); if (fr) s += `<path class="selglow dsg" style="stroke-width:${Math.max(2, k * 3)}" d="${pathOf(d.poly.map((q) => deurPunt(fr, q, o)))}"/>`; } }
    if (UI.sel.w) s += `<path class="selglow wsg" style="stroke-width:${Math.max(2, k * 3)}" d="${pathOf(UI.sel.w.poly)}"/>`; }
  if (UI.mode && UI.mode.type === 'wall' && UI.mode.a && UI.hover) { const hm = (UI.mode.def && WANDMAT[UI.mode.def.mat] && UI.mode.def.mat) || P.wandMat || 'metalstud-100'; s += wallSvg({ x1: UI.mode.a[0], y1: UI.mode.a[1], x2: UI.hover.x, y2: UI.hover.y, t: WANDMAT[hm][2], mat: hm }, 'opt hover'); }
  if (UI.mode && (UI.mode.type === 'room' && UI.mode.draw || UI.mode.type === 'vlak') && UI.mode.pts && UI.mode.pts.length) { const pp = UI.mode.pts.concat(UI.hover ? [[UI.hover.x, UI.hover.y]] : []); s += `<path class="drawpoly" d="M${pp.map((q) => Math.round(q[0]) + ' ' + Math.round(q[1])).join('L')}"/>`; }
  for (const q of UI.meas || []) if (q.st === UI.storey) s += measSvg(q.a, q.b);
  if (UI.roomPrev && UI.mode && UI.mode.type === 'room' && !UI.mode.draw) { const r = UI.roomPrev; const b = bb((r.meer || [r.poly]).flat()); const fs = Math.round(pxToMm(12));
    s += `<path class="roomprev" d="${(r.meer || [r.poly]).map(pathOf).join('')}"/><text class="roomprevt" x="${Math.round((b[0] + b[2]) / 2)}" y="${Math.round((b[1] + b[3]) / 2)}" font-size="${fs}" text-anchor="middle">${(r.area / 1e6).toFixed(1).replace('.', ',')} m²</text><text class="roomprevt sub" x="${Math.round((b[0] + b[2]) / 2)}" y="${Math.round((b[1] + b[3]) / 2 + fs * 1.3)}" font-size="${Math.round(fs * 0.85)}" text-anchor="middle">${esc(r.src)}</text>`; }
  if (UI.mode && UI.mode.type === 'meet' && UI.mode.a && UI.hover) s += measSvg(UI.mode.a, [UI.hover.x, UI.hover.y], ' live');
  if (UI.mode && UI.mode.marks) for (const [mx, my] of UI.mode.marks) s += crossSvg(mx, my, 'mark');
  if (UI.mode && UI.mode.type === 'cut' && UI.mode.a && UI.hover) { const ax = UI.mode.ax; const [o1, o2] = fullThick(UI.storey, (UI.mode.a[0] + UI.hover.x) / 2, (UI.mode.a[1] + UI.hover.y) / 2, ax.n); s += demoSvg({ x1: UI.mode.a[0], y1: UI.mode.a[1], x2: UI.hover.x, y2: UI.hover.y, nx: ax.n[0], ny: ax.n[1], o1, o2 }, 'opt hover', ''); }
  if (UI.hover && UI.hover.deur) s += `<g class="opt hover odoor"><path d="${UI.hover.deur}"/></g>`;
  else if (UI.hover && UI.hover.cross) s += UI.hover.k ? snapMark(UI.hover) : crossSvg(UI.hover.x, UI.hover.y, UI.hover.snapped ? 'mark snap' : 'mark');
  else if (UI.hover) { const h = UI.hover; s += symG(h.sym, h.x, h.y, h.dx, h.dy, 'opt hover', {}); }
  if (renderItems.capture) return s;
  $('#lyr-items').innerHTML = s;
}

/* ---------- onderlegger (DXF) ---------- */
function ulTf(u, c) { const s = c.s || 1; return `translate(${c.dx || 0} ${c.dy || 0}) rotate(${-(c.rot || 0)}) scale(${s} ${u.type === 'pdf' ? s : -s})`; }
function ulLive(name) { const g = [...document.querySelectorAll('[data-ulg]')].find((q) => q.dataset.ulg === name); if (g) g.setAttribute('transform', ulTf(UL[name], P.underlays[name])); }
function ulFor(key) { return Object.values(UL).filter((u) => P.underlays[u.name] && P.underlays[u.name].st === key); }
const UL = {}; // naam -> {name, d, texts, bbox, ins}
function renderUnderlay() {
  let s = '';
  for (const u of ulFor(UI.storey)) {
    const c = P.underlays[u.name]; if (!c.show) continue;
    if (u.type === 'pdf') { s += `<g data-ulg="${esc(u.name)}" opacity="${c.op ?? 0.6}" transform="${ulTf(u, c)}"><image class="ulpdf" href="${u.url}" x="0" y="0" width="${u.w}" height="${u.h}" preserveAspectRatio="none"/></g>`; continue; }
    s += `<g data-ulg="${esc(u.name)}" opacity="${c.op ?? 0.6}" transform="${ulTf(u, c)}"><path class="dxf" d="${u.d}"/>`;
    for (const t of u.texts.slice(0, 3000)) s += `<text class="dxft" transform="translate(${t.x} ${t.y}) scale(1 -1) rotate(${-t.r})" font-size="${t.h}">${esc(t.t)}</text>`;
    s += '</g>';
  }
  $('#lyr-under').innerHTML = s;
  svg.classList.toggle('ulon', ulFor(UI.storey).some((u) => P.underlays[u.name].show));
  const any = ulFor(UI.storey); const b = $('#ul-toggle');
  $('#ulm').classList.toggle('dis', !Object.keys(UL).length);
  const pb = $('#ul-pin'); if (pb) { pb.disabled = !any.length; const pinned = any.length && any.every((u) => P.underlays[u.name].pin); pb.setAttribute('aria-pressed', !!pinned); pb.title = pinned ? 'Onderlegger vastgepind — klik om los te maken' : 'Onderlegger vastpinnen (ligging vastzetten)'; }
  b.disabled = !any.length; b.textContent = any.length && any.some((u) => P.underlays[u.name].show) ? 'Onderlegger verbergen' : 'Onderlegger tonen';
}
function parseDXF(text, name) {
  const ln = text.split(/\r?\n/); const pairs = [];
  for (let i = 0; i + 1 < ln.length; i += 2) pairs.push([+ln[i].trim(), ln[i + 1]]);
  let ins = 0; const blocks = {}; let i = 0; const ents = [];
  const readEnt = () => { const e = { type: pairs[i][1].trim(), g: [] }; i++; while (i < pairs.length && pairs[i][0] !== 0) { e.g.push(pairs[i]); i++; } return e; };
  while (i < pairs.length) {
    const [c, v] = pairs[i];
    if (c === 9 && v.trim() === '$INSUNITS') { const p = pairs[i + 1]; if (p && p[0] === 70) ins = +p[1]; }
    if (c === 2 && v.trim() === 'BLOCKS') { i++; let cur = null;
      while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) {
        if (pairs[i][0] === 0) { const e = readEnt(); if (e.type === 'BLOCK') { cur = { name: gv(e, 2), bx: +gv(e, 10) || 0, by: +gv(e, 20) || 0, ents: [] }; blocks[cur.name] = cur; } else if (e.type === 'ENDBLK') cur = null; else if (cur) cur.ents.push(e); } else i++;
      } continue; }
    if (c === 2 && v.trim() === 'ENTITIES') { i++;
      while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) { if (pairs[i][0] === 0) ents.push(readEnt()); else i++; }
      continue; }
    i++;
  }
  const out = []; const texts = []; let bbx = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (pts) => { if (pts.length < 2) return; out.push('M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L')); for (const p of pts) { if (p[0] < bbx[0]) bbx[0] = p[0]; if (p[1] < bbx[1]) bbx[1] = p[1]; if (p[0] > bbx[2]) bbx[2] = p[0]; if (p[1] > bbx[3]) bbx[3] = p[1]; } };
  const arc = (cx, cy, r, a1, a2) => { if (a2 <= a1) a2 += 360; const n = Math.max(6, Math.ceil((a2 - a1) / 10)); const p = []; for (let k = 0; k <= n; k++) { const a = (a1 + (a2 - a1) * k / n) * Math.PI / 180; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return p; };
  const walk = (list, T, depth) => {
    let poly = null;
    for (const e of list) {
      const t = e.type; const tp = (x, y) => T(x, y);
      if (t === 'LINE') add([tp(+gv(e, 10), +gv(e, 20)), tp(+gv(e, 11), +gv(e, 21))]);
      else if (t === 'LWPOLYLINE') {
        const pts = []; let cur = null; const closed = (+gv(e, 70) & 1) === 1;
        for (const [c, v] of e.g) { if (c === 10) { cur = { x: +v, y: 0, b: 0 }; pts.push(cur); } else if (c === 20 && cur) cur.y = +v; else if (c === 42 && cur) cur.b = +v; }
        const res = [];
        for (let k = 0; k < pts.length; k++) {
          const a = pts[k], b = pts[(k + 1) % pts.length]; res.push(tp(a.x, a.y));
          if (a.b && (k < pts.length - 1 || closed)) { const th = 4 * Math.atan(a.b); const dx = b.x - a.x, dy = b.y - a.y, ch = Math.hypot(dx, dy); const r = ch / (2 * Math.sin(th / 2)); const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; const h = r * Math.cos(th / 2); const cx = mx - h * dy / ch, cy = my + h * dx / ch; const s0 = Math.atan2(a.y - cy, a.x - cx); for (let q = 1; q < 8; q++) { const an = s0 + th * q / 8; res.push(tp(cx + Math.abs(r) * Math.cos(an) * Math.sign(r), cy + Math.abs(r) * Math.sin(an) * Math.sign(r))); } }
        }
        if (closed && pts.length) res.push(tp(pts[0].x, pts[0].y)); add(res);
      } else if (t === 'POLYLINE') { poly = { pts: [], closed: (+gv(e, 70) & 1) === 1 }; }
      else if (t === 'VERTEX' && poly) poly.pts.push(tp(+gv(e, 10), +gv(e, 20)));
      else if (t === 'SEQEND' && poly) { if (poly.closed && poly.pts.length) poly.pts.push(poly.pts[0]); add(poly.pts); poly = null; }
      else if (t === 'CIRCLE') add(arc(+gv(e, 10), +gv(e, 20), +gv(e, 40), 0, 360).map(([x, y]) => tp(x, y)));
      else if (t === 'ARC') add(arc(+gv(e, 10), +gv(e, 20), +gv(e, 40), +gv(e, 50), +gv(e, 51)).map(([x, y]) => tp(x, y)));
      else if ((t === 'TEXT' || t === 'MTEXT') && texts.length < 4000) { const [x, y] = tp(+gv(e, 10), +gv(e, 20)); let tx = String(gv(e, 1) || '').replace(/\\[A-Za-z][^;]*;|[{}]|\\P/g, ' ').trim(); if (tx) texts.push({ x: +x.toFixed(1), y: +y.toFixed(1), h: (+gv(e, 40) || 200) * T.s, r: +gv(e, 50) || 0, t: tx.slice(0, 80) }); }
      else if (t === 'INSERT' && depth < 4) {
        const b = blocks[gv(e, 2)]; if (!b) continue;
        const ix = +gv(e, 10) || 0, iy = +gv(e, 20) || 0, sx = +(gv(e, 41) ?? 1) || 1, sy = +(gv(e, 42) ?? sx) || 1, ro = (+gv(e, 50) || 0) * Math.PI / 180;
        const c = Math.cos(ro), sn = Math.sin(ro);
        const T2 = (x, y) => { const lx = (x - b.bx) * sx, ly = (y - b.by) * sy; return T(ix + lx * c - ly * sn, iy + lx * sn + ly * c); };
        T2.s = T.s * Math.abs(sx); walk(b.ents, T2, depth + 1);
      }
    }
  };
  const T0 = (x, y) => [x, y]; T0.s = 1; walk(ents, T0, 0);
  return { name, d: out.join(''), texts, bbox: bbx, ins, n: out.length };
}
function gv(e, c) { for (const [k, v] of e.g) if (k === c) return v.trim(); return null; }
const INS = { 0: 1, 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 };
function alignUL(name) {
  const u = UL[name], c = P.underlays[name]; const L = G.by[c.st]; if (!u || !L) return;
  c.s = u.type === 'pdf' ? 25.4 / 72 * (c.n || 50) : (INS[u.ins] ?? 1); c.rot = 0; if (u.type === 'pdf') c.los = 1; // alleen in het midden gelegd, nog niet uitgelijnd
  const pts = L.walls.flatMap((w) => w.poly); if (!pts.length) return; const b = bb(pts);
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  const [xc, yc] = u.type === 'pdf' ? [u.w / 2, u.h / 2] : [(u.bbox[0] + u.bbox[2]) / 2, (u.bbox[1] + u.bbox[3]) / 2];
  const f = u.type === 'pdf' ? 1 : -1;
  c.dx = Math.round(cx - c.s * xc); c.dy = Math.round(cy - f * c.s * yc);
}
// onderlegger <-> plan (gelijkvormigheidstransformatie)
function ulToPlan(u, c, X, Y) { const a = -(c.rot || 0) * Math.PI / 180, s = c.s || 1; const vx = X, vy = u.type === 'pdf' ? Y : -Y; return [(c.dx || 0) + s * (vx * Math.cos(a) - vy * Math.sin(a)), (c.dy || 0) + s * (vx * Math.sin(a) + vy * Math.cos(a))]; }
function planToUl(u, c, px, py) { const a = -(c.rot || 0) * Math.PI / 180, s = c.s || 1; const x = (px - (c.dx || 0)) / s, y = (py - (c.dy || 0)) / s; const vx = x * Math.cos(a) + y * Math.sin(a), vy = -x * Math.sin(a) + y * Math.cos(a); return [vx, u.type === 'pdf' ? vy : -vy]; }
const PINSVG = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M10.2 1.8l4 4-1.6.6-2.6 2.6.3 3.2-1 1-3-3-3.6 3.6M6.3 10.2l-3-3 1-1 3.2.3 2.6-2.6z"/></svg>';
function ulLocked(name) { const c = P.underlays[name]; if (c && c.pin) { toast('Deze onderlegger is vastgepind. Klik op de punaise om hem los te maken.'); return true; } return false; }
function setPin(names, on) { for (const n of names) if (P.underlays[n]) P.underlays[n].pin = on; persist(); renderUL(); renderPlan(); toast(on ? 'Onderlegger vastgepind: de ligging kan niet meer per ongeluk veranderen.' : 'Onderlegger losgemaakt.'); }
/* ---------- voortgang (onderlegger laden) ---------- */
// laadtijden per stap bijhouden (zichtbaar onder Project › Onderleggers en in de console)
const PT = { log: [], t0: 0, last: 0 };
function ptStart(name) { PT.name = name; PT.log = [{ step: 'start: ' + name, ms: 0 }]; PT.t0 = PT.last = performance.now(); }
function ptMark(step) { const n = performance.now(); PT.log.push({ step, ms: Math.round(n - PT.last) }); PT.last = n; }
function ptEnd() { ptMark('klaar'); PT.total = Math.round(performance.now() - PT.t0); console.table(PT.log); window.__pdfT = { total: PT.total, log: PT.log.slice() }; if (UL[PT.name]) { UL[PT.name].lt = window.__pdfT; renderUL(); } }
function prog(msg, pct) { const el = $('#prog'); if (!el) return; el.hidden = false; el.querySelector('.pt').textContent = msg; el.querySelector('.pb i').style.width = Math.max(2, Math.min(100, pct)) + '%'; el.querySelector('.pp').textContent = Math.round(pct) + '%'; }
function progDone() { const el = $('#prog'); if (el) el.hidden = true; }
const tick = () => new Promise((r) => setTimeout(r, 0));
/* ---------- onderlegger per bouwnummer ---------- */
// bouwnummer in een tekst/bestandsnaam herkennen als een bouwnummer uit het model
function bnrMatch(tok) { if (!tok) return null; const t = String(tok).toLowerCase(), l = G.bnrs || [], zelfde = l.find((b) => String(b).toLowerCase() === t); if (zelfde) return zelfde;
  const deel = l.filter((b) => { const bl = String(b).toLowerCase(); return bl.split(/[.\s_-]/)[0] === t || t.split(/[.\s_-]/)[0] === bl; }); return deel.length === 1 ? deel[0] : null; } // 501 = 501.A, maar 1 is niet 1.01 als er ook een 1.02 is
async function pdfScanPages(name, cb) { // tekst per pagina (eenmalig), alleen de woorden die we nodig hebben
  const doc = PDFS[name], u = UL[name]; if (!doc || u.ptext) return; u.ptext = []; u.prm = [];
  for (let i = 1; i <= doc.numPages; i++) { try { const pg = await doc.getPage(i); const tc = await pg.getTextContent(); u.ptext[i] = tc.items.map((q) => q.str).join(' ').replace(/\s+/g, ' ').slice(0, 20000); u.prm[i] = bladRuimtes(tc.items); pg.cleanup(); } catch { u.ptext[i] = ''; u.prm[i] = []; } if (cb) cb({ i, n: doc.numPages }); }
}
function pageBnr(txt) {
  if (!txt) return null;
  for (const m of txt.matchAll(/(?:bouwnummer|bouwnr\.?|bnr\.?)\s*:?\s*([A-Za-z]?\d{1,4}(?:[.][A-Za-z0-9]+)?)/gi)) { const b = bnrMatch(m[1]); if (b) return b; }
  const hits = (G.bnrs || []).filter((b) => String(b).length >= 3 && new RegExp('(^|[^0-9A-Za-z.])' + String(b).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^0-9A-Za-z]|$)').test(txt));
  return hits.length === 1 ? hits[0] : null;
}
// ruimtenamen met hun oppervlakte op een blad, bijv. [['woonkamer', 46.1], …]: de tekst met m² en de ruimtenaam die er vlak boven of onder staat
function bladRuimtes(items) {
  const T = items.filter((q) => q.str && q.str.trim()).map((q) => { const [a, b, , , x, y] = q.transform, h = Math.hypot(a, b) || 1, c = a / h, s = b / h, p = x * c + y * s; return { t: q.str.trim(), a: Math.round(Math.atan2(b, a) * 57.3), h, m: p + (q.width || 0) / 2, q: y * c - x * s }; });
  const naam = T.filter((q) => /[a-z]{2}|^w\.?\s?c\.?$/i.test(q.t) && !/\d\s*m(²|2)?$/i.test(q.t) && q.t.length < 40), uit = [];
  for (const o of T) { const v = o.t.match(/^(\d{1,3}(?:[.,]\d{1,2})?)\s*m(²|2)$/i); if (!v) continue; let best = null, bd = Infinity;
    for (const n of naam) { if (n.a !== o.a) continue; const d = Math.abs(n.q - o.q), e = Math.abs(n.m - o.m); if (d > 3.5 * o.h || d < 0.3 * o.h || e > 8 * o.h) continue; const w = d * 2 + e; if (w < bd) { bd = w; best = n; } }
    if (best) uit.push([best.t.toLowerCase(), +v[1].replace(',', '.')]); }
  return uit;
}
// koppeling opbouwen: per pagina (één PDF met alle woningen) of per bestand (één PDF per woning)
async function ulLinkAuto(name, cb) {
  const u = UL[name], c = P.underlays[name]; if (!u || !c || !(G.bnrs || []).length) return 0;
  if (u.type === 'pdf') { await pdfScanPages(name, cb); c.pb = c.pb || {}; let n = 0;
    if (u.pages > 1) for (let i = 1; i <= u.pages; i++) { const b = pageBnr(u.ptext[i]); if (b && !c.pb[b]) { c.pb[b] = i; n++; } }
    if (!n) { const b = bnrMatch((name.match(/([A-Za-z]?\d{2,4}(?:\.[A-Za-z0-9]+)?)/g) || []).find((q) => bnrMatch(q))) || pageBnr(u.ptext[1]); if (b && !c.pb[b]) { c.pb[b] = c.page || 1; n++; } }
    if (n) { c.linked = true; persist(); } return n; }
  return 0;
}
async function bgLinkScan(name) {
  const t0 = performance.now();
  const n = await ulLinkAuto(name, (q) => { if (q.i % 4 === 0 || q.i === q.n) prog(`${name}: bouwnummers zoeken op de achtergrond (pagina ${q.i} van ${q.n})`, 100 * q.i / q.n); });
  progDone(); if (window.__pdfT) window.__pdfT.bg = Math.round(performance.now() - t0); renderUL();
  const c = P.underlays[name];
  if (!n) { if (G.by[UI.storey] && !c.pin) { prog(`${name}: automatisch uitlijnen`, 60); const t1 = performance.now(); const r = await autoAlign(name, true); progDone(); if (window.__pdfT) window.__pdfT.align = Math.round(performance.now() - t1); if (!r) startAlign(name); } return; }
  c.pp = {}; delete c.ps; delete c.s;
  toast(`${name}: ${n} bouwnummer(s) herkend en gekoppeld; de PDF wisselt mee met het gekozen bouwnummer.`);
  renderUL(); const t1 = performance.now(); await nummerCheck(); await ulForBnr(); if (window.__pdfT) window.__pdfT.align = Math.round(performance.now() - t1);
}
/* ---------- nummering van de woningen ----------
   P.bnrMap vertaalt het bouwnummer uit het model naar dat in de app (leeg: het model wordt gevolgd). De verkooptekening is het contract:
   passen de ruimtes en m² op de bladen bij woningen met een ander nummer, dan stelt de app voor om de nummers van de bladen over te nemen. */
function bnrVertaal() { const m = P.bnrMap || {}; for (const L of Object.values(G.by)) { for (const s of L.spaces) if (s.bnr) { s.bnrModel = s.bnr; if (m[s.bnr]) s.bnr = m[s.bnr]; } for (const d of L.dalux) if (m[d.bnr]) d.bnr = m[d.bnr]; } }
// woningen volgens het model: nummer, bouwlagen, ruimtes met oppervlakte en het nummer in de app
function modelWoningen() {
  const W = new Map(); for (const s of G.storeys) for (const x of G.by[s.key].spaces) { if (!x.bnr || x.manual || x.hand) continue; const nr = x.bnrModel || x.bnr; let w = W.get(nr); if (!w) W.set(nr, w = { nr, nu: x.bnr, st: [], r: [] }); if (!w.st.includes(s)) w.st.push(s); if (!x.gbo) w.r.push([String(x.name).toLowerCase(), polyArea(x.poly) / 1e6]); }
  return [...W.values()].filter((w) => w.r.length);
}
const ruimteBasis = (nm) => String(nm).toLowerCase().split(/[ /]/)[0], BUITEN = /balkon|terras|tuin|loggia/i;
// hoe goed passen de ruimtes op een blad (naam en m²) bij een woning: 1 = precies dezelfde ruimtes. Op een blad staan ook stukken van de buren
function bladScore(R, r) { const vrij = r.filter((q) => !BUITEN.test(q[0])), t = vrij.length, over = []; let n = 0, d = 0;
  for (const q of R) { let i = -1, bd = Math.max(0.25, q[1] * 0.01); vrij.forEach((x, k) => { const v = Math.abs(x[1] - q[1]); if (v <= bd && ruimteBasis(x[0]) === ruimteBasis(q[0])) { bd = v; i = k; } }); if (i < 0) over.push(q); else { n++; d += bd; vrij.splice(i, 1); } }
  const p = 2 * n / Math.max(1, R.length + t); return { p, m: p - d / Math.max(1, n), n, t, over }; } // m: bij bijna gelijke woningtypes telt het gemiddelde verschil in m² mee
// het bouwnummer op een blad, ook als het model dat nummer niet kent: de enige tekst met dezelfde vorm als de nummers in het model
function bladNr(txt) {
  const b = pageBnr(txt); if (b) return b; const vorm = new Set((G.bnrs || []).map((n) => String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\d+|[A-Z]|[a-z]/g, (d) => (/\d/.test(d) ? `\\d{${d.length}}` : /[A-Z]/.test(d) ? '[A-Z]' : '[a-z]'))));
  const l = new Set(); for (const v of vorm) if (v.length > 5) for (const m of String(txt || '').matchAll(new RegExp(`(?<![0-9A-Za-z.,])${v}(?![0-9A-Za-z]|[.,]\\d)`, 'g'))) l.add(m[0]); return l.size === 1 ? [...l][0] : null;
}
// ruimtes op een blad om mee te vergelijken: alleen namen die het model ook kent, dubbele tekst één keer
function bladR(u, i, W) { const namen = new Set(W.flatMap((w) => w.r.map((q) => ruimteBasis(q[0])))); return ((u.prm && u.prm[i]) || []).filter((q, k, l) => !BUITEN.test(q[0]) && namen.has(ruimteBasis(q[0])) && l.findIndex((x) => x[0] === q[0] && x[1] === q[1]) === k); }
// woningen (nummers in de app) waar de ruimtes op een blad bij passen, de beste eerst
function bladPastBij(name, pg) { const u = UL[name], W = modelWoningen(), R = u ? bladR(u, pg, W) : []; if (R.length < 4) return []; const c = W.map((w) => ({ nr: w.nu, ...bladScore(R, w.r) })), best = Math.max(...c.map((q) => q.p)); return best < 0.7 ? [] : [...new Set(c.filter((q) => q.p >= best - 0.1).sort((a, b) => b.m - a.m).map((q) => q.nr))]; }
function nummerVoorstel() {
  const W = modelWoningen(), S = [];
  for (const u of Object.values(UL)) for (let i = 1; u.prm && i < u.prm.length; i++) { const R = bladR(u, i, W), nr = R.length >= 4 ? bladNr(u.ptext[i]) : null; if (nr && !S.some((q) => q.nr === nr)) S.push({ nr, R }); }
  if (!S.length || !W.length) return null;
  for (const s of S) { s.c = W.map((w) => ({ w, ...bladScore(s.R, w.r) })); s.best = Math.max(...s.c.map((c) => c.p)); s.goed = s.c.filter((c) => c.p >= 0.5 && c.p >= s.best - 0.1).sort((a, b) => b.m - a.m); }
  const van = new Map(), klaar = new Map(); const zet = (s, c) => { van.set(c.w, s); klaar.set(s, c); };
  for (const s of S) { const c = s.goed.find((q) => q.w.nr === s.nr); if (c) zet(s, c); }
  for (let door = true; door;) { door = false; for (const s of S) { if (klaar.has(s)) continue; const l = s.goed.filter((q) => !van.has(q.w)); if (l.length === 1 || (l.length && l[0].m - l[1].m > 0.03)) { zet(s, l[0]); door = true; } } } // één woning over, of één die duidelijk beter past
  const uit = []; for (const [w, s] of van) if (w.nr !== s.nr) uit.push({ w, nr: s.nr, n: klaar.get(s).n, t: klaar.get(s).t });
  // woningen zonder eigen blad: staan hun ruimtes op het blad van een andere woning, dan is het een bouwlaag daarvan (maisonnette)
  for (const w of W) { if (van.has(w)) continue; for (const [s, c] of klaar) { const q = bladScore(c.over, w.r); if (q.n >= 3 && q.n >= q.t * 0.6) { uit.push({ w, nr: s.nr, n: q.n, t: q.t, deel: true }); break; } } }
  // een nummer dat nu van een andere woning is, kan niet blijven staan
  const nieuw = new Set(uit.map((q) => q.nr)); for (const w of W) if (!van.has(w) && !uit.some((q) => q.w === w) && nieuw.has(w.nr)) uit.push({ w, nr: w.nr + ' (model)', n: 0, t: 0 });
  return { uit: uit.sort((a, b) => a.w.st[0].elev - b.w.st[0].elev || a.w.nr.localeCompare(b.w.nr)), bladen: S.length, passen: klaar.size };
}
async function nummerCheck() {
  const v = nummerVoorstel(); if (!v || !v.uit.length) return; const map = { ...Object.fromEntries(modelWoningen().filter((w) => w.nu !== w.nr).map((w) => [w.nr, w.nu])) };
  if (v.uit.every((q) => (map[q.w.nr] || q.w.nr) === q.nr)) return; for (const q of v.uit) map[q.w.nr] = q.nr; const sl = JSON.stringify(map); if (P.bnrNee === sl) return;
  const r = await dialog('Nummering wijkt af van de tekeningen', `<p>De app heeft de ruimtes en m² op de tekeningen vergeleken met het model. Bij deze woningen staat op de tekening een ander bouwnummer:</p><div class="nrt"><table><tr><th>Verdieping</th><th>In het model</th><th>Op de tekening</th><th>Ruimtes die passen</th></tr>${v.uit.map((q) => `<tr><td>${esc(q.w.st.map((s) => s.name.replace(/ verdieping/i, '')).join(', '))}</td><td>${esc(q.w.nr)}</td><td><b>${esc(q.nr)}</b>${q.deel ? ' (hoort bij die woning)' : ''}</td><td>${q.t ? `${q.n} van ${q.t}` : 'geen tekening'}</td></tr>`).join('')}</table></div><p class="muted">De app kan de nummers van de tekeningen overnemen. Het model zelf verandert niet.</p>`,
    [{ label: 'Nummers van de tekeningen overnemen', cls: 'primary' }, { label: 'Nummers van het model houden' }]);
  if (r.i === 0) await zetNummers(map); else if (r.i === 1) { P.bnrNee = sl; persist(); }
}
async function zetNummers(map, hand = {}) { // map: nummer in het model → in de app; hand: nummers die in de app zijn aangewezen, oud → nieuw
  const oud = new Map(); for (const [k, L] of Object.entries(G.by)) for (const x of L.spaces) if (x.bnr && !x.manual && !x.hand) oud.set(k + '|' + x.bnr, x.bnrModel || x.bnr);
  P.bnrMap = Object.fromEntries(Object.entries(map).filter(([a, b]) => b && a !== b)); delete P.bnrNee; const om = (st, b) => { const m = oud.get(st + '|' + b); return m ? P.bnrMap[m] || m : hand[b] || b; };
  for (const o of P.options) if (o.bnr) o.bnr = om(o.st, o.bnr); // vastgelegde opties blijven bij hun woning
  for (const r of P.rooms || []) if (r.bnr) r.bnr = om(r.st, r.bnr);
  for (const [g, q] of Object.entries(P.ruimteNr || {})) { const s = G.storeys.find((l) => G.by[l.key].spaces.some((x) => x.guid === g)); q.b = s ? om(s.key, q.b) : hand[q.b] || q.b; }
  const nu = UI.bnr ? om(UI.storey, UI.bnr) : '', vb = UI.mode && UI.mode.type === 'room' ? UI.vb : null; for (const c of Object.values(P.underlays || {})) if (c.linked) { c.pp = {}; delete c.ps; delete c.s; }
  UI.undo = []; persist(); rebuild(); renderModels(); for (const n of Object.keys(UL)) if (UL[n].ptext && P.underlays[n] && P.underlays[n].linked) await ulLinkAuto(n);
  const n = Object.keys(P.bnrMap).length; toast(n ? `${n} ${n === 1 ? 'woning heeft' : 'woningen hebben'} een ander bouwnummer gekregen.` : 'De bouwnummers van het model worden gebruikt.'); setBnr(nu); if (vb) { UI.vb = vb; renderPlan(); } await ULSW;
}
// met de hand
// woningen waarvan het nummer alleen in de app is gegeven
function handWoningen() { const H = new Map(), M0 = new Set(modelWoningen().map((w) => w.nu)); for (const s of G.storeys) for (const x of G.by[s.key].spaces) { if (!x.bnr || x.gbo || !(x.hand || x.manual) || M0.has(x.bnr)) continue; let h = H.get(x.bnr); if (!h) H.set(x.bnr, h = { nr: x.bnr, st: [] }); if (!h.st.includes(s)) h.st.push(s); } return [...H.values()]; }
async function nummerDialoog() {
  const W = modelWoningen(), H = handWoningen(); if (!W.length && !H.length) { toast('Er zijn nog geen bouwnummers. Geef de woningen eerst een nummer.'); startRooms(); return; } W.sort((a, b) => a.st[0].elev - b.st[0].elev || a.nr.localeCompare(b.nr, 'nl', { numeric: true }));
  const r = await dialog('Nummering van de woningen', `<p class="muted">Wijkt een bouwnummer in het model af van de verkooptekening, vul dan hier het juiste nummer in. Geef de bouwlagen van een maisonnette hetzelfde nummer. Het model zelf verandert niet.</p><div class="nrt"><table><tr><th>Verdieping</th><th>In het model</th><th>In de app</th></tr>${W.map((w) => `<tr><td>${esc(w.st.map((s) => s.name.replace(/ verdieping/i, '')).join(', '))}</td><td>${esc(w.nr)}</td><td><input type="text" maxlength="20" data-nr="${esc(w.nr)}" value="${esc(w.nu)}" aria-label="Bouwnummer in de app voor ${esc(w.nr)}"></td></tr>`).join('')}${H.map((w) => `<tr><td>${esc(w.st.map((s) => s.name.replace(/ verdieping/i, '')).join(', '))}</td><td class="muted">aangewezen</td><td><input type="text" maxlength="20" data-hnr="${esc(w.nr)}" value="${esc(w.nr)}" aria-label="Bouwnummer van aangewezen woning ${esc(w.nr)}"></td></tr>`).join('')}</table></div>`,
    [{ label: 'Toepassen', cls: 'primary' }, { label: 'Annuleren' }, { label: 'Nummers van het model gebruiken' }]);
  if (r.i === 2) return zetNummers({}); if (r.i !== 0) return; const map = Object.fromEntries([...$('#dlgB').querySelectorAll('[data-nr]')].map((i) => [i.dataset.nr, i.value.trim() || i.dataset.nr]));
  const hand = Object.fromEntries([...$('#dlgB').querySelectorAll('[data-hnr]')].map((i) => [i.dataset.hnr, i.value.trim() || i.dataset.hnr]));
  const zien = new Map(); for (const w of [...W, ...H]) for (const s of w.st) { const nw = H.includes(w) ? hand[w.nr] : map[w.nr], k = s.key + '|' + nw; if (zien.has(k)) { toast(`Bouwnummer ${nw} staat twee keer op ${s.name}: bij ${zien.get(k)} en ${w.nr}. Er is niets gewijzigd.`); return; } zien.set(k, w.nr); }
  if (W.some((w) => map[w.nr] !== w.nu) || H.some((w) => hand[w.nr] !== w.nr)) await zetNummers(map, hand);
}
// de bouwnummers werden pas bekend nadat de PDF al geladen was (bijv. het model met de nummers als laatste): alsnog koppelen
async function ulHerkoppel() {
  if (!(G.bnrs || []).length || M.some((m) => !m.data && !m.err)) return;
  for (const [n, c] of Object.entries(P.underlays || {})) { const u = UL[n]; if (!u || u.type !== 'pdf' || u.pages < 2 || c.linked || c.pin || !(c.los || c.s == null)) continue;
    const k = await ulLinkAuto(n); progDone(); if (!k) continue; if (UI.mode && UI.mode.type === 'align') endMode(); c.pp = {}; delete c.ps; delete c.s;
    toast(`${n}: ${k} bouwnummer(s) herkend en gekoppeld; de PDF wisselt mee met het gekozen bouwnummer.`); renderUL(); await nummerCheck(); await ulForBnr(); }
}
let ULSW = Promise.resolve();
function ulForBnr() { ULSW = ULSW.then(ulForBnrRun).catch(() => {}); return ULSW; }
async function ulForBnrRun() {
  for (const [name, c] of Object.entries(P.underlays || {})) {
    if (!c.linked || !UL[name]) continue; const u = UL[name];
    if (UI.bnr && u.ptext && !(c.pb || {})[UI.bnr]) await ulLinkAuto(name); // bouwnummer dat er na het laden van de PDF bij is gekomen
    const pg = UI.bnr && c.pb ? c.pb[UI.bnr] : null;
    if (!pg) { if (c.show) { c.show = false; renderPlan(); renderUL(); } continue; }
    if ((c.page || 1) !== pg) { ulKeep(c); c.page = pg; const keep = c.pp && c.pp[pg]; delete c.los; if (keep) Object.assign(c, keep); await renderPdfPage(name); if (!keep) c._fresh = true; }
    if (c.s == null) c._fresh = true; else if (c.st !== UI.storey) { const l = ulLig(c, UI.storey, pg); if (l) { ulKeep(c); Object.assign(c, l); delete c.los; } }
    c.show = true; if (c.st !== UI.storey && !(c.pp && c.pp[pg])) c.st = UI.storey;
    if (c.st !== UI.storey && G.by[c.st]) { UI.storey = c.st; renderSide(); fitView(); }
    renderPlan(); renderUL();
    if (c._fresh && !c.pin) { c._fresh = false; const r = await autoAlign(name, true); if (r) await ulOverig(name); else { alignUL(name); persist(); if (V3.on) set3D(false); renderPlan(); } if (!r) { const l = bladPastBij(name, pg).filter((q) => q !== UI.bnr); toast(`PDF voor bnr ${UI.bnr} (pagina ${pg}) getoond, maar de wanden op de tekening passen niet op deze woning. ${l.length && !bladPastBij(name, pg).includes(UI.bnr) ? `De ruimtes op het blad passen wel bij ${l.slice(0, 4).join(', ')}${l.length > 4 ? ' …' : ''}. Klopt de nummering?` : 'Klopt de tekening, lijn hem dan uit met 2 punten.'}`); } }
    else toast(`PDF van bouwnummer ${UI.bnr}: ${name} pagina ${pg}`);
  }
}
// andere bouwlagen van dezelfde woning op hetzelfde blad opzoeken
async function ulOverig(name) {
  const c = P.underlays[name], b = UI.bnr, pg = c.page || 1; if (!b || !c.linked) return; const gevonden = [];
  for (const s of G.storeys) { if (s.key === c.st || !bnrContours(s.key, b).length || ulLig(c, s.key)) continue; const q = await ulPas(name, s.key, b); if (UI.bnr !== b || (c.page || 1) !== pg) return; if (q) { c.ps = c.ps || {}; (c.ps[pg] = c.ps[pg] || {})[s.key] = q.lig; gevonden.push(s.name); } }
  if (gevonden.length) { persist(); if (V3.on) v3Refresh(); toast(`Op dit blad staat ook ${gevonden.join(' en ')}; kies die verdieping en de tekening verspringt mee.`); }
}
// andere verdieping gekozen: het blad gaat mee naar de plattegrond van die laag, als die op het blad staat
function ulForStorey() { ULSW = ULSW.then(async () => { const st = UI.storey, b = UI.bnr; let n = 0;
  for (const [name, c] of Object.entries(P.underlays || {})) { const u = UL[name]; if (!u || c.st === st || c.s == null || !G.by[st]) continue; if (c.linked && !(b && c.pb && c.pb[b] === (c.page || 1))) continue;
    let l = ulLig(c, st); if (!l && c.linked && c.show && !c.pin && bnrContours(st, b).length) { const q = await ulPas(name, st, b); if (UI.storey !== st || UI.bnr !== b) return; l = q && q.lig; }
    if (l) { ulKeep(c); Object.assign(c, { s: l.s, rot: l.rot || 0, dx: l.dx || 0, dy: l.dy || 0, n: l.n ?? c.n, st }); delete c.los; ulKeep(c); n++; } }
  if (n) { renderPlan(); renderUL(); } }).catch(() => {}); return ULSW; }
function startAlign(name, one) {
  if (ulLocked(name)) return;
  const c = P.underlays[name]; if (!c) return; c.show = true;
  if (c.st !== UI.storey) { UI.storey = c.st; renderSide(); fitView(); }
  renderPlan(); renderUL();
  startMode({ type: 'align', name, step: 0, pts: [], marks: [], one: !!one, bak: { s: c.s, rot: c.rot, dx: c.dx, dy: c.dy }, hint: one ? '1/2 Klik een punt op de PDF/DXF (klikt vast op lijnen; Shift = vrij, Esc = stoppen)' : ALIGNHINT[0] });
  UI.alAxis = 'f'; alignBar();
}
function solve2(name, a1, m1, a2, m2) {
  const u = UL[name], c = P.underlays[name]; const fy = u.type === 'pdf' ? 1 : -1;
  const v1 = [a1[0], fy * a1[1]], v2 = [a2[0], fy * a2[1]];
  const va = [v2[0] - v1[0], v2[1] - v1[1]], pa = [m2[0] - m1[0], m2[1] - m1[1]];
  const lv = Math.hypot(...va); if (lv < 1e-6) return false;
  const s = Math.hypot(...pa) / lv; const al = Math.atan2(pa[1], pa[0]) - Math.atan2(va[1], va[0]);
  UI.alCause = { act: '2-punt uitlijnen', info: `PDF-punten (${a1.map(Math.round)}) en (${a2.map(Math.round)}) → model (${m1.map(Math.round)}) en (${m2.map(Math.round)}); afstand PDF ${Math.round(lv)} pt, model ${Math.round(Math.hypot(...pa))} mm` };
  c.s = +s.toFixed(6); c.rot = +(-al * 180 / Math.PI).toFixed(4); delete c.los;
  c.dx = Math.round(m1[0] - s * (v1[0] * Math.cos(al) - v1[1] * Math.sin(al))); c.dy = Math.round(m1[1] - s * (v1[0] * Math.sin(al) + v1[1] * Math.cos(al)));
  return true;
}
/* ---------- snappunten (zoals IFC Positioneren) ---------- */
const SNAPS = [['eind', 'Eindpunt'], ['mid', 'Midden'], ['snij', 'Kruising'], ['invoeg', 'Invoegpunt'], ['op', 'Op lijn'], ['lood', 'Loodrecht']];
const SNAPPRIO = ['eind', 'invoeg', 'snij', 'mid', 'lood', 'op'];
const SNAPON = { eind: 1, mid: 1, snij: 1, invoeg: 1, op: 1, lood: 0, pdf: 1, uit: 0 };
if (SNAPON.invoeg == null) SNAPON.invoeg = 1;
function saveSnap() { /* niet onthouden */ }
function snapSegs(key, x, y, tol, src) {
  const out = []; const L = G.by[key];
  if (src.model && L) {
    const polys = L.walls.filter((w) => !(x < w.bb[0] - tol || x > w.bb[2] + tol || y < w.bb[1] - tol || y > w.bb[3] + tol)).map((w) => w.poly)
      .concat(optWalls(key).map(wallPoly).filter((p) => { const b = bb(p); return !(x < b[0] - tol || x > b[2] + tol || y < b[1] - tol || y > b[3] + tol); }));
    for (const p of polys) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (segDist(x, y, a[0], a[1], b[0], b[1])[0] <= tol) out.push([a, b]); }
  }
  if (src.pdf) for (const u of ulFor(key)) {
    const c = P.underlays[u.name]; if (!c.show || u.type !== 'pdf' || !u.vec || !u.vec.S) continue;
    const [X, Y] = planToUl(u, c, x, y); const t = tol / (c.s || 1); const V = u.vec; const r = Math.ceil(t / V.CS); const gx = Math.floor(X / V.CS), gy = Math.floor(Y / V.CS); const seen = new Set();
    for (let i = gx - r; i <= gx + r; i++) for (let j = gy - r; j <= gy + r; j++) { const b = V.S.get(i + ',' + j); if (!b) continue; for (const g of b) { if (seen.has(g)) continue; seen.add(g); if (segDist(X, Y, g[0][0], g[0][1], g[1][0], g[1][1])[0] <= t) out.push([ulToPlan(u, c, g[0][0], g[0][1]), ulToPlan(u, c, g[1][0], g[1][1])]); } }
  }
  return out.slice(0, 120);
}
function snapPt(key, x, y, opt = {}) {
  if (SNAPON.uit || opt.free) return null;
  const tol = pxToMm(14); const src = { model: opt.model !== false, pdf: opt.pdf !== false && !!SNAPON.pdf };
  const segs = snapSegs(key, x, y, tol, src); const best = {};
  const cand = (k, px, py) => { if (!SNAPON[k]) return; const d = Math.hypot(px - x, py - y); if (d <= tol && (!best[k] || d < best[k].d)) best[k] = { x: px, y: py, d, k }; };
  for (const [a, b] of segs) { cand('eind', a[0], a[1]); cand('eind', b[0], b[1]); cand('mid', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  if (src.pdf && SNAPON.eind) for (const u of ulFor(key)) { const c = P.underlays[u.name]; if (!c.show || u.type !== 'pdf') continue; const [X, Y] = planToUl(u, c, x, y); const q = pdfSnap(u, X, Y, tol / (c.s || 1)); if (q) { const [px, py] = ulToPlan(u, c, q[0], q[1]); cand('eind', px, py); } }
  if (SNAPON.snij) for (let i = 0; i < segs.length && i < 60; i++) for (let j = i + 1; j < segs.length && j < 60; j++) {
    const [a, b] = segs[i], [c, d] = segs[j]; const r = [b[0] - a[0], b[1] - a[1]], q = [d[0] - c[0], d[1] - c[1]]; const den = r[0] * q[1] - r[1] * q[0];
    if (Math.abs(den) < 1e-9 * Math.hypot(...r) * Math.hypot(...q) * 1e3) continue;
    const t = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    if (t < -0.02 || t > 1.02 || u < -0.02 || u > 1.02) continue; cand('snij', a[0] + t * r[0], a[1] + t * r[1]);
  }
  if (opt.from && SNAPON.lood) for (const [a, b] of segs) { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy; if (!l2) continue; const t = ((opt.from[0] - a[0]) * dx + (opt.from[1] - a[1]) * dy) / l2; if (t < 0 || t > 1) continue; cand('lood', a[0] + t * dx, a[1] + t * dy); }
  if (SNAPON.op) for (const [a, b] of segs) { const [, qx, qy] = segDist(x, y, a[0], a[1], b[0], b[1]); cand('op', qx, qy); }
  if (SNAPON.invoeg && src.model) { // invoegpunten: elektrapunten en vastgelegde opties
    const L = G.by[key]; if (L) for (const it of L.items) if (it.kind !== 'ignore' && Math.abs(it.x - x) <= tol && Math.abs(it.y - y) <= tol) cand('invoeg', it.x, it.y);
    for (const o of P.options) { if (o.st !== key) continue; if (o.kind === 'wall' || o.kind === 'demo') { cand('invoeg', o.x1, o.y1); cand('invoeg', o.x2, o.y2); } else if (o.x != null) cand('invoeg', o.x, o.y); if (o.sw) cand('invoeg', o.sw.x, o.sw.y); }
  }
  for (const k of SNAPPRIO) if (best[k]) return best[k];
  return null;
}
function snapMark(h) {
  const r = pxToMm(7), x = Math.round(h.x), y = Math.round(h.y), R = Math.round(r); let d = '';
  if (h.k === 'eind') d = `M${x - R} ${y - R}h${2 * R}v${2 * R}h${-2 * R}Z`;
  else if (h.k === 'mid') d = `M${x} ${y - R}L${x + R} ${y + Math.round(r * 0.8)}L${x - R} ${y + Math.round(r * 0.8)}Z`;
  else if (h.k === 'snij') d = `M${x - R} ${y - R}L${x + R} ${y + R}M${x + R} ${y - R}L${x - R} ${y + R}`;
  else if (h.k === 'invoeg') d = `M${x - R} ${y}L${x} ${y - R}L${x + R} ${y}L${x} ${y + R}Z`;
  else if (h.k === 'lood') d = `M${x - R} ${y + R}H${x + R}M${x} ${y + R}V${y - R}M${x - R} ${y}H${x}V${y + R}`;
  else d = `M${x - R} ${y - R}L${x + R} ${y - R}L${x - R} ${y + R}L${x + R} ${y + R}Z`;
  const lab = (SNAPS.find((q) => q[0] === h.k) || [])[1] || '';
  return `<g class="snapm"><path d="${d}"/><text x="${x + Math.round(r * 1.6)}" y="${y - Math.round(r * 1.4)}" font-size="${Math.round(pxToMm(11))}">${lab}</text></g>`;
}
function renderSnapBar() {
  const el = $('#snapbar'); if (!el) return;
  const row = (k, n) => `<div class="si${SNAPON[k] ? ' on' : ''}" role="menuitemcheckbox" tabindex="0" aria-checked="${!!SNAPON[k]}" data-snap="${k}"><span class="ck">${SNAPON[k] ? '✓' : ''}</span>${n}</div>`;
  if (!el.firstChild) el.innerHTML = SNAPS.map(([k, n]) => row(k, n)).join('') + '<hr>' + row('pdf', 'Ook op PDF-onderlegger') + row('uit', 'Snappen uit (F3)');
  for (const n of el.querySelectorAll('[data-snap]')) { const on = !!SNAPON[n.dataset.snap]; n.classList.toggle('on', on); n.setAttribute('aria-checked', on); n.querySelector('.ck').textContent = on ? '✓' : ''; }
  const sm = $('#snapmenu'); if (sm) { sm.classList.toggle('off', !!SNAPON.uit); const t = SNAPON.uit ? 'Snappen staat uit (F3)' : 'Snappunten: ' + SNAPS.filter(([k]) => SNAPON[k]).map(([, n]) => n.toLowerCase()).join(', '); sm.querySelector('summary').title = t; }
}
function cornerSnap(key, x, y, tol) { const L = G.by[key]; let best = null, bd = tol; if (!L) return null; for (const w of L.walls) { const q = w.bb; if (x < q[0] - tol || x > q[2] + tol || y < q[1] - tol || y > q[3] + tol) continue; for (const p of w.poly) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = p; } } } return best; }

/* ---------- interactie op de tekening ---------- */
function toModel(e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const m = svg.getScreenCTM(); return p.matrixTransform(m.inverse()); }
function pxToMm(px) { const r = svg.getBoundingClientRect(); return px * UI.vb[2] / (r.width || 800); }
let drag = null;
svg.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, vb: UI.vb.slice(), moved: false, target: e.target }; svg.setPointerCapture(e.pointerId); });
svg.addEventListener('pointermove', (e) => {
  if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true; if (drag.moved) { const f = pxToMm(1); UI.vb = [drag.vb[0] - dx * f, drag.vb[1] - dy * f, drag.vb[2], drag.vb[3]]; setVB(); return; } }
  if (UI.mode) { UI.mode.free = e.shiftKey; const p = toModel(e); UI.hover = placeAt(p.x, p.y); if (UI.mode.type === 'room' && !UI.mode.draw) roomPreview(p.x, p.y);
    const m = UI.mode; if (m.type === 'align' && m.step === 3 && UI.hover) { const c = P.underlays[m.name]; const k = { s: c.s, rot: c.rot, dx: c.dx, dy: c.dy }; if (!solve2(m.name, m.pts[0], m.pts[1], m.pts[2], [UI.hover.x, UI.hover.y])) Object.assign(c, k); ulLive(m.name); }
    renderItems(); }
});
svg.addEventListener('pointerup', (e) => {
  const d = drag; drag = null; if (!d || d.moved) return;
  const p = toModel(e);
  if (UI.mode) { const pl = placeAt(p.x, p.y); if (pl) commitPlace(pl); return; }
  const t = d.target && d.target.closest ? d.target.closest('[data-u],[data-o]') : null;
  if (t && t.dataset.o) select({ o: t.dataset.o }); else if (t && t.dataset.u) select({ u: t.dataset.u });
  else { const L = G.by[UI.storey]; const w = L && L.walls.find((q) => p.x >= q.bb[0] && p.x <= q.bb[2] && p.y >= q.bb[1] && p.y <= q.bb[3] && pip(p.x, p.y, q.poly));
    if (w) select({ w, p: [p.x, p.y] }); else { const d = L && (L.doors || []).find((q) => isSwingDoor(q) && pip(p.x, p.y, q.poly)); if (d) { const o = doorOpt(UI.storey, d.key) || doorRm(UI.storey, d.key); select(o ? { o: o.id } : { d: d.key }); } else select(null); } }
});
svg.addEventListener('wheel', (e) => { e.preventDefault(); const p = toModel(e); const f = Math.exp(e.deltaY * 0.0015); const [x, y, w, h] = UI.vb; UI.vb = [p.x - (p.x - x) * f, p.y - (p.y - y) * f, w * f, h * f]; setVB(); }, { passive: false });
/* zoomvenster: rechthoek slepen = daarop inzoomen; klikken = 2× inzoomen rond dat punt */
const ZW = { on: false, a: null, el: null };
function zwSet(on) { ZW.on = on; ZW.a = null; if (ZW.el) { ZW.el.remove(); ZW.el = null; } svg.classList.toggle('zw', on); $('#zwin').setAttribute('aria-pressed', on); if (on) $('#hint').textContent = 'Zoomvenster: sleep een rechthoek om het gebied waarop je wilt inzoomen (Esc = stoppen)'; else if (typeof renderStatus === 'function') renderStatus(); }
svg.addEventListener('pointerdown', (e) => {
  if (!ZW.on || e.button !== 0) return; e.stopImmediatePropagation(); e.preventDefault(); svg.setPointerCapture(e.pointerId);
  ZW.a = toModel(e); ZW.sx = e.clientX; ZW.sy = e.clientY;
  ZW.el = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); ZW.el.setAttribute('class', 'zwrect'); svg.append(ZW.el);
}, true);
svg.addEventListener('pointermove', (e) => {
  if (!ZW.on) return; e.stopImmediatePropagation(); if (!ZW.a || !ZW.el) return; const b = toModel(e);
  ZW.el.setAttribute('x', Math.min(ZW.a.x, b.x)); ZW.el.setAttribute('y', Math.min(ZW.a.y, b.y)); ZW.el.setAttribute('width', Math.abs(b.x - ZW.a.x)); ZW.el.setAttribute('height', Math.abs(b.y - ZW.a.y));
}, true);
svg.addEventListener('pointerup', (e) => {
  if (!ZW.on || !ZW.a) return; e.stopImmediatePropagation(); const b = toModel(e); const a = ZW.a;
  if (Math.hypot(e.clientX - ZW.sx, e.clientY - ZW.sy) < 6) { const [, , w, h] = UI.vb; UI.vb = [a.x - w / 4, a.y - h / 4, w / 2, h / 2]; }
  else { const w = Math.max(200, Math.abs(b.x - a.x)), h = Math.max(200, Math.abs(b.y - a.y)); UI.vb = [Math.min(a.x, b.x), Math.min(a.y, b.y), w, h]; }
  setVB(); zwSet(false); renderPlan();
}, true);
svg.addEventListener('click', (e) => { if (ZW.on) e.stopImmediatePropagation(); }, true);
$('#zwin').onclick = () => { if (V3.on) { toast('Zoomvenster werkt in de plattegrond, niet in 3D.'); return; } zwSet(!ZW.on); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ZW.on) { e.stopImmediatePropagation(); zwSet(false); } }, true);
function zoom(f) { const [x, y, w, h] = UI.vb; UI.vb = [x + w * (1 - f) / 2, y + h * (1 - f) / 2, w * f, h * f]; setVB(); }

function placeAt(x, y) {
  const m = UI.mode; if (!m) return null;
  if (m.type === 'cut') { const [px, py] = onAxis(m.ax, x, y); return { x: px, y: py, cross: 1, snapped: 1 }; }
  if (m.type === 'group') return { x, y, cross: 1 };
  const sp = (o) => { const h = snapPt(UI.storey, x, y, { free: m.free, ...o }); return h ? { x: h.x, y: h.y, k: h.k, cross: 1, snapped: 1 } : null; };
  if (m.type === 'meet') return sp({ from: m.a }) || { x, y, cross: 1 };
  if (m.type === 'room' || m.type === 'vlak') { if (m.draw || m.type === 'vlak') { const pp = m.pts && m.pts.length ? m.pts[m.pts.length - 1] : null; const h = sp({ from: pp }); if (h) return h; } return { x, y, cross: 1 }; }
  if (m.type === 'wall') {
    const h = sp({ from: m.a }); if (h) return h;
    if (m.a && !m.free) { // haaks of evenwijdig aan de hoofdrichting van het gebouw
      const ang = (G.by[UI.storey] || {}).ang || 0; const dx = x - m.a[0], dy = y - m.a[1]; const L = Math.hypot(dx, dy);
      let a = Math.atan2(dy, dx) - ang; const q = Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
      if (Math.abs(a - q) < 8 * Math.PI / 180) { a = q + ang; return { x: m.a[0] + L * Math.cos(a), y: m.a[1] + L * Math.sin(a), cross: 1 }; }
    }
    return { x, y, cross: 1 };
  }
  if (m.type === 'align') {
    if (m.step % 2 === 1) return sp({ pdf: false }) || { x, y, cross: 1 };
    const u = UL[m.name];
    if (u && u.type === 'pdf') { const was = SNAPON.pdf; SNAPON.pdf = 1; const h = sp({ model: false }); SNAPON.pdf = was; if (h) return h; }
    return { x, y, cross: 1 };
  }
  const def = m.def; const sym = m.sym;
  if (m.type === 'deur') { const d = doorByKey(UI.storey, m.key), fr = d && doorFrame(G.by[UI.storey], d); if (!fr) return null; const r = m.ruimte || (m.ruimte = deurRuimte(UI.storey, d)), o = doorOpt(UI.storey, m.key) || {}, dv = Math.round(Math.max(-r.l, Math.min(r.r, (x - fr.c[0]) * fr.t[0] + (y - fr.c[1]) * fr.t[1])) / 10) * 10; return { x, y, dv, deur: pathOf(d.poly.map((q) => deurPunt(fr, q, { ...o, dv }))) }; }
  if (def && def.free && !m.stage) return { x, y, dx: 0, dy: -1, sym, w: null };
  const mit = m.uid ? G.items.get(m.uid) : m.ref ? G.items.get(m.ref) : null; const sn = snap(UI.storey, x, y, pxToMm(40), { ext: !!(def && def.ext && m.stage !== 'sw'), bnr: (mit && mit.bnr) || UI.bnr }); if (!sn) return null;
  return { x: sn.x, y: sn.y, dx: sn.nx, dy: sn.ny, w: sn.w, sym: m.stage === 'sw' ? 'sch-1' : sym };
}
function startMode(m) { if (V3.on) { set3D(false); toast('Aanwijzen gaat in de plattegrond; 3D is uitgezet.'); } UI.mode = m; UI.hover = null; document.body.classList.add('placing'); $('#hint').textContent = m.hint; $('#hint').hidden = false; renderItems(); }
function endMode() { UI.roomPrev = null; { const ab = $('#alignbar'); if (ab) ab.hidden = true; } if (UI.mode && UI.mode.type === 'meet') UI.meas = [];
  if (UI.mode && UI.mode.type === 'align' && !UI.mode.done && UI.mode.bak) { Object.assign(P.underlays[UI.mode.name], UI.mode.bak); renderUnderlay(); }
  const wasRoom = UI.mode && UI.mode.type === 'room'; UI.mode = null; UI.hover = null; document.body.classList.remove('placing'); $('#hint').hidden = true; $('#roombar').hidden = true; if (wasRoom) renderPlan(); else renderItems(); }
function pushUndo() { UI.undo.push(JSON.stringify(P.options)); if (UI.undo.length > 60) UI.undo.shift(); }
function newId() { return 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
const BWNAME = /brandwerend|wbdbo|\b(r?ei)\s?\d{2,3}\b|\b\d{2,3}\s?min/i;
function wallFlags(w) { return { bw: !!(w && (w.fire || w.bwItem || BWNAME.test(w.name || ''))), lb: !!(w && w.lb), ext: !!(w && w.ext) }; }
// brandwerende inbouwdoos nodig? brandwerendheid in model/wandtype, bestaande bw-dozen, of woningscheidende wand
// brandwerende inbouwdoos kan alleen in een holle wand (metalstud of houtskeletbouw), niet in beton, kalkzandsteen e.d.
const wallMat = (w) => (w ? w.mat || matOf(w.name || '') : '');
// de dragende/kernlaag achter het punt: afwerking (stucwerk, tegels) en isolatie overslaan
function bwWallOf(o) {
  if (o.x == null || o.dx == null) return o.wall || null; const L = G.by[o.st]; if (!L) return o.wall || null; let first = null;
  for (let d = 8; d <= 420; d += 16) { const x = o.x - o.dx * d, y = o.y - o.dy * d; const w = L.walls.find((q) => x >= q.bb[0] && x <= q.bb[2] && y >= q.bb[1] && y <= q.bb[3] && pip(x, y, q.poly)); if (!w) continue; first ||= w; if (!/afwerking|isolatie/.test(wallMat(w))) return w; }
  return first || o.wall || null;
}
const bwAllowed = (o) => { const w = bwWallOf(o); return !w || w.oid ? !!(w && w.oid) : ahMat(wallMat(w)); };
function bwAt(key, x, y, nx, ny, w) {
  if (!w || w.oid) return { bw: false, why: '' };
  if (!ahMat(wallMat(w))) return { bw: false, why: '' };
  if (w.fire) return { bw: true, why: 'brandwerende wand (' + w.fire + ')' };
  if (BWNAME.test(w.name || '')) return { bw: true, why: 'brandwerende wand (wandtype)' };
  if (w.bwItem) return { bw: true, why: 'bestaande brandwerende dozen in deze wand' };
  const px = x - nx * 10, py = y - ny * 10; const [a] = fullThick(key, px, py, [nx, ny]);
  const room = spaceAt(key, x + nx * 250, y + ny * 250); const other = spaceAt(key, px + nx * (a - 250), py + ny * (a - 250));
  if (room && other && room !== other && room.name !== other.name || (room && other && room.bnr !== other.bnr)) {
    if ((room.bnr || other.bnr) && room.bnr !== other.bnr) return { bw: true, why: `woningscheidende wand (grenst aan ${other.bnr ? 'bnr ' + other.bnr : other.name || 'algemene ruimte'})` };
  }
  return { bw: false, why: '' };
}

function commitPlace(pl) {
  if (UI.mode && UI.mode.type === 'deur') { const k = UI.mode.key; endMode(); setDoorOpt(UI.storey, k, { dv: pl.dv }); return; }
  const m = UI.mode;
  if (m.type === 'vlak') { vlakClick(pl.x, pl.y); return; }
  if (m.type === 'room') { if (m.draw) drawRoomClick(pl.x, pl.y); else { assignRoom(pl.x, pl.y); UI.roomPrev = null; renderItems(); } return; }
  if (m.type === 'group') { endMode(); const o = makeGroup(m.def, pl.x, pl.y); if (o) { select({ o: o.id }); startKids(o.id); renderSel(); } return; }
  if (m.type === 'cut') {
    if (!m.a) { m.a = [pl.x, pl.y]; m.marks = [[pl.x, pl.y]]; $('#hint').textContent = 'Klik het einde van het stuk wand (Esc = annuleren)'; return; }
    const ax = m.ax, w = m.w; const a = m.a; endMode(); commitCut(w, ax, a, [pl.x, pl.y]); return;
  }
  if (m.type === 'wall') {
    if (!m.a) { m.a = [pl.x, pl.y]; m.marks = [[pl.x, pl.y]]; $('#hint').textContent = 'Klik het eindpunt van de wand (Shift = vrije hoek, Esc = stoppen)'; return; }
    const L = Math.hypot(pl.x - m.a[0], pl.y - m.a[1]); if (L < 200) { toast('Wand is korter dan 20 cm'); return; }
    const mx = (pl.x + m.a[0]) / 2, my = (pl.y + m.a[1]) / 2; const sp = spaceAt(UI.storey, mx, my); const bnr = (sp && sp.bnr) || UI.bnr;
    if (!bnr) { toast('Teken de wand binnen een woning, of kies eerst een bouwnummer.'); return; }
    pushUndo(); const wd = m.def || null; const mat = (wd && WANDMAT[wd.mat] ? wd.mat : null) || P.wandMat || 'metalstud-100';
    const o = { id: newId(), role: 'wand', kind: 'wall', ...(wd ? { ck: wd.key, code: wd.code, desc: wd.desc } : {}), parent: UI.childOf || null, bnr, st: UI.storey, room: sp ? sp.name : '', x1: Math.round(m.a[0]), y1: Math.round(m.a[1]), x2: Math.round(pl.x), y2: Math.round(pl.y), t: WANDMAT[mat][2], mat, hw: wd && wd.hw ? wd.hw : roomH(sp), plaf: !(wd && wd.hw), d: today() };
    P.options.push(o); save(); endMode(); select({ o: o.id }); return;
  }
  if (m.type === 'meet') {
    if (!m.a) { m.a = [pl.x, pl.y]; $('#hint').textContent = 'Meten: klik het tweede punt (Shift = vrij, Esc = stoppen)'; renderItems(); return; }
    const a = m.a, b = [pl.x, pl.y]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); m.a = null;
    if (L < 1) return;
    UI.meas = (UI.meas || []).concat([{ st: UI.storey, a, b }]).slice(-8);
    $('#hint').textContent = `Afstand ${Math.round(L)} mm · Δx ${Math.round(Math.abs(b[0] - a[0]))} · Δy ${Math.round(Math.abs(b[1] - a[1]))} — klik een nieuw punt of Esc`;
    renderItems(); return;
  }
  if (m.type === 'align') {
    const u = UL[m.name], c = P.underlays[m.name];
    m.pts.push(m.step % 2 === 0 ? planToUl(u, c, pl.x, pl.y) : [pl.x, pl.y]); m.step++;
    if (m.step === 2) { // punt A valt nu samen: onderlegger meeschuiven zodat B makkelijk te vinden is (eventueel alleen horizontaal of verticaal)
      const [px, py] = ulToPlan(u, c, m.pts[0][0], m.pts[0][1]); const ax = UI.alAxis || 'f'; const ddx = ax === 'v' ? 0 : m.pts[1][0] - px, ddy = ax === 'h' ? 0 : m.pts[1][1] - py;
      c.dx = Math.round((c.dx || 0) + ddx); c.dy = Math.round((c.dy || 0) + ddy); ulLive(m.name);
      if (m.one) { m.done = true; delete P.underlays[m.name].los; UI.alCause = { act: 'verschuiven met 1 punt' + (ax === 'h' ? ' (alleen horizontaal)' : ax === 'v' ? ' (alleen verticaal)' : ''), info: `PDF-punt (${m.pts[0].map(Math.round)}) → model (${m.pts[1].map(Math.round)})` };
        persist(); endMode(); renderPlan(); renderUL(); toast(`Verschoven: x ${Math.round(ddx)} mm, y ${Math.round(-ddy)} mm${ax === 'h' ? ' (alleen horizontaal)' : ax === 'v' ? ' (alleen verticaal)' : ''}`); return; }
      alignBar();
    }
    if (m.step === 4) {
      const ok = solve2(m.name, m.pts[0], m.pts[1], m.pts[2], m.pts[3]); m.done = true;
      let msg = 'Punten liggen te dicht bij elkaar';
      if (ok) { msg = `Uitgelijnd: rotatie ${c.rot.toFixed(2)}°`; if (u.type === 'pdf') { const n = c.s / (25.4 / 72); const nn = [20, 50, 100, 200, 250, 500].find((q) => Math.abs(n - q) / q < 0.015); msg += ` · schaal ≈ 1:${nn || n.toFixed(1)}`; if (nn) c.n = nn; } else msg += ` · schaal ${c.s.toFixed(3)}`; }
      persist(); endMode(); renderPlan(); renderUL(); toast(msg); return;
    }
    $('#hint').textContent = m.one ? '2/2 Klik hetzelfde punt in het model (H = alleen horizontaal, V = alleen verticaal)' : ALIGNHINT[m.step] + (m.step === 2 ? ' — of Enter: alleen verschuiven' : ''); m.marks = (m.marks || []).concat([[pl.x, pl.y]]); renderItems(); return;
  }
  if (m.type === 'add') {
    if (m.stage === 'sw') { const o = P.options.find((q) => q.id === m.oid); if (o && b2bBlock({ st: UI.storey, x: pl.x, y: pl.y, dx: pl.dx, dy: pl.dy, h: 1050, sym: 'sch-1' }, new Set([o.id + '|sw']))) return; if (o) { o.sw = { x: Math.round(pl.x), y: Math.round(pl.y), dx: pl.dx, dy: pl.dy, h: 1050 }; } save(); endMode(); select({ o: m.oid }); return; }
    const sp = spaceAt(UI.storey, pl.x, pl.y); const bnr = (sp && sp.bnr) || UI.bnr;
    if (!bnr) { toast('Klik binnen een woning, of kies eerst een bouwnummer.'); return; }
    if (m.raam) { pushUndo(); if (m.reId) { const r = optById(m.reId); if (r) Object.assign(r, { x: Math.round(pl.x), y: Math.round(pl.y), dx: pl.dx, dy: pl.dy, st: UI.storey, bnr, room: sp ? sp.name : '' }); save(); endMode(); select({ o: m.reId }); return; }
      const r = makeRaam(m.def, pl); save(); endMode(); if (r) select({ o: r.id }); return; }
    pushUndo();
    const f = wallFlags(pl.w); const bwr = bwAt(UI.storey, pl.x, pl.y, pl.dx, pl.dy, pl.w);
    let code = nextCode(m.def, bnr); if (code == null) { code = m.def.codes[m.def.codes.length - 1]; toast(`Alle ${m.def.codes.length} codes van "${m.def.desc}" zijn voor bnr ${bnr} al gebruikt; controleer of dit aantal mag.`); }
    if (m.def.room && sp && !new RegExp(m.def.room, 'i').test(sp.name || '')) toast(`Let op: deze optie is voor de ${m.def.room}; je plaatst hem in ${sp.name || 'een andere ruimte'}.`);
    const o = { id: newId(), parent: UI.childOf || (pl.w && pl.w.oid) || null, role: 'add', ck: m.def.key, code, desc: m.def.desc, needExt: !!m.def.ext, kind: 'add', sym: m.sym, bnr, st: UI.storey, room: sp ? sp.name : '', x: Math.round(pl.x), y: Math.round(pl.y), dx: pl.dx, dy: pl.dy, h: m.def.h, hStd: m.def.h, ag: !!m.def.ag, tbv: '', bw: bwr.bw, bwWhy: bwr.why, lb: f.lb, ext: f.ext, d: today() };
    if (o.parent) { const mo = optById(o.parent); if (mo) o.bnr = mo.bnr; }
    if (b2bBlock(o)) { UI.undo.pop(); return; }
    P.options.push(o); save();
    if (m.def.sw) { startMode({ ...m, stage: 'sw', oid: o.id, hint: 'Klik op de wand voor de schakelaar (Esc = later)' }); return; }
    endMode(); select({ o: o.id }); return;
  }
  if (m.type === 'move') {
    const it = G.items.get(m.uid); if (!it) return endMode();
    if (b2bBlock({ st: UI.storey, x: pl.x, y: pl.y, dx: pl.dx, dy: pl.dy, h: it.h, sym: it.kind }, new Set([it.uid, ...optsFor(it.uid).map((q) => q.id)]))) return;
    pushUndo();
    const sp = spaceAt(UI.storey, pl.x, pl.y); const f = wallFlags(pl.w); const bwr = bwAt(UI.storey, pl.x, pl.y, pl.dx, pl.dy, pl.w);
    const weg = metPunt(it.uid, { id: newId(), parent: UI.childOf || (pl.w && pl.w.oid) || null, ...snapRole('move'), kind: 'move', ref: it.uid, sym: it.kind, bnr: it.bnr || (sp && sp.bnr) || UI.bnr, st: UI.storey, room: (sp && sp.name) || it.room, x: Math.round(pl.x), y: Math.round(pl.y), dx: pl.dx, dy: pl.dy, h: it.h, hStd: it.h, tbv: '', bw: bwr.bw, bwWhy: bwr.why, lb: f.lb, wet: /badkamer|keuken$/i.test((sp && sp.name) || it.room || ''), d: today() });
    save(); endMode(); select({ u: it.uid }); vervangen(weg.filter((q) => q.kind !== 'move'));
  }
}
/* ---------- controle: inbouwdoos aan de andere kant van de wand ---------- */
const BOXW = (sym) => (/^raam-\d/.test(sym) ? 71 * +sym.slice(5) : /-4$/.test(sym) ? 284 : /-3$|wcd-sch/.test(sym) ? 213 : /^wcd-2(x)?$|perilex|kook3f/.test(sym) ? 142 : 71);
const BOXH = (sym) => (/-2v$/.test(sym) ? 142 : 71);
// p = {st, x, y, dx, dy, h, sym}; skip = set van item-uid's en optie-id's die niet meetellen
function backToBack(p, skip = new Set()) {
  const L = G.by[p.st]; if (!L || p.dx == null) return null; if (/^vloerpot/.test(p.sym || '')) return null;
  const nl = Math.hypot(p.dx, p.dy) || 1; const nx = p.dx / nl, ny = p.dy / nl;
  const gone = new Set(P.options.filter((o) => o.ref && (o.kind === 'remove' || o.kind === 'move')).map((o) => o.ref));
  const cand = [];
  for (const it of L.items) { if (it.kind === 'ignore' || !(it.wcd || it.sw) || skip.has(it.uid) || gone.has(it.uid)) continue; cand.push({ x: it.x, y: it.y, dx: it.dx, dy: it.dy, h: it.h, sym: it.kind, what: NAMES[it.kind] || it.kind, room: it.room, bnr: it.bnr }); }
  for (const o of P.options) { if (o.st !== p.st || skip.has(o.id) || (o.ref && skip.has(o.ref)) || o.x == null || !(o.kind === 'add' || o.kind === 'move' || o.kind === 'change')) continue; cand.push({ x: o.x, y: o.y, dx: o.dx, dy: o.dy, h: o.h, sym: o.sym, what: (optTag(o) ? optTag(o) + ' ' : '') + optDesc(o), room: o.room, bnr: o.bnr });
    if (o.sw && !skip.has(o.id + '|sw')) cand.push({ x: o.sw.x, y: o.sw.y, dx: o.sw.dx, dy: o.sw.dy, h: o.sw.h, sym: 'sch-1', what: 'schakelaar van ' + (optTag(o) || optDesc(o)), room: o.room, bnr: o.bnr }); }
  for (const q of cand) {
    if (q.dx == null) continue; const ql = Math.hypot(q.dx, q.dy) || 1; if ((q.dx * nx + q.dy * ny) / ql > -0.8) continue; // alleen de andere kant (tegengestelde richting)
    const vx = q.x - p.x, vy = q.y - p.y; const across = -(vx * nx + vy * ny); const along = Math.abs(vx * -ny + vy * nx);
    if (across < 20 || across > 450) continue; // wanddikte
    if (along > (BOXW(p.sym) + BOXW(q.sym)) / 2 + 20) continue;
    if (Math.abs((q.h || 0) - (p.h || 0)) > (BOXH(p.sym) + BOXH(q.sym)) / 2 + 20) continue;
    return q;
  }
  return null;
}
// ligt de inbouwdoos (deels) in een deuropening of op de aansluiting kozijn/wand? p = {st, x, y, dx, dy, h, sym}
const DOOROPS = new WeakMap();
function doorOps(L) { if (DOOROPS.has(L)) return DOOROPS.get(L);
  const ops = (L.openings || []).map((op) => ({ op, b: bb(op) })); const res = [];
  for (const d of L.doors || []) { const db = bb(d.poly); const os = ops.filter((q) => !(q.b[2] < db[0] - 50 || q.b[0] > db[2] + 50 || q.b[3] < db[1] - 50 || q.b[1] > db[3] + 50)); if (os.length) for (const o of os) res.push({ poly: o.op, d }); else { const g = doorGap(L, d); if (g) res.push({ poly: g, d }); } }
  DOOROPS.set(L, res); return res; }
const DOORMARGE = 30; // vrije ruimte tussen inbouwdoos en kozijn (mm)
function doorHit(p) {
  const L = G.by[p.st]; if (!L || p.dx == null || /^vloerpot/.test(p.sym || '')) return null; const elev = (G.storeys.find((s2) => s2.key === p.st) || {}).elev || 0;
  const nl = Math.hypot(p.dx, p.dy) || 1; const nx = p.dx / nl, ny = p.dy / nl, tx = -ny, ty = nx; const hw = BOXW(p.sym || '') / 2 + DOORMARGE, hh = BOXH(p.sym || '') / 2;
  const sv = P.options.some((o) => o.kind === 'door' && o.st === p.st && o.dv);
  for (const { poly: poly0, d } of doorOps(L)) { const poly = sv ? schuifPoly(p.st, poly0) : poly0;
    if ((p.h || 0) - hh > d.z1 - elev || (p.h || 0) + hh < d.z0 - elev) continue; // doos boven of onder de deur
    if (doorDicht(p.st, d.key)) continue; // deur verwijderd en deurgat dichtgezet
    let an = Infinity, ax = -Infinity, dn = Infinity, dx2 = -Infinity; for (const v of poly) { const vx = v[0] - p.x, vy = v[1] - p.y; const a = vx * tx + vy * ty, dd = -(vx * nx + vy * ny); an = Math.min(an, a); ax = Math.max(ax, a); dn = Math.min(dn, dd); dx2 = Math.max(dx2, dd); }
    if (dn < -80 || dx2 > 700 || ax - an < 400 || dx2 - dn >= ax - an) continue; // sparing ligt niet ín deze wand (bv. deur in een haaks aansluitende wand)
    if (ax < -hw || an > hw) continue; // naast de deur, met genoeg vrije ruimte
    return { d, an, ax };
  }
  return null;
}
function doorBlock(p) { const q = doorHit(p); if (!q) return false;
  dialog('Positie niet mogelijk', `<p>Deze plek valt in de deuropening of op de aansluiting van kozijn en wand.</p><p>Een inbouwdoos moet helemaal in de wand zitten, met minimaal ${DOORMARGE} mm tussen doos en kozijn. Kies een plek verder van de deur af.</p>`, [{ label: 'OK', cls: 'primary' }]); return true; }
function b2bBlock(p, skip) {
  if (FREE_SYM.test(p.sym || '')) return false;
  if (doorBlock(p)) return true;
  const q = backToBack(p, skip); if (!q) return false;
  dialog('Positie niet mogelijk', `<p>Aan de andere kant van de wand zit op deze plek al een inbouwdoos:</p><p><b>${esc(q.what)}</b><br><span class="muted">${esc(q.room || '')}${q.bnr ? ' · bnr ' + esc(q.bnr) : ''} · hoogte ${Math.round(q.h || 0)} mm</span></p><p>Twee inbouwdozen tegen elkaar in dezelfde wand kan niet. Kies een andere positie of hoogte (minimaal ca. ${Math.round((BOXW(p.sym) + BOXW(q.sym)) / 2 + 20)} mm opzij of ${Math.round((BOXH(p.sym) + BOXH(q.sym)) / 2 + 20)} mm hoger of lager).</p>`, [{ label: 'OK', cls: 'primary' }]);
  return true;
}
// hoogte van een bestaand punt aanpassen = optie 'hoogte wijzigen' (verplaatsen op dezelfde plek)
function setItemHeight(uid, h) {
  const it = G.items.get(uid); if (!it || !(h >= 0)) return; h = Math.round(h);
  const ex = optsFor(uid)[0];
  { const px = ex && ex.kind === 'move' ? ex : it; if (b2bBlock({ st: it.st, x: px.x, y: px.y, dx: px.dx, dy: px.dy, h, sym: it.kind }, new Set([uid, ...optsFor(uid).map((q) => q.id)]))) { select({ u: uid }); return; } }
  if (ex && ex.kind === 'move') { pushUndo(); if (Math.hypot(ex.x - it.x, ex.y - it.y) < 5 && h === it.h) P.options = P.options.filter((q) => q !== ex); else ex.h = h; save(); select({ u: uid }); toast(`Hoogte ${h} mm`); return; }
  if (h === it.h) return;
  pushUndo();
  const bwr = bwAt(it.st, it.x, it.y, it.dx, it.dy, it.wall);
  const weg = metPunt(uid, { id: newId(), parent: UI.childOf || null, ref: uid, bnr: it.bnr || UI.bnr, st: it.st, room: it.room, x: it.x, y: it.y, dx: it.dx, dy: it.dy, h, hStd: it.h, tbv: '', d: today(), bw: bwr.bw, bwWhy: bwr.why, ...snapRole('move'), kind: 'move', sym: it.kind, wet: /badkamer|keuken$/i.test(it.room || '') });
  save(); select({ u: uid }); toast(`Hoogte gewijzigd: ${it.h} → ${h} mm`); vervangen(weg);
}
// melding als een nieuwe optie een andere op hetzelfde punt vervangt
const vervangen = (weg) => { if (weg && weg.length) toast(`Optie ${weg.map((q) => optTag(q) || ROLES[q.role] || q.role).join(' en ')} op dit punt is vervangen: samen kan niet (Ctrl+Z = herstellen).`); };
function itemAction(uid, act) {
  const it = G.items.get(uid); if (!it) return;
  if (act === 'raam') { itemToRaam(uid); return; }
  if (act === 'move') { startMode({ type: 'move', uid, sym: it.kind, hint: 'Klik op de wand voor de nieuwe positie (Esc = annuleren)' }); return; }
  pushUndo(); let weg = []; const zet = (o) => { weg = metPunt(uid, o); }, ex = optsFor(uid)[0];
  if (act === 'height' && ex && ex.kind === 'move') { ex.h = ex.h === 300 ? 1050 : 300; save(); select({ u: uid }); return; }
  const base = { id: newId(), parent: UI.childOf || null, ref: uid, bnr: it.bnr || UI.bnr, st: it.st, room: it.room, x: it.x, y: it.y, dx: it.dx, dy: it.dy, h: it.h, hStd: it.h, tbv: '', d: today() };
  const bwr = bwAt(it.st, it.x, it.y, it.dx, it.dy, it.wall); const bwx = { bw: bwr.bw, bwWhy: bwr.why };
  if (act === 'height') zet({ ...base, ...bwx, ...snapRole('move'), kind: 'move', sym: it.kind, h: it.h === 300 ? 1050 : 300, wet: /badkamer|keuken$/i.test(it.room || '') });
  if (act === 'dubbel') zet({ ...base, ...bwx, ...snapRole('dubbel'), kind: 'change', sym: dubbel() });
  if (act === 'bij3') zet({ ...base, ...bwx, ...snapRole('bij3'), kind: 'change', sym: 'wcd-3' });
  if (act === 'vier') zet({ ...base, ...snapRole('vier'), kind: 'change', sym: 'wcd-4' });
  if (act === 'bijsch') zet({ ...base, ...bwx, ...snapRole('bijsch'), kind: 'change', sym: 'wcd-sch' });
  if (act === 'vervalt') zet({ ...base, ...snapRole('vervalt'), kind: 'remove', sym: it.kind });
  if (act === 'co2') zet({ ...base, ...snapRole('co2'), kind: 'change', sym: 'co2' });
  if (/^wijzig:/.test(act)) { const e = entry(act.slice(7)); if (e) zet({ ...base, role: 'wijzig', ck: e.key, code: nextCode(e, base.bnr) || e.code, desc: e.desc, kind: 'change', sym: e.to || it.kind }); }
  if (/^bedraden:/.test(act)) { const e = entry(act.slice(9)); if (e) zet({ ...base, role: 'bedraden', ck: e.key, code: nextCode(e, base.bnr) || e.code, desc: e.desc, kind: 'change', sym: e.to || it.kind }); }
  save(); select({ u: uid }); vervangen(weg.filter((q) => act !== 'vervalt' || q.kind !== 'remove'));
}
function save() { persist(); renderItems(); renderSide(); }
function select(s) { UI.sel = s; UI.moveCk = null; if (s) setTab('opties'); renderItems(); renderSel(); if (V3.on) { V3.selC = undefined; v3Ctl(); v3Draw(); } }
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-vouw]'); if (!b) return; const open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', open); $('#' + b.dataset.vouw).hidden = !open; });
function setTab(t) { UI.tab = t; const sd = $('#side'); sd.className = 'side t-' + t; for (const b of document.querySelectorAll('[data-tabb]')) b.classList.toggle('on', b.dataset.tabb === t); }

/* ---------- optielijst-berekening ---------- */
function calc(bnr) {
  const osAll = P.options.filter((o) => o.bnr === bnr);
  const incl = new Set(); for (const o of osAll) if (o.kind === 'group' && o.incl !== false) for (const d of descendants(o.id)) incl.add(d);
  const os = osAll.filter((o) => !incl.has(o.id));
  const lines = []; const warn = [];
  const add = (code, desc, n, p, note) => lines.push({ code: code || '', desc, n, p: p == null || p === 0 ? null : p, note: note || '' });
  // verplaatsen, met staffel als de lijst die heeft
  // een lijst kan aparte regels hebben voor een wandpunt, een plafondlichtpunt en een rookmelder: elk met een eigen prijs, de staffel telt de wandpunten
  const alleM = os.filter((o) => o.role === 'move'), mv0 = moveEntryFor({ kind: '' }), eigenM = new Map(); for (const o of alleM) { const e = o.ck && entry(o.ck); if (e && mv0 && e.key !== mv0.key) { if (!eigenM.has(e.key)) eigenM.set(e.key, { e, n: 0 }); eigenM.get(e.key).n++; } }
  for (const { e, n } of eigenM.values()) add(e.code, e.desc, n, e.price, '');
  const moves = alleM.filter((o) => { const e = o.ck && entry(o.ck); return !(e && eigenM.has(e.key)); }); const mv = mv0; const st = C('staffel');
  const mvDesc = mv ? mv.desc : (moves[0] && moves[0].desc) || ROLES.move;
  if (moves.length) {
    const excl = st && /badkamer|keuken/i.test(st.desc); const nStaf = st ? (excl ? moves.filter((o) => !o.wet).length : moves.length) : 0;
    if (st && st.vanaf && nStaf >= st.vanaf) { add(st.code, st.desc, 1, st.price, `${nStaf} verplaatsingen`); const rest = moves.length - nStaf; if (rest) add(mv && mv.code, mvDesc, rest, mv && mv.price, 'badkamer/keuken, buiten de staffel'); }
    else add(mv && mv.code, mvDesc, moves.length, mv && mv.price, '');
    if (st && st.vanaf && mv && mv.price && st.price && nStaf < st.vanaf && nStaf * mv.price > st.price) warn.push(`${nStaf}× verplaatsen kost ${eur(nStaf * mv.price)}; de staffel (${eur(st.price)}) geldt pas vanaf ${st.vanaf}.`);
  }
  // overige opties per catalogusregel
  const grp = new Map();
  for (const o of os) { if (o.role === 'move' || o.kind === 'raamitem' || o.kind === 'wall' || o.kind === 'demo' || o.kind === 'achterhout') continue; const e0 = o.ck && entry(o.ck); const k = e0 && e0.codes ? o.ck + '#' + optCode(o) : (o.ck || o.code || o.role); if (!grp.has(k)) grp.set(k, []); grp.get(k).push(o); }
  for (const [k0, list] of grp) { const [k, cc] = k0.split('#'); const e1 = entry(k); const e = e1 && cc ? { ...e1, code: cc } : e1; if (e1 && e1.codes && list.length > 1) warn.push(`${cc} is ${list.length}× gekozen, maar "${e1.desc}" mag maximaal ${e1.codes.length}× (${e1.codes.join(', ')}).`); if (!e) warn.push(`${list[0].code || list[0].desc || k} staat niet in de geladen optielijst.`); add(e ? e.code : list[0].code, e ? e.desc : (list[0].desc || ROLES[list[0].role] || k), list.length, e ? e.price : null, ''); }
  // extra wanden, ingedeeld naar lengteklasse
  const walls = os.filter((o) => o.kind === 'wall'); const wg = new Map();
  for (const o of walls) { const L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); const e = wandVan(o); const k = e ? e.key : 'wand'; if (!wg.has(k)) wg.set(k, { e, txt: [] }); wg.get(k).txt.push(`${mm(L)} × ${mm(o.hw || 2600)} × ${o.t} mm (l × h × d)${o.plaf === false ? ' halfhoog' : ''} ${WANDMAT[o.mat] ? WANDMAT[o.mat][0].replace(/, \d+ mm$/, '').toLowerCase() : ''}${o.room ? ' (' + o.room + ')' : ''}`); }
  for (const { e, txt } of wg.values()) add(e && e.code, e ? e.desc : 'Extra wand', txt.length, e && e.price, txt.join('; '));
  const ahs = os.filter((o) => o.kind === 'achterhout');
  if (ahs.length) { const e = C('achterhout'); add(e && e.code, e ? e.desc : 'Achterhout', ahs.length, e && e.price, ahs.map((o) => `${o.w}×${o.h} op ${o.z}${o.room ? ' (' + o.room + ')' : ''}`).join('; ')); for (const o of ahs) if (!/metalstud|hsb/.test(o.mat || '')) warn.push(`Achterhout in ${o.room || 'woning'}: wand is geen metalstud/HSB, controleer of het nodig is.`); }
  const demos = os.filter((o) => o.kind === 'demo');
  for (const o of osAll.filter((q) => q.kind === 'demo' && incl.has(q.id))) { if (o.lb) warn.push(`Te verwijderen wand in ${o.room || 'woning'} is ${o.lbg ? 'waarschijnlijk ' : ''}dragend: alleen na akkoord constructeur.`); }
  if (demos.length) { const dg = new Map(); for (const o of demos) { const e = (o.ck && entry(o.ck)) || C('wandweg'); const k = e ? e.key : 'wandweg'; if (!dg.has(k)) dg.set(k, { e, l: [] }); dg.get(k).l.push(o); }
    for (const { e, l } of dg.values()) add(e && e.code, e ? e.desc : 'Wand verwijderen', l.length, e && e.price, l.map((o) => `${mm(Math.hypot(o.x2 - o.x1, o.y2 - o.y1))} mm${demoHz(o) ? ', sparing ' + demoHz(o) : ''}${o.room ? ' (' + o.room + ')' : ''}`).join('; '));
    for (const o of demos) { if (o.lb) warn.push(`Te verwijderen wand in ${o.room || 'woning'} is ${o.lbg ? 'waarschijnlijk ' : ''}dragend: alleen na akkoord constructeur.`); const n = itemsOnDemo(o).filter((it) => !P.options.some((q) => q.ref === it.uid)).length; if (n) warn.push(`${n} elektrapunt(en) op de te verwijderen wand in ${o.room || 'woning'} zonder optie (verplaatsen of vervalt).`); } }
  if (walls.length) warn.push('Extra wand: kans op scheurvorming; deur en elektra in de nieuwe wand apart kiezen.');
  // automatische regels
  const nbw = os.filter((o) => o.bw && bwAllowed(o)).length; { const nb = os.filter((o) => o.bw && !bwAllowed(o)); if (nb.length) warn.push(`${nb.length} brandwerende inbouwdoos/dozen niet meegeteld: dat kan alleen in een metalstud- of HSB-wand (${[...new Set(nb.map((o) => wallMat(bwWallOf(o)) || 'onbekend'))].join(', ')}).`); }
  if (nbw) { const e = C('bw'); if (e) add(e.code, e.desc, nbw, e.price, 'automatisch: ' + [...new Set(os.filter((o) => o.bw).map((o) => (o.bwWhy || 'brandwerende wand').replace(/ \(grenst aan.*\)/, '')))].join(', ')); else warn.push(`${nbw} punt(en) op een brandwerende wand; de lijst heeft geen optie voor een brandwerende doos.`); }
  const extra = os.filter((o) => o.ag).length;
  if (extra) {
    const std = parseInt(P.groepen, 10); const e = C('aardlek');
    if (!isNaN(std) && std + extra > 8) { if (e) add(e.code, e.desc, 1, e.price, `${std} + ${extra} groepen > 8; installateur bepaalt`); else warn.push(`${std} + ${extra} groepen > 8: waarschijnlijk extra aardlekschakelaar nodig.`); }
    else if (isNaN(std)) warn.push(`${extra} extra groep(en). Vul bij Instellingen het standaard aantal groepen in om de aardlekschakelaar te controleren.`);
  }
  // sluitingsdatums ruwbouw en afbouw: opties die daarna zijn vastgelegd krijgen de toeslag
  for (const f of ['ruwbouw', 'afbouw']) { const dt = sluitDate(f); if (!dt) continue; const late = os.filter((o) => optFase(o) === f && o.d && o.d > dt); if (!late.length) continue;
    const ls = CAT.filter((e) => e.role === 'laat' && (!e.fase || e.fase === f)); const el = late.some((o) => !/^(wall|demo|achterhout|door|group)$/.test(o.kind)), bk = late.some((o) => /^(wall|demo|achterhout|door)$/.test(o.kind));
    const pick = (rx) => ls.find((e) => rx.test(e.desc.toLowerCase())); const use = [];
    if (el) use.push(pick(/elektr|e-install/) || ls[0]); if (bk) use.push(pick(/bouwkundig|model/) || (el ? null : ls[0]));
    const note = `${late.length} optie(s) na sluitingsdatum ${f} ${fmtDate(dt)}`;
    if (!ls.length) warn.push(note + '; de optielijst heeft geen regel voor wijzigingen na de sluitingsdatum.');
    for (const e of [...new Set(use.filter(Boolean))]) add(e.code, e.desc, 1, e.price, note); }
  for (const o of os) {
    if (o.lb) warn.push(`${optTag(o)} in ${o.room || 'ruimte'}: dragende wand, afstemmen met constructeur.`);
    if (o.needExt && !o.ext) warn.push(`${optTag(o)}: buiten-wcd staat niet op een gevelwand.`);
  }
  if (isExample()) warn.push('Voorbeeldset: geen optienummers en prijzen. Importeer de optielijst van het project.');
  else for (const l of lines) if (l.p == null) warn.push(`${l.code || l.desc}: prijs n.t.b.`);
  const total = lines.reduce((a, l) => a + l.n * (l.p || 0), 0);
  // samengestelde opties: moeder met kinderen, met subtotaal
  const sets = [];
  for (const o of osAll) {
    if (o.parent && osAll.some((q) => q.id === o.parent)) continue; const d = descendants(o.id); if (!d.length && o.kind !== 'group') continue;
    const parts = [o, ...d.map(optById).filter(Boolean)]; let sum = 0, ntb = false;
    for (const q of parts) { if (incl.has(q.id)) continue; const p = optPrice(q); if (p) sum += p; else ntb = true; }
    sets.push({ o, parts, sum, ntb });
    if (o.kind === 'group' && !d.length) warn.push(`${optLabel(o)}: nog geen onderdelen gekoppeld.`);
  }
  return { lines: lines.sort((a, b) => (a.code || '~').localeCompare(b.code || '~', 'nl', { numeric: true })), warn, total, os: osAll, sets, incl };
}
/* ---------- zijpanelen ---------- */
const csvUit = (naam, rows) => download(fname(naam), '\ufeff' + rows.map((r) => r.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n'));
// ruimtes waarvan het bouwnummer in de app anders is dan in het bouwkundig model
function bnrLijst() { return G.storeys.flatMap((s) => (G.by[s.key].ifcSpaces || G.by[s.key].spaces).filter((x) => !x.gbo && !x.manual && x.bnr && x.bnr !== (x.bnrIfc || '')).map((x) => [s.name, x.nr || '', x.name, x.bnrIfc || '', x.bnr, x.hand ? 'aangewezen in de app' : x.bnrModel !== x.bnr ? 'nummering in de app' : x.vanPunt ? G.bnrBron.modellen.join(', ') : 'ligging', x.guid || ''])); }
// installatiepunten met een ander bouwnummer dan de woning waar ze in zitten: een fout in dat model, of een nummering die in de app is aangepast
function puntFout() {
  const uit = []; if (!G.bnrBron) return uit;
  for (const m of M) if (m.data) for (const it of m.data.items) { if (!it.bnr0) continue; const { t } = puntLaag(it), sp = t && spaceAt(t.key, it.x, -it.y); if (sp && sp.bnr && sp.bnr !== it.bnr0) uit.push([t.name, sp.name, it.name, it.bnr0, sp.bnr, m.name, it.guid]); }
  return uit;
}
function bnrBronHtml() {
  const an = modelWoningen().filter((w) => w.nu !== w.nr), kop = an.length ? `<details class="cf"><summary>${an.length} ${an.length === 1 ? 'woning heeft' : 'woningen hebben'} in de app een ander nummer dan in het model</summary><p class="muted">${an.map((w) => `${esc(w.nr)} → ${esc(w.nu)}`).join(', ')}</p><div class="acts"><button type="button" data-nummers="1">Nummering aanpassen</button>${G.bnrBron ? '' : '<button type="button" data-bnrcsv="1">Lijst voor de modelleur (CSV)</button>'}</div></details>` : '';
  return kop + bnrBronHtml0();
}
function bnrBronHtml0() {
  const b = G.bnrBron; if (!b || !b.ruimtes) return ''; const mv = b.woningen === 1 ? 'woning' : 'woningen', f = puntFout();
  return `<details class="cf"><summary>Bouwnummers van ${b.woningen} ${mv} overgenomen uit ${b.modellen.map(esc).join(', ')}</summary><p class="muted">${b.ruimtes} ruimtes hebben in het bouwkundig model geen bouwnummer. De app leest het af van de ${b.punten} installatiepunten die het wel hebben. Laad dat model dus altijd mee, of laat de modelleur het bouwnummer op de ruimtes zetten.</p>${f.length ? `<p class="muted">${f.length === 1 ? 'Eén punt heeft' : f.length + ' punten hebben'} een ander nummer dan de woning waar ${f.length === 1 ? 'het in zit' : 'ze in zitten'}, bijv. ${f.slice(0, 3).map((q) => `${esc(q[1])} in ${esc(q[4])} (staat op ${esc(q[3])})`).join(', ')}.</p>` : ''}<div class="acts"><button type="button" data-bnrcsv="1">Ruimtes voor de modelleur (CSV)</button>${f.length ? '<button type="button" data-puntcsv="1">Afwijkende punten (CSV)</button>' : ''}</div></details>`;
}
function renderModels() {
  const cf = G.conflicts || [];
  $('#models').innerHTML = (M.length ? M.map((m) => {
    const d = m.data, n = (t, een, meer) => (t ? `${t} ${t === 1 ? een : meer}` : ''); const info = d ? [d.schema, n(d.walls.length, 'wanddeel', 'wanddelen'), n(d.spaces.length, 'ruimte', 'ruimtes'), n(d.items.filter((i) => i.wcd).length, 'wcd', 'wcd'), n(d.items.filter((i) => i.mv).length, 'ventiel', 'ventielen'), n((d.wpts || []).length, 'water- of afvoerpunt', 'water- en afvoerpunten')].filter(Boolean).join(' · ') : '';
    return `<div class="mdl${m.err ? ' err' : ''}"><div class="mn" title="${esc(m.name)}">${esc(m.name)}</div>
    ${d ? `<div class="mi">${esc(info)}</div><div class="mc"><label><input type="checkbox" data-mshow="${m.id}" ${m.show ? 'checked' : ''}> tonen</label>${d.items.length ? `<label><input type="checkbox" data-mitems="${m.id}" ${m.items ? 'checked' : ''}> elektrapunten</label>` : ''}<button class="lnk" data-mdel="${m.id}">verwijderen</button></div>`
      : `<div class="mi">${esc(m.status)}</div><div class="bar"><i style="width:${m.pct}%"></i></div>`}</div>`;
  }).join('') : '<p class="muted">Nog geen modellen geladen.</p>') + (cf.length ? `<details class="cf"><summary>${cf.length} ${cf.length === 1 ? 'ruimte' : 'ruimtes'} met een verkeerd bouwnummer in het model</summary><p class="muted">Het bouwnummer past niet bij de plek van deze ruimtes. De app gaat uit van ${[cf.some((c) => c.bron === 'deuren') && 'de woning waar de ruimte met deuren aan vastzit', cf.some((c) => c.bron === 'GBO-contour') && 'de GBO-contour waarin de ruimte ligt', cf.some((c) => c.bron === 'algemene ruimte') && 'geen woning als het een algemene ruimte is'].filter(Boolean).join(', of van ')}. Het model zelf verandert niet; geef dit door aan de modelleur.</p><table><tr><th>Verdieping</th><th>Ruimte</th><th>In model</th><th>Moet zijn</th></tr>${cf.map((c) => `<tr><td>${esc(c.st.replace(/ verdieping.*/i, ''))}</td><td>${esc([c.nr !== c.room && c.nr, c.room].filter(Boolean).join(' '))}</td><td>${esc(c.prop)}</td><td>${esc(c.gbo)}</td></tr>`).join('')}</table><div class="acts"><button type="button" data-cfcsv="1">Lijst voor de modelleur (CSV)</button></div></details>` : '')
    + bnrBronHtml()
    + (G.mee && G.mee.length ? `<p class="has">Deze opties waren vastgelegd in zo'n ruimte en zijn omgezet naar de juiste woning: ${G.mee.map(esc).join(', ')}.</p>` : '');
}
function renderStatus() {
  const st = G.storeys.find((x) => x.key === UI.storey); const n = UI.bnr ? P.options.filter((o) => o.bnr === UI.bnr).length : P.options.length;
  $('#snote').textContent = [UI.bnr ? 'bnr ' + UI.bnr + (G.huis[UI.bnr] ? ' · ' + G.huis[UI.bnr] : '') : '', st ? st.name : '', isExample() ? 'voorbeeldset' : (P.lijst && P.lijst.naam) || ''].filter(Boolean).join(' · ');
  $('#tabcnt').textContent = n ? String(n) : '';
}
// de bouwlagen waarop een woning ruimtes heeft
const bnrLagen = (b) => (b ? G.storeys.filter((s) => G.by[s.key].spaces.some((q) => q.bnr === b)) : []);
function renderSide() {
  renderStatus();
  // bij een woning met meer bouwlagen staan die bovenaan
  const laagO = (l) => l.map((s) => `<option value="${s.key}" ${s.key === UI.storey ? 'selected' : ''}>${esc(s.name)}</option>`).join(''), eigen = bnrLagen(UI.bnr);
  $('#storey').innerHTML = eigen.length > 1 ? `<optgroup label="Woning ${esc(UI.bnr)}">${laagO(eigen)}</optgroup><optgroup label="Andere bouwlagen">${laagO(G.storeys.filter((s) => !eigen.includes(s)))}</optgroup>` : laagO(G.storeys);
  $('#bnr').innerHTML = '<option value="">Alle woningen</option>' + G.bnrs.map((b) => { const n = P.options.filter((o) => o.bnr === b).length; return `<option value="${esc(b)}" ${b === UI.bnr ? 'selected' : ''}>${esc(b)}${G.huis[b] ? ' · ' + esc(G.huis[b]) : ''}${n ? ' (' + n + ')' : ''}</option>`; }).join('');
  const wallsE = CAT.filter((e) => e.role === 'wand' && e.eigen); const walls = CAT.filter((e) => e.role === 'wand' && !e.eigen);
  const pmat = WANDMAT[P.wandMat || 'metalstud-100'][1];
  $('#palette-b').innerHTML = wallsE.map((e) => `<button class="pal" data-wallck="${esc(e.key)}" title="${esc(e.desc)}"><svg viewBox="0 0 32 26"><rect x="2" y="9" width="28" height="8" fill="url(#pat-${WANDMAT[e.mat] ? WANDMAT[e.mat][1] : pmat}-ui)" stroke="currentColor" stroke-width="1.2"/></svg><span>${e.code ? `<b>${esc(e.code)}</b> ` : ''}${esc(e.desc)}</span><em>${e.price ? eur(e.price) : 'n.t.b.'}</em></button>`).join('') + (walls.length ? `<button class="pal" data-wall="1" title="Extra wand tekenen"><svg viewBox="0 0 32 26"><rect x="2" y="9" width="28" height="8" fill="url(#pat-${pmat}-ui)" stroke="currentColor" stroke-width="1.2"/></svg><span>${walls.some((e) => e.code) ? `<b>${esc(walls.map((e) => e.code).filter(Boolean).join(' / '))}</b>` : ''}Extra wand tekenen</span><em>${walls.some((e) => e.price) ? '' : isExample() ? '' : 'n.t.b.'}</em></button>
  <label>Materiaal nieuwe wand<select data-set="wandMat">${Object.entries(WANDMAT).map(([k, v]) => `<option value="${k}" ${k === (P.wandMat || 'metalstud-100') ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>` : '<p class="muted">De optielijst heeft geen optie voor een extra wand.</p>')
  + `<label class="ck"><input type="checkbox" data-set-ck="mat" ${P.mat ? 'checked' : ''}> Bestaande wanden per materiaal tonen</label>`
  + `<label class="ck"><input type="checkbox" data-set-ck="maat" ${maatOn() ? 'checked' : ''}> Maatvoering bij opties tonen</label>`
  + `<label class="ck"><input type="checkbox" data-set-ck="showLp" ${P.showLp !== false ? 'checked' : ''}> Lichtpunten (wand en plafond) tonen</label>`
  + `<label class="ck"><input type="checkbox" data-set-ck="showCode" ${P.showCode !== false ? 'checked' : ''}> Schakelletters tonen</label>`
  + `<label class="ck"><input type="checkbox" data-set-ck="showMisc" ${P.showMisc !== false ? 'checked' : ''}> Thermostaat, CO2, ventilatie, videofoon, bel, data tonen</label>`
  + `<label class="ck"><input type="checkbox" data-set-ck="showRm" ${P.showRm !== false ? 'checked' : ''}> Rookmelders tonen</label>`
  + `<label class="ck"><input type="checkbox" data-set-ck="showMv" ${P.showMv !== false ? 'checked' : ''}> MV-ventielen tonen (toevoer en afvoer)</label>`;
  const groups = CAT.filter((e) => e.role === 'groep');
  if (groups.length) $('#palette-b').innerHTML = groups.map((g) => `<button class="pal" data-group="${esc(g.key)}" title="${esc(g.desc)}"><svg viewBox="0 0 32 26"><rect x="3" y="7" width="26" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><span>${g.code ? `<b>${esc(g.code)}</b>` : ''}${esc(g.desc)}</span><em>${g.price ? eur(g.price) : isExample() ? '' : 'n.t.b.'}</em></button>`).join('') + $('#palette-b').innerHTML;
  { const vl = CAT.filter((e) => e.role === 'vlak'); if (vl.length) $('#palette-b').insertAdjacentHTML('beforeend', vl.map((g) => `<button class="pal" data-vlak="${esc(g.key)}" title="${esc(g.desc)} — teken een vlak en verwijs naar de offerte"><svg viewBox="0 0 32 26"><path d="M4 20L8 5L26 8L28 21Z" fill="rgba(200,21,138,.15)" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/></svg><span>${g.code ? `<b>${esc(g.code)}</b>` : ''}${esc(g.desc)}</span><em>${g.price ? eur(g.price) : isExample() ? '' : 'n.t.b.'}</em></button>`).join('')); }
  const adds = CAT.filter((e) => e.role === 'add');
  $('#palette').innerHTML = adds.length ? adds.map((a) => { const sym = a.sym === 'DUBBEL' ? dubbel() : a.sym; return `<button class="pal" data-add="${esc(a.key)}" title="${esc(a.desc)}"><svg viewBox="-16 -22 32 26"><use href="#s-${sym}"/></svg><span>${a.code ? `<b>${esc(a.code)}</b>` : ''}${esc(a.desc)}</span><em>${a.price ? eur(a.price) : isExample() ? '' : 'n.t.b.'}</em></button>`; }).join('') : '<p class="muted">Geen nieuwe elektrapunten in de optielijst.</p>';
  { const rs = CAT.filter((e) => e.role === 'raam'); if (rs.length) $('#palette').insertAdjacentHTML('beforeend', rs.map((a) => `<button class="pal" data-raam="${esc(a.key)}" title="${esc(a.desc)} — plaats het raam en kies per vak een component"><svg viewBox="-20 -22 40 26"><use href="#s-raam-3"/></svg><span>${a.code ? `<b>${esc(a.code)}</b>` : ''}${esc(a.desc)}</span><em>${a.price ? eur(a.price) : isExample() ? '' : 'n.t.b.'}</em></button>`).join('')); }
  $('#palette').insertAdjacentHTML('beforeend', '<button class="pal palnew" data-newopt="1" title="Een optie aanmaken die niet in de optielijst staat"><svg viewBox="0 0 32 26"><path d="M16 6v14M9 13h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><span>Nieuwe optie</span><em></em></button>');
  renderLijst(); renderRooms(); renderStart();
  renderList(); renderSel();
}
// eigenschappen van het gekozen element, rechtstreeks uit het IFC-bestand; pas gelezen als het blok open staat
function eigElement() { const s = UI.sel; if (!s) return null; const f = (src, id) => (src && id != null ? { src, id } : null);
  if (s.w) return f(s.w.src, s.w.id); if (s.g) return f(s.g.src, s.g.id); if (s.d) { const d = doorByKey(UI.storey, s.d); return d && f(d.src, d.id); }
  const it = s.u ? G.items.get(s.u) : s.o ? (() => { const o = optById(s.o); return o && o.ref ? G.items.get(o.ref) : null; })() : null; return it ? { ...f(it.model, it.id), delen: it.delen } : null; }
// typenaam van een onderdeel ('Familie:Type:ID' → 'Type')
const deelNaam = (d) => String(d.name || NAMES[d.kind] || '').replace(/:\d+$/, '').split(':').pop();
const eigWaarde = (v) => (v === true ? 'Ja' : v === false ? 'Nee' : typeof v === 'number' ? (Math.round(v * 1000) / 1000).toLocaleString('nl-NL', { useGrouping: false }) : String(v));
async function eigVul(d) {
  const { src, id } = d.dataset; const uit = d.querySelector('.eigb'); if (uit.dataset.klaar) return; uit.dataset.klaar = 1; const m = M.find((q) => q.name === src);
  if (!m || !m.file || !m.data || !m.data.off) { uit.innerHTML = '<p class="muted">De eigenschappen zijn niet beschikbaar.</p>'; return; }
  uit.innerHTML = '<p class="muted">Lezen…</p>';
  try { const e = await window.__ifcEig({ file: m.file, S: m.data.off.S, E: m.data.off.E, ps: m.data.ps, ty: m.data.ty }, +id); if (!e) throw new Error('leeg');
    const rij = (k, v) => (v === '' || v == null ? '' : `<tr><th>${esc(k)}</th><td>${esc(eigWaarde(v))}</td></tr>`);
    uit.innerHTML = `<table class="eigt">${rij('Klasse', e.klasse)}${rij('Naam', e.naam)}${rij('Type', e.type)}${rij('Tag', e.tag)}${rij('GlobalId', e.guid)}</table>`
      + e.sets.map((q) => `<details><summary>${esc(q.naam)}${q.type ? ' <span class="muted">(type)</span>' : ''}</summary><table class="eigt">${q.rows.map(([k, v]) => rij(k, v)).join('')}</table></details>`).join('');
  } catch { uit.innerHTML = '<p class="muted">Het bestand is niet meer te lezen (verplaatst of gewijzigd). Laad het model opnieuw.</p>'; }
}
document.addEventListener('toggle', (e) => { const d = e.target; if (!d.matches || !d.matches('details.eig')) return; if (!d.dataset.deel) UI.eigOpen = d.open; if (d.open) eigVul(d); }, true);
function renderSel() { selPaneel(); const x = eigElement(); if (!x) return; $('#selpanel').insertAdjacentHTML('beforeend', `<details class="eig" data-src="${esc(x.src)}" data-id="${x.id}" ${UI.eigOpen ? 'open' : ''}><summary>Eigenschappen uit het model</summary><div class="eigb"></div></details>${(x.delen || []).slice(1).map((d) => `<details class="eig" data-deel="1" data-src="${esc(x.src)}" data-id="${d.id}"><summary>Onderdeel: ${esc(deelNaam(d))}</summary><div class="eigb"></div></details>`).join('')}`); }
function selPaneel() {
  const el = $('#selpanel'); const s = UI.sel;
  if (!s) { el.innerHTML = `<p class="muted">${V3.on ? 'Klik op een elektrapunt, wand, deur, kozijn of ander element in 3D.' : 'Klik op een elektrapunt of optie in de tekening.'}</p>`; return; }
  if (s.g) { const g = s.g; const nm = String(g.naam || '').replace(/:\d+$/, ''); el.innerHTML = `<div class="selh"><div><b>${esc(g.soort)}</b><small>${esc(nm)}${g.z1 > g.z0 ? ` · onderkant ${mm(g.z0)} · bovenkant ${mm(g.z1)} mm t.o.v. vloer` : ''}</small></div></div>${srcLine(g.src)}`; return; }
  if (s.w) {
    const w = s.w; const wax = wallAxis(w); const wL = Math.round(wax.t1 - wax.t0); const wc = s.p ? onAxis(wax, s.p[0], s.p[1]) : [wax.c[0], wax.c[1]]; const [th1, th2] = fullThick(UI.storey, wc[0], wc[1], wax.n); const wT = Math.round(th2 - th1 - 6);
    const nm = naamKort(w.name);
    el.innerHTML = `<div class="selh"><svg viewBox="0 0 30 18"><rect x="1" y="3" width="28" height="12" fill="url(#pat-${w.mat}-ui)" stroke="#59616a"/></svg><div><b>${esc(nm)}</b><small>${esc((MATCLS.find((m) => m[0] === w.mat) || [])[1] || '')}${w.lbg ? ' · waarschijnlijk dragend' : w.lb ? ' · dragend' : ''}${w.ext ? ' · gevel' : ''}${w.fire ? ' · brandwerend ' + esc(w.fire) : ''} · lengte ${wL} mm · dikte ${wT} mm${w.z1 > w.z0 ? ' · hoogte ' + mm(w.z1 - w.z0) + ' mm' : ''}</small></div></div>
    ${srcLine(w.src)}<div class="acts">${(() => { const pp = s.p || [(w.bb[0] + w.bb[2]) / 2, (w.bb[1] + w.bb[3]) / 2]; const a = wallFace(w, pp, 0), b = wallFace(w, pp, 1); const lb = (f) => f ? ' · ' + esc(f.room || 'zonder ruimte') + (f.bnr ? ' (' + esc(f.bnr) + ')' : '') : '';
      return `<button data-uitslag="w" data-side="0">Wanduitslag${lb(a)}</button>${b ? `<button data-uitslag="w" data-side="1">Andere zijde${lb(b)}</button>` : ''}`; })()}</div>
    ${C('wandweg') ? `<div class="acts">${CAT.filter((q) => q.role === 'wandweg').map((q) => { const hz = q.zb != null || q.zt != null ? ` (${mm(q.zb || 0)}–${q.zt != null ? mm(q.zt) : 'plafond'})` : ''; return `<button data-cut="part" data-ck="${esc(q.key)}">${esc(lbl(q))}${q.eigen || hz ? esc(q.desc) + hz : 'Wand deels verwijderen'}</button>`; }).join('')}<button data-cut="whole">Hele wand verwijderen</button></div>${w.lb ? `<p class="muted"><b class="danger">${w.lbg ? 'Waarschijnlijk dragend' : 'Dragende wand'}</b>: verwijderen alleen na akkoord constructeur.${w.lbg ? ' In het model staat niet of deze wand dragend is.' : ''}</p>` : ''}` : '<p class="muted">De optielijst heeft geen optie voor het verwijderen van een wand.</p>'}`; return;
  }
  if (s.d) { const d = doorByKey(UI.storey, s.d); el.innerHTML = d ? doorForm(d, null) : ''; return; }
  if (s.o) {
    const o = P.options.find((q) => q.id === s.o); if (!o) { el.innerHTML = ''; return; }
    if (o.kind === 'door') { el.innerHTML = doorForm(doorByKey(o.st, o.ref), o); return; }
    if (o.kind === 'vlak') { el.innerHTML = vlakForm(o); return; }
    if (o.kind === 'doorrm') { el.innerHTML = doorRmForm(o); return; }
    if (o.kind === 'raam') { el.innerHTML = raamForm(o); return; }
    if (o.inRaam && optById(o.parent)) { el.innerHTML = raamForm(optById(o.parent)); return; }
    if (o.kind === 'doorfill') { const mo = optById(o.parent); if (mo) { el.innerHTML = doorRmForm(mo); return; } }
    if (o.kind === 'achterhout') { el.innerHTML = `<div class="selh"><svg viewBox="0 0 30 18" class="r"><rect x="3" y="4" width="24" height="10" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><div><b>${esc(lbl({ code: optCode(o) }))}${esc(optDesc(o))}</b><small>bnr ${esc(o.bnr)} · ${esc(o.room || '')} · ${o.w}×${o.h} mm op ${o.z} mm</small></div></div><div class="acts"><button data-ahopen="${o.id}">Open wanduitslag</button><button class="danger" data-oact="del" data-id="${o.id}">Verwijderen</button></div>${famHtml(o)}`; return; }
    el.innerHTML = o.kind === 'wall' ? wallForm(o) : o.kind === 'demo' ? demoForm(o) : o.kind === 'group' ? groupForm(o) : optForm(o); return;
  }
  const it = G.items.get(s.u); if (!it) { el.innerHTML = ''; return; }
  const ex = optsFor(it.uid)[0];
  const acts = [];
  const A = (role, act, txt) => { const e = C(role); if (e) acts.push([act, lbl(e) + txt]); };
  { const mv = moveEntryFor(it); if (mv && (it.wcd || it.sw || it.lp || it.kind === 'rm' || it.misc)) { UI.moveCk = mv.key; acts.push(['move', lbl(mv) + 'Verplaatsen']); if (it.wcd || it.sw) acts.push(['height', lbl(mv) + 'Alleen hoogte wijzigen']); } }
  if (it.kind === 'wcd-1') A('dubbel', 'dubbel', 'Enkel → dubbel');
  if (/^wcd-2(v|x)?$/.test(it.kind)) A('bij3', 'bij3', 'Enkele erbij (3-voudig raam)');
  if (it.kind === 'wcd-mk') A('vier', 'vier', '→ 4-voudig');
  if (it.sw) A('bijsch', 'bijsch', 'Wcd naast schakelaar');
  if (it.wcd) A('vervalt', 'vervalt', 'Vervalt');
  for (const e of CAT.filter((q) => q.role === 'bedraden' && (q.on && q.on.length ? wijzigOn(q, it) : (it.kind === 'data' || it.kind === 'll')) && (!q.room || new RegExp(q.room, 'i').test(it.room || '')))) acts.push(['bedraden:' + e.key, lbl(e) + e.desc + (e.price ? ' (' + eur(e.price) + ')' : '')]);
  if (it.kind === 'wtw') A('co2', 'co2', 'CO2-gestuurde bediening');
  if (it.wcd || it.sw || /^(data|cai|ll|th|wtw|co2)/.test(it.kind)) { const e = CAT.find((q) => q.role === 'raam'); if (e) acts.push(['raam', lbl(e) + 'In afdekraam zetten']); }
  for (const e of CAT.filter((q) => q.role === 'wijzig' && wijzigOn(q, it))) acts.push(['wijzig:' + e.key, lbl(e) + e.desc + (e.price ? ' (' + eur(e.price) + ')' : '')]);
  if (!acts.length) acts.push(['', 'Geen passende opties in de lijst']);
  el.innerHTML = `<div class="selh"><svg viewBox="-16 -22 32 26"><use href="#s-${it.kind}"/></svg><div><b>${esc(NAMES[it.kind] || it.kind)}</b><small>${esc(it.room || '')} · bnr ${esc(it.bnr || '?')}${it.code ? ' · schakelletter ' + esc(it.code) : ''} · h=${it.h} mm${it.bw ? ' · brandwerend' : ''}</small></div></div>${srcLine(it.model)}
  ${(it.wcd || it.sw) && !(ex && ex.kind === 'move') && doorHit({ st: it.st || UI.storey, x: it.x, y: it.y, dx: it.dx, dy: it.dy, h: it.h, sym: it.kind }) ? `<p class="danger"><b>Let op:</b> deze doos zit in het model (deels) in de deuropening of op de aansluiting kozijn/wand. Een inbouwdoos moet helemaal in de wand zitten.</p>` : ''}
  ${ex ? `<div class="has">${bijVan(it.uid).length ? 'Opties op dit punt:' : 'Vastgelegd:'}${[ex, ...bijVan(it.uid)].map((q) => `<div><b>${esc(optTag(q))}</b><span>${esc(optDesc(q))}</span> <button class="lnk" data-sel-o="${q.id}">bekijken</button> <button class="x" data-oact="del" data-id="${q.id}" aria-label="Optie verwijderen">×</button></div>`).join('')}</div>` : ''}
  ${it.wcd || it.sw ? `<div class="fields one"><label>Hoogte (mm +vl)<input type="number" step="10" min="0" max="3000" value="${ex && ex.kind === 'move' && Math.hypot(ex.x - it.x, ex.y - it.y) < 5 ? ex.h : it.h}" data-ith="${esc(it.uid)}"></label></div>` : ''}
  <div class="acts">${acts.map(([a, l]) => `<button data-act="${a}" data-u="${esc(it.uid)}">${esc(l)}</button>`).join('')}</div>
  <small class="muted">${esc(it.name)}${it.delen ? `<br>In het model ${it.delen.length} losse elementen; in de app één punt, dus verplaatsen of laten vervallen geldt voor alle ${it.delen.length}.` : ''}</small>`;
}
// vrije hoogte van de ruimte (vloer tot plafond), anders 2600 mm
function roomH(sp) { const h = sp && sp.z1 != null && sp.z0 != null ? Math.round((sp.z1 - sp.z0) / 10) * 10 : 0; return h > 1800 && h < 6000 ? h : 2600; }
function wallForm(o) {
  const L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); const we = wandVan(o);
  return `<div class="selh"><svg viewBox="0 0 30 18" class="r"><rect x="1" y="3" width="28" height="12" fill="url(#pat-${WANDMAT[o.mat] ? WANDMAT[o.mat][1] : 'overig'}-ui)" stroke="currentColor"/></svg><div><b>${esc(lbl(we))}${esc(we ? we.desc : 'Extra wand')}</b><small>bnr ${esc(o.bnr)} · ${esc(o.room || '')} · lengte ${mm(L)} mm · dikte ${o.t} mm</small></div></div>
  <div class="frm"><label class="wide">Materiaal<select data-of="mat" data-id="${o.id}">${Object.entries(WANDMAT).map(([k, v]) => `<option value="${k}" ${k === o.mat ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
  <label>Dikte (mm)<input type="number" step="5" min="50" max="300" value="${o.t}" data-of="t" data-id="${o.id}"></label>
  <label>Lengte (mm)<input type="number" step="10" min="200" value="${Math.round(L)}" data-of="len" data-id="${o.id}"></label>
  <label>Hoogte (mm)<input type="number" step="10" min="300" max="6000" value="${o.hw || 2600}" data-of="hw" data-id="${o.id}"></label>
  <label class="ck" style="align-self:end"><input type="checkbox" ${o.plaf !== false ? 'checked' : ''} data-of="plaf" data-id="${o.id}"> Tot plafond</label>
  <p class="muted wide" style="margin:0 0 8px">Oppervlak ${(L * (o.hw || 2600) / 1e6).toFixed(1).replace('.', ',')} m²${o.plaf === false ? ' · halfhoge wand' : ''}</p>
  <label class="wide">Opmerking<input type="text" value="${esc(o.note || '')}" data-of="note" data-id="${o.id}" maxlength="120"></label></div>
  <div class="acts"><button data-uitslag="o" data-side="1">Wanduitslag zijde A</button><button data-uitslag="o" data-side="-1">Wanduitslag zijde B</button></div>
  <p class="muted">Kans op scheurvorming is risico koper (basislijst). Elektra op deze wand: kies een optie en klik op de nieuwe wand.</p>
  ${famHtml(o)}
  <div class="acts"><button class="danger" data-oact="del" data-id="${o.id}">Wand verwijderen${kidsOf(o.id).length ? ' (met kind-opties)' : ''}</button></div>`;
}
function maatForm(o) {
  const free = isFree(o); const all = dimsFor({ ...o, dim: 'both' }); const g = (sd) => { const q = all.find((x) => x.side === sd); return q ? Math.round(q.d) : ''; };
  const sides = free ? [['x', 'Maat 1'], ['y', 'Maat 2']] : [['left', 'Links'], ['right', 'Rechts']];
  return `<div class="wide maatf"><label>Maatvoering${free ? ' (haaks op wanden)' : ' (hart doos tot wandhoek, gezien vanuit de kamer)'}<select data-of="dim" data-id="${o.id}">${(free ? [['both', 'Tonen'], ['none', 'Uit']] : [['both', 'Links en rechts'], ['left', 'Alleen links'], ['right', 'Alleen rechts'], ['none', 'Uit']]).map(([k2, v]) => `<option value="${k2}" ${(o.dim || 'both') === k2 ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  <div class="frm">${sides.map(([sd, nm]) => `<label>${nm} (mm)<input type="number" step="5" min="0" value="${g(sd)}" ${g(sd) === '' ? 'disabled placeholder="geen wand"' : ''} data-of="maat-${sd}" data-id="${o.id}"></label>`).join('')}</div>
  <small class="muted">Typ een maat om het punt langs de wand te verschuiven.</small></div>`;
}
function optForm(o) {
  const it = o.ref ? G.items.get(o.ref) : null;
  if (o.kind === 'bij') { const h = P.options.find((q) => q.ref === o.bijRef), oi = G.items.get(o.bijRef); return `<div class="selh"><svg viewBox="-16 -22 32 26" class="r"><use href="#s-${o.eigen || o.sym}"/></svg><div><b>${esc(lbl({ code: optCode(o) }))}${esc(optDesc(o))}</b><small>bnr ${esc(o.bnr)} · ${esc(o.room || '')}${oi ? ' · ' + esc(NAMES[oi.kind] || oi.kind) : ''}</small></div></div>
  ${h ? `<p class="muted">Op hetzelfde punt als optie ${esc(optLabel(h))}. <button class="lnk" data-sel-o="${h.id}">bekijken</button></p>` : ''}
  <div class="frm"><label class="wide">Opmerking<input type="text" value="${esc(o.note || '')}" data-of="note" data-id="${o.id}" maxlength="120"></label></div>
  <div class="acts"><button class="danger" data-oact="del" data-id="${o.id}">Optie verwijderen${kidsOf(o.id).length ? ' (met kind-opties)' : ''}</button></div>${famHtml(o)}`; }
  return `<div class="selh"><svg viewBox="-16 -22 32 26" class="r"><use href="#s-${o.sym}"/></svg><div><b>${esc(lbl({ code: optCode(o) }))}${esc(optDesc(o))}</b><small>bnr ${esc(o.bnr)} · ${esc(o.room || '')}${it ? ' · was ' + esc(NAMES[it.kind] || it.kind) : ''}</small></div></div>
  <div class="frm">
   ${o.kind !== 'remove' && o.sym !== 'vloerpot-1' && o.sym !== 'vloerpot-2' ? `<label>Hoogte (mm +vl)<input type="number" step="10" value="${o.h}" data-of="h" data-id="${o.id}"></label>` : ''}
   ${(() => { const e = entry(o.ck); const vs = e && e.ifc ? e.ifc.filter((k) => varBase(k) === varBase(o.sym)) : []; return (o.kind === 'add' || o.kind === 'change') && vs.length > 1 ? `<label>Uitvoering<select data-of="var" data-id="${o.id}">${vs.map((k) => `<option value="${k}" ${k === o.sym ? 'selected' : ''}>${esc(VAR_LAB[k] || NAMES[k] || k)}</option>`).join('')}</select></label>` : ''; })()}
   ${o.kind === 'add' || o.kind === 'move' ? `<label>T.b.v.<select data-of="tbv" data-id="${o.id}">${TBV.map((t) => `<option ${t === o.tbv ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}
   ${o.sw ? `<label>Hoogte schakelaar<input type="number" step="10" value="${o.sw.h}" data-of="swh" data-id="${o.id}"></label>` : ''}
   ${o.kind === 'add' || o.kind === 'move' ? maatForm(o) : ''}
   ${!bwAllowed(o) && !o.bw ? `<p class="muted" style="margin:6px 0">Brandwerende inbouwdoos niet mogelijk in deze wand (${esc(wallMat(bwWallOf(o)) || 'onbekend materiaal')}); alleen in metalstud of HSB.</p>` : `<label class="ck"><input type="checkbox" ${o.bw ? 'checked' : ''} data-of="bw" data-id="${o.id}"> Brandwerende inbouwdoos${C('bw') && C('bw').code ? ' (' + esc(C('bw').code) + ')' : ''}${o.bw && o.bwWhy ? `<small style="display:block">automatisch: ${esc(o.bwWhy)}</small>` : ''}${o.bw && !bwAllowed(o) ? `<small class="danger" style="display:block">Niet mogelijk in ${esc(wallMat(bwWallOf(o)) || 'deze wand')}: alleen in metalstud of HSB. Vink uit.</small>` : ''}</label>`}
   <label class="wide">Opmerking<input type="text" value="${esc(o.note || '')}" data-of="note" data-id="${o.id}" maxlength="120"></label>
  </div>
  <div class="acts">${o.kind === 'add' || o.kind === 'move' ? `<button data-oact="re" data-id="${o.id}">Opnieuw plaatsen</button>` : ''}<button class="danger" data-oact="del" data-id="${o.id}">Optie verwijderen${kidsOf(o.id).length ? ' (met kind-opties)' : ''}</button></div>
  ${famHtml(o)}`;
}
function treeOrder(os) {
  const ids = new Set(os.map((o) => o.id)); const out = [];
  const walk = (o, l) => { out.push([o, l]); for (const k of os.filter((q) => q.parent === o.id)) walk(k, l + 1); };
  for (const o of os) if (!o.parent || !ids.has(o.parent)) walk(o, 0);
  return out;
}
function renderList() {
  const el = $('#optlist');
  if (!UI.bnr) {
    const all = [...new Set([...G.bnrs, ...P.options.map((o) => o.bnr).filter(Boolean)])].sort((a, b) => (parseFloat(a) - parseFloat(b)) || a.localeCompare(b));
    const per = all.map((b) => [b, calc(b)]).filter(([, c]) => c.os.length);
    el.innerHTML = `<h3>Alle woningen</h3>${per.length && !M.some((m) => m.data) ? '<p class="has">Opties uit het opgeslagen project. Laad de IFC-modellen om ze in de tekening te zien.</p>' : ''}${per.length ? `<table class="ol"><thead><tr><th>Bnr</th><th>Opties</th><th class="n">Totaal</th></tr></thead><tbody>${per.map(([b, c]) => `<tr data-gobnr="${esc(b)}"><td>${esc(b)}${G.huis[b] ? ' <small>' + esc(G.huis[b]) + '</small>' : ''}</td><td>${c.os.length}</td><td class="n">${eur(c.total)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nog geen opties vastgelegd. Kies een bouwnummer om te beginnen.</p>'}`;
    return;
  }
  const c = calc(UI.bnr);
  el.innerHTML = `<h3>Bouwnummer ${esc(UI.bnr)}${G.huis[UI.bnr] ? ' <small>huisnr ' + esc(G.huis[UI.bnr]) + '</small>' : ''}</h3>
  <table class="ol"><thead><tr><th>Optie</th><th>Omschrijving</th><th class="n">#</th><th class="n">Bedrag</th></tr></thead><tbody>
  ${c.lines.map((l) => `<tr><td class="code">${esc(l.code)}</td><td>${esc(l.desc)}${l.note ? `<small>${esc(l.note)}</small>` : ''}</td><td class="n">${l.n}</td><td class="n${l.p ? '' : ' ntb'}">${l.p ? eur(l.n * l.p) : isExample() ? '–' : 'n.t.b.'}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nog geen opties.</td></tr>'}
  </tbody><tfoot><tr><td colspan="3">Totaal${isExample() ? '' : ' (volgens optielijst)'}</td><td class="n">${eur(c.total)}</td></tr></tfoot></table>
  ${c.warn.length ? `<ul class="warn">${c.warn.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
  ${c.sets.length ? `<h4>Samengestelde opties</h4>${c.sets.map((st) => `<table class="ol set"><tbody>${st.parts.map((q, i) => `<tr class="${i ? 'kid' : 'mom'}"><td class="code">${esc(optTag(q))}</td><td>${i ? '↳ ' : ''}${esc(optDesc(q))}${q.room ? `<small>${esc(q.room)}</small>` : ''}</td><td class="n${c.incl.has(q.id) || optPrice(q) ? '' : ' ntb'}">${c.incl.has(q.id) ? '<small>inbegrepen</small>' : optPrice(q) ? eur(optPrice(q)) : isExample() ? '–' : 'n.t.b.'}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">Subtotaal${st.ntb && !isExample() ? ' (excl. n.t.b.)' : ''}</td><td class="n">${eur(st.sum)}</td></tr></tfoot></table>`).join('')}` : ''}
  <h4>Vastgelegde punten</h4>
  <ul class="pts">${treeOrder(c.os).map(([o, lvl]) => `<li class="${UI.sel && UI.sel.o === o.id ? 'on' : ''}${lvl ? ' kid' : ''}" style="${lvl ? `padding-left:${lvl * 18}px` : ''}">${lvl ? '<span class="tw">↳</span>' : ''}<button class="lnk" data-sel-o="${o.id}"><b>${esc(optTag(o))}</b> ${esc(o.room || '')} ${o.kind === 'move' || o.kind === 'add' ? 'h=' + o.h : ''}${o.kind === 'wall' ? mm(Math.hypot(o.x2 - o.x1, o.y2 - o.y1)) + ' × ' + mm(o.hw || 2600) + ' mm' : ''}${o.kind === 'demo' ? mm(Math.hypot(o.x2 - o.x1, o.y2 - o.y1)) + ' mm weg' : ''}${maatOn() && dimsFor(o).length ? ' · ' + dimsFor(o).map((q) => Math.round(q.d)).join(' / ') : ''} ${o.tbv ? esc(o.tbv) : ''}</button><button class="x" data-oact="del" data-id="${o.id}" aria-label="Verwijderen">×</button></li>`).join('')}</ul>`;
}

/* ---------- gebeurtenissen ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest('button,[data-gobnr]'); if (!t) return;
  if (t.dataset.newopt) { eigenOptie(null, t.dataset.newopt !== '1' ? t.dataset.newopt : null); return; }
  if (t.dataset.doorrm) { setDoorRm(UI.storey, t.dataset.doorrm, t.dataset.ck); return; }
  if (t.dataset.doorfill) { toggleDoorFill(t.dataset.doorfill, t.dataset.ck); return; }
  if (t.dataset.eigenEdit) { eigenOptie(t.dataset.eigenEdit); return; }
  if (t.dataset.eigenDel) { eigenWeg(t.dataset.eigenDel); return; }
  if (t.dataset.vlakre) { const o = optById(t.dataset.vlakre); const def = o && entry(o.ck); if (o && def) { P.options = P.options.filter((q) => q !== o); startMode({ type: 'vlak', def, pts: [], marks: [], hint: 'Teken het vlak opnieuw (Enter = sluiten)' }); } return; }
  if (t.dataset.vlak) { const def = entry(t.dataset.vlak); if (!def) return; startMode({ type: 'vlak', def, pts: [], marks: [], hint: `${lbl(def)}${def.desc}: klik de hoekpunten van het vlak (Enter of klik op het eerste punt = sluiten, Backspace = punt terug, Esc = stoppen)` }); return; }
  if (t.dataset.gmv) { const g = optById(t.dataset.gmv); if (g) { startKids(g.id); itemAction(t.dataset.u, 'move'); } return; }
  if (t.dataset.grm) { const g = optById(t.dataset.grm); if (g) { UI.childOf = g.id; const it = G.items.get(t.dataset.u); itemAction(t.dataset.u, 'vervalt'); if (it && !P.options.some((q) => q.ref === it.uid)) { pushUndo(); P.options.push({ id: newId(), parent: g.id, ref: it.uid, bnr: g.bnr, st: it.st, room: it.room, x: it.x, y: it.y, dx: it.dx, dy: it.dy, h: it.h, ...snapRole('vervalt'), kind: 'remove', sym: it.kind, d: today() }); save(); } stopKids(); select({ o: g.id }); } return; }
  if (t.dataset.gdoor || t.dataset.gdicht) { const g = optById(t.dataset.gdoor || t.dataset.gdicht); const w = CAT.find((q) => q.role === 'deurweg'); if (g && w) { UI.childOf = g.id; setDoorRm(g.st, t.dataset.key, w.key); const rm = doorRm(g.st, t.dataset.key); stopKids(); select({ o: g.id }); } return; }
  if (t.dataset.raam) { const def = entry(t.dataset.raam); if (def) startMode({ type: 'add', def, sym: 'raam-2', raam: true, hint: `${lbl(def)}${def.desc}: klik op een wand (Esc = stoppen)` }); return; }
  if (t.dataset.rgrow) { const r = optById(t.dataset.rgrow); if (r && (r.n || 2) < 5) { pushUndo(); r.n = (r.n || 2) + 1; save(); renderSel(); } return; }
  if (t.dataset.rkid) { const c = optById(t.dataset.rkid); if (c) { pushUndo(); P.options = P.options.filter((q) => q.id !== c.id); save(); select({ o: c.parent }); } return; }
  if (t.dataset.oact === 'rre') { const r = optById(t.dataset.id); const def = r && (entry(r.ck) || { key: r.ck, code: r.code, desc: r.desc }); if (r) startMode({ type: 'add', def, sym: r.sym, raam: true, reId: r.id, hint: 'Klik op de wand voor de nieuwe plek van het raam; de componenten gaan mee (Esc = annuleren)' }); return; }
  if (t.dataset.oact === 'rdel') { raamDel(t.dataset.id); return; }
  if (t.dataset.add) { const def = entry(t.dataset.add); if (!def) return; const sym = def.sym === 'DUBBEL' ? dubbel() : def.sym; startMode({ type: 'add', def, sym, hint: def.free ? `${lbl(def)}${def.desc}: klik in de woning (Esc = stoppen)` : `${lbl(def)}${def.desc}: klik op een wand (Esc = stoppen)` }); }
  if (t.dataset.act) itemAction(t.dataset.u, t.dataset.act);
  if (t.id === 'lijst-tpl') download('optielijst_sjabloon.csv', lijstSjabloon());
  if (t.id === 'lijst-del') { P.lijst = null; buildCat(); persist(); renderSide(); renderItems(); toast('Optielijst verwijderd; voorbeeldset actief'); }
  if (t.dataset.wallck) { const def = entry(t.dataset.wallck); if (def) startMode({ type: 'wall', def, hint: `${lbl(def)}${def.desc}: klik het beginpunt van de wand (klikt vast op wanden en hoeken)` }); }
  if (t.dataset.wall) startMode({ type: 'wall', hint: 'Klik het beginpunt van de wand (klikt vast op wanden en hoeken)' });
  if (t.dataset.selO) { const o = P.options.find((q) => q.id === t.dataset.selO); if (o) { if (o.st !== UI.storey) { UI.storey = o.st; renderSide(); renderPlan(); } select({ o: o.id }); } }
  if (t.dataset.oact === 'del') delOpt(t.dataset.id);
  if (t.dataset.tabb) setTab(t.dataset.tabb);
  if (t.dataset.uitslag === 'w' && UI.sel && UI.sel.w) { const p = UI.sel.p || [(UI.sel.w.bb[0] + UI.sel.w.bb[2]) / 2, (UI.sel.w.bb[1] + UI.sel.w.bb[3]) / 2]; openUitslag(wallFace(UI.sel.w, p, +t.dataset.side || 0) || faceAt(UI.storey, p[0], p[1])); }
  if (t.dataset.uitslag === 'o' && UI.sel && UI.sel.o) { const o = optById(UI.sel.o); if (o) { const L = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 1, nx = -(o.y2 - o.y1) / L * +t.dataset.side, ny = (o.x2 - o.x1) / L * +t.dataset.side; openUitslag(faceAt(o.st, (o.x1 + o.x2) / 2 + nx * (o.t / 2 + 60), (o.y1 + o.y2) / 2 + ny * (o.t / 2 + 60))); } }
  if (t.id === 'uDraw' && US) { US.draw = !US.draw; renderUitslag(); }
  if (t.id === 'uAdd' && US) { if (!C('achterhout')) { toast('De optielijst heeft geen optie voor achterhout.'); return; } const L = Math.hypot(US.face.bx - US.face.ax, US.face.by - US.face.ay); addAchterhout(Math.max(0, L / 2 - 300), 1200, 600, 400); }
  if (t.id === 'uExp') exportUitslag();
  if (t.dataset.ahopen) { const o = optById(t.dataset.ahopen); if (o) { const f = o.face; const mx = (f.ax + f.bx) / 2 + f.nx * 100, my = (f.ay + f.by) / 2 + f.ny * 100; const fc = faceAt(o.st, mx, my) || { ...f, st: o.st, H: 2600, mat: o.mat, room: o.room, bnr: o.bnr }; openUitslag(fc); US.sel = o.id; renderUitslag(); } }
  if (t.id === 'uClose') { if (UPOP && !UPOP.closed) UPOP.close(); $('#uitslag').hidden = true; US = null; }
  if (t.id === 'uPop') popUitslag();
  if (t.dataset.ahdel) { delOpt(t.dataset.ahdel); renderUitslag(); renderPlan(); }
  if (t.dataset.rooms) startRooms();
  if (t.id === 'rb-stop') endMode();
  if (t.id === 'rb-draw' && UI.mode && UI.mode.type === 'room') { UI.mode.draw = !UI.mode.draw; UI.mode.pts = []; UI.mode.marks = []; t.setAttribute('aria-pressed', UI.mode.draw ? 'true' : 'false'); roomBalk(); renderItems(); }
  if (t.dataset.nummers) { nummerDialoog(); return; }
  if (t.dataset.puntcsv) { csvUit('_punten_bouwnummer.csv', [['Verdieping', 'Ruimte', 'Element', 'Bouwnummer in model', 'Bouwnummer moet zijn', 'Model', 'GlobalId'], ...puntFout()]); return; }
  if (t.dataset.bnrcsv) { csvUit('_ruimtes_bouwnummer.csv', [['Verdieping', 'Ruimtenummer', 'Ruimte', 'Bouwnummer in model', 'Bouwnummer moet zijn', 'Bepaald via', 'GlobalId'], ...bnrLijst()]); return; }
  if (t.dataset.start) { startDialoog(); return; }
  if (t.dataset.cfcsv) { csvUit('_ruimtes_bouwnummer.csv', [['Verdieping', 'Ruimtenummer', 'Ruimte', 'Bouwnummer in model', 'Bouwnummer moet zijn', 'Bepaald via', 'GlobalId'], ...G.conflicts.map((c) => [c.st, c.nr, c.room, c.prop, c.gbo, c.bron, c.guid])]); return; }
  if (t.dataset.delroom) { P.rooms = (P.rooms || []).filter((r) => r.id !== t.dataset.delroom); persist(); applyRooms(true); renderSide(); renderPlan(); }
  if (t.dataset.delnr) { for (const [g, q] of Object.entries(P.ruimteNr || {})) if (q.b === t.dataset.delnr) delete P.ruimteNr[g]; persist(); applyRooms(true); renderSide(); renderPlan(); }
  if (t.dataset.delrooms) { dialog('Aanwijzingen wissen', '<p>Alle bouwnummers en ruimtes die je in de app hebt aangewezen, worden gewist. Het model blijft zoals het is.</p>', [{ label: 'Wissen', cls: 'primary' }, { label: 'Annuleren' }]).then((r) => { if (r.i === 0) { P.rooms = []; P.ruimteNr = {}; persist(); applyRooms(true); renderSide(); renderPlan(); } }); }
  if (t.id === 'helpBtn') { $('#help').hidden = false; const hb = $('#help .helpbox'); hb.scrollTop = 0; $('#help').querySelector('button').focus({ preventScroll: true }); hb.scrollTop = 0; }
  if (t.dataset.close) $('#' + t.dataset.close).hidden = true;
  if (t.closest('.menu') && t.tagName === 'BUTTON') closeMenus();
  if (t.dataset.group) { const def = entry(t.dataset.group); if (def) startMode({ type: 'group', def, hint: `${lbl(def)}${def.desc}: klik in de kamer (daarna onderdelen kiezen)` }); }
  if (t.dataset.mkgroup) { const sel = $('#mkg-' + t.dataset.mkgroup); const def = sel && entry(sel.value); const k = optById(t.dataset.mkgroup); if (def && k) { const [ax, ay] = anchor(k); const o = makeGroup(def, ax + (k.nx || 0) * -600, ay + (k.ny || 0) * -600, k.id); if (o) select({ o: o.id }); } }
  if (t.dataset.cut && UI.sel && UI.sel.w) startCut(UI.sel.w, t.dataset.cut === 'whole', t.dataset.ck);
  if (t.dataset.kids) { if (UI.childOf === t.dataset.kids) stopKids(); else startKids(t.dataset.kids); renderSel(); }
  if (t.id === 'kidstop') { stopKids(); renderSel(); }
  if (t.dataset.unlink) { const o = optById(t.dataset.unlink); if (o) { pushUndo(); o.parent = null; save(); } }
  if (t.dataset.oact === 're') { const o = P.options.find((q) => q.id === t.dataset.id); if (!o) return; if (o.kind === 'move') { P.options = P.options.filter((q) => q.id !== o.id); startMode({ type: 'move', uid: o.ref, sym: o.sym, hint: 'Klik op de wand voor de nieuwe positie' }); } else { pushUndo(); P.options = P.options.filter((q) => q.id !== o.id); const def = entry(o.ck) || { key: o.ck, code: o.code, desc: o.desc, h: o.hStd, ag: o.ag, sym: o.sym }; startMode({ type: 'add', def, sym: o.sym, hint: `${lbl(def)}${def.desc || ''}: klik op een wand` }); } save(); }
  if (t.dataset.gobnr) { setBnr(t.dataset.gobnr); }
  if (t.dataset.mdel) { const i = M.findIndex((m) => m.id === +t.dataset.mdel); if (i >= 0) M.splice(i, 1); rebuild(); renderModels(); }
  if (t.dataset.ulshow) { const c = P.underlays[t.dataset.ulshow]; c.show = !c.show; persist(); renderPlan(); renderUL(); }
  if (t.dataset.ulbind) { const c = P.underlays[t.dataset.ulbind]; c.pb = c.pb || {}; c.pb[UI.bnr] = c.page || 1; c.linked = true; ulKeep(c); persist(); renderUL(); toast(`Pagina ${c.page || 1} gekoppeld aan bnr ${UI.bnr}`); return; }
  if (t.dataset.ulunbind) { const c = P.underlays[t.dataset.ulunbind]; c.pb = {}; c.linked = false; persist(); renderUL(); toast('Koppelingen gewist'); return; }
  if (t.dataset.ulscan) { const n = t.dataset.ulscan; toast('Bouwnummers zoeken…'); ulLinkAuto(n).then((k) => { renderUL(); toast(k ? `${k} bouwnummer(s) gevonden en gekoppeld` : 'Geen (nieuwe) bouwnummers gevonden in de PDF-tekst. Koppel de pagina met de hand.'); if (k) ulForBnr(); }); return; }
  if (t.dataset.ulpin) { const n = t.dataset.ulpin; setPin([n], !P.underlays[n].pin); return; }
  if ((t.dataset.ulalign && ulLocked(t.dataset.ulalign)) || (t.dataset.ulzero && ulLocked(t.dataset.ulzero))) return;
  if (t.dataset.ulalign) { alignUL(t.dataset.ulalign); persist(); renderPlan(); renderUL(); }
  if (t.dataset.ulzero) { const c = P.underlays[t.dataset.ulzero]; const u = UL[t.dataset.ulzero]; c.s = INS[u.ins] ?? 1; c.dx = 0; c.dy = 0; c.rot = 0; persist(); renderPlan(); renderUL(); }
  if (t.dataset.ul2p) startAlign(t.dataset.ul2p);
  if (t.dataset.ulauto) { if (ulLocked(t.dataset.ulauto)) return; if (P.underlays[t.dataset.ulauto].st !== UI.storey) P.underlays[t.dataset.ulauto].st = UI.storey; autoAlign(t.dataset.ulauto); }
  if (t.dataset.uldel) { delete UL[t.dataset.uldel]; delete P.underlays[t.dataset.uldel]; persist(); renderPlan(); renderUL(); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.mshow) { const m = M.find((q) => q.id === +t.dataset.mshow); m.show = t.checked; rebuild(); }
  if (t.dataset.mitems) { const m = M.find((q) => q.id === +t.dataset.mitems); m.items = t.checked; m.hand = true; rebuild(); }
  if (t.dataset.adopt) { const k = optById(t.value); if (k) { pushUndo(); k.parent = t.dataset.adopt; save(); select({ o: t.dataset.adopt }); } return; }
  if (t.dataset.of) {
    const o = P.options.find((q) => q.id === t.dataset.id); if (!o) return; pushUndo();
    if (t.dataset.of === 'h') { const nh = Math.round(+t.value || 0); if (o.x != null && o.kind !== 'raam' && b2bBlock({ st: o.st, x: o.x, y: o.y, dx: o.dx, dy: o.dy, h: nh, sym: o.sym }, new Set([o.id, o.ref].filter(Boolean)))) { t.value = o.h; return; } o.h = nh; }
    if (t.dataset.of === 'swh' && o.sw) { const nh = Math.round(+t.value || 0); if (b2bBlock({ st: o.st, x: o.sw.x, y: o.sw.y, dx: o.sw.dx, dy: o.sw.dy, h: nh, sym: 'sch-1' }, new Set([o.id + '|sw']))) { t.value = o.sw.h; return; } o.sw.h = nh; }
    if (t.dataset.of === 'tbv') o.tbv = t.value;
    if (t.dataset.of === 'zb' || t.dataset.of === 'zt') { const vv = num(t.value); const k = t.dataset.of, oud = o[k]; if (vv == null || vv <= 0) delete o[k]; else o[k] = Math.round(vv); if (o.zb != null && o.zt != null && o.zt <= o.zb) { toast('Bovenkant moet hoger zijn dan onderkant.'); if (oud == null) delete o[k]; else o[k] = oud; } save(); renderSel(); renderPlan(); return; }
    if (t.dataset.of === 'raam') { o.raam = t.value || undefined; renderItems(); }
    if (t.dataset.of === 'rn') { o.n = Math.max(1, Math.min(5, +t.value || 2)); save(); renderSel(); }
    if (t.dataset.of === 'rdir') { o.dir = t.value === 'v' ? 'v' : 'h'; save(); renderSel(); }
    if (t.dataset.of === 'var' && (SYMDATA.keys || []).includes(t.value)) { o.sym = t.value; if (o.eigen) o.eigen = t.value; renderSel(); }
    if (t.dataset.of === 'bw') { o.bw = t.checked; o.bwWhy = t.checked ? 'handmatig' : ''; renderSel(); }
    if (t.dataset.of === 'note') o.note = t.value;
    if (t.dataset.of === 'offerte') { o.offerte = t.value.trim(); renderItems(); }
    if (t.dataset.of === 'newRoom') { const nw = t.value.trim(); const names = o.rooms || String(o.room || '').split(' / '); const old = o.newRoom;
      // opties in de samengevoegde ruimte krijgen de nieuwe naam (en terug als de naam leeg wordt)
      for (const q of P.options) { if (q === o || q.st !== o.st || q.bnr !== o.bnr) continue; if (nw && (names.includes(q.room) || (old && q.room === old))) { q.roomOrg ||= q.room; q.room = nw; } else if (!nw && old && q.room === old) { q.room = q.roomOrg || q.room; delete q.roomOrg; } }
      o.newRoom = nw || undefined; renderPlan(); }
    if (t.dataset.of === 'incl') { o.incl = t.checked; }
    if (t.dataset.of === 'dim') { o.dim = t.value; renderSel(); }
    if (/^maat-/.test(t.dataset.of)) { setDim(o, t.dataset.of.slice(5), Math.max(0, +t.value)); renderSel(); }
    if (t.dataset.of === 'dlen') { const L0 = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 1; const L = Math.max(100, +t.value || L0); o.x2 = Math.round(o.x1 + (o.x2 - o.x1) * L / L0); o.y2 = Math.round(o.y1 + (o.y2 - o.y1) * L / L0); renderSel(); }
    if (t.dataset.of === 'parent') { o.parent = t.value || null; if (o.parent) { const mo = optById(o.parent); if (mo) o.bnr = mo.bnr; } renderSel(); }
    if (t.dataset.of === 'mat') { o.mat = t.value; o.t = WANDMAT[t.value][2]; P.wandMat = t.value; renderSel(); }
    if (t.dataset.of === 'hw') { o.hw = Math.max(300, Math.round(+t.value || 2600)); const sp = spaceAt(o.st, (o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2); o.plaf = o.hw >= roomH(sp) - 10; renderSel(); }
    if (t.dataset.of === 'plaf') { const sp = spaceAt(o.st, (o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2); o.plaf = t.checked; o.hw = t.checked ? roomH(sp) : Math.min(o.hw || 2600, 1200); renderSel(); }
    if (t.dataset.of === 't') o.t = Math.max(30, Math.round(+t.value || 100));
    if (t.dataset.of === 'len') { const L0 = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 1; const L = Math.max(200, +t.value || L0); o.x2 = Math.round(o.x1 + (o.x2 - o.x1) * L / L0); o.y2 = Math.round(o.y1 + (o.y2 - o.y1) * L / L0); renderSel(); }
    save();
  }
  if (t.dataset.ith) { setItemHeight(t.dataset.ith, +t.value); return; }
  if (t.dataset.ullinked) { const c = P.underlays[t.dataset.ullinked]; c.linked = t.checked; persist(); renderUL(); if (c.linked) ulForBnr(); return; }
  if (t.dataset.ulf) {
    const n = t.dataset.n, c = P.underlays[n]; const f = t.dataset.ulf;
    if (c.pin && ['st', 'n', 's'].includes(f)) { ulLocked(n); renderUL(); return; }
    if (f === 'page') ulKeep(c);
    if (f === 'st' && c.ps && c.ps[c.page || 1]) delete c.ps[c.page || 1][c.st]; // de tekening hoort bij een andere bouwlaag
    if (['dx', 'dy', 'rot', 'n', 's'].includes(f)) delete c.los;
    c[f] = f === 'st' ? t.value : +t.value;
    if (f === 'page' && c.pp && c.pp[c.page]) { delete c.los; Object.assign(c, c.pp[c.page]); toast(`Pagina ${c.page}: opgeslagen ligging hersteld`); }
    if (f === 'n') { const old = c.s; c.s = 25.4 / 72 * c.n; const u = UL[n]; if (u && old) { /* schaal rond het midden van de pagina */ const [mx, my] = [u.w / 2 * old + (c.dx || 0), u.h / 2 * old + (c.dy || 0)]; c.dx = Math.round(mx - u.w / 2 * c.s); c.dy = Math.round(my - u.h / 2 * c.s); } }
    if (f === 'page') { renderPdfPage(n).then(() => { persist(); renderPlan(); renderUL(); }); return; }
    persist(); renderPlan(); if (f === 'st' || f === 'n') renderUL();
  }
  if (t.dataset.ahf) { const o = optById(t.dataset.id); if (o) { pushUndo(); o[t.dataset.ahf] = Math.max(0, Math.round(+t.value || 0)); const [ax, ay] = anchor(o); o.x = Math.round(ax); o.y = Math.round(ay); save(); renderUitslag(); renderPlan(); } return; }
  if (t.dataset.rname || t.dataset.rbnr) { const r = (P.rooms || []).find((q) => q.id === (t.dataset.rname || t.dataset.rbnr)); if (r) { if (t.dataset.rname) r.name = t.value.trim() || r.name; else r.bnr = t.value.trim() || r.bnr; persist(); applyRooms(true); renderSide(); renderPlan(); } return; }
  if (t.id === 'lijst-in' && t.files[0]) { importLijst(t.files[0]); t.value = ''; return; }
  if (t.dataset.setCk) { P[t.dataset.setCk] = t.checked; persist(); renderPlan(); }
  if (t.dataset.set) { P[t.dataset.set] = t.type === 'number' ? t.value : t.value; if (t.dataset.set === 'sluitRuw') delete P.sluit; if (t.dataset.set === 'project') { /* naam */ } persist(); renderSide(); renderPlan(); }
  if (t.dataset.prijs) { const v = t.value.trim(); if (v === '') delete P.prijzen[t.dataset.prijs]; else P.prijzen[t.dataset.prijs] = parseFloat(v.replace(',', '.')) || 0; persist(); renderSide(); }
});
$('#storey').addEventListener('change', (e) => { UI.storey = e.target.value; UI.sel = null; fitView(); renderPlan(); renderUL(); renderSel(); renderStatus(); ulForStorey(); });
$('#bnr').addEventListener('change', (e) => setBnr(e.target.value));
for (const id of ['#rb-bnr', '#rb-name']) $(id).addEventListener('input', (e) => { delete e.target.dataset.auto; });
$('#rb-heel').addEventListener('change', () => { UI.roomPrev = null; roomBalk(); renderItems(); });
function setBnr(b) {
  UI.bnr = b; UI.sel = null;
  if (b) { const n = G.storeys.map((s) => G.by[s.key].spaces.filter((sp) => sp.bnr === b).length + G.by[s.key].items.filter((i) => i.bnr === b).length), mx = Math.max(...n); if (mx > 0) UI.storey = G.storeys[n.findIndex((c) => c >= mx / 2)].key; } // de onderste bouwlaag van de woning, niet die met alleen een berging
  fitView(); renderSide(); renderPlan(); renderUL(); ulForBnr();
}
document.addEventListener('keydown', (e) => {
  if (UI.mode && UI.mode.type === 'vlak' && !e.target.matches('input,select,textarea')) {
    if (e.key === 'Enter') { finishVlak(); e.preventDefault(); return; }
    if (e.key === 'Backspace' && UI.mode.pts.length) { UI.mode.pts.pop(); UI.mode.marks = UI.mode.pts.slice(); renderItems(); e.preventDefault(); return; }
  }
  if (UI.mode && UI.mode.type === 'room' && UI.mode.draw && !e.target.matches('input,select,textarea')) {
    if (e.key === 'Enter') { finishDraw(); e.preventDefault(); return; }
    if (e.key === 'Backspace' && UI.mode.pts && UI.mode.pts.length) { UI.mode.pts.pop(); UI.mode.marks = UI.mode.pts.slice(); renderItems(); e.preventDefault(); return; }
  }
  if (e.key === 'Escape' && e.target.closest && e.target.closest('#roombar')) { e.target.blur(); endMode(); return; } // stoppen met aanwijzen, ook vanuit het invoerveld
  if (e.target.matches('input,select,textarea')) return;
  if (e.key === 'Escape' && !$('#help').hidden) { $('#help').hidden = true; return; }
  if (e.key === 'Escape' && $('#uitslag') && !$('#uitslag').hidden) { if (US && US.draw) { US.draw = false; renderUitslag(); } else { $('#uitslag').hidden = true; US = null; } return; }
  if (e.key === 'Escape') { if (UI.mode) endMode(); else if (UI.childOf) { stopKids(); renderSel(); } else select(null); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { const s = UI.undo.pop(); if (s) { P.options = JSON.parse(s); save(); } e.preventDefault(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && UI.sel && UI.sel.o) delOpt(UI.sel.o);
});
$('#zin').onclick = () => { if (V3.on) { V3.dist *= 0.7; v3Draw(); } else zoom(0.7); }; $('#zout').onclick = () => { if (V3.on) { V3.dist *= 1.4; v3Draw(); } else zoom(1.4); }; $('#zfit').onclick = () => { if (V3.on) v3Build(true); else { fitView(); setVB(); } };
$('#ifc-in').addEventListener('change', (e) => { UI.bnr = ''; UI.storey = null; UI.sel = null; UI.vb = null; const fs = [...e.target.files]; e.target.value = ''; ifcUit(fs).then((u) => u.forEach(loadIFC)); });
$('#dxf-in').addEventListener('change', async (e) => {
  if (V3.on && [...e.target.files].some((f) => !/\.pdf$/i.test(f.name))) set3D(false); // een DXF leg je eerst zelf goed in de plattegrond; een PDF komt na het uitlijnen op de vloer
  for (const f of e.target.files) {
    if (/\.dwg$/i.test(f.name)) { toast('DWG kan de browser niet lezen. Sla de tekening op als DXF (bijv. met Open CAD Studio) en laad die.'); continue; }
    if (/\.pdf$/i.test(f.name)) { await loadPDF(f); continue; }
    toast('DXF lezen…'); const txt = await f.text(); const u = parseDXF(txt, f.name);
    if (!u.n) { toast('Geen lijnen gevonden in ' + f.name); continue; }
    UL[f.name] = u; if (!P.underlays[f.name]) { P.underlays[f.name] = { st: UI.storey, show: true, op: 0.6 }; alignUL(f.name); } else P.underlays[f.name].show = true;
    persist(); renderPlan(); renderUL(); toast(`${f.name}: ${u.n} lijnen geladen op ${G.storeys.find((s) => s.key === P.underlays[f.name].st)?.name || 'verdieping'}`);
  }
  e.target.value = '';
});
let pdfWorker = null;
async function pdfLib() {
  for (let i = 0; i < 50 && !window.pdfjsLib; i++) await new Promise((r) => setTimeout(r, 100));
  const L = window.pdfjsLib; if (!L) throw new Error('PDF-lezer niet beschikbaar');
  // pdf.js draait in de hoofdthread met de meegeleverde worker-code (globalThis.pdfjsWorker)
  if (!pdfWorker) { for (let i = 0; i < 50 && !globalThis.pdfjsWorker; i++) await new Promise((r) => setTimeout(r, 100)); pdfWorker = 1; }
  return L;
}
const PDFS = {};
async function loadPDF(f) {
  try {
    ptStart(f.name); prog(`${f.name}: bestand lezen`, 3); const L = await pdfLib(); ptMark('pdf.js laden');
    const buf = new Uint8Array(await f.arrayBuffer()); ptMark(`bestand lezen (${Math.round(f.size / 1e6)} MB)`); prog(`${f.name}: PDF openen`, 12);
    const task = L.getDocument({ data: buf }); task.onProgress = (q) => { if (q && q.total) prog(`${f.name}: PDF openen`, 12 + 18 * q.loaded / q.total); };
    const doc = await task.promise; ptMark(`PDF openen (${doc.numPages} pagina's)`);
    PDFS[f.name] = doc;
    const first = !P.underlays[f.name];
    if (first) P.underlays[f.name] = { st: UI.storey, show: true, op: 0.7, page: 1, n: 50 };
    UL[f.name] = { type: 'pdf', name: f.name, pages: doc.numPages, w: 1, h: 1, url: '' };
    await renderPdfPage(f.name, (m, q) => prog(`${f.name}: ${m}`, 30 + q * 0.5));
    if (!P.underlays[f.name].s) alignUL(f.name);
    P.underlays[f.name].show = true; persist(); renderPlan(); renderUL();
    const stN = (G.storeys.find((s) => s.key === P.underlays[f.name].st) || {}).name;
    toast(first ? `${f.name}: pagina ${P.underlays[f.name].page} van ${doc.numPages}${UL[f.name].vec ? ` · ${UL[f.name].vec.n} vectorpunten` : ''}` : `${f.name}: opgeslagen ligging hersteld (pagina ${P.underlays[f.name].page}${stN ? ', ' + stN : ''})`);
    if (!first && P.underlays[f.name].st && P.underlays[f.name].st !== UI.storey && G.by[P.underlays[f.name].st]) { UI.storey = P.underlays[f.name].st; renderSide(); fitView(); renderPlan(); }
    if (first && UL[f.name].pages > 1) { progDone(); ptEnd(); bgLinkScan(f.name); return; } // veel pagina's: eerst tonen, dan op de achtergrond bouwnummers zoeken
    else if (first) { prog(`${f.name}: bouwnummers zoeken`, 82); const n = await ulLinkAuto(f.name); if (n) { const c = P.underlays[f.name]; c.pp = {}; delete c.ps; delete c.s; toast(`${f.name}: ${n} bouwnummer(s) herkend en gekoppeld; de PDF wisselt mee met het gekozen bouwnummer.`); progDone(); ptMark('bouwnummers zoeken'); await nummerCheck(); if (UI.bnr && c.pb[UI.bnr]) { await ulForBnr(); } else { c.show = false; persist(); renderPlan(); renderUL(); } ptEnd(); return; } }
    if (first) ptMark('bouwnummers zoeken');
    if (first && G.by[UI.storey]) { prog(`${f.name}: automatisch uitlijnen`, 94); const r = await autoAlign(f.name, true); ptMark('automatisch uitlijnen'); if (!r) startAlign(f.name); }
    progDone(); ptEnd();
  } catch (err) { progDone(); toast('PDF kon niet gelezen worden: ' + (err && err.message || err)); }
}
// vectorpunten uit de PDF (lijneindpunten) om exact op te kunnen klikken
async function pdfVectors(pg, vp1) {
  const L = window.pdfjsLib; const OPS = L.OPS; const ol = await pg.getOperatorList();
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  let ctm = vp1.transform.slice(); const st = []; const pts = []; const segs = [];
  const T = (x, y) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]];
  const MAXP = 300000; const punt = (q) => { if (pts.length < MAXP) pts.push(q); }; // voor het vastklikken genoeg; daarna alleen nog de langere lijnen, die zijn nodig voor het uitlijnen
  const lijn = (p, q) => { if (pts.length < MAXP || (segs.length < 200000 && Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) > 8)) segs.push([p, q]); };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i], a = ol.argsArray[i];
    if (fn === OPS.save) st.push(ctm); else if (fn === OPS.restore) ctm = st.pop() || ctm;
    else if (fn === OPS.transform) ctm = mul(ctm, a);
    else if (fn === OPS.paintFormXObjectBegin) { st.push(ctm); if (a && a[0]) ctm = mul(ctm, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) ctm = st.pop() || ctm;
    else if (fn === OPS.constructPath) {
      const d = a && a[1] && a[1][0]; if (!d || !d.length) continue;
      let k = 0, cur = null, start = null;
      while (k < d.length) {
        const op = d[k++];
        if (op === 0) { cur = T(d[k], d[k + 1]); start = cur; k += 2; punt(cur); }
        else if (op === 1) { const q = T(d[k], d[k + 1]); k += 2; if (cur) lijn(cur, q); cur = q; punt(q); }
        else if (op === 2) { cur = T(d[k + 4], d[k + 5]); k += 6; punt(cur); }
        else if (op === 3) { cur = T(d[k + 2], d[k + 3]); k += 4; punt(cur); }
        else if (op === 4) { if (cur && start) lijn(cur, start); cur = start; }
        else break;
      }
    }
  }
  // raster-index (cellen van 4 pt)
  const G = new Map(); const C = 4; const key = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C);
  for (const q of pts) { const k = key(q[0], q[1]); let b = G.get(k); if (!b) G.set(k, b = []); if (b.length < 40) b.push(q); }
  // lijnstukken in cellen van 16 pt (voor midden, snijpunt, loodrecht, op lijn)
  const S = new Map(); const CS = 16; let ns = 0;
  for (const g of segs) {
    if (ns > 400000) break; const [a, b] = g; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue;
    const n = Math.min(300, Math.ceil(l / CS) + 1); let last = '';
    for (let k = 0; k <= n; k++) { const t = k / n; const kk = Math.floor((a[0] + (b[0] - a[0]) * t) / CS) + ',' + Math.floor((a[1] + (b[1] - a[1]) * t) / CS); if (kk === last) continue; last = kk; let c = S.get(kk); if (!c) S.set(kk, c = []); if (c.length < 60) { c.push(g); ns++; } }
  }
  return { G, C, S, CS, n: pts.length, segs: segs.length, raw: segs.length > 120000 ? segs.filter((g) => Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]) > 4).slice(0, 120000) : segs };
}
function pdfSnap(u, X, Y, tol) {
  const V = u.vec; if (!V) return null; const C = V.C; let best = null, bd = tol;
  const r = Math.ceil(tol / C);
  const gx = Math.floor(X / C), gy = Math.floor(Y / C);
  for (let i = gx - r; i <= gx + r; i++) for (let j = gy - r; j <= gy + r; j++) { const b = V.G.get(i + ',' + j); if (!b) continue; for (const q of b) { const d = Math.hypot(q[0] - X, q[1] - Y); if (d < bd) { bd = d; best = q; } } }
  return best;
}
async function renderPdfPage(name, cb) {
  const doc = PDFS[name], u = UL[name], c = P.underlays[name]; if (!doc) return;
  const own = !cb; if (own) cb = (m, q) => prog(`${name}: ${m}`, q);
  cb(`pagina ${c.page || 1} tekenen`, 5);
  const pg = await doc.getPage(Math.min(Math.max(1, c.page || 1), doc.numPages)); ptMark('pagina ophalen');
  // geheugen: maximaal ca. 4600 px aan de lange kant (scherp genoeg tot ruim 1:20 inzoomen)
  const vp1 = pg.getViewport({ scale: 1 }); const sc = Math.min(3, 4600 / Math.max(vp1.width, vp1.height));
  const vp = pg.getViewport({ scale: sc }); const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  await pg.render({ canvasContext: ctx, viewport: vp }).promise; ptMark(`pagina tekenen (${cv.width}×${cv.height} px)`);
  try { pg.cleanup(); } catch { /* geheugen van de tekenopdrachten vrijgeven voor de lijnen worden gelezen */ }
  cb('afbeelding maken', 45);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  cv.width = 0; cv.height = 0; ptMark(`afbeelding maken (${Math.round(blob.size / 1e5) / 10} MB)`); // canvasgeheugen direct vrijgeven
  if (u.url) URL.revokeObjectURL(u.url);
  u.url = URL.createObjectURL(blob); u.w = vp1.width; u.h = vp1.height;
  cb('lijnen lezen voor snappen en uitlijnen', 65); await tick();
  u.vec = null; try { u.vec = await pdfVectors(pg, vp1); } catch (err) { u.vec = null; console.warn('PDF-vectoren', err); } try { pg.cleanup(); } catch { /* */ } ptMark(`lijnen lezen (${u.vec ? u.vec.n : 0} punten)`);
  try { const tc = await pg.getTextContent(); const cnt = {}; for (const it of tc.items) for (const m of String(it.str).matchAll(/1\s*:\s*(\d{1,4})\b/g)) { const n = +m[1]; if (n >= 5 && n <= 1000) cnt[n] = (cnt[n] || 0) + 1; } u.scales = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map((q) => +q[0]);
    cb('tekst lezen', 90); const bc = {}; const txt = tc.items.map((it) => it.str).join(' '); for (const m of txt.matchAll(/(?:bouwnummer|bouwnr\.?|bnr\.?)\s*:?\s*(\d{1,4})/gi)) bc[m[1]] = (bc[m[1]] || 0) + 1; u.bnrs = Object.entries(bc).sort((a, b) => b[1] - a[1]).map((q) => q[0]); } catch { u.scales = []; u.bnrs = []; }
  ptMark('tekst lezen'); pg.cleanup(); if (own) progDone();
}
const snapToggle = (b) => { const k = b.dataset.snap; SNAPON[k] = SNAPON[k] ? 0 : 1; saveSnap(); renderSnapBar(); const n = $(`#snapbar [data-snap="${k}"]`); if (n) n.focus(); };
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#snapbar [data-snap]'); if (b) snapToggle(b); });
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button[data-door]'); if (!b) return; const st = (UI.sel && UI.sel.o && optById(UI.sel.o) || {}).st || UI.storey; const o = doorOpt(st, b.dataset.key);
  if (b.dataset.door === 'fh') setDoorOpt(st, b.dataset.key, { fh: !(o && o.fh) }); else if (b.dataset.door === 'fs') setDoorOpt(st, b.dataset.key, { fs: !(o && o.fs) }); });
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button[data-doorschuif],button[data-doorterug]'); if (!b) return; const st = (UI.sel && UI.sel.o && optById(UI.sel.o) || {}).st || UI.storey;
  if (b.dataset.doorterug) { setDoorOpt(st, b.dataset.doorterug, { dv: 0 }); return; } if (st !== UI.storey) return; startMode({ type: 'deur', key: b.dataset.doorschuif, hint: 'Klik langs de wand op de nieuwe plek van de deur (Esc = annuleren)' }); });
document.addEventListener('change', (e) => { const t = e.target; if (!t.dataset || !t.dataset.doordv) return; const st = (UI.sel && UI.sel.o && optById(UI.sel.o) || {}).st || UI.storey; setDoorOpt(st, t.dataset.doordv, { dv: Math.round(+t.value || 0) }); });
document.addEventListener('change', (e) => { const t = e.target; if (!t.matches || !t.matches('input[data-door="mv"]')) return; const st = (UI.sel && UI.sel.o && optById(UI.sel.o) || {}).st || UI.storey; const o = doorOpt(st, t.dataset.key);
  if (o) setDoorOpt(st, t.dataset.key, { mv: t.checked }); else UI.doorMv = t.checked; });
document.addEventListener('keydown', (e) => { const b = e.target.closest && e.target.closest('#snapbar [data-snap]'); if (b && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); snapToggle(b); } });
document.addEventListener('keydown', (e) => { if (e.key === 'F3') { e.preventDefault(); SNAPON.uit = SNAPON.uit ? 0 : 1; saveSnap(); renderSnapBar(); toast(SNAPON.uit ? 'Snappen uit' : 'Snappen aan'); } });
renderSnapBar();
if ($('#meet')) $('#meet').onclick = () => { if (UI.mode && UI.mode.type === 'meet') { endMode(); return; } if (UI.mode) endMode(); startMode({ type: 'meet', hint: 'Meten: klik het eerste punt — klikt vast op wandhoeken, wanden en PDF-lijnen (Shift = vrij, Esc = stoppen)' }); };
const curUL = () => { const all = Object.keys(UL); const us = ulFor(UI.storey); const u = us.find((q) => P.underlays[q.name].show) || us[0] || (all.length ? UL[all[all.length - 1]] : null); return u; };
$('#ul-auto').onclick = () => { closeMenus(); const u = curUL(); if (u) autoAlign(u.name); };
function alignBar() { const ab = $('#alignbar'); if (!ab) return; const m = UI.mode; if (!m || m.type !== 'align') { ab.hidden = true; return; } ab.hidden = false;
  ab.querySelectorAll('[data-alax]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.alax === (UI.alAxis || 'f') ? 'true' : 'false'));
  const dn = $('#al-done'); dn.hidden = !(m.step === 2 && !m.one); ab.querySelector('.alax').hidden = m.step >= 2 && !m.one; }
function alignFinishShift() { const m = UI.mode; if (!m || m.type !== 'align' || m.step < 2) return; m.done = true; delete P.underlays[m.name].los; UI.alCause = { act: 'verschuiven (2-puntsmethode na punt A afgebroken)' }; persist(); endMode(); renderPlan(); renderUL(); toast('Alleen verschoven; schaal en rotatie ongewijzigd.'); }
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-alax]'); if (b) { UI.alAxis = b.dataset.alax; alignBar(); return; } if (e.target.closest && e.target.closest('#al-done')) alignFinishShift(); });
document.addEventListener('keydown', (e) => {
  if (e.target.matches && e.target.matches('input,select,textarea')) return;
  if (UI.mode && UI.mode.type === 'align') { const k = e.key.toLowerCase(); if (k === 'h' || k === 'v' || k === 'f') { UI.alAxis = k; alignBar(); e.preventDefault(); } if (e.key === 'Enter' && UI.mode.step === 2 && !UI.mode.one) { alignFinishShift(); e.preventDefault(); } return; }
  // fijn bijstellen met pijltjestoetsen: 1 mm, Shift 10 mm, Ctrl 100 mm (alleen zonder selectie en niet vastgepind)
  if (!UI.mode && !UI.sel && /^Arrow/.test(e.key)) { const u = curUL(); if (!u) return; const c = P.underlays[u.name]; if (!c || c.show === false || c.st !== UI.storey) return; if (c.pin) { toast('De onderlegger is vastgepind.'); return; }
    const st = e.ctrlKey || e.metaKey ? 100 : e.shiftKey ? 10 : 1; const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
    c.dx = Math.round((c.dx || 0) + dx); c.dy = Math.round((c.dy || 0) + dy); delete c.los; UI.alCause = { act: 'pijltjestoets', info: `x ${dx} mm, y ${-dy} mm` }; ulLive(u.name); persist(); clearTimeout(UI.nudgeT); UI.nudgeT = setTimeout(() => renderUL(), 250); e.preventDefault(); }
});
$('#ul-log').onclick = () => { closeMenus(); if (!ALOG.length) { toast('Nog geen uitlijnwijzigingen vastgelegd.'); return; } download(fname('_uitlijnlog.txt'), alText()); };
$('#ul-1p').onclick = () => { closeMenus(); const u = curUL(); if (u && !ulLocked(u.name)) { P.underlays[u.name].st = UI.storey; startAlign(u.name, true); } };
$('#ul-2p').onclick = () => { closeMenus(); const u = curUL(); if (u && !ulLocked(u.name)) { P.underlays[u.name].st = UI.storey; startAlign(u.name); } };
$('#ul-undo').onclick = () => { closeMenus(); const b = UI.ulBak; if (!b || !P.underlays[b.name]) return; Object.assign(P.underlays[b.name], b.bak); UI.ulBak = null; persist(); renderPlan(); renderUL(); toast('Vorige ligging teruggezet.'); };
$('#ul-pin').onclick = () => { const us = ulFor(UI.storey); if (!us.length) return; const on = !us.every((u) => P.underlays[u.name].pin); setPin(us.map((u) => u.name), on); renderPlan(); };
$('#ul-toggle').onclick = () => { const us = ulFor(UI.storey); const on = us.some((u) => P.underlays[u.name].show); for (const u of us) P.underlays[u.name].show = !on; persist(); renderPlan(); renderUL(); };
function renderUL() {
  const names = Object.keys(UL);
  $('#ullist').innerHTML = names.length ? names.map((n) => { const c = P.underlays[n]; return `<div class="ul"><div class="mn">${esc(n)}</div>
   <div class="ulf"><label>Verdieping<select data-ulf="st" data-n="${esc(n)}" ${c.pin ? 'disabled' : ''}>${G.storeys.map((s) => `<option value="${s.key}" ${s.key === c.st ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
   ${UL[n].type === 'pdf' ? `<label>Pagina<input type="number" min="1" max="${UL[n].pages}" value="${c.page || 1}" data-ulf="page" data-n="${esc(n)}"></label><label>Schaal 1:<input type="number" min="1" value="${c.n || 50}" data-ulf="n" data-n="${esc(n)}" ${c.pin ? 'disabled' : ''}></label>` : `<label>Schaal<input type="number" step="any" value="${c.s ?? 1}" data-ulf="s" data-n="${esc(n)}" ${c.pin ? 'disabled' : ''}></label>`}
   <label>X (mm)<input type="number" step="1" value="${Math.round(c.dx ?? 0)}" data-ulf="dx" data-n="${esc(n)}"></label>
   <label>Y (mm)<input type="number" step="1" value="${Math.round(c.dy ?? 0)}" data-ulf="dy" data-n="${esc(n)}"></label>
   <label>Rotatie (°)<input type="number" step="0.0001" value="${(+(c.rot ?? 0)).toFixed(4)}" data-ulf="rot" data-n="${esc(n)}"></label>
   <label>Dekking<input type="number" step="0.1" min="0.1" max="1" value="${c.op ?? 0.6}" data-ulf="op" data-n="${esc(n)}"></label></div>
   ${UL[n].type === 'pdf' ? `<div class="ullink"><label class="ck"><input type="checkbox" data-ullinked="${esc(n)}" ${c.linked ? 'checked' : ''}> Wisselen met bouwnummer</label>${c.linked ? ` <span class="muted">${Object.keys(c.pb || {}).length} gekoppeld${c.pb && UI.bnr && c.pb[UI.bnr] ? ' · bnr ' + esc(UI.bnr) + ' = pagina ' + c.pb[UI.bnr] : ''}</span>` : ''}
   <div class="acts">${UI.bnr ? `<button data-ulbind="${esc(n)}">Pagina ${c.page || 1} koppelen aan bnr ${esc(UI.bnr)}</button>` : ''}<button data-ulscan="${esc(n)}">Bouwnummers zoeken in PDF</button>${c.pb && Object.keys(c.pb).length ? `<button data-ulunbind="${esc(n)}">Koppelingen wissen</button>` : ''}</div></div>` : ''}
   ${UL[n].lt ? `<details class="ullt"><summary>Laadtijd ${(UL[n].lt.total / 1000).toFixed(1).replace('.', ',')} s tot zichtbaar${UL[n].lt.bg ? ` · bouwnummers zoeken ${(UL[n].lt.bg / 1000).toFixed(1).replace('.', ',')} s` : ''}${UL[n].lt.align ? ` · uitlijnen ${(UL[n].lt.align / 1000).toFixed(1).replace('.', ',')} s` : ''}</summary><table>${UL[n].lt.log.filter((r) => r.ms > 0).map((r) => `<tr><td>${esc(r.step)}</td><td>${r.ms} ms</td></tr>`).join('')}</table></details>` : ''}
   <div class="acts"><button class="pinb" data-ulpin="${esc(n)}" aria-pressed="${!!c.pin}" title="${c.pin ? 'Vastgepind — klik om los te maken' : 'Vastpinnen: ligging vastzetten'}">${PINSVG} ${c.pin ? 'Vastgepind' : 'Vastpinnen'}</button><button data-ulshow="${esc(n)}">${c.show ? 'Verbergen' : 'Tonen'}</button><button data-ulauto="${esc(n)}">Automatisch uitlijnen</button><button data-ul2p="${esc(n)}">Uitlijnen met 2 punten</button><button data-ulalign="${esc(n)}">Centreren op model</button>${UL[n].type === 'pdf' ? '' : `<button data-ulzero="${esc(n)}">Modelcoördinaten</button>`}<button class="danger" data-uldel="${esc(n)}">Weg</button></div></div>`; }).join('')
    : '<p class="muted">Geen onderlegger geladen. PDF of DXF per verdieping; DWG eerst opslaan als DXF.</p>';
  const wait = Object.keys(P.underlays || {}).filter((n) => !UL[n]);
  if (wait.length) $('#ullist').innerHTML += `<div class="ulwait"><b>Uit het project, nog laden</b><p class="muted">Laad deze bestanden via Onderlegger laden; de opgeslagen ligging wordt dan hersteld.</p><ul>${wait.map((n) => { const c = P.underlays[n]; const st = (G.storeys.find((s) => s.key === c.st) || {}).name; const pg = c.pp ? Object.keys(c.pp).length : 1; return `<li>${esc(n)} <span class="muted">${st ? esc(st) + ' · ' : ''}${pg > 1 ? pg + " pagina's uitgelijnd" : 'pagina ' + (c.page || 1)}</span></li>`; }).join('')}</ul></div>`;
  try { alWatch(); if (Object.keys(UL).length) $('#ullist').insertAdjacentHTML('beforeend', alPanel()); } catch (err) { console.warn(err); }
}

/* ---------- automatisch uitlijnen van de onderlegger op de gekozen bouwlaag ---------- */
function ulSegments(u) { // lijnstukken in onderlegger-coördinaten
  if (u.type === 'pdf') return u.vec && u.vec.raw ? u.vec.raw : [];
  if (u._segs) return u._segs; const out = [];
  for (const part of String(u.d || '').split('M')) { if (!part) continue; const pts = part.split('L').map((q) => q.trim().split(/\s+/).map(Number)); for (let i = 1; i < pts.length; i++) out.push([pts[i - 1], pts[i]]); }
  return (u._segs = out);
}
function fft1(re, im, inv) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const k = i + j, l = k + len / 2; const xr = re[l] * cr - im[l] * ci, xi = re[l] * ci + im[l] * cr; re[l] = re[k] - xr; im[l] = im[k] - xi; re[k] += xr; im[k] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
function fft2(re, im, W, H, inv) {
  const r = new Float64Array(W), i2 = new Float64Array(W);
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) { r[x] = re[o + x]; i2[x] = im[o + x]; } fft1(r, i2, inv); for (let x = 0; x < W; x++) { re[o + x] = r[x]; im[o + x] = i2[x]; } }
  const c = new Float64Array(H), ci = new Float64Array(H);
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) { c[y] = re[y * W + x]; ci[y] = im[y * W + x]; } fft1(c, ci, inv); for (let y = 0; y < H; y++) { re[y * W + x] = c[y]; im[y * W + x] = ci[y]; } }
}
function rasterSegs(segs, x0, y0, res, W, H, lw) { // lijnen tekenen in een raster (waarde 0..1)
  let cv; try { cv = new OffscreenCanvas(W, H); } catch { cv = document.createElement('canvas'); cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'); c.strokeStyle = '#000'; c.lineWidth = lw; c.lineCap = 'round'; c.beginPath();
  for (const [a, b] of segs) { c.moveTo((a[0] - x0) / res, (a[1] - y0) / res); c.lineTo((b[0] - x0) / res, (b[1] - y0) / res); }
  c.stroke(); const d = c.getImageData(0, 0, W, H).data; const out = new Float64Array(W * H); for (let i = 0; i < W * H; i++) out[i] = d[i * 4 + 3] / 255; return out;
}
const p2 = (n) => { let k = 1; while (k < n) k <<= 1; return k; };
/* Passen op wandlijnen. De tekenschaal en de hoofdrichting liggen vast, alleen de plek op het blad wordt gezocht:
   1. grof: lijnen in de twee hoofdrichtingen apart in een raster, beste verschuivingen via FFT (reëel = liggend, imaginair = staand);
   2. fijn: afstand tussen evenwijdige lijnen; 3. score: welk deel van de wandlijnen van de woning valt samen met een lijn op het blad. */
// hoofdrichtingen (modulo 90°) van een verzameling lijnen, de langste eerst, op honderdsten van graden. Een blad heeft er soms twee:
// het kader met de tabellen, en een plattegrond die er schuin op ligt
function richtingen(ss) {
  const h = new Float64Array(180), A = []; let tot = 0;
  for (const [a, b] of ss) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (!l) continue; let g = Math.atan2(dy, dx) * 180 / Math.PI; g = ((g % 90) + 90) % 90; A.push([g, l]); h[Math.round(g * 2) % 180] += l; tot += l; }
  const uit = [];
  while (uit.length < 3) {
    let bi = 0; for (let i = 1; i < 180; i++) if (h[i] > h[bi]) bi = i; if (uit.length && !(h[bi] > tot * 0.05)) break;
    const m = bi / 2; let s = 0, w = 0; for (const [g, l] of A) { let d = g - m; if (d > 45) d -= 90; if (d < -45) d += 90; if (Math.abs(d) < 0.6) { s += d * l * l; w += l * l; } }
    uit.push((m + (w ? s / w : 0)) * Math.PI / 180); for (let j = -4; j <= 4; j++) h[(bi + j + 180) % 180] = 0;
  }
  return uit;
}
const hoofdRichting = (ss) => richtingen(ss)[0];
// lijnen langs de hoofdrichtingen: [richting (0 = liggend, 1 = staand), afstand, begin, eind] in het gedraaide stelsel
function asLijnen(ss, ang, k = 0, min = 0) {
  const c = Math.cos(-ang + k * Math.PI / 2), s = Math.sin(-ang + k * Math.PI / 2), uit = [];
  for (const [a, b] of ss) { const x0 = c * a[0] - s * a[1], y0 = s * a[0] + c * a[1], x1 = c * b[0] - s * b[1], y1 = s * b[0] + c * b[1]; const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), l = Math.hypot(dx, dy); if (l < min || !l) continue;
    if (dy <= 0.012 * l) uit.push([0, (y0 + y1) / 2, Math.min(x0, x1), Math.max(x0, x1)]); else if (dx <= 0.012 * l) uit.push([1, (x0 + x1) / 2, Math.min(y0, y1), Math.max(y0, y1)]); }
  return uit;
}
const eerste = (L, v) => { let a = 0, b = L.length; while (a < b) { const m = (a + b) >> 1; if (L[m][1] < v) a = m + 1; else b = m; } return a; }; // in een op afstand gesorteerde lijst
const perRichting = (L) => [0, 1].map((r) => L.filter((q) => q[0] === r).sort((p, q) => p[1] - q[1]));
// dekking: lengte van de wandlijnen die binnen 15 mm samenvalt met een lijn op het blad
function dekking(wand, blad, t) {
  let raak = 0;
  for (const r of [0, 1]) { const as = r ? 0 : 1, langs = r ? 1 : 0, L = blad[r];
    for (const [, o, a, b] of wand[r]) { const iv = [];
      for (let i = eerste(L, o - 15 - t[as]); i < L.length && L[i][1] + t[as] <= o + 15; i++) { const lo = Math.max(a, L[i][2] + t[langs]), hi = Math.min(b, L[i][3] + t[langs]); if (hi > lo) iv.push([lo, hi]); }
      iv.sort((p, q) => p[0] - q[0]); let e = -Infinity; for (const [lo, hi] of iv) { if (hi <= e) continue; raak += hi - Math.max(lo, e); e = hi; } } }
  return raak;
}
// zelfde maat voor een ligging die op een andere manier is gevonden (z = draaiing en schaal, t = verschuiving)
function dekkingBij(mseg, tseg, z, t) {
  const am = hoofdRichting(mseg), M = asLijnen(mseg, am, 0, 150); const f = (p) => [z[0] * p[0] - z[1] * p[1] + t[0], z[1] * p[0] + z[0] * p[1] + t[1]];
  return dekking(perRichting(M), perRichting(asLijnen(tseg.map(([a, b]) => [f(a), f(b)]), am, 0, 250)), [0, 0]) / Math.max(1, M.reduce((s, q) => s + q[3] - q[2], 0));
}
// lijnen van één richting in een raster (waarde 0..1), twee vakken breed
function rasterAs(L, r, s, x0, y0, res, W, H) {
  const f = new Float32Array(W * H), op = r ? x0 : y0, langs = r ? y0 : x0, N = r ? W : H, K = r ? H : W;
  for (const q of L) { if (q[0] !== r) continue; const p = (q[1] * s - op) / res, a = (q[2] * s - langs) / res, b = (q[3] * s - langs) / res;
    for (let j = Math.max(0, Math.floor(p - 1)); j < Math.min(N, p + 1); j++) { const c = Math.min(j + 1, p + 1) - Math.max(j, p - 1); if (c <= 0) continue;
      for (let i = Math.max(0, Math.floor(a)); i < Math.min(K, b); i++) { const v = c * (Math.min(i + 1, b) - Math.max(i, a)), k = r ? i * W + j : j * W + i; if (v > f[k]) f[k] = v; } } }
  return f;
}
async function lijnPassing(mseg, tseg, schalen) {
  const am = hoofdRichting(mseg); const M = asLijnen(mseg, am, 0, 150); if (M.length < 8) return [];
  const lim = (L) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [r, o, a, b] of L) { const X0 = r ? o : a, X1 = r ? o : b, Y0 = r ? a : o, Y1 = r ? b : o; if (X0 < x0) x0 = X0; if (X1 > x1) x1 = X1; if (Y0 < y0) y0 = Y0; if (Y1 > y1) y1 = Y1; } return [x0, y0, x1, y1]; };
  const mb = lim(M); const zoek = perRichting(M); const totaal = M.reduce((s, q) => s + q[3] - q[2], 0);
  const lijst = [];
  for (const av of richtingen(tseg)) for (const sc of schalen) {
    if (lijst.some((q) => q.av !== av && q.dek >= 0.6)) break; // al gevonden in de eerste richting
    const span = Math.max(mb[2] - mb[0], mb[3] - mb[1]); const K = [0, 1, 2, 3].map((k) => asLijnen(tseg, av, k, 250 / sc.s)); const v0 = lim(K[0]); if (!(v0[2] > v0[0])) continue;
    const blad = Math.max(v0[2] - v0[0], v0[3] - v0[1]) * sc.s; const res = Math.max(60, Math.ceil(Math.max(blad, span) / 700 / 5) * 5); if (res > 200) continue; // blad veel te groot voor deze schaal
    const mx0 = mb[0] - 3 * res, my0 = mb[1] - 3 * res, MW = Math.ceil((mb[2] - mb[0]) / res) + 6, MH = Math.ceil((mb[3] - mb[1]) / res) + 6;
    const ras = (L, s, x0, y0, W, H) => [0, 1].map((r) => rasterAs(L, r, s, x0, y0, res, W, H));
    const mr = ras(M, 1, mx0, my0, MW, MH); for (const q of mr) { let s = 0; for (const v of q) s += v; s /= q.length; for (let i = 0; i < q.length; i++) q[i] -= s; } // gemiddelde eraf: een dichte tabel op het blad wint dan niet
    for (let k = 0; k < 4; k++) {
      const T = K[k]; const tb = lim(T); const qx0 = tb[0] * sc.s - 3 * res, qy0 = tb[1] * sc.s - 3 * res, QW = Math.ceil((tb[2] - tb[0]) * sc.s / res) + 6, QH = Math.ceil((tb[3] - tb[1]) * sc.s / res) + 6;
      const tr = ras(T, sc.s, qx0, qy0, QW, QH); const NW = p2(MW + QW), NH = p2(MH + QH); if (NW * NH > 4.2e6) continue;
      const ar = new Float64Array(NW * NH), ai = new Float64Array(NW * NH), br = new Float64Array(NW * NH), bi = new Float64Array(NW * NH);
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { ar[y * NW + x] = mr[0][y * MW + x]; ai[y * NW + x] = mr[1][y * MW + x]; }
      for (let y = 0; y < QH; y++) for (let x = 0; x < QW; x++) { br[y * NW + x] = tr[0][y * QW + x]; bi[y * NW + x] = tr[1][y * QW + x]; }
      fft2(ar, ai, NW, NH, false); fft2(br, bi, NW, NH, false);
      for (let i = 0; i < NW * NH; i++) { const r = ar[i] * br[i] + ai[i] * bi[i], im = ai[i] * br[i] - ar[i] * bi[i]; ar[i] = r; ai[i] = im; }
      fft2(ar, ai, NW, NH, true);
      // beste plekken, minstens 5 rastervakken uit elkaar
      const top = []; for (let n = 0; n < 8; n++) { let bw = -Infinity, bi2 = -1; for (let i = 0; i < NW * NH; i++) if (ar[i] > bw) { bw = ar[i]; bi2 = i; } if (bi2 < 0 || bw <= 0 || (top.length && bw < top[0][2] * 0.35)) break;
        const cx = bi2 % NW, cy = Math.floor(bi2 / NW); top.push([cx > NW / 2 ? cx - NW : cx, cy > NH / 2 ? cy - NH : cy, bw]); for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) ar[((cy + y + NH) % NH) * NW + ((cx + x + NW) % NW)] = -Infinity; }
      const S = perRichting(T.map(([r, o, a, b]) => [r, o * sc.s, a * sc.s, b * sc.s]));
      for (const [dx, dy] of top) {
        const t = [mx0 - qx0 + dx * res, my0 - qy0 + dy * res]; // verschuiving in x en y
        for (const win of [res * 2 + 40, 60, 20]) for (const r of [1, 0]) { // staande lijnen bepalen x, liggende y
          const as = r ? 0 : 1, langs = r ? 1 : 0; const h = new Map();
          for (const [, o, a, b] of zoek[r]) { const L = S[r]; for (let i = eerste(L, o - win - t[as]); i < L.length && L[i][1] + t[as] <= o + win; i++) { const ov = Math.min(b, L[i][3] + t[langs]) - Math.max(a, L[i][2] + t[langs]); if (ov < 100) continue; const d = Math.round((o - L[i][1] - t[as]) / 2); h.set(d, (h.get(d) || 0) + Math.min(ov, 3000)); } }
          let bd = 0, bw = 0; for (const d of h.keys()) { let w = 0; for (let j = -3; j <= 3; j++) w += (h.get(d + j) || 0) * (1 - Math.abs(j) * 0.2); if (w > bw || (w === bw && Math.abs(d) < Math.abs(bd))) { bw = w; bd = d; } } t[as] += bd * 2; }
        lijst.push({ n: sc.n, s: sc.s, k, av, t, dek: dekking(zoek, S, t) / totaal });
      }
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  // terug naar het plan: draaiing van blad naar model en verschuiving
  const c = Math.cos(am), s = Math.sin(am);
  for (const q of lijst) { const th = am - q.av + q.k * Math.PI / 2; q.z = [q.s * Math.cos(th), q.s * Math.sin(th)]; const [x, y] = q.t; q.t = [c * x - s * y, s * x + c * y]; }
  return lijst.sort((p, q) => q.dek - p.dek);
}
// wandlijnen van één woning: de stukken wandrand binnen 45 cm van de omtrek (dus niet de binnenwanden van de buren)
function woningLijnen(msegs, polys) {
  const b = bb(polys.flat()), uit = []; const bij = (x, y) => x > b[0] - 450 && x < b[2] + 450 && y > b[1] - 450 && y < b[3] + 450 && polys.some((p) => pip(x, y, p) || polyDist(x, y, p) < 450);
  for (const [p, q] of msegs) { const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 200)); let st = -1;
    for (let k = 0; k <= n; k++) { const f = (k + 0.5) / n, erin = k < n && bij(p[0] + dx * f, p[1] + dy * f); if (erin && st < 0) st = k; if (!erin && st >= 0) { uit.push([[p[0] + dx * st / n, p[1] + dy * st / n], [p[0] + dx * k / n, p[1] + dy * k / n]]); st = -1; } } }
  return uit;
}
const MINDEK = 0.5; // gemeten: het juiste blad haalt 0,68 of meer, een ander woningtype hooguit 0,45 en een blad van een ander project 0,31
// beste plek uit lijnPassing, alleen als die duidelijk beter is dan de eerstvolgende andere plek (anders null)
function besteplek(L, mid) {
  const r = L[0]; if (!r) return null; const inv = (q) => { const d = q.z[0] ** 2 + q.z[1] ** 2, x = mid[0] - q.t[0], y = mid[1] - q.t[1]; return [(q.z[0] * x + q.z[1] * y) / d, (q.z[0] * y - q.z[1] * x) / d]; }; const v = inv(r);
  const ander = L.find((q) => { if (q.n !== r.n || q.k !== r.k || q.av !== r.av) return true; const w = inv(q); return Math.hypot(w[0] - v[0], w[1] - v[1]) * r.s > 400; }); r.ander = ander ? ander.dek : 0;
  return (r.dek >= MINDEK && r.dek >= 1.3 * r.ander) || (r.dek >= 0.6 && r.dek >= 1.12 * r.ander) ? r : null;
}
// de ligging van een blad op een bouwlaag zoeken: eerst op de wandlijnen van de woning, daarna op die van de hele laag. Geeft { r, lig } of null
const ulWoning = (u, key) => (UI.bnr && bnrContours(key, UI.bnr).length ? UI.bnr : (u.bnrs || []).find((b) => bnrContours(key, b).length) || '');
function ulMaat(key, tb) { // de wandlijnen die op het blad terug te vinden moeten zijn
  const alle = []; for (const w of G.by[key].walls.concat(optWalls(key).map((o) => ({ poly: wallPoly(o) })))) { const p = w.poly; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 50) alle.push([a, b]); } }
  return { alle, maat: tb ? woningLijnen(alle, bnrContours(key, tb).map((q) => q.poly)) : alle };
}
async function ulPas(name, key, tb) {
  const u = UL[name], c = P.underlays[name], L = G.by[key]; if (!u || !c || !L || !L.walls.length) return null; const fy = u.type === 'pdf' ? 1 : -1;
  const vsegs = ulSegments(u).map(([a, b]) => [[a[0], fy * a[1]], [b[0], fy * b[1]]]); const { alle, maat } = ulMaat(key, tb); if (!vsegs.length || alle.length < 10) return null;
  const sch = u.type === 'pdf' ? [...new Set([...(u.scales || []), c.n || 50, 50])].filter((n) => n >= 5 && n <= 500).sort((a, b) => a - b).slice(0, 6).map((n) => ({ n, s: n * 25.4 / 72 })) : [...new Set([c.s || 1, 1, 1000, 10].map((v) => +v))].map((s) => ({ n: s, s }));
  let r = null; if (tb) { const cb = bb(bnrContours(key, tb).flatMap((q) => q.poly)); r = besteplek(await lijnPassing(maat, vsegs, sch), [(cb[0] + cb[2]) / 2, (cb[1] + cb[3]) / 2]); }
  if (!r) { const ab = bb(alle.flat()); r = besteplek(await lijnPassing(alle, vsegs, sch), [(ab[0] + ab[2]) / 2, (ab[1] + ab[3]) / 2]); }
  if (!r) return null;
  let rot = -Math.atan2(r.z[1], r.z[0]) * 180 / Math.PI; const kq = Math.round(rot / 90) * 90; if (Math.abs(rot - kq) < 0.02) rot = kq === -180 ? 180 : kq || 0;
  return { r, lig: { s: +r.s.toFixed(6), rot: +rot.toFixed(4), dx: Math.round(r.t[0]), dy: Math.round(r.t[1]), n: u.type === 'pdf' ? r.n : c.n } };
}
async function autoAlign(name, quiet) {
  if (ulLocked(name)) return null;
  const u = UL[name], c = P.underlays[name]; const key = UI.storey; const L = G.by[key];
  if (!u || !c || !L || !L.walls.length) { toast('Kies eerst een bouwlaag met wanden.'); return null; }
  const fy = u.type === 'pdf' ? 1 : -1; const raw = ulSegments(u); if (!raw.length) { toast('Geen lijnen gevonden in de onderlegger.'); return null; }
  toast('Automatisch uitlijnen…'); await new Promise((r) => setTimeout(r, 30));
  // doelwoning: gekozen bouwnummer, anders het bouwnummer dat in de tekening staat
  const tb = ulWoning(u, key);
  { const q = await ulPas(name, key, tb);
    if (q) {
      const { r, lig } = q; const bak = { s: c.s, rot: c.rot, dx: c.dx, dy: c.dy, st: c.st }; const pct = Math.round(100 * r.dek);
      UI.alCause = { act: 'Automatisch uitlijnen', info: `${pct}% van de wandlijnen teruggevonden; eerstvolgende andere plek ${Math.round(100 * r.ander)}%` };
      Object.assign(c, lig, { st: key, show: true }); delete c.los;
      persist(); renderPlan(); renderUL(); UI.ulBak = { name, bak }; const st = G.storeys.find((s) => s.key === key);
      toast(`Uitgelijnd op ${st ? st.name : 'deze bouwlaag'}: ${u.type === 'pdf' ? 'schaal 1:' + r.n + ' · ' : ''}rotatie ${(+c.rot).toFixed(2)}°${tb ? ' · woning ' + tb : ''} · ${pct}% van de wandlijnen teruggevonden${pct < 60 ? ' — controleer de ligging, een deel van de wanden staat anders op de tekening' : ''}`);
      return { ...r, pct, sure: true };
    } }
  // ruimere methode: ook als de tekening niet precies op schaal is (de wandlijnen moeten daarna wel kloppen)
  let crop = null; if (tb) { const cb = bb(bnrContours(key, tb).flatMap((q) => q.poly)); crop = [cb[0] - 1500, cb[1] - 1500, cb[2] + 1500, cb[3] + 1500]; }
  const { alle, maat } = ulMaat(key, tb); const msegs = !crop ? alle : alle.filter(([a, b]) => !(Math.max(a[0], b[0]) < crop[0] || Math.min(a[0], b[0]) > crop[2] || Math.max(a[1], b[1]) < crop[1] || Math.min(a[1], b[1]) > crop[3]));
  if (msegs.length < 10) { toast('Te weinig wanden op deze bouwlaag om op uit te lijnen.'); return null; }
  const mb = crop || bb(msegs.flat());
  // onderlegger-lijnen als vectoren v = (X, fy*Y)
  const vsegs = raw.map(([a, b]) => [[a[0], fy * a[1]], [b[0], fy * b[1]]]);
  // dominante richting van onderlegger en model
  const domAng = (ss) => { const h = new Float64Array(180); for (const [a, b] of ss) { const dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); if (!l) continue; h[((Math.round(Math.atan2(dy, dx) * 360 / Math.PI) % 180) + 180) % 180] += l; } let bi = 0; for (let i = 1; i < 180; i++) if (h[i] > h[bi]) bi = i; return bi * Math.PI / 360; };
  const am = domAng(msegs), av = domAng(vsegs);
  // schaalkandidaten
  let scales;
  if (u.type === 'pdf') { const ns = (u.scales && u.scales.length ? u.scales.slice(0, 2) : [c.n || 50, 50, 100]).filter((n, i, a) => n >= 5 && n <= 1000 && a.indexOf(n) === i); scales = ns.map((n) => ({ n, s: n * 25.4 / 72 })); }
  else { const ss = [...new Set([c.s || 1, 1, 1000, 10].map((v) => +v))]; scales = ss.map((s) => ({ s })); }
  // modelraster
  const span = Math.max(mb[2] - mb[0], mb[3] - mb[1]);
  const pdfB = bb(vsegs.flat());
  // modelranden-index voor fijn passen (ICP)
  const GC = 600; const gidx = new Map(); msegs.forEach((sg, i) => { const b = bb(sg); for (let gx = Math.floor(b[0] / GC); gx <= Math.floor(b[2] / GC); gx++) for (let gy = Math.floor(b[1] / GC); gy <= Math.floor(b[3] / GC); gy++) { const k = gx + ',' + gy; let a = gidx.get(k); if (!a) gidx.set(k, a = []); a.push(i); } });
  const nearest = (x, y, tol) => { let best = null, bd = tol; const gx = Math.floor(x / GC), gy = Math.floor(y / GC); for (let i = gx - 1; i <= gx + 1; i++) for (let j = gy - 1; j <= gy + 1; j++) { const a = gidx.get(i + ',' + j); if (!a) continue; for (const si of a) { const sg = msegs[si]; const [d, qx, qy] = segDist(x, y, sg[0][0], sg[0][1], sg[1][0], sg[1][1]); if (d < bd) { bd = d; best = [qx, qy]; } } } return best; };
  const results = [], cands = [];
  // passen: punt-op-lijn met afnemende tolerantie; score = aandeel meetpunten op een wand (binnen 40 mm)
  const icp = (sc, pts, z, t, tols, stride) => {
    for (const tol of tols) {
      const A = [], B = [];
      for (let i = 0; i < pts.length; i += stride) { const p = pts[i]; const x = z[0] * p[0] - z[1] * p[1] + t[0], y = z[1] * p[0] + z[0] * p[1] + t[1]; const q = nearest(x, y, tol); if (q) { A.push(p); B.push(q); } }
      if (A.length < 20) break;
      let pa = [0, 0], pb = [0, 0]; for (let i = 0; i < A.length; i++) { pa[0] += A[i][0]; pa[1] += A[i][1]; pb[0] += B[i][0]; pb[1] += B[i][1]; } pa = pa.map((v) => v / A.length); pb = pb.map((v) => v / A.length);
      let nr = 0, ni = 0, dd = 0; for (let i = 0; i < A.length; i++) { const ax = A[i][0] - pa[0], ay = A[i][1] - pa[1], bx = B[i][0] - pb[0], by = B[i][1] - pb[1]; nr += bx * ax + by * ay; ni += by * ax - bx * ay; dd += ax * ax + ay * ay; }
      let nz = [nr / dd, ni / dd]; const ns = Math.hypot(...nz); if (Math.abs(ns / sc.s - 1) > 0.03) nz = nz.map((v) => v * sc.s / ns);
      z = nz; t = [pb[0] - (z[0] * pa[0] - z[1] * pa[1]), pb[1] - (z[1] * pa[0] + z[0] * pa[1])];
    }
    let hit = 0, tot = 0; for (let i = 0; i < pts.length; i += stride) { const p = pts[i]; const x = z[0] * p[0] - z[1] * p[1] + t[0], y = z[1] * p[0] + z[0] * p[1] + t[1]; if (x < mb[0] - 500 || x > mb[2] + 500 || y < mb[1] - 500 || y > mb[3] + 500) continue; tot++; if (nearest(x, y, 40)) hit++; }
    hit *= stride; tot *= stride;
    return { z, t, hit, tot, score: hit * hit / Math.max(1, tot) };
  };
  for (const sc of scales) {
    const vspan = Math.max(pdfB[2] - pdfB[0], pdfB[3] - pdfB[1]) * sc.s; const res = Math.max(80, Math.ceil(Math.max(span, vspan) / 600 / 10) * 10); // raster per schaal
    const mx0 = mb[0] - 2 * res, my0 = mb[1] - 2 * res; const MW = Math.ceil((mb[2] - mb[0]) / res) + 4, MH = Math.ceil((mb[3] - mb[1]) / res) + 4;
    const mimg = rasterSegs(msegs, mx0, my0, res, MW, MH, 2.2);
    // meetpunten op de lijnen (elke ~250 mm in werkelijkheid), lange lijnen eerst
    const step = 250 / sc.s; const pts = []; const sorted = vsegs.map((g) => [g, Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1])]).filter((q) => q[1] * sc.s >= 300).sort((a, b) => b[1] - a[1]);
    for (const [g, l] of sorted) { const n = Math.max(1, Math.round(l / step)); for (let k = 0; k <= n; k++) pts.push([g[0][0] + (g[1][0] - g[0][0]) * k / n, g[0][1] + (g[1][1] - g[0][1]) * k / n]); if (pts.length > 25000) break; }
    const longSegs = sorted.slice(0, 20000).map((q) => q[0]);
    for (let k = 0; k < 4; k++) {
      const th = am - av + k * Math.PI / 2; const zr = sc.s * Math.cos(th), zi = sc.s * Math.sin(th);
      const T = (p) => [zr * p[0] - zi * p[1], zi * p[0] + zr * p[1]];
      const tsegs = longSegs.map(([a, b]) => [T(a), T(b)]); const tb = bb(tsegs.flat());
      const qx0 = tb[0] - 2 * res, qy0 = tb[1] - 2 * res; const QW = Math.ceil((tb[2] - tb[0]) / res) + 4, QH = Math.ceil((tb[3] - tb[1]) / res) + 4;
      if (QW > 3000 || QH > 3000) continue;
      const qimg = rasterSegs(tsegs, qx0, qy0, res, QW, QH, 2.2);
      const NW = p2(MW + QW), NH = p2(MH + QH); if (NW * NH > 4.2e6) continue;
      const ar = new Float64Array(NW * NH), ai = new Float64Array(NW * NH), br = new Float64Array(NW * NH), bi = new Float64Array(NW * NH);
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) ar[y * NW + x] = mimg[y * MW + x];
      for (let y = 0; y < QH; y++) for (let x = 0; x < QW; x++) br[y * NW + x] = qimg[y * QW + x];
      fft2(ar, ai, NW, NH, false); fft2(br, bi, NW, NH, false);
      for (let i = 0; i < NW * NH; i++) { const r = ar[i] * br[i] + ai[i] * bi[i], im = ai[i] * br[i] - ar[i] * bi[i]; ar[i] = r; ai[i] = im; }
      fft2(ar, ai, NW, NH, true);
      // beste verschuivingen (enkele toppen proberen)
      const peaks = []; for (let i = 0; i < NW * NH; i++) { const v = ar[i]; if (peaks.length < 5 || v > peaks[peaks.length - 1][0]) { peaks.push([v, i]); peaks.sort((a, b) => b[0] - a[0]); if (peaks.length > 5) peaks.pop(); } }
      for (const [, idx] of peaks.slice(0, 3)) {
        let dx = idx % NW, dy = Math.floor(idx / NW); if (dx > NW / 2) dx -= NW; if (dy > NH / 2) dy -= NH;
        const r0 = icp(sc, pts, [zr, zi], [mx0 - qx0 + dx * res, my0 - qy0 + dy * res], [400, 250, 150, 100], 6);
        cands.push({ sc, pts, longSegs, k, ...r0 });
      }
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  // alleen de beste kandidaten fijn passen (scheelt veel rekentijd)
  cands.sort((a, b) => b.score - a.score);
  for (const cd of cands.slice(0, 3)) { const r1 = icp(cd.sc, cd.pts, cd.z, cd.t, [60, 40, 25, 15, 15, 10], 2); results.push({ ...r1, n: cd.sc.n, k: cd.k, segs: cd.longSegs }); }
  // terugkoppeling: hoeveel van de modelwanden wordt door lijnen in de tekening gedekt?
  const mpts = []; for (const [a, b] of msegs) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.round(l / 200)); for (let k = 0; k <= n; k++) mpts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  const recall = (r) => {
    const gi = new Map(); const ts = [];
    for (const [a, b] of r.segs) { const A = [r.z[0] * a[0] - r.z[1] * a[1] + r.t[0], r.z[1] * a[0] + r.z[0] * a[1] + r.t[1]], B = [r.z[0] * b[0] - r.z[1] * b[1] + r.t[0], r.z[1] * b[0] + r.z[0] * b[1] + r.t[1]];
      if (Math.max(A[0], B[0]) < mb[0] || Math.min(A[0], B[0]) > mb[2] || Math.max(A[1], B[1]) < mb[1] || Math.min(A[1], B[1]) > mb[3]) continue; const i = ts.push([A, B]) - 1; const q = bb([A, B]);
      for (let gx = Math.floor(q[0] / GC); gx <= Math.floor(q[2] / GC); gx++) for (let gy = Math.floor(q[1] / GC); gy <= Math.floor(q[3] / GC); gy++) { const k = gx + ',' + gy; let l = gi.get(k); if (!l) gi.set(k, l = []); l.push(i); } }
    let h = 0; for (const [x, y] of mpts) { const l = gi.get(Math.floor(x / GC) + ',' + Math.floor(y / GC)); if (l && l.some((i) => segDist(x, y, ts[i][0][0], ts[i][0][1], ts[i][1][0], ts[i][1][1])[0] < 50)) h++; }
    return h / Math.max(1, mpts.length);
  };
  results.sort((a, b) => b.score - a.score);
  for (const r of results.slice(0, 6)) { r.rec = recall(r); r.score2 = r.score * r.rec * r.rec; }
  const top = results.slice(0, 6).sort((a, b) => b.score2 - a.score2);
  results.length = 0; results.push(...top);
  // fijn passen: schaal op de tekenschaal (bv. 1:50) en rotatie op een veelvoud van 90° vastzetten als het resultaat daar vlakbij ligt,
  // daarna de ligging zuiver op evenwijdige wandlijnen zetten (histogram van de afstand tussen PDF-lijnen en modelwanden)
  for (const r0 of top.slice(0, 3)) { let z = r0.z.slice(), t = r0.t.slice(); const M = (v, zz, tt) => [zz[0] * v[0] - zz[1] * v[1] + tt[0], zz[1] * v[0] + zz[0] * v[1] + tt[1]];
    const ctr = [(mb[0] + mb[2]) / 2, (mb[1] + mb[3]) / 2]; const sz = Math.hypot(...z); let ang = Math.atan2(z[1], z[0]); let s2 = sz;
    if (u.type === 'pdf') { const n0 = sz * 72 / 25.4; const nn = [10, 20, 25, 50, 100, 200, 250, 500].find((q) => Math.abs(n0 - q) / q < 0.015); if (nn) s2 = nn * 25.4 / 72; }
    const kq = Math.round(ang / (Math.PI / 2)); if (Math.abs(ang - kq * Math.PI / 2) < 0.25 * Math.PI / 180) ang = kq * Math.PI / 2;
    // om het midden van de woning: dat punt blijft liggen
    const det = z[0] * z[0] + z[1] * z[1]; const rx = ctr[0] - t[0], ry = ctr[1] - t[1]; const v0 = [(z[0] * rx + z[1] * ry) / det, (-z[1] * rx + z[0] * ry) / det];
    const z2 = [s2 * Math.cos(ang), s2 * Math.sin(ang)]; t = [ctr[0] - (z2[0] * v0[0] - z2[1] * v0[1]), ctr[1] - (z2[1] * v0[0] + z2[0] * v0[1])]; z = z2;
    const e1 = [Math.cos(am), Math.sin(am)], e2 = [-e1[1], e1[0]]; const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
    const inB = (p) => p[0] > mb[0] - 300 && p[0] < mb[2] + 300 && p[1] > mb[1] - 300 && p[1] < mb[3] + 300;
    const ms = msegs.filter(([a, b]) => inB(a) || inB(b)).map(([a, b]) => ({ a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]) })).filter((q) => q.l > 250);
    let moved = [0, 0];
    for (const win of [250, 40]) {
      for (const [ax, nrm] of [[e1, e2], [e2, e1]]) {
        const h = new Map(); let tot = 0;
        const mpar = ms.filter((q) => Math.abs(dot([q.b[0] - q.a[0], q.b[1] - q.a[1]], nrm)) < 0.01 * q.l).map((q) => { const u0 = dot(q.a, ax), u1 = dot(q.b, ax); return { lo: Math.min(u0, u1), hi: Math.max(u0, u1), o: (dot(q.a, nrm) + dot(q.b, nrm)) / 2 }; });
        for (const g of vsegs) { const a = M(g[0], z, t), b = M(g[1], z, t); const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 300 || !(inB(a) || inB(b))) continue;
          if (Math.abs(dot([b[0] - a[0], b[1] - a[1]], nrm)) > 0.015 * l) continue; const u0 = dot(a, ax), u1 = dot(b, ax), lo = Math.min(u0, u1), hi = Math.max(u0, u1), o = (dot(a, nrm) + dot(b, nrm)) / 2;
          for (const m of mpar) { const ov = Math.min(hi, m.hi) - Math.max(lo, m.lo); if (ov < 150) continue; const d = m.o - o; if (Math.abs(d) > win) continue; const k2 = Math.round(d / 2); h.set(k2, (h.get(k2) || 0) + ov); tot += ov; } }
        let best = 0, bw = 0; for (const [k2] of h) { let w = 0; for (let j = -2; j <= 2; j++) w += (h.get(k2 + j) || 0) * (j === 0 ? 1 : 0.5); if (w > bw) { bw = w; best = k2 * 2; } }
        if (bw > 1500) { t = [t[0] + nrm[0] * best, t[1] + nrm[1] * best]; moved = [moved[0] + nrm[0] * best, moved[1] + nrm[1] * best]; }
      }
    }
    r0.fine = { ds: +((s2 / sz - 1) * 100).toFixed(3), dx: Math.round(moved[0]), dy: Math.round(moved[1]) }; r0.z = z; r0.t = t; r0.dek = dekkingBij(maat, vsegs, z, t); }
  const r0 = top.slice(0, 3).sort((a, b) => b.dek - a.dek)[0];
  if (!r0 || r0.hit < 30 || r0.dek < MINDEK) {
    if (!quiet) toast(`Automatisch uitlijnen lukte niet: deze tekening past niet goed op ${tb ? 'woning ' + tb + ' op ' : ''}deze bouwlaag${r0 ? ` (${Math.round(r0.dek * 100)}% van de wandlijnen teruggevonden)` : ''}. Kies de juiste woning, bouwlaag of pagina, of lijn uit met 2 punten.`);
    return null;
  }
  const bak = { s: c.s, rot: c.rot, dx: c.dx, dy: c.dy, st: c.st };
  UI.alCause = { act: 'Automatisch uitlijnen', info: `${Math.round(100 * r0.dek)}% van de wandlijnen teruggevonden (ruimere methode); ${results.length} kandidaten${r0.fine ? `; fijn passen: schaal ${r0.fine.ds}%, verschoven ${r0.fine.dx}/${r0.fine.dy} mm` : ''}` };
  c.s = +Math.hypot(...r0.z).toFixed(6); c.rot = +(-Math.atan2(r0.z[1], r0.z[0]) * 180 / Math.PI).toFixed(4); c.dx = Math.round(r0.t[0]); c.dy = Math.round(r0.t[1]); c.st = key; c.show = true; delete c.los;
  if (u.type === 'pdf') { const n = c.s / (25.4 / 72); const nn = [10, 20, 25, 50, 100, 200, 250, 500].find((q) => Math.abs(n - q) / q < 0.015); if (nn) c.n = nn; }
  persist(); renderPlan(); renderUL();
  const pct = Math.round(100 * r0.dek); const st = G.storeys.find((s) => s.key === key);
  const second = top.find((q) => q !== r0 && q.dek != null && (Math.abs(q.t[0] - r0.t[0]) > 500 || Math.abs(q.t[1] - r0.t[1]) > 500 || q.k !== r0.k));
  const sure = !second || second.dek < r0.dek * 0.8;
  UI.ulBak = { name, bak };
  toast(`Uitgelijnd op ${st ? st.name : 'deze bouwlaag'}: ${u.type === 'pdf' ? 'schaal ≈ 1:' + (c.n || (c.s / (25.4 / 72)).toFixed(1)) + ' · ' : ''}rotatie ${(+c.rot).toFixed(2)}°${tb ? ' · woning ' + tb : ''} · ${pct}% van de wandlijnen teruggevonden${sure ? '' : ' — controleer het resultaat, er was een tweede mogelijke plek'}`);
  return { ...r0, pct, sure };
}

/* ---------- bouwnummer-contour en 3D-box ---------- */
// bovenkant van een bouwlaag: het peil van de bouwlaag erboven, bij een woning die op die plek (dus niet van het gebouwdeel ernaast)
function storeyTop(key, bnr) {
  const s = G.storeys.find((q) => q.key === key), hoger = G.storeys.filter((n) => n.elev - s.elev > 1800 && n.elev - s.elev < 6000), rs = bnr ? G.by[key].spaces.filter((q) => q.bnr === bnr && !q.gbo) : [];
  if (!rs.length) return hoger.length ? hoger[0].elev : s.elev + 3000;
  const g = rs.reduce((a, q) => (polyArea(q.poly) > polyArea(a.poly) ? q : a)), x = (g.bb[0] + g.bb[2]) / 2, y = (g.bb[1] + g.bb[3]) / 2, n = hoger.find((q) => laagGeldt(q, x, y)), top = n ? n.elev : s.elev + 3000;
  return n && ruimteAfstand(n, x, y) < Infinity ? top : Math.max(top, ...rs.map((q) => (q.z1 ?? 0) + 300)); // geen ruimtes erboven: dan loopt de wand door tot het dak
}
function bnrContours(key, bnr) {
  const ck = key + '|' + bnr; if (BOXC.has(ck)) return BOXC.get(ck);
  const L = G.by[key]; let res = [];
  const s0 = G.storeys.find((s) => s.key === key) || { elev: 0 };
  if (L) {
    const gb = L.spaces.filter((s) => s.gbo && s.bnr === bnr);
    if (gb.length) res = gb.map((s) => ({ poly: s.poly.map(([x, y]) => [Math.round(x), Math.round(y)]), z0: s.z0 ?? s0.elev, z1: s.z1 ?? storeyTop(key, bnr), src: 'GBO-contour' }));
    else {
      const rs = L.spaces.filter((s) => !s.gbo && s.bnr === bnr);
      if (rs.length) {
        // ruimtes samenvoegen tot één omtrek: binnenwanden tussen de ruimtes dichten (sluiten met ca. 20 cm)
        const b = bb(rs.flatMap((s) => s.poly)); const res2 = 25, M = 600; const x0 = b[0] - M, y0 = b[1] - M;
        const W = Math.ceil((b[2] - b[0] + 2 * M) / res2), H = Math.ceil((b[3] - b[1] + 2 * M) / res2); const N = Math.max(W, H);
        let cv; try { cv = new OffscreenCanvas(N, N); } catch { cv = document.createElement('canvas'); cv.width = N; cv.height = N; }
        const c = cv.getContext('2d'); c.fillStyle = '#000'; c.beginPath();
        for (const s of rs) s.poly.forEach((p, i) => { const px = (p[0] - x0) / res2, py = (p[1] - y0) / res2; if (i) c.lineTo(px, py); else c.moveTo(px, py); });
        c.fill('nonzero');
        const a = c.getImageData(0, 0, N, N).data; let f = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) f[i] = a[i * 4 + 3] > 100 ? 1 : 0;
        const R = Math.round(200 / res2);
        const grow = (src, on) => { const o = src.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (src[k] !== on && (src[k - 1] === on || src[k + 1] === on || src[k - N] === on || src[k + N] === on || src[k - N - 1] === on || src[k - N + 1] === on || src[k + N - 1] === on || src[k + N + 1] === on)) o[k] = on; } return o; };
        for (let r = 0; r < R; r++) f = grow(f, 1); for (let r = 0; r < R; r++) f = grow(f, 0);
        // losse delen (bijv. berging elders) elk een eigen omtrek
        const lab = new Int32Array(N * N); let nl = 0;
        for (let k0 = 0; k0 < N * N; k0++) { if (!f[k0] || lab[k0]) continue; nl++; const st = [k0]; lab[k0] = nl; let cnt = 0; const part = new Uint8Array(N * N);
          while (st.length) { const k = st.pop(); part[k] = 1; cnt++; for (const q of [k - 1, k + 1, k - N, k + N]) if (q >= 0 && q < N * N && f[q] && !lab[q]) { lab[q] = nl; st.push(q); } }
          if (cnt * res2 * res2 < 1e6) continue;
          const poly = rdp(traceMask(part, N).map(([i, j]) => [Math.round(x0 + i * res2), Math.round(y0 + j * res2)]), res2 * 1.5);
          if (poly.length >= 3) res.push({ poly, z0: Math.min(...rs.map((s) => s.z0 ?? s0.elev)), z1: Math.max(...rs.map((s) => s.z1 ?? storeyTop(key, bnr))), src: 'ruimtes samengevoegd' });
        }
      }
    }
  }
  for (const r of res) { if (!(r.z1 - r.z0 > 1500)) { r.z0 = s0.elev; r.z1 = storeyTop(key, bnr); } }
  BOXC.set(ck, res); return res;
}
function allBoxes(filter) { // [{st,bnr,poly,z0,z1,src}]
  const out = [];
  for (const s of G.storeys) { const L = G.by[s.key]; if (!L) continue; const bs = [...new Set(L.spaces.filter((q) => q.bnr).map((q) => q.bnr))];
    for (const b of bs) { if (filter && !filter(s.key, b)) continue; for (const c of bnrContours(s.key, b)) out.push({ st: s.key, bnr: b, ...c }); } }
  return out;
}
function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return Math.abs(a) / 2; }
// driehoeken van een (concave) veelhoek via oorknippen
function earcut2(p) {
  const n = p.length; if (n < 3) return []; let A = 0; for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; A += p[i][0] * q[1] - q[0] * p[i][1]; }
  const idx = [...Array(n).keys()]; if (A < 0) idx.reverse(); const tri = []; let g = 0;
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (idx.length > 3 && g++ < 5000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length]; const a = p[ia], b = p[ib], c = p[ic];
      if (cr(a, b, c) <= 0) continue; let inside = false;
      for (const j of idx) { if (j === ia || j === ib || j === ic) continue; const q = p[j]; if (cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0) { inside = true; break; } }
      if (inside) continue; tri.push(ia, ib, ic); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) { for (let i = 1; i < idx.length - 1; i++) tri.push(idx[0], idx[i], idx[i + 1]); return tri; }
  }
  if (idx.length === 3) tri.push(idx[0], idx[1], idx[2]); return tri;
}
// kleinste omsluitende rechthoek: richting (u), lengte en dikte
function hull2(P) { const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p; const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up); }
function minRect2(poly) { const H = hull2(poly); let best = null;
  for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
    let u0 = Infinity, u1 = -Infinity, n0 = Infinity, n1 = -Infinity; for (const p of H) { const u = p[0] * ux + p[1] * uy, n = -p[0] * uy + p[1] * ux; if (u < u0) u0 = u; if (u > u1) u1 = u; if (n < n0) n0 = n; if (n > n1) n1 = n; }
    const A = (u1 - u0) * (n1 - n0); if (!best || A < best.A) best = { A, ux, uy, u0, u1, n0, n1 }; }
  if (!best) return { len: 0, t: 0, ux: 1, uy: 0 };
  if (best.u1 - best.u0 < best.n1 - best.n0) { const { ux, uy } = best; return { len: best.n1 - best.n0, t: best.u1 - best.u0, ux: -uy, uy: ux }; }
  return { len: best.u1 - best.u0, t: best.n1 - best.n0, ux: best.ux, uy: best.uy }; }
// halfvlak-knip: houd punten met s*(p·u) >= s*c
function clipHalf(P, ux, uy, c, s) { const out = []; const f = (p) => s * (p[0] * ux + p[1] * uy - c);
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; const fa = f(a), fb = f(b); if (fa >= 0) out.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); } }
  return out; }
// wand in stukken knippen rond kozijnsparingen (in de lengterichting van de wand)
function v3WallPieces(w, z0, z1, cuts) {
  const whole = [{ poly: w.poly, z0, z1 }]; if (!cuts.length || !(z1 > z0)) return whole;
  const r = w.r3 || (w.r3 = minRect2(w.poly)); if (r.len < 200) return whole; const ux = r.ux, uy = r.uy;
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const p of w.poly) { const u = p[0] * ux + p[1] * uy, n = -p[0] * uy + p[1] * ux; if (u < a0) a0 = u; if (u > a1) a1 = u; if (n < b0) b0 = n; if (n > b1) b1 = n; }
  const wb = w.bb || bb(w.poly); const cs = [];
  for (const c of cuts) {
    if (c.b[2] < wb[0] - 400 || c.b[0] > wb[2] + 400 || c.b[3] < wb[1] - 400 || c.b[1] > wb[3] + 400) continue;
    if (!(c.z1 > z0 + 10 && c.z0 < z1 - 10)) continue; if (Math.abs(c.r.ux * ux + c.r.uy * uy) < 0.95) continue;
    let ca = Infinity, cb = -Infinity, n0 = Infinity, n1 = -Infinity; for (const p of c.poly) { const u = p[0] * ux + p[1] * uy, n = -p[0] * uy + p[1] * ux; if (u < ca) ca = u; if (u > cb) cb = u; if (n < n0) n0 = n; if (n > n1) n1 = n; }
    const tl = c.tol ?? 300; if (!(cb > a0 + 5 && ca < a1 - 5 && n1 > b0 - tl && n0 < b1 + tl)) continue;
    cs.push({ ua: Math.max(ca, a0), ub: Math.min(cb, a1), z0: Math.max(c.z0, z0), z1: Math.min(c.z1, z1) });
  }
  if (!cs.length) return whole;
  const xs = [...new Set([a0, a1, ...cs.flatMap((c) => [c.ua, c.ub])].map((v) => Math.round(v * 10) / 10))].sort((p, q) => p - q);
  const segs = [];
  for (let i = 0; i + 1 < xs.length; i++) { const p = xs[i], q = xs[i + 1]; if (q - p < 1) continue; const m = (p + q) / 2;
    const cov = cs.filter((c) => c.ua <= m && c.ub >= m).map((c) => [c.z0, c.z1]).sort((x, y) => x[0] - y[0]);
    const solid = []; let z = z0; for (const [c0, c1] of cov) { if (c0 > z + 1) solid.push([z, Math.min(c0, z1)]); z = Math.max(z, c1); } if (z < z1 - 1) solid.push([z, z1]);
    const sig = solid.map((s) => s[0].toFixed(0) + '-' + s[1].toFixed(0)).join(',');
    if (segs.length && segs[segs.length - 1].sig === sig) segs[segs.length - 1].q = q; else segs.push({ p, q, sig, solid }); }
  if (segs.length === 1 && segs[0].solid.length === 1 && segs[0].solid[0][0] <= z0 + 1 && segs[0].solid[0][1] >= z1 - 1) return whole;
  const out = [];
  for (const s of segs) { if (!s.solid.length) continue; let P = w.poly; if (s.p > a0 + 0.5) P = clipHalf(P, ux, uy, s.p, 1); if (s.q < a1 - 0.5 && P.length) P = clipHalf(P, ux, uy, s.q, -1); if (P.length < 3) continue;
    for (const [q0, q1] of s.solid) if (q1 - q0 > 1) out.push({ poly: P, z0: q0, z1: q1 }); }
  return out;
}
/* ---------- 3D-weergave (WebGL, zonder bibliotheek) ---------- */
const V3 = { on: false, yaw: -0.7, pitch: 0.6, dist: 30000, cx: 0, cy: 0, cz: 0, tx: 0, ty: 0, tz: 0, gl: null, prog: null, hide: new Map(), shapes: new Map(), show: { box: 1, walls: 1, opts: 1, items: 1 } };
const V3ST = { blijft: [0x1e / 255, 0x8a / 255, 0x3e / 255], nieuw: [200 / 255, 21 / 255, 138 / 255], vervalt: [217 / 255, 28 / 255, 28 / 255] }; // zelfde statuskleuren als de legenda
function v3Init() {
  if (V3.gl) return V3.gl; const cv = $('#v3d'); const gl = cv.getContext('webgl', { antialias: true, alpha: false }); if (!gl) return null;
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram();
  // o = plaats, g = schaal, r = draaiing om de z-as (cos, sin), st = statuskleur voor het afdekraam (kleur met alfa 2), mx = hoe sterk de statuskleur ook over de rest gaat, hl = geselecteerd
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec3 p;attribute vec3 n;attribute vec4 c;uniform mat4 m;uniform vec3 o;uniform float g;uniform vec2 r;uniform vec3 st;uniform float mx;varying vec3 vn;varying vec4 vc;void main(){gl_Position=m*vec4(g*(r.x*p.x-r.y*p.y)+o.x,g*(r.y*p.x+r.x*p.y)+o.y,g*p.z+o.z,1.0);vn=vec3(r.x*n.x-r.y*n.y,r.y*n.x+r.x*n.y,n.z);vc=c.a>1.5?vec4(st,1.0):vec4(mix(c.rgb,st,mx),c.a);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec3 vn;varying vec4 vc;uniform float lit;uniform float hl;void main(){float d=lit>0.5?0.62+0.38*abs(dot(normalize(vn+vec3(0.0,0.0,0.0001)),normalize(vec3(0.35,0.55,0.75)))):1.0;gl_FragColor=vec4(mix(vc.rgb*d,vec3(1.0,0.69,0.0),hl*0.6),max(vc.a,hl*0.6));}'));
  gl.linkProgram(pr); V3.gl = gl; V3.prog = pr; V3.U = {}; for (const u of ['m', 'o', 'g', 'r', 'st', 'mx', 'lit', 'hl']) V3.U[u] = gl.getUniformLocation(pr, u); V3.A = ['p', 'n', 'c'].map((a) => gl.getAttribLocation(pr, a)); return gl;
}
// driehoeksnet (x, y, z per punt; y omhoog in beeld) met vlakke normalen in een lijst van 10 getallen per punt
function v3Tri(m, c, list, sy = 1) { for (let i = 0; i + 8 < m.length; i += 9) { const ax = m[i], ay = sy * m[i + 1], az = m[i + 2], bx = m[i + 3], by = sy * m[i + 4], bz = m[i + 5], cx = m[i + 6], cy = sy * m[i + 7], cz = m[i + 8];
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue; nx /= l; ny /= l; nz /= l;
  list.push(ax, ay, az, nx, ny, nz, ...c, bx, by, bz, nx, ny, nz, ...c, cx, cy, cz, nx, ny, nz, ...c); } }
/* vorm van een elektrapunt: het object uit de bibliotheek (zelfde als in de IFC-export), één keer in het geheugen en per punt geplaatst.
   Het afdekraam en de inbouwdoos krijgen de statuskleur (bestaand, nieuw, vervalt), het binnenwerk de eigen kleuren. */
function v3Shape(sym, staand) {
  const lb = libItem(sym); const key = lb ? sym + (staand ? '|v' : '') + '|' + lb.lib.name + '|' + lb.it.rep : 'blokje'; let S = V3.shapes.get(key); if (S) return S; // zonder bibliotheek (nog niet ingelezen): een blokje
  const gl = V3.gl; const list = []; const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; let delen = [];
  if (lb) { try { if (!lb.lib.vorm3d) Object.defineProperty(lb.lib, 'vorm3d', { value: window.__ifcVorm(lb.lib), enumerable: false }); delen = lb.lib.vorm3d.get(lb.it.rep) || []; } catch { delen = []; } }
  const maat = delen.map((d) => { const q = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < d.tri.length; i++) { const k = i % 3; if (d.tri[i] < q[k]) q[k] = d.tri[i]; if (d.tri[i] > q[k + 3]) q[k + 3] = d.tri[i]; } return q; });
  // het grootste zichtbare deel (afdekraam, behuizing) toont de status
  let kap = -1, ka = 0; delen.forEach((d, i) => { if (d.naam === 'doos') return; const q = maat[i]; const s = [q[3] - q[0], q[4] - q[1], q[5] - q[2]].sort((x, y) => y - x); if (s[0] * s[1] > ka * 1.001) { ka = s[0] * s[1]; kap = i; } });
  delen.forEach((d, i) => { const c = i === kap || d.naam === 'doos' ? [0, 0, 0, 2] : [...(d.kleur || [0.93, 0.93, 0.91]), 1]; const t = staand ? Array.from(d.tri, (_, j) => (j % 3 === 0 ? -d.tri[j + 2] : j % 3 === 2 ? d.tri[j - 2] : d.tri[j])) : d.tri; v3Tri(t, c, list); });
  if (!list.length) { const s = 60, P = [[-s, -s], [s, -s], [s, s], [-s, s]], t = []; for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) for (const z of [-s, s]) t.push(...P[i], z, ...P[j], z, ...P[k], z); for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4]; t.push(...p, -s, ...q, -s, ...q, s, ...p, -s, ...q, s, ...p, s); } v3Tri(t, [0, 0, 0, 2], list); }
  for (let i = 0; i < list.length; i += 10) for (let k = 0; k < 3; k++) { if (list[i + k] < b[k]) b[k] = list[i + k]; if (list[i + k] > b[k + 3]) b[k + 3] = list[i + k]; }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
  S = { b: buf, n: list.length / 10, bb: b, mt: Math.max(60, Math.min(b[3] - b[0], Math.max(b[4] - b[1], b[5] - b[2]))), blokje: !delen.length }; V3.shapes.set(key, S); return S;
}
/* ---------- verkooptekening op de vloer (3D) ----------
   Het blad wordt binnen de omtrek van de woning op de vloer gelegd, op dezelfde ligging als in de plattegrond. */
// bovenkant van de afgewerkte vloer in een woning: het peil van de bouwlaag, of de vloer als die in het model iets hoger ligt
function v3VloerZ(k, polys) { const s = G.storeys.find((q) => q.key === k), L = G.by[k]; let z = s.elev; const p = polys[0]; if (!p) return z; const b = bb(p), m = []; for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) { const x = b[0] + (b[2] - b[0]) * i / 6, y = b[1] + (b[3] - b[1]) * j / 6; if (pip(x, y, p)) m.push([x, y]); }
  for (const f of L.slabs || []) if (f.z1 > z && f.z1 < s.elev + 250 && m.some(([x, y]) => pip(x, y, f.poly))) z = f.z1; return z; }
function v3Bladen(keys, bnr) {
  const uit = []; if (V3.show.pdf === 0) return uit;
  for (const u of Object.values(UL)) { const c = P.underlays[u.name]; if (!c || !c.show || (c.linked && !(bnr && c.pb && c.pb[bnr] === (c.page || 1)))) continue;
    for (const k of keys) { const l = ulLig(c, k), L = G.by[k]; if (!l || !L) continue;
      let polys = (bnr ? [bnr] : [...new Set(L.spaces.filter((q) => q.bnr).map((q) => q.bnr))]).flatMap((b) => bnrContours(k, b).map((q) => q.poly)); if (!polys.length && L.walls.length) polys = [hull2(L.walls.flatMap((w) => w.poly))]; if (!polys.length) continue;
      uit.push({ u, c, l, k, polys, z: v3VloerZ(k, polys) + 8 }); } }
  return uit;
}
// uitsnede van het blad als textuur; eenmalig per blad, bladzijde en ligging
function v3Textuur(u, vak) {
  V3.tex ||= new Map(); const key = [u.url, ...vak.map((v) => Math.round(v))].join('|'); let t = V3.tex.get(key); if (t) { t.t = performance.now(); return t; }
  const gl = V3.gl; t = { tex: null, t: performance.now() }; V3.tex.set(key, t);
  if (V3.tex.size > 6) { const [k0, o] = [...V3.tex].filter(([k]) => k !== key).sort((a, b) => a[1].t - b[1].t)[0]; if (o.tex) gl.deleteTexture(o.tex); V3.tex.delete(k0); }
  const img = new Image(); img.onload = () => {
    if (!V3.tex.has(key)) return; const [x0, y0, x1, y1] = vak, sx = img.naturalWidth / u.w, sy = img.naturalHeight / u.h; const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), pot = (n) => Math.min(max, p2(Math.ceil(n * 0.8)));
    const cv = document.createElement('canvas'); cv.width = pot((x1 - x0) * sx); cv.height = pot((y1 - y0) * sy); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high';
    const fx = cv.width / (x1 - x0), fy = cv.height / (y1 - y0); g.drawImage(img, -x0 * fx, -y0 * fy, u.w * fx, u.h * fy);
    t.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); cv.width = cv.height = 0;
    for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, v);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); v3Draw(); };
  img.src = u.url; return t;
}
function v3BladProg() { const gl = V3.gl; if (V3.prog2) return V3.prog2; const sh = (t, src) => { const q = gl.createShader(t); gl.shaderSource(q, src); gl.compileShader(q); return q; }; const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec3 p;attribute vec2 uv;uniform mat4 m;varying highp vec2 t;void main(){gl_Position=m*vec4(p,1.0);t=uv;}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying highp vec2 t;uniform sampler2D s;void main(){gl_FragColor=vec4(texture2D(s,t).rgb,1.0);}')); gl.linkProgram(pr);
  return (V3.prog2 = { pr, m: gl.getUniformLocation(pr, 'm'), s: gl.getUniformLocation(pr, 's'), p: gl.getAttribLocation(pr, 'p'), uv: gl.getAttribLocation(pr, 'uv') }); }
function v3Scene() {
  const tri = { o: [], t: [] }, lines = [], inst = [], els = new Map();
  const col = (h, a = 1) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, a];
  const keys = []; let crop = null; const bnr = UI.bnr;
  if (bnr) { for (const s of G.storeys) if (bnrContours(s.key, bnr).length) keys.push(s.key); if (V3.show.laag && keys.length > 1) keys.splice(0, keys.length, keys.includes(UI.storey) ? UI.storey : keys[0]); if (!keys.length) keys.push(UI.storey);
    const pts = keys.flatMap((k) => bnrContours(k, bnr).flatMap((c) => c.poly)); if (pts.length) { const b = bb(pts); crop = [b[0] - 2500, b[1] - 2500, b[2] + 2500, b[3] + 2500]; } }
  else keys.push(UI.storey);
  const inCrop = (b) => !crop || !(b[2] < crop[0] || b[0] > crop[2] || b[3] < crop[1] || b[1] > crop[3]);
  const prism = (poly, z0, z1, c, list, edge) => {
    if (poly.length < 3 || z1 <= z0) return; const P2 = poly.map(([x, y]) => [x, -y]); const t = earcut2(P2);
    for (let i = 0; i < t.length; i += 3) for (const z of [z0, z1]) for (const k of [t[i], t[i + 1], t[i + 2]]) list.push(P2[k][0], P2[k][1], z, 0, 0, 1, ...c);
    for (let i = 0; i < P2.length; i++) { const a = P2[i], b = P2[(i + 1) % P2.length]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; const nx = dy / l, ny = -dx / l;
      for (const [x, y, z] of [[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]]) list.push(x, y, z, nx, ny, 0, ...c);
      if (edge) { lines.push(a[0], a[1], z0, 0, 0, 1, ...edge, b[0], b[1], z0, 0, 0, 1, ...edge, a[0], a[1], z1, 0, 0, 1, ...edge, b[0], b[1], z1, 0, 0, 1, ...edge, a[0], a[1], z0, 0, 0, 1, ...edge, a[0], a[1], z1, 0, 0, 1, ...edge); } }
  };
  // element vastleggen: welke driehoeken horen erbij, zodat het aan te klikken, te markeren en te verbergen is
  const element = (key, sel, fn) => { if (V3.hide.has(key)) return; const a = tri.o.length, b = tri.t.length; fn(); let e = els.get(key); if (!e) els.set(key, e = { key, sel, r: [] }); if (tri.o.length > a) e.r.push(['o', a / 10, (tri.o.length - a) / 10]); if (tri.t.length > b) e.r.push(['t', b / 10, (tri.t.length - b) / 10]); };
  // elektrapunt: vorm uit de bibliotheek op zijn plek, voorkant van de wand af
  const punt = (key, sel, sym, x, y, z, dx, dy, st, mx = 0, staand = false) => { if (V3.hide.has(key) || x == null) return; if (!els.has(key)) els.set(key, { key, sel, r: [] }); const l = Math.hypot(dx || 0, dy || 0); const c = l ? dy / l : -1, s = l ? dx / l : 0; inst.push({ key, sel, S: v3Shape(sym, staand), x, y: -y, z, c, s, st, mx }); };
  const seen = new Set(), bladen = v3Bladen(keys, bnr);
  // sparingen voor kozijnen in de wanden: openingen, deuren/ramen en kozijnonderdelen
  const cuts = [];
  if (V3.show.walls) for (const s of G.storeys) { const L = G.by[s.key]; if (!L) continue;
    const add = (poly, z0, z1) => { if (!poly || poly.length < 3 || !(z1 > z0)) return; const b = bb(poly); if (!inCrop(b)) return; const r = minRect2(poly); if (r.len < 150 || r.len < r.t * 1.4) return; cuts.push({ poly, z0, z1, b, r }); };
    for (const p of L.openings || []) if (p.z0 != null) add(p, p.z0, p.z1);
    if (!(L.facade || []).length) for (const d of L.doors || []) add(d.poly, d.z0, d.z1);
    for (const fa of L.facade || []) if (fa.c === 'g' || fa.c === 'k' || fa.c === 'd') { const pts = fa.parts.flatMap((q) => q.poly); add(hull2(pts), fa.z0, fa.z1); } }
  // te verwijderen wanddelen: het gat echt uit de wand halen, het vervallen deel staat er doorschijnend rood in
  if (V3.show.walls && V3.show.opts) for (const o of P.options) if (o.kind === 'demo' && (!bnr || o.bnr === bnr)) { const s = G.storeys.find((q) => q.key === o.st); if (!s) continue; const dz = demoZ(o), poly = demoPoly(o); cuts.push({ poly, z0: s.elev + dz.zb - (dz.zb ? 0 : 60), z1: s.elev + dz.zt + (dz.part && o.zt != null ? 0 : 400), b: bb(poly), r: { ux: -o.ny, uy: o.nx }, tol: -5 }); }
  // verwijderde deuren: de deur zelf doorschijnend rood, het dichtgezette deurgat in de kleur van nieuw
  const weg = new Set(); if (V3.show.opts) for (const o of P.options) if (o.kind === 'doorrm' && (!bnr || o.bnr === bnr)) { const d = doorByKey(o.st, o.ref); if (d) weg.add(d.src + '|' + d.id); }
  // verplaatste deuren: op de nieuwe plek een gat in de wand, de oude deur rood
  if (V3.show.opts) for (const s of G.storeys) for (const q of deurenWeg(s.key)) { if (bnr && q.o.bnr !== bnr) continue; for (const d of G.by[s.key].doors || []) if (d === q.d || deurMee(s.key, d.poly)) weg.add(d.src + '|' + d.id); for (const [a, b] of q.gat) { const poly = strookPoly(q, a, b, 60); cuts.push({ poly, z0: s.elev - 60, z1: Math.max(s.elev + 1800, q.d.z1) + 30, b: bb(poly), r: { ux: q.fr.t[0], uy: q.fr.t[1] }, tol: -5 }); } }
  const byRef = new Map(); if (V3.show.opts) for (const o of P.options) if (o.ref) byRef.set(o.ref, o);
  for (const k of keys) {
    const L = G.by[k]; const st = G.storeys.find((s) => s.key === k); const top = storeyTop(k, bnr);
    if (V3.show.floors !== 0) for (const f of L.slabs || []) { if (!inCrop(f.bb)) continue; const poly = crop ? clipRect(f.poly, crop) : f.poly; if (poly.length >= 3) element('s|' + f.src + '|' + f.id, { g: { t: 's', soort: 'Vloer', naam: f.name, src: f.src, id: f.id, z0: f.z0 - st.elev, z1: f.z1 - st.elev }, st: k }, () => prism(poly, f.z0, f.z1, col('#c9b79c'), tri.o)); }
    if (V3.show.walls) for (const w of L.walls) { if (seen.has(w) || !inCrop(w.bb)) continue; seen.add(w); const wz0 = Math.max(w.z0 ?? st.elev, st.elev - 400), wz1 = Math.min(w.z1 ?? top, top);
      element('w|' + w.src + '|' + w.id, { w, st: k }, () => { for (const pc of v3WallPieces(w, wz0, wz1, cuts)) prism(pc.poly, pc.z0, pc.z1, col(w.ext ? '#b9bfc4' : '#d6dadd'), tri.o); }); }
    for (const fa of L.facade || []) { if (!inCrop(fa.bb)) continue; if (crop && fa.c === 'h') { const x = (fa.bb[0] + fa.bb[2]) / 2, y = (fa.bb[1] + fa.bb[3]) / 2; if (x < crop[0] || x > crop[2] || y < crop[1] || y > crop[3]) continue; } // hekwerk van de buren steekt anders los in beeld
      const isK = fa.c === 'k' || fa.c === 'g' || fa.c === 'd'; if (isK ? V3.show.kozijn === 0 : V3.show.gevel === 0) continue;
      const rood = weg.has(fa.src + '|' + fa.id);
      const c = rood ? col('#d91c1c', 0.45) : fa.c === 'g' ? col('#7fb8de', 0.35) : fa.c === 'd' ? col('#efe9dc') : fa.c === 'h' ? col('#3b4147') : fa.c === 'f' ? col(/bamboe|hout/i.test(fa.name) ? '#b08a55' : '#8d969d') : col('#4a535b');
      const dr = fa.id != null && (L.doors || []).find((d) => d.id === fa.id && d.src === fa.src && d.t === 'd');
      element('f|' + fa.src + '|' + fa.id, dr ? { d: dr.key, st: k } : { g: { t: 'f', soort: { k: 'Kozijn', g: 'Glas', d: 'Deur', h: 'Hekwerk', f: 'Gevelelement' }[fa.c], naam: fa.name, src: fa.src, id: fa.id, z0: fa.z0 - st.elev, z1: fa.z1 - st.elev }, st: k }, () => {
        for (const pt of fa.parts) { const cc = pt.perf && !rood ? [c[0], c[1], c[2], 0.62] : c; const list = cc[3] < 1 ? tri.t : tri.o; if (pt.mesh) v3Tri(pt.mesh, cc, list, -1); else prism(pt.poly, pt.z0, pt.z1, cc, list); } }); }
    if (V3.show.box) for (const b of (bnr ? [bnr] : [...new Set(L.spaces.filter((q) => q.bnr).map((q) => q.bnr))])) for (const c of bnrContours(k, b)) prism(c.poly, c.z0, c.z1, col('#1f6fd1', bladen.length ? 0.06 : b === bnr || !bnr ? 0.22 : 0.1), tri.t, col('#1f6fd1')); // lichter als er een tekening op de vloer ligt
    if (V3.show.items) for (const it of L.items) { if (it.kind === 'ignore' || (crop && !inCrop([it.x, it.y, it.x, it.y]))) continue; const o = byRef.get(it.uid);
      const oud = o && /^(move|remove|raamitem|change)$/.test(o.kind); if (oud && (o.kind === 'change' || (o.kind !== 'remove' && Math.hypot(o.x - it.x, o.y - it.y) < (o.kind === 'raamitem' ? 160 : 40) && Math.abs((o.h || 0) - (it.h || 0)) < 40))) continue; // staat er al als optie
      punt('i|' + it.uid, { u: it.uid, st: k }, it.kind, it.x, it.y, st.elev + (it.h || 0), it.dx, it.dy, oud ? V3ST.vervalt : V3ST.blijft, oud ? 0.55 : 0); }
    if (V3.show.opts) for (const o of P.options) { if (o.st !== k || (bnr && o.bnr !== bnr)) continue; const key = 'o|' + o.id, sel = { o: o.id, st: k };
      if (o.kind === 'wall') element(key, sel, () => prism(wallPoly(o), st.elev, st.elev + (o.hw || 2600), col('#c8158a'), tri.o));
      else if (o.kind === 'demo') { const dz = demoZ(o); const l = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 1, ux = (o.x2 - o.x1) / l * 3, uy = (o.y2 - o.y1) / l * 3; // 3 mm kleiner dan het gat, anders vallen de vlakken samen
        element(key, sel, () => prism(demoPoly({ ...o, x1: o.x1 + ux, y1: o.y1 + uy, x2: o.x2 - ux, y2: o.y2 - uy }), st.elev + dz.zb + 3, st.elev + dz.zt - 3, col('#d91c1c', 0.38), tri.t, col('#d91c1c'))); }
      else if (o.kind === 'doorrm' || o.kind === 'doorfill') { const r = doorRect(o.st, o.ref); const d = doorByKey(o.st, o.ref); if (r && d) element(key, sel, () => { const z1 = Math.max(st.elev + 1800, d.z1); if (o.kind === 'doorfill' || doorFillsGap(o)) prism(r, st.elev, z1, col('#c8158a'), tri.o); else if (!(L.facade || []).length) prism(r, st.elev, z1, col('#d91c1c', 0.45), tri.t); }); }
      else if (o.kind === 'door' && o.dv) { const q = deurenWeg(o.st).find((w) => w.o === o); if (q) element(key, sel, () => { const z1 = Math.max(st.elev + 1800, q.d.z1), m = (q.a + q.b) / 2; for (const [a, b] of q.vul) prism(strookPoly(q, a, b), st.elev, z1, col('#c8158a'), tri.o); prism(strookPoly({ ...q, a: m - 25, b: m + 25 }, q.nw[0] + 20, q.nw[1] - 20), st.elev, z1 - 20, col('#c8158a', 0.45), tri.t); }); }
      else if (o.kind === 'raam') { punt(key, sel, 'raam-' + (o.n || 2), o.x, o.y, st.elev + (o.h || 0), o.dx, o.dy, V3ST.nieuw, 0, o.dir === 'v'); const vol = raamBezet(o); for (let i = 0; i < (o.n || 2); i++) if (!vol.has(i)) { const p = raamSlotPos(o, i); punt(key, sel, 'll', p.x, p.y, st.elev + p.h, o.dx, o.dy, V3ST.nieuw); } }
      else if (/^(add|move|raamitem|change)$/.test(o.kind) && o.x != null) { const it = o.ref && G.items.get(o.ref); const p = o.kind === 'change' ? (it || o) : o; punt(key, sel, o.sym || (it && it.kind), p.x, p.y, st.elev + (p.h ?? o.h ?? 0), p.dx, p.dy, V3ST.nieuw); if (o.sw) punt(key, sel, 'sch-1', o.sw.x, o.sw.y, st.elev + (o.sw.h || 1050), o.sw.dx, o.sw.dy, V3ST.nieuw); }
      else if (o.kind === 'remove' && !byRef.has(o.ref)) punt(key, sel, o.sym, o.x, o.y, st.elev + (o.h || 0), o.dx, o.dy, V3ST.vervalt, 0.55); }
  }
  // onderlegger: een PDF als blad op de vloer, een DXF als lijnen
  for (const q of bladen) if (q.u.type !== 'pdf') { const kl = [0.33, 0.36, 0.4, 1]; let n = 0; for (const [a, b] of ulSegments(q.u)) { const A = ulToPlan(q.u, q.l, a[0], a[1]), B = ulToPlan(q.u, q.l, b[0], b[1]); if (!inCrop([Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[0], B[0]), Math.max(A[1], B[1])])) continue; lines.push(A[0], -A[1], q.z, 0, 0, 1, ...kl, B[0], -B[1], q.z, 0, 0, 1, ...kl); if (++n > 150000) break; } }
  // middelpunt en afstand
  const all = tri.o.length ? tri.o : tri.t; let mn = [1e12, 1e12, 1e12], mx = [-1e12, -1e12, -1e12];
  for (const arr of [tri.o, tri.t]) for (let i = 0; i < arr.length; i += 10) for (let d = 0; d < 3; d++) { mn[d] = Math.min(mn[d], arr[i + d]); mx[d] = Math.max(mx[d], arr[i + d]); }
  return { tri, lines, inst, els, mn, mx, bladen: bladen.filter((q) => q.u.type === 'pdf' && q.u.url), empty: !all.length };
}
// veelhoek knippen op een rechthoek [x0,y0,x1,y1] (Sutherland-Hodgman)
function clipRect(P0, r) {
  let P = P0; const edges = [[(p) => p[0] >= r[0], (a, b) => { const t = (r[0] - a[0]) / (b[0] - a[0]); return [r[0], a[1] + t * (b[1] - a[1])]; }], [(p) => p[0] <= r[2], (a, b) => { const t = (r[2] - a[0]) / (b[0] - a[0]); return [r[2], a[1] + t * (b[1] - a[1])]; }],
    [(p) => p[1] >= r[1], (a, b) => { const t = (r[1] - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), r[1]]; }], [(p) => p[1] <= r[3], (a, b) => { const t = (r[3] - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), r[3]]; }]];
  for (const [ins, cut] of edges) { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; const ia = ins(a), ib = ins(b); if (ia) { out.push(a); if (!ib) out.push(cut(a, b)); } else if (ib) out.push(cut(a, b)); } P = out; if (!P.length) break; }
  return P;
}
function v3Build(fit) {
  const gl = v3Init(); if (!gl) { toast('3D wordt door deze browser niet ondersteund (WebGL).'); return; }
  const S = v3Scene(); V3.S = S; V3.selC = undefined;
  // alleen bij Passend (of de eerste keer) een nieuw midden en een nieuwe afstand; anders blijft het beeld staan zoals het stond
  if (!S.empty && (fit || !V3.fitted)) { V3.cx = (S.mn[0] + S.mx[0]) / 2; V3.cy = (S.mn[1] + S.mx[1]) / 2; V3.cz = (S.mn[2] + S.mx[2]) / 2; V3.dist = Math.max(4000, Math.hypot(S.mx[0] - S.mn[0], S.mx[1] - S.mn[1], S.mx[2] - S.mn[2]) * 1.1); V3.tx = V3.ty = V3.tz = 0; V3.fitted = true; }
  // coördinaten relatief t.o.v. het middelpunt (float32-precisie)
  const rel = (a) => { const f = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { const d = i % 10; f[i] = d === 0 ? a[i] - V3.cx : d === 1 ? a[i] - V3.cy : d === 2 ? a[i] - V3.cz : a[i]; } return f; };
  for (const q of Object.values(V3.buf || {})) gl.deleteBuffer(q.b);
  V3.buf = {}; for (const [k, a] of [['o', S.tri.o], ['t', S.tri.t], ['l', S.lines]]) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, rel(a), gl.STATIC_DRAW); V3.buf[k] = { b, n: a.length / 10 }; }
  for (const q of V3.bladen || []) gl.deleteBuffer(q.b);
  V3.bladen = S.bladen.map((q) => { const uv = q.polys.map((p) => p.map(([x, y]) => planToUl(q.u, q.l, x, y))), vak = bb(uv.flat()), f = []; // plek op het blad van elke hoek
    q.polys.forEach((p, i) => { for (const j of earcut2(p)) f.push(p[j][0] - V3.cx, -p[j][1] - V3.cy, q.z - V3.cz, (uv[i][j][0] - vak[0]) / (vak[2] - vak[0]), (uv[i][j][1] - vak[1]) / (vak[3] - vak[1])); });
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(f), gl.STATIC_DRAW); return { b, n: f.length / 5, tx: v3Textuur(q.u, vak) }; });
  v3Draw();
}
// camera (z omhoog): oogpunt en assen, ten opzichte van het middelpunt
function v3Cam() {
  const ce = Math.cos(V3.pitch), se = Math.sin(V3.pitch), cy = Math.cos(V3.yaw), sy = Math.sin(V3.yaw); const f = [-ce * cy, -ce * sy, -se], s = [-sy, cy, 0], u = [-se * cy, -se * sy, ce];
  return { eye: [V3.tx - f[0] * V3.dist, V3.ty - f[1] * V3.dist, V3.tz - f[2] * V3.dist], f, s, u, fy: 1 / Math.tan(0.45) };
}
function v3Draw() {
  const gl = V3.gl; if (!gl || !V3.on || !V3.buf) return; const cv = gl.canvas; const dpr = window.devicePixelRatio || 1;
  const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  gl.viewport(0, 0, w, h); gl.clearColor(0.98, 0.984, 0.973, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  const { eye, f, s, u, fy } = v3Cam();
  const V = [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -(s[0] * eye[0] + s[1] * eye[1] + s[2] * eye[2]), -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]), f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2], 1];
  const near = Math.max(20, V3.dist / 60), far = Math.max(60000, V3.dist * 20), asp = w / h;
  const Pm = [fy / asp, 0, 0, 0, 0, fy, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
  const M = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let v = 0; for (let k = 0; k < 4; k++) v += Pm[k * 4 + j] * V[i * 4 + k]; M[i * 4 + j] = v; }
  const U = V3.U, A = V3.A; gl.useProgram(V3.prog); gl.uniformMatrix4fv(U.m, false, M);
  const zet = (b) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); [[3, 0], [3, 12], [4, 24]].forEach(([sz, off], i) => { gl.enableVertexAttribArray(A[i]); gl.vertexAttribPointer(A[i], sz, gl.FLOAT, false, 40, off); }); };
  const vast = () => { gl.uniform3f(U.o, 0, 0, 0); gl.uniform1f(U.g, 1); gl.uniform2f(U.r, 1, 0); gl.uniform3f(U.st, 0, 0, 0); gl.uniform1f(U.mx, 0); };
  const draw = (b, mode, lit, a = 0, n = b && b.n) => { if (!b || !n) return; zet(b.b); gl.uniform1f(U.lit, lit); gl.drawArrays(mode, a, n); };
  // elektrapunten zijn klein: van veraf tot 4× vergroot, zodat ze minstens zo'n 8 beeldpunten groot blijven; van dichtbij op ware grootte
  const pp = 2 / fy / Math.max(1, cv.clientHeight); const schaal = (i) => { const d = (i.x - V3.cx - eye[0]) * f[0] + (i.y - V3.cy - eye[1]) * f[1] + (i.z - V3.cz - eye[2]) * f[2]; return Math.max(1, Math.min(4, 8 * pp * d / i.S.mt)); };
  const punten = (L) => { let q = null; gl.uniform1f(U.lit, 1); for (const i of L) { if (q !== i.S) zet((q = i.S).b); gl.uniform1f(U.g, schaal(i)); gl.uniform3f(U.o, i.x - V3.cx, i.y - V3.cy, i.z - V3.cz); gl.uniform2f(U.r, i.c, i.s); gl.uniform3f(U.st, ...i.st); gl.uniform1f(U.mx, i.mx); gl.drawArrays(gl.TRIANGLES, 0, i.S.n); } vast(); };
  gl.uniform1f(U.hl, 0); vast(); gl.disable(gl.BLEND); gl.depthMask(true); draw(V3.buf.o, gl.TRIANGLES, 1); punten(V3.S.inst);
  if ((V3.bladen || []).some((q) => q.tx.tex)) { const g2 = v3BladProg(); gl.useProgram(g2.pr); gl.uniformMatrix4fv(g2.m, false, M); gl.uniform1i(g2.s, 0); gl.activeTexture(gl.TEXTURE0); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1);
    for (const q of V3.bladen) { if (!q.tx.tex) continue; gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.enableVertexAttribArray(g2.p); gl.vertexAttribPointer(g2.p, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(g2.uv); gl.vertexAttribPointer(g2.uv, 2, gl.FLOAT, false, 20, 12); gl.bindTexture(gl.TEXTURE_2D, q.tx.tex); gl.drawArrays(gl.TRIANGLES, 0, q.n); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.useProgram(V3.prog); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); draw(V3.buf.t, gl.TRIANGLES, 1); draw(V3.buf.l, gl.LINES, 0);
  // selectie: oplichten; een elektrapunt ook door de wand heen, want dat is klein
  const sk = v3SelKeys(); if (sk.length) { gl.uniform1f(U.hl, 1); for (const k of sk) { const e = V3.S.els.get(k); if (e) for (const [l, a, n] of e.r) draw(V3.buf[l], gl.TRIANGLES, 1, a, n); }
    const L = V3.S.inst.filter((i) => sk.includes(i.key)); if (L.length) { gl.disable(gl.DEPTH_TEST); gl.uniform1f(U.hl, 0.5); punten(L); gl.enable(gl.DEPTH_TEST); } gl.uniform1f(U.hl, 0); }
  gl.depthMask(true);
}
// elementen in 3D die bij de huidige selectie horen
function v3SelKeys() {
  const s = UI.sel; if (!s) return [];
  if (s.g) return [(s.g.t === 's' ? 's|' : 'f|') + s.g.src + '|' + s.g.id]; if (s.w) return ['w|' + s.w.src + '|' + s.w.id]; if (s.u) return ['i|' + s.u];
  if (s.d) { const d = doorByKey(UI.storey, s.d); return d ? ['f|' + d.src + '|' + d.id] : []; }
  if (s.o) { const o = optById(s.o); const r = ['o|' + s.o]; if (o && o.kind === 'group') for (const d of descendants(o.id)) r.push('o|' + d); if (o && o.kind === 'raam') for (const q of raamKids(o)) r.push('o|' + q.id); return r; }
  return [];
}
// omhullende van de selectie (in beeldcoördinaten van het model); daar draait het beeld omheen
function v3SelBox() {
  if (V3.selC !== undefined) return V3.selC; const S = V3.S, sk = new Set(v3SelKeys()); const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; if (!S || !sk.size) return (V3.selC = null);
  const neem = (x, y, z) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; };
  for (const k of sk) { const e = S.els.get(k); if (e) for (const [l, a, n] of e.r) { const t = S.tri[l]; for (let i = a * 10; i < (a + n) * 10; i += 10) neem(t[i], t[i + 1], t[i + 2]); } } for (const i of S.inst) if (sk.has(i.key)) { neem(i.x - 50, i.y - 50, i.z - 50); neem(i.x + 50, i.y + 50, i.z + 50); }
  return (V3.selC = b[3] > -Infinity ? b : null);
}
// straal door een punt op het scherm (modelcoördinaten)
function v3Ray(ex, ey) {
  const cv = V3.gl.canvas, r = cv.getBoundingClientRect(); const { eye, f, s, u, fy } = v3Cam(); const nx = ((ex - r.left) / r.width * 2 - 1) * (r.width / r.height) / fy, ny = (1 - (ey - r.top) / r.height * 2) / fy;
  const d = [0, 1, 2].map((k) => f[k] + s[k] * nx + u[k] * ny); const l = Math.hypot(...d); return { o: [eye[0] + V3.cx, eye[1] + V3.cy, eye[2] + V3.cz], d: d.map((v) => v / l), px: 2 / fy / r.height };
}
// wat ligt er onder de aanwijzer? eerst het dichtstbijzijnde vlak, dan een elektrapunt dat daar niet achter ligt (met wat speling, want klein)
function v3Pick(ex, ey) {
  const S = V3.S; if (!S) return null; const { o, d, px } = v3Ray(ex, ey); let best = null, bt = Infinity;
  const slab = (b, o2, d2, m) => { let t0 = 0, t1 = Infinity; for (let k = 0; k < 3; k++) { if (Math.abs(d2[k]) < 1e-12) { if (o2[k] < b[k] - m || o2[k] > b[k + 3] + m) return -1; continue; } let a = (b[k] - m - o2[k]) / d2[k], c = (b[k + 3] + m - o2[k]) / d2[k]; if (a > c) [a, c] = [c, a]; if (a > t0) t0 = a; if (c < t1) t1 = c; } return t0 <= t1 ? t0 : -1; };
  for (const e of S.els.values()) {
    if (!e.r.length) continue; if (!e.bb) { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const [l, a, n] of e.r) { const t = S.tri[l]; for (let i = a * 10; i < (a + n) * 10; i += 10) for (let k = 0; k < 3; k++) { if (t[i + k] < b[k]) b[k] = t[i + k]; if (t[i + k] > b[k + 3]) b[k + 3] = t[i + k]; } } e.bb = b; }
    const tb = slab(e.bb, o, d, 1); if (tb < 0 || tb > bt) continue;
    for (const [l, a, n] of e.r) { const t = S.tri[l]; for (let i = a * 10; i < (a + n) * 10; i += 30) {
      const e1x = t[i + 10] - t[i], e1y = t[i + 11] - t[i + 1], e1z = t[i + 12] - t[i + 2], e2x = t[i + 20] - t[i], e2y = t[i + 21] - t[i + 1], e2z = t[i + 22] - t[i + 2];
      const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x; const det = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(det) < 1e-9) continue;
      const sx = o[0] - t[i], sy = o[1] - t[i + 1], sz = o[2] - t[i + 2]; const uu = (sx * hx + sy * hy + sz * hz) / det; if (uu < 0 || uu > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x; const vv = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (vv < 0 || uu + vv > 1) continue;
      const tt = (e2x * qx + e2y * qy + e2z * qz) / det; if (tt > 1 && tt < bt) { bt = tt; best = e; } } }
  }
  let pi = null, pd = Infinity;
  for (const i of S.inst) { const rx = o[0] - i.x, ry = o[1] - i.y, rz = o[2] - i.z; const o2 = [i.c * rx + i.s * ry, -i.s * rx + i.c * ry, rz], d2 = [i.c * d[0] + i.s * d[1], -i.s * d[0] + i.c * d[1], d[2]]; const af = -(rx * d[0] + ry * d[1] + rz * d[2]); if (af < 0) continue;
    const t = slab(i.S.bb, o2, d2, 6 * px * af); if (t < 0 || t > bt + 60 + 6 * px * af) continue; const naast = Math.hypot(rx + d[0] * af, ry + d[1] * af, rz + d[2] * af); if (naast < pd) { pd = naast; pi = i; } }
  const e = pi || best; if (!e) return null; const t = pi ? Math.min(bt, Math.hypot(o[0] - pi.x, o[1] - pi.y, o[2] - pi.z)) : bt; return { key: e.key, sel: e.sel, p: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] };
}
function v3Ctl() {
  const el = $('#v3ctl'); if (!el) return; const nB = UI.bnr ? `bouwnummer ${esc(UI.bnr)}` : 'alle bouwnummers op deze verdieping';
  const boxes = UI.bnr ? G.storeys.flatMap((s) => bnrContours(s.key, UI.bnr)) : [], lagen = UI.bnr ? G.storeys.filter((s) => bnrContours(s.key, UI.bnr).length).length : 0; const kan = UI.sel && V3.S && v3SelKeys().some((k) => V3.S.els.has(k));
  el.innerHTML = `<b>3D</b> <span class="muted">${nB}</span>
   <label class="ck"><input type="checkbox" data-v3="box" ${V3.show.box ? 'checked' : ''}> Bouwnummer-box</label>
   <label class="ck"><input type="checkbox" data-v3="walls" ${V3.show.walls ? 'checked' : ''}> Wanden</label>
   <label class="ck"><input type="checkbox" data-v3="kozijn" ${V3.show.kozijn !== 0 ? 'checked' : ''}> Kozijnen</label>
   <label class="ck"><input type="checkbox" data-v3="gevel" ${V3.show.gevel !== 0 ? 'checked' : ''}> Gevelelementen</label>
   <label class="ck"><input type="checkbox" data-v3="floors" ${V3.show.floors !== 0 ? 'checked' : ''}> Vloeren</label>
   ${Object.keys(UL).length ? `<label class="ck"><input type="checkbox" data-v3="pdf" ${V3.show.pdf !== 0 ? 'checked' : ''}> Tekening op de vloer</label>` : ''}
   <label class="ck"><input type="checkbox" data-v3="items" ${V3.show.items ? 'checked' : ''}> Elektrapunten</label>
   <label class="ck"><input type="checkbox" data-v3="opts" ${V3.show.opts ? 'checked' : ''}> Opties</label>
   ${lagen > 1 ? `<label class="ck"><input type="checkbox" data-v3="laag" ${V3.show.laag ? 'checked' : ''}> Alleen ${esc((G.storeys.find((s) => s.key === UI.storey) || {}).name || 'deze verdieping')}</label>` : ''}
   ${boxes.length ? `<span class="muted">${boxes.map((c) => `${Math.round(polyArea(c.poly) / 1e4) / 100} m² × ${Math.round(c.z1 - c.z0)} mm`).join(' · ')}</span>` : ''}
   <span class="v3b"><button type="button" id="v3hide" ${kan ? '' : 'disabled'} title="Verberg het gekozen element (alleen in 3D, niet in de export)">Verberg element</button><button type="button" id="v3all" ${V3.hide.size ? '' : 'disabled'} title="Verborgen elementen weer tonen">Alles tonen${V3.hide.size ? ` (${V3.hide.size})` : ''}</button><button type="button" id="v3pan" aria-pressed="${!!V3.panMode}" title="Slepen = schuiven in plaats van draaien">✥ Pannen</button><button type="button" id="v3fit" title="Alles in beeld">Passend</button></span>`;
}
function set3D(on) {
  V3.on = on; $('#v3d').hidden = !on; $('#v3ctl').hidden = !on; $('#plan').style.visibility = on ? 'hidden' : '';
  $('#b3d').setAttribute('aria-pressed', on); if (on) { if (UI.mode) endMode(); v3Ctl(); v3Build(!V3.fitted || V3.bnr !== UI.bnr); V3.bnr = UI.bnr; UI.hint3d = true; if (STDLIB === null) stdLib().then(() => v3Refresh()); $('#hint').hidden = false; $('#hint').textContent = '3D: klik = kiezen · dubbelklik = inzoomen · slepen = draaien · Shift + slepen = schuiven'; if (!UI.sel) renderSel(); }
  else { if (!UI.mode) $('#hint').hidden = true; if (!UI.sel) renderSel(); }
}
function v3Refresh() { if (!V3.on) return; const ander = V3.bnr !== UI.bnr; V3.bnr = UI.bnr; v3Ctl(); v3Build(ander); }
// klik in 3D: zelfde selectie en acties als in de plattegrond; kozijnen, hekwerk, gevel en vloeren krijgen een eenvoudig paneel
function v3Kies(ex, ey) {
  const h = v3Pick(ex, ey); if (!h) { select(null); return null; } const { st, ...s } = h.sel;
  if (st && st !== UI.storey && G.by[st]) { UI.storey = st; $('#storey').value = st; renderPlan.stil = true; try { renderPlan(); } finally { renderPlan.stil = false; } }
  if (s.w) s.p = [h.p[0], -h.p[1]]; select(s); return h;
}
(() => {
  const cv = $('#v3d'); if (!cv) return; let drag = null; const naar = (c) => { V3.dist = Math.max(250, Math.min(4e5, c)); };
  cv.addEventListener('pointerdown', (e) => { if (e.button === 1) e.preventDefault(); drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, b: e.button, pan: e.shiftKey || e.ctrlKey || e.button === 2 || e.button === 1 || V3.panMode }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag) return; if (!drag.los && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 4) return; drag.los = true; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan) { // schuiven in het scherm: rechts (s) en omhoog (u) van de camera
      const k = 2 * V3.dist * Math.tan(0.45) / cv.clientHeight; const { s, u } = v3Cam(); V3.tx += (-s[0] * dx + u[0] * dy) * k; V3.ty += (-s[1] * dx + u[1] * dy) * k; V3.tz += (-s[2] * dx + u[2] * dy) * k; }
    else { // draaien om het gekozen element: dat blijft op dezelfde plek in beeld (zoals in IFC Positioneren)
      const b = v3SelBox(); const c = b && [(b[0] + b[3]) / 2 - V3.cx, (b[1] + b[4]) / 2 - V3.cy, (b[2] + b[5]) / 2 - V3.cz]; const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; let q = null;
      if (c) { const a = v3Cam(), v = [0, 1, 2].map((k) => c[k] - a.eye[k]); q = [dot(v, a.s), dot(v, a.u), dot(v, a.f)]; if (q[2] < 100) q = null; }
      V3.yaw -= dx * 0.008; V3.pitch = Math.max(-1.45, Math.min(1.45, V3.pitch + dy * 0.008));
      if (q) { const a = v3Cam(); const t = [0, 1, 2].map((k) => c[k] - q[0] * a.s[k] - q[1] * a.u[k] - q[2] * a.f[k] + V3.dist * a.f[k]); V3.tx = t[0]; V3.ty = t[1]; V3.tz = t[2]; } }
    v3Draw(); });
  cv.addEventListener('pointerup', (e) => { const d = drag; drag = null; if (d && !d.los && d.b === 0) v3Kies(e.clientX, e.clientY); }); cv.addEventListener('pointercancel', () => { drag = null; }); cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('dblclick', (e) => { const h = v3Kies(e.clientX, e.clientY); if (!h) return; const b = v3SelBox(); if (!b) return; // naar het aangeklikte punt toe, nooit verder weg dan nu (anders kijk je door een wand heen)
    const { eye, f } = v3Cam(); const p = [h.p[0] - V3.cx, h.p[1] - V3.cy, h.p[2] - V3.cz]; const nu = (p[0] - eye[0]) * f[0] + (p[1] - eye[1]) * f[1] + (p[2] - eye[2]) * f[2]; [V3.tx, V3.ty, V3.tz] = p; naar(Math.max(600, Math.min(nu * 0.6, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * 1.5))); v3Draw(); });
  // zoomen naar de aanwijzer: eerst het doel op de diepte van het element onder de aanwijzer zetten (beeld verandert niet), daarna dichterbij
  let wt = 0, wx = 0, wy = 0;
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const nu = performance.now();
    if (nu - wt > 300 || Math.hypot(e.clientX - wx, e.clientY - wy) > 4) { const h = v3Pick(e.clientX, e.clientY); if (h) { const { eye, f } = v3Cam(); const d = (h.p[0] - V3.cx - eye[0]) * f[0] + (h.p[1] - V3.cy - eye[1]) * f[1] + (h.p[2] - V3.cz - eye[2]) * f[2]; if (d > 60) { V3.tx = eye[0] + f[0] * d; V3.ty = eye[1] + f[1] * d; V3.tz = eye[2] + f[2] * d; V3.dist = d; } } wx = e.clientX; wy = e.clientY; } wt = nu;
    const d0 = V3.dist; naar(d0 * Math.exp(e.deltaY * 0.0012));
    const r = cv.getBoundingClientRect(), { s, u, fy } = v3Cam(), k = (d0 - V3.dist) / fy, nx = ((e.clientX - r.left) / r.width * 2 - 1) * r.width / r.height * k, ny = (1 - (e.clientY - r.top) / r.height * 2) * k; V3.tx += s[0] * nx + u[0] * ny; V3.ty += s[1] * nx + u[1] * ny; V3.tz += s[2] * nx + u[2] * ny; v3Draw(); }, { passive: false });
  document.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.v3; if (!k) return; V3.show[k] = e.target.checked ? 1 : 0; v3Build(false); });
  document.addEventListener('click', (e) => { if (e.target.id === 'v3pan') { V3.panMode = !V3.panMode; e.target.setAttribute('aria-pressed', V3.panMode); $('#v3d').style.cursor = V3.panMode ? 'move' : ''; }
    if (e.target.id === 'v3hide') { for (const k of v3SelKeys()) V3.hide.set(k, 1); select(null); v3Build(false); toast('Element verborgen. Met Alles tonen komt het terug.'); }
    if (e.target.id === 'v3all') { V3.hide.clear(); v3Ctl(); v3Build(false); }
    if (e.target.id === 'v3fit') v3Build(true); if (e.target.closest && e.target.closest('#b3d')) set3D(!V3.on); });
  window.addEventListener('resize', () => v3Draw());
})();

/* ---------- export opties naar IFC2x3 ---------- */
const IFC64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
function ifcGuid(seed) { // deterministisch per optie: zelfde optie = zelfde GlobalId bij volgende export
  const b = new Uint8Array(16); let h1 = 0x811c9dc5, h2 = 0x9e3779b9, h3 = 0x85ebca6b, h4 = 0xc2b2ae35;
  const s = String(seed || Math.random());
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); h3 = Math.imul(h3 ^ c, 3266489909); h4 = Math.imul(h4 ^ c, 668265263); h2 ^= h1 >>> 13; h3 ^= h2 >>> 11; h4 ^= h3 >>> 7; }
  [h1, h2, h3, h4].forEach((h, k) => { for (let j = 0; j < 4; j++) b[k * 4 + j] = (h >>> (j * 8)) & 255; });
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  let out = IFC64[b[0] >> 6] + IFC64[b[0] & 63];
  for (let i = 1; i < 16; i += 3) { const n = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; out += IFC64[(n >> 18) & 63] + IFC64[(n >> 12) & 63] + IFC64[(n >> 6) & 63] + IFC64[n & 63]; }
  return out;
}
function ifcStr(v) {
  if (v == null || v === '') return '$';
  let o = ''; for (const ch of String(v)) { const c = ch.codePointAt(0);
    if (ch === "'") o += "''"; else if (ch === '\\') o += '\\\\'; else if (c >= 32 && c < 127) o += ch;
    else if (c < 0x10000) o += '\\X2\\' + c.toString(16).toUpperCase().padStart(4, '0') + '\\X0\\';
    else o += '\\X4\\' + c.toString(16).toUpperCase().padStart(8, '0') + '\\X0\\'; }
  return `'${o}'`;
}
const fR = (v) => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? r + '.' : String(r); };
const fD = (v) => { const r = Math.round(v * 1e6) / 1e6; return Number.isInteger(r) ? r + '.' : String(r); };
const IFCCOL = { Nieuw: [200, 21, 138], Gewijzigd: [200, 21, 138], Verplaatst: [200, 21, 138], Vervalt: [217, 28, 28] };

/* ---------- 3D-bibliotheek: standaardvorm per symbool voor de IFC-export ----------
   Gebruikt als het model geen element van dezelfde soort heeft. Maten in mm, typische producten (geen merk).
   Lokaal stelsel: x langs de wand, y van het wandvlak de ruimte in, z omhoog; (0,0,0) = hart van het punt op het wandvlak
   (plafondpunten: op het plafond, z omlaag negatief; vloerpotten: op de vloer).
   b = blok naar de ruimte [x, z, breedte, hoogte, y0, diepte]; c = cilinder naar de ruimte [x, z, straal, y0, diepte];
   zb = staand blok [x, y, breedte, diepte, z0, hoogte]; zc = staande cilinder [x, y, straal, z0, hoogte] */
// uitvoering van hetzelfde punt (keuze bij de optie als de optielijst meer IFC-componenten noemt)
const VAR_OF = { 'wcd-2-duo': 'wcd-2', 'wcd-2v': 'wcd-2', 'wcd-2x': 'wcd-2', 'sch-1x2': 'sch-2', 'data-ll': 'data', 'ev-lader': 'ev', 'lp-verhuisfitting': 'lp-plafond' };
const varBase = (k) => VAR_OF[k] || k;
const VAR_LAB = { 'wcd-2': '2-voudig raam', 'wcd-2-duo': 'duo op enkele doos', 'wcd-2v': 'verticaal', 'wcd-2x': '2× doos', 'sch-2': 'serieschakelaar', 'sch-1x2': '2 enkele onder 1 raam', data: 'afgemonteerd', 'data-ll': 'niet afgemonteerd', ev: 'aansluitpunt', 'ev-lader': 'laadstation', 'lp-plafond': 'lichtpunt', 'lp-verhuisfitting': 'verhuisfitting' };
const LIB_ALIAS = { ap: 'll', ap3: 'll', 'wcd-s': 'wcd-1', 'wcd-wd': 'wcd-1', 'wcd-wm': 'wcd-1', 'wcd-er': 'wcd-1', 'wcd-ak': 'wcd-1', 'wcd-kk': 'wcd-1', 'wcd-mv': 'wcd-1', 'wcd-vw': 'wcd-1', 'wcd-combi': 'wcd-1', 'wcd-oven': 'wcd-1', 'wcd-q': 'wcd-1', 'wcd-cd': 'wcd-1', 'wcd-wp': 'wcd-1', 'sch-w': 'sch-1', 'sch-k': 'sch-1' };
function lib3d(sym) {
  const P = []; const doos = (x = 0, z = 0) => P.push(['c', x, z, 34, -45, 45]); const plaat = (w = 80, h = 80, x = 0, z = 0) => P.push(['b', x, z, w, h, 0, 9]);
  const wcd = (x = 0, z = 0) => { doos(x, z); P.push(['c', x, z, 20, 9, 4]); }; const wip = (w = 55, x = 0, z = 0) => P.push(['b', x, z, w, 55, 9, 4]);
  const s = LIB_ALIAS[sym] || sym; let m;
  if ((m = s.match(/^wcd-([1-4])$/) || s.match(/^wcd-(2)x$/))) { const n = +m[1]; plaat(71 * n + 9); for (let i = 0; i < n; i++) wcd((i - (n - 1) / 2) * 71); }
  else if (s === 'wcd-2v') { plaat(80, 151); wcd(0, 35.5); wcd(0, -35.5); }
  else if (s === 'wcd-mk') { P.push(['b', 0, 0, 150, 80, 0, 45]); P.push(['c', -35, 0, 20, 45, 4], ['c', 35, 0, 20, 45, 4]); }
  else if (s === 'wcd-sch') { plaat(151); wcd(-35.5); doos(35.5); wip(55, 35.5); }
  else if (s === 'wcd-1-sw' || s === 'wcd-2-sw') { const n = s === 'wcd-2-sw' ? 2 : 1; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 86; doos(x); P.push(['b', x, 0, 84, 84, 0, 14], ['b', x, -3, 70, 74, 14, 22]); } }
  else if (s === 'perilex' || s === 'kook3f') { doos(); plaat(); P.push(['c', 0, 0, s === 'kook3f' ? 30 : 27, 9, 20]); }
  else if (s === 'cee' || s === 'cee-sw') { const sw = s === 'cee-sw'; P.push(['b', 0, 0, sw ? 95 : 85, sw ? 125 : 115, 0, sw ? 110 : 100], ['c', 0, -12, 30, sw ? 110 : 100, 32], ['b', 0, 36, sw ? 80 : 70, sw ? 30 : 20, sw ? 110 : 100, sw ? 26 : 16]); }
  else if (s === 'sch-1') { doos(); plaat(); wip(); }
  else if (s === 'sch-2') { doos(); plaat(); wip(26, -14); wip(26, 14); }
  else if (s === 'sch-t') { doos(); plaat(); P.push(['c', 0, 0, 6, 9, 12], ['zc', 0, 24, 2, -450, 450]); }
  else if (s === 'sch-dim') { doos(); plaat(); P.push(['c', 0, 0, 17, 9, 18]); }
  else if (s === 'wtw') { doos(); plaat(); wip(55); P.push(['b', 0, 16, 30, 6, 13, 2]); }
  else if (s === 'data') { doos(); plaat(); P.push(['b', -16, 0, 15, 13, 9, 3], ['b', 16, 0, 15, 13, 9, 3]); }
  else if (s === 'cai') { doos(); plaat(); P.push(['c', -16, 0, 7, 9, 14], ['c', 16, 0, 5, 9, 18]); }
  else if (s === 'll' || s === 'lap' || s === 'zonw' || s === 'ap' || s === 'ap3') { doos(); plaat(); if (s === 'zonw') P.push(['b', 0, -20, 24, 16, 9, 14]); if (s === 'lap') P.push(['c', 0, 0, 10, 9, 6]); }
  else if (s === 'lp-wand') { doos(); P.push(['c', 0, 0, 55, 0, 70]); }
  else if (s === 'lp-buiten') { doos(); P.push(['b', 0, 0, 120, 120, 0, 12], ['b', 0, -20, 110, 220, 12, 110]); }
  else if (s === 'lp-plafond') { P.push(['zc', 0, 0, 45, -25, 25], ['zc', 0, 0, 9, -110, 85]); }
  else if (s === 'rm') { P.push(['zc', 0, 0, 55, -48, 48]); }
  else if (s === 'mv-in' || s === 'mv-out') { P.push(['zc', 0, 0, 62, -12, 12], ['zc', 0, 0, 45, -40, 28]); }
  else if (s === 'bm') { doos(); plaat(); P.push(['c', 0, 0, 34, 9, 32]); }
  else if (s === 'th') { doos(); P.push(['b', 0, 0, 85, 85, 0, 25], ['b', 0, 15, 50, 24, 25, 2]); }
  else if (s === 'co2') { doos(); P.push(['b', 0, 0, 85, 85, 0, 28], ['c', 0, -15, 12, 28, 2]); }
  else if (s === 'vf') { doos(); P.push(['b', 0, 0, 120, 200, 0, 25], ['b', 0, 40, 90, 60, 25, 3], ['c', 0, -55, 12, 25, 4]); }
  else if (s === 'bel') { P.push(['b', 0, 0, 32, 85, 0, 20], ['c', 0, -10, 9, 20, 5]); }
  else if (s === 'gong') { P.push(['b', 0, 0, 120, 120, 0, 55]); }
  else if (s === 'aard') { P.push(['b', 0, 0, 150, 90, 0, 55]); }
  else if (s === 'ev') { P.push(['b', 0, 0, 280, 400, 0, 130], ['c', 0, -110, 38, 130, 22], ['b', 0, 110, 120, 50, 130, 3]); }
  else if (s === 'gk') { P.push(['b', 0, 0, 90, 90, 0, 60], ['zc', 0, 30, 10, -500, 455]); }
  else if (s === 'wcd-2-duo') { plaat(); doos(); P.push(['c', -13, 0, 11, 9, 4], ['c', 13, 0, 11, 9, 4]); }
  else if (s === 'sch-1x2') { plaat(151); doos(-35.5); doos(35.5); wip(55, -35.5); wip(55, 35.5); }
  else if (s === 'lp-verhuisfitting') { P.push(['zc', 0, 0, 45, -25, 25], ['zc', 0, 0, 9, -110, 85], ['zc', 0, 0, 30, -170, 60]); }
  else if (s === 'data-ll') { doos(); P.push(['b', 0, 0, 70, 70, 0, 4], ['zc', 0, -4, 3, -400, 360]); }
  else if (s === 'ibd-brandwerend') { P.push(['c', 0, 0, 36, -50, 50], ['b', 0, 0, 80, 80, 0, 2]); }
  else if (s === 'aardlek') { P.push(['b', 0, 0, 36, 90, 0, 70], ['b', 0, 8, 10, 18, 70, 8]); }
  else if (s === 'ev-lader') { P.push(['b', 0, 0, 260, 380, 0, 150], ['c', 0, -100, 40, 150, 25], ['b', 0, 100, 140, 60, 150, 3]); }
  else if (s === 'pv-paneel') { P.push(['zb', 0, 0, 1720, 1130, 0, 35]); }
  else if (s === 'pv-omvormer') { P.push(['b', 0, 0, 350, 450, 0, 160], ['b', 0, 120, 120, 50, 160, 3]); }
  else if ((m = s.match(/^raam-([1-5])$/))) { const n = +m[1]; P.push(['b', 0, 0, 71 * n + 10, 81, 0, 8]); }
  else if (/^vloerpot/.test(s)) { P.push(['zb', 0, 0, 250, 250, -90, 90], ['zb', 0, 0, 262, 262, 0, 6]); }
  else return null;
  return P;
}
// hoeken in een overgenomen vorm (bogen en omwentelingen): de export rekent in radialen, het bronmodel meestal in graden
function vormHoeken(gm, txt) {
  const f = gm.ang || 1; if (Math.abs(f - 1) < 1e-9) return txt; const rad = (v) => { const w = v * f; if (Math.abs(w) < 1e-12) return '0.'; const t = String(w); return (t.includes('.') ? t : t.replace(/(?=e|$)/, '.')).replace('e', 'E'); };
  if (/^IFCTRIMMEDCURVE\s*\(/i.test(txt)) { const b = txt.match(/#(\d+)/); return b && /^IFC(CIRCLE|ELLIPSE)\s*\(/i.test(gm.geo[b[1]] || '') ? txt.replace(/(IFCPARAMETERVALUE\s*\()\s*([-+.\dE]+)\s*\)/gi, (_, a, v) => a + rad(+v) + ')') : txt; }
  return /^IFCREVOLVEDAREASOLID\s*\(/i.test(txt) ? txt.replace(/,\s*([-+.\dE]+)\s*\)\s*$/i, (_, v) => `,${rad(+v)})`) : txt;
}
// assen (x, y, z) en plek (o) van een los onderdeel, gezien vanuit het punt waar het bij hoort (in de assen van het raam)
function deelStelsel(it, d) {
  const as = (R, k) => [R[k], R[3 + k], R[6 + k]], A = [0, 1, 2].map((k) => as(it.R, k)), naar = (v) => A.map((a) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2]);
  return { x: naar(as(d.R, 0)), y: naar(as(d.R, 1)), z: naar(as(d.R, 2)), o: naar([d.x - it.x, d.y + it.y, d.z - it.z]) };
}
function buildIfc(opts, title, boxes = []) {
  const L = []; let n = 0; const E = (s) => { n++; L.push(`#${n}=${s};`); return '#' + n; };
  const ts = Math.floor(Date.now() / 1000);
  const org = E(`IFCORGANIZATION($,'B-IM Menheerse',$,$,$)`), per = E(`IFCPERSON($,$,'',$,$,$,$,$)`), pao = E(`IFCPERSONANDORGANIZATION(${per},${org},$)`);
  const app = E(`IFCAPPLICATION(${org},'1.0','Kopersopties elektra','KO')`);
  const oh = E(`IFCOWNERHISTORY(${pao},${app},$,.ADDED.,$,$,$,${ts})`);
  const P0 = E(`IFCCARTESIANPOINT((0.,0.,0.))`), DZ = E(`IFCDIRECTION((0.,0.,1.))`), DX = E(`IFCDIRECTION((1.,0.,0.))`);
  const A0 = E(`IFCAXIS2PLACEMENT3D(${P0},$,$)`);
  const ctx = E(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${A0},$)`);
  const body = E(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  const u = [E(`IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)`), E(`IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)`), E(`IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)`), E(`IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)`)];
  const eur = E(`IFCMONETARYUNIT(.EUR.)`);
  const ua = E(`IFCUNITASSIGNMENT((${u.join(',')},${eur}))`);
  const proj = E(`IFCPROJECT('${ifcGuid('proj|' + (P.project || ''))}',${oh},${ifcStr(P.project || 'Kopersopties')},${ifcStr('Kopersopties elektra – ' + title)},$,$,$,(${ctx}),${ua})`);
  const sitePl = E(`IFCLOCALPLACEMENT($,${A0})`);
  const site = E(`IFCSITE('${ifcGuid('site|' + P.project)}',${oh},'Terrein',$,$,${sitePl},$,$,.ELEMENT.,$,$,$,$,$)`);
  const bPl = E(`IFCLOCALPLACEMENT(${sitePl},${A0})`);
  const bld = E(`IFCBUILDING('${ifcGuid('bld|' + P.project)}',${oh},${ifcStr(P.project || 'Gebouw')},'Kopersopties',$,${bPl},$,$,.ELEMENT.,$,$,$)`);
  E(`IFCRELAGGREGATES('${ifcGuid('agg1|' + P.project)}',${oh},$,$,${proj},(${site}))`);
  E(`IFCRELAGGREGATES('${ifcGuid('agg2|' + P.project)}',${oh},$,$,${site},(${bld}))`);
  // stijlen
  const styles = {};
  const styleOf = (st) => { if (styles[st]) return styles[st]; const c = IFCCOL[st] || IFCCOL.Nieuw; const rgb = E(`IFCCOLOURRGB($,${fD(c[0] / 255)},${fD(c[1] / 255)},${fD(c[2] / 255)})`); const sh = E(`IFCSURFACESTYLESHADING(${rgb})`); const ss = E(`IFCSURFACESTYLE(${ifcStr(st)},.BOTH.,(${sh}))`); return (styles[st] = E(`IFCPRESENTATIONSTYLEASSIGNMENT((${ss}))`)); };
  const pt3 = (x, y, z) => E(`IFCCARTESIANPOINT((${fR(x)},${fR(y)},${fR(z)}))`);
  const pt2 = (x, y) => E(`IFCCARTESIANPOINT((${fR(x)},${fR(y)}))`);
  const dir3 = (x, y, z) => E(`IFCDIRECTION((${fD(x)},${fD(y)},${fD(z)}))`);
  const shape = (solids, st) => { for (const s of solids) E(`IFCSTYLEDITEM(${s},(${styleOf(st)}),$)`); const sr = E(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${solids.join(',')}))`); return E(`IFCPRODUCTDEFINITIONSHAPE($,$,(${sr}))`); };
  const box = (cx, cy, w, d, z0, h) => { const p2 = E(`IFCAXIS2PLACEMENT2D(${pt2(cx, cy)},$)`); const pr = E(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${p2},${fR(w)},${fR(d)})`); return E(`IFCEXTRUDEDAREASOLID(${pr},${E(`IFCAXIS2PLACEMENT3D(${pt3(0, 0, z0)},$,$)`)},${DZ},${fR(h)})`); };
  const polySolid = (poly, z0, h) => { const pts = poly.map(([x, y]) => pt2(x, y)); const pl = E(`IFCPOLYLINE((${pts.concat([pts[0]]).join(',')}))`); const pr = E(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${pl})`); return E(`IFCEXTRUDEDAREASOLID(${pr},${E(`IFCAXIS2PLACEMENT3D(${pt3(0, 0, z0)},$,$)`)},${DZ},${fR(h)})`); };
  // originele vorm uit het bronmodel: de STEP-regels worden overgenomen (met nieuwe nummers) in een IfcRepresentationMap,
  // per element een IfcMappedItem met de eenheid van het bronmodel als schaal en de statuskleur
  const gmOf = (name) => { const m = M.find((q) => q.name === name); return m && m.data && m.data.geo ? m.data : null; };
  const geoMemo = new Map();
  const reRefs = (txt, f) => { let out = '', i = 0, q = false; while (i < txt.length) { const ch = txt[i];
      if (ch === "'") { q = !q; out += ch; i++; continue; }
      if (!q && ch === '#') { let j = i + 1; while (j < txt.length && txt[j] >= '0' && txt[j] <= '9') j++; if (j > i + 1) { out += f(+txt.slice(i + 1, j)); i = j; continue; } }
      out += ch; i++; } return out; };
  const copyGeo = (gm, id, stl) => {
    const k = stl + '|' + gm.name + '|' + id; if (geoMemo.has(k)) return geoMemo.get(k);
    const txt = gm.geo[id]; if (txt == null) return body; // context → die van dit bestand
    const ref = E(reRefs(vormHoeken(gm, txt), (r) => copyGeo(gm, r, stl))); geoMemo.set(k, ref);
    if (/^IFCSHAPEREPRESENTATION\s*\(/i.test(txt)) { const m = txt.match(/\(([^()]*)\)\s*\)\s*$/); if (m) for (const r of m[1].match(/#\d+/g) || []) E(`IFCSTYLEDITEM(${copyGeo(gm, +r.slice(1), stl)},(${styleOf(stl)}),$)`); }
    return ref;
  };
  let omOps = null; // bibliotheekobjecten kijken naar -Y, de export rekent met +y = de ruimte in: halve slag om de z-as
  const geoItem = (gm, rid, stl, op) => {
    const k = 'map|' + stl + '|' + gm.name + '|' + rid; let map = geoMemo.get(k);
    if (!map) { map = E(`IFCREPRESENTATIONMAP(${A0},${copyGeo(gm, rid, stl)})`); geoMemo.set(k, map); }
    const mi = E(`IFCMAPPEDITEM(${map},${E(`IFCCARTESIANTRANSFORMATIONOPERATOR3D(${op})`)})`); E(`IFCSTYLEDITEM(${mi},(${styleOf(stl)}),$)`); return mi;
  };
  const geoSamen = (l) => E(`IFCPRODUCTDEFINITIONSHAPE($,$,(${E(`IFCSHAPEREPRESENTATION(${body},'Body','MappedRepresentation',(${l.join(',')}))`)}))`);
  const geoShape = (gm, rid, stl, om) => {
    if (om && !omOps) omOps = `${dir3(-1, 0, 0)},${dir3(0, -1, 0)}`;
    return geoSamen([geoItem(gm, rid, stl, `${om ? omOps : '$,$'},${P0},${fD(gm.U || 1)},$`)]);
  };
  // een punt dat in het model uit losse elementen bestaat: alle onderdelen in één element, elk op zijn plek
  const delenShape = (gm, it, stl) => geoSamen(it.delen.filter((d) => d.rep != null && d.R).map((d) => { const q = deelStelsel(it, d); return geoItem(gm, d.rep, stl, `${dir3(...q.x)},${dir3(...q.y)},${pt3(...q.o)},${fD(gm.U || 1)},${dir3(...q.z)}`); }));
  // vormen uit de 3D-bibliotheek
  const libSolid = (q) => {
    const [t] = q;
    if (t === 'b' || t === 'c') { const [, x, z, a1, a2, a3, a4] = q; const p2 = E(`IFCAXIS2PLACEMENT2D(${pt2(0, 0)},$)`);
      const pr = t === 'b' ? E(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${p2},${fR(a1)},${fR(a2)})`) : E(`IFCCIRCLEPROFILEDEF(.AREA.,$,${p2},${fR(a1)})`);
      const y0 = t === 'b' ? a3 : a2, d = t === 'b' ? a4 : a3;
      return E(`IFCEXTRUDEDAREASOLID(${pr},${E(`IFCAXIS2PLACEMENT3D(${pt3(x, y0, z)},${dir3(0, 1, 0)},${dir3(1, 0, 0)})`)},${DZ},${fR(d)})`); }
    if (t === 'zb') { const [, x, y, w, d, z0, h] = q; return box(x, y, w, d, z0, h); }
    const [, x, y, r, z0, h] = q; const pr = E(`IFCCIRCLEPROFILEDEF(.AREA.,$,${E(`IFCAXIS2PLACEMENT2D(${pt2(x, y)},$)`)},${fR(r)})`);
    return E(`IFCEXTRUDEDAREASOLID(${pr},${E(`IFCAXIS2PLACEMENT3D(${pt3(0, 0, z0)},$,$)`)},${DZ},${fR(h)})`);
  };
  const libMemo = {};
  const libShape = (sym, stl) => { const k = stl + '|' + sym; if (!libMemo[k]) { const P = lib3d(sym); if (!P) return null; const sols = P.map(libSolid); for (const s of sols) E(`IFCSTYLEDITEM(${s},(${styleOf(stl)}),$)`);
      libMemo[k] = E(`IFCREPRESENTATIONMAP(${A0},${E(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${sols.join(',')}))`)})`); }
    const mi = E(`IFCMAPPEDITEM(${libMemo[k]},${E(`IFCCARTESIANTRANSFORMATIONOPERATOR3D($,$,${P0},1.,$)`)})`); E(`IFCSTYLEDITEM(${mi},(${styleOf(stl)}),$)`);
    return E(`IFCPRODUCTDEFINITIONSHAPE($,$,(${E(`IFCSHAPEREPRESENTATION(${body},'Body','MappedRepresentation',(${mi}))`)}))`); };
  const elevOf = (k) => (G.storeys.find((s) => s.key === k) || { elev: 0 }).elev || 0;
  // plaatsing met de assen van het origineel, eventueel om de z-as gedraaid (th, wereld, radialen); x, y in planassen
  const placeR = (k, x, y, z, R, th) => { const c = Math.cos(th || 0), s = Math.sin(th || 0); const rz = (v) => [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
    const ax = rz([R[0], R[3], R[6]]), az = rz([R[2], R[5], R[8]]);
    return E(`IFCLOCALPLACEMENT(${stOf[k].pl},${E(`IFCAXIS2PLACEMENT3D(${pt3(x, -y, z)},${dir3(az[0], az[1], az[2])},${dir3(ax[0], ax[1], ax[2])})`)})`); };
  // voorbeeldelement met dezelfde soort uit het model (voor nieuwe punten): het dichtstbij op dezelfde bouwlaag
  const tplBy = {}; for (const it of G.items.values()) if (it.rep != null && it.R && gmOf(it.model)) (tplBy[it.kind] ||= []).push(it);
  const findTpl = (sym, st, x, y) => { const c = tplBy[sym] || tplBy[LIB_ALIAS[sym]]; if (!c) return null; let best = null, bd = Infinity; for (const it of c) { const d = (it.st === st ? 0 : 1e9) + Math.hypot(it.x - x, it.y - y); if (d < bd) { bd = d; best = it; } } return best; };
  // verdiepingen
  const stKeys = [...new Set(opts.map((o) => o.st).concat(boxes.map((b) => b.st)))].sort((a, b) => G.storeys.findIndex((s) => s.key === a) - G.storeys.findIndex((s) => s.key === b)); const stOf = {}; const cont = {};
  for (const k of stKeys) {
    const s = G.storeys.find((q) => q.key === k) || { name: k, elev: 0 };
    const pl = E(`IFCLOCALPLACEMENT(${bPl},${E(`IFCAXIS2PLACEMENT3D(${pt3(0, 0, s.elev || 0)},$,$)`)})`);
    stOf[k] = { pl, id: E(`IFCBUILDINGSTOREY('${ifcGuid('st|' + P.project + '|' + k)}',${oh},${ifcStr(s.name)},$,$,${pl},$,$,.ELEMENT.,${fR(s.elev || 0)})`) }; cont[k] = [];
  }
  E(`IFCRELAGGREGATES('${ifcGuid('agg3|' + P.project + stKeys.join())}',${oh},$,$,${bld},(${stKeys.map((k) => stOf[k].id).join(',')}))`);
  // plaatsing in wereld-mm (planas y is omgedraaid)
  const place = (k, x, y, z, tx, ty) => { const l = Math.hypot(tx, ty) || 1; return E(`IFCLOCALPLACEMENT(${stOf[k].pl},${E(`IFCAXIS2PLACEMENT3D(${pt3(x, -y, z)},${DZ},${dir3(tx / l, -ty / l, 0)})`)})`); };
  const psets = []; const byBnr = {}; const famGroups = {};
  const addPset = (el, name, props) => { const ps = props.filter((p) => p[2] != null && p[2] !== '').map(([nm, ty, v]) => E(`IFCPROPERTYSINGLEVALUE(${ifcStr(nm)},$,${ty === 'b' ? `IFCBOOLEAN(${v ? '.T.' : '.F.'})` : ty === 'l' ? `IFCLENGTHMEASURE(${fR(v)})` : ty === 'm' ? `IFCMONETARYMEASURE(${fR(v)})` : ty === 't' ? `IFCTEXT(${ifcStr(v)})` : `IFCLABEL(${ifcStr(v)})`},$)`));
    if (!ps.length) return; const pset = E(`IFCPROPERTYSET('${ifcGuid('ps|' + name + el)}',${oh},${ifcStr(name)},$,(${ps.join(',')}))`); psets.push([el, pset]); };
  const statusOf = (o) => o.kind === 'remove' || o.kind === 'demo' || o.kind === 'doorrm' ? 'Vervalt' : o.kind === 'change' || o.kind === 'door' || o.kind === 'vlak' ? 'Gewijzigd' : o.kind === 'move' || o.kind === 'raamitem' ? 'Verplaatst' : 'Nieuw';
  const optProps = (o, st, extra = []) => {
    const mo = o.parent && optById(o.parent); const it = o.ref && G.items.get(o.ref);
    return [['Bouwnummer', 'x', o.bnr], ['Huisnummer', 'x', G.huis && G.huis[o.bnr]], ['Optiecode', 'x', optTag(o)], ['Omschrijving', 't', optDesc(o)], ['Ook op dit punt', 't', ookOpPunt(o)], ['Status', 'x', st], ['Ruimte', 'x', o.room],
      ['Prijs', 'm', optPrice(o)], ['Moederoptie', 'x', mo ? `${optTag(mo)} ${optDesc(mo)}`.trim() : null], ['Brandwerende doos', 'b', o.bw ? true : null], ['Aparte groep', 'b', o.ag ? true : null],
      ['Ten behoeve van', 'x', o.tbv], ['Opmerking', 't', o.note], ['Oorspronkelijk element', 'x', it ? it.guid : null], ['Andere onderdelen', 'x', it && it.delen ? it.delen.slice(1).map((d) => d.guid).join(', ') : null], ['Optie-id', 'x', o.id], ['Vastgelegd op', 'x', o.d]].concat(extra);
  };
  const SYMW = (sym) => sym === 'pv-paneel' ? 1720 : /^raam-(\d)/.test(sym) ? 71 * +sym.slice(5) + 10 : /^vloerpot/.test(sym) ? 250 : /-4$/.test(sym) ? 284 : /-3$|wcd-sch/.test(sym) ? 213 : /-2|perilex|kook3f/.test(sym) ? 142 : 71;
  const SYMN = { 'wcd-2-duo': 'Wandcontactdoos dubbel duo', 'sch-1x2': 'Schakelaar 2x enkelpolig', 'lp-verhuisfitting': 'Verhuisfitting', 'data-ll': 'Data-leiding (niet afgemonteerd)', 'ibd-brandwerend': 'Brandwerende inbouwdoos', aardlek: 'Aardlekschakelaar', 'ev-lader': 'Laadstation', 'pv-paneel': 'PV-paneel', 'pv-omvormer': 'PV-omvormer', 'raam-1': 'Afdekraam 1-voudig', 'raam-2': 'Afdekraam 2-voudig', 'raam-3': 'Afdekraam 3-voudig', 'raam-4': 'Afdekraam 4-voudig', 'raam-5': 'Afdekraam 5-voudig', 'wcd-1': 'Wandcontactdoos enkel', 'wcd-2': 'Wandcontactdoos dubbel', 'wcd-2v': 'Wandcontactdoos dubbel (verticaal)', 'wcd-2x': 'Wandcontactdoos dubbel (2× doos)', 'wcd-3': 'Wandcontactdoos 3-voudig', 'wcd-mk': 'Wandcontactdoos meterkast', 'wcd-4': 'Wandcontactdoos 4-voudig', 'wcd-1-sw': 'Wandcontactdoos enkel spatwaterdicht', 'wcd-2-sw': 'Wandcontactdoos dubbel spatwaterdicht', 'sch-1': 'Schakelaar enkelpolig', 'sch-2': 'Schakelaar serie', 'wcd-sch': 'Wandcontactdoos met schakelaar', 'wcd-s': 'Wandcontactdoos geschakeld', 'vloerpot-1': 'Vloerpot enkele wcd', 'vloerpot-2': 'Vloerpot dubbele wcd', 'vloerpot-2d': 'Vloerpot dubbele wcd en data', perilex: 'Perilex 2x230V (kookgroep, 2 groepen)', kook3f: 'Perilex 400V (3-fase)', cee: 'CEE-form 400V', 'cee-sw': 'CEE-form 400V waterdicht', 'lp-plafond': 'Lichtpunt plafond', 'lp-wand': 'Lichtpunt wand', ll: 'Loze leiding', th: 'Ruimtethermostaat', co2: 'CO2-bediening', data: 'Data/CAI', rm: 'Rookmelder' };
  const symName = (sym) => SYMN[sym] || NAMES[sym] || sym;
  const point = (o, st, sym, x, y, h, dx, dy, key, isSw, tpl, vert) => {
    const vp = /^vloerpot/.test(sym); const w = SYMW(sym);
    if (tpl === undefined) tpl = findTpl(sym, o.st, x, y);
    const gm = tpl && tpl.rep != null && tpl.R ? gmOf(tpl.model) : null;
    let pl, shp; const bl = gm ? null : libItem(sym);
    if (gm) { // originele vorm: assen van het voorbeeld, gedraaid naar de nieuwe wand; hoogte ten opzichte van de montagehoogte
      const th = -(Math.atan2(dy || 0, dx || 0) - Math.atan2(tpl.dy || 0, tpl.dx || 0));
      const zr = (vp ? 0 : h) + ((tpl.z - elevOf(tpl.st)) - (tpl.h || 0));
      pl = placeR(o.st, x, y, zr, tpl.R, th); shp = tpl.delen ? delenShape(gm, tpl, st) : geoShape(gm, tpl.rep, st);
    } else { pl = vert ? E(`IFCLOCALPLACEMENT(${stOf[o.st].pl},${E(`IFCAXIS2PLACEMENT3D(${pt3(x, -y, h)},${dir3(dy || 0, dx || 0, 0)},${DZ})`)})`) : place(o.st, x, y, vp ? 0 : h, -dy || 1, dx || 0); shp = (bl && geoShape({ ...bl.lib, name: 'bibliotheek|' + bl.lib.name }, bl.it.rep, st, true)) || libShape(sym, st) || shape([vp ? box(0, 0, w, w, -80, 80) : box(0, 25, w, 50, -35, 70)], st); } // lokale x langs de wand, +y = de ruimte in
    const ent = isSw || /^(sch|th|co2)/.test(sym) ? 'IFCFLOWCONTROLLER' : sym === 'll' ? 'IFCFLOWSEGMENT' : 'IFCFLOWTERMINAL';
    const el = E(`${ent}('${ifcGuid(key)}',${oh},${ifcStr(o.blind ? 'Blindplaat' : `${optTag(o) ? optTag(o) + ' ' : ''}${symName(sym)}`)},${ifcStr(optDesc(o))},${ifcStr(st + ' – ' + symName(sym))},${pl},${shp},$)`);
    addPset(el, 'BIM_Kopersoptie', optProps(o, st, [['Symbool', 'x', symName(sym)], ['Montagehoogte', 'l', vp ? 0 : h], ['Vorm', 'x', gm ? `origineel uit ${tpl.model} (${String(tpl.name || '').replace(/:\d+$/, '')})` : bl ? `${bl.lib === STDLIB ? 'ingebouwde merkloze bibliotheek' : 'bibliotheek ' + bl.lib.name} (${bl.it.name})` : lib3d(sym) ? 'standaardvorm uit de 3D-bibliotheek van de tool' : 'schematisch blok']]));
    return el;
  };
  let count = 0;
  // extra aardlekschakelaar: als element in de meterkast, bij de wcd van de meterkast
  { const ea = C('aardlek'); if (ea) for (const b of [...new Set(opts.map((o) => o.bnr).filter(Boolean))]) { try {
    if (!calc(b).lines.some((l) => l.code === ea.code && l.desc === ea.desc)) continue; const mk = [...G.items.values()].find((it) => it.bnr === b && it.kind === 'wcd-mk'); if (!mk) continue;
    opts = opts.concat([{ id: 'aardlek|' + b, kind: 'add', role: 'aardlek', ck: ea.key, code: ea.code, desc: ea.desc, sym: 'aardlek', st: mk.st, bnr: b, room: mk.room, x: mk.x, y: mk.y, h: (mk.h || 0) + 450, dx: mk.dx, dy: mk.dy }]); } catch { /* geen berekening */ } } }
  for (const o of opts) {
    if (o.kind === 'bij') continue; // staat bij de hoofdoptie van het punt
    const st = statusOf(o); const els = [];
    if (o.kind === 'raam') {
      els.push(point(o, st, 'raam-' + (o.n || 2), o.x, o.y, o.h, o.dx, o.dy, o.id, false, null, o.dir === 'v'));
      const used = raamBezet(o); for (let i = 0; i < (o.n || 2); i++) if (!used.has(i)) { const p = raamSlotPos(o, i); els.push(point({ ...o, blind: 1, desc: 'Blindplaat (leeg vak in afdekraam)' }, st, 'll', p.x, p.y, p.h, o.dx, o.dy, o.id + '|blind' + i, false, null)); }
    } else if (o.kind === 'add' || o.kind === 'move' || o.kind === 'raamitem' || o.kind === 'change' || o.kind === 'remove') {
      const it = o.ref && G.items.get(o.ref);
      if ((o.kind === 'move' || o.kind === 'raamitem') && it) els.push(point(o, 'Vervalt', it.kind, it.x, it.y, it.h, it.dx, it.dy, o.id + '|oud', false, it));
      const sym = o.kind === 'remove' ? (it ? it.kind : o.sym) : o.sym;
      const src = o.kind === 'remove' || o.kind === 'change' ? (it || o) : o;
      // eigen vorm: bij verplaatsen en vervallen het element zelf, bij wijzigen een voorbeeld van het nieuwe symbool (anders het element zelf)
      const inRaam = o.kind === 'raamitem' && it && it.delen && it.wcd ? { ...it, delen: it.delen.slice(1) } : null; // in een afdekraam: zonder het eigen raam
      const tp = inRaam || it && (o.kind === 'remove' || o.kind === 'raamitem' || (o.kind === 'move' && (!o.sym || o.sym === it.kind))) ? inRaam || it : o.kind === 'change' ? (findTpl(sym, o.st, src.x, src.y) || (it && it.kind === sym ? it : null)) : undefined;
      els.push(point(o, st, sym, src.x, src.y, src.h != null ? src.h : o.h, src.dx, src.dy, o.id, false, tp));
      if (o.sw) els.push(point(o, st, 'sch-1', o.sw.x, o.sw.y, o.sw.h || 1050, o.sw.dx, o.sw.dy, o.id + '|sch', true));
      if (o.raam && o.kind !== 'remove') els.push(point(o, st, o.raam, src.x, src.y, src.h != null ? src.h : o.h, src.dx, src.dy, o.id + '|raam', false, null));
      if (o.bw && o.kind !== 'remove' && bwAllowed(o)) els.push(point(o, st, 'ibd-brandwerend', src.x, src.y, src.h != null ? src.h : o.h, src.dx, src.dy, o.id + '|bw', false, null));
    } else if (o.kind === 'wall') {
      const Lw = Math.hypot(o.x2 - o.x1, o.y2 - o.y1); const pl = place(o.st, o.x1, o.y1, 0, o.x2 - o.x1, o.y2 - o.y1);
      const el = E(`IFCWALL('${ifcGuid(o.id)}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}Extra wand`)},${ifcStr(optDesc(o))},${ifcStr((WANDMAT[o.mat] || [o.mat])[0])},${pl},${shape([box(Lw / 2, 0, Lw, o.t, 0, o.hw || 2600)], st)},$)`);
      const mat = E(`IFCMATERIAL(${ifcStr((WANDMAT[o.mat] || [o.mat || 'Wand'])[0])})`); E(`IFCRELASSOCIATESMATERIAL('${ifcGuid(o.id + '|mat')}',${oh},$,$,(${el}),${mat})`);
      addPset(el, 'BIM_Kopersoptie', optProps(o, st, [['Lengte', 'l', Lw], ['Hoogte', 'l', o.hw || 2600], ['Dikte', 'l', o.t], ['Tot plafond', 'b', o.plaf !== false]]));
      addPset(el, 'Pset_WallCommon', [['IsExternal', 'b', false], ['LoadBearing', 'b', false], ['Reference', 'x', 'Kopersoptie']]);
      els.push(el);
    } else if (o.kind === 'demo') {
      const dz = demoZ(o);
      const pl = E(`IFCLOCALPLACEMENT(${stOf[o.st].pl},${A0})`); const poly = demoPoly(o).map(([x, y]) => [x, -y]);
      const el = E(`IFCBUILDINGELEMENTPROXY('${ifcGuid(o.id)}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}Te slopen wanddeel`)},${ifcStr(optDesc(o))},${ifcStr('Vervalt – wanddeel')},${pl},${shape([polySolid(poly, dz.zb, dz.zt - dz.zb)], 'Vervalt')},$,$)`);
      addPset(el, 'BIM_Kopersoptie', optProps(o, st, [['Lengte', 'l', Math.hypot(o.x2 - o.x1, o.y2 - o.y1)], ['Onderkant', 'l', dz.zb], ['Bovenkant', 'l', dz.zt], ['Wand', 'x', o.wname], ['Materiaal', 'x', o.mat]]));
      els.push(el);
    } else if (o.kind === 'vlak') {
      const pl = E(`IFCLOCALPLACEMENT(${stOf[o.st].pl},${A0})`); const poly = o.poly.map(([x, y]) => [x, -y]);
      const el = E(`IFCBUILDINGELEMENTPROXY('${ifcGuid(o.id)}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}${optDesc(o)}`)},${ifcStr(o.offerte ? 'Offerte ' + o.offerte : 'Offerte nog in te vullen')},${ifcStr('Gewijzigd – vlak volgens offerte')},${pl},${shape([polySolid(poly, 0, 15)], 'Gewijzigd')},$,$)`);
      addPset(el, 'BIM_Kopersoptie', optProps(o, 'Gewijzigd', [['Offerte', 'x', o.offerte], ['Oppervlakte (m2)', 'x', (Math.abs(o.poly.reduce((s2, p, i) => { const q = o.poly[(i + 1) % o.poly.length]; return s2 + p[0] * q[1] - q[0] * p[1]; }, 0) / 2) / 1e6).toFixed(2)]]));
      els.push(el);
    } else if (o.kind === 'achterhout') {
      const f = o.face; const Lf = Math.hypot(f.bx - f.ax, f.by - f.ay) || 1; const tx = (f.bx - f.ax) / Lf, ty = (f.by - f.ay) / Lf;
      const pl = place(o.st, f.ax + tx * o.u, f.ay + ty * o.u, o.z, tx, ty);
      const sgn = Math.sign(-ty * f.nx + tx * f.ny) || 1; // lokale y t.o.v. de ruimtekant
      const el = E(`IFCMEMBER('${ifcGuid(o.id)}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}Achterhout`)},${ifcStr(optDesc(o))},'Achterhout in metalstud',${pl},${shape([box(o.w / 2, sgn * 21.5, o.w, 18, 0, o.h)], st)},$)`);
      addPset(el, 'BIM_Kopersoptie', optProps(o, st, [['Breedte', 'l', o.w], ['Hoogte', 'l', o.h], ['Onderkant', 'l', o.z]]));
      els.push(el);
    } else if (o.kind === 'doorrm' || o.kind === 'doorfill') {
      const r = doorRect(o.st, o.ref); const d = doorByKey(o.st, o.ref); if (!r || !d) continue; const sE = (G.storeys.find((q) => q.key === o.st) || { elev: 0 }).elev;
      const pl = E(`IFCLOCALPLACEMENT(${stOf[o.st].pl},${A0})`); const poly = r.map(([x, y]) => [x, -y]); const h = Math.max(1800, Math.round(d.z1 - sE)); const nm = String(d.name || 'deur').replace(/:\d+$/, '');
      const dgm = d.rep != null && d.R && d.org ? gmOf(d.src) : null;
      if (o.kind === 'doorrm') { const el = E(`IFCBUILDINGELEMENTPROXY('${ifcGuid(o.id)}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}Deur vervalt`)},${ifcStr(optDesc(o))},${ifcStr('Vervalt – deur en kozijn')},${dgm ? placeR(o.st, d.org[0], -d.org[1], d.org[2] - sE, d.R, 0) : pl},${dgm ? geoShape(dgm, d.rep, 'Vervalt') : shape([polySolid(poly, 0, h)], 'Vervalt')},$,$)`);
        addPset(el, 'BIM_Kopersoptie', optProps(o, 'Vervalt', [['Deur', 'x', nm], ['Breedte kozijn', 'l', o.w]])); els.push(el);
        if (doorFillsGap(o)) { const mn = o.fmat ? matName(o.fmat) : 'zelfde als wand'; const plF = E(`IFCLOCALPLACEMENT(${stOf[o.st].pl},${A0})`);
          const elF = E(`IFCWALL('${ifcGuid(o.id + '|dicht')}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}Deurgat dichtzetten`)},${ifcStr(optDesc(o))},${ifcStr(mn)},${plF},${shape([polySolid(poly, 0, h)], 'Nieuw')},$)`);
          addPset(elF, 'BIM_Kopersoptie', optProps(o, 'Nieuw', [['Deur', 'x', nm], ['Materiaal', 'x', mn], ...(o.fwand ? [['Wand', 'x', o.fwand]] : [])])); els.push(elF); } }
      else { const el = E(`IFCWALL('${ifcGuid(o.id)}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}Deurgat vullen`)},${ifcStr(optDesc(o))},${ifcStr((WANDMAT[o.mat] || [o.mat])[0])},${pl},${shape([polySolid(poly, 0, h)], st)},$)`);
        addPset(el, 'BIM_Kopersoptie', optProps(o, st, [['Deur', 'x', nm], ['Materiaal', 'x', (WANDMAT[o.mat] || [o.mat])[0]]])); els.push(el); }
    } else if (o.kind === 'door') {
      // draairichting deur gewijzigd: oude draaicirkel (vervalt) en nieuwe draaicirkel als dunne vlakken op de vloer
      const d = doorByKey(o.st, o.ref); const fr = d && doorFrame(G.by[o.st], d); if (!fr) continue;
      const pl = E(`IFCLOCALPLACEMENT(${stOf[o.st].pl},${A0})`); const plO = E(`IFCLOCALPLACEMENT(${stOf[o.st].pl},${A0})`); /* elk object een eigen plaatsing (IFC2x3) */ const toW = (pp) => pp.map(([x, y]) => [x, -y]);
      const nw = toW(d.poly.map((q) => deurPunt(fr, q, o))), od = toW(d.poly);
      if (o.dv) { // verplaatst: deur en kozijn op de oude plek vervallen, op de nieuwe plek komen ze terug, en het oude gat gaat dicht
        const w = deurenWeg(o.st).find((q) => q.o === o), sE = (G.storeys.find((q) => q.key === o.st) || { elev: 0 }).elev, h = Math.max(1800, Math.round(d.z1 - sE)), los = () => E(`IFCLOCALPLACEMENT(${stOf[o.st].pl},${A0})`), titel = optTag(o) ? optTag(o) + ' ' : '';
        for (const e of (G.by[o.st].doors || []).filter((q) => q === d || deurMee(o.st, q.poly) === null ? q === d : deurMee(o.st, q.poly).o === o)) { const em = e.rep != null && e.R && e.org ? gmOf(e.src) : null, en = naamKort(e.name) || 'deur'; if (!em) continue;
          for (const [stt, dx, dy] of [['Vervalt', 0, 0], ['Nieuw', fr.t[0] * o.dv, fr.t[1] * o.dv]]) { if (stt === 'Nieuw' && (o.fh || o.fs) && e === d) continue; const el = E(`IFCBUILDINGELEMENTPROXY('${ifcGuid(o.id + '|' + stt + '|' + e.key)}',${oh},${ifcStr(`${titel}${e.t === 'd' ? 'Deur' : 'Kozijn'} ${stt === 'Nieuw' ? 'nieuwe plek' : 'oude plek'}`)},${ifcStr(optDesc(o))},${ifcStr(`${stt} – deur verplaatst`)},${placeR(o.st, e.org[0] + dx, -e.org[1] + dy, e.org[2] - sE, e.R, 0)},${geoShape(em, e.rep, stt)},$,$)`); addPset(el, 'BIM_Kopersoptie', optProps(o, stt, [['Element', 'x', en], ['Verschuiving', 'l', Math.abs(o.dv)]])); els.push(el); } }
        for (const [i, [a, b]] of (w ? w.vul : []).entries()) { const el = E(`IFCWALL('${ifcGuid(o.id + '|vul' + i)}',${oh},${ifcStr(`${titel}Deurgat dichtzetten`)},${ifcStr(optDesc(o))},${ifcStr(o.fmat ? matName(o.fmat) : 'zelfde als wand')},${los()},${shape([polySolid(toW(strookPoly(w, a, b)), 0, h)], 'Nieuw')},$)`); addPset(el, 'BIM_Kopersoptie', optProps(o, 'Nieuw', [['Deur', 'x', naamKort(d.name) || 'deur'], ['Materiaal', 'x', o.fmat ? matName(o.fmat) : 'zelfde als wand']])); els.push(el); }
        for (const [i, [a, b]] of (w ? w.gat : []).entries()) { const el = E(`IFCBUILDINGELEMENTPROXY('${ifcGuid(o.id + '|gat' + i)}',${oh},${ifcStr(`${titel}Nieuw deurgat (wand vervalt)`)},${ifcStr(optDesc(o))},'Vervalt – wanddeel',${los()},${shape([polySolid(toW(strookPoly(w, a, b)), 0, h)], 'Vervalt')},$,$)`); addPset(el, 'BIM_Kopersoptie', optProps(o, 'Vervalt', [['Breedte', 'l', b - a]])); els.push(el); }
      }
      const nm = String(d.name || 'deur').replace(/:\d+$/, '');
      const elN = E(`IFCBUILDINGELEMENTPROXY('${ifcGuid(o.id)}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}Draairichting deur (nieuw)`)},${ifcStr(optDesc(o))},${ifcStr('Gewijzigd – draairichting deur')},${pl},${shape([polySolid(nw, 0, 20)], 'Gewijzigd')},$,$)`);
      const elO = E(`IFCBUILDINGELEMENTPROXY('${ifcGuid(o.id + '|oud')}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}Draairichting deur (oud)`)},${ifcStr(optDesc(o))},${ifcStr('Vervalt – draairichting deur')},${plO},${shape([polySolid(od, 0, 10)], 'Vervalt')},$,$)`);
      const extra = [['Deur', 'x', nm], ['Scharnierkant omgedraaid', 'b', !!o.fh], ['Andere kant op draaiend', 'b', !!o.fs], ['Schakelaars meeverplaatst', 'b', !!o.mv]];
      addPset(elN, 'BIM_Kopersoptie', optProps(o, 'Gewijzigd', extra)); addPset(elO, 'BIM_Kopersoptie', optProps(o, 'Vervalt', extra));
      els.push(elN, elO);
    } else if (o.kind === 'group') {
      const g = E(`IFCGROUP('${ifcGuid(o.id)}',${oh},${ifcStr(`${optTag(o) ? optTag(o) + ' ' : ''}${optDesc(o)}`)},'Samengestelde kopersoptie','Kopersoptie')`);
      addPset(g, 'BIM_Kopersoptie', optProps(o, st)); famGroups[o.id] = { g, els: [] }; continue;
    } else continue;
    count++;
    for (const el of els) { cont[o.st].push(el); (byBnr[o.bnr] = byBnr[o.bnr] || []).push(el); }
    let top = o; while (top.parent && optById(top.parent)) top = optById(top.parent);
    if (top !== o) (famGroups['_' + top.id] = famGroups['_' + top.id] || { top, els: [] }).els.push(...els);
  }
  // 3D-box per bouwnummer: IfcSpace in de vorm van de woningcontour, gegroepeerd in een IfcZone
  const zones = {}; const spByStorey = {};
  for (const bx of boxes) {
    const s = G.storeys.find((q) => q.key === bx.st) || { elev: 0, name: bx.st };
    const pl = E(`IFCLOCALPLACEMENT(${stOf[bx.st].pl},${A0})`); const poly = bx.poly.map(([x, y]) => [x, -y]);
    const rgb = E(`IFCCOLOURRGB($,0.122,0.435,0.82)`); const rend = E(`IFCSURFACESTYLERENDERING(${rgb},0.75,$,$,$,$,$,$,.NOTDEFINED.)`);
    const ss = E(`IFCSURFACESTYLE('Bouwnummer-box',.BOTH.,(${rend}))`); const psa = E(`IFCPRESENTATIONSTYLEASSIGNMENT((${ss}))`);
    const sol = polySolid(poly, bx.z0 - (s.elev || 0), bx.z1 - bx.z0); E(`IFCSTYLEDITEM(${sol},(${psa}),$)`);
    const sr = E(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${sol}))`); const pds = E(`IFCPRODUCTDEFINITIONSHAPE($,$,(${sr}))`);
    const nm = 'Bouwnummer ' + bx.bnr; const key = 'box|' + P.project + '|' + bx.st + '|' + bx.bnr + '|' + bx.poly.length + '|' + Math.round(polyArea(bx.poly));
    const sp = E(`IFCSPACE('${ifcGuid(key)}',${oh},${ifcStr(bx.bnr)},${ifcStr(nm + (G.huis && G.huis[bx.bnr] ? ' · huisnr ' + G.huis[bx.bnr] : ''))},'Bouwnummer-box',${pl},${pds},${ifcStr(nm)},.ELEMENT.,.INTERNAL.,$)`);
    (spByStorey[bx.st] = spByStorey[bx.st] || []).push(sp); (zones[bx.bnr] = zones[bx.bnr] || []).push(sp);
    addPset(sp, 'BIM_Bouwnummer', [['Bouwnummer', 'x', bx.bnr], ['Huisnummer', 'x', G.huis && G.huis[bx.bnr]], ['Bouwlaag', 'x', s.name], ['Contour', 'x', bx.src], ['Oppervlakte contour (m2)', 'x', (Math.round(polyArea(bx.poly) / 1e4) / 100).toFixed(2)], ['Hoogte', 'l', bx.z1 - bx.z0], ['Aantal opties', 'x', String(opts.filter((o) => o.bnr === bx.bnr && o.st === bx.st && o.kind !== 'group').length)]]);
  }
  for (const [k, sps] of Object.entries(spByStorey)) E(`IFCRELAGGREGATES('${ifcGuid('aggsp|' + k + title)}',${oh},$,$,${stOf[k].id},(${sps.join(',')}))`);
  for (const [b, sps] of Object.entries(zones)) { const z = E(`IFCZONE('${ifcGuid('zone|' + P.project + '|' + b)}',${oh},${ifcStr('Bouwnummer ' + b)},${ifcStr(G.huis && G.huis[b] ? 'Huisnummer ' + G.huis[b] : null)},'Woning')`); E(`IFCRELASSIGNSTOGROUP('${ifcGuid('zr|' + b + title)}',${oh},$,$,(${sps.join(',')}),$,${z})`); }
  for (const k of stKeys) if (cont[k].length) E(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${ifcGuid('cont|' + k + cont[k].length + title)}',${oh},$,$,(${cont[k].join(',')}),${stOf[k].id})`);
  for (const [el, ps] of psets) E(`IFCRELDEFINESBYPROPERTIES('${ifcGuid('rdp|' + el + ps + title)}',${oh},$,$,(${el}),${ps})`);
  for (const [b, els] of Object.entries(byBnr)) { const g = E(`IFCGROUP('${ifcGuid('bnr|' + P.project + '|' + b)}',${oh},${ifcStr('Bouwnummer ' + b + (G.huis && G.huis[b] ? ' (huisnr ' + G.huis[b] + ')' : ''))},'Kopersopties per woning','Woning')`); E(`IFCRELASSIGNSTOGROUP('${ifcGuid('rag|' + b + title)}',${oh},$,$,(${els.join(',')}),$,${g})`); }
  for (const [k, f] of Object.entries(famGroups)) { if (!k.startsWith('_')) continue; const tg = famGroups[f.top.id]; let g = tg && tg.g;
    if (!g) g = E(`IFCGROUP('${ifcGuid(f.top.id + '|fam')}',${oh},${ifcStr(`${optTag(f.top) ? optTag(f.top) + ' ' : ''}${optDesc(f.top)}`)},'Moeder-kind kopersoptie','Kopersoptie')`);
    E(`IFCRELASSIGNSTOGROUP('${ifcGuid('famr|' + k + title)}',${oh},$,$,(${f.els.join(',')}),$,${g})`); }
  const now = new Date().toISOString().slice(0, 19);
  const hdr = `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [CoordinationView_V2.0]'),'2;1');\nFILE_NAME(${ifcStr(title + '.ifc')},'${now}',(''),('B-IM Menheerse'),'Kopersopties elektra','Kopersopties elektra','');\nFILE_SCHEMA(('IFC2X3'));\nENDSEC;\nDATA;\n`;
  return { text: hdr + L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n', count, boxes: boxes.length };
}
// zip: src/zip.js (gedeeld met IFC Positioneren; gecomprimeerd waar de browser dat kan). .ifc mag niet los gedownload worden
const makeZip = (files) => IfcZip.zipMany(files);
async function exportIfc() {
  await stdLib();
  const ex = P.options.filter((o) => o.st && G.storeys.some((s) => s.key === o.st));
  const allB = [...new Set(G.storeys.flatMap((s) => (G.by[s.key] ? G.by[s.key].spaces : []).filter((q) => q.bnr).map((q) => q.bnr)))];
  if (!ex.length && !allB.length) { toast('Er zijn nog geen opties of bouwnummers om te exporteren.'); return; }
  const bnrs = [...new Set(ex.map((o) => o.bnr).filter(Boolean).concat(allB))].sort((a, b) => String(a).localeCompare(String(b), 'nl', { numeric: true }));
  const sts = G.storeys.filter((s) => ex.some((o) => o.st === s.key) || (G.by[s.key] && G.by[s.key].spaces.some((q) => q.bnr)));
  const cnt = (f) => ex.filter(f).length;
  const body = `<p class="muted" style="margin-top:0">Nieuwe elementen in magenta, vervallen elementen in rood, op de coördinaten van het IFC-model. Elk element krijgt de eigenschappenset <b>BIM_Kopersoptie</b> (bouwnummer, optiecode, omschrijving, status, ruimte, prijs, moederoptie).</p>
  <div class="ifcx">
   <label class="ck"><input type="radio" name="ifcs" value="w" checked> Per woning</label>
   <select id="ifcW">${UI.bnr && bnrs.includes(UI.bnr) ? '' : ''}${bnrs.map((b) => `<option value="${esc(b)}" ${b === UI.bnr ? 'selected' : ''}>Bouwnummer ${esc(b)}${G.huis && G.huis[b] ? ' · huisnr ' + esc(G.huis[b]) : ''} (${cnt((o) => o.bnr === b)})</option>`).join('')}<option value="*" ${UI.bnr && bnrs.includes(UI.bnr) ? '' : 'selected'}>Alle woningen, elk een eigen bestand</option></select>
   <label class="ck"><input type="radio" name="ifcs" value="s"> Per bouwlaag</label>
   <select id="ifcS">${sts.map((s) => `<option value="${s.key}" ${s.key === UI.storey ? 'selected' : ''}>${esc(s.name)} (${cnt((o) => o.st === s.key)})</option>`).join('')}<option value="*">Alle bouwlagen, elk een eigen bestand</option></select>
   <label class="ck"><input type="radio" name="ifcs" value="b"> Alle wijzigingen</label>
   <span class="muted">Alle ${ex.length} opties van alle woningen en bouwlagen in één bestand</span>
  </div>
  <label class="ck" style="margin-top:12px"><input type="checkbox" id="ifcBox" ${P.ifcBox === false ? '' : 'checked'}> 3D-box per bouwnummer meenemen <span class="muted">(IfcSpace in de vorm van de woningcontour, per woning in een IfcZone; in Solibri/Dalux aan en uit te zetten)</span></label>`;
  const d = $('#dlg'); const r = dialog('Opties exporteren als IFC2x3', body, [{ label: 'Exporteren', cls: 'primary' }, { label: 'Annuleren' }]);
  const sel = { w: $('#ifcW'), s: $('#ifcS') }; for (const k in sel) sel[k].onchange = () => { d.querySelector(`input[name=ifcs][value=${k}]`).checked = true; };
  let mode = 'w', wv = '*', sv = UI.storey; d.addEventListener('change', () => { const c = d.querySelector('input[name=ifcs]:checked'); if (c) mode = c.value; wv = sel.w.value; sv = sel.s.value; });
  wv = sel.w.value; sv = sel.s.value;
  let withBox = $('#ifcBox').checked; $('#ifcBox').onchange = (e) => { withBox = e.target.checked; };
  const res = await r; if (res.i !== 0) return; P.ifcBox = withBox; persist();
  const bx = (f) => (withBox ? allBoxes(f) : []);
  const base = (P.project || 'project').replace(/[^\w.-]+/g, '_');
  const files = []; let zipName;
  const add = (title, list, boxes) => { if (!list.length && !boxes.length) return; const b = buildIfc(list, title, boxes); files.push({ name: title.replace(/[^\w.-]+/g, '_') + '.ifc', data: b.text }); };
  if (mode === 'w') {
    const list = wv === '*' ? bnrs : [wv];
    for (const b of list) { const os = ex.filter((o) => o.bnr === b); if (wv === '*' && !os.length && !withBox) continue; add(`${base}_kopersopties_bnr${b}`, os, bx((k, q) => q === b)); }
    zipName = `${base}_kopersopties_IFC2x3_${wv === '*' ? 'per_woning' : 'bnr' + wv}.zip`;
  } else if (mode === 's') {
    const list = sv === '*' ? sts : sts.filter((s) => s.key === sv);
    for (const s of list) add(`${base}_kopersopties_${s.name}`, ex.filter((o) => o.st === s.key), bx((k) => k === s.key));
    zipName = `${base}_kopersopties_IFC2x3_${sv === '*' ? 'per_bouwlaag' : (sts.find((s) => s.key === sv) || {}).name || sv}.zip`.replace(/[^\w.-]+/g, '_');
  } else { add(`${base}_kopersopties_alle_wijzigingen`, ex, bx(null)); zipName = `${base}_kopersopties_IFC2x3_alle_wijzigingen.zip`; }
  if (!files.length) { toast('Geen opties in deze keuze.'); return; }
  await download(zipName, await makeZip(files));
  window.__lastIfc = files; // voor controle
}

/* ---------- uitlijnmonitor: elke wijziging van de ligging van een onderlegger vastleggen ---------- */
const ALOG = []; UI.alMon = true;
document.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('button, [role=menuitem], input, select, a'); if (!b) return; const lab = { bnr: 'bouwnummer gekozen', storey: 'bouwlaag gekozen' }[b.id];
  UI.lastAct = { t: Date.now(), what: lab || (b.dataset && (b.dataset.ulf ? 'invoer ' + b.dataset.ulf : '')) || (b.tagName === 'SELECT' || b.tagName === 'INPUT' ? (b.getAttribute('aria-label') || b.name || b.id || 'invoer') : (b.textContent || b.title || b.id || '').trim().slice(0, 60)) }; }, true);
document.addEventListener('change', (e) => { const t = e.target; if (t && (t.id === 'bnr' || t.id === 'storey')) UI.lastAct = { t: Date.now(), what: (t.id === 'bnr' ? 'bouwnummer gekozen: ' : 'bouwlaag gekozen: ') + t.value }; }, true);
document.addEventListener('change', (e) => { const t = e.target; if (t && t.dataset && t.dataset.ulf) UI.lastAct = { t: Date.now(), what: `invoer ${t.dataset.ulf} = ${t.value}` }; }, true);
function alSnap() { const o = {}; for (const [n, c] of Object.entries(P.underlays || {})) o[n] = { page: c.page || 1, st: c.st, s: c.s, rot: c.rot || 0, dx: c.dx || 0, dy: c.dy || 0, n: c.n, pin: !!c.pin, linked: !!c.linked, show: c.show !== false }; return o; }
let ALPREV = {};
function alWatch() {
  const now = alSnap(); if (!UI.alMon) { ALPREV = now; return; }
  for (const [n, a] of Object.entries(now)) {
    const b = ALPREV[n]; if (b && b.s === a.s && b.rot === a.rot && b.dx === a.dx && b.dy === a.dy && b.page === a.page && b.st === a.st && b.pin === a.pin) continue;
    const cause = UI.alCause || (UI.mode && UI.mode.type === 'align' ? { act: 'uitlijnen (stap ' + UI.mode.step + ')' } : UI.lastAct && Date.now() - UI.lastAct.t < 4000 ? { act: UI.lastAct.what } : { act: b ? 'automatisch (bouwnummer of pagina gewisseld)' : 'onderlegger geladen' });
    const e = { tijd: new Date().toLocaleTimeString('nl-NL'), onderlegger: n, pagina: a.page, bouwlaag: (G.storeys.find((q) => q.key === a.st) || {}).name || a.st, bnr: UI.bnr || '', actie: cause.act, info: cause.info || '', voor: b ? { s: b.s, rot: b.rot, dx: b.dx, dy: b.dy, page: b.page } : null, na: { s: a.s, rot: a.rot, dx: a.dx, dy: a.dy }, vast: a.pin };
    if (b && b.s && a.s) e.verschil = { dx: Math.round(a.dx - b.dx), dy: Math.round(a.dy - b.dy), rot: +(a.rot - b.rot).toFixed(3), schaalPct: +((a.s / b.s - 1) * 100).toFixed(2) };
    ALOG.push(e); if (ALOG.length > 500) ALOG.shift(); console.info('[uitlijnmonitor]', e);
  }
  ALPREV = now; UI.alCause = null;
}
function alText() {
  const f = (v) => v == null ? '–' : typeof v === 'number' ? (Math.round(v * 1e4) / 1e4).toString().replace('.', ',') : v;
  return ['Uitlijnmonitor Kopersopties elektra v' + (document.querySelector('.ver') || {}).textContent, 'Project: ' + (P.project || '–') + ' · ' + new Date().toLocaleString('nl-NL'), ''].concat(ALOG.map((e, i) => `${i + 1}. ${e.tijd} · ${e.onderlegger} p.${e.pagina} · ${e.bouwlaag}${e.bnr ? ' · bnr ' + e.bnr : ''}\n   actie: ${e.actie}${e.info ? ' — ' + e.info : ''}\n   voor: ${e.voor ? `schaal ${f(e.voor.s)} rot ${f(e.voor.rot)}° x ${f(e.voor.dx)} y ${f(e.voor.dy)}${e.voor.page !== e.pagina ? ' (pagina ' + e.voor.page + ')' : ''}` : '–'}\n   na:   schaal ${f(e.na.s)} rot ${f(e.na.rot)}° x ${f(e.na.dx)} y ${f(e.na.dy)}${e.vast ? ' · vastgepind' : ''}${e.verschil ? `\n   verschil: x ${e.verschil.dx} mm, y ${e.verschil.dy} mm, rotatie ${f(e.verschil.rot)}°, schaal ${f(e.verschil.schaalPct)}%` : ''}`)).join('\n');
}
function alPanel() {
  const last = ALOG.slice(-8).reverse();
  return `<details class="alog"${UI.alOpen ? ' open' : ''}><summary>Uitlijnmonitor <span class="muted">(${ALOG.length})</span></summary>
  <label class="chk"><input type="checkbox" data-almon ${UI.alMon ? 'checked' : ''}> Monitor aan: elke wijziging van ligging, schaal of rotatie wordt vastgelegd</label>
  ${last.length ? `<ol class="alist">${last.map((e) => `<li><b>${esc(e.tijd)}</b> ${esc(e.actie)}${e.verschil ? ` <span class="muted">Δx ${e.verschil.dx} · Δy ${e.verschil.dy} mm · Δrot ${String(e.verschil.rot).replace('.', ',')}° · Δschaal ${String(e.verschil.schaalPct).replace('.', ',')}%</span>` : ''}${e.info ? `<br><span class="muted">${esc(e.info)}</span>` : ''}</li>`).join('')}</ol>` : '<p class="muted">Nog geen wijzigingen vastgelegd.</p>'}
  <div class="acts"><button data-alog="dl">Log downloaden</button><button data-alog="clr">Wissen</button></div></details>`;
}
document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-alog]'); if (!b) return; if (b.dataset.alog === 'dl') download(fname('_uitlijnlog.txt'), alText()); else { ALOG.length = 0; renderUL(); } });
document.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('[data-almon]')) { UI.alMon = e.target.checked; renderUL(); } });
document.addEventListener('toggle', (e) => { if (e.target.classList && e.target.classList.contains('alog')) UI.alOpen = e.target.open; }, true);

/* ---------- PDF-export: gekozen opties op de verkooptekening ---------- */
// affiene matrices als [a,b,c,d,e,f]: x' = a x + c y + e, y' = b x + d y + f
const mMul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const mInv = (m) => { const det = m[0] * m[3] - m[1] * m[2]; return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det]; };
const mApply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
// onderlegger-pagina die bij dit bouwnummer en deze bouwlaag hoort
function pdfPageFor(st, bnr) {
  for (const [name, c] of Object.entries(P.underlays || {})) {
    const u = UL[name]; if (!u || u.type !== 'pdf' || !PDFS[name]) continue;
    if (c.linked && c.pb) { const pg = c.pb[bnr]; if (!pg) continue; const t = ulLig(c, st, pg); if (t) return { name, page: pg, t }; continue; }
    if (c.st === st && c.s != null && c.show !== false) return { name, page: c.page || 1, t: c };
  }
  return null;
}
// de opties van één bouwnummer en bouwlaag als SVG in een verborgen laag van de tekening
function overlayGroup(bnr, st, punten) {
  const keep = { storey: UI.storey, bnr: UI.bnr, sel: UI.sel, mode: UI.mode, hover: UI.hover, meas: UI.meas, roomPrev: UI.roomPrev }; const opts = P.options;
  let s = '';
  try { UI.storey = st; UI.bnr = bnr; UI.sel = null; UI.mode = null; UI.hover = null; UI.meas = []; UI.roomPrev = null; P.options = opts.filter((o) => o.bnr === bnr); renderItems.capture = true; s = renderItems() || ''; }
  finally { renderItems.capture = false; P.options = opts; Object.assign(UI, keep); }
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('style', 'opacity:0;pointer-events:none'); g.innerHTML = s; $('#plan').appendChild(g);
  g.querySelectorAll(`${punten ? '' : '.it:not(.ghost), '}.dim, .hit, .selhalo, .selglow, .famlink, .lab.hover`).forEach((e) => e.remove());
  return g;
}
const PDFSAFE = { '→': '->', '←': '<-', '↔': '<->', '✓': 'v', '↳': '-', '≥': '>=', '≤': '<=', '−': '-', '·': '·' };
function pdfTxt(font, s) { let o = ''; for (const ch of String(s ?? '')) { const r = PDFSAFE[ch] ?? ch; try { font.encodeText(r); o += r; } catch { o += '?'; } } return o; }
function cssRgb(v) { const m = String(v || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); if (p.length > 3 && p[3] === 0) return null; return { c: PDFLib.rgb(p[0] / 255, p[1] / 255, p[2] / 255), a: p.length > 3 ? p[3] : 1 }; }
function shapeD(el) {
  const n = el.tagName.toLowerCase(), A = (k) => +el.getAttribute(k) || 0;
  if (n === 'path') return el.getAttribute('d');
  if (n === 'circle' || n === 'ellipse') { const cx = A('cx'), cy = A('cy'), rx = n === 'circle' ? A('r') : A('rx'), ry = n === 'circle' ? A('r') : A('ry'); if (!rx) return null; return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`; }
  if (n === 'rect') { const x = A('x'), y = A('y'), w = A('width'), h = A('height'); if (!w || !h) return null; return `M${x} ${y}H${x + w}V${y + h}H${x}Z`; }
  if (n === 'line') return `M${A('x1')} ${A('y1')}L${A('x2')} ${A('y2')}`;
  if (n === 'polyline' || n === 'polygon') { const p = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number); if (p.length < 4) return null; let d = `M${p[0]} ${p[1]}`; for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`; return n === 'polygon' ? d + 'Z' : d; }
  return null;
}
// SVG-elementen tekenen op een PDF-pagina; M = van tekening (mm) naar PDF-gebruikersruimte
function drawSvgInto(page, root, M, fonts) {
  const { pushGraphicsState, popGraphicsState, concatTransformationMatrix } = PDFLib;
  const rootInv = root.getCTM().inverse();
  const own = (el) => { const t = el.transform && el.transform.baseVal && el.transform.baseVal.consolidate(); return t ? [t.matrix.a, t.matrix.b, t.matrix.c, t.matrix.d, t.matrix.e, t.matrix.f] : [1, 0, 0, 1, 0, 0]; };
  const scaleOf = (m) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
  const draw = (el, E, st) => { // st: stijl {stroke, fill, sw, dash, cap, op, color, ns}
    const d = shapeD(el); if (!d) return;
    const stroke = st.stroke === 'currentColor' ? st.color : st.stroke, fill = st.fill === 'currentColor' ? st.color : st.fill;
    const sc = cssRgb(stroke), fc = cssRgb(fill); if (!sc && !fc) return;
    const T = mMul(M, E); const k = scaleOf(T);
    let sw = st.sw, dash = st.dash; if (st.ns) { sw = 0.8 / k; dash = dash && dash.map((v) => v * 0.6 / k); } // breedte op het scherm: vaste dunne lijn
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...mMul(T, [1, 0, 0, -1, 0, 0])));
    const o = { x: 0, y: 0, scale: 1 }; o.color = fc ? fc.c : undefined; if (fc) o.opacity = fc.a * st.op * (st.fop ?? 1);
    if (sc && sw > 0) { o.borderColor = sc.c; o.borderWidth = sw; o.borderOpacity = sc.a * st.op * (st.sop ?? 1); if (dash && dash.length) o.borderDashArray = dash; o.borderLineCap = st.cap === 'round' ? PDFLib.LineCapStyle.Round : st.cap === 'square' ? PDFLib.LineCapStyle.Projecting : PDFLib.LineCapStyle.Butt; }
    else o.borderColor = undefined;
    try { page.drawSvgPath(d, o); } catch (err) { console.warn('PDF-pad', err); }
    page.pushOperators(popGraphicsState());
  };
  const text = (el, E, st) => {
    const str = el.textContent; if (!str || !str.trim()) return; const fc = cssRgb(st.fill === 'currentColor' ? st.color : st.fill); if (!fc) return;
    const T = mMul(M, E); const font = +st.weight >= 600 ? (st.schuin && fonts.bi) || fonts.b : fonts.r; const t = pdfTxt(font, str);
    const x = +el.getAttribute('x') || 0, y = +el.getAttribute('y') || 0; const k = scaleOf(T); const size = st.fs * k; if (!(size > 0.5)) return;
    const [ux, uy] = mApply(T, x, y); const bx = T[0], by = T[1]; const bl = Math.hypot(bx, by) || 1; const ang = Math.atan2(by, bx);
    const w = font.widthOfTextAtSize(t, size); const sh = st.anchor === 'middle' ? w / 2 : st.anchor === 'end' ? w : 0;
    page.drawText(t, { x: ux - Math.cos(ang) * sh, y: uy - Math.sin(ang) * sh, size, font, color: fc.c, opacity: fc.a * st.op, rotate: PDFLib.radians(ang) });
    void bl;
  };
  const styleOf = (el, opMul) => { const cs = getComputedStyle(el); return { stroke: cs.stroke, fill: cs.fill, sw: parseFloat(cs.strokeWidth) || 0, dash: cs.strokeDasharray && cs.strokeDasharray !== 'none' ? cs.strokeDasharray.split(/[ ,]+/).map(parseFloat).filter((v) => v > 0) : null, cap: cs.strokeLinecap, op: opMul * (+cs.opacity || 1), fop: +cs.fillOpacity, sop: +cs.strokeOpacity, color: cs.color, ns: cs.vectorEffect === 'non-scaling-stroke', fs: parseFloat(cs.fontSize) || 7, weight: cs.fontWeight, schuin: cs.fontStyle === 'italic', anchor: el.getAttribute('text-anchor') || cs.textAnchor }; };
  // symbool uit <defs>: eigen attributen, anders de stijl van het <use>-element
  const walkDef = (el, E, base) => {
    const st = { ...base }; const at = (k) => el.getAttribute && el.getAttribute(k);
    if (at('stroke')) st.stroke = at('stroke'); if (at('fill')) st.fill = at('fill'); if (at('stroke-width')) st.sw = +at('stroke-width'); if (at('font-size')) st.fs = +at('font-size'); if (at('font-weight')) st.weight = at('font-weight'); if (at('text-anchor')) st.anchor = at('text-anchor');
    if (at('stroke-dasharray')) st.dash = at('stroke-dasharray').split(/[ ,]+/).map(Number);
    const E2 = mMul(E, own(el)); const n = el.tagName.toLowerCase();
    if (n === 'g' || n === 'symbol') { for (const ch of el.children) walkDef(ch, E2, st); return; }
    if (n === 'text') { text(el, E2, st); return; } draw(el, E2, st);
  };
  const walk = (el, opMul) => {
    const cs = getComputedStyle(el); if (cs.display === 'none') return; const n = el.tagName.toLowerCase(); const op = opMul * (el === root ? 1 : (+cs.opacity || 0));
    if (op <= 0.01 && el !== root) return;
    if (n === 'g') { for (const ch of el.children) walk(ch, el === root ? 1 : op); return; }
    if (n === 'defs' || n === 'marker' || n === 'clippath' || n === 'title') return;
    const m = rootInv.multiply(el.getCTM()); const E = [m.a, m.b, m.c, m.d, m.e, m.f];
    if (n === 'use') { const ref = document.getElementById((el.getAttribute('href') || el.getAttribute('xlink:href') || '').replace(/^#/, '')); if (!ref) return; const st = styleOf(el, opMul); st.op = opMul * (+cs.opacity || 1); walkDef(ref, E, st); return; }
    const st = styleOf(el, opMul / (+cs.opacity || 1)); st.op = op;
    if (n === 'text') { text(el, E, st); return; }
    draw(el, E, st);
    // pijlpunt
    if (n === 'path' && /url\(#ah\)/.test(el.getAttribute('marker-end') || cs.markerEnd || '')) { const p = el.getAttribute('d').match(/-?[\d.]+/g).map(Number); if (p.length >= 4) { const [x1, y1, x2, y2] = p.slice(-4); const a = Math.atan2(y2 - y1, x2 - x1), L2 = K() * 6; const d2 = `M${x2} ${y2}L${x2 - L2 * Math.cos(a - 0.4)} ${y2 - L2 * Math.sin(a - 0.4)}L${x2 - L2 * Math.cos(a + 0.4)} ${y2 - L2 * Math.sin(a + 0.4)}Z`; const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'path'); tmp.setAttribute('d', d2); draw(tmp, E, { ...st, fill: st.stroke, sw: 0 }); } }
  };
  walk(root, 1);
}
// kader met de gekozen opties op de tekening (in zichtbare paginacoördinaten, ook bij een gedraaide pagina)
function drawOptionFrame(page, fonts, bnr, st, pos, scale0) {
  const { pushGraphicsState, popGraphicsState, concatTransformationMatrix, rgb } = PDFLib;
  const cb = page.getCropBox(); const rot = ((page.getRotation().angle % 360) + 360) % 360; const vw = rot % 180 ? cb.height : cb.width, vh = rot % 180 ? cb.width : cb.height;
  const V = rot === 90 ? [0, 1, -1, 0, cb.x + cb.width, cb.y] : rot === 180 ? [-1, 0, 0, -1, cb.x + cb.width, cb.y + cb.height] : rot === 270 ? [0, -1, 1, 0, cb.x, cb.y + cb.height] : [1, 0, 0, 1, cb.x, cb.y];
  const c = calc(bnr); const stName = [].concat(st).map((q) => (G.storeys.find((s) => s.key === q) || {}).name || '').filter(Boolean).join(' en ');
  const k = Math.max(0.55, Math.min(scale0 || 1, vw / 900)); // A4 kleiner, A1 groter
  const fs = 7 * k, rh = 10 * k, pad = 6 * k; const cols = [42, 168, 62, 24, 46].map((w) => w * k); const W = cols.reduce((a, b) => a + b, 0) + pad * 2;
  const rows = c.lines.map((l) => [l.code, l.desc, '', String(l.n), l.p != null ? eur(l.p * l.n) : 'n.t.b.']);
  // ruimte per optiecode
  const rm = {}; for (const o of c.os) { const key = optCode(o) || optDesc(o); if (o.room) (rm[key] = rm[key] || new Set()).add(o.room); } for (const r of rows) { const q = rm[r[0] || r[1]]; if (q) r[2] = [...q].join(', '); }
  const wrap = (font, s, w) => { const words = pdfTxt(font, s).split(' '); const out = []; let cur = ''; for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (font.widthOfTextAtSize(t, fs) > w - 3 * k && cur) { out.push(cur); cur = wd; } else cur = t; } if (cur) out.push(cur); return out.slice(0, 3); };
  const lines = rows.map((r) => ({ r, d: wrap(fonts.r, r[1], cols[1]), rm: wrap(fonts.r, r[2], cols[2]) })); const rowH = (l) => Math.max(l.d.length, l.rm.length, 1) * rh;
  const head = 3 * rh + pad, foot = 4.2 * rh; const H = head + rh + lines.reduce((a, l) => a + rowH(l), 0) + foot + pad;
  const m = 18 * k; const x0 = /l/.test(pos) ? m : vw - m - W; const y0 = /b/.test(pos) ? m : vh - m - H; // linksonder van het kader
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...V));
  const magenta = rgb(0.784, 0.082, 0.541), grey = rgb(0.35, 0.38, 0.4), dark = rgb(0.1, 0.12, 0.14);
  page.drawRectangle({ x: x0, y: y0, width: W, height: H, color: rgb(1, 1, 1), opacity: 0.94, borderColor: magenta, borderWidth: 1.2 * k });
  let y = y0 + H - pad - rh * 0.9; const T = (s, x, yy, o = {}) => page.drawText(pdfTxt(o.f || fonts.r, s), { x, y: yy, size: o.s || fs, font: o.f || fonts.r, color: o.c || dark });
  T(`Kopersopties bouwnummer ${bnr}${G.huis && G.huis[bnr] ? ' · huisnr ' + G.huis[bnr] : ''}`, x0 + pad, y, { f: fonts.b, s: fs * 1.35, c: magenta }); y -= rh * 1.15;
  T([P.project, stName, 'datum ' + new Date().toLocaleDateString('nl-NL'), sluitDate('ruwbouw') ? 'sluiting ruwbouw ' + fmtDate(sluitDate('ruwbouw')) : '', sluitDate('afbouw') ? 'afbouw ' + fmtDate(sluitDate('afbouw')) : ''].filter(Boolean).join(' · '), x0 + pad, y, { c: grey }); y -= rh * 1.1;
  // kolomkoppen
  let cx = x0 + pad; ['Optie', 'Omschrijving', 'Ruimte', 'Aantal', 'Bedrag'].forEach((h, i) => { const w = cols[i]; if (i >= 3) { const t = pdfTxt(fonts.b, h); T(h, cx + w - fonts.b.widthOfTextAtSize(t, fs) - 2 * k, y, { f: fonts.b }); } else T(h, cx, y, { f: fonts.b }); cx += w; });
  page.drawLine({ start: { x: x0 + pad, y: y - 2.5 * k }, end: { x: x0 + W - pad, y: y - 2.5 * k }, thickness: 0.6 * k, color: grey }); y -= rh;
  for (const l of lines) {
    cx = x0 + pad; T(l.r[0], cx, y, { f: fonts.b, c: magenta }); cx += cols[0];
    l.d.forEach((t, i) => T(t, cx, y - i * rh)); cx += cols[1];
    l.rm.forEach((t, i) => T(t, cx, y - i * rh, { c: grey })); cx += cols[2];
    for (const [i, v] of [[3, l.r[3]], [4, l.r[4]]]) { const t = pdfTxt(fonts.r, v); T(t, cx + cols[i] - fonts.r.widthOfTextAtSize(t, fs) - 2 * k, y); cx += cols[i]; }
    y -= rowH(l);
  }
  page.drawLine({ start: { x: x0 + pad, y: y + rh - 2.5 * k }, end: { x: x0 + W - pad, y: y + rh - 2.5 * k }, thickness: 0.6 * k, color: grey });
  { const t = pdfTxt(fonts.b, eur(c.total)); T(isExample() ? 'Totaal' : 'Totaal (volgens optielijst)', x0 + pad, y, { f: fonts.b }); T(t, x0 + W - pad - fonts.b.widthOfTextAtSize(t, fs) - 2 * k, y, { f: fonts.b }); }
  y -= rh * 1.9; T('Handtekening koper:', x0 + pad, y, { c: grey }); page.drawLine({ start: { x: x0 + pad + 80 * k, y: y - 1 }, end: { x: x0 + pad + 230 * k, y: y - 1 }, thickness: 0.5 * k, color: grey });
  T('Datum:', x0 + pad + 245 * k, y, { c: grey }); page.drawLine({ start: { x: x0 + pad + 275 * k, y: y - 1 }, end: { x: x0 + W - pad, y: y - 1 }, thickness: 0.5 * k, color: grey });
  y -= rh * 1.3; T('Magenta = nieuw of gewijzigd · rood gestreept = vervalt / oude plek', x0 + pad, y, { c: grey, s: fs * 0.85 });
  page.pushOperators(popGraphicsState());
}
async function exportPdf() {
  if (!window.PDFLib) { toast('De PDF-bibliotheek is niet geladen.'); return; }
  const bnrs = [...new Set(P.options.map((o) => o.bnr).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'nl', { numeric: true }));
  if (!bnrs.length) { toast('Er zijn nog geen opties om te exporteren.'); return; }
  const hasPdf = Object.values(UL).some((u) => u.type === 'pdf');
  const body = `<p class="muted" style="margin-top:0">Per bouwlaag met opties één pagina (staan de bouwlagen van een maisonnette op hetzelfde blad, dan samen op één pagina): de originele pagina van de verkooptekening (vector, ongewijzigd) met daarop de gekozen opties in de symbolen van de tool, en een kader met de optiestaat.${hasPdf ? '' : ' <b>Er is geen PDF-onderlegger geladen</b>; de tekening wordt dan uit het IFC-model gemaakt.'}</p>
  <div class="ifcx"><label class="ck"><input type="radio" name="pdfs" value="w" checked> Eén woning</label><select id="pdfW">${bnrs.map((b) => `<option value="${esc(b)}" ${b === UI.bnr ? 'selected' : ''}>Bouwnummer ${esc(b)}${G.huis && G.huis[b] ? ' · huisnr ' + esc(G.huis[b]) : ''} (${P.options.filter((o) => o.bnr === b).length})</option>`).join('')}</select>
  <label class="ck"><input type="radio" name="pdfs" value="a"> Alle woningen met opties</label><span class="muted">${bnrs.length} woningen, elk een eigen PDF in een zip</span></div>
  <label style="display:block;margin-top:10px">Kader met opties <select id="pdfPos"><option value="rt">rechtsboven</option><option value="lt">linksboven</option><option value="rb">rechtsonder</option><option value="lb">linksonder</option></select></label>`;
  const d = $('#dlgB'); const r = dialog('Koperstekening als PDF', body + startOpt(), [{ label: 'Exporteren', cls: 'primary' }, { label: 'Annuleren' }]);
  let mode = 'w', wv = $('#pdfW').value, pos = P.pdfPos || 'rt'; $('#pdfPos').value = pos;
  d.onchange = (e) => { if (e.target.id === 'pdfW') d.querySelector('input[name=pdfs][value=w]').checked = true; const c = d.querySelector('input[name=pdfs]:checked'); if (c) mode = c.value; wv = $('#pdfW').value; pos = $('#pdfPos').value; };
  const res = await r; if (res.i !== 0) return; P.pdfPos = pos;
  const list = mode === 'a' ? bnrs : [wv]; const files = []; const srcCache = {};
  try {
    for (let bi = 0; bi < list.length; bi++) {
      const bnr = list[bi]; prog(`PDF bouwnummer ${bnr}`, Math.round(100 * bi / list.length));
      const out = await PDFLib.PDFDocument.create(); out.setTitle(`Koperstekening bouwnummer ${bnr}`); out.setProducer('Kopersopties elektra'); out.setCreator('B-IM Menheerse');
      const fonts = { r: await out.embedFont(PDFLib.StandardFonts.Helvetica), b: await out.embedFont(PDFLib.StandardFonts.HelveticaBold) };
      const sts = G.storeys.filter((s) => P.options.some((o) => o.bnr === bnr && o.st === s.key)); const kaders = []; // één kader per pagina; staan twee bouwlagen op hetzelfde blad, dan ook op dezelfde pagina
      for (const s of sts) {
        const src = pdfPageFor(s.key, bnr); let page, M, sc0 = 1; const blad = src && `${src.name}|${src.page}`, al = blad && kaders.find((q) => q.blad === blad);
        if (src) {
          if (!srcCache[src.name]) srcCache[src.name] = await PDFLib.PDFDocument.load(await PDFS[src.name].getData(), { ignoreEncryption: true });
          if (al) page = al.page; else { const [cp] = await out.copyPages(srcCache[src.name], [src.page - 1]); page = out.addPage(cp); }
          const pj = await PDFS[src.name].getPage(src.page); const vt = pj.getViewport({ scale: 1 }).transform; // gebruikersruimte -> beeld
          const t = src.t, a = -(t.rot || 0) * Math.PI / 180, sv = t.s || 1; const U = [sv * Math.cos(a), sv * Math.sin(a), -sv * Math.sin(a), sv * Math.cos(a), t.dx || 0, t.dy || 0]; // beeld -> tekening
          M = mMul(mInv(vt), mInv(U)); sc0 = Math.max(page.getWidth(), page.getHeight()) / 1190;
        } else {
          // geen onderlegger: plattegrond uit het model op A3 liggend
          page = out.addPage([1190.55, 841.89]); const L = G.by[s.key]; const sp = L.spaces.filter((q) => q.bnr === bnr && !q.gbo); let b0 = [Infinity, Infinity, -Infinity, -Infinity];
          for (const q of (sp.length ? sp : L.spaces)) { b0 = [Math.min(b0[0], q.bb[0]), Math.min(b0[1], q.bb[1]), Math.max(b0[2], q.bb[2]), Math.max(b0[3], q.bb[3])]; }
          for (const o of P.options) if (o.bnr === bnr && o.st === s.key && o.x != null) b0 = [Math.min(b0[0], o.x), Math.min(b0[1], o.y), Math.max(b0[2], o.x), Math.max(b0[3], o.y)];
          const mg = 1500; b0 = [b0[0] - mg, b0[1] - mg, b0[2] + mg, b0[3] + mg]; const f = Math.min((1190.55 - 80) / (b0[2] - b0[0]), (841.89 - 80) / (b0[3] - b0[1]));
          M = [f, 0, 0, -f, 40 - b0[0] * f, 841.89 - 40 + b0[1] * f];
          const bg = document.createElementNS('http://www.w3.org/2000/svg', 'g'); bg.setAttribute('style', 'opacity:0;pointer-events:none');
          const inB = (q) => !(q.bb[2] < b0[0] || q.bb[0] > b0[2] || q.bb[3] < b0[1] || q.bb[1] > b0[3]);
          bg.innerHTML = L.spaces.filter((q) => q.bnr === bnr && !q.gbo).map((q) => `<path d="${pathOf(q.poly)}" style="fill:#fdf6e3;stroke:none"/>`).join('') + `<path d="${L.walls.filter(inB).map((w) => pathOf(w.poly)).join('')}" style="fill:#3a4148;stroke:none"/>` + `<path d="${(L.doors || []).filter((q) => isSwingDoor(q) && inB({ bb: bb(q.poly) })).map((q) => pathOf(q.poly)).join('')}" style="fill:none;stroke:#7d8890;stroke-width:12"/>` + (L.doors || []).filter((q) => q.kiep && inB({ bb: bb(q.poly) })).map(kiepPad).map((q) => `<path d="${q.draai}" style="fill:none;stroke:#7d8890;stroke-width:8"/><path d="${q.kiep}" style="fill:none;stroke:#7d8890;stroke-width:8;stroke-dasharray:70 45"/>`).join('')
            + L.spaces.filter((q) => q.bnr === bnr && !q.gbo && q.bb[2] - q.bb[0] > 1500).map((q) => `<text x="${(q.bb[0] + q.bb[2]) / 2}" y="${(q.bb[1] + q.bb[3]) / 2}" font-size="${K() * 9}" text-anchor="middle" style="fill:#5b6870">${esc(roomRename(s.key, q) || q.name)}</text>`).join('');
          $('#plan').appendChild(bg); drawSvgInto(page, bg, M, fonts); bg.remove();
        }
        const g = overlayGroup(bnr, s.key); try { drawSvgInto(page, g, M, fonts); } finally { g.remove(); }
        if (al) al.st.push(s.key); else kaders.push({ blad, page, sc0, st: [s.key] });
      }
      for (const q of kaders) drawOptionFrame(q.page, fonts, bnr, q.st, pos, q.sc0);
      files.push({ name: `${fname('')}_koperstekening_bnr_${String(bnr).replace(/[^\w.-]+/g, '_')}.pdf`, data: await out.save() });
    }
  } catch (err) { console.error(err); progDone(); toast('PDF maken lukte niet: ' + (err && err.message || err)); return; }
  progDone(); window.__lastPdf = files;
  if (files.length === 1) await download(files[0].name, files[0].data); else await download(`${fname('')}_koperstekeningen_PDF.zip`, await makeZip(files));
}

/* ---------- wanduitslagen per kamer als PDF ----------
   Per bouwlaag een plattegrond van de woning met bij elke wand een aanzichtsymbool (letter en bladnummer), daarna per kamer de wanden in aanzicht
   op schaal, met een plattegrondje, een legenda en de opties van die kamer. A3 liggend, maten op papier in punten. */
const UPB = { w: 1190.55, h: 841.89, m: 30, kop: 40, kol: 236, tus: 20, pt: 72 / 25.4, schaal: [20, 25, 30, 40, 50, 75, 100] };
const upLetter = (i) => (i < 26 ? '' : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + i % 26);
const hoofd = (s) => String(s || '').replace(/^\p{Ll}/u, (c) => c.toUpperCase());
// staat er iets op de wand: een punt, een optie, achterhout, een deur of stuk wand dat vervalt
const uitslagVol = (D) => !!(D.pts.length || D.ah.length || D.dweg.length || D.spar.length || D.swings.some((q) => q.opt));
// volgorde van de kamers in de PDF: woonkamer en keuken, slaapkamers, natte ruimtes, verkeersruimte, berging en techniek, buitenruimte
const KVOLG = [/woon|keuken|eet/i, /slaap|werk|studeer|hobby|atelier/i, /bad|douche/i, /toilet|w\.?\s?c\b/i, /hal|gang|entree|overloop|verkeer/i, /./, /balkon|terras|tuin|loggia/i];
const kVolg = (n) => (/balkon|terras|tuin|loggia/i.test(n) ? 6 : KVOLG.findIndex((r) => r.test(n)));
// aan welke ruimte(s) een optie ligt: een wand of deur aan beide kanten
function optieRuimtes(o) {
  const plek = []; if (o.kind === 'demo' || o.kind === 'wall') { const mx = (o.x1 + o.x2) / 2, my = (o.y1 + o.y2) / 2, l = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) || 1, nx = -(o.y2 - o.y1) / l, ny = (o.x2 - o.x1) / l, d = (o.t || Math.abs(o.o2 - o.o1) || 100) + 150; plek.push([mx + nx * d, my + ny * d], [mx - nx * d, my - ny * d]); }
  else if (/^door/.test(o.kind)) { const d = doorByKey(o.st, o.ref), f = d && doorFrame(G.by[o.st], d); if (f) for (const m of [1, -1]) plek.push([f.c[0] + f.n[0] * m * (f.th + 200), f.c[1] + f.n[1] * m * (f.th + 200)]); }
  if (!plek.length) { const [x, y] = anchor(o); if (x == null) return []; const n = Math.hypot(o.dx || 0, o.dy || 0) || 1, f = o.face || {}; plek.push([x + ((o.dx || 0) / n + (f.nx || 0)) * 150, y + ((o.dy || 0) / n + (f.ny || 0)) * 150]); }
  return plek.map(([x, y]) => puntRuimte(o.st, { x, y, kind: '' })).filter(Boolean);
}
// lengte (mm) langs de rand van een kamer waar in de geladen modellen niets staat: geen wand, geen kozijn en geen ruimte die er direct op aansluit
function randZonderWand(k) {
  if (BUITEN.test(k.naam)) return 0; const L = G.by[k.st], B = bb(k.sps.flatMap((q) => q.poly)), bij = (b) => !(b[2] < B[0] - 600 || b[0] > B[2] + 600 || b[3] < B[1] - 600 || b[1] > B[3] + 600), vast = [...L.walls.filter((w) => bij(w.bb)).map((w) => w.poly), ...(L.doors || []).map((d) => d.poly).filter((q) => bij(bb(q)))].map((q) => [q, bb(q)]), rs = L.spaces.filter((q) => !q.gbo && bij(q.bb)); let n = 0;
  for (const q of k.sps) for (let i = 0; i < q.poly.length; i++) { const a = q.poly[i], b = q.poly[(i + 1) % q.poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 600) continue; let nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; if (pip((a[0] + b[0]) / 2 + nx * 5, (a[1] + b[1]) / 2 + ny * 5, q.poly)) { nx = -nx; ny = -ny; }
    for (let t = 100; t < l; t += 200) { const x = a[0] + (b[0] - a[0]) * t / l, y = a[1] + (b[1] - a[1]) * t / l, op = (d, pl) => pip(x + nx * d, y + ny * d, pl); if (!rs.some((r) => r.poly !== q.poly && (op(60, r.poly) || op(130, r.poly))) && !vast.some(([pl, g]) => x > g[0] - 500 && x < g[2] + 500 && y > g[1] - 500 && y < g[3] + 500 && [-40, 10, 40, 90, 150, 220, 300, 400].some((d) => op(d, pl)))) n += 200; } }
  return n;
}
// de kamers van een woning met hun wanden (letter A, B, C… rondom), de opties en de punten die niet op een wand zitten
function kamerBladen(bnr) {
  const opt = P.options.filter((o) => o.bnr === bnr && o.kind !== 'raamitem').map((o) => ({ o, r: optieRuimtes(o) })), constr = M.some((m) => m.data && m.data.walls.length && isConstr(m));
  const ks = kamersVan(bnr).map((k, i) => ({ ...k, i, l: G.storeys.findIndex((q) => q.key === k.st) })).sort((a, b) => a.l - b.l || kVolg(a.naam) - kVolg(b.naam) || a.naam.localeCompare(b.naam, 'nl', { numeric: true }) || a.i - b.i);
  for (const k of ks) { const b = bb(k.sps.flatMap((q) => q.poly)), kl = Math.max(250, Math.min(600, 0.6 * Math.min(b[2] - b[0], b[3] - b[1]))); // korte lege stukjes (penant, zijkant van een koker) niet, behalve in een kleine kast
    k.vl = kamerVlakken(k.st, k.sps).map((f) => ({ f, D: uitslagData(f) })).filter(({ f, D }) => uitslagVol(D) || (D.L >= kl && !/glazen|glaswand|douche(wand|scherm)/i.test(f.wname))); }
  // een punt aan de gevel dat al op het blad van het balkon staat, niet nog een keer bij de kamer erachter
  const sl = (v) => v.D.pts.map((q) => q.key).filter(Boolean), elders = (k, s2) => ks.some((q) => q !== k && q.vl.some((v) => !v.f.buiten && sl(v).includes(s2))); for (const k of ks) k.vl = k.vl.filter((v) => !v.f.buiten || !sl(v).every((q) => elders(k, q)));
  const weg = new Set(P.options.filter((o) => o.ref && /^(move|remove|raamitem)$/.test(o.kind)).map((o) => o.ref)), op = new Set(ks.flatMap((k) => k.vl.flatMap(sl)));
  for (const k of ks) { const in1 = (r) => r && k.sps.some((q) => q.poly === r.poly); k.los = {}; k.vl.forEach((v, i) => { v.letter = upLetter(i); v.vol = uitslagVol(v.D); });
    for (const it of G.by[k.st].items) if (it.kind !== 'ignore' && !op.has('u:' + it.uid) && !weg.has(it.uid) && in1(puntRuimte(k.st, it))) k.los[it.kind] = (k.los[it.kind] || 0) + 1;
    k.kaal = !constr && randZonderWand(k) >= 1000; k.opties = opt.filter((q) => q.o.st === k.st && q.r.some(in1)).map((q) => q.o); k.np = k.vl.reduce((n, v) => n + v.D.pts.filter((q) => !q.ghost).length, 0); }
  return ks;
}
// materiaal van de wand; zit er tegelwerk of een plaat voor, dan de wand erachter
function wandMat(f) {
  const nm = (k) => matName(k).replace(/ \(.*\)$/, ''); if (f.mat !== 'afwerking') return nm(f.mat); const L = G.by[f.st];
  for (const a of [0.5, 0.25, 0.75]) for (const d of [20, 40, 70, 110]) { const x = f.ax + (f.bx - f.ax) * a - f.nx * d, y = f.ay + (f.by - f.ay) * a - f.ny * d, w = L.walls.find((q) => q.mat !== 'afwerking' && x >= q.bb[0] && x <= q.bb[2] && y >= q.bb[1] && y <= q.bb[3] && pip(x, y, q.poly)); if (w) return `${nm(w.mat)} met afwerking`; }
  return nm(f.mat);
}
/* aanzichtsymbolen bij de wanden: een rondje met de letter en een punt naar de wand. Per wand de plek in de kamer waar geen punt, naam of ander rondje staat.
   r0 = straal in mm (tekening), bezet = { x, y, r, w (gewicht) }, blad(v) = bladnummer onder de letter */
function aanzichtSymbolen(ks, r0, bezet, blad) {
  const groot = (k) => Math.sqrt(k.sps.reduce((a, q) => a + polyArea(q.poly), 0)), l = ks.flatMap((k) => { const r = Math.round(r0 * Math.max(0.68, Math.min(1, groot(k) / r0 / 5.8))); return k.vl.map((v) => ({ k, v, r })); }); // in een kleine ruimte (toilet, meterkast) kleinere rondjes
  for (let ronde = 0; ronde < 3; ronde++) for (const q of l) { const { k, v, r } = q, f = v.f, L = v.D.L, ux = (f.bx - f.ax) / L, uy = (f.by - f.ay) / L, vol = bezet.concat(l.filter((w) => w !== q && w.x != null).map((w) => ({ x: w.x, y: w.y, r: w.r * 1.05, w: 2 }))); let best = null;
    for (const a of [0.5, 0.42, 0.58, 0.34, 0.66, 0.25, 0.75, 0.15, 0.85]) for (const d of [1.75, 2.3, 3, 3.8, 4.8, 6]) { const x = f.ax + ux * L * a + f.nx * d * r, y = f.ay + uy * L * a + f.ny * d * r;
      let c = Math.abs(a - 0.5) * 2 + d * 0.5 + (f.buiten || k.sps.some((w) => pip(x, y, w.poly)) ? 0 : 60); for (const b of vol) { const o = b.r + r * 1.12 - Math.hypot(b.x - x, b.y - y); if (o > 0) c += (4 + 12 * o / r) * (b.w || 1); } if (!best || c < best.c) best = { c, x, y }; } q.x = best.x; q.y = best.y; }
  return l.map(({ v, r, x, y }) => { const f = v.f, h = Math.atan2(-f.ny, -f.nx), p = (g, m) => `${Math.round(x + Math.cos(h + g) * r * m)} ${Math.round(y + Math.sin(h + g) * r * m)}`, X = Math.round(x), Y = Math.round(y), n2 = v.letter.length > 1, nr = blad && blad(v);
    const txt = (dy, n, b, q) => `<text x="${X}" y="${Math.round(y + dy * r)}" text-anchor="middle" style="fill:#1a2329;font:${b ? 700 : 400} ${Math.round(n * r)}px Arial,sans-serif">${esc(q)}</text>`;
    return `<path d="M${p(-0.8, 1)}L${p(0, 1.7)}L${p(0.8, 1)}Z" style="fill:#1a2329;stroke:none"/><circle cx="${X}" cy="${Y}" r="${r}" style="fill:#fff;stroke:#1a2329;stroke-width:${Math.max(1, Math.round(r * 0.13))}"/>`
      + (nr ? `<path d="M${X - r} ${Math.round(y + 0.1 * r)}H${X + r}" style="fill:none;stroke:#1a2329;stroke-width:${Math.max(1, Math.round(r * 0.07))}"/>${txt(-0.08, n2 ? 0.8 : 0.95, 1, v.letter)}${txt(0.78, 0.68, 0, nr)}` : txt(n2 ? 0.36 : 0.42, n2 ? 0.95 : 1.2, 1, v.letter)); }).join('');
}
/* Hulp voor de PDF's met aanzichten: bladen met een kop, tekst, SVG op schaal, uitsneden en de plattegrond van een woning. klaar() ruimt de hulpelementen op. */
async function pdfBladen(titel, bnr) {
  const { rgb, pushGraphicsState, popGraphicsState, moveTo, lineTo, closePath, clip, endPath } = PDFLib, B = UPB, NS = 'http://www.w3.org/2000/svg', X = document.createElementNS(NS, 'svg'); X.setAttribute('style', 'position:absolute;left:-9999px;top:0;width:100px;height:100px;visibility:hidden'); document.body.append(X);
  const out = await PDFLib.PDFDocument.create(); out.setTitle(`${titel} bouwnummer ${bnr}`); out.setProducer('Kopersopties elektra'); out.setCreator('B-IM Menheerse');
  const fonts = { r: await out.embedFont(PDFLib.StandardFonts.Helvetica), b: await out.embedFont(PDFLib.StandardFonts.HelveticaBold), bi: await out.embedFont(PDFLib.StandardFonts.HelveticaBoldOblique) }, kl = { inkt: rgb(0.1, 0.137, 0.16), grijs: rgb(0.36, 0.41, 0.44), lijn: rgb(0.78, 0.81, 0.83), roze: rgb(0.784, 0.082, 0.541), rood: rgb(0.85, 0.11, 0.11), wit: rgb(1, 1, 1) };
  const T = (pg, s, x, y, o = {}) => { const f = o.f || (o.b ? fonts.b : fonts.r), z = o.s || 7.2, q = pdfTxt(f, s), w = f.widthOfTextAtSize(q, z); pg.drawText(q, { x: o.rechts ? x - w : o.midden ? x - w / 2 : x, y, size: z, font: f, color: o.c || kl.inkt }); return w; };
  const breek = (s, w, z, b) => { const f = b && b !== true ? b : b ? fonts.b : fonts.r, l = []; let c = ''; for (const wd of pdfTxt(f, s).split(' ')) { const t = c ? c + ' ' + wd : wd; if (c && f.widthOfTextAtSize(t, z) > w) { l.push(c); c = wd; } else c = t; } if (c) l.push(c); return l; };
  const teken = (pg, inhoud, M) => { const g = document.createElementNS(NS, 'g'); g.innerHTML = inhoud; X.appendChild(g); try { drawSvgInto(pg, g, M, fonts); } finally { g.remove(); } };
  const knip = (pg, polys, fn) => { pg.pushOperators(pushGraphicsState(), ...polys.flatMap((q) => [...q.map(([x, y], i) => (i ? lineTo(x, y) : moveTo(x, y))), closePath()]), clip(), endPath()); try { fn(); } finally { pg.pushOperators(popGraphicsState()); } };
  const huis = G.huis && G.huis[bnr], sub = (laag) => [`Bouwnummer ${bnr}`, huis && `huisnummer ${huis}`, laag, P.project].filter(Boolean).join(' · ');
  const nieuwBlad = (titel, sub, r1) => { const pg = out.addPage([B.w, B.h]), y = B.h - B.m; T(pg, titel, B.m, y - 14, { b: 1, s: 17 }); T(pg, sub, B.m, y - 29, { s: 8.5, c: kl.grijs }); if (r1) T(pg, r1, B.w - B.m, y - 14, { b: 1, s: 10, rechts: 1 });
    pg.drawLine({ start: { x: B.m, y: y - B.kop + 2 }, end: { x: B.w - B.m, y: y - B.kop + 2 }, thickness: 1, color: kl.inkt }); return pg; };
  const puntG = new Map(), punten = (st, schaal, eind) => { const pk = `${st}|${schaal}|${eind ? 1 : 0}`; if (!puntG.has(pk)) { const ks0 = P.schaal; P.schaal = schaal; let g; try { g = overlayGroup(bnr, st, true); } finally { P.schaal = ks0; } g.querySelectorAll(`text,.tag,.maat,.link,.arrow${eind ? ',.ghost,.x' : ''}`).forEach((e) => e.remove()); puntG.set(pk, g); } return puntG.get(pk); };
  // plattegrond van een bouwlaag: M = van tekening naar blad, f = punten per mm, v = het deel [x0, y0, x1, y1] dat nodig is, hier = de kamers in kleur,
  // schaal = grootte van de symbolen, binnen = alleen de punten in deze ruimtes, zonder wat vervalt. Geeft de ruimtes van de woning terug
  const grond = (pg, st, M, f, v, hier, schaal = 12, binnen = null) => { const L = G.by[st], inV = (q) => !(q[2] < v[0] || q[0] > v[2] || q[3] < v[1] || q[1] > v[3]), naar = (poly) => poly.map(([x, y]) => mApply(M, x, y));
    const mijn = L.spaces.filter((q) => q.bnr === bnr && !q.gbo && inV(q.bb)), wn = L.walls.filter((w) => inV(w.bb)), lw = (n) => Math.max(1, Math.round(n / f)), dr = (L.doors || []).filter((d) => isSwingDoor(d) && inV(bb(d.poly))), op = L.openings.filter((q) => inV(bb(q))), weg = (d) => doorRm(st, d.key) || doorOpt(st, d.key);
    teken(pg, mijn.map((q) => `<path d="${pathOf(q.poly)}" style="fill:${hier.has(q) ? '#fdf6e3' : '#f4f6f6'};stroke:none"/>`).join('') + `<path d="${wn.map((w) => pathOf(w.poly)).join('')}" style="fill:#6d7981;stroke:none"/>`, M);
    const gat = op.map(pathOf).concat((L.doors || []).filter((d) => d.t === 'w' && inV(bb(d.poly))).map((d) => pathOf(d.poly))); // sparingen en kozijnen, alleen voor zover ze in een wand liggen
    if (gat.length && wn.length) knip(pg, wn.map((w) => naar(w.poly)), () => teken(pg, gat.map((q) => `<path d="${q}" style="fill:#fff;stroke:#6d7981;stroke-width:${lw(0.4)}"/>`).join(''), M));
    teken(pg, `<path d="${(L.furn || []).filter((q) => inV(bb(q.poly))).map(kitPad).join('')}" style="fill:none;stroke:#8a96a0;stroke-width:${lw(0.4)};stroke-dasharray:${lw(2)} ${lw(1.5)}"/>` + dr.map((d) => `<path d="${pathOf(d.poly)}" style="fill:none;stroke:${weg(d) ? '#d91c1c' : '#8a96a0'};stroke-width:${lw(0.5)}${weg(d) ? `;stroke-dasharray:${lw(3)} ${lw(2)}` : ''}"/>`).join('') + (L.doors || []).filter((d) => d.kiep && inV(bb(d.poly))).map(kiepPad).map((q) => `<path d="${q.draai}" style="fill:none;stroke:#8a96a0;stroke-width:${lw(0.5)}"/><path d="${q.kiep}" style="fill:none;stroke:#8a96a0;stroke-width:${lw(0.4)};stroke-dasharray:${lw(4)} ${lw(2.5)}"/>`).join(''), M);
    const pt = () => drawSvgInto(pg, punten(st, schaal, !!binnen), M, fonts); if (binnen) knip(pg, binnen.map((q) => naar(q.poly)), pt); else pt(); return mijn; };
  return { out, fonts, kl, B, T, breek, teken, knip, sub, nieuwBlad, grond, klaar: () => { X.remove(); for (const g of puntG.values()) g.remove(); } };
}
// één woning: alle gekozen kamers (kies = de kamers, leeg = ook wanden waar niets op staat)
async function wanduitslagPdf(bnr, ks, leeg = true, meld = prog) {
  const { out, fonts, kl: { inkt, grijs, lijn, roze, rood, wit }, B, T, breek, teken, knip, sub, nieuwBlad, grond, klaar } = await pdfBladen('Wanduitslagen', bnr);
  const boven = B.h - B.m - B.kop - 12, onder = B.m + 12, aW = B.w - 2 * B.m - B.kol - B.tus, aH = boven - onder, kx = B.w - B.m - B.kol;
  const onderschrift = (f) => `${f.nieuw ? 'Nieuwe wand · ' + f.wname : f.buiten ? 'Buitenkant gevel · ' + wandMat(f) : wandMat(f)} · ${Math.round(Math.hypot(f.bx - f.ax, f.by - f.ay))} × ${f.H} mm`;
  // plattegrond in een vak op het blad; geeft de schaal en de omrekening terug
  const plan = (pg, st, ks1, vak, vast, symbolen) => { const b = bb(ks1.flatMap((k) => k.sps.flatMap((q) => q.poly)).concat(ks1.flatMap((k) => k.vl.flatMap((v) => { const d = v.f.buiten ? 700 : 0; return [[v.f.ax + v.f.nx * d, v.f.ay + v.f.ny * d], [v.f.bx + v.f.nx * d, v.f.by + v.f.ny * d]]; })))), mg = 450; let f = Math.min(vak.w / (b[2] - b[0] + 2 * mg), vak.h / (b[3] - b[1] + 2 * mg), B.pt / 40), S = 0; if (vast) { S = vast.find((q) => B.pt / q <= f + 1e-9) || vast[vast.length - 1]; f = Math.min(f, B.pt / S); }
    const M = [f, 0, 0, -f, vak.x + vak.w / 2 - (b[0] + b[2]) / 2 * f, vak.y + vak.h / 2 + (b[1] + b[3]) / 2 * f];
    knip(pg, [[[vak.x, vak.y], [vak.x + vak.w, vak.y], [vak.x + vak.w, vak.y + vak.h], [vak.x, vak.y + vak.h]]], () => { const mijn = grond(pg, st, M, f, [b[0] - 700, b[1] - 700, b[2] + 700, b[3] + 700], new Set(ks1.flatMap((k) => k.sps))); if (symbolen) teken(pg, symbolen(f, mijn), M); }); return { f, S }; };
  // punten en plafondpunten op de plattegrond: daar komt geen aanzichtsymbool overheen
  const bezetOp = (st) => [...G.by[st].items.filter((i) => i.bnr === bnr && i.kind !== 'ignore'), ...P.options.filter((o) => o.st === st && o.bnr === bnr && o.x != null && /^(add|move|raam|change)$/.test(o.kind))].map((i) => (i.ceil || i.dx == null ? { x: i.x, y: i.y, r: 110 } : { x: i.x + i.dx * 130, y: i.y + i.dy * 130, r: 130 })).concat((G.by[st].doors || []).filter(isSwingDoor).map((d) => { const b = bb(d.poly); return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, r: 350, w: 0.25 }; }));
  try {
    // indeling: per kamer de grootste schaal waarop alles op één blad past, anders 1:50 (of kleiner) over meer bladen
    const lagen = G.storeys.filter((q) => ks.some((k) => k.st === q.key)); let nr = lagen.length;
    for (const k of ks) { const l = k.vl.filter((v) => leeg || v.vol); k.niet = k.vl.filter((v) => !l.includes(v)); let kies = null;
      for (const S of B.schaal) { const q = B.pt / S, t = 6.4 / 78 / q, bl = l.map((v) => { const U = uitslagSvg(v.f, v.D, t, { pdf: 1 }); return { v, U, q, w: Math.max((U.links + v.D.L + U.rechts) * q, 19 + fonts.r.widthOfTextAtSize(pdfTxt(fonts.r, onderschrift(v.f)), 7.4) + (v.f.lb ? 82 : 0)), boven: 22 + U.boven * q, rest: (v.f.H + U.onder) * q }; });
        if (bl.some((b) => b.w > aW || b.boven + b.rest > aH)) continue;
        const verdeel = (schuif) => { const rijen = []; for (const b of bl) { const r = (schuif ? rijen : rijen.slice(-1)).find((q2) => q2.w + 18 + b.w <= aW); if (r) { r.l.push(b); r.w += 18 + b.w; } else rijen.push({ l: [b], w: b.w }); }
          const bladen = []; let y = 0; for (const r of rijen) { r.boven = Math.max(...r.l.map((b) => b.boven)); r.h = r.boven + Math.max(...r.l.map((b) => b.rest)); if (!bladen.length || y + 14 + r.h > aH) { bladen.push([]); y = -14; } bladen[bladen.length - 1].push(r); y += 14 + r.h; } return bladen; };
        let bladen = verdeel(false); if (bladen.length > 1) { const b2 = verdeel(true); if (b2.length === 1) bladen = b2; } // een korte wand mag naast een eerdere als het blad dan wel past
        const past = bladen.length <= 1; if (past || !kies) kies = { S, bladen: bladen.length ? bladen : [[]] }; if (past || S >= 50) break; kies = null; }
      k.in = kies || { S: 0, bladen: [[]] }; k.blad = nr + 1; k.in.bladen.forEach((r, i) => { for (const q of r) for (const b of q.l) b.v.blad = k.blad + i; }); for (const v of k.niet) v.blad = k.blad; nr += k.in.bladen.length; }
    const paginas = [], voet = 'Maten in mm. Elke wand is getekend zoals je hem vanuit de kamer ziet; hoogtes zijn vanaf de vloer tot het hart van het punt. Groen = bestaand, magenta = kopersoptie, rood gestreept = vervalt of oude plek.';
    // plattegrond per bouwlaag met alle symbolen en de bladwijzer
    for (const s of lagen) { const kl = ks.filter((k) => k.st === s.key), pg = nieuwBlad('Plattegrond met wanduitslagen', sub(s.name), ''); paginas.push(pg); meld(`Wanduitslagen bouwnummer ${bnr}: plattegrond`, 5); await new Promise((r) => setTimeout(r));
      const { S } = plan(pg, s.key, kl, { x: B.m, y: onder, w: aW, h: aH }, [40, 50, 75, 100, 125, 150, 200], (f, mijn) => { const bz = bezetOp(s.key), n = (q) => roomRename(s.key, q) || q.name, z = 7.5 / f, lb = mijn.map((q) => { const p = q.bb[2] - q.bb[0] < 1200 || q.bb[3] - q.bb[1] < 600 ? null : pip((q.bb[0] + q.bb[2]) / 2, (q.bb[1] + q.bb[3]) / 2, q.poly) ? [(q.bb[0] + q.bb[2]) / 2, (q.bb[1] + q.bb[3]) / 2] : puntIn(q.poly); if (!p) return null; const t = n(q), w = t.length * z * 0.27 + 110, vrij = (dy) => !bz.some((i) => i.w == null && Math.abs(i.y - p[1] - dy) < i.r + z * 0.6 && Math.abs(i.x - p[0]) < w); return { x: p[0], y: p[1] + ([0, 1.8, -1.8, 3, -3].find((g) => vrij(g * z)) || 0) * z, t }; }).filter(Boolean);
        return lb.map((q) => `<text x="${Math.round(q.x)}" y="${Math.round(q.y + z * 0.35)}" text-anchor="middle" style="fill:#46535b;font:${Math.round(z)}px Arial,sans-serif">${esc(q.t)}</text>`).join('') + aanzichtSymbolen(kl, 9 / f, [...bz, ...lb.flatMap((q) => { const w = q.t.length * z * 0.27; return [-w, -w / 2, 0, w / 2, w].map((d) => ({ x: q.x + d, y: q.y, r: z * 0.7 })); })], (v) => v.blad); });
      if (S) T(pg, `schaal 1:${S} op A3`, B.w - B.m, B.h - B.m - 14, { b: 1, s: 10, rechts: 1 });
      let y = boven - 8; T(pg, 'Bladen', kx, y, { b: 1, s: 8.5 }); y -= 14;
      for (const k of kl) { const w = k.vl.filter((v) => !k.niet.includes(v)).map((v) => v.letter), r = k.in.bladen.length > 1 ? `${k.blad}–${k.blad + k.in.bladen.length - 1}` : String(k.blad); T(pg, r, kx, y, { b: 1, s: 8 }); const n = breek(hoofd(k.naam), B.kol - 100, 8); n.forEach((q, i) => T(pg, q, kx + 30, y - i * 9.6, { s: 8 })); T(pg, w.length ? `wand ${w[0]}${w.length > 1 ? ' t/m ' + w[w.length - 1] : ''}` : 'geen wanden', kx + B.kol, y, { s: 8, c: grijs, rechts: 1 }); y -= 6 + n.length * 9.6; }
      y -= 8; for (const q of breek('Elk rondje wijst naar een wand. De letter is de wand, het cijfer eronder het blad waarop de wanduitslag staat.', B.kol, 7.2)) { T(pg, q, kx, y, { c: grijs }); y -= 9; } }
    for (const [i, k] of ks.entries()) { meld(`Wanduitslagen bouwnummer ${bnr}: ${k.naam}`, 10 + Math.round(88 * i / ks.length)); await new Promise((r) => setTimeout(r));
      // zijkolom: plattegrondje, legenda, opties en wat er niet op een wand staat
      const rij = [], D = { pts: k.vl.flatMap((v) => v.D.pts), doors: [], swings: k.vl.flatMap((v) => v.D.swings), kit: k.vl.flatMap((v) => v.D.kit), ah: k.vl.flatMap((v) => v.D.ah), jt: k.vl.flatMap((v) => v.D.jt), spar: k.vl.flatMap((v) => v.D.spar) }, { rows, extra } = uLegend(D), kopje = (t) => rij.push({ h: 17, k: 1, f: (pg, y) => T(pg, t, kx, y - 11, { b: 1, s: 8.5 }) });
      const icoon = (pg, g, y, m) => teken(pg, g, [m, 0, 0, -m, kx + 14, y]), regel = (g, l1, l2, br = 260) => { const m = Math.min(0.1, 28 / br); const a = breek(l1, B.kol - 34, 7.2), b = l2 ? breek(l2, B.kol - 34, 6.4) : [], h = Math.max(b.length ? 19 : 22, a.length * 8.8 + b.length * 7.8 + 4); rij.push({ h, f: (pg, y) => { icoon(pg, g, y - 9.5, m); let yy = y - (b.length ? 7.4 : 12); for (const q of a) { T(pg, q, kx + 34, yy); yy -= 8.8; } for (const q of b) { T(pg, q, kx + 34, yy + 0.8, { s: 6.4, c: grijs }); yy -= 7.8; } } }); };
      if (rows.length || extra.length) { kopje('Legenda'); for (const r of rows) regel(legSym(r), `${r.n}× ${r.name}`, `${r.stl} · hoogte ${r.hl} mm${r.tl ? ' · ' + r.tl : ''}`, Math.max(...frontMaat(r)) * (frontMaat(r)[1] > 100 ? 1.6 : 1)); for (const x of extra) regel(legExtra(x.k), x.name, '', 290); }
      const os = new Map(); for (const o of k.opties) { const q = optTag(o) + '|' + optDesc(o), e = os.get(q) || { t: optTag(o), d: optDesc(o), n: 0 }; e.n++; os.set(q, e); }
      if (os.size) { const ins = Math.max(34, ...[...os.values()].map((e) => fonts.b.widthOfTextAtSize(pdfTxt(fonts.b, e.t), 7.2) + 7)); kopje('Opties in deze kamer'); for (const e of [...os.values()].sort((a, b) => a.t.localeCompare(b.t, 'nl', { numeric: true }))) { const l = breek(`${e.n > 1 ? e.n + '× ' : ''}${e.d}`, B.kol - ins, 7.2); rij.push({ h: l.length * 8.8 + 3, f: (pg, y) => { T(pg, e.t, kx, y - 7.4, { b: 1, c: roze }); l.forEach((q, j) => T(pg, q, kx + ins, y - 7.4 - j * 8.8)); } }); } }
      const nt = [Object.keys(k.los).length ? 'Niet in een aanzicht: ' + Object.entries(k.los).map(([q, n]) => `${n}× ${(NAMES[q] || q).toLowerCase()}`).join(', ') + '.' : '', k.niet.length ? `Zonder punten of opties, niet getekend: wand ${k.niet.map((v) => v.letter).join(', ')}.` : '', !k.vl.length ? 'Bij deze kamer zijn geen wanden gevonden in de geladen modellen.' : k.kaal ? 'Let op: langs een deel van deze kamer staat geen wand in de geladen modellen; die wand is hier niet getekend.' : ''].filter(Boolean);
      for (const q of nt) { const l = breek(q, B.kol, 7); rij.push({ h: l.length * 8.6 + 8, f: (pg, y) => l.forEach((w, j) => T(pg, w, kx, y - 12 - j * 8.6, { s: 7, c: grijs })) }); }
      const totaal = rij.reduce((a, r) => a + r.h, 0), ph = Math.max(130, Math.min(215, aH - 10 - totaal)); let n = 0;
      for (let j = 0; j < k.in.bladen.length || n < rij.length; j++) { const pg = nieuwBlad(`Wanduitslagen ${k.naam}${j ? ' (vervolg)' : ''}`, sub(k.laag), k.in.S ? `schaal 1:${k.in.S} op A3` : ''); paginas.push(pg);
        plan(pg, k.st, [k], { x: kx, y: boven - ph, w: B.kol, h: ph }, null, (f) => aanzichtSymbolen([k], 8 / f, bezetOp(k.st))); pg.drawRectangle({ x: kx, y: boven - ph, width: B.kol, height: ph, borderColor: lijn, borderWidth: 0.7 });
        let y = boven - ph - 10; while (n < rij.length && (y - rij[n].h - (rij[n].k && rij[n + 1] ? rij[n + 1].h : 0) >= onder || y > boven - ph - 11)) { rij[n].f(pg, y); y -= rij[n].h; n++; }
        let ry = boven; for (const r of k.in.bladen[j] || []) { let x = B.m; const vloer = ry - r.h + Math.max(...r.l.map((b) => b.rest - b.v.f.H * b.q)), y0 = vloer;
          for (const b of r.l) { const { v, U, q } = b, cy = y0 + v.f.H * q + U.boven * q + 11; pg.drawCircle({ x: x + 7.5, y: cy, size: 7.2, color: inkt }); { const w = fonts.b.widthOfTextAtSize(v.letter, 8.6); pg.drawText(v.letter, { x: x + 7.5 - w / 2, y: cy - 3.1, size: 8.6, font: fonts.b, color: wit }); }
            let tx = x + 19; tx += T(pg, onderschrift(v.f), tx, cy - 2.7, { s: 7.4 }); if (v.f.lb) T(pg, v.f.lbg ? ' · waarschijnlijk dragend' : ' · dragend', tx, cy - 2.7, { s: 7.4, c: rood, b: 1 });
            teken(pg, U.s, [q, 0, 0, -q, x + U.links * q, y0]); x += b.w + 18; } ry -= r.h + 14; } } }
    paginas.forEach((pg, i) => { T(pg, voet, B.m, B.m - 8, { s: 6.4, c: grijs }); T(pg, `${new Date().toLocaleDateString('nl-NL')} · blad ${i + 1} van ${paginas.length}`, B.w - B.m, B.h - B.m - 29, { s: 8.5, c: grijs, rechts: 1 }); });
    return await out.save();
  } finally { klaar(); }
}

// venster: één woning (met de kamers om uit te kiezen) of alle woningen met opties
async function exportUitslagen() {
  if (!window.PDFLib) { toast('De PDF-bibliotheek is niet geladen.'); return; }
  const bnrs = G.bnrs.filter((b) => G.storeys.some((s) => G.by[s.key].spaces.some((q) => !q.gbo && q.bnr === b))), met = bnrs.filter((b) => P.options.some((o) => o.bnr === b));
  if (!bnrs.length) { toast('Er is nog geen woning met kamers. Geef de woning eerst een bouwnummer bij Ruimtes aanwijzen.'); return; }
  const w0 = bnrs.includes(UI.bnr) ? UI.bnr : met[0] || bnrs[0], huis = (b) => (G.huis && G.huis[b] ? ' · huisnr ' + esc(G.huis[b]) : ''), no = (b) => P.options.filter((o) => o.bnr === b).length;
  const body = `<p class="muted" style="margin-top:0">Per kamer een A3 met alle wanden in aanzicht, op schaal en met maten, een plattegrondje en een legenda. Vooraan een plattegrond van de woning met bij elke wand een symbool: de letter van de wanduitslag en het bladnummer.</p>
  <div class="ifcx"><label class="ck"><input type="radio" name="upm" value="w" checked> Eén woning</label><select id="upW">${bnrs.map((b) => `<option value="${esc(b)}" ${b === w0 ? 'selected' : ''}>Bouwnummer ${esc(b)}${huis(b)}${no(b) ? ` (${no(b)} ${no(b) === 1 ? 'optie' : 'opties'})` : ''}</option>`).join('')}</select>
  <label class="ck"><input type="radio" name="upm" value="a" ${met.length ? '' : 'disabled'}> Alle woningen met opties</label><span class="muted">${met.length ? `${met.length} ${met.length === 1 ? 'woning' : 'woningen'}, elk een eigen PDF${met.length > 1 ? ' in een zip' : ''}` : 'nog geen opties vastgelegd'}</span></div>
  <div id="upK" class="upk"></div>
  <label class="ck"><input type="checkbox" id="upO"> Alleen kamers met opties</label>
  <label class="ck"><input type="checkbox" id="upL" checked> Ook wanden zonder punten of opties tekenen</label>`;
  const r = dialog('Wanduitslagen per kamer als PDF', body + startOpt(), [{ label: 'Exporteren', cls: 'primary' }, { label: 'Annuleren' }]);
  let mode = 'w', wv = w0, leeg = true, alleenO = false, ks = [], kies = new Set();
  const lijst = () => { ks = mode === 'w' ? kamerBladen(wv) : []; kies = new Set(ks.map((k, i) => i).filter((i) => !alleenO || ks[i].opties.length)); toon(); };
  const toon = () => { const el = $('#upK'); if (mode !== 'w') { el.innerHTML = ''; return; } const lagen = [...new Set(ks.map((k) => k.laag))], kaal = ks.filter((k) => k.kaal && !BUITEN.test(k.naam));
    el.innerHTML = lagen.map((l) => `${lagen.length > 1 ? `<b>${esc(l)}</b>` : ''}<div class="upl">${ks.map((k, i) => (k.laag !== l ? '' : `<label class="ck"><input type="checkbox" data-upk="${i}" ${kies.has(i) ? 'checked' : ''}> ${esc(hoofd(k.naam))} <span class="muted">${k.vl.length} ${k.vl.length === 1 ? 'wand' : 'wanden'}${k.np ? `, ${k.np} ${k.np === 1 ? 'punt' : 'punten'}` : ''}${k.opties.length ? `, <b>${k.opties.length} ${k.opties.length === 1 ? 'optie' : 'opties'}</b>` : ''}</span></label>`)).join('')}</div>`).join('') + (kaal.length ? `<p class="has">Langs een deel van ${kaal.length === ks.length ? 'alle kamers' : esc(kaal.map((k) => hoofd(k.naam)).join(', '))} staat geen wand in de geladen modellen. Laad ook het constructiemodel als de dragende wanden daarin zitten.</p>` : ''); };
  lijst();
  $('#dlgB').onchange = (e) => { const t = e.target; if (t.dataset.upk) { if (t.checked) kies.add(+t.dataset.upk); else kies.delete(+t.dataset.upk); return; }
    if (t.id === 'upL') { leeg = t.checked; return; } if (t.id === 'upW') { wv = t.value; mode = 'w'; $('#dlgB').querySelector('input[name=upm][value=w]').checked = true; } if (t.name === 'upm') mode = t.value; if (t.id === 'upO') alleenO = t.checked; lijst(); };
  const res = await r; if (res.i !== 0) return; const files = [], over = []; const lijstB = mode === 'a' ? met : [wv];
  try {
    for (const [i, b] of lijstB.entries()) { if (lijstB.length > 1) { prog(`Wanduitslagen bouwnummer ${b}`, Math.round(100 * i / lijstB.length)); await new Promise((q) => setTimeout(q)); }
      const kl = mode === 'a' ? kamerBladen(b).filter((k) => !alleenO || k.opties.length) : ks.filter((k, j) => kies.has(j)); if (!kl.length) { over.push(b); continue; }
      files.push({ name: `${fname('')}_wanduitslagen_bnr_${String(b).replace(/[^\w.-]+/g, '_')}.pdf`, data: await wanduitslagPdf(b, kl, leeg, lijstB.length > 1 ? (t) => prog(t, Math.round(100 * i / lijstB.length)) : prog) }); }
  } catch (err) { console.error(err); progDone(); toast('PDF maken lukte niet: ' + (err && err.message || err)); return; }
  progDone(); window.__lastPdf = files; if (!files.length) { toast(mode === 'a' ? 'Geen kamers met opties gevonden.' : 'Kies minstens één kamer.'); return; }
  if (files.length === 1) await download(files[0].name, files[0].data); else await download(`${fname('')}_wanduitslagen_PDF.zip`, await makeZip(files)); if (over.length) toast(`Zonder kamers met opties, dus overgeslagen: ${over.join(', ')}`);
}

/* ---------- keukeninstallatietekening als PDF ----------
   Aanzicht van de keukenwand en een bovenaanzicht. Alle maten lopen vanaf één kant: de binnenwand waar de keuken het dichtst bij staat (om te zetten).
   Elke aansluiting heeft een eigen maatlijn met naam en afstand en daarnaast een opmerking; de hoogtes staan gestapeld naast de wand.
   Wat de gebruiker invult (kopers, leverancier, opmerkingen, water en afvoer) staat in P.keuken en gaat mee in Project opslaan: per keuken, met een punt
   in de kamer. Krijgt de woning een ander bouwnummer, dan blijven de gegevens er zo bij. */
const KOOK = /^(perilex|kook3f)$/, KEUKEN = /keuken|kitchen/i;
const WNAAM = { 'w-koud': 'Koud water', 'w-warm': 'Warm water', 'w-vw': 'Water vaatwasser', 'w-water': 'Wateraansluiting', 'w-ov': 'Aansluiting' };
const WHOOGTE = { 'w-koud': 600, 'w-warm': 600, 'w-vw': 500, 'w-afvoer': 400, 'w-ov': 600 };
// waar een aansluiting voor is: afkortingen die in E-modellen bij 'bestemming' staan
const BESTEMMING = { ak: 'Afzuigkap', rk: 'Recirculatiekap', fo: 'Fornuis of kookplaat', k2f: 'Kookplaat, 2 fasen', k3f: 'Kookplaat, 3 fasen', kk: 'Koelkast', vw: 'Vaatwasser', vwm: 'Vaatwasser', ov: 'Oven', mo: 'Magnetron of oven', qk: 'Quooker', wm: 'Wasmachine', wd: 'Droger' };
const aanslNaam = (p) => p.naam || (p.sym === 'w-afvoer' ? `Afvoer ${p.d || 40} mm` : WNAAM[p.sym] || (NAMES[p.sym] || p.sym).replace(/ \(.*\)$/, ''));
// opmerking als de gebruiker zelf niets heeft ingevuld: de bestemming uit het model, anders wat uit de soort of de plek volgt
function aanslOpm(p, best) { const b = String(best || '').trim(); if (b) return BESTEMMING[b.toLowerCase().replace(/[^a-z0-9]/g, '')] || b; return KOOK.test(p.sym) ? 'Kookplaat' : /^wcd-(2|3|4)/.test(p.sym) && p.h >= 1000 && p.h <= 1400 && p.blad ? 'Huishoudelijk gebruik' : ''; }
// naam op de tekening, met het optienummer of anders wat de optie doet
const aanslMet = (e) => (!e.opt || e.opt === '?' || e.opt === 'raam' ? e.naam : /\d/.test(e.opt) ? `${e.opt} ${e.naam}` : `${e.naam} (${e.opt.replace('verpl.', 'verplaatst')})`);
const keukenVan = (b) => (P.keuken || []).find((q) => G.by[q.st] && G.by[q.st].spaces.some((r) => !r.gbo && r.bnr === b && pip(q.x, q.y, r.poly))); // wat er voor de keuken van deze woning is ingevuld
const vlakSleutel = (f) => [f.st, ...[f.ax, f.ay, f.bx, f.by].map((v) => Math.round(v / 20))].join('_');
/* De wanden van de keuken(s) van een woning, van hoek tot hoek (ook als de kamer open is naar de woonkamer). kies = staat de keuken ertegen: een keukenblok
   over minstens een meter met aansluitingen, of een kookaansluiting. */
function keukenWanden(bnr) {
  const uit = [];
  for (const k of kamerBladen(bnr)) { if (BUITEN.test(k.naam)) continue;
    const l = k.vl.filter((v) => !v.f.buiten).map((v) => { const f = v.f.heel ? { ...v.f, ...v.f.heel, open: undefined, heel: undefined } : v.f, D = f === v.f ? v.D : uitslagData(f);
      const blok = (q) => { const g = q.kit.map((r) => [r.u0, r.u1]).sort((a, b) => a[0] - b[0]); let n = 0, e = -Infinity; for (const [a, b] of g) { n += Math.max(0, b - Math.max(a, e)); e = Math.max(e, b); } return { n, k0: g.length ? g[0][0] : null, k1: g.length ? e : null }; };
      // of de keuken ertegen staat, hangt af van het stuk wand bij deze kamer zelf; de rest van de wand is van de kamer ernaast
      const { n: kit, k0: e0, k1: e1 } = blok(v.D), { k0, k1 } = blok(D), p = v.D.pts.filter((q) => q.key && !q.ghost && !q.rem && !q.inr), bij = p.concat(v.D.wat).filter((q) => e0 != null && q.u > e0 - 250 && q.u < e1 + 250).length, kook = p.some((q) => KOOK.test(q.sym));
      // de kookplek (vrijstaand fornuis) kan naast het blok liggen: die hoort bij de keuken
      const ku = D.pts.filter((q) => q.key && !q.ghost && !q.rem && KOOK.test(q.sym)).map((q) => q.u), z0 = Math.max(0, Math.min(k0 ?? Infinity, ...ku.map((u) => u - 300))), z1 = Math.min(D.L, Math.max(k1 ?? -Infinity, ...ku.map((u) => u + 300))), zone = z1 > z0 ? [z0, z1] : null;
      return { k, f, D, L: D.L, letter: v.letter, sl: vlakSleutel(f), kit, k0: zone && zone[0], k1: zone && zone[1], kook, kies: kook || (kit >= 1000 && bij > 0) || (kit >= 500 && v.D.wat.length > 0 && bij > 1), punt: kit + (kook ? 1500 : 0) + 200 * bij }; });
    if (KEUKEN.test(k.naam) || l.some((w) => w.kook || w.kit >= 1000)) uit.push(...l); }
  // ontbreekt er een wand in het model, dan ziet de kamer ernaast deze wand ook: één keer, bij de keuken zelf
  const e = (w) => (KEUKEN.test(w.k.naam) ? 1 : 0); uit.sort((a, b) => e(b) - e(a) || b.punt - a.punt); const l = uit.filter((w, i) => uit.findIndex((q) => q.sl === w.sl) === i).sort((a, b) => b.punt - a.punt);
  if (l.length && !l.some((w) => w.kies)) l[0].kies = true; return l;
}
// de aansluitingen op een keukenwand. Standaard aan: wat bij het keukenblok zit (ook een koelkast ernaast), zonder schakelaars, lichtpunten, bediening en gewone stopcontacten ernaast
function keukenPunten(w, d = {}) {
  const uit = []; for (const q of [...w.D.pts, ...w.D.wat]) { if (!q.key || q.ghost || q.rem || q.inr || uit.some((e) => e.key === q.key)) continue; const naast = q.h < 250 || q.h >= 700 ? 700 : 250, zone = w.k0 == null || (q.u > w.k0 - naast && q.u < w.k1 + naast), it = q.key[0] === 'u' ? G.items.get(q.key.slice(2)) : null, r = /^raam-/.test(q.sym) ? P.options.filter((o) => 'o:' + o.parent === q.key && o.inRaam) : [];
    const p = { ...q, blad: w.k0 != null && q.u > w.k0 - 50 && q.u < w.k1 + 50, ...(r.length ? { naam: `${aanslNaam(q)}: ${r.map((o) => aanslNaam({ sym: o.sym }).toLowerCase()).join(' + ')}` } : {}) }, std = q.key[0] === 'x' || (zone && !/^(sch-|th$|co2|wtw|vf|bel|bm|rm|gong|lp-|mv-|aard)/.test(q.sym));
    uit.push({ ...p, naam: aanslNaam(p), aan: d.aan && q.key in d.aan ? !!d.aan[q.key] : std, opm: d.opm && q.key in d.opm ? d.opm[q.key] : aanslOpm(p, it && it.best) }); }
  // ligt hetzelfde element twee keer op dezelfde plek in het model, dan één keer
  return uit.sort((a, b) => a.u - b.u || a.h - b.h).filter((p, i, l) => !l.slice(0, i).some((q) => q.naam === p.naam && Math.abs(q.u - p.u) < 12 && Math.abs(q.h - p.h) < 12 && !p.opt && !q.opt));
}
// vanaf welke kant de maten lopen: de hoek die het dichtst bij de keuken ligt
function keukenZij(w, pts, d = {}) { if (d.zij && d.zij[w.sl]) return d.zij[w.sl]; const l = pts.filter((p) => p.aan).map((p) => p.u), a = w.k0 != null ? w.k0 : Math.min(w.L, ...l), b = w.L - (w.k1 != null ? w.k1 : Math.max(0, ...l)); if (Math.abs(a - b) > 50 || !l.length) return a < b ? 'l' : 'r'; return Math.min(...l) < w.L - Math.max(...l) ? 'l' : 'r'; }
/* Punten voor het bovenaanzicht: plafond, ventilatie, vloer en kookeiland. u langs de keukenwand, v = afstand tot die wand. */
function keukenBoven(w, d = {}) {
  const { k, f } = w, L = G.by[k.st], diep = Math.max(...k.sps.flatMap((q) => q.poly.map((v) => faceD(f, v[0], v[1])))), V = Math.min(diep, 4500), opWand = new Set(k.vl.flatMap((v) => v.D.pts.map((q) => q.key))), ref = new Map(P.options.filter((o) => o.ref).map((o) => [o.ref, o])), uit = [];
  const erbij = (key, q, sym, meer) => { const u = faceU(f, q.x, q.y), v = faceD(f, q.x, q.y), r = puntRuimte(k.st, q); if (!(u > 0 && u < w.L && v > 0 && v <= V + 1) || !r || !k.sps.some((e) => e.poly === r.poly) || opWand.has(key)) return; const los = !FREE_SYM.test(sym) && !/^mv-/.test(sym), p = { key, u, v, h: q.h, sym, los, ...meer };
    const std = sym !== 'rm' && (los || k.sps.every((e) => KEUKEN.test(e.name) && !/woon/i.test(e.name)) || w.k0 == null || (u > w.k0 - 800 && u < w.k1 + 800 && v < 3500)); uit.push({ ...p, naam: aanslNaam(p) + (los ? ` (h ${q.h})` : ''), aan: d.aan && key in d.aan ? !!d.aan[key] : std, opm: d.opm && key in d.opm ? d.opm[key] : aanslOpm(p, q.best) }); };
  for (const it of L.items) { if (it.kind === 'ignore') continue; const o = ref.get(it.uid); if (o && /^(move|remove|raamitem)$/.test(o.kind)) continue; erbij('u:' + it.uid, it, o && o.kind === 'change' ? o.sym : it.kind, o ? { opt: optTags(o) } : {}); }
  for (const o of P.options) if (o.st === k.st && o.x != null && /^(add|move|raam)$/.test(o.kind) && !o.inRaam) erbij('o:' + o.id, o, o.sym, { opt: optTags(o), red: 1 });
  return { V, pts: uit.sort((a, b) => a.u - b.u || a.v - b.v).filter((p, i, l) => !l.slice(0, i).some((q) => q.naam === p.naam && Math.abs(q.u - p.u) < 12 && Math.abs(q.v - p.v) < 12 && !p.opt && !q.opt)) };
}
/* Maatlijnen vanaf één kant. z = plek van de binnenwand, s = 1 als die rechts zit en -1 links. rijen: onder elkaar vanaf y0, de kortste eerst, met naam en maat in de lijn en
   de opmerking aan de buitenkant. kolom: de maten haaks daarop, naast elkaar vanaf x0 (omhoog bij ri = -1, omlaag bij 1). q = punten op papier per mm, br(tekst, grootte, soort) = breedte in punten. */
function eenzijdig({ rijen, kolom, z, s, y0, x0, ri, q, br, rh = 16 }) {
  const p = 1 / q, n = (v) => Math.round(v * 10) / 10, inkt = '#1a2329', ln = (d, dik = 0.6, kl = inkt) => `<path d="${d}" style="fill:none;stroke:${kl};stroke-width:${n(dik * p)}"/>`, stip = (d) => `<path d="${d}" style="fill:none;stroke:#7b878f;stroke-width:${n(0.6 * p)};stroke-dasharray:${n(0.8 * p)} ${n(2.6 * p)}"/>`;
  const tx = (x, y, t, a, m = {}) => `<text x="${n(x)}" y="${n(y)}" text-anchor="${a}" style="fill:${m.kl || inkt};font:${m.st || '400'} ${n((m.g || 8) * p)}px Arial,sans-serif">${esc(t)}</text>`; let st = '', s2 = '', y = y0, buiten = 0;
  for (const r of rijen.slice().sort((a, b) => a.maat - b.maat || b.van - a.van)) { const o = r.opm || [], h = Math.max(rh, 7 + 9.4 * o.length) * p, ym = y + h / 2, t = `${r.naam} ${mm(r.maat)}`, w = br(t, 8) * p, kl = r.rood ? '#c8158a' : inkt, past = r.maat * q > br(t, 8) + 26; st += stip(`M${n(r.u)} ${n(r.van)}V${n(ym + 4 * p)}`);
    if (past) { s2 += ln(`M${n(r.u)} ${n(ym)}H${n(z - s * (15 * p + w))}M${n(z - s * 8 * p)} ${n(ym)}H${n(z)}`); s2 += tx(z - s * 11.5 * p, ym + 2.8 * p, t, s > 0 ? 'end' : 'start', { kl }); }
    else { const xt = r.u - s * 7 * p; s2 += ln(`M${n(r.u)} ${n(ym)}H${n(z)}`) + `<rect x="${n(s > 0 ? xt - w - 2 * p : xt - 2 * p)}" y="${n(ym - 5 * p)}" width="${n(w + 4 * p)}" height="${n(10 * p)}" style="fill:#fff;stroke:none"/>` + tx(xt, ym + 2.8 * p, t, s > 0 ? 'end' : 'start', { kl }); }
    s2 += ln(`M${n(r.u)} ${n(ym - 4 * p)}V${n(ym + 4 * p)}M${n(z)} ${n(ym - 4 * p)}V${n(ym + 4 * p)}`); o.forEach((l, i) => { s2 += tx(z + s * 10 * p, ym + (2.8 + 9.4 * (i - (o.length - 1) / 2)) * p, l, s > 0 ? 'start' : 'end', { st: 'italic 700' }); buiten = Math.max(buiten, (12 + br(l, 8, 'bi')) * p); }); y += h; }
  const m = new Map(); for (const k of kolom) { const v0 = Math.round(k.maat), v = [...m.keys()].find((q) => Math.abs(q - v0) <= 5) ?? v0, e = m.get(v); if (!e || Math.abs(k.van - z) > Math.abs(e.van - z)) m.set(v, k); }
  [...m.entries()].sort((a, b) => a[0] - b[0]).forEach(([v, k], i) => { const x = x0 + s * i * 27 * p, ym = ri * v / 2, t = mm(v), ruim = v * q > 25; st += stip(`M${n(k.van)} ${n(ri * v)}H${n(x)}`); s2 += ln(`M${n(x - 4 * p)} ${n(ri * v)}H${n(x + 4 * p)}M${n(x - 4 * p)} 0H${n(x + 4 * p)}` + (ruim ? `M${n(x)} 0V${n(ym - ri * 6.5 * p)}M${n(x)} ${n(ym + ri * 6.5 * p)}V${n(ri * v)}` : `M${n(x)} 0V${n(ri * v)}`));
    s2 += ruim ? tx(x, ym + 2.8 * p, t, 'middle') : tx(x - s * 6 * p, ym + 2.8 * p, t, s > 0 ? 'end' : 'start'); buiten = Math.max(buiten, Math.abs(x - z) + 14 * p); });
  if (m.size) st += stip(`M${n(z)} 0H${n(x0 + s * (m.size - 1) * 27 * p)}`); if (rijen.length) st += stip(`M${n(z)} 0V${n(y)}`);
  return { s: st + s2, onder: y, buiten };
}
// vooraanzicht van een keukenwand. wand = de tekening zelf (binnen het deel u = clip[0] tot clip[1]), maten = de maatlijnen
function keukenAanzicht(w, pts, zij, q, br, breek) {
  const { f, L } = w, H = f.H, p = 1 / q, z = zij === 'r' ? L : 0, s = zij === 'r' ? 1 : -1, af = (u) => Math.round(zij === 'r' ? L - u : u), t = 7.5 / 78 / q, aan = pts.filter((e) => e.aan), n = (v) => Math.round(v * 10) / 10;
  const ver = Math.max(1200, ...aan.map((e) => af(e.u)), ...(w.k0 != null ? [af(w.k0), af(w.k1)] : [])) + 450, deel = L - ver > 700 ? ver : L, clip = zij === 'r' ? [L - deel, L] : [0, deel], rand = zij === 'r' ? clip[0] : clip[1];
  // zonder optienummer erboven: dat staat al bij de maatlijn
  const el = [...aan.filter((e) => !/^w-/.test(e.sym)), ...w.D.pts.filter((q) => q.inr && aan.some((e) => e.key === q.key))].map((e) => ({ ...e, opt: '', red: e.red || e.opt ? 1 : 0 })), wat = aan.filter((e) => /^w-/.test(e.sym)), wand = uitslagSvg({ ...f, open: undefined }, { ...w.D, kit: w.D.kasten, pts: el }, t, { pdf: 1, kaal: 1 }).s + wat.map((e) => frontSym(e, t)).join('');
  const M = eenzijdig({ z, s, y0: 60 + 8 * p, x0: z + s * 26 * p, ri: -1, q, br, rijen: aan.map((e) => ({ u: e.u, van: -e.h + frontMaat(e)[1] / 2 + 2 * p, naam: aanslMet(e) + (e.h < 20 ? ' (op vloerhoogte)' : aan.some((q) => q !== e && Math.abs(q.u - e.u) < 25) ? ` (h ${mm(e.h)})` : ''), maat: af(e.u), rood: e.red || e.opt, opm: e.opm ? breek(e.opm) : [] })), kolom: aan.filter((e) => e.h >= 20).map((e) => ({ maat: e.h, van: e.u + s * (frontMaat(e)[0] / 2 + 2 * p) })) });
  let m = `<path d="M${z} ${-H}V60" style="fill:none;stroke:#1a2329;stroke-width:${n(1.4 * p)}"/>` + M.s;
  if (deel < L) { const x = rand, k = 5 * p, y = -H / 2; m += `<path d="M${n(x)} ${-H - 6 * p}V${n(y - 2 * k)}l${n(-k)} ${n(k)}l${n(2 * k)} ${n(2 * k)}l${n(-k)} ${n(k)}V${n(60 + 6 * p)}" style="fill:none;stroke:#5b6870;stroke-width:${n(0.6 * p)}"/><text x="${n(x - s * 9 * p)}" y="${n(-H + 60 * p)}" text-anchor="middle" transform="rotate(${s > 0 ? -90 : 90} ${n(x - s * 9 * p)} ${n(-H + 60 * p)})" style="fill:#5b6870;font:400 ${n(7 * p)}px Arial,sans-serif">wand loopt door, totaal ${Math.round(L)} mm</text>`; }
  const links = zij === 'r' ? (deel < L ? 18 : 8) * p : M.buiten + 4 * p, rechts = zij === 'r' ? M.buiten + 4 * p : (deel < L ? 18 : 8) * p; return { wand, maten: m, clip, vak: [clip[0] - links, -H - 8 * p, clip[1] + rechts, M.onder + 4 * p] };
}
// de maatlijnen van het bovenaanzicht: de keukenwand ligt boven, x = u langs de wand, y = afstand tot de wand
function keukenOnder(w, b, zij, q, br, breek) {
  const { L } = w, p = 1 / q, z = zij === 'r' ? L : 0, s = zij === 'r' ? 1 : -1, af = (u) => Math.round(zij === 'r' ? L - u : u), aan = b.pts.filter((e) => e.aan), ver = Math.max(1200, ...aan.map((e) => af(e.u)), ...(w.k0 != null ? [af(w.k0), af(w.k1)] : [])) + 500, deel = L - ver > 700 ? ver : L, x0 = zij === 'r' ? L - deel : 0, x1 = zij === 'r' ? L : deel;
  const V = Math.max(Math.min(b.V, 1500), Math.min(b.V, Math.max(1800, ...aan.map((e) => e.v)) + 600)), dik = 330, clip = [x0 - (deel < L && zij === 'r' ? 0 : dik), -dik, x1 + (deel < L && zij === 'l' ? 0 : dik), V + (b.V - V < 50 ? dik : 0)];
  const M = eenzijdig({ z, s, y0: clip[3] + 8 * p, x0: z + s * (dik + 20 * p), ri: 1, q, br, rijen: aan.map((e) => ({ u: e.u, van: e.v + 60, naam: aanslMet(e), maat: af(e.u), rood: e.red || e.opt, opm: e.opm ? breek(e.opm) : [] })), kolom: aan.map((e) => ({ maat: e.v, van: e.u + s * 60 })) });
  const buiten = Math.max(M.buiten, dik); return { maten: M.s, clip, vak: [zij === 'r' ? clip[0] - 6 * p : -buiten - 4 * p, clip[1] - 2 * p, zij === 'r' ? L + buiten + 4 * p : clip[2] + 6 * p, Math.max(M.onder, clip[3]) + 4 * p] };
}
// de PDF: per gekozen keukenwand een blad met het aanzicht, per keuken een bovenaanzicht (vanaf de grootste gekozen wand). d = wat de gebruiker heeft ingevuld
async function keukenPdf(bnr, ws, d = {}, meld = prog) {
  const { out, fonts, kl, B, T, breek, teken, knip, sub, nieuwBlad, grond, klaar } = await pdfBladen('Keukeninstallatie', bnr), br = (t, g, k) => { const f = fonts[k || 'r']; return f.widthOfTextAtSize(pdfTxt(f, t), g); }, splits = (t) => breek(t, 215, 8, fonts.bi);
  const bk = 38, boven = B.h - B.m - B.kop - 12, onder = B.m + bk + 16, aW = B.w - 2 * B.m, aH = boven - onder, huis = G.huis && G.huis[bnr], datum = new Date().toLocaleDateString('nl-NL'), bladen = [];
  const passend = (maak) => { let r = null; for (const S of [10, 20, 25, 30, 40, 50, 75, 100]) { const q = B.pt / S, a = maak(q); r = { S, q, a }; if ((a.vak[2] - a.vak[0]) * q <= aW + 1 && (a.vak[3] - a.vak[1]) * q <= aH + 1) break; } const { a, q } = r; return { ...r, M: [q, 0, 0, -q, B.m + (aW - (a.vak[2] - a.vak[0]) * q) / 2 - a.vak[0] * q, boven + a.vak[1] * q] }; };
  const vakPt = (M, x0, y0, x1, y1) => [[mApply(M, x0, y0), mApply(M, x1, y0), mApply(M, x1, y1), mApply(M, x0, y1)]];
  try {
    const kamers = [...new Set(ws.map((w) => w.k))];
    for (const k of kamers) { const l = ws.filter((w) => w.k === k), P1 = new Map(l.map((w) => { const pts = keukenPunten(w, d); return [w, { pts, zij: keukenZij(w, pts, d) }]; }));
      for (const w of l) { meld(`Keukeninstallatie bouwnummer ${bnr}: wand ${w.letter}`, 20); await new Promise((r) => setTimeout(r)); const { pts, zij } = P1.get(w), { S, a, M } = passend((q) => keukenAanzicht(w, pts, zij, q, br, splits));
        const pg = nieuwBlad(`Keukeninstallatie · aanzicht wand ${w.letter}`, sub(`${hoofd(k.naam)}, ${k.laag}`), `schaal 1:${S} op A3`); bladen.push({ pg, voet: `Maten in mm vanaf de ${zij === 'r' ? 'rechter' : 'linker'} binnenwand tot het hart van de aansluiting; hoogtes vanaf de vloer.` });
        knip(pg, vakPt(M, a.clip[0] - (a.clip[0] < 1 ? 20 : 0), -w.f.H - 30, a.clip[1] + (a.clip[1] > w.L - 1 ? 20 : 0), 130), () => teken(pg, a.wand, M)); teken(pg, a.maten, M); }
      const w = l[0], { zij } = P1.get(w), b = keukenBoven(w, d), { S, q, a, M } = passend((q2) => keukenOnder(w, b, zij, q2, br, splits)), f = w.f, ux = (f.bx - f.ax) / w.L, uy = (f.by - f.ay) / w.L, plek = (u, v) => [f.ax + ux * u + f.nx * v, f.ay + uy * u + f.ny * v];
      meld(`Keukeninstallatie bouwnummer ${bnr}: bovenaanzicht`, 70); await new Promise((r) => setTimeout(r)); const pg = nieuwBlad('Keukeninstallatie · bovenaanzicht', sub(`${hoofd(k.naam)}, ${k.laag}`), `schaal 1:${S} op A3`), Mw = [q * ux, -q * f.nx, q * uy, -q * f.ny, M[4] - q * (f.ax * ux + f.ay * uy), M[5] + q * (f.ax * f.nx + f.ay * f.ny)], [x0, y0, x1, y1] = a.clip;
      bladen.push({ pg, voet: b.pts.some((e) => e.aan) ? `Maten in mm tot het hart van het punt: opzij vanaf de ${zij === 'r' ? 'rechter' : 'linker'} binnenwand, omlaag vanaf de keukenwand (wand ${w.letter}). De aansluitingen op de wand staan in het aanzicht.` : 'In deze keuken staan geen punten in het plafond, in de vloer of op een kookeiland. De aansluitingen op de wand staan in het aanzicht.' });
      knip(pg, vakPt(M, x0, y0, x1, y1), () => { grond(pg, k.st, Mw, q, bb([plek(x0, y0), plek(x1, y0), plek(x1, y1), plek(x0, y1)]), new Set(k.sps), Math.max(6, Math.min(12, Math.round(0.95 / q))), k.sps); for (const v of l) { const { pts } = P1.get(v); for (const e of pts) if (e.aan && /^w-/.test(e.sym)) { const x = v.f.ax + (v.f.bx - v.f.ax) * e.u / v.L + v.f.nx * 75, y = v.f.ay + (v.f.by - v.f.ay) * e.u / v.L + v.f.ny * 75; teken(pg, frontSym({ ...e, u: faceU(f, x, y), h: -faceD(f, x, y) }, 7 / 78 / q), M); } } });
      // de letter van elke getekende keukenwand, in de wand zelf
      teken(pg, l.map((v) => { const nu = v.f.nx * ux + v.f.ny * uy, nv = v.f.nx * f.nx + v.f.ny * f.ny, ls = (p) => (Math.abs(nu) > 0.7 ? [p[0], Math.max(y0, Math.min(y1, p[1]))] : [Math.max(x0, Math.min(x1, p[0])), p[1]]), A = ls([faceU(f, v.f.ax, v.f.ay), faceD(f, v.f.ax, v.f.ay)]), E = ls([faceU(f, v.f.bx, v.f.by), faceD(f, v.f.bx, v.f.by)]); if (Math.hypot(E[0] - A[0], E[1] - A[1]) < 400) return '';
        const um = faceU(v.f, ...plek((A[0] + E[0]) / 2, (A[1] + E[1]) / 2)), dl = (v.f.delen || []).filter((e) => um >= e.u0 && um <= e.u1).sort((a, b) => b.d - a.d)[0], dd = (dl ? dl.d : 0) - 165, cx = (A[0] + E[0]) / 2 + nu * dd, cy = (A[1] + E[1]) / 2 + nv * dd, t = `wand ${v.letter}`, w2 = (br(t, 8, 'b') + 8) / q, h2 = 12 / q; return `<g transform="translate(${Math.round(cx)} ${Math.round(cy)})${Math.abs(nu) > 0.7 ? ' rotate(-90)' : ''}"><rect x="${Math.round(-w2 / 2)}" y="${Math.round(-h2 / 2)}" width="${Math.round(w2)}" height="${Math.round(h2)}" style="fill:#fff;stroke:#6d7981;stroke-width:${Math.round(0.5 / q)}"/><text x="0" y="${Math.round(2.8 / q)}" text-anchor="middle" style="fill:#1a2329;font:700 ${Math.round(8 / q)}px Arial,sans-serif">${esc(t)}</text></g>`; }).join('') + a.maten, M); }
    // onderhoek: de gegevens die op een keukentekening moeten staan
    const velden = [['Project', P.project || '', 180], ['Bouwnummer', bnr + (huis ? ` · huisnr ${huis}` : ''), 120], ['Koper(s)', d.koper || '', 210], ['Datum', datum, 70], ['Keukenleverancier / contactpersoon', d.lev || '', 250], ['Kookplaat en afzuiging: soort en aansluiting', d.kap || '', 0]];
    bladen.forEach(({ pg, voet }, i) => { let x = B.m; const y = B.m + 8; for (const [k, v, w0] of velden) { const w = w0 || B.w - B.m - x; pg.drawRectangle({ x, y, width: w, height: bk, borderColor: kl.lijn, borderWidth: 0.7 }); T(pg, k, x + 5, y + bk - 9, { s: 6.2, c: kl.grijs }); breek(v, w - 10, 8, true).slice(0, 3).forEach((r, j) => T(pg, r, x + 5, y + bk - 18.5 - j * 8.8, { s: 8, b: 1 })); x += w; }
      T(pg, voet, B.m, B.m - 4, { s: 6.6, c: kl.grijs }); T(pg, `blad ${i + 1} van ${bladen.length}`, B.w - B.m, B.h - B.m - 29, { s: 8.5, c: kl.grijs, rechts: 1 }); });
    return await out.save();
  } finally { klaar(); }
}

// venster: de gegevens op de tekening, per wand een voorbeeld en een lijst met de aansluitingen (aan of uit, opmerking) en water of afvoer toevoegen
async function exportKeuken() {
  if (!window.PDFLib) { toast('De PDF-bibliotheek is niet geladen.'); return; }
  const bnrs = G.bnrs.filter((b) => G.storeys.some((s) => G.by[s.key].spaces.some((q) => !q.gbo && q.bnr === b))); if (!bnrs.length) { toast('Er is nog geen woning met kamers. Geef de woning eerst een bouwnummer bij Ruimtes aanwijzen.'); return; }
  let b = bnrs.includes(UI.bnr) ? UI.bnr : bnrs[0], ws = [], d = {}, rij = []; const hy = (x) => esc(x ?? '');
  const cx = document.createElement('canvas').getContext('2d'), br = (t, g, k) => { cx.font = `${k === 'bi' ? 'italic 700' : '400'} ${g}px Arial, sans-serif`; return cx.measureText(t).width; }, breek = (t) => { const l = []; let c = ''; for (const w of String(t).split(' ')) { const n = c ? c + ' ' + w : w; if (c && br(n, 8, 'bi') > 215) { l.push(c); c = w; } else c = n; } if (c) l.push(c); return l; };
  const r = dialog('Keukeninstallatie als PDF', `<p class="muted" style="margin-top:0">Een aanzicht van de keukenwand en een bovenaanzicht. Alle maten lopen vanaf één binnenwand, met voor elke aansluiting een eigen maatlijn. Wat je hier invult, blijft bij het project.</p>
  <div class="ifcx keug"><label for="keW">Bouwnummer</label><select id="keW">${bnrs.map((q) => `<option value="${esc(q)}" ${q === b ? 'selected' : ''}>${esc(q)}${G.huis && G.huis[q] ? ' · huisnr ' + esc(G.huis[q]) : ''}</option>`).join('')}</select>
  <label for="keK">Koper(s)</label><input id="keK" type="text" data-kf="koper" maxlength="90"><label for="keL">Keukenleverancier of contactpersoon</label><input id="keL" type="text" data-kf="lev" maxlength="120">
  <label for="keA">Kookplaat en afzuiging</label><input id="keA" type="text" data-kf="kap" maxlength="160" placeholder="bijv. kookplaat met ingebouwde afzuiging, aangesloten op recirculatie"></div><div id="keB"></div>`, [{ label: 'Exporteren', cls: 'primary' }, { label: 'Annuleren' }]);
  const box = $('#dlg').firstElementChild, el = $('#dlgB'), toets = $('#dlg').onkeydown; box.classList.add('breed'); $('#dlg').onkeydown = (e) => { if (e.key === 'Enter' && /^(INPUT|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); e.target.blur(); return; } toets(e); };
  const zet = (k, sl, v) => { if (sl == null) d[k] = v; else (d[k] = d[k] || {})[sl] = v; P.keuken = P.keuken || []; if (!P.keuken.includes(d)) { const m = ws[0] ? ws[0].k : kamersVan(b)[0], [x, y] = puntIn(m.sps[0].poly); Object.assign(d, { st: m.st, x: Math.round(x), y: Math.round(y) }); P.keuken.push(d); } persist(); };
  const gekozen = () => ws.filter((w) => (d.wand && w.sl in d.wand ? d.wand[w.sl] : w.kies));
  const beeld = (i) => { const w = ws[i], h = el.querySelector(`[data-kv="${i}"]`); if (!h) return; const pts = keukenPunten(w, d), a = keukenAanzicht(w, pts, keukenZij(w, pts, d), 0.105, br, breek), [x0, y0, x1, y1] = a.vak;
    h.innerHTML = `<svg viewBox="${Math.round(x0)} ${Math.round(y0)} ${Math.round(x1 - x0)} ${Math.round(y1 - y0)}" role="img" aria-label="Voorbeeld van wand ${esc(w.letter)}"><clipPath id="kev${i}"><rect x="${Math.round(a.clip[0] - 20)}" y="${-w.f.H - 30}" width="${Math.round(a.clip[1] - a.clip[0] + 40)}" height="${w.f.H + 160}"/></clipPath><g clip-path="url(#kev${i})">${a.wand}</g>${a.maten}</svg>`; };
  const lijst = (l, kol, rechts) => { const pts = l.slice().sort((p, q) => rechts(p)[0] - rechts(q)[0]); return `<table class="keu"><tr><th></th><th>Aansluiting</th><th>${kol[0]}</th><th>${kol[1]}</th><th>Opmerking op de tekening</th></tr>${pts.map((p) => { const x = p.key.startsWith('x:') ? p.key.slice(2) : null, m = rechts(p);
    return `<tr${p.aan ? '' : ' class="uit"'}><td><input type="checkbox" data-ka="${hy(p.key)}" ${p.aan ? 'checked' : ''} aria-label="Op de tekening"></td><td>${hy(p.naam)}${p.opt ? ` <span class="muted">${hy(p.opt)}</span>` : ''}</td><td>${x ? `<input type="number" step="1" min="0" data-kx="${hy(x)}" data-f="a" value="${m[0]}">` : m[0]}</td><td>${x ? `<input type="number" step="10" min="0" data-kx="${hy(x)}" data-f="h" value="${m[1]}">` : m[1]}</td><td><div class="keo"><input type="text" data-ko="${hy(p.key)}" value="${hy(p.opm)}" maxlength="120" aria-label="Opmerking bij ${hy(p.naam)}">${x ? `<button type="button" class="lnk" data-kdel="${hy(x)}">verwijderen</button>` : ''}</div></td></tr>`; }).join('')}</table>`; };
  const toon = () => { const g = new Set(gekozen()), nat = G.storeys.some((s) => (G.by[s.key].wpts || []).length); rij = [];
    $('#keB').innerHTML = !ws.length ? '<p class="has">In deze woning is geen keuken gevonden: geen kamer met keuken in de naam, geen keukenblok en geen kookaansluiting.</p>' : ws.map((w, i) => { const aan = g.has(w), pts = aan ? keukenPunten(w, d) : [], zij = aan ? keukenZij(w, pts, d) : 'l';
      return `<section class="keuw"><div class="keuk"><label class="ck"><input type="checkbox" data-kw="${i}" ${aan ? 'checked' : ''}> <b>Wand ${hy(w.letter)}</b> <span class="muted">${hy(hoofd(w.k.naam))} · ${Math.round(w.L)} mm${w.kit > 300 ? ' · keukenblok' : ''}${w.kook ? ' · kookaansluiting' : ''}</span></label>${aan ? `<label>Maten vanaf <select data-kz="${i}"><option value="l" ${zij === 'l' ? 'selected' : ''}>de linker binnenwand</option><option value="r" ${zij === 'r' ? 'selected' : ''}>de rechter binnenwand</option></select></label>` : ''}</div>${!aan ? '' : `<div class="keuv" data-kv="${i}"></div>${lijst(pts, ['Afstand', 'Hoogte'], (p) => [Math.round(zij === 'r' ? w.L - p.u : p.u), Math.round(p.h)])}
      <div class="keux"><span>Water of afvoer toevoegen</span><select data-kn="${i}">${Object.keys(WHOOGTE).map((k) => `<option value="${k}">${hy(aanslNaam({ sym: k }))}</option>`).join('')}</select><label>afstand <input type="number" step="1" min="0" data-kna="${i}"></label><label>hoogte <input type="number" step="10" min="0" data-knh="${i}" value="600"></label><button type="button" data-kadd="${i}">Toevoegen</button></div>`}</section>`; }).join('')
      + [...new Set([...g].map((w) => w.k))].map((k) => { const w = [...g].find((q) => q.k === k), q = keukenBoven(w, d), zij = keukenZij(w, keukenPunten(w, d), d); return q.pts.length ? `<section class="keuw"><div class="keuk"><b>Bovenaanzicht</b> <span class="muted">${hy(hoofd(k.naam))}: plafond, ventilatie en kookeiland</span></div>${lijst(q.pts, [`Vanaf ${zij === 'r' ? 'rechts' : 'links'}`, `Vanaf wand ${hy(w.letter)}`], (p) => [Math.round(zij === 'r' ? w.L - p.u : p.u), Math.round(p.v)])}</section>` : ''; }).join('')
      + (ws.length && !nat ? '<p class="muted">Water en afvoer staan niet in de geladen modellen. Laad ook het W-installatiemodel, of voeg ze hierboven toe. Een stopcontact erbij of verplaatsen doe je als optie op de plattegrond; daarna staat het hier vanzelf.</p>' : ''); ws.forEach((w, i) => { if (g.has(w)) beeld(i); }); };
  const laad = () => { d = keukenVan(b) || {}; ws = keukenWanden(b); for (const q of el.querySelectorAll('[data-kf]')) q.value = d[q.dataset.kf] || ''; toon(); };
  // zelf toegevoegde aansluiting: op de wand vastgelegd, zodat hij blijft kloppen als de maten vanaf de andere kant lopen
  const plek = (w, a) => { const pts = keukenPunten(w, d), u = Math.max(0, Math.min(w.L, keukenZij(w, pts, d) === 'r' ? w.L - a : a)), f = w.f; return { x: f.ax + (f.bx - f.ax) * u / w.L, y: f.ay + (f.by - f.ay) * u / w.L, dx: f.nx, dy: f.ny }; };
  const opnieuw = () => { ws = keukenWanden(b); toon(); };
  el.onchange = (e) => { const t = e.target, q = t.dataset; if (t.id === 'keW') { b = t.value; laad(); return; } if (q.kf) { zet(q.kf, null, t.value.trim()); return; } if (q.kw) { zet('wand', ws[+q.kw].sl, t.checked ? 1 : 0); toon(); return; } if (q.kz) { zet('zij', ws[+q.kz].sl, t.value); toon(); return; }
    if (q.ka) { zet('aan', q.ka, t.checked ? 1 : 0); t.closest('tr').classList.toggle('uit', !t.checked); } else if (q.ko) zet('opm', q.ko, t.value.trim()); else if (q.kn) { el.querySelector(`[data-knh="${q.kn}"]`).value = WHOOGTE[t.value]; return; }
    else if (q.kx) { const x = (d.extra || []).find((v) => v.id === q.kx), w = x && ws.find((v) => v.D.wat.some((z) => z.key === 'x:' + x.id) && gekozen().includes(v)), v = Math.round(+t.value); if (!x || !w || !(v >= 0)) return; if (q.f === 'h') x.h = v; else Object.assign(x, plek(w, v)); zet('extra', null, d.extra); opnieuw(); return; } else return; ws.forEach((w, i) => beeld(i)); };
  el.onclick = (e) => { const t = e.target.closest('[data-kadd],[data-kdel]'); if (!t) return; const q = t.dataset; if (q.kdel) { zet('extra', null, (d.extra || []).filter((v) => v.id !== q.kdel)); opnieuw(); return; }
    const w = ws[+q.kadd], get = (k) => el.querySelector(`[data-${k}="${q.kadd}"]`), a = get('kna').value, h = Math.round(+get('knh').value), kind = get('kn').value; if (a === '' || !(+a >= 0) || +a > w.L || !(h >= 0) || h > w.f.H) { toast(`Vul een afstand (0 tot ${Math.round(w.L)} mm) en een hoogte in.`); get('kna').focus(); return; }
    zet('extra', null, [...(d.extra || []), { id: 'k' + Date.now().toString(36), kind, st: w.f.st, ...plek(w, +a), h }]); opnieuw(); };
  laad(); const res = await r; if (res.i !== 0) return; const kies = gekozen(); if (!kies.length) { toast('Kies minstens één wand.'); return; } let data;
  try { data = await keukenPdf(b, kies, d); } catch (err) { console.error(err); progDone(); toast('PDF maken lukte niet: ' + (err && err.message || err)); return; }
  progDone(); const naam = `${fname('')}_keuken_bnr_${String(b).replace(/[^\w.-]+/g, '_')}.pdf`; window.__lastPdf = [{ name: naam, data }]; await download(naam, data);
}
/* ---------- kopersoffertetekening: de woning uit het model op een eigen blad, altijd 1:50 ----------
   Per bouwlaag één blad: A3 als het past, anders A2 of A1. Links de plattegrond met ruimtes, maten, elektrapunten en opties, rechts een kolom met
   renvooi, optiestaat, bijlagen en akkoord. De ondergrond is het model; een verkooptekening is niet nodig. */
const OFMAAT = [['A3', 1190.55, 841.89], ['A2', 1683.78, 1190.55], ['A1', 2383.94, 1683.78]], OFKOL = 318, OFM = 26, OFSCHAAL = 50;
const polyAfst = (x, y, p) => { if (pip(x, y, p)) return 0; let m = Infinity; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; m = Math.min(m, segDist(x, y, a[0], a[1], b[0], b[1])[0]); } return m; };
// gevelramen van een bouwlaag: aan één kant een kamer, aan de andere kant buiten. n wijst naar buiten
function gevelRamen(key) {
  const L = G.by[key], elev = (G.storeys.find((s) => s.key === key) || { elev: 0 }).elev, uit = [];
  const kamer = (x, y) => { const r = spaceAt0(key, x, y, true); return r && !r.gbo && !BUITEN.test(r.name) ? r : null; };
  for (const d of L.doors || []) { if (d.t !== 'w' && !d.kiep || d.z1 - d.z0 < 900 || d.z0 > elev + 1800) continue; const g = gatMaat(d.poly); if (g.hw < 250) continue;
    const zijde = (s) => { for (const e of [150, 350, 600]) { const r = kamer(g.c[0] + g.n[0] * s * (g.th / 2 + e), g.c[1] + g.n[1] * s * (g.th / 2 + e)); if (r) return r; } return null; }, a = zijde(1), b = zijde(-1); if (!a === !b) continue;
    uit.push({ c: g.c, t: g.t, hw: g.hw, n: a ? [-g.n[0], -g.n[1]] : g.n, bnr: (a || b).bnr }); }
  return uit;
}
/* De ruimtes van een woning op één bouwlaag die bij elkaar liggen. Een ruimte die los ligt (meer dan 1,5 m van de rest) of een meterkast op een andere
   verdieping heeft in het model het nummer van een andere woning: die komt niet op de tekening, maar wel in de melding. */
function woningKern(key, bnr) {
  const sps = (k) => G.by[k].spaces.filter((q) => q.bnr === bnr && !q.gbo), over = sps(key), gr = [];
  while (over.length) { const g = [over.shift()]; for (let i = 0; i < g.length; i++) for (let j = over.length - 1; j >= 0; j--) { const a = g[i].bb, c = over[j].bb; if (a[0] < c[2] + 1500 && c[0] < a[2] + 1500 && a[1] < c[3] + 1500 && c[1] < a[3] + 1500) g.push(over.splice(j, 1)[0]); } gr.push(g); }
  const opp = (g) => g.reduce((s, q) => s + polyArea(q.poly), 0) / 1e6; gr.sort((a, b) => opp(b) - opp(a)); let kern = gr.shift() || []; const los = gr.flat();
  // een kleine ruimte op een andere bouwlaag dan de woning, midden tussen de ruimtes van een ander nummer (niet: de techniekruimte op de eigen zolder)
  const vreemd = (g) => g.some((q) => G.by[key].spaces.some((w) => { if (w.gbo || !w.bnr || w.bnr === bnr) return false; const a = q.bb, c = w.bb; return a[0] < c[2] + 200 && c[0] < a[2] + 200 && a[1] < c[3] + 200 && c[1] < a[3] + 200; }));
  if (kern.length && opp(kern) < 4 && G.storeys.some((s) => s.key !== key && opp(sps(s.key)) > 4 * opp(kern)) && vreemd(kern)) { los.push(...kern); kern = []; }
  // een berging, schuur of garage die los van de woning staat, is geen fout: die krijgt een eigen plattegrond
  const bij = [], bijG = /berging|schuur|garage|carport|tuinhuis/i; for (const g of (kern.length && kern.every((q) => bijG.test(q.name)) && G.storeys.some((s) => sps(s.key).some((q) => /woon|keuken/i.test(q.name)) && s.key !== key) ? [kern] : []).concat(gr)) if (g.every((q) => bijG.test(q.name)) && !vreemd(g)) { bij.push(g); for (const q of g) if (los.includes(q)) los.splice(los.indexOf(q), 1); if (g === kern) kern = []; }
  const woon = G.storeys.some((s) => sps(s.key).some((q) => /woon|keuken|living|studio/i.test(q.name))), contour = woon ? [] : G.by[key].spaces.filter((q) => q.gbo && q.bnr === bnr); // geen woonkamer in het model: de woningcontour geeft de omvang
  return { sps: kern, los, bij, contour, woon };
}
// hekwerk van boven: de echte vlakken als de omhullende veel te groot is (hek om de hoek)
const HEKV = new WeakMap();
function hekVlak(p) {
  if (HEKV.has(p)) return HEKV.get(p); let l = [p.poly];
  if (p.mesh) { const t = []; let a = 0; for (let i = 0; i + 8 < p.mesh.length; i += 9) { const q = [[p.mesh[i], p.mesh[i + 1]], [p.mesh[i + 3], p.mesh[i + 4]], [p.mesh[i + 6], p.mesh[i + 7]]], o = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); if (Math.abs(o) < 200) continue; a += Math.abs(o) / 2; t.push(o > 0 ? q : [q[0], q[2], q[1]]); } if (t.length && polyArea(p.poly) > 0.6 * a) l = t; }
  HEKV.set(p, l); return l;
}
// hekwerken van balkon en terras die bij deze woning horen: het hek hoort bij de woning van het raam dat erop uitkijkt
function balkonHek(key, bnr) {
  const elev = (G.storeys.find((s) => s.key === key) || { elev: 0 }).elev, ramen = gevelRamen(key), uit = []; if (!ramen.some((r) => r.bnr === bnr)) return uit;
  const wk = woningKern(key, bnr), B = bb(wk.sps.concat(wk.contour).flatMap((q) => q.poly)), alle = G.storeys.flatMap((s) => (G.by[s.key].facade || []).filter((f) => { const h = (f.z0 + f.z1) / 2 - elev; return f.c === 'h' && h >= 0 && h <= 1400 && f.bb[2] > B[0] - 7000 && f.bb[0] < B[2] + 7000 && f.bb[3] > B[1] - 7000 && f.bb[1] < B[3] + 7000; }));
  // staat er een ander hek tussen het raam en dit hek? Dan is het van de buren
  const vrij = (f, r, m) => { const d = Math.hypot(m[0] - r.c[0], m[1] - r.c[1]), k = Math.max(0, d - 250) / d, e = [r.c[0] + (m[0] - r.c[0]) * k, r.c[1] + (m[1] - r.c[1]) * k]; return !alle.some((q) => q !== f && q.parts.some((p) => hekVlak(p).some((l) => l.some((a, i) => { const b = l[(i + 1) % l.length], z = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]); return z(r.c, e, a) * z(r.c, e, b) < 0 && z(a, b, r.c) * z(a, b, e) < 0; })))); };
  for (const f of alle) {
    const m = [(f.bb[0] + f.bb[2]) / 2, (f.bb[1] + f.bb[3]) / 2]; let best = null;
    for (const r of ramen) { const dx = m[0] - r.c[0], dy = m[1] - r.c[1], v = dx * r.n[0] + dy * r.n[1], l = Math.max(0, Math.abs(dx * r.t[0] + dy * r.t[1]) - r.hw); if (v < 150 || v > 6000 || l > 3500) continue; const w = v + 2 * l; if ((!best || w < best.w) && vrij(f, r, m)) best = { w, bnr: r.bnr }; }
    if (best && best.bnr === bnr) uit.push(f); }
  return uit;
}
// voordeur: aan de ene kant de hal van de woning, aan de andere kant geen ruimte van de woning. n wijst naar buiten
function voordeur(key, bnr) {
  const L = G.by[key], elev = (G.storeys.find((s) => s.key === key) || { elev: 0 }).elev, kern = new Set(woningKern(key, bnr).sps); let beste = null;
  for (const d of L.doors || []) { if (d.kiep || d.z0 > elev + 300 || d.z1 - d.z0 < 1800) continue; const f = d.t === 'd' ? doorFrame(L, d) : gatMaat(d.poly); if (!f || f.hw < 380 || f.hw > 900) continue;
    for (const s of [1, -1]) { const r = (z) => { for (const e of [200, 450]) { const q = spaceAt0(key, f.c[0] + f.n[0] * z * (f.th / 2 + e), f.c[1] + f.n[1] * z * (f.th / 2 + e), true); if (q && !q.gbo) return q; } return null; }, a = r(-s), b = r(s);
      if (!a || !kern.has(a) || !/gang|hal|entr/i.test(a.name) || (b && b.bnr === bnr) || (b && BUITEN.test(b.name))) continue; const w = d.t === 'd' ? 2 : 1; if (!beste || w > beste.w) beste = { w, c: f.c, th: f.th, n: [f.n[0] * s, f.n[1] * s] }; } }
  return beste;
}
const OFWAND = { hsb: '#e7d3b4', clt: '#e7d3b4', isolatie: '#eef1f2', metalstud: '#dfe6ea', gipsblok: '#dfe6ea', cellenbeton: '#dfe6ea', afwerking: '#c3ccd1', beton: '#8f9aa1', kzs: '#a7b1b7', metsel: '#a7b1b7', overig: '#cfd7dc' };
const lagenVan = (bnr) => G.storeys.filter((s) => woningKern(s.key, bnr).sps.length);
const laagKort = (naam) => { const m = /^\s*(-?\d{1,2})\b/.exec(naam || ''); return m ? (+m[1] === 0 ? 'begane grond' : +m[1] + 'e') : naam || ''; };
// oppervlak, voor zover het past: wat moet er op het blad (in mm, met ruimte voor labels en het bouwnummer bij de voordeur)
function offerteVak(key, bnr, { sps = null, vd = null } = {}) {
  const wk = woningKern(key, bnr), mijn = sps || wk.sps, omv = sps ? mijn : mijn.concat(wk.contour), hek = sps ? [] : balkonHek(key, bnr), b = bb(omv.flatMap((q) => q.poly)), r = [b[0] - 330, b[1] - 330, b[2] + 330, b[3] + 330];
  // het deel van een vorm tussen twee grenzen op as i
  const band = (l, i, a, z) => { for (const [g, s] of [[a, 1], [z, -1]]) { const u = []; l.forEach((p, k) => { const q = l[(k + 1) % l.length], dp = (p[i] - g) * s, dq = (q[i] - g) * s; if (dp >= 0) u.push(p); if ((dp < 0) !== (dq < 0)) { const t = dp / (dp - dq); u.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); l = u; } return l; };
  for (const q of hek) { const h = q.bb; let l = q.parts.flatMap(hekVlak); for (const i of [0, 1]) { const m = (h[i] + h[i + 2]) / 2; if (m > b[i] && m < b[i + 2]) l = l.map((p) => band(p, i, b[i] - 400, b[i + 2] + 400)).filter((p) => p.length); } if (!l.length) continue; const e = bb(l.flat()); r[0] = Math.min(r[0], e[0]); r[1] = Math.min(r[1], e[1]); r[2] = Math.max(r[2], e[2]); r[3] = Math.max(r[3], e[3]); } // een hek dat bij de buren doorloopt wordt afgesneden
  if (vd) { const m = vd.th / 2 + 350, x = vd.c[0] + vd.n[0] * m, y = vd.c[1] + vd.n[1] * m; r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); }
  return { mijn, omv, wk, hek, vd, b, v: r };
}
/* Trappen in de plattegrond: op de bouwlaag waar de trap begint met een looplijn naar boven (vanaf 1,5 m hoogte gestreept), en op de bouwlaag erboven zoals
   je er van boven op kijkt. bnr = alleen trappen binnen deze woning, anders alle. */
function trapLijst(key, bnr) {
  const i = G.storeys.findIndex((s) => s.key === key), S = G.storeys[i], in1 = (tr) => !bnr || G.storeys.some((s) => G.by[s.key].spaces.some((q) => !q.gbo && q.bnr === bnr && tr.t.some((e) => pip(e.c[0], e.c[1], q.poly)))); if (!S) return [];
  const op = (G.by[key].trap || []).filter(in1).map((tr) => ({ tr, op: true })), neer = G.storeys.slice(Math.max(0, i - 1), i).flatMap((s) => G.by[s.key].trap || []).filter((tr) => tr.z1 > S.elev - 400 && in1(tr)).map((tr) => ({ tr, op: false }));
  return op.concat(neer);
}
// hoogtelijnen onder een schuin dak, met de hoogte erbij (streep-stip)
function hoogteSvg(key, bnr, lw, tekst) {
  return G.by[key].spaces.filter((q) => q.hl && !q.gbo && (!bnr || q.bnr === bnr)).flatMap((q) => q.hl).map(([h, a, b, c, d]) => `<path d="M${a} ${b}L${c} ${d}" style="fill:none;stroke:#5b6870;stroke-width:${lw(0.5)};stroke-dasharray:${lw(7)} ${lw(2)} ${lw(1)} ${lw(2)}"/>` + (tekst ? `<text x="${Math.min(a, c) + 60}" y="${(a < c ? b : d) - 25}" style="font-size:110px;fill:#5b6870">${h}+</text>` : '')).join('');
}
function trapSvg(key, bnr, lw) {
  const S = G.storeys.find((s) => s.key === key), pad = (l) => l.map((e) => e.r.map((q) => `M${q[0]} ${q[1]}L${q[2]} ${q[3]}`).join('')).join(''); let s = '';
  for (const { tr, op } of trapLijst(key, bnr)) { const laag = op ? tr.t.filter((e) => e.z <= S.elev + 1500) : tr.t, hoog = op ? tr.t.filter((e) => e.z > S.elev + 1500) : [], st = `fill:none;stroke:#8a96a0;stroke-width:${lw(0.4)}`;
    s += `<path d="${pad(laag)}" style="${st}"/>` + (hoog.length ? `<path d="${pad(hoog)}" style="${st};stroke-dasharray:${lw(2.5)} ${lw(1.8)}"/>` : '');
    if (op && tr.t.length > 2) { let c = tr.t.map((e) => e.c); { const k = c.findIndex((e, i) => i > 2 && Math.hypot(e[0] - c[i - 1][0], e[1] - c[i - 1][1]) > 450); if (k > 0) c = c.slice(0, k); } const a = c[c.length - 2], z = c[c.length - 1], l = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, u = [(z[0] - a[0]) / l, (z[1] - a[1]) / l], p = (d, w) => `${Math.round(z[0] - u[0] * d - u[1] * w)} ${Math.round(z[1] - u[1] * d + u[0] * w)}`; s += `<path d="M${c.map((q) => q.join(' ')).join('L')}M${p(130, 60)}L${p(0, 0)}L${p(130, -60)}" style="fill:none;stroke:#5b6870;stroke-width:${lw(0.5)}"/><circle cx="${c[0][0]}" cy="${c[0][1]}" r="35" style="fill:#fff;stroke:#5b6870;stroke-width:${lw(0.5)}"/>`; } }
  return s;
}
const OFTUS = 700;
const OFKOP = 420; // ruimte voor de naam boven een plattegrond en tussen twee plattegronden, in mm
/* Verdeling van de plattegronden van een woning over het blad. Eén bouwlaag: midden op het blad. Meer bouwlagen: naast elkaar, de onderste links, en als dat
   op kleiner papier past in rijen onder elkaar. In een rij liggen de bouwlagen op dezelfde hoogte en in een kolom recht onder elkaar, zodat de wanden doorlopen.
   v = het deel [x0, y0, x1, y1] van het model per plattegrond; geeft per plattegrond de plek (linksboven, in mm) en het hele vlak. */
function offerteVerdeling(vs0, los = []) {
  // een losse berging staat ver van de woning: die schuift op tot naast de plattegrond (onderkant gelijk)
  const eerste = vs0.find((v, i) => !los[i]) || vs0[0], dy = vs0.map((v, i) => (los[i] ? eerste[3] - v[3] : 0)), vs = vs0.map((v, i) => [v[0], v[1] + dy[i], v[2], v[3] + dy[i]]);
  const n = vs.length, kop = n > 1 ? OFKOP : 0; let best = null;
  for (let c = n; c >= 1; c--) {
    const rij = (i) => Math.floor(i / c), kol = (i) => i % c, R = Math.ceil(n / c), uni = (l, a, z) => [Math.min(...l.map((v) => v[a])), Math.max(...l.map((v) => v[z]))];
    // in een kolom recht onder elkaar, behalve de losse berging: die staat links in zijn vak
    const ry = Array.from({ length: R }, (_, r) => uni(vs.filter((v, i) => rij(i) === r), 1, 3)), kx = Array.from({ length: c }, (_, k) => { const h = vs.filter((v, i) => kol(i) === k && !los[i]), l = vs.filter((v, i) => kol(i) === k && los[i]); if (!h.length) return uni(l, 0, 2); const [a, z] = uni(h, 0, 2); return [a, Math.max(z, ...l.map((v) => a + v[2] - v[0]))]; }), vx = (i) => (los[i] ? Math.min(...vs.filter((v, j) => kol(j) === kol(i) && !los[j]).map((v) => v[0]), Infinity) : Infinity), ax = (i) => (vx(i) === Infinity ? kx[kol(i)][0] : vs[i][0]);
    const x = [], y = []; let B = 0, H = 0; for (const [a, z] of kx) { x.push(B); B += z - a + OFTUS; } for (const [a, z] of ry) { H += kop; y.push(H); H += z - a + OFTUS; } B -= OFTUS; H -= OFTUS;
    const f = UPB.pt / OFSCHAAL, m = OFMAAT.findIndex((q) => B * f <= q[1] - OFM - OFKOL - 14 - OFM && H * f <= q[2] - 24), k = m < 0 ? 99 : m;
    if (!best || k < best.k) best = { k, B, H, maat: OFMAAT[m < 0 ? OFMAAT.length - 1 : m], past: m >= 0, cel: vs.map((v, i) => ({ x: x[kol(i)] - ax(i), y: y[rij(i)] - ry[rij(i)][0] + dy[i], kop: [x[kol(i)] + v[0] - ax(i), y[rij(i)]] })) };
  }
  return best;
}
const laagNaam = (n) => { const t = String(n || '').replace(/^\s*-?\d+\s*[a-z]?\s+/i, '') || String(n || ''); return t[0] ? t[0].toUpperCase() + t.slice(1) : ''; };
// de plattegronden van een woning: per bouwlaag één, en een berging of garage die los van de woning staat apart
function offerteVlakken(bnr) {
  const lagen = lagenVan(bnr), deur = lagen.map((S) => [S.key, voordeur(S.key, bnr)]).filter((q) => q[1]).sort((a, b) => b[1].w - a[1].w)[0], uit = [];
  for (const S of G.storeys) { if (lagen.includes(S)) uit.push({ S, naam: laagNaam(S.name), ...offerteVak(S.key, bnr, { vd: deur && deur[0] === S.key ? deur[1] : null }) }); for (const g of woningKern(S.key, bnr).bij) uit.push({ S, bijgebouw: 1, naam: hoofd(g[0].name), ...offerteVak(S.key, bnr, { sps: g }) }); }
  return uit.sort((a, b) => (a.bijgebouw || 0) - (b.bijgebouw || 0)); // losse berging achteraan
}
async function offertePdf(bnr, { bedragen = false } = {}) {
  const { out, fonts, kl, T, breek, teken, knip, klaar } = await pdfBladen('Kopersoffertetekening', bnr), R = PDFLib.rgb, blauw = R(0.055, 0.184, 0.271), oranje = R(0.898, 0.439, 0.165), alle = offerteVlakken(bnr), info = [];
  const samen = offerteVerdeling(alle.map((q) => q.v), alle.map((q) => q.bijgebouw)), bladen = samen.past || alle.length < 2 ? [[alle, samen]] : alle.map((q) => [[q], offerteVerdeling([q.v])]); // past het samen op geen enkel blad, dan elk een eigen blad
  try {
    for (const [vks, vd] of bladen) {
      const [mNaam, BW, BH] = vd.maat, pg = out.addPage([BW, BH]), f = UPB.pt / OFSCHAAL, kx = BW - OFM - OFKOL, vakB = kx - 14 - OFM, x0 = OFM + (vakB - vd.B * f) / 2, y0 = BH - 12 - (BH - 24 - vd.H * f) / 2;
      info.push({ bnr, laag: vks.map((q) => q.S.name).join(', '), maat: mNaam, past: vd.past, woon: vks[0].wk.woon, lagen: vks.length });
      vks.forEach((vk, i) => { const c = vd.cel[i]; if (vks.length > 1) T(pg, vk.naam, x0 + c.kop[0] * f, y0 - (c.kop[1] - 110) * f, { b: 1, s: 9.5, c: blauw }); offertePlan({ pg, vk, bnr, f, M: [f, 0, 0, -f, x0 + c.x * f, y0 - c.y * f], T, fonts, kl, R, teken, knip }); });
      offerteKolom({ pg, T, breek, teken, fonts, kl, blauw, oranje, bnr, vks, mNaam, BH, kx, bedragen, alle });
    }
    return { data: await out.save(), info };
  } finally { klaar(); }
}
// één plattegrond op het blad; M = van model naar blad
function offertePlan({ pg, vk, bnr, f, M, T, fonts, kl, R, teken, knip }) {
  const st = vk.S.key, L = G.by[st], { mijn, omv, hek, vd, b, v } = vk, P0 = (x, y) => mApply(M, x, y), rand = (m) => [[v[0] - m, v[1] - m], [v[2] + m, v[1] - m], [v[2] + m, v[3] + m], [v[0] - m, v[3] + m]].map(([x, y]) => P0(x, y));
  const inV = (q) => !(q[2] < v[0] || q[0] > v[2] || q[3] < v[1] || q[1] > v[3]), lw = (n) => Math.max(1, Math.round(n / f));
  // ligt een vorm tegen een ruimte van deze woning? Zo blijven de buren van het blad
  const bij = (p, t) => { const c = bb(p), raak = (q, x, y) => x > q[0] - t && x < q[2] + t && y > q[1] - t && y < q[3] + t; return [[(c[0] + c[2]) / 2, (c[1] + c[3]) / 2], ...p].some(([x, y]) => omv.some((q) => raak(q.bb, x, y) && polyAfst(x, y, q.poly) < t)) || omv.some((q) => q.poly.some(([x, y]) => raak(c, x, y) && polyAfst(x, y, p) < t)); };
  const w = L.walls.filter((q) => inV(q.bb) && bij(q.poly, 330)), kleur = (q) => OFWAND[q.mat] || OFWAND.overig;
  knip(pg, [rand(0)], () => {
    teken(pg, hek.flatMap((q) => q.parts.map((e) => `<path d="${hekVlak(e).map(pathOf).join('')}" style="fill:#8a96a0;stroke:none"/>`)).join('') + omv.map((q) => `<path d="${pathOf(q.poly)}" style="fill:#fbf8f1;stroke:none"/>`).join(''), M);
    for (const k of new Set(w.map(kleur))) teken(pg, `<path d="${w.filter((q) => kleur(q) === k).map((q) => pathOf(q.poly)).join('')}" style="fill:${k};stroke:#39454c;stroke-width:${lw(0.35)}"/>`, M);
    const gat = L.openings.filter((q) => inV(bb(q))), koz = L.doors.filter((d) => d.t === 'w' && inV(bb(d.poly)) && bij(d.poly, 330));
    if (gat.length && w.length) knip(pg, w.map((q) => q.poly.map(([x, y]) => P0(x, y))), () => teken(pg, gat.map((q) => `<path d="${pathOf(q)}" style="fill:#fff;stroke:none"/>`).join(''), M));
    teken(pg, koz.map((d) => `<path d="${pathOf(d.poly)}" style="fill:#fff;stroke:#39454c;stroke-width:${lw(0.5)}"/>`).join(''), M);
    let s = '';
    for (const d of L.doors) { if (!inV(bb(d.poly)) || !bij(d.poly, d.kiep ? 330 : 250)) continue;
      if (d.kiep) { const q = kiepPad(d); s += `<path d="${q.draai}" style="fill:none;stroke:#39454c;stroke-width:${lw(0.5)}"/><path d="${q.kiep}" style="fill:none;stroke:#8a96a0;stroke-width:${lw(0.45)};stroke-dasharray:${lw(5)} ${lw(3)}"/>`; continue; }
      if (d.t !== 'd' || doorOpt(st, d.key)) continue; const weg = doorRm(st, d.key); s += `<path d="${pathOf(d.poly)}" style="fill:none;stroke:${weg ? '#d91c1c' : '#5b6870'};stroke-width:${lw(0.5)}${weg ? `;stroke-dasharray:${lw(3)} ${lw(2)}` : ''}"/>`; }
    teken(pg, s, M);
    teken(pg, trapSvg(st, bnr, lw) + hoogteSvg(st, bnr, lw), M);
    for (const q of mijn) for (const [h, a, e, c, g] of q.hl || []) { const [x, y] = P0(...(a < c ? [a, e] : [c, g])); T(pg, `${h}+`, x + 4, y + 2, { s: 5, c: kl.grijs }); }
    teken(pg, `<path d="${(L.furn || []).filter((q) => { const c = bb(q.poly); return c[0] > b[0] - 60 && c[2] < b[2] + 60 && c[1] > b[1] - 60 && c[3] < b[3] + 60 && omv.some((k) => pip((c[0] + c[2]) / 2, (c[1] + c[3]) / 2, k.poly)); }).map(kitPad).join('')}" style="fill:none;stroke:#8a96a0;stroke-width:${lw(0.5)};stroke-dasharray:${lw(3)} ${lw(2)}"/>`, M);
  });
  // elektrapunten met schakelletters en de gekozen opties
  { const s0 = P.schaal; P.schaal = 11; let g; try { g = overlayGroup(bnr, st, true); } finally { P.schaal = s0; } try { knip(pg, [rand(700)], () => drawSvgInto(pg, g, M, fonts)); } finally { g.remove(); } }
  offerteRuimtes({ pg, T, fonts, kl, R, P0, mijn, bez: L.items.filter((i) => i.bnr === bnr).concat(P.options.filter((o) => o.st === st && o.bnr === bnr && o.x != null)).map((i) => [i.x + (i.dx || 0) * 150, i.y + (i.dy || 0) * 150]).concat(trapLijst(st, bnr).flatMap((t) => t.tr.t.map((e) => e.c))), key: st });
  if (hek.length) { const q0 = hek.reduce((a, q) => (Math.hypot(q.bb[2] - q.bb[0], q.bb[3] - q.bb[1]) > Math.hypot(a.bb[2] - a.bb[0], a.bb[3] - a.bb[1]) ? q : a)), g = [(q0.bb[0] + q0.bb[2]) / 2, (q0.bb[1] + q0.bb[3]) / 2]; let n = null; for (const q of mijn) for (let i = 0; i < q.poly.length; i++) { const p = q.poly[i], e = q.poly[(i + 1) % q.poly.length], d = segDist(g[0], g[1], p[0], p[1], e[0], e[1]); if (!n || d[0] < n[0]) n = d; }
    const c = [(g[0] + n[1]) / 2, (g[1] + n[2]) / 2]; if (!L.spaces.some((q) => !q.gbo && pip(c[0], c[1], q.poly))) { const [x, y] = P0(...c); T(pg, 'balkon', x, y - 2, { b: 1, s: 7, midden: 1 }); } }
  if (vd) { const p = (d, z) => P0(vd.c[0] + vd.n[0] * d - vd.n[1] * z, vd.c[1] + vd.n[1] * d + vd.n[0] * z), l = [p(vd.th / 2 + 50, 0), p(vd.th / 2 + 190, 80), p(vd.th / 2 + 190, -80)], [x, y] = p(vd.th / 2 + 300, 0); pg.drawSvgPath(`M0 0L${l[1][0] - l[0][0]} ${l[0][1] - l[1][1]}L${l[2][0] - l[0][0]} ${l[0][1] - l[2][1]}Z`, { x: l[0][0], y: l[0][1], color: kl.inkt }); T(pg, bnr, x + vd.n[0] * 6, y - 2.8, { b: 1, s: 7.5, midden: 1 }); }
}
// namen, oppervlak en vrije binnenmaten, op een plek waar geen elektrapunt staat
function offerteRuimtes({ pg, T, fonts, kl, R, P0, mijn, bez, key }) {
  for (const q of mijn) { const w0 = q.bb[2] - q.bb[0], h0 = q.bb[3] - q.bb[1], klein = w0 < 1000 || h0 < 1000, naam = roomRename(key, q) || q.name;
    if (klein && /mk|meter/i.test(naam)) { const [x, y] = P0((q.bb[0] + q.bb[2]) / 2, (q.bb[1] + q.bb[3]) / 2); T(pg, naam, x, y - 2, { s: 4.6, midden: 1, c: kl.grijs }); continue; }
    let best = null; const br = naam.length * 62 + 60;
    for (let i = 1; i < 14; i++) for (let j = 1; j < 14; j++) { const x = q.bb[0] + w0 * i / 14, y = q.bb[1] + h0 * j / 14; if (!pip(x, y, q.poly) || mijn.some((z) => z !== q && polyArea(z.poly) < polyArea(q.poly) && pip(x, y, z.poly))) continue;
      let c = Math.hypot((x - (q.bb[0] + q.bb[2]) / 2) / w0, (y - (q.bb[1] + q.bb[3]) / 2) / h0) * 3; for (const [a, e] of bez) { const D = Math.hypot(Math.max(0, Math.abs(a - x) - br), Math.max(0, Math.abs(e - y) - 170)); if (D < 170) c += 6 * (1 - D / 170) + 3; }
      if (x - br < q.bb[0] || x + br > q.bb[2]) c += 5; if (!best || c < best.c) best = { c, x, y }; }
    if (!best) continue; const [bx, by] = P0(best.x, best.y);
    T(pg, naam, bx, by + 1.5, { b: 1, s: klein || w0 < 1500 ? 5.6 : 7, midden: 1 }); T(pg, (q.m2 || polyArea(q.poly) / 1e6).toFixed(1).replace('.', ',') + ' m²', bx, by - 6.5, { s: 5.8, midden: 1, c: kl.grijs });
    if (klein || w0 <= 1200) continue;
    for (const ver of [false, true]) { let k = null; // de rustigste doorsnede van wand tot wand
      for (let i = 1; i < 20; i++) { const t = ver ? q.bb[0] + w0 * i / 20 : q.bb[1] + h0 * i / 20, u = ver ? 0 : 1, o = 1 - u, X = []; for (let a = 0; a < q.poly.length; a++) { const p = q.poly[a], e = q.poly[(a + 1) % q.poly.length]; if ((p[u] > t) !== (e[u] > t)) X.push(p[o] + (e[o] - p[o]) * (t - p[u]) / (e[u] - p[u])); } X.sort((a, c) => a - c); if (X.length < 2) continue;
        const l = X[X.length - 1] - X[0]; let c = 0; for (const [a, e] of bez) { const d = Math.abs((ver ? a : e) - t), z = ver ? e : a; if (z > X[0] - 50 && z < X[X.length - 1] + 50 && d < 190) c += 1.6 - d / 190; }
        if (ver ? Math.abs(best.x - t) < br + 30 : Math.abs(best.y - t) < 260) c += 4; c += Math.abs(i / 20 - 0.5) * -0.8 + (l < (ver ? h0 : w0) * 0.98 ? 3 : 0); if (!k || c < k.c) k = { c, t, a: X[0], z: X[X.length - 1] }; }
      if (!k) continue; const p = ver ? P0(k.t, k.a) : P0(k.a, k.t), e = ver ? P0(k.t, k.z) : P0(k.z, k.t), t = String(Math.round(k.z - k.a)), c = R(0.45, 0.5, 0.53), mx = (p[0] + e[0]) / 2, my = (p[1] + e[1]) / 2, W = fonts.b.widthOfTextAtSize(t, 6.2), vlak = R(0.984, 0.973, 0.945);
      pg.drawLine({ start: { x: p[0], y: p[1] }, end: { x: e[0], y: e[1] }, thickness: 0.35, color: c }); for (const z of [p, e]) pg.drawLine({ start: { x: z[0] - 2, y: z[1] - 2 }, end: { x: z[0] + 2, y: z[1] + 2 }, thickness: 0.7, color: c });
      if (ver) { pg.drawRectangle({ x: mx - 4, y: my - W / 2 - 2, width: 8, height: W + 4, color: vlak }); pg.drawText(t, { x: mx + 2.2, y: my - W / 2, size: 6.2, font: fonts.b, color: kl.inkt, rotate: PDFLib.degrees(90) }); } else { pg.drawRectangle({ x: mx - W / 2 - 2, y: my - 3.6, width: W + 4, height: 7.4, color: vlak }); T(pg, t, mx, my - 2.2, { b: 1, s: 6.2, midden: 1 }); } } }
}
// regels van de optiestaat: code, omschrijving, aantal, bedrag en de ruimtes waar de optie zit
function offerteStaat(bnr) { const c = calc(bnr), lg = lagenVan(bnr), kr = (o) => { const S = lg.length > 1 && G.storeys.find((s) => s.key === o.st); return o.room + (S ? ` (${laagKort(S.name).replace('begane grond', 'bg')})` : ''); }; return { total: c.total, rij: c.lines.map((l) => ({ ...l, ruimte: [...new Set(P.options.filter((o) => o.bnr === bnr && o.room && (l.code ? optCode(o) === l.code : optDesc(o) === l.desc)).map(kr))].join(', ') })) }; }
function offerteKolom({ pg, T, breek, teken, kl, blauw, oranje, bnr, vks, mNaam, BH, kx, bedragen, alle }) {
  const lg = [...new Set(vks.filter((q) => !q.bijgebouw).map((q) => q.S))], S = lg[0] || vks[0].S, mijn = alle.flatMap((q) => q.mijn), items = [...new Set(alle.map((q) => q.S.key))].flatMap((k) => G.by[k].items), kortL = (n) => laagKort(n).replace('begane grond', lg.length > 1 ? 'bg' : 'begane grond');
  const kol = OFKOL, m = OFM, x1 = kx + 12, x2 = kx + kol - 12; let y = BH - m; pg.drawRectangle({ x: kx, y: m, width: kol, height: BH - 2 * m, borderColor: blauw, borderWidth: 1 });
  pg.drawRectangle({ x: kx, y: y - 62, width: kol, height: 62, color: blauw }); pg.drawRectangle({ x: kx, y: y - 65, width: kol, height: 3, color: oranje });
  T(pg, 'B', x1, y - 34, { b: 1, s: 25, c: kl.wit }); pg.drawLine({ start: { x: x1 + 22, y: y - 31 }, end: { x: x1 + 30, y: y - 20 }, thickness: 3, color: oranje }); T(pg, 'IM', x1 + 34, y - 34, { b: 1, s: 25, c: kl.wit }); T(pg, 'MENHEERSE', x1 + 0.5, y - 46, { b: 1, s: 7.2, c: kl.wit });
  const st = offerteStaat(bnr); T(pg, 'Kopersoffertetekening', x2, y - 27, { b: 1, s: 14, c: kl.wit, rechts: 1 }); T(pg, st.rij.length ? 'met gekozen opties' : '0-tekening', x2, y - 41, { s: 8, c: kl.wit, rechts: 1 }); y -= 82;
  const vel = (l, w, x, yy, z) => { T(pg, l, x, yy, { s: 6.2, c: kl.grijs }); T(pg, w, x, yy - (z ? 17 : 10.5), { b: 1, s: z || 9 }); }, wt = (mijn.find((q) => q.wt) || {}).wt, huis = G.huis && G.huis[bnr], proj = breek(P.project || '-', 128, 9, true)[0];
  vel('Bouwnummer', bnr, x1, y, 18); vel(wt ? 'Woningtype' : 'Huisnummer', wt || huis || '-', x1 + 92, y); vel('Verdieping', breek(lg.length > 1 ? `${kortL(S.name)} t/m ${kortL(lg[lg.length - 1].name)}` : laagKort(S.name), 66, 9, true)[0], x1 + 160, y); vel('Schaal', `1:${OFSCHAAL} op ${mNaam}`, x1 + 228, y); y -= 30; vel('Project', proj, x1 + 92, y + 4); vel('Datum', new Date().toLocaleDateString('nl-NL'), x1 + 228, y + 4); y -= 16;
  const kop = (t) => { pg.drawLine({ start: { x: kx, y }, end: { x: kx + kol, y }, thickness: 0.6, color: kl.lijn }); y -= 13; T(pg, t, x1, y, { b: 1, s: 8.6, c: blauw }); y -= 6; };
  kop('Renvooi elektra'); { const c = {}; for (const i of items) if (i.bnr === bnr && i.kind !== 'ignore') { const q = c[i.kind] = c[i.kind] || { n: 0, h: new Set(), p: 0 }; q.n++; if (/connection|leiding|not wired|wired/i.test(i.name || '')) q.p++; if (!i.ceil && i.h != null) q.h.add(Math.round(i.h / 10) * 10); }
    const rij = Object.entries(c).sort((a, b) => b[1].n - a[1].n), half = Math.ceil(rij.length / 2);
    rij.forEach(([k, q], i) => { const cx = i < half ? x1 : x1 + (kol - 24) / 2 + 4, cy = y - 12 - (i % half) * 21; teken(pg, `<use href="#s-${k}" style="color:#1f8a3f;stroke:#1f8a3f;fill:none"/>`, [0.55, 0, 0, -0.55, cx + 9, cy - 1]);
      const n = breek(`${q.n}× ${(k === 'th' && q.p > q.n / 2 ? 'Bedrade leiding (th)' : String(NAMES[k] || k).replace(/ \(.*\)/, ''))}`, 112, 6.4).slice(0, 2), h = [...q.h].sort((a, b) => a - b); n.forEach((t, j) => T(pg, t, cx + 25, cy + 3 - j * 7, { s: 6.4 })); if (h.length) T(pg, '+ ' + (h.length > 3 ? h[0] + ' t/m ' + h[h.length - 1] : h.join(', ')), cx + 25, cy + 3 - n.length * 7, { s: 5.4, c: kl.grijs }); }); y -= half * 21 + 8; }
  const xa = bedragen ? x2 - 46 : x2, xr = x1 + (bedragen ? 172 : 190), wd = xr - x1 - 48, wr = xa - xr - 16, onder = m + 150;
  kop('Gekozen opties' + (vks.length < alle.length ? ' (hele woning)' : '')); for (const [t, x, r] of [['Optie', x1], ['Omschrijving', x1 + 44], ['Ruimte', xr], ['Aantal', xa, 1], ...(bedragen ? [['Bedrag', x2, 1]] : [])]) T(pg, t, x, y - 7, { b: 1, s: 6.6, rechts: r }); y -= 11;
  if (!st.rij.length) T(pg, 'Geen opties vastgelegd.', x1, y - 10, { s: 6.4, c: kl.grijs });
  else { const h0 = y - onder - (bedragen ? 14 : 4); let z = 6.4, r1; for (;;) { r1 = st.rij.map((q) => { const d = breek(q.desc, wd, z), k = q.ruimte ? breek(q.ruimte, wr, z - 0.6) : []; return { q, d, k, h: Math.max(d.length, k.length, 1) * (z + 0.9) + 3 }; }); if (r1.reduce((a, q) => a + q.h, 0) <= h0 || z <= 4.2) break; z -= 0.2; } y -= 2;
    for (const { q, d, k, h } of r1) { T(pg, q.code || '', x1, y - z, { b: 1, s: z, c: kl.roze }); d.forEach((t, i) => T(pg, t, x1 + 44, y - z - i * (z + 0.9), { s: z })); k.forEach((t, i) => T(pg, t, xr, y - z - i * (z + 0.9), { s: z - 0.6, c: kl.grijs })); T(pg, String(q.n), xa, y - z, { s: z, rechts: 1 }); if (bedragen) T(pg, q.p ? eur(q.n * q.p) : 'n.t.b.', x2, y - z, { s: z, rechts: 1 }); y -= h; pg.drawLine({ start: { x: x1, y: y + 1 }, end: { x: x2, y: y + 1 }, thickness: 0.3, color: kl.lijn }); }
    if (bedragen) { T(pg, 'Totaal' + (st.rij.some((q) => !q.p) ? ' (exclusief n.t.b.)' : ''), x1, y - 8, { b: 1, s: 6.6 }); T(pg, eur(st.total), x2, y - 8, { b: 1, s: 6.6, rechts: 1 }); } }
  y = onder - 3; kop('Hoort bij'); y -= 9; ['Meterkastlijst d.d.', 'Keukentekening d.d.', 'Sanitairtekening d.d.', 'Tegelwerk d.d.'].forEach((t, i) => { const X = i % 2 ? x1 + 150 : x1, Y = y - Math.floor(i / 2) * 15; T(pg, t, X, Y, { s: 6.8 }); pg.drawLine({ start: { x: X + 72, y: Y - 1.5 }, end: { x: X + 138, y: Y - 1.5 }, thickness: 0.4, color: kl.grijs }); }); y -= 24;
  kop('Voor akkoord'); y -= 9; ['Koper', 'Datum'].forEach((t, i) => T(pg, t, x1 + i * 200, y, { s: 6.8 })); y -= 34; pg.drawLine({ start: { x: x1, y }, end: { x: x1 + 180, y }, thickness: 0.4, color: kl.grijs }); pg.drawLine({ start: { x: x1 + 200, y }, end: { x: x2, y }, thickness: 0.4, color: kl.grijs }); y -= 11;
  breek('Maten in mm, vrije binnenmaten uit het model. Hoogtes vanaf de vloer. Keukenopstelling is indicatief; zie de keukentekening. Groen = bestaand, magenta = kopersoptie, rood gestreept = vervalt.', kol - 24, 6).forEach((t, i) => T(pg, t, x1, y - i * 7.4, { s: 6, c: kl.grijs }));
}
/* ---------- startcontrole (groene vlag) ----------
   Is alles er om met de woningen te beginnen? Per punt: goed, let (aandacht) of fout (eerst herstellen), met wie het oplost. Een woning is groen als er
   niets op te merken is; het project is pas groen als ook alle vrijgaven zijn afgevinkt (P.start: wie en wanneer). De app houdt niets tegen. */
const STARTPUNT = [['ids', 'De modellen voldoen aan de IDS'], ['modellen', 'De modellen zijn vrijgegeven voor kopersbegeleiding'], ['stukken', 'De contracttekeningen en de optielijst zijn vrijgegeven']];
const STARTKLEUR = { goed: ['Groen', 'je kunt starten'], let: ['Oranje', 'je kunt starten, met aandachtspunten'], fout: ['Rood', 'eerst herstellen'] };
const ergste = (l) => (l.some((q) => q.s === 'fout') ? 'fout' : l.some((q) => q.s === 'let') ? 'let' : 'goed');
function meerv(n, een, meer) { return `${n} ${n === 1 ? een : meer}`; }
function startWoning(bnr) {
  const R = [], L = [], uit = [], P1 = (s, t, wie) => uit.push({ s, t, wie }); for (const s of G.storeys) { const B = G.by[s.key]; for (const q of B.spaces) if (q.bnr === bnr && !q.gbo) R.push([s, q]); for (const i of B.items) if (i.bnr === bnr) L.push([s, i]); }
  const heeft = (re) => R.some(([, q]) => re.test(q.name)), woon = /woon|living|leefruimte|zitkamer|studio/i;
  for (const s of G.storeys) if (R.filter(([t, q]) => t === s && /woonkamer|living/i.test(q.name)).length > 1) { P1('fout', `Twee woonkamers op ${s.name}: twee woningen met hetzelfde bouwnummer?`, 'Modelleur bouwkundig'); break; }
  if (!heeft(woon)) P1('fout', 'Geen woonkamer in het model', 'Modelleur bouwkundig, of zelf: Ruimtes aanwijzen'); if (!heeft(/keuken|kitchen|studio/i)) P1('fout', 'Geen keuken in het model', 'Modelleur bouwkundig, of zelf: Ruimtes aanwijzen');
  if (!heeft(/bad|douche|sanitair/i)) P1('fout', 'Geen badkamer in het model', 'Modelleur bouwkundig, of zelf: Ruimtes aanwijzen'); if (!heeft(/toilet|\bw\.?c\b/i)) P1('let', 'Geen toilet in het model', 'Modelleur bouwkundig');
  const los = G.storeys.flatMap((s) => woningKern(s.key, bnr).los.map((q) => `${q.nr || ''} ${q.name}`.trim())); if (los.length) P1('let', `Ligt los van de woning: ${los.join(', ')}`, 'Modelleur bouwkundig');
  const cf = (G.conflicts || []).filter((c) => c.prop !== c.gbo && (c.gbo === bnr || c.prop === bnr)); if (cf.length) P1('let', `Verkeerd bouwnummer in het model, door de app verbeterd: ${[...new Set(cf.map((c) => `${c.nr || ''} ${c.room} (${c.prop} → ${c.gbo})`.trim()))].join(', ')}`, 'Modelleur bouwkundig');
  if (G.storeys.some((s) => G.by[s.key].items.some((i) => !i.mv))) { const n = (f) => L.filter(([, i]) => f(i)).length;
    for (const [f, t] of [[(i) => i.wcd, 'wcd\'s'], [(i) => i.sw, 'schakelaars'], [(i) => i.lp, 'lichtpunten']]) if (!n(f)) P1('fout', `Geen ${t} in deze woning`, 'Installateur elektra');
    if (!n((i) => i.kind === 'rm')) P1('let', 'Geen rookmelder in deze woning', 'Installateur elektra'); if (!n((i) => /^(perilex|kook3f)/.test(i.kind))) P1('let', 'Geen kookaansluiting herkend', 'Installateur elektra');
    let dub = 0; L.forEach(([s, i], k) => { if (L.some(([t, j], m) => m < k && t === s && j.kind === i.kind && Math.hypot(i.x - j.x, i.y - j.y) < 10 && Math.abs(i.h - j.h) < 10)) dub++; }); if (dub) P1('let', `${meerv(dub, 'elektrapunt ligt', 'elektrapunten liggen')} dubbel op dezelfde plek`, 'Installateur elektra'); }
  const ul = Object.values(P.underlays || {}).filter((c) => c.linked); if (ul.length && !ul.some((c) => c.pb && c.pb[bnr])) P1('let', 'Geen verkooptekening gekoppeld', 'Kopersbegeleider');
  return { bnr, s: ergste(uit), l: uit };
}
function startControle() {
  const uit = [], P1 = (s, n, t, wie) => uit.push({ s, n, t, wie: wie || '' }), mt = M.filter((m) => m.data), e = mt.filter((m) => m.data.items.some((i) => !i.mv)), won = G.bnrs.filter((b) => G.storeys.reduce((a, s) => a + G.by[s.key].spaces.filter((q) => q.bnr === b && !q.gbo).length, 0) > 2 || (P.options || []).some((o) => o.bnr === b));
  const bk = mt.some((m) => m.data.walls.length && (m.data.spaces.length || (m.data.doors || []).length)); P1(bk ? 'goed' : 'fout', 'Bouwkundig model', bk ? 'Geladen' : 'Nog niet geladen', 'Kopersbegeleider');
  P1(e.length ? 'goed' : 'fout', 'Elektramodel', e.length ? 'Geladen' : 'Nog niet geladen', 'Kopersbegeleider');
  if (bk && e.length) { let n = 0, bui = 0; const w = G.storeys.flatMap((s) => G.by[s.key].walls.filter((q) => q.t === 'w').map((q) => q.bb)), b = w.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])], [Infinity, Infinity, -Infinity, -Infinity]);
    for (const m of e) for (const i of m.data.items) { if (i.mv) continue; n++; if (i.x < b[0] - 3000 || i.x > b[2] + 3000 || -i.y < b[1] - 3000 || -i.y > b[3] + 3000) bui++; }
    P1(bui > n * 0.1 ? 'fout' : 'goed', 'Nulpunt', bui > n * 0.1 ? `${bui} van ${n} elektrapunten liggen buiten het gebouw: de modellen hebben niet hetzelfde nulpunt` : 'De elektrapunten liggen in het gebouw', 'Modelleurs'); }
  const onb = new Map(); for (const m of mt) for (const [k, n] of m.data.onb || []) onb.set(k, (onb.get(k) || 0) + n); if (e.length) { const t = [...onb].sort((a, b) => b[1] - a[1]), n = t.reduce((a, q) => a + q[1], 0); P1(n ? 'let' : 'goed', 'Herkenning elektra', n ? `${meerv(n, 'element', 'elementen')} niet herkend: ${t.slice(0, 5).map(([k, c]) => `${k} (${c})`).join(', ')}${t.length > 5 ? ` en ${t.length - 5} andere namen` : ''}` : 'Alle punten herkend', 'Installateur elektra'); }
  const nog = G.bnrs.length ? woningenZonder() : 0; P1(!won.length ? 'fout' : nog ? 'let' : 'goed', 'Bouwnummers', !won.length ? 'Geen woningen met een bouwnummer' : nog ? `${meerv(won.length, 'woning', 'woningen')}; ${meerv(nog, 'woonkamer heeft', 'woonkamers hebben')} nog geen bouwnummer` : `${meerv(won.length, 'woning', 'woningen')}`, 'Modelleur bouwkundig, of zelf');
  const zp = P.lijst ? CAT.filter((c) => c.role !== 'groep' && !c.price).length : 0; P1(!P.lijst ? 'let' : zp ? 'let' : 'goed', 'Optielijst', !P.lijst ? 'Nog niet geladen: er zijn geen optienummers en prijzen' : zp ? `Geladen; ${meerv(zp, 'optie', 'opties')} zonder prijs` : 'Geladen, met prijzen', 'Kopersbegeleider');
  const ul = Object.values(P.underlays || {}); P1(ul.some((c) => c.linked) ? 'goed' : 'let', 'Verkooptekeningen', ul.some((c) => c.linked) ? 'Gekoppeld aan de bouwnummers' : ul.length ? 'Geladen, maar niet aan bouwnummers gekoppeld' : 'Nog niet geladen', 'Kopersbegeleider');
  const sl = [['ruw', 'ruwbouw'], ['afbouw', 'afbouw']].filter(([k]) => !sluitDate(k)).map((q) => q[1]); P1(sl.length ? 'let' : 'goed', 'Sluitingsdatums', sl.length ? `Nog niet ingevuld: ${sl.join(' en ')}` : 'Ingevuld', 'Kopersbegeleider');
  for (const [k, t] of STARTPUNT) { const v = (P.start || {})[k]; uit.push({ s: v ? 'goed' : 'let', n: t, t: v ? `Afgevinkt${v.wie ? ' door ' + v.wie : ''} op ${v.op}` : 'Nog niet afgevinkt', wie: 'Kopersbegeleider', k }); }
  const W = won.map(startWoning), rood = W.filter((w) => w.s === 'fout').length; return { l: uit, W, s: ergste(uit) === 'fout' ? 'fout' : ergste(uit) === 'let' || W.some((w) => w.s !== 'goed') ? 'let' : 'goed', rood };
}
const vlag = (s) => `<span class="vlag ${s}" title="${STARTKLEUR[s][0]}: ${STARTKLEUR[s][1]}"><svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true"><path d="M2.5 1v12" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M2.5 1.6h9l-2.4 3 2.4 3h-9z" fill="currentColor"/></svg>${STARTKLEUR[s][0]}</span>`;
// vlag van de gekozen woning en van het project in het zijpaneel
function renderStart() {
  const p = $('#start'), h = $('#startw'); if (!p || !h) return; if (!M.some((m) => m.data)) { p.innerHTML = '<p class="muted">Laad eerst de modellen.</p>'; h.innerHTML = ''; return; }
  const c = startControle(), t = (s) => c.W.filter((w) => w.s === s).length; p.innerHTML = `<p>${vlag(c.s)} ${STARTKLEUR[c.s][1]}</p><p class="muted">Woningen: ${t('goed')} groen, ${t('let')} oranje, ${t('fout')} rood.</p><div class="acts"><button type="button" class="primary" data-start="1">Startcontrole openen</button></div>`;
  const w = UI.bnr && c.W.find((q) => q.bnr === UI.bnr); h.innerHTML = w ? `<p class="startw">${vlag(w.s)} ${w.l.length ? esc(w.l.slice().sort((a, b) => (a.s === 'fout' ? 0 : 1) - (b.s === 'fout' ? 0 : 1))[0].t) + (w.l.length > 1 ? ` (+${w.l.length - 1})` : '') : 'Deze woning is compleet'} <button class="lnk" data-start="1">Startcontrole</button></p>` : '';
}
async function startDialoog() {
  const rij = (q) => `<tr><td>${vlag(q.s)}</td><td>${q.k ? `<label class="ck"><input type="checkbox" data-startk="${q.k}" ${q.s === 'goed' ? 'checked' : ''}> ${esc(q.n)}</label>` : esc(q.n)}</td><td>${esc(q.t)}</td><td>${q.s === 'goed' ? '' : esc(q.wie)}</td></tr>`;
  const html = () => { const c = startControle(), g = c.W.filter((w) => w.s === 'goed'), n = c.W.filter((w) => w.s !== 'goed').sort((a, b) => (a.s === 'fout' ? 0 : 1) - (b.s === 'fout' ? 0 : 1) || a.bnr.localeCompare(b.bnr, 'nl', { numeric: true }));
    return `<p>${vlag(c.s)} <b>Project</b>: ${STARTKLEUR[c.s][1]}${c.rood ? `. ${meerv(c.rood, 'woning is', 'woningen zijn')} rood` : ''}</p><label>Naam bij het afvinken <input type="text" id="startwie" value="${esc(UI.startwie || '')}" placeholder="Je naam"></label>
    <div class="nrt"><table><tr><th></th><th>Project</th><th>Bevinding</th><th>Oplossen door</th></tr>${c.l.map(rij).join('')}</table></div>
    <div class="nrt"><table><tr><th></th><th>Woning</th><th>Bevinding</th><th>Oplossen door</th></tr>${n.map((w) => w.l.map((q, i) => `<tr><td>${i ? '' : vlag(w.s)}</td><td>${i ? '' : `<b>${esc(w.bnr)}</b>`}</td><td>${esc(q.t)}</td><td>${esc(q.wie)}</td></tr>`).join('')).join('')}${g.length ? `<tr><td>${vlag('goed')}</td><td colspan="3">${esc(g.map((w) => w.bnr).join(', '))}</td></tr>` : ''}</table></div>
    <p class="muted">De vlag zegt alleen iets over wat hier staat. Of elementen goed zijn opgebouwd, toets je met de IDS; of het contract klopt, blijft mensenwerk. Bij rood kun je doorwerken, maar de app waarschuwt bij het exporteren.</p>`; };
  const r = dialog('Startcontrole', html(), [{ label: 'Sluiten', cls: 'primary' }, { label: 'Lijst opslaan (CSV)' }]); $('#dlg').firstElementChild.classList.add('breed');
  $('#dlgB').onchange = (e) => { const t = e.target; if (t.id === 'startwie') { UI.startwie = t.value.trim(); return; } const k = t.dataset.startk; if (!k) return; UI.startwie = $('#startwie').value.trim(); P.start = P.start || {}; if (t.checked) P.start[k] = { wie: UI.startwie, op: new Date().toLocaleDateString('nl-NL') }; else delete P.start[k]; persist(); $('#dlgB').innerHTML = html(); };
  const i = (await r).i; renderStart(); if (i === 1) { const c = startControle(), kl = (s) => STARTKLEUR[s][0]; csvUit('_startcontrole.csv', [['Onderdeel', 'Vlag', 'Bevinding', 'Oplossen door'], ...c.l.map((q) => [q.n, kl(q.s), q.t, q.s === 'goed' ? '' : q.wie]), ...c.W.flatMap((w) => (w.l.length ? w.l.map((q) => [`Woning ${w.bnr}`, kl(q.s), q.t, q.wie]) : [[`Woning ${w.bnr}`, kl('goed'), 'Compleet', '']]))]); }
}
// waarschuwing bij een export: welke woningen zijn rood
function startWaarschuwing(bnrs) { const l = bnrs.map((b) => startWoning(b)).filter((w) => w.s === 'fout'); return l.length ? `<p class="has">${vlag('fout')} ${l.length > 6 ? `${l.length} woningen zijn` : `${esc(l.map((w) => w.bnr).join(', '))} ${l.length === 1 ? 'is' : 'zijn'}`} rood in de startcontrole: ${esc(l.length === 1 ? l[0].l.filter((q) => q.s === 'fout').map((q) => q.t).join('; ') : 'eerst herstellen')}. De tekening kan onvolledig zijn.</p>` : ''; }
const startOpt = () => startWaarschuwing(G.bnrs.filter((b) => b === UI.bnr || P.options.some((o) => o.bnr === b)));
async function exportOfferte() {
  if (!window.PDFLib) { toast('De PDF-bibliotheek is niet geladen.'); return; }
  const bnrs = G.bnrs.filter((b) => lagenVan(b).length), met = bnrs.filter((b) => P.options.some((o) => o.bnr === b)); if (!bnrs.length) { toast('Er is nog geen woning met kamers. Geef de woning eerst een bouwnummer bij Ruimtes aanwijzen.'); return; }
  const w0 = bnrs.includes(UI.bnr) ? UI.bnr : met[0] || bnrs[0], no = (b) => P.options.filter((o) => o.bnr === b).length;
  const body = `<p class="muted" style="margin-top:0">De woning uit het model op een eigen blad, met ruimtes, maten, elektrapunten, renvooi, optiestaat en akkoordvak. Altijd schaal 1:${OFSCHAAL}: op A3 als het past, anders op A2 of A1. Een verkooptekening is niet nodig. Print op 100%.</p>
  <div class="ifcx"><label class="ck"><input type="radio" name="ofm" value="w" checked> Eén woning</label><select id="ofW">${bnrs.map((b) => `<option value="${esc(b)}" ${b === w0 ? 'selected' : ''}>Bouwnummer ${esc(b)}${no(b) ? ` (${no(b)} ${no(b) === 1 ? 'optie' : 'opties'})` : ''}</option>`).join('')}</select>
  <label class="ck"><input type="radio" name="ofm" value="a" ${met.length ? '' : 'disabled'}> Alle woningen met opties</label><span class="muted">${met.length ? `${met.length} ${met.length === 1 ? 'woning' : 'woningen'}, elk een eigen PDF${met.length > 1 ? ' in een zip' : ''}` : 'nog geen opties vastgelegd'}</span></div>
  <label class="ck"><input type="checkbox" id="ofB"> Bedragen tonen in de optiestaat</label>${startOpt()}`;
  const r = dialog('Kopersoffertetekening als PDF', body, [{ label: 'Exporteren', cls: 'primary' }, { label: 'Annuleren' }]); let mode = 'w', wv = w0, bedragen = false;
  $('#dlgB').onchange = (e) => { const t = e.target; if (t.id === 'ofW') { wv = t.value; mode = 'w'; $('#dlgB').querySelector('input[name=ofm][value=w]').checked = true; } if (t.name === 'ofm') mode = t.value; if (t.id === 'ofB') bedragen = t.checked; };
  if ((await r).i !== 0) return; const lijst = mode === 'a' ? met : [wv], files = [], info = [];
  try { for (const [i, b] of lijst.entries()) { prog(`Kopersoffertetekening bouwnummer ${b}`, Math.round(100 * i / lijst.length)); await new Promise((q) => setTimeout(q)); const q = await offertePdf(b, { bedragen }); info.push(...q.info); files.push({ name: `${fname('')}_kopersoffertetekening_bnr_${String(b).replace(/[^\w.-]+/g, '_')}.pdf`, data: q.data }); } }
  catch (err) { console.error(err); progDone(); toast('PDF maken lukte niet: ' + (err && err.message || err)); return; }
  progDone(); window.__lastPdf = files; if (files.length === 1) await download(files[0].name, files[0].data); else await download(`${fname('')}_kopersoffertetekeningen_PDF.zip`, await makeZip(files));
  const los = [...new Set(lijst.flatMap((b) => G.storeys.flatMap((s) => woningKern(s.key, b).los.map((q) => `${q.nr || ''} ${q.name}`.trim()))))], zw = [...new Set(info.filter((q) => !q.woon).map((q) => q.bnr))];
  if (los.length || zw.length) await dialog('Controleer het model', `${zw.length ? `<p>Zonder woonkamer in het model: <b>${esc(zw.join(', '))}</b>. Wijs de ruimte aan bij Ruimtes aanwijzen, of laat de modelleur haar toevoegen.</p>` : ''}${los.length ? `<p>Deze ruimtes liggen los van hun woning en staan niet op de tekening. Waarschijnlijk hebben ze het nummer van een andere woning: <b>${esc(los.join(', '))}</b>.</p>` : ''}`, [{ label: 'OK', cls: 'primary' }]);
  const groot = info.filter((q) => q.maat !== 'A3'), nr = (l) => [...new Set(l.map((q) => q.bnr))].join(', '), niet = info.filter((q) => !q.past); if (groot.length || niet.length) toast(niet.length ? `Past op 1:${OFSCHAAL} niet op A1: ${nr(niet)}. De randen vallen buiten het blad.` : `Niet op A3 maar op ${[...new Set(groot.map((q) => q.maat))].join(' en ')}: ${nr(groot)}.`);
}

/* ---------- export ---------- */
// opslaan met een Opslaan als-venster (verkenner) waar de browser dat toestaat
async function saveAsPicker(filename, data) {
  if (typeof window.showSaveFilePicker !== 'function') return 'na';
  const ext = (filename.match(/\.[^.]+$/) || ['.bin'])[0]; const mime = { '.json': 'application/json', '.csv': 'text/csv', '.svg': 'image/svg+xml', '.zip': 'application/zip', '.pdf': 'application/pdf' }[ext] || 'application/octet-stream';
  try {
    const h = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description: ext === '.json' ? 'Kopersopties-project' : ext.slice(1).toUpperCase() + '-bestand', accept: { [mime]: [ext] } }] });
    const w = await h.createWritable(); await w.write(data instanceof Uint8Array ? data : new Blob([data])); await w.close(); toast('Opgeslagen: ' + h.name); return 'ok';
  } catch (err) { if (err && err.name === 'AbortError') return 'cancel'; return 'na'; }
}
async function download(filename, data) {
  { const r = await saveAsPicker(filename, data); if (r === 'ok') return true; if (r === 'cancel') { toast('Opslaan geannuleerd'); return false; } }
  try {
    const ns = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (ns) { await ns.save({ filename, data }); toast('Bestand aangeboden: ' + filename); return; }
  } catch (err) { if (err && err.code === 'declined') return; }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; document.body.append(a); a.click(); a.remove(); }
  catch { toast('Downloaden lukt hier niet.'); }
}
const fname = (s) => (P.project || 'project').replace(/[^\w.-]+/g, '_') + s;
$('#ex-csv').onclick = () => {
  const rows = [['Project', 'Bouwnummer', 'Huisnummer', 'Optie', 'Omschrijving', 'Aantal', 'Prijs', 'Bedrag', 'Toelichting']];
  const list = UI.bnr ? [UI.bnr] : G.bnrs;
  const sets = [];
  for (const b of list) { const c = calc(b); for (const l of c.lines) rows.push([P.project, b, G.huis[b] || '', l.code, l.desc, l.n, l.p == null ? 'n.t.b.' : l.p.toFixed(2).replace('.', ','), l.p == null ? '' : (l.n * l.p).toFixed(2).replace('.', ','), l.note]); for (const st of c.sets) sets.push([b, st]); }
  if (sets.length) {
    rows.push([], ['Samengestelde opties'], ['Project', 'Bouwnummer', 'Huisnummer', 'Optie', 'Omschrijving', 'Niveau', 'Prijs', 'Subtotaal', 'Ruimte']);
    for (const [b, st] of sets) { st.parts.forEach((q, i) => { const p = optPrice(q); rows.push([P.project, b, G.huis[b] || '', optTag(q), (i ? '  ↳ ' : '') + optDesc(q), i ? 'kind' : 'moeder', p == null ? 'n.t.b.' : p.toFixed(2).replace('.', ','), i ? '' : st.sum.toFixed(2).replace('.', ','), q.room || '']); }); }
  }
  const csv = '﻿' + rows.map((r) => r.map((v) => /[;"\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(';')).join('\r\n');
  download(fname(UI.bnr ? '_bnr' + UI.bnr + '_optielijst.csv' : '_optielijst.csv'), csv);
};
/* ---------- project: nieuw, openen, opslaan ---------- */
function dialog(title, bodyHtml, buttons) {
  return new Promise((res) => {
    const d = $('#dlg'); $('#dlgT').textContent = title; $('#dlgB').onchange = $('#dlgB').onclick = null; d.firstElementChild.classList.remove('breed'); $('#dlgB').innerHTML = bodyHtml;
    $('#dlgA').innerHTML = buttons.map((b, i) => `<button type="button" data-dv="${i}" class="${b.cls || ''}">${esc(b.label)}</button>`).join('');
    d.hidden = false; const inp = d.querySelector('input'); (inp || d.querySelector('.primary') || d.querySelector('button')).focus();
    const done = (v) => { d.hidden = true; d.onclick = null; d.onkeydown = null; res(v); };
    d.onclick = (e) => { const b = e.target.closest('[data-dv]'); if (b) done({ i: +b.dataset.dv, v: inp ? inp.value : null }); else if (e.target === d) done({ i: -1 }); };
    d.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done({ i: -1 }); } if (e.key === 'Enter' && inp) { e.preventDefault(); done({ i: 0, v: inp.value }); } };
  });
}
function closeMenus() { for (const d of document.querySelectorAll('details.pmenu[open], details.xmenu[open]')) d.open = false; }
async function saveProject() {
  closeMenus();
  if (!P.project) {
    const r = await dialog('Project opslaan', `<label>Projectnaam<input id="dlgIn" type="text" maxlength="80" placeholder="bijv. Projectnaam blok A"></label>`, [{ label: 'Opslaan', cls: 'primary' }, { label: 'Annuleren' }]);
    if (r.i !== 0) return; P.project = (r.v || '').trim() || 'project'; persist(); renderSettings();
  }
  P.ifcs = M.filter((m) => m.data).map((m) => m.name); P.opgeslagen = today(); persist();
  if (await download(fname('.kopersopties.json'), JSON.stringify({ format: 'kopersopties-elektra', versie: 1, ...P, ...(LIBS.length ? { bibliotheek: LIBS } : {}) }, null, 1)) !== false) DIRTY = false;
}
$('#ex-json').onclick = saveProject;
$('#newProj').onclick = async () => {
  closeMenus();
  const n = P.options.length;
  const r = await dialog('Nieuw project', `<p>Alle vastgelegde opties${n ? ` (${n})` : ''}, de optielijst, onderleggers en de geladen modellen worden gewist.</p>${n ? '<p class="muted">Wil je het huidige project eerst opslaan?</p>' : ''}`,
    n ? [{ label: 'Opslaan en nieuw', cls: 'primary' }, { label: 'Nieuw zonder opslaan' }, { label: 'Annuleren' }] : [{ label: 'Nieuw project', cls: 'primary' }, { label: 'Annuleren' }]);
  if (r.i < 0 || (n && r.i === 2) || (!n && r.i === 1)) return;
  if (n && r.i === 0) await saveProject();
  P = { project: '', sluit: '', groepen: '', dubbel: P.dubbel || 'wcd-2', schaal: P.schaal || 12, lijst: null, options: [], underlays: {}, wandMat: P.wandMat, mat: P.mat ?? true, maat: P.maat };
  M.length = 0; LIBS = []; renderLibs(); for (const k of Object.keys(UL)) delete UL[k]; UI.bnr = ''; UI.sel = null; UI.storey = null; UI.vb = null; UI.undo = []; stopKids(); if (UI.mode) endMode();
  await clearCache(); buildCat(); persist(); rebuild(); renderModels(); renderSettings(); renderUL(); renderCache(); setTab('project');
  toast('Nieuw project gestart. Laad de IFC-modellen en de optielijst.');
};
$('#im-json').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  closeMenus();
  try {
    const d = JSON.parse(await f.text()); if (!Array.isArray(d.options)) throw 0;
    if (P.options.length) { const r = await dialog('Project openen', `<p>Het huidige project (${P.options.length} opties) wordt vervangen door <b>${esc(d.project || f.name)}</b>.</p>`, [{ label: 'Openen', cls: 'primary' }, { label: 'Annuleren' }]); if (r.i !== 0) return; }
    pushUndo(); P = { ...d, underlays: d.underlays || {} }; delete P.format; delete P.versie; LIBS = Array.isArray(d.bibliotheek) ? d.bibliotheek.filter((l) => l && l.geo && Array.isArray(l.items)) : []; delete P.bibliotheek; renderLibs(); P.options = P.options || []; if (P.mat === undefined) P.mat = true;
    buildCat(); persist(); rebuild(); renderModels(); renderSettings(); renderUL();
    const need = (d.ifcs || []).filter((n) => !M.some((m) => m.name === n));
    const needU = Object.keys(P.underlays).filter((n) => !UL[n]);
    toast(`${d.project || 'Project'} geopend: ${d.options.length} opties${need.length ? '. Laad nu de IFC-modellen: ' + need.join(', ') : ''}${needU.length ? '. Onderleggers (ligging wordt hersteld): ' + needU.join(', ') : ''}`);
  }
  catch { toast('Dit is geen geldig projectbestand.'); }
});
$('#ex-ifc').onclick = () => exportIfc();
$('#ex-pdf').onclick = () => exportPdf(); $('#ex-off').onclick = () => exportOfferte();
$('#ex-wup').onclick = () => exportUitslagen(); $('#ex-keu').onclick = () => exportKeuken();
$('#ex-svg').onclick = () => {
  const st = G.storeys.find((s) => s.key === UI.storey);
  const css = $('#plancss').textContent;
  const clone = svg.cloneNode(true); clone.removeAttribute('class'); clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const [x, y, w, h] = UI.vb; const k = K();
  const head = `<g class="tb"><rect x="${x + w * 0.01}" y="${y + h * 0.01}" width="${w * 0.3}" height="${k * 60}" fill="#fff" stroke="#111" stroke-width="${k * 0.6}"/><text x="${x + w * 0.02}" y="${y + h * 0.01 + k * 18}" font-size="${k * 11}" font-weight="600">Optietekening elektra · ${esc(P.project)}</text><text x="${x + w * 0.02}" y="${y + h * 0.01 + k * 34}" font-size="${k * 9}">Bouwnummer ${esc(UI.bnr || 'alle')}${UI.bnr && G.huis[UI.bnr] ? ' · huisnr ' + esc(G.huis[UI.bnr]) : ''} · ${esc(st ? st.name : '')}</text><text x="${x + w * 0.02}" y="${y + h * 0.01 + k * 50}" font-size="${k * 8}">Datum ${today()} · kopersopties in rood met optiecode</text></g>`;
  const s = `<?xml version="1.0" encoding="UTF-8"?>\n${clone.outerHTML.replace('<defs>', '<defs><style>' + css + '</style>').replace('</svg>', head + '</svg>')}`;
  download(fname((UI.bnr ? '_bnr' + UI.bnr : '') + '_optietekening.svg'), s);
};

const sluitDate = (f) => f === 'afbouw' ? P.sluitAfb || '' : P.sluitRuw || P.sluit || '';
const fmtDate = (d) => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : String(d || ''); };
// fase van een optie: uit de optielijst (kolom Fase of kopje Ruwbouw/Afbouw), anders ruwbouw (elektra en bouwkundig)
function optFase(o) { const e = o.ck && entry(o.ck); return (e && e.fase) || 'ruwbouw'; }
/* ---------- instellingen ---------- */
function renderSettings() {
  $('#settings').innerHTML = `<label>Projectnaam<input data-set="project" value="${esc(P.project)}"></label>
  <label>Sluitingsdatum ruwbouw<input type="date" data-set="sluitRuw" value="${esc(P.sluitRuw || P.sluit || '')}"></label>
  <label>Sluitingsdatum afbouw<input type="date" data-set="sluitAfb" value="${esc(P.sluitAfb || '')}"></label>
  <label>Standaard aantal groepen per woning<input type="number" min="0" max="20" data-set="groepen" value="${esc(P.groepen)}"></label>
  <label>Variant bij een nieuwe dubbele wcd<select data-set="dubbel">${Object.entries(DUBBELS).map(([k, v]) => `<option value="${k}" ${k === dubbel() ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  <label>Symboolgrootte (mm per eenheid)<input type="number" min="8" max="60" data-set="schaal" value="${esc(P.schaal)}"></label>`;
}
async function renderCache() { const el = $('#cache'); if (el) el.innerHTML = ''; }
let tt = null;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(tt); tt = setTimeout(() => { el.hidden = true; }, 3800); }

// slepen en neerzetten
const drop = $('#main');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('drag'); for (const f of e.dataTransfer.files) { if (/\.(ifc|ifczip|zip)$/i.test(f.name)) ifcUit([f]).then((u) => u.forEach(loadIFC)); else if (/\.(dxf|dwg|pdf)$/i.test(f.name)) { const dt = new DataTransfer(); dt.items.add(f); const inp = $('#dxf-in'); inp.files = dt.files; inp.dispatchEvent(new Event('change')); } } });
new ResizeObserver(() => { if (UI.vb) { fitView(); setVB(); } }).observe(svg);

renderModels(); renderLibs(); renderSettings(); renderSide(); renderUL(); renderPlan(); renderCache(); setTab('opties');
clearCache(); // eerder bewaarde modellen uit oudere versies opruimen
document.addEventListener('click', (e) => { if (!e.target.closest('details.pmenu, details.xmenu')) closeMenus(); });
// Feedback: melding met afbeelding van het scherm (src/feedback.js)
Feedback.start({
  app: 'Kopersopties elektra', versie: '1.59.0', mail: 'issues@bim.co.nl', knopVoor: $('#helpBtn'), teken: () => { if (V3.on) v3Draw(); },
  gegevens: () => ({
    Modellen: M.map((m) => m.name || (m.file && m.file.name)).filter(Boolean).join('; '), Onderleggers: Object.keys(UL).join('; '),
    Bouwnummer: UI.bnr, Bouwlaag: (G.storeys.find((s) => s.key === UI.storey) || {}).name || '', Weergave: V3.on ? '3D' : 'plattegrond', Functie: UI.mode ? UI.mode.type || 'actief' : '',
    'Gekozen element': UI.sel ? JSON.stringify(UI.sel, (k, v) => typeof v === 'object' && k && !Array.isArray(v) ? undefined : v).slice(0, 300) : '',
    'Aantal opties': P.options.length, 'Laatste melding': $('#toast').textContent
  })
});
window.__ko = { exportKeuken, keukenVan, keukenWanden, keukenPunten, keukenZij, keukenBoven, keukenAanzicht, keukenPdf, frontSym, frontMaat, nummersUitElkaar, deurGat, gatMaat, doorFrame, doorGap, gapMaat, deurDikte, deurVakken, kamersVan, kamerVlakken, kamerBladen, wanduitslagPdf, uitslagSvg, rebuild, woningRuimtes, volgendNr, handWoningen, nummerVoorstel, modelWoningen, zetNummers, bladPastBij, bladRuimtes, bladScore, bladNr, bnrLijst, bouwlagen, laagOp, puntLaag, storeyTop, bnrLagen, sloop, opInWand, ulLig, ulPas, ulForStorey, pdfPageFor, pdfVectors, PDFS, woningLijnen, besteplek, lijnPassing, ulSegments, bnrContours, startCut, wallAxis, demoZ, set3D, v3Pick, v3Kies, v3Cam, v3SelBox, v3Shape, renderSide, buildIfc, setDoorRm, doorHost, doorFillsGap, makeGroup, groupSuggest, buildCat, renderPlan, itemToRaam, raamAddNew, raamAddItem, raamSync, stdLib, get STDLIB() { return STDLIB; }, loadLib, libItem, get LIBS() { return LIBS; }, eigenOptie, eigenWeg, V3, v3Build, dimsFor, exportPdf, pdfPageFor, snap, spaceAt0, spaceAt, roomRename, commitCut, setDoorOpt, doorFrame, doorSwitches, doorOpt, ueBad, doorHit, uitslagData, US: () => US, CAT: () => CAT, readXlsx, rowsToCat, detect, bwAt, dimsFor, detectRoom, select, faceAt, openUitslag, get P() { return P; }, M, G, UI, rebuild, setBnr, itemAction, startMode, commitPlace, placeAt, snap, calc, backToBack, ueMove, openUitslag, faceAt, autoAlign, startRooms, doorBar, doorGap, wallSides, wallFace, snapPt, exportIfc, buildIfc, makeZip, UL, startAlign, pdfSnap, ulToPlan, planToUl, solve2 };
}
