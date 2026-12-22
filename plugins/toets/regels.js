/* Normatieve regels van buildingSMART (ifc-gherkin-rules), met hun officiële code. Eigen uitvoering op basis van de
 * gepubliceerde regelteksten; de tabellen (bsi-data.json) komen uit dezelfde repository. Vergeleken met de officiële
 * testbestanden: zie bsi/testbestanden.js. Staat achter engine.js en gebruikt args(), txt() en TD daaruit. */
const REGELS = [
  // code, ernst, titel, toelichting, geldt voor
  ['IFC101', 'fout', 'Officiële schemaversie', 'Alleen IFC2X3, IFC4 en IFC4X3_ADD2'],
  ['IFC102', 'fout', 'Vervallen entiteiten en attributen', 'Gebruik van onderdelen die buildingSMART heeft afgeschreven'],
  ['PJS003', 'fout', 'Geldige GUID’s', '22 tekens uit de officiële tekenset, beginnend met 0 tot en met 3'],
  ['PJS101', 'waarschuwing', 'Precies één project', 'Het bestand bevat één IfcProject'],
  ['PJS001', 'fout', 'Omgerekende eenheden', 'Naam en omrekenfactor volgens de tabel (inch, graad enzovoort)'],
  ['PJS002', 'fout', 'Declaraties op het project', 'IfcRelDeclares alleen voor toegestane soorten', '4'],
  ['SPS001', 'fout', 'Terrein en gebouw', 'Hoogstens één terrein en minstens één gebouw (Coordination View 2.0)', '2'],
  ['SPS002', 'fout', 'Ruimtelijke indeling', 'Project, terrein, gebouw, bouwlaag en ruimte in de juiste volgorde', '4'],
  ['SPS003', 'fout', 'Onderdelen van een geheel', 'Een onderdeel van een element staat niet ook apart in een bouwlaag'],
  ['SPS005', 'fout', 'Eén plek in de structuur', 'Elk element heeft precies één ruimtelijke relatie'],
  ['SPS007', 'fout', 'Elementen in de ruimtelijke structuur', 'Elk element, stramien en elke annotatie hangt aan de ruimtelijke structuur'],
  ['SPS008', 'waarschuwing', 'Bouwlagen zonder eigen vorm', 'Een bouwlaag is alleen een indeling, zonder eigen geometrie'],
  ['OJP001', 'fout', 'Plaatsing van onderdelen', 'Een onderdeel is geplaatst ten opzichte van zijn geheel', '24'],
  ['OJT001', 'fout', 'Gebruik van PredefinedType', 'USERDEFINED met omschrijving, en niet dubbel op object en type', '4'],
  ['GRP001', 'fout', 'Groepen zonder kringloop', 'Een groep bevat zichzelf niet, ook niet via andere groepen'],
  ['BLT001', 'fout', 'Draairichting van deuren', 'Eigen omschrijving alleen bij USERDEFINED, en niet op object én type', '4'],
  ['BLT003', 'waarschuwing', 'Opbouw van trappen', 'Een trap bestaat uit trapvluchten, bordessen (vloer) en leuningen'],
  ['GEM001', 'fout', 'Gesloten volumes', 'Elke rand van een gesloten volume hoort bij precies twee vlakken'],
  ['BRP002', 'fout', 'Volumes uit één stuk', 'De vlakken van een schil hangen aan elkaar'],
  ['BRP003', 'fout', 'Vlakke vlakken', 'De hoekpunten van een vlak liggen in één plat vlak'],
  ['GEM111', 'fout', 'Geen dubbele punten', 'Een lijn of vlakrand bevat hetzelfde punt niet twee keer'],
  ['GEM003', 'fout', 'Unieke soorten weergave', 'Eén Body, één Axis enzovoort per object'],
  ['GEM004', 'fout', 'Namen van weergaven', 'RepresentationIdentifier en RepresentationType uit de officiële lijst'],
  ['GEM051', 'waarschuwing', 'Geometrische context', 'Er is een context van het type Model of Plan'],
  ['GEM052', 'waarschuwing', 'Geometrische subcontexten', 'Elke context heeft een subcontext met een geldige naam', '4'],
  ['BBX001', 'fout', 'Omhullende doos', 'Box en BoundingBox horen bij elkaar'],
  ['MPD001', 'fout', 'Hergebruikte vormen', 'Een hergebruikte vorm heeft hetzelfde soort weergave als het object'],
  ['PSE001', 'fout', 'Standaard-eigenschappensets (Pset_)', 'Naam, eigenschappen, datatype en objectsoort volgens de standaard'],
  ['PSE002', 'waarschuwing', 'Namen van eigen sets', 'Eigen sets beginnen niet met een variant van pset'],
  ['QTY001', 'fout', 'Standaard-hoeveelhedensets (Qto_)', 'Naam, hoeveelheden en objectsoort volgens de standaard', '4'],
];

