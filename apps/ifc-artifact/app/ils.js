/* B-IM toetsing BIM basis ILS (versie 2, BIM Loket) — hoofdstukken 3 en 4.
 * Eigen implementatie van de afspraken; geen kopie van de ILS-tekst of het voorbeeld-IDS.
 */
(function (root) {
  'use strict';
  var C = (typeof module !== 'undefined' && module.exports) ? require('./checker.js') : root.IfcChecker;
  var sval = C.sval, num = C.num;

  function runIls(m, opts) {
    opts = opts || {};
    var S = m.S, R = m.rel(), sk = m.skey;
    var list = [];
    function rule(code, title, sev, info) { var r = { code: code, title: title, sev: sev, info: info || '', checked: 0, fails: 0, examples: [] }; r.check = function () { r.checked++; }; r.fail = function (msg) { r.fails++; if (r.examples.length < 40) r.examples.push(msg); }; list.push(r); return r; }
    var elements = m.of('IfcElement').filter(function (e) { return !m.isA(e, 'IfcFeatureElement') && !m.isA(e, 'IfcVirtualElement') && !(S.ents.IfcDistributionPort && m.isA(e, 'IfcDistributionPort')); });
    function isNulpunt(e) { return e.n === 'IfcBuildingElementProxy' && /nulpunt/i.test(m.str(e, 'Name') || ''); }
    var objs = elements.filter(function (e) { return !isNulpunt(e); });
    var lscale = m.lengthScale();

    // plaatsing
    var absCache = new Map();
    function mat(ax) {
      var M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; if (!ax) return M;
      var loc = m.ref(m.get(ax, 'Location')); var c = loc ? (m.coords(loc) || [0, 0, 0]) : [0, 0, 0];
      var z = [0, 0, 1], x = [1, 0, 0];
      if (ax.n === 'IfcAxis2Placement3D') { var a = m.ref(m.get(ax, 'Axis')), r = m.ref(m.get(ax, 'RefDirection')); if (a) z = (m.get(a, 'DirectionRatios') || []).map(num); if (r) x = (m.get(r, 'DirectionRatios') || []).map(num); }
      else { var r2 = m.ref(m.get(ax, 'RefDirection')); if (r2) { var d = (m.get(r2, 'DirectionRatios') || []).map(num); x = [d[0], d[1], 0]; } }
      function nrm(v) { var l = Math.hypot(v[0], v[1], v[2] || 0) || 1; return [v[0] / l, v[1] / l, (v[2] || 0) / l]; }
      z = nrm(z); var dt = x[0] * z[0] + x[1] * z[1] + (x[2] || 0) * z[2]; x = nrm([x[0] - dt * z[0], x[1] - dt * z[1], (x[2] || 0) - dt * z[2]]);
      var y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
      return [x[0], y[0], z[0], c[0] || 0, x[1], y[1], z[1], c[1] || 0, x[2], y[2], z[2], c[2] || 0];
    }
    function mul(A, B) { var o = []; for (var i = 0; i < 3; i++) { for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 3; k++) s += A[i * 4 + k] * B[k * 4 + j]; if (j === 3) s += A[i * 4 + 3]; o.push(s); } } return o; }
    function abs(pl, depth) {
      if (!pl || depth > 60) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
      if (absCache.has(pl.id)) return absCache.get(pl.id);
      var res;
      if (pl.n === 'IfcLocalPlacement') res = mul(abs(m.ref(m.get(pl, 'PlacementRelTo')), depth + 1), mat(m.ref(m.get(pl, 'RelativePlacement'))));
      else if (pl.n === 'IfcLinearPlacement' && m.get(pl, 'CartesianPosition')) res = mul(abs(m.ref(m.get(pl, 'PlacementRelTo')), depth + 1), mat(m.ref(m.get(pl, 'CartesianPosition'))));
      else res = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
      absCache.set(pl.id, res); return res;
    }
    function posOf(e) { var p = m.ref(m.get(e, 'ObjectPlacement')); if (!p) return null; var M = abs(p, 0); return [M[3] * lscale, M[7] * lscale, M[11] * lscale]; }

    // 3.1 bestandsnaam
    var r31 = rule('3.1', 'Bestandsnaam uniform en consistent (bv. project_discipline_omschrijving)', 'waarschuwing', 'De ILS schrijft geen vast formaat voor; gecontroleerd wordt of de naam uit ten minste drie delen met een underscore bestaat. Vergelijk dit met de afspraken in het BIM-uitvoeringsplan.');
    var fn = opts.fileName || ''; if (fn && opts.checkFileName !== false) { r31.check(); if (fn.replace(/\.ifc$/i, '').split('_').filter(Boolean).length < 3) r31.fail("Bestandsnaam '" + fn + "' bestaat niet uit drie delen gescheiden door '_'"); }
    // 3.2 lokale positie
    var r32a = rule('3.2a', "Precies één nulpuntobject (IfcBuildingElementProxy met 'nulpunt' in de naam)", 'fout');
    r32a.check(); var nps = elements.filter(isNulpunt); if (nps.length !== 1) r32a.fail(nps.length + ' nulpuntobjecten gevonden');
    var limit = opts.originLimit || 1000;
    var r32b = rule('3.2b', 'Model ligt nabij het nulpunt (objecten binnen ' + limit + ' m van 0,0,0)', 'waarschuwing', 'Lokale positie, los van de georeferentie. De grens is een praktische drempel; stem deze af in het BIM-uitvoeringsplan.');
    var far = 0;
    objs.concat(m.of('IfcBuilding')).forEach(function (e) { var p = posOf(e); if (!p) return; r32b.check(); var d = Math.hypot(p[0], p[1], p[2]); if (d > limit) { far++; if (far <= 40) r32b.fail(m.label(e) + ' ligt op ' + Math.round(d) + ' m van het nulpunt (' + p.map(function (x) { return Math.round(x); }).join(', ') + ')'); } });
    if (far > 40) r32b.fails = far;
    // 3.3 bouwlagen
    var storeys = m.of('IfcBuildingStorey');
    var r33a = rule('3.3a', "Naamgeving bouwlagen consistent: tweecijferig nummer + omschrijving (bv. '00 begane grond', '-01 kelder')", 'fout');
    var seenSt = {};
    storeys.forEach(function (s) { r33a.check(); var n = m.str(s, 'Name') || ''; if (!/^-?\d{2} \S.*$/.test(n)) r33a.fail(m.label(s) + ": naam '" + n + "' volgt niet het patroon 'NN omschrijving'"); if (seenSt[n]) r33a.fail(m.label(s) + ": naam '" + n + "' komt dubbel voor"); seenSt[n] = 1; });
    if (!storeys.length) { r33a.check(); r33a.fail('Geen IfcBuildingStorey in het model'); }
    var r33b = rule('3.3b', 'Bouwlagen hebben een hoogte (Elevation)', 'fout');
    storeys.forEach(function (s) { r33b.check(); if (m.get(s, 'Elevation') === null || m.get(s, 'Elevation') === undefined) r33b.fail(m.label(s) + ': Elevation ontbreekt'); });
    var r33c = rule('3.3c', 'Elk object is aan een bouwlaag toegekend', 'fout');
    function storeyOf(e) {
      var cur = e, g = 0;
      while (cur && g++ < 50) {
        var c = (R.contained.get(cur.id) || [])[0];
        if (c) { var x = c, h = 0; while (x && h++ < 50) { if (m.isA(x, 'IfcBuildingStorey')) return x; x = (R.aggParent.get(x.id) || [])[0]; } return null; }
        cur = (R.aggParent.get(cur.id) || [])[0] || (R.nestParent.get(cur.id) || [])[0] || (R.voids.get(cur.id) || [])[0];
      }
      return null;
    }
    objs.forEach(function (e) { r33c.check(); if (!storeyOf(e)) r33c.fail(m.label(e) + ' hangt niet onder een bouwlaag'); });
    // 3.4 entiteiten
    var r34a = rule('3.4a', 'Juiste IFC-entiteit: geen IfcBuildingElementProxy (behalve het nulpuntobject)', 'waarschuwing');
    objs.forEach(function (e) { r34a.check(); if (e.n === 'IfcBuildingElementProxy') r34a.fail(m.label(e) + ' is een proxy; kies de best passende entiteit'); });
    var r34b = rule('3.4b', 'Type-enumeratie (PredefinedType) waar mogelijk ingevuld', 'waarschuwing');
    objs.forEach(function (e) {
      var pt = m.get(e, 'PredefinedType'); var t = m.typeOf(e); var tpt = t ? m.get(t, 'PredefinedType') : undefined;
      if (pt === undefined && tpt === undefined) return;
      r34b.check();
      var vals = [pt, tpt].filter(function (v) { return v && v.e && v.e !== 'NOTDEFINED'; });
      if (!vals.length) r34b.fail(m.label(e) + ': PredefinedType leeg of NOTDEFINED');
    });
    // 3.5 naam en type
    var r35a = rule('3.5a', 'Objecten hebben een Name (IfcName)', 'fout');
    var r35b = rule('3.5b', 'Objecten hebben een type met naam (IfcType)', 'fout');
    objs.forEach(function (e) { r35a.check(); if (!m.str(e, 'Name')) r35a.fail(m.label(e) + ': Name ontbreekt'); r35b.check(); var t = m.typeOf(e); if (!t) r35b.fail(m.label(e) + ': geen type-object'); else if (!m.str(t, 'Name')) r35b.fail(m.label(e) + ': type ' + m.label(t) + ' heeft geen naam'); });
    // 3.6 NL-SfB
    var r36 = rule('3.6', 'Viercijferige NL-SfB-code (bv. 21.12) uit een classificatie met NL-SfB in de naam', 'fout', 'Gecontroleerd worden systeemnaam en codeformaat; of de code in de actuele NL-SfB-tabel voorkomt, controleer je met de officiële tabel of een IDS.');
    function nlsfb(e) {
      var found = [];
      function scan(x) {
        (R.classOf.get(x.id) || []).forEach(function (c) {
          if (!c) return; var code = null, sys = null, cur = c, g = 0;
          while (cur && g++ < 20) { if (m.isA(cur, 'IfcClassificationReference')) { code = code || sval(m.get(cur, sk === 'IFC2X3' ? 'ItemReference' : 'Identification')) || (sk !== 'IFC2X3' ? null : null); cur = m.ref(m.get(cur, 'ReferencedSource')); } else { if (m.isA(cur, 'IfcClassification')) sys = sval(m.get(cur, 'Name')); break; } }
          if (!code && m.isA(c, 'IfcClassificationReference')) code = sval(m.get(c, 'Name'));
          found.push({ sys: sys, code: code });
        });
      }
      scan(e); var t = m.typeOf(e); if (t) scan(t);
      return found;
    }
    objs.forEach(function (e) {
      r36.check(); var cl = nlsfb(e);
      var nl = cl.filter(function (c) { return /NL[-\s]?SfB/i.test(c.sys || ''); });
      if (!nl.length) { r36.fail(m.label(e) + (cl.length ? ': classificatie niet uit NL-SfB (' + cl.map(function (c) { return (c.sys || '?') + ' ' + (c.code || ''); }).join(', ') + ')' : ': geen classificatie')); return; }
      if (!nl.some(function (c) { return /^\d{2}\.\d{2}$/.test((c.code || '').trim()); })) r36.fail(m.label(e) + ": NL-SfB-code '" + nl.map(function (c) { return c.code; }).join(', ') + "' is niet viercijferig (NN.NN)");
    });
    // 3.7 property sets (verwijst naar PSE001)
    var r37 = rule('3.7', 'Standaard PropertySets van buildingSMART correct gebruikt (zie PSE001)', 'waarschuwing');
    if (opts.bsi) { var pse = opts.bsi.results.filter(function (x) { return x.code === 'PSE001'; })[0]; if (pse && pse.checked) { r37.checked = pse.checked; pse.examples.forEach(function (x) { r37.fail(x); }); r37.fails = pse.fails; } }
    // 3.8 dubbelingen
    var r38 = rule('3.8', 'Geen dubbele objecten (zelfde klasse, type, positie en vorm) en geen dubbele GlobalId', 'fout', 'Doorsnijdingen, die volgens de ILS in principe ook niet zijn toegestaan, worden niet gecontroleerd (daarvoor is geometrische clashdetectie nodig).');
    var keyMap = new Map(), gid = new Map();
    objs.forEach(function (e) {
      r38.check();
      var g = sval(e.args[0]); if (gid.has(g)) r38.fail(m.label(e) + ': GlobalId gelijk aan #' + gid.get(g)); else gid.set(g, e.id);
      var p = posOf(e); var rep = m.get(e, 'Representation'); if (!p || !rep) return;
      var t = m.typeOf(e);
      var pr = m.ref(rep); var items = pr ? m.refs(m.get(pr, 'Representations')).map(function (r) { return C.plain(m.get(r, 'Items')) ; }) : [];
      var k = [e.n, t ? t.id : '-', p.map(function (x) { return Math.round(x * 1000); }).join(','), JSON.stringify(m.refs(pr ? m.get(pr, 'Representations') : []).map(function (r) { return (m.get(r, 'Items') || []).map(function (i) { var it = m.ref(i); return it && it.n === 'IfcMappedItem' ? 'map' + (m.get(it, 'MappingSource') || {}).r : i.r; }); }))].join('|');
      if (keyMap.has(k)) r38.fail(m.label(e) + ' is een dubbeling van #' + keyMap.get(k)); else keyMap.set(k, e.id);
    });
    // 4.1 ruimten
    var spaces = m.of('IfcSpace');
    var r41 = rule('4.1', 'Ruimten als IfcSpace met functie (Name/LongName) en gegroepeerd in IfcZone', 'waarschuwing', 'Geldt voor het aspectmodel waarin ruimten worden geleverd.');
    var zoned = new Set(); m.of('IfcZone').forEach(function (z) { m.of('IfcRelAssignsToGroup').forEach(function (r) { var g = m.get(r, 'RelatingGroup'); if (g && g.r === z.id) (m.get(r, 'RelatedObjects') || []).forEach(function (o) { zoned.add(o.r); }); }); });
    spaces.forEach(function (s) { r41.check(); if (!m.str(s, 'Name') && !m.str(s, 'LongName')) r41.fail(m.label(s) + ': functie (Name/LongName) ontbreekt'); if (!zoned.has(s.id)) r41.fail(m.label(s) + ': niet in een IfcZone gegroepeerd'); });
    // 4.2 systemen
    var r42 = rule('4.2', 'Installatie-objecten zijn gegroepeerd in een IfcSystem', 'waarschuwing');
    var inSys = new Set(); m.of('IfcRelAssignsToGroup').forEach(function (r) { var g = m.ref(m.get(r, 'RelatingGroup')); if (g && m.isA(g, 'IfcSystem')) (m.get(r, 'RelatedObjects') || []).forEach(function (o) { inSys.add(o.r); }); });
    objs.filter(function (e) { return m.isA(e, 'IfcDistributionFlowElement') || m.isA(e, 'IfcDistributionControlElement'); }).forEach(function (e) { r42.check(); if (!inSys.has(e.id)) r42.fail(m.label(e) + ' hoort bij geen IfcSystem'); });
    // 4.3 – 4.6 eigenschappen
    function propVal(e, prop) {
      var out;
      m.psetsOf(e).some(function (x) {
        var ps = x.pset; if (!m.isA(ps, 'IfcPropertySet')) return false;
        var nm = m.str(ps, 'Name') || ''; if (!/^Pset_.*Common$/.test(nm) && prop !== 'ThermalTransmittance') return false;
        return m.refs(m.get(ps, 'HasProperties')).some(function (p) { if (m.str(p, 'Name') !== prop) return false; var v = m.get(p, 'NominalValue'); if (v === undefined) v = (m.get(p, 'EnumerationValues') || [])[0]; out = v ? C.plain(v) : null; return out !== null && out !== undefined && out !== ''; });
      });
      return out;
    }
    function propRule(code, title, prop, classes, kind) {
      var r = rule(code, title, 'waarschuwing', 'Waar van toepassing; gecontroleerd op ' + classes.join(', ') + '.');
      objs.filter(function (e) { return classes.some(function (c) { return S.ents[c] && m.isA(e, c); }); }).forEach(function (e) {
        r.check(); var v = propVal(e, prop);
        if (v === undefined || v === null) r.fail(m.label(e) + ': ' + prop + ' ontbreekt');
        else if (kind === 'bool' && typeof v !== 'boolean') r.fail(m.label(e) + ': ' + prop + " = '" + v + "' is geen True/False");
      });
    }
    propRule('4.3', 'Dragend: LoadBearing = True/False', 'LoadBearing', ['IfcWall', 'IfcColumn', 'IfcBeam', 'IfcSlab', 'IfcMember', 'IfcPlate', 'IfcFooting', 'IfcPile'], 'bool');
    propRule('4.4', 'Inwendig/uitwendig: IsExternal = True/False', 'IsExternal', ['IfcWall', 'IfcSlab', 'IfcRoof', 'IfcDoor', 'IfcWindow', 'IfcCurtainWall', 'IfcColumn', 'IfcBeam', 'IfcCovering', 'IfcRailing', 'IfcStair', 'IfcRamp', 'IfcPlate', 'IfcMember'], 'bool');
    propRule('4.5', 'Brandveiligheid: FireRating (WBDBO) ingevuld; brandwerendheid tegen bezwijken niet automatisch getoetst', 'FireRating', ['IfcWall', 'IfcDoor', 'IfcSlab', 'IfcWindow', 'IfcCurtainWall'], 'any');
    propRule('4.6', 'Bouwfysica: ThermalTransmittance (U-waarde) bij uitwendige scheidingen', 'ThermalTransmittance', ['IfcWindow', 'IfcDoor', 'IfcCurtainWall', 'IfcRoof'], 'any');
    // 4.7 materiaal
    var r47 = rule('4.7', 'Elk object heeft een IfcMaterial (bij samengestelde objecten het dominante materiaal)', 'fout');
    objs.forEach(function (e) { r47.check(); var mt = (R.matOf.get(e.id) || []).filter(Boolean); if (!mt.length) { var t = m.typeOf(e); if (t) mt = (R.matOf.get(t.id) || []).filter(Boolean); } if (!mt.length) r47.fail(m.label(e) + ': geen materiaal'); });

    // 4.8 projectspecifiek: niet generiek te toetsen
    rule('4.8', 'Projectspecifieke informatie per BIM-toepassing', 'waarschuwing', 'Niet automatisch te toetsen: leg de projectspecifieke eisen vast in een IDS-bestand en toets dat in de buildingSMART-toets.');
    var FIX = {
      '3.1': 'Hanteer de bestandsnaamconventie uit het BIM-uitvoeringsplan, bijvoorbeeld projectcode_discipline_omschrijving.',
      '3.2a': "Plaats één IfcBuildingElementProxy met 'nulpunt' in de naam op het afgesproken nulpunt, zodat alle disciplines kunnen controleren of de modellen goed op elkaar liggen.",
      '3.2b': 'Modelleer rond het afgesproken lokale nulpunt in plaats van op RD-coördinaten. Leg de georeferentie vast via de site of de kaartconversie.',
      '3.3a': "Geef bouwlagen een tweecijferig volgnummer en een omschrijving, bijvoorbeeld '00 begane grond', '01 eerste verdieping' of '-01 kelder', en gebruik dezelfde namen in alle disciplinemodellen.",
      '3.3b': 'Vul de hoogte (Elevation) van elke bouwlaag in.',
      '3.3c': 'Ken elk object toe aan de bouwlaag waarop het geplaatst is (containment), of aan een object dat zelf op een bouwlaag staat.',
      '3.4a': 'Exporteer objecten met de best passende IFC-entiteit (bv. IfcWall, IfcSlab, IfcDoor) in plaats van IfcBuildingElementProxy; pas de IFC-exportinstellingen of het mappingbestand aan.',
      '3.4b': 'Vul waar mogelijk het type (PredefinedType) in, bij voorkeur op het type-object.',
      '3.5a': 'Geef elk object een herkenbare naam (Name).',
      '3.5b': 'Koppel elk object aan een type-object met een naam (IfcRelDefinesByType).',
      '3.6': 'Classificeer elk object met een viercijferige NL-SfB-code (bv. 21.12) uit een classificatie waarvan de naam NL-SfB bevat.',
      '3.7': 'Gebruik de standaard property sets (Pset_…) alleen met de eigenschappen en datatypen zoals buildingSMART ze definieert; zet eigen eigenschappen in een eigen property set zonder Pset_-prefix.',
      '3.8': 'Verwijder dubbel gemodelleerde objecten en zorg voor unieke GlobalIds.',
      '4.1': 'Modelleer ruimten als IfcSpace met de functie in Name of LongName en groepeer ze in IfcZone (bv. per brandcompartiment of verblijfsgebied).',
      '4.2': 'Groepeer installatieonderdelen in een IfcSystem (bv. per installatiesysteem).',
      '4.3': 'Vul LoadBearing (True/False) in de Pset_…Common van dragende en niet-dragende bouwdelen.',
      '4.4': 'Vul IsExternal (True/False) in de Pset_…Common in, zodat duidelijk is wat binnen- en wat buitenschil is.',
      '4.5': 'Vul FireRating (WBDBO / brandwerendheid) in de Pset_…Common in waar dat van toepassing is.',
      '4.6': 'Vul ThermalTransmittance (U-waarde) in bij uitwendige scheidingsconstructies zoals kozijnen, deuren en daken.',
      '4.7': 'Koppel aan elk object een materiaal (IfcMaterial); geef bij samengestelde objecten het dominante materiaal of de lagen.'
    };
    list.forEach(function (r) { r.status = r.checked === 0 ? 'nvt' : r.fails ? 'fail' : 'pass'; r.cat = 'BIM basis ILS'; r.chapter = r.code.charAt(0); r.fix = FIX[r.code] || ''; });
    return { results: list, objects: objs.length, summary: { errors: list.filter(function (r) { return r.status === 'fail' && r.sev === 'fout'; }).length, warnings: list.filter(function (r) { return r.status === 'fail' && r.sev === 'waarschuwing'; }).length, passed: list.filter(function (r) { return r.status === 'pass'; }).length } };
  }

  var api = { runIls: runIls };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IlsChecker = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