// Grootste afstand van de hoekpunten van een vlak tot het vlak door de buitenrand (methode van Newell). X: x,y,z per entiteit.
function vlakAfwijking(m, X, tO, tL) {
  const { ty, rs, rf } = m, NONE = 0xffffffff;
  return i => {
    let o = -1, no = 0; const bn = rs[i + 1] - rs[i];
    for (let k = rs[i]; k < rs[i + 1]; k++) if (rf[k] !== NONE && ty[rf[k]] === tO) { o = rf[k]; no++; }
    if (no !== 1) return 0; const l = rf[rs[o]]; if (l === NONE || ty[l] !== tL) return 0;
    const a = rs[l], L = rs[l + 1] - a; if (L === 3 && bn === 1) return 0;
    const ox = X[rf[a] * 3], oy = X[rf[a] * 3 + 1], oz = X[rf[a] * 3 + 2]; let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < L; k++) {
      const p = rf[a + k], q = rf[a + (k + 1) % L]; if (p === NONE || q === NONE) return 0;
      const px = X[p * 3] - ox, py = X[p * 3 + 1] - oy, pz = X[p * 3 + 2] - oz, qx = X[q * 3] - ox, qy = X[q * 3 + 1] - oy, qz = X[q * 3 + 2] - oz;
      nx += (py - qy) * (pz + qz); ny += (pz - qz) * (px + qx); nz += (px - qx) * (py + qy); cx += px; cy += py; cz += pz;
    }
    const mg = Math.hypot(nx, ny, nz); if (!mg) return 0; nx /= mg; ny /= mg; nz /= mg;
    const d0 = (nx * cx + ny * cy + nz * cz) / L; let mx = 0;
    for (let k = rs[i]; k < rs[i + 1]; k++) {
      const bd = rf[k]; if (bd === NONE) continue; const lp = rf[rs[bd]]; if (lp === NONE || ty[lp] !== tL) continue;
      for (let z = rs[lp]; z < rs[lp + 1]; z++) { const p = rf[z]; if (p === NONE) continue; const e = Math.abs(nx * (X[p * 3] - ox) + ny * (X[p * 3 + 1] - oy) + nz * (X[p * 3 + 2] - oz) - d0); if (e > mx) mx = e; }
    }
    return mx;
  };
}

function bsiRegels(m, SC, B, add) {
  const { n, ty, rs, rf, names, id, buf, st, en } = m, NONE = 0xffffffff;
  const V = m.schema === 'IFC4X3_ADD2' ? 'IFC4X3' : m.schema, V4 = V !== 'IFC2X3';
  const uit = new Map(REGELS.map(r => [r[0], { code: r[0], sev: r[1], titel: r[2], uitleg: r[3], n: 0, count: 0, ex: [], nvt: !!r[4] && !r[4].includes(V === 'IFC2X3' ? '2' : V === 'IFC4X3' && r[4] === '24' ? 'x' : '4') }]));
  const seen = (c, k = 1) => { uit.get(c).n += k; };
  const fail = (c, i, det) => { const r = uit.get(c); r.count++; if (r.ex.length < 6) r.ex.push((i >= 0 ? `#${id[i]} ${names[ty[i]]}` : '') + (det ? (i >= 0 ? ': ' : '') + det : '')); };
  if (!['IFC2X3', 'IFC4', 'IFC4X3_ADD2'].includes(m.schema)) fail('IFC101', -1, m.schema || '(leeg)');
  seen('IFC101'); if (!SC || !B) return [...uit.values()];

  /* --- toegang: attributen op naam, exemplaren per soort --- */
  const up = s => s.toUpperCase(), isT = new Map();
  const typeSet = base => { let s = isT.get(base); if (!s) { s = names.map(x => SC.isA(x, up(base))); isT.set(base, s); } return s; };
  const is = (i, base) => typeSet(base)[ty[i]];
  const per = names.map(() => null); { const c = new Uint32Array(names.length); for (let i = 0; i < n; i++) c[ty[i]]++; names.forEach((x, t) => { per[t] = new Uint32Array(c[t]); c[t] = 0; }); for (let i = 0; i < n; i++) per[ty[i]][c[ty[i]]++] = i; }
  const all = (base, exact) => { const o = []; names.forEach((x, t) => { if (exact ? x === up(base) : typeSet(base)[t]) for (const i of per[t]) o.push(i); }); return o; };
  const cache = new Map();
  const A = i => { let a = cache.get(i); if (a) return a; const s = args(m, i); let k = rs[i]; const r = s.map(x => { const c = x.includes('#') ? (x.replace(/'(?:[^']|'')*'/g, '').match(/#\d+/g) || []).length : 0; const l = []; for (let q = 0; q < c; q++) { const y = rf[k++]; if (y !== NONE) l.push(y); } return l; }); a = { s, r }; if (cache.size < 6e5) cache.set(i, a); return a; };
  const ixC = new Map(), ix = (i, at) => { const k = ty[i] + at; let x = ixC.get(k); if (x === undefined) { const e = SC.by.get(names[ty[i]]); x = e ? e.at.findIndex(a => a[0] === at) : -1; ixC.set(k, x); } return x; };
  const val = (i, at) => { const x = ix(i, at); return x < 0 ? '$' : A(i).s[x] ?? '$'; };
  const ref = (i, at) => { const x = ix(i, at); return x < 0 ? [] : A(i).r[x] || []; };
  const str = (i, at) => { const v = val(i, at); return v === '$' || v === '*' ? null : v[0] === "'" ? txt(v) : v.replace(/^\.|\.$/g, ''); };
  const nm = i => str(i, 'Name') || '(zonder naam)';
  const soort = i => { const e = SC.by.get(names[ty[i]]); return e ? e.name : names[ty[i]]; };

  /* --- omgekeerde relaties --- */
  const inv = (rel, kind, ouder, exact) => { const M = new Map(); for (const r of all(rel, exact)) for (const o of ref(r, kind)) { const p = ref(r, ouder)[0]; if (p === undefined) continue; if (!M.has(o)) M.set(o, []); M.get(o).push(p); } return M; };
  const inAgg = inv('IfcRelAggregates', 'RelatedObjects', 'RelatingObject'), inNest = inv('IfcRelNests', 'RelatedObjects', 'RelatingObject');
  const inCont = inv('IfcRelContainedInSpatialStructure', 'RelatedElements', 'RelatingStructure'), inVoid = inv('IfcRelVoidsElement', 'RelatedOpeningElement', 'RelatingBuildingElement');
  const inAdh = V4 ? inv('IfcRelAdheresToElement', 'RelatedSurfaceFeatures', 'RelatingElement') : new Map();
  const typeOf = inv('IfcRelDefinesByType', 'RelatedObjects', 'RelatingType');
  // in IFC2x3 omvat Decomposes ook IfcRelNests
  const decomp = V4 ? inAgg : (() => { const M = new Map(inAgg); for (const [k, v] of inNest) M.set(k, (M.get(k) || []).concat(v)); return M; })();
  const kids = new Map(), kid1 = new Map();   // kid1: alleen de eerste relatie, zoals de officiële regel SPS002 telt
  for (const r of all('IfcRelAggregates').concat(V4 ? [] : all('IfcRelNests'))) { const p = ref(r, 'RelatingObject')[0]; if (p === undefined) continue; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(...ref(r, 'RelatedObjects')); if (!kid1.has(p)) kid1.set(p, ref(r, 'RelatedObjects')); }

  /* --- project en schema --- */
  const proj = all('IfcProject'); seen('PJS101'); if (proj.length !== 1) fail('PJS101', -1, proj.length + ' gevonden');
  for (const i of all('IfcRoot')) { seen('PJS003'); const g = TD.decode(buf.subarray(st[i], Math.min(en[i], st[i] + 60))).trim().match(/^'([^']*)'/); if (!g || !/^[0-3][0-9A-Za-z_$]{21}$/.test(g[1])) fail('PJS003', i, g ? g[1] : 'geen GUID'); }
  const D = B.vervallen[V], dep = (i, t) => fail('IFC102', i, t); seen('IFC102');
  for (const e of D.ent) for (const i of all(e, true)) dep(i, 'vervallen entiteit');
  for (const e of D.expliciet) for (const i of all(e, true)) dep(i, 'algemene entiteit; gebruik een specifiek subtype');
  for (const [e, at] of D.attr) if (SC.by.has(up(e))) for (const i of all(e)) if (!['$', '*'].includes(val(i, at))) dep(i, 'vervallen attribuut ' + at);
  for (const [e, at, w] of D.waarde) if (SC.by.has(up(e))) for (const i of all(e)) if (w.includes(str(i, at))) dep(i, `vervallen waarde ${str(i, at)}`);
  if (D.reptype.length) for (const i of all('IfcShapeRepresentation')) if (D.reptype.includes(str(i, 'RepresentationType'))) dep(i, 'vervallen RepresentationType ' + str(i, 'RepresentationType'));
  for (const i of all('IfcPropertySet')) if (str(i, 'Name') === 'Pset_Draughting') dep(i, 'vervallen set Pset_Draughting');
  const SI = { AREAUNIT: 'SQUARE_METRE', LENGTHUNIT: 'METRE', VOLUMEUNIT: 'CUBIC_METRE', PLANEANGLEUNIT: 'RADIAN' }, PRE = { '': 1, MILLI: 1e-3, CENTI: 1e-2, DECI: 1e-1, KILO: 1e3, MICRO: 1e-6, DECA: 10, HECTO: 100, MEGA: 1e6, GIGA: 1e9, NANO: 1e-9 };
  const pw = n => /^SQUARE/.test(n) ? 2 : /^CUBIC/.test(n) ? 3 : 1;
  for (const p of proj) for (const u of ref(p, 'UnitsInContext')) for (const i of ref(u, 'Units')) if (is(i, 'IfcConversionBasedUnit')) {
    seen('PJS001'); const t = str(i, 'UnitType'), naam = (str(i, 'Name') || '').toLowerCase(), lijst = B.eenheden.filter(e => e[1] === t), e = lijst.find(x => x[0] === naam), f = ref(i, 'ConversionFactor')[0];
    if (SI[t] && !e) fail('PJS001', i, `naam "${str(i, 'Name')}" staat niet in de tabel`);
    if (f === undefined) continue; const c = ref(f, 'UnitComponent')[0];
    if (c === undefined) continue;
    if (!is(c, 'IfcSIUnit')) { fail('PJS001', i, 'omrekening is niet gebaseerd op een SI-eenheid'); continue; }
    if (SI[t] && str(c, 'Name') !== SI[t]) fail('PJS001', i, `gebaseerd op ${str(c, 'Name')}, verwacht ${SI[t]}`);
    if (e) { const v = parseFloat((val(f, 'ValueComponent').match(/\(([^)]*)\)/) || [])[1]), P = x => Math.pow(PRE[x || ''] || 1, pw(e[4])), want = e[2] * P(e[3]) / P(str(c, 'Prefix')); if (!(Math.abs(v - want) <= 1e-6 * Math.max(Math.abs(v), Math.abs(want)))) fail('PJS001', i, `factor ${v}, verwacht ${want}`); } }
  if (V4) for (const r of all('IfcRelDeclares')) { if (!ref(r, 'RelatingContext').some(p => is(p, 'IfcProject'))) continue; for (const o of ref(r, 'RelatedDefinitions')) { seen('PJS002'); if (!B.declaratie.some(d => is(o, d))) fail('PJS002', o, nm(o)); } }

  /* --- ruimtelijke structuur --- */
  const sites = all('IfcSite'), blds = all('IfcBuilding');
  if (!V4 && /CoordinationView_V2\.0/i.test(m.view)) { seen('SPS001');
    if (sites.length > 1) fail('SPS001', -1, sites.length + ' terreinen'); if (!blds.length) fail('SPS001', -1, 'geen gebouw');
    for (const b of blds) for (const p of decomp.get(b) || []) if (!is(p, sites.length ? 'IfcSite' : 'IfcProject')) fail('SPS001', b, `hangt onder ${soort(p)}`); }
  const volgens = (code, tab, i, verplicht) => { // naar boven volgens de tabel, en naar beneden volgens dezelfde tabel
    const boven = new Set(), onder = new Set(); let a = false, b = false;
    for (const k in tab) { if (SC.by.has(up(k)) && is(i, k)) { a = true; tab[k].forEach(x => boven.add(x)); } for (const p of tab[k]) if (SC.by.has(up(p)) && is(i, p)) { b = true; onder.add(k); } }
    const past = (o, S) => [...S].some(x => SC.by.has(up(x)) && is(o, x));
    if (a) { const p = decomp.get(i); if (!p) { if (verplicht) fail(code, i, `${nm(i)} hangt nergens onder`); } else if (!past(p[0], boven)) fail(code, i, `${nm(i)} hangt onder ${soort(p[0])}`); }
    if (b) for (const c of kid1.get(i) || []) if (!past(c, onder)) fail(code, i, `${nm(i)} bevat ${soort(c)}`); };
  if (V4) for (const i of all('IfcSpatialElement').concat(proj)) { seen('SPS002'); volgens('SPS002', B.ruimte, i, true); }
  for (const i of all('IfcStair')) { seen('BLT003'); const mag = Object.keys(B.trap); for (const c of kids.get(i) || []) if (!mag.some(x => is(c, x))) fail('BLT003', i, `${nm(i)} bevat ${soort(c)}`); }
  const els = all('IfcElement');
  for (const i of els) {
    const c = inCont.has(i), d = decomp.has(i), feat = is(i, 'IfcFeatureElement');
    if (d) { seen('SPS003'); if (c) fail('SPS003', i, nm(i)); }
    seen('SPS005'); const k = +(V4 && inNest.has(i)) + d + c + inAdh.has(i) + inVoid.has(i); if (k !== 1) fail('SPS005', i, `${nm(i)}: ${k} relaties`);
    if (!feat) { seen('SPS007'); if (!d && !c) fail('SPS007', i, `${nm(i)} hangt niet aan de ruimtelijke structuur`); }
    const ouder = (inAgg.get(i) || []).filter(p => is(p, 'IfcElement'));
    if (ouder.length) { if (c) fail('SPS007', i, `${nm(i)} is een onderdeel en staat ook apart in een bouwlaag`);
      if (V !== 'IFC4X3') { seen('OJP001'); const p = ref(i, 'ObjectPlacement')[0], q = ref(ouder[0], 'ObjectPlacement')[0]; if (p === undefined || !is(p, 'IfcLocalPlacement')) fail('OJP001', i, `${nm(i)}: geen lokale plaatsing`); else if (ref(p, 'PlacementRelTo')[0] !== q) fail('OJP001', i, `${nm(i)} is niet geplaatst ten opzichte van ${nm(ouder[0])}`); } } }
  for (const i of all('IfcProduct')) { if (is(i, 'IfcElement')) continue; if (is(i, 'IfcGrid') || is(i, 'IfcAnnotation')) { seen('SPS007'); if (!inCont.has(i) && !(is(i, 'IfcAnnotation') && (inNest.get(i) || []).some(p => is(p, 'IfcAnnotation')))) fail('SPS007', i, `${nm(i)} hangt niet aan de ruimtelijke structuur`); } else if (is(i, 'IfcPositioningElement') && inCont.has(i)) fail('SPS007', i, `${nm(i)} (${soort(i)}) hoort niet als element in een bouwlaag`); }
  for (const [e, ok] of [['IfcBuildingStorey', true], ['IfcSite', V4], ['IfcBridge', V === 'IFC4X3'], ['IfcMarineFacility', V === 'IFC4X3'], ['IfcRailway', V === 'IFC4X3'], ['IfcRoad', V === 'IFC4X3']]) if (ok) for (const i of all(e)) { seen('SPS008'); if (ref(i, 'Representation').length) fail('SPS008', i, nm(i)); }

  /* --- typen, deuren, groepen --- */
  if (V4) {
    for (const i of all('IfcObject')) { if (ix(i, 'PredefinedType') < 0) continue; seen('OJT001'); const p = str(i, 'PredefinedType'), t = (typeOf.get(i) || [])[0]; if (t === undefined) { if (p === 'USERDEFINED' && !str(i, 'ObjectType')) fail('OJT001', i, `${nm(i)}: USERDEFINED zonder ObjectType`); } else { const q = str(t, 'PredefinedType'); if (q !== null && q !== 'NOTDEFINED' && p !== null) fail('OJT001', i, `${nm(i)}: ${p}, terwijl het type ${q} al vastlegt`); } }
    for (const i of all('IfcTypeObject')) if (str(i, 'PredefinedType') === 'USERDEFINED') { seen('OJT001'); const e = ix(i, 'ElementType') >= 0 ? str(i, 'ElementType') : str(i, 'ProcessType') || str(i, 'ResourceType'); if (!e) fail('OJT001', i, `${nm(i)}: USERDEFINED zonder ElementType`); }
    for (const e of ['IfcDoor', 'IfcDoorType']) for (const i of all(e)) { seen('BLT001'); const t = (typeOf.get(i) || [])[0]; if (t === undefined && str(i, 'UserDefinedOperationType') && str(i, 'OperationType') !== 'USERDEFINED') fail('BLT001', i, nm(i)); if (t !== undefined && is(t, 'IfcDoorType') && str(i, 'OperationType')) fail('BLT001', i, `${nm(i)}: draairichting staat ook op het type`); } }
  const lid = inv('IfcRelAssignsToGroup', 'RelatedObjects', 'RelatingGroup');
  for (const i of all('IfcGroup')) { seen('GRP001'); const S = [...(lid.get(i) || [])], z = new Set(); while (S.length) { const g = S.pop(); if (g === i) { fail('GRP001', i, nm(i)); break; } if (z.has(g)) continue; z.add(g); S.push(...(lid.get(g) || [])); } }

  /* --- weergaven --- */
  const ctxs = all('IfcGeometricRepresentationContext', true), subs = all('IfcGeometricRepresentationSubContext');
  for (const p of proj) { seen('GEM051'); const c = ref(p, 'RepresentationContexts'); if (!c.length) fail('GEM051', p, 'geen context'); for (const k of c) { if (!is(k, 'IfcGeometricRepresentationContext')) fail('GEM051', k, 'geen geometrische context'); if (!['Model', 'Plan', 'NotDefined'].includes(str(k, 'ContextType'))) fail('GEM051', k, 'ContextType ' + (str(k, 'ContextType') || '(leeg)')); } }
  if (V4) { const heeft = new Set(subs.flatMap(i => ref(i, 'ParentContext'))); for (const i of ctxs) { seen('GEM052'); if (!heeft.has(i)) fail('GEM052', i, 'zonder subcontext'); } for (const i of subs) { seen('GEM052'); const c = str(i, 'ContextIdentifier'); if (!c) fail('GEM052', i, 'ContextIdentifier is leeg'); else if (!B.shapeId[V].includes(c)) fail('GEM052', i, `ContextIdentifier "${c}"`); } }
  const idOk = B.shapeId[V] || null, shOk = B.shapeType[V], toOk = B.topoType[V], mapped = new Map();
  for (const i of all('IfcProduct')) for (const pd of ref(i, 'Representation')) { const reps = ref(pd, 'Representations'), z = new Set(); if (!reps.length) continue; seen('GEM003'); let dub = false;
    for (const r of reps) { const a = str(r, 'RepresentationIdentifier'), t = str(r, 'RepresentationType'); if (a !== null) { if (z.has(a)) dub = a; z.add(a); }
      seen('GEM004'); if (a && idOk && !idOk.includes(a)) fail('GEM004', i, `RepresentationIdentifier "${a}"`);
      if (t && is(r, 'IfcShapeRepresentation') && !shOk.includes(t)) fail('GEM004', i, `RepresentationType "${t}"`); if (t && is(r, 'IfcTopologyRepresentation') && !toOk.includes(t)) fail('GEM004', i, `RepresentationType "${t}"`);
      if (a === 'Box' || t === 'BoundingBox') { seen('BBX001'); if (a !== 'Box' || t !== 'BoundingBox') fail('BBX001', i, `${a || '(leeg)'} met type ${t || '(leeg)'}`); } }
    if (dub) fail('GEM003', i, `"${dub}" komt meer dan eens voor`); }
  for (const r of all('IfcShapeRepresentation')) { const T = new Set(); let any = false; for (const it of ref(r, 'Items')) if (is(it, 'IfcMappedItem')) { any = true; for (const s of ref(it, 'MappingSource')) for (const q of ref(s, 'MappedRepresentation')) { const a = str(q, 'RepresentationIdentifier'), b = str(r, 'RepresentationIdentifier'); if (a !== b) { fail('MPD001', r, `"${b}" gebruikt een vorm van soort "${a}"`); } T.add(str(q, 'RepresentationType')); } } if (any) { seen('MPD001'); if (T.size > 1) fail('MPD001', r, 'verschillende soorten: ' + [...T].join(', ')); } }

  /* --- eigenschappen en hoeveelheden --- */
  const psObj = new Map(); for (const r of all('IfcRelDefinesByProperties')) for (const p of ref(r, 'RelatingPropertyDefinition')) { if (!psObj.has(p)) psObj.set(p, []); psObj.get(p).push(...ref(r, 'RelatedObjects')); }
  const psTyp = new Map(); for (const t of all('IfcTypeObject')) for (const p of ref(t, 'HasPropertySets')) { if (!psTyp.has(p)) psTyp.set(p, []); psTyp.get(p).push(t); }
  const bestaat = e => SC.by.has(up(e)), pt = o => { let t = o; if (!is(o, 'IfcTypeObject')) { const p = str(o, 'PredefinedType'); if (p) return p === 'USERDEFINED' ? str(o, 'ObjectType') : p; t = (typeOf.get(o) || [])[0]; } if (t === undefined) return null; const p = str(t, 'PredefinedType'); return p === 'USERDEFINED' ? str(t, 'ElementType') : p; };
  const ALIAS = { IfcProduct: ['IfcTypeProduct'], IfcObject: ['IfcTypeObject'], IfcElement: ['IfcDoorStyle', 'IfcWindowStyle'], IfcBuildingElement: ['IfcDoorStyle', 'IfcWindowStyle'] };
  const isDt = (w, want) => { if (up(w) === up(want)) return true; return false; };
  function setCheck(code, i, tab, attr) {
    const naam = str(i, 'Name') || ''; seen(code); const T = tab[naam]; if (!T) { fail(code, i, `${naam} bestaat niet in de standaard`); return; }
    const [tpl, ent, props] = T, objs = psObj.get(i) || [], occ = objs.filter(o => !is(o, 'IfcTypeObject')), typs = objs.filter(o => is(o, 'IfcTypeObject')).concat(psTyp.get(i) || []); let gem = false;
    const kijk = (o, alsType) => { if (gem) return; if (tpl === (alsType ? 'PSET_OCCURRENCEDRIVEN' : 'PSET_TYPEDRIVENONLY') || alsType && (tpl === 'PSET_PERFORMANCEDRIVEN' || tpl === 'QTO_OCCURRENCEDRIVEN')) { gem = true; fail(code, i, `${naam} hoort niet op ${alsType ? 'een type' : 'een object'}`); return; }
      const ok = ent.filter(e => bestaat(e[0]) && is(o, e[0]) || alsType && [e[0] + 'Type', e[0] + 'Style', ...(ALIAS[e[0]] || [])].some(x => bestaat(x) && is(o, x)));
      if (!ok.length) { gem = true; fail(code, i, `${naam} op ${soort(o)}`); } else if (ok.every(e => e[1]) ) { const p = pt(o); if (!ok.some(e => e[1] === (p || '').toUpperCase())) { gem = true; fail(code, i, `${naam} op ${soort(o)} met PredefinedType ${p || '(leeg)'}`); } } };
    occ.forEach(o => kijk(o, false)); typs.forEach(o => kijk(o, true));
    for (const p of ref(i, attr)) { const pn = str(p, 'Name') || '', d = props[pn]; if (!d) { fail(code, i, `${naam}.${pn} bestaat niet in de standaard`); continue; }
      if (d[0] && (!bestaat(d[0]) || !is(p, d[0]))) { fail(code, i, `${naam}.${pn} is ${soort(p)}, verwacht ${d[0]}`); }
      if (attr !== 'HasProperties') continue;
      if (is(p, 'IfcPropertySingleValue')) { const v = val(p, 'NominalValue'), w = (v.match(/^(\w+)\s*\(/) || [])[1]; if (w && !Array.isArray(d[1]) && !isDt(w, d[1])) fail(code, i, `${naam}.${pn} heeft type ${w}, verwacht ${d[1]}`); }
      else if (is(p, 'IfcPropertyEnumeratedValue') && Array.isArray(d[1])) { for (const x of val(p, 'EnumerationValues').matchAll(/\('((?:[^']|'')*)'\)/g)) if (!d[1].includes(decode(x[1]))) fail(code, i, `${naam}.${pn} = ${decode(x[1])}`); } } }
  for (const i of all('IfcPropertySet')) { const a = str(i, 'Name') || ''; if (a.startsWith('Pset_')) setCheck('PSE001', i, B.pset[V], 'HasProperties'); else { seen('PSE002'); if (/^pset/i.test(a)) fail('PSE002', i, a); } }
  if (V4) for (const i of all('IfcElementQuantity')) { const a = str(i, 'Name') || ''; if (a.startsWith('Qto_')) { setCheck('QTY001', i, B.qto[V], 'Quantities'); const mm = str(i, 'MethodOfMeasurement'); if (mm !== 'BaseQuantities') fail('QTY001', i, `${a}: MethodOfMeasurement is ${mm || '(leeg)'}`); } }

  /* --- uit het EXPRESS-schema: omgekeerde relaties (INVERSE) en uniekheid (UNIQUE) --- */
  if (add) {
    const teller = new Uint32Array(n), laatst = new Int32Array(n).fill(-1);
    for (const [E, naam, R, ai, lo, hi] of SC.inv) {
      teller.fill(0); laatst.fill(-1); let raak = false;
      for (const r of all(R)) for (const o of A(r).r[ai] || []) if (is(o, E) && laatst[o] !== r) { laatst[o] = r; teller[o]++; raak = true; }
      if (!raak && !lo) continue;
      for (const o of all(E)) if (teller[o] < lo || (hi >= 0 && teller[o] > hi)) add('Schema', 'fout', 'inv', 'Relatie komt vaker of minder vaak voor dan het schema toestaat', o, `${E}.${naam} via ${R}: ${teller[o]}, toegestaan ${lo} tot ${hi < 0 ? 'onbeperkt' : hi}`); }
    for (const [E, L] of SC.uniq) { if (E === 'IfcRoot') continue; const z = new Map(); for (const i of all(E)) { const a = A(i).s, k = L.map(x => a[x]); if (k.some(x => !x || x === '$')) continue; const q = k.join(' '); if (z.has(q)) add('Schema', 'fout', 'uniekregel', 'Waarde moet uniek zijn volgens het schema (UNIQUE)', i, `gelijk aan #${id[z.get(q)]}`); else z.set(q, i); } }
  }

  /* --- geometrie: punten één keer lezen, gelijke punten krijgen hetzelfde nummer --- */
  let prec = 0; for (const c of ctxs) { const p = parseFloat(val(c, 'Precision')); if (p > prec) prec = p; } if (!prec) prec = 1e-5;
  const X = new Float64Array(n * 3).fill(0), T = x => names.indexOf(x), tP = T('IFCCARTESIANPOINT'), same = new Uint32Array(n); let bits = 12; const np = tP < 0 ? 0 : per[tP].length; while ((1 << bits) < np * 2) bits++;
  const tab = new Int32Array(1 << bits).fill(-1), mask = (1 << bits) - 1, f64 = new Float64Array(3), u32 = new Uint32Array(f64.buffer);
  const lees = i => { let p = st[i], k = 0; const e = en[i]; while (p < e && k < 3) { let c = buf[p]; if ((c >= 48 && c <= 57) || c === 45 || c === 43) { const a = p; p++; let neg = c === 45, w = c >= 48 ? c - 48 : 0, dg = c > 48 ? 1 : 0, sc = 0, dot = false, exp = false; for (; p < e; p++) { c = buf[p]; if (c >= 48 && c <= 57) { if (dg < 16) { w = w * 10 + c - 48; if (w) dg++; if (dot) sc++; } else if (!dot) sc--; } else if (c === 46) dot = true; else if (c === 69 || c === 101) { exp = true; } else if (!(exp && (c === 45 || c === 43))) break; } X[i * 3 + k++] = exp || sc > 22 || dg >= 16 ? +TD.decode(buf.subarray(a, p)) : (neg ? -w : w) / Math.pow(10, sc); } else p++; } };
  if (np) for (const i of per[tP]) { lees(i); f64[0] = X[i * 3] + 0; f64[1] = X[i * 3 + 1] + 0; f64[2] = X[i * 3 + 2] + 0; let h = 17; for (let q = 0; q < 6; q++) { h = Math.imul(h ^ u32[q], 0x9E3779B1); h ^= h >>> 15; } let x = h & mask; for (;;) { const e = tab[x]; if (e < 0) { tab[x] = i; same[i] = i; break; } if (X[e * 3] === X[i * 3] && X[e * 3 + 1] === X[i * 3 + 1] && X[e * 3 + 2] === X[i * 3 + 2]) { same[i] = e; break; } x = (x + 1) & mask; } }
  const dist = (a, b) => Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]);
  const tL = T('IFCPOLYLOOP'), tPl = T('IFCPOLYLINE'), tO = T('IFCFACEOUTERBOUND'), isB = typeSet('IfcFaceBound');
  const dubbel = (a, b) => { // indexen in rf; alle paren, bij lange lijnen gesorteerd op x
    const L = b - a; if (L < 60) { for (let i = a; i < b; i++) for (let j = i + 1; j < b; j++) if (rf[i] !== NONE && rf[j] !== NONE && dist(rf[i], rf[j]) < prec) return rf[i]; return -1; }
    const s = Array.from(rf.subarray(a, b)).filter(x => x !== NONE).sort((p, q) => X[p * 3] - X[q * 3]); for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length && X[s[j] * 3] - X[s[i] * 3] < prec; j++) if (dist(s[i], s[j]) < prec) return s[i]; return -1; };
  const pstr = i => `(${[0, 1, 2].map(k => +X[i * 3 + k].toFixed(3)).join('; ')})`;
  if (tL >= 0) for (const i of per[tL]) { const d = dubbel(rs[i], rs[i + 1]); if (d >= 0) fail('GEM111', i, 'punt ' + pstr(d)); } if (tL >= 0) seen('GEM111', per[tL].length);
  if (tPl >= 0) for (const i of per[tPl]) { const a = rs[i], b = rs[i + 1]; if (b - a < 2) continue; seen('GEM111'); const p = rf[a], q = rf[b - 1]; if (p === NONE || q === NONE) continue; const dicht = b - a > 2 && dist(p, q) < prec, d = dubbel(a, dicht ? b - 1 : b); if (d >= 0) fail('GEM111', i, 'punt ' + pstr(d)); if (dicht && p !== q) fail('GEM111', i, 'eerste en laatste punt vallen samen, maar zijn niet hetzelfde punt'); }
  // vlakken
  const faces = all('IfcFace', true); seen('BRP003', faces.length);
  const isVlak = vlakAfwijking(m, X, tO, tL);
  for (const i of faces) { const mx = isVlak(i); if (mx > prec) fail('BRP003', i, `wijkt ${+mx.toPrecision(2)} af (toegestaan ${prec})`); }
  // schillen: samenhang en gesloten randen
  const inBrep = new Uint8Array(n); for (const b of all('IfcFacetedBrep')) for (let k = rs[b]; k < rs[b + 1]; k++) if (rf[k] !== NONE) inBrep[rf[k]] = 1;
  const uf = new Uint32Array(n), fd = x => { while (uf[x] !== x) { uf[x] = uf[uf[x]]; x = uf[x]; } return x; };
  let eb = 10, KE = new Float64Array(1 << eb), CE = new Uint8Array(1 << eb), DE = new Uint8Array(1 << eb), SE = new Uint32Array(1 << eb), mark = 0;
  const orient = bd => { let p = en[bd] - 1; while (p > st[bd] && buf[p] !== 46) p--; return buf[p - 1] !== 70; };
  for (const s of all('IfcConnectedFaceSet')) { const gesloten = names[ty[s]] === 'IFCCLOSEDSHELL' && inBrep[s]; let ne = 0, poly = true; const V0 = [];
    const loops = []; for (let k = rs[s]; k < rs[s + 1]; k++) { const f = rf[k]; if (f === NONE) continue; let eerste = -1; for (let z = rs[f]; z < rs[f + 1]; z++) { const bd = rf[z]; if (bd === NONE || !isB[ty[bd]]) continue; const l = rf[rs[bd]]; if (l === NONE || ty[l] !== tL) { poly = false; continue; } loops.push(bd, l); const p0 = same[rf[rs[l]]]; ne += rs[l + 1] - rs[l]; for (let q = rs[l]; q < rs[l + 1]; q++) { const v = same[rf[q]]; V0.push(v); uf[v] = v; } if (eerste < 0) eerste = p0; else loops.push(-1, eerste * 1, -2, p0); } }
    if (!poly || !loops.length) continue; seen('BRP002');
    const un = (a, b) => { a = fd(a); b = fd(b); if (a !== b) uf[a] = b; };
    for (let q = 0; q < loops.length; q += 2) { if (loops[q] === -1) { un(loops[q + 1], loops[q + 3]); q += 2; continue; } const l = loops[q + 1], a = rs[l], b = rs[l + 1]; for (let z = a; z < b; z++) un(same[rf[z]], same[rf[z + 1 < b ? z + 1 : a]]); }
    const r0 = fd(V0[0]), delen = new Set(); for (const v of V0) { const r = fd(v); if (r !== r0) delen.add(r); } if (delen.size) fail('BRP002', s, `${delen.size + 1} losse delen`);
    if (!gesloten) continue; seen('GEM001');
    while ((1 << eb) < ne * 2) { eb++; KE = new Float64Array(1 << eb); CE = new Uint8Array(1 << eb); DE = new Uint8Array(1 << eb); SE = new Uint32Array(1 << eb); mark = 0; } mark++; const em = (1 << eb) - 1, used = [];
    for (let q = 0; q < loops.length; q += 2) { if (loops[q] === -1) { q += 2; continue; } const l = loops[q + 1], a = rs[l], b = rs[l + 1], or = orient(loops[q]); for (let z = a; z < b; z++) { let u = same[rf[z]], v = same[rf[z + 1 < b ? z + 1 : a]]; if (!or) { const t = u; u = v; v = t; } const lo = u < v ? u : v, hi = u < v ? v : u, key = lo * 4294967296 / 2048 * 1 + hi; let x = (Math.imul(lo, 0x9E3779B1) ^ Math.imul(hi, 0x85EBCA6B)); x = (x ^ x >>> 15) & em; const K = lo * n + hi; for (;;) { if (SE[x] !== mark) { SE[x] = mark; KE[x] = K; CE[x] = 0; DE[x] = 0; used.push(x); break; } if (KE[x] === K) break; x = (x + 1) & em; } if (CE[x] < 255) CE[x]++; if (u < v && DE[x] < 255) DE[x]++; } }
    let f = 0; for (const x of used) if (CE[x] !== 2 || DE[x] !== 1) f++; if (f) fail('GEM001', s, `${f} van ${used.length} randen`); }
  // getrianguleerde en veelhoekige vlakkensets (IFC4)
  if (V4) for (const s of all('IfcTriangulatedFaceSet').concat(all('IfcPolygonalFaceSet'))) { if (str(s, 'Closed') !== 'T') continue; const cl = ref(s, 'Coordinates')[0]; if (cl === undefined) continue; seen('GEM001');
    const P = [...val(cl, 'CoordList').matchAll(/\(([^()]+)\)/g)].map(x => x[1].split(',').map(Number).join()), E = new Map(), ed = (a, b) => { const k = a < b ? a + '|' + b : b + '|' + a, e = E.get(k) || [0, 0]; e[0]++; if (a < b) e[1]++; E.set(k, e); }, lus = t => { const l = t.split(',').map(x => P[x - 1]); l.forEach((p, k) => ed(p, l[(k + 1) % l.length])); };
    if (is(s, 'IfcTriangulatedFaceSet')) for (const x of val(s, 'CoordIndex').matchAll(/\(([^()]+)\)/g)) lus(x[1]); else for (const f of ref(s, 'Faces')) { lus(val(f, 'CoordIndex').replace(/[()]/g, '')); if (ix(f, 'InnerCoordIndices') >= 0) for (const x of val(f, 'InnerCoordIndices').matchAll(/\(([^()]+)\)/g)) lus(x[1]); }
    let f = 0; for (const e of E.values()) if (e[0] !== 2 || e[1] !== 1) f++; if (f) fail('GEM001', s, `${f} van ${E.size} randen`); }
  return [...uit.values()];
}
