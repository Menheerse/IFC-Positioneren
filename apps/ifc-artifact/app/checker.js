/* B-IM modeltoetsing — IFC-validatie naar de opzet van de buildingSMART Validation Service.
 * Onderdelen: syntax (STEP), schema (EXPRESS: entiteiten, attributen, typen, inverse relaties, uniciteit),
 * geselecteerde WHERE-regels (letterlijk uit de EXPRESS-bestanden), normatieve regels en praktijkregels
 * (buildingSMART ifc-gherkin-rules, met dezelfde regelcodes). Vereist engine.js (parseStep, Schema).
 */
(function (root) {
  'use strict';
  var E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.IfcConverter;
  var DERIVED = E.DERIVED, ser = E.ser;

  /* ------------------------------------------------------------------ hulpfuncties */
  function decodeStr(raw) {
    if (raw === null || raw === undefined) return null;
    var s = raw.replace(/''/g, "'");
    if (s.indexOf('\\') < 0) return s;
    s = s.replace(/\\X2\\((?:[0-9A-Fa-f]{4})+)\\X0\\/g, function (_, h) { var o = ''; for (var i = 0; i < h.length; i += 4) o += String.fromCharCode(parseInt(h.substr(i, 4), 16)); return o; });
    s = s.replace(/\\X4\\((?:[0-9A-Fa-f]{8})+)\\X0\\/g, function (_, h) { var o = ''; for (var i = 0; i < h.length; i += 8) o += String.fromCodePoint(parseInt(h.substr(i, 8), 16)); return o; });
    s = s.replace(/\\X\\([0-9A-Fa-f]{2})/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); });
    s = s.replace(/\\S\\(.)/g, function (_, c) { return String.fromCharCode(c.charCodeAt(0) + 128); });
    s = s.replace(/\\P.\\/g, '').replace(/\\\\/g, '\\');
    return s;
  }
  function num(v) { if (!v) return NaN; if (v.n !== undefined) return parseFloat(v.n); if (v.t !== undefined) return num(v.v); return NaN; }
  function sval(v) { if (!v) return null; if (v.s !== undefined) return decodeStr(v.s); if (v.t !== undefined) return sval(v.v); if (v.e !== undefined) return v.e; return null; }
  function plain(v) { // waarde -> JS-waarde (voor IDS en rapport)
    if (v === null || v === undefined || v === DERIVED) return null;
    if (v.t !== undefined) return plain(v.v);
    if (v.s !== undefined) return decodeStr(v.s);
    if (v.n !== undefined) return parseFloat(v.n);
    if (v.e !== undefined) return v.e === 'T' ? true : v.e === 'F' ? false : v.e === 'U' ? null : v.e;
    if (Array.isArray(v)) return v.map(plain);
    return null;
  }
  var GUIDCH = /^[0-3][0-9A-Za-z_$]{21}$/;

  /* ------------------------------------------------------------------ model */
  function Model(parsed, S, skey) {
    this.S = S; this.skey = skey; this.M = parsed.model; this.parsed = parsed;
    this.byName = {}; this.unknown = [];
    var self = this;
    parsed.model.forEach(function (inst) {
      var n = S.upper[inst.type];
      inst.n = n;
      if (!n) { self.unknown.push(inst); return; }
      (self.byName[n] || (self.byName[n] = [])).push(inst);
    });
    this._of = {}; this._rel = null;
  }
  Model.prototype.of = function (cls, exact) {
    if (exact) return this.byName[cls] || [];
    var c = this._of[cls];
    if (c) return c;
    c = [];
    for (var n in this.byName) if (this.S.isSub(n, cls)) c = c.concat(this.byName[n]);
    c.sort(function (a, b) { return a.id - b.id; });
    return (this._of[cls] = c);
  };
  Model.prototype.has = function (cls) { return !!this.S.ents[cls]; };
  Model.prototype.isA = function (inst, cls) { return !!inst && !!inst.n && this.S.isSub(inst.n, cls); };
  Model.prototype.get = function (inst, a) { if (!inst || !inst.n) return undefined; var k = this.S.attrIndex(inst.n, a); return k < 0 ? undefined : inst.args[k]; };
  Model.prototype.ref = function (v) { return v && v.r !== undefined ? this.M.get(v.r) || null : null; };
  Model.prototype.refs = function (v) { var self = this; return (Array.isArray(v) ? v : []).map(function (x) { return self.ref(x); }).filter(Boolean); };
  Model.prototype.str = function (inst, a) { return sval(this.get(inst, a)); };
  Model.prototype.label = function (inst) { var nm = this.has('IfcRoot') && this.isA(inst, 'IfcRoot') ? this.str(inst, 'Name') : null; return '#' + inst.id + ' ' + (inst.n || inst.type) + (nm ? " '" + nm + "'" : ''); };
  Model.prototype.rel = function () {
    if (this._rel) return this._rel;
    var m = this, R = { aggParent: new Map(), aggChildren: new Map(), nestParent: new Map(), nestChildren: new Map(), contained: new Map(), contains: new Map(),
      typedBy: new Map(), typeOcc: new Map(), psetObjs: new Map(), objPsets: new Map(), voids: new Map(), fills: new Map(), adheres: new Map(), groupOf: new Map(),
      classOf: new Map(), matOf: new Map(), declares: new Map(), referencedIn: new Map(), refCount: {} };
    function push(map, k, v) { var l = map.get(k); if (!l) map.set(k, l = []); l.push(v); }
    m.of('IfcRelAggregates').forEach(function (r) { var p = m.ref(m.get(r, 'RelatingObject')); m.refs(m.get(r, 'RelatedObjects')).forEach(function (c) { push(R.aggParent, c.id, p); if (p) push(R.aggChildren, p.id, c); }); });
    if (m.has('IfcRelNests')) m.of('IfcRelNests').forEach(function (r) { var p = m.ref(m.get(r, 'RelatingObject')); m.refs(m.get(r, 'RelatedObjects')).forEach(function (c) { push(R.nestParent, c.id, p); if (p) push(R.nestChildren, p.id, c); }); });
    m.of('IfcRelContainedInSpatialStructure').forEach(function (r) { var p = m.ref(m.get(r, 'RelatingStructure')); m.refs(m.get(r, 'RelatedElements')).forEach(function (c) { push(R.contained, c.id, p); if (p) push(R.contains, p.id, c); }); });
    if (m.has('IfcRelReferencedInSpatialStructure')) m.of('IfcRelReferencedInSpatialStructure').forEach(function (r) { var p = m.ref(m.get(r, 'RelatingStructure')); m.refs(m.get(r, 'RelatedElements')).forEach(function (c) { push(R.referencedIn, c.id, p); }); });
    m.of('IfcRelDefinesByType').forEach(function (r) { var t = m.ref(m.get(r, 'RelatingType')); m.refs(m.get(r, 'RelatedObjects')).forEach(function (o) { push(R.typedBy, o.id, t); if (t) push(R.typeOcc, t.id, o); }); });
    m.of('IfcRelDefinesByProperties').forEach(function (r) {
      var pd = m.get(r, 'RelatingPropertyDefinition');
      var ps = pd && pd.t ? m.refs(pd.v) : [m.ref(pd)].filter(Boolean);
      m.refs(m.get(r, 'RelatedObjects')).forEach(function (o) { ps.forEach(function (p) { push(R.psetObjs, p.id, o); push(R.objPsets, o.id, p); }); });
    });
    m.of('IfcRelVoidsElement').forEach(function (r) { var e = m.ref(m.get(r, 'RelatingBuildingElement')), o = m.ref(m.get(r, 'RelatedOpeningElement')); if (o) push(R.voids, o.id, e); });
    m.of('IfcRelFillsElement').forEach(function (r) { var e = m.ref(m.get(r, 'RelatedBuildingElement')), o = m.ref(m.get(r, 'RelatingOpeningElement')); if (e) push(R.fills, e.id, o); });
    if (m.has('IfcRelAdheresToElement')) m.of('IfcRelAdheresToElement').forEach(function (r) { m.refs(m.get(r, 'RelatedSurfaceFeatures')).forEach(function (f) { push(R.adheres, f.id, r); }); });
    m.of('IfcRelAssignsToGroup').forEach(function (r) { var g = m.ref(m.get(r, 'RelatingGroup')); m.refs(m.get(r, 'RelatedObjects')).forEach(function (o) { push(R.groupOf, o.id, g); }); });
    m.of('IfcRelAssociatesClassification').forEach(function (r) { var c = m.ref(m.get(r, 'RelatingClassification')); m.refs(m.get(r, 'RelatedObjects')).forEach(function (o) { push(R.classOf, o.id, c); }); });
    m.of('IfcRelAssociatesMaterial').forEach(function (r) { var c = m.ref(m.get(r, 'RelatingMaterial')); m.refs(m.get(r, 'RelatedObjects')).forEach(function (o) { push(R.matOf, o.id, c); }); });
    if (m.has('IfcRelDeclares')) m.of('IfcRelDeclares').forEach(function (r) { var c = m.ref(m.get(r, 'RelatingContext')); m.refs(m.get(r, 'RelatedDefinitions')).forEach(function (o) { push(R.declares, c ? c.id : 0, o); }); });
    return (this._rel = R);
  };
  Model.prototype.typeOf = function (o) { var t = this.rel().typedBy.get(o.id); return t && t[0] || null; };
  Model.prototype.psetsOf = function (o) { // occurrence + type, zoals IDS en ILS dat lezen
    var m = this, out = [], seen = {};
    function add(p) { if (p && !seen[p.id]) { seen[p.id] = 1; out.push({ pset: p, inherited: false }); } }
    (m.rel().objPsets.get(o.id) || []).forEach(add);
    if (m.isA(o, 'IfcTypeObject')) m.refs(m.get(o, 'HasPropertySets')).forEach(add);
    var t = m.typeOf(o);
    if (t) {
      m.refs(m.get(t, 'HasPropertySets')).forEach(function (p) { if (!seen[p.id]) { seen[p.id] = 1; out.push({ pset: p, inherited: true }); } });
      (m.rel().objPsets.get(t.id) || []).forEach(function (p) { if (!seen[p.id]) { seen[p.id] = 1; out.push({ pset: p, inherited: true }); } });
    }
    return out;
  };
  Model.prototype.precision = function () {
    if (this._prec !== undefined) return this._prec;
    var m = this, p = 1e-5;
    m.of('IfcGeometricRepresentationContext', true).some(function (c) { var v = num(m.get(c, 'Precision')); if (isFinite(v) && v > 0) { p = v; return true; } return false; });
    return (this._prec = p);
  };
  Model.prototype.coords = function (pt) {
    var c = this.get(pt, 'Coordinates');
    return Array.isArray(c) ? c.map(num) : null;
  };
  Model.prototype.lengthScale = function () { // projecteenheid lengte -> meter
    if (this._ls !== undefined) return this._ls;
    var m = this, f = 1;
    var prj = m.of('IfcProject')[0];
    var ua = prj && m.ref(m.get(prj, 'UnitsInContext'));
    m.refs(ua && m.get(ua, 'Units')).forEach(function (u) {
      var ut = m.get(u, 'UnitType'); if (!ut || ut.e !== 'LENGTHUNIT') return;
      if (u.n === 'IfcSIUnit') { var pre = m.get(u, 'Prefix'); f = { MILLI: 1e-3, CENTI: 1e-2, DECI: 1e-1, KILO: 1e3 }[pre && pre.e] || 1; }
      else if (m.isA(u, 'IfcConversionBasedUnit')) { var cf = m.ref(m.get(u, 'ConversionFactor')); var vc = cf && num(m.get(cf, 'ValueComponent')); var uc = cf && m.ref(m.get(cf, 'UnitComponent')); var pre2 = uc && m.get(uc, 'Prefix'); if (isFinite(vc)) f = vc * ({ MILLI: 1e-3, CENTI: 1e-2, DECI: 1e-1, KILO: 1e3 }[pre2 && pre2.e] || 1); }
    });
    return (this._ls = f);
  };

  function curveDim(m, c, depth) {
    if (!c || depth > 20) return 3;
    var n = c.n || '';
    if (n === 'IfcPolyline') { var p = m.ref((m.get(c, 'Points') || [])[0]); var k = p ? m.coords(p) : null; return k ? k.length : 3; }
    if (n === 'IfcIndexedPolyCurve') { var pl = m.ref(m.get(c, 'Points')); return pl && /2D$/.test(pl.n) ? 2 : 3; }
    if (n === 'IfcTrimmedCurve') return curveDim(m, m.ref(m.get(c, 'BasisCurve')), depth + 1);
    if (n === 'IfcLine') { var q = m.ref(m.get(c, 'Pnt')); var kk = q ? m.coords(q) : null; return kk ? kk.length : 3; }
    if (m.isA(c, 'IfcConic')) { var pos = m.ref(m.get(c, 'Position')); return pos && pos.n === 'IfcAxis2Placement2D' ? 2 : 3; }
    if (m.isA(c, 'IfcCompositeCurve')) { var sg = m.ref((m.get(c, 'Segments') || [])[0]); if (sg && sg.n === 'IfcCurveSegment') { var pl2 = m.ref(m.get(sg, 'Placement')); return pl2 && pl2.n === 'IfcAxis2Placement2D' ? 2 : 3; } return curveDim(m, sg && m.ref(m.get(sg, 'ParentCurve')), depth + 1); }
    if (m.isA(c, 'IfcBSplineCurve')) { var cp = m.ref((m.get(c, 'ControlPointsList') || [])[0]); var k3 = cp ? m.coords(cp) : null; return k3 ? k3.length : 3; }
    if (n === 'IfcOffsetCurve2D') return 2;
    if (n === 'IfcOffsetCurve3D') return 3;
    if (n === 'IfcPcurve' || n === 'IfcSurfaceCurve' || m.isA(c, 'IfcSurfaceCurve')) return 3;
    return 3;
  }

  /* ------------------------------------------------------------------ resultaten */
  function Results() { this.list = []; this.map = {}; }
  Results.prototype.rule = function (code, title, cat, sev, info) {
    var r = this.map[code];
    if (r) return r;
    r = { code: code, title: title, cat: cat, sev: sev, info: info || '', checked: 0, fails: 0, examples: [] };
    r.check = function (n) { r.checked += n || 1; };
    r.fail = function (msg) { r.fails++; if (r.examples.length < 25) r.examples.push(msg); };
    this.map[code] = r; this.list.push(r);
    return r;
  };

  /* ------------------------------------------------------------------ checker */
  function createChecker(schemaJson, rulesData) {
    var SCH = { IFC2X3: new E.Schema(schemaJson.IFC2X3), IFC4: new E.Schema(schemaJson.IFC4), IFC4X3: schemaJson.IFC4X3 ? new E.Schema(schemaJson.IFC4X3) : null };
    var RD = rulesData;

    function load(text) {
      var parsed = E.parseStep(text);
      var ids = (parsed.header.FILE_SCHEMA && parsed.header.FILE_SCHEMA[0] || []).map(function (x) { return (sval(x) || '').toUpperCase(); });
      var sid = ids[0] || '';
      var skey = sid === 'IFC2X3' ? 'IFC2X3' : sid === 'IFC4' ? 'IFC4' : /^IFC4X3/.test(sid) ? 'IFC4X3' : null;
      if (!skey) return { parsed: parsed, sid: sid, model: null };
      return { parsed: parsed, sid: sid, model: new Model(parsed, SCH[skey], skey) };
    }

    function validate(text, opts) {
      opts = opts || {};
      var progress = opts.onProgress || function () {};
      var t0 = Date.now();
      var res = new Results();
      var out = { results: res.list, sid: null, schema: null, counts: {}, header: {}, seconds: 0 };
      // --- syntax
      var syn = res.rule('SYN', 'STEP-syntax (ISO 10303-21)', 'Syntaxis', 'fout', 'Het bestand moet een geldig STEP Physical File zijn.');
      var L;
      progress('Syntax controleren…', 0.1);
      try { L = load(text); syn.check(); }
      catch (e) { syn.check(); syn.fail(e.message + (e.lineText ? ' — ' + e.lineText.trim().slice(0, 120) : '')); out.fatal = 'syntax'; out.seconds = (Date.now() - t0) / 1000; return finish(); }
      var P = L.parsed, h = P.header;
      out.sid = L.sid;
      if (P.dupIds.length) { syn.fail('Dubbele instantienummers: #' + P.dupIds.slice(0, 10).join(', #')); }
      // --- header
      var hdr = res.rule('HDR', 'Header-sectie', 'Syntaxis', 'fout', 'FILE_DESCRIPTION, FILE_NAME en FILE_SCHEMA moeten aanwezig zijn.');
      hdr.check();
      ['FILE_DESCRIPTION', 'FILE_NAME', 'FILE_SCHEMA'].forEach(function (k) { if (!h[k]) hdr.fail(k + ' ontbreekt of is onleesbaar'); });
      if (h.FILE_DESCRIPTION) {
        var desc = (h.FILE_DESCRIPTION[0] || []).map(sval);
        out.header.description = desc;
        var mvd = desc.map(function (d) { var mm = /ViewDefinition\s*\[([^\]]*)\]/i.exec(d || ''); return mm ? mm[1] : null; }).filter(Boolean)[0];
        out.header.mvd = mvd || null;
        var il = sval(h.FILE_DESCRIPTION[1]);
        if (il !== '2;1') hdr.fail("Implementatieniveau is '" + il + "', verwacht '2;1'");
      }
      if (h.FILE_NAME) { out.header.name = sval(h.FILE_NAME[0]); out.header.system = sval(h.FILE_NAME[5]); out.header.preprocessor = sval(h.FILE_NAME[4]); out.header.timestamp = sval(h.FILE_NAME[1]); }
      // --- IFC101
      var r101 = res.rule('IFC101', 'Alleen officiële IFC-versies', 'Normatieve regels', 'fout', "FILE_SCHEMA moet 'IFC2X3', 'IFC4' of 'IFC4X3_ADD2' zijn.");
      r101.check();
      if (['IFC2X3', 'IFC4', 'IFC4X3_ADD2'].indexOf(L.sid) < 0) r101.fail("Schema-identificatie '" + L.sid + "' is geen officiële versie");
      if (!L.model) { out.fatal = 'schema'; out.seconds = (Date.now() - t0) / 1000; return finish(); }
      var m = L.model, S = m.S, sk = m.skey;
      out.schema = sk;
      out.counts.instances = P.model.size;
      progress('Schema controleren…', 0.25);
      schemaChecks(m, res);
      progress('WHERE-regels…', 0.5);
      whereRules(m, res);
      progress('Normatieve regels…', 0.65);
      normativeRules(m, res, out);
      progress('Klaar', 1);
      out.seconds = (Date.now() - t0) / 1000;
      return finish();
      function finish() {
        res.list.forEach(function (r) { r.status = r.checked === 0 ? 'nvt' : r.fails ? 'fail' : 'pass'; });
        out.summary = {
          errors: res.list.filter(function (r) { return r.status === 'fail' && r.sev === 'fout'; }).length,
          warnings: res.list.filter(function (r) { return r.status === 'fail' && r.sev === 'waarschuwing'; }).length,
          passed: res.list.filter(function (r) { return r.status === 'pass'; }).length,
          na: res.list.filter(function (r) { return r.status === 'nvt'; }).length
        };
        out.model = L && L.model ? L.model : null;
        return out;
      }
    }

    /* ---------------------------------------------- schema */
    function schemaChecks(m, res) {
      var S = m.S;
      var rEnt = res.rule('SCH-ENT', 'Entiteiten bestaan in het schema en zijn niet abstract', 'Schema', 'fout');
      var rAttr = res.rule('SCH-ATTR', 'Aantal attributen per entiteit', 'Schema', 'fout');
      var rVal = res.rule('SCH-VAL', 'Attribuutwaarden: verplicht/optioneel, typen, enumeraties, verwijzingen', 'Schema', 'fout');
      var rDang = res.rule('SCH-REF', 'Verwijzingen naar bestaande instanties', 'Schema', 'fout');
      var rInv = res.rule('SCH-INV', 'Kardinaliteit van inverse relaties', 'Schema', 'fout');
      var rUni = res.rule('SCH-UNIQ', 'GlobalId uniek (IfcRoot UR1)', 'Schema', 'fout');
      var rTyp = res.rule('SCH-TYPEWR', 'WHERE-regels van gedefinieerde typen (bv. IfcPositiveLengthMeasure > 0)', 'Schema', 'fout', S.name === 'IFC4X3_ADD2' ? 'Voor IFC4.3 zijn de regels van IFC4 gebruikt (gelijke typen).' : '');
      var ranges = (RD.express[m.skey === 'IFC4X3' ? 'IFC4' : m.skey] || {}).ranges || {};
      m.unknown.forEach(function (inst) { rEnt.check(); rEnt.fail('#' + inst.id + ' ' + inst.type + ' bestaat niet in ' + S.name); });
      var refIn = new Map();
      function err(rule, inst, a, msg) { rule.fail('#' + inst.id + ' ' + inst.n + (a ? '.' + a : '') + ': ' + msg); }
      function chk(v, te, inst, a, depth) {
        if (Array.isArray(te)) {
          if (!Array.isArray(v)) return 'geen lijst';
          if (v.length < te[2]) return 'te weinig elementen (' + v.length + ', minimaal ' + te[2] + ')';
          if ((te[0] === 'SET') && v.length > 1) { var seen = {}; for (var k0 = 0; k0 < v.length; k0++) if (v[k0] && v[k0].r !== undefined) { if (seen[v[k0].r]) return 'dubbel element #' + v[k0].r + ' in SET'; seen[v[k0].r] = 1; } }
          for (var k = 0; k < v.length; k++) { if (v[k] === null) return 'lege waarde ($) in lijst'; var e = chk(v[k], te[1], inst, a, depth + 1); if (e) return e; }
          return null;
        }
        switch (te) {
          case 'REAL': return v.n !== undefined ? null : 'geen REAL';
          case 'NUMBER': return v.n !== undefined ? null : 'geen NUMBER';
          case 'INTEGER': return v.n !== undefined && !/[.eE]/.test(v.n) ? null : 'geen INTEGER';
          case 'STRING': return v.s !== undefined ? null : 'geen STRING';
          case 'BOOLEAN': return v.e === 'T' || v.e === 'F' ? null : 'geen BOOLEAN (.T./.F.)';
          case 'LOGICAL': return v.e === 'T' || v.e === 'F' || v.e === 'U' ? null : 'geen LOGICAL';
          case 'BINARY': return v.b !== undefined ? null : 'geen BINARY';
        }
        var T = S.types[te];
        if (T) {
          if (T.k === 'enum') return v.e !== undefined && T.v.indexOf(v.e) >= 0 ? null : 'ongeldige enumeratie ' + ser(v) + ' voor ' + te;
          if (T.k === 'def') {
            if (v.t !== undefined) return 'getypeerde waarde ' + v.t + ' niet toegestaan (verwacht ' + te + ')';
            var e2 = chk(v, T.t, inst, a, depth + 1);
            if (!e2) typeRules(te, v, inst, a);
            return e2;
          }
          var F = S.flat(te);
          if (v.r !== undefined) {
            var tg = m.M.get(v.r);
            if (!tg) return 'verwijzing naar ontbrekend #' + v.r;
            if (!tg.n) return null;
            return F.ents.some(function (en) { return S.isSub(tg.n, en); }) ? null : tg.n + ' niet toegestaan in ' + te;
          }
          if (v.t !== undefined) {
            var tn = S.typeUpper[v.t];
            if (!tn || !F.types[tn]) return v.t + ' niet toegestaan in ' + te;
            var e3 = chk(v.v, tn, inst, a, depth + 1);
            return e3;
          }
          if (v.e !== undefined) { for (var tt in F.types) if (S.types[tt].k === 'enum' && S.types[tt].v.indexOf(v.e) >= 0) return null; }
          return 'ongetypeerde waarde in select ' + te;
        }
        if (S.ents[te]) {
          if (v.r === undefined) return 'verwacht verwijzing naar ' + te;
          var t2 = m.M.get(v.r);
          if (!t2) return 'verwijzing naar ontbrekend #' + v.r;
          if (!t2.n) return null;
          return S.isSub(t2.n, te) ? null : t2.n + ' is geen ' + te;
        }
        return 'onbekend type ' + te;
      }
      function typeRules(te, v, inst, a) {
        var rules = ranges[te]; if (!rules) return;
        var x = v.n !== undefined ? parseFloat(v.n) : sval(v);
        rTyp.check();
        rules.forEach(function (r) {
          var ok = true;
          if (r[1] === 'cmp') ok = r[2] === '>' ? x > r[3] : x >= r[3];
          else if (r[1] === 'range') ok = (r[3] === '<=' ? r[2] <= x : r[2] < x) && (r[4] === '<=' ? x <= r[5] : x < r[5]);
          else if (r[1] === 'in') ok = r[2].indexOf(x) >= 0;
          if (!ok) err(rTyp, inst, a, te + '.' + r[0] + ' geschonden (waarde ' + ser(v) + ')');
        });
      }
      function collect(v, id, an) {
        if (!v) return;
        if (Array.isArray(v)) { for (var k = 0; k < v.length; k++) collect(v[k], id, an); return; }
        if (v.r !== undefined) { var l = refIn.get(v.r); if (!l) refIn.set(v.r, l = []); l.push([id, an]); }
        else if (v.t !== undefined) collect(v.v, id, an);
      }
      function dangling(v, inst) {
        if (!v) return;
        if (Array.isArray(v)) { v.forEach(function (x) { dangling(x, inst); }); return; }
        if (v.r !== undefined) { rDang.check(); if (!m.M.has(v.r)) rDang.fail('#' + inst.id + ' verwijst naar niet-bestaande #' + v.r); }
        else if (v.t !== undefined) dangling(v.v, inst);
      }
      var guids = new Map();
      m.M.forEach(function (inst) {
        dangling(inst.args, inst);
        if (!inst.n) return;
        rEnt.check();
        if (S.ents[inst.n].a) rEnt.fail('#' + inst.id + ' ' + inst.n + ' is abstract en mag niet als instantie voorkomen');
        var attrs = S.attrs(inst.n);
        rAttr.check();
        if (attrs.length !== inst.args.length) { rAttr.fail('#' + inst.id + ' ' + inst.n + ': ' + inst.args.length + ' attributen, verwacht ' + attrs.length); return; }
        for (var j = 0; j < attrs.length; j++) {
          var a = attrs[j], v = inst.args[j];
          collect(v, inst.id, a.name);
          rVal.check();
          if (a.derived) { if (v !== DERIVED) err(rVal, inst, a.name, 'afgeleid attribuut moet * zijn'); continue; }
          if (v === DERIVED) { err(rVal, inst, a.name, '* is alleen toegestaan voor afgeleide attributen'); continue; }
          if (v === null) { if (!a.opt) err(rVal, inst, a.name, 'verplicht attribuut is leeg ($)'); continue; }
          var e = chk(v, a.type, inst, a.name, 0);
          if (e) err(rVal, inst, a.name, e);
        }
        if (S.isSub(inst.n, 'IfcRoot')) {
          var g = sval(inst.args[0]);
          rUni.check();
          if (g !== null) { var prev = guids.get(g); if (prev) rUni.fail("GlobalId '" + g + "' komt dubbel voor: #" + prev + ' en #' + inst.id); else guids.set(g, inst.id); }
        }
      });
      // inverse kardinaliteit
      var invCache = {};
      function invsOf(n) {
        if (invCache[n]) return invCache[n];
        var l = [], x = n;
        while (x) { (S.ents[x].inv || []).forEach(function (iv) { if (iv[3] > 0 || iv[4] >= 0) l.push(iv); }); x = S.ents[x].s; }
        return (invCache[n] = l);
      }
      m.M.forEach(function (inst) {
        if (!inst.n) return;
        var ivs = invsOf(inst.n); if (!ivs.length) return;
        var ins = refIn.get(inst.id) || [];
        ivs.forEach(function (iv) {
          rInv.check();
          var c = 0, seen = {};
          for (var k = 0; k < ins.length; k++) { var src = m.M.get(ins[k][0]); if (ins[k][1] === iv[2] && src && src.n && S.isSub(src.n, iv[1]) && !seen[src.id]) { seen[src.id] = 1; c++; } }
          var hi = iv[4];
          if (c < iv[3] || (hi >= 0 && c > hi)) rInv.fail('#' + inst.id + ' ' + inst.n + '.' + iv[0] + ': ' + c + '× ' + iv[1] + ', toegestaan ' + iv[3] + '..' + (hi < 0 ? '?' : hi));
        });
      });
      m._refIn = refIn;
    }

    /* ---------------------------------------------- WHERE-regels (geselecteerd) */
    function whereRules(m, res) {
      var S = m.S, sk = m.skey, X = RD.express[sk === 'IFC4X3' ? 'IFC4' : sk] || {};
      var note43 = sk === 'IFC4X3' ? 'Voor IFC4.3 overgenomen van de gelijknamige IFC4-regel.' : '';
      var cat = 'WHERE-regels', sev = 'fout';
      // IfcShapeRepresentation
      var rRep = res.rule('WR-SHAPEREP', 'IfcShapeRepresentation: RepresentationType past bij de items (IfcShapeRepresentationTypes)', cat, sev);
      var rRepCtx = res.rule('WR-SHAPECTX', 'IfcShapeRepresentation: context is een IfcGeometricRepresentationContext, type (en id) aanwezig', cat, sev);
      var TABLE = sk === 'IFC2X3' ? {
        Curve2D: function (it) { return m.isA(it, 'IfcCurve') && curveDim(m, it, 0) === 2; },
        Annotation2D: function (it) { return ['IfcPoint', 'IfcCurve', 'IfcGeometricCurveSet', 'IfcAnnotationFillArea', 'IfcDefinedSymbol', 'IfcTextLiteral', 'IfcDraughtingCallout'].filter(function (c) { return m.isA(it, c); }).length === 1; },
        GeometricSet: function (it) { return ['IfcGeometricSet', 'IfcPoint', 'IfcCurve', 'IfcSurface'].some(function (c) { return m.isA(it, c); }); },
        GeometricCurveSet: 'gcs',
        SurfaceModel: function (it) { return ['IfcShellBasedSurfaceModel', 'IfcFaceBasedSurfaceModel', 'IfcFacetedBrep', 'IfcFacetedBrepWithVoids'].some(function (c) { return m.isA(it, c); }); },
        SolidModel: function (it) { return m.isA(it, 'IfcSolidModel'); },
        SweptSolid: function (it) { return m.isA(it, 'IfcSweptAreaSolid'); },
        CSG: function (it) { return m.isA(it, 'IfcBooleanResult'); },
        Clipping: function (it) { return m.isA(it, 'IfcBooleanClippingResult'); },
        AdvancedSweptSolid: function (it) { return m.isA(it, 'IfcSurfaceCurveSweptAreaSolid') || m.isA(it, 'IfcSweptDiskSolid'); },
        Brep: function (it) { return m.isA(it, 'IfcFacetedBrep') || m.isA(it, 'IfcFacetedBrepWithVoids'); },
        BoundingBox: 'bbox', SectionedSpine: function (it) { return m.isA(it, 'IfcSectionedSpine'); },
        MappedRepresentation: function (it) { return m.isA(it, 'IfcMappedItem'); }
      } : {
        Point: function (it) { return m.isA(it, 'IfcPoint'); },
        PointCloud: function (it) { return m.isA(it, 'IfcCartesianPointList3D'); },
        Curve: function (it) { return m.isA(it, 'IfcCurve'); },
        Curve2D: function (it) { return m.isA(it, 'IfcCurve') && curveDim(m, it, 0) === 2; },
        Curve3D: function (it) { return m.isA(it, 'IfcCurve') && curveDim(m, it, 0) === 3; },
        Surface: function (it) { return m.isA(it, 'IfcSurface'); },
        Surface2D: function (it) { return m.isA(it, 'IfcSurface'); },
        Surface3D: function (it) { return m.isA(it, 'IfcSurface'); },
        FillArea: function (it) { return m.isA(it, 'IfcAnnotationFillArea'); },
        Text: function (it) { return m.isA(it, 'IfcTextLiteral'); },
        AdvancedSurface: function (it) { return m.isA(it, 'IfcBSplineSurface'); },
        Annotation2D: function (it) { return ['IfcPoint', 'IfcCurve', 'IfcGeometricCurveSet', 'IfcAnnotationFillArea', 'IfcTextLiteral'].filter(function (c) { return m.isA(it, c); }).length === 1; },
        GeometricSet: function (it) { return ['IfcGeometricSet', 'IfcPoint', 'IfcCurve', 'IfcSurface'].some(function (c) { return m.isA(it, c); }); },
        GeometricCurveSet: 'gcs',
        Tessellation: function (it) { return m.isA(it, 'IfcTessellatedItem'); },
        SurfaceOrSolidModel: function (it) { return ['IfcTessellatedItem', 'IfcShellBasedSurfaceModel', 'IfcFaceBasedSurfaceModel', 'IfcSolidModel'].some(function (c) { return m.isA(it, c); }); },
        SurfaceModel: function (it) { return ['IfcTessellatedItem', 'IfcShellBasedSurfaceModel', 'IfcFaceBasedSurfaceModel'].some(function (c) { return m.isA(it, c); }); },
        SolidModel: function (it) { return m.isA(it, 'IfcSolidModel'); },
        SweptSolid: function (it) { return (m.isA(it, 'IfcExtrudedAreaSolid') || m.isA(it, 'IfcRevolvedAreaSolid')) && !m.isA(it, 'IfcExtrudedAreaSolidTapered') && !m.isA(it, 'IfcRevolvedAreaSolidTapered'); },
        AdvancedSweptSolid: function (it) { return m.isA(it, 'IfcSweptAreaSolid') || m.isA(it, 'IfcSweptDiskSolid'); },
        CSG: function (it) { return m.isA(it, 'IfcBooleanResult') || m.isA(it, 'IfcCsgPrimitive3D') || m.isA(it, 'IfcCsgSolid'); },
        Clipping: function (it) { return m.isA(it, 'IfcCsgSolid') || m.isA(it, 'IfcBooleanClippingResult'); },
        Brep: function (it) { return m.isA(it, 'IfcFacetedBrep'); },
        AdvancedBrep: function (it) { return m.isA(it, 'IfcManifoldSolidBrep'); },
        BoundingBox: 'bbox', SectionedSpine: function (it) { return m.isA(it, 'IfcSectionedSpine'); },
        LightSource: function (it) { return m.isA(it, 'IfcLightSource'); },
        MappedRepresentation: function (it) { return m.isA(it, 'IfcMappedItem'); }
      };
      m.of('IfcShapeRepresentation').forEach(function (rep) {
        var rt = m.str(rep, 'RepresentationType'), items = m.refs(m.get(rep, 'Items'));
        rRepCtx.check();
        var ctx = m.ref(m.get(rep, 'ContextOfItems'));
        if (ctx && !m.isA(ctx, 'IfcGeometricRepresentationContext')) rRepCtx.fail(m.label(rep) + ': ContextOfItems is geen IfcGeometricRepresentationContext');
        if (!rt) rRepCtx.fail(m.label(rep) + ': RepresentationType ontbreekt');
        if (sk !== 'IFC2X3' && !m.str(rep, 'RepresentationIdentifier')) rRepCtx.fail(m.label(rep) + ': RepresentationIdentifier ontbreekt (HasRepresentationIdentifier)');
        if (!rt) return;
        var f = TABLE[rt];
        if (!f) return; // OTHERWISE -> onbepaald
        rRep.check();
        var ok;
        if (f === 'bbox') ok = items.length === 1 && m.isA(items[0], 'IfcBoundingBox');
        else if (f === 'gcs') {
          var cnt = items.filter(function (it) { return ['IfcGeometricCurveSet', 'IfcGeometricSet', 'IfcPoint', 'IfcCurve'].some(function (c) { return m.isA(it, c); }); }).length;
          items.forEach(function (it) { if (m.isA(it, 'IfcGeometricSet') && m.refs(m.get(it, 'Elements')).some(function (e) { return m.isA(e, 'IfcSurface'); })) cnt--; });
          ok = cnt === items.length;
        } else ok = items.every(f);
        if (!ok) rRep.fail(m.label(rep) + " '" + rt + "' bevat " + items.map(function (i) { return i.n; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', '));
      });
      // IfcDirection
      var rDir = res.rule('WR-DIRECTION', 'IfcDirection: lengte groter dan 0 (MagnitudeGreaterZero / WR1)', cat, sev);
      m.of('IfcDirection').forEach(function (d) { rDir.check(); var c = (m.get(d, 'DirectionRatios') || []).map(num); if (!c.some(function (x) { return x !== 0; })) rDir.fail(m.label(d) + ': nulvector'); });
      // IfcAxis2Placement3D
      var rAx = res.rule('WR-AXIS3D', 'IfcAxis2Placement3D: 3D, Axis en RefDirection beide of geen, niet evenwijdig', cat, sev);
      m.of('IfcAxis2Placement3D').forEach(function (a) {
        rAx.check();
        var loc = m.ref(m.get(a, 'Location')), ax = m.ref(m.get(a, 'Axis')), rd = m.ref(m.get(a, 'RefDirection'));
        var lc = loc && loc.n === 'IfcCartesianPoint' ? m.coords(loc) : null;
        if (lc && lc.length !== 3) rAx.fail(m.label(a) + ': Location is niet 3D');
        if (!!ax !== !!rd) rAx.fail(m.label(a) + ': Axis en RefDirection moeten beide of geen van beide aanwezig zijn');
        if (ax && rd) {
          var u = (m.get(ax, 'DirectionRatios') || []).map(num), v = (m.get(rd, 'DirectionRatios') || []).map(num);
          if (u.length !== 3 || v.length !== 3) rAx.fail(m.label(a) + ': Axis/RefDirection niet 3D');
          else { var cx = u[1] * v[2] - u[2] * v[1], cy = u[2] * v[0] - u[0] * v[2], cz = u[0] * v[1] - u[1] * v[0]; if (Math.sqrt(cx * cx + cy * cy + cz * cz) < 1e-12) rAx.fail(m.label(a) + ': Axis en RefDirection zijn evenwijdig'); }
        }
      });
      // polyline / polyloop dimensie
      var rDim = res.rule('WR-SAMEDIM', 'IfcPolyline/IfcPolyLoop: alle punten zelfde dimensie', cat, sev);
      [['IfcPolyline', 'Points'], ['IfcPolyLoop', 'Polygon']].forEach(function (p) {
        m.of(p[0]).forEach(function (pl) { rDim.check(); var d = m.refs(m.get(pl, p[1])).map(function (pt) { var c = m.coords(pt); return c ? c.length : 0; }); if (d.some(function (x) { return x !== d[0]; })) rDim.fail(m.label(pl) + ': gemengde 2D/3D punten'); });
      });
      // extrusie
      var rExt = res.rule('WR-EXTRUSION', 'IfcExtrudedAreaSolid: extrusierichting niet in het profielvlak (ValidExtrusionDirection)', cat, sev);
      m.of('IfcExtrudedAreaSolid').forEach(function (x) { rExt.check(); var d = m.ref(m.get(x, 'ExtrudedDirection')); var c = d ? (m.get(d, 'DirectionRatios') || []).map(num) : null; if (c && c.length === 3 && Math.abs(c[2]) < 1e-12) rExt.fail(m.label(x) + ': ExtrudedDirection ligt in het XY-vlak'); });
      var rSw = res.rule('WR-SWEPTAREA', 'IfcSweptAreaSolid: profiel is van type AREA', cat, sev);
      m.of('IfcSweptAreaSolid').forEach(function (x) { rSw.check(); var p = m.ref(m.get(x, 'SweptArea')); var pt = p && m.get(p, 'ProfileType'); if (pt && pt.e !== 'AREA') rSw.fail(m.label(x) + ': SweptArea heeft ProfileType .' + pt.e + '.'); });
      // property set
      var rPs = res.rule('WR-PSETNAMES', 'IfcPropertySet: naam aanwezig en unieke propertynamen', cat, sev);
      m.of('IfcPropertySet').forEach(function (ps) {
        rPs.check();
        if (sk !== 'IFC2X3' && !m.str(ps, 'Name')) rPs.fail(m.label(ps) + ': Name ontbreekt (ExistsName)');
        var names = {}; m.refs(m.get(ps, 'HasProperties')).forEach(function (p) { var n = m.str(p, 'Name'); if (names[n]) rPs.fail(m.label(ps) + ": property '" + n + "' komt dubbel voor"); names[n] = 1; });
      });
      // aggregatie / containment
      var rSelf = res.rule('WR-NOSELFREF', 'IfcRelAggregates/IfcRelNests: geen verwijzing naar zichzelf (NoSelfReference)', cat, sev);
      ['IfcRelAggregates', 'IfcRelNests'].forEach(function (rn) { if (!m.has(rn)) return; m.of(rn).forEach(function (r) { rSelf.check(); var p = m.get(r, 'RelatingObject'); if (p && (m.get(r, 'RelatedObjects') || []).some(function (x) { return x.r === p.r; })) rSelf.fail(m.label(r) + ': RelatingObject komt voor in RelatedObjects'); }); });
      var rCont = res.rule('WR-CONTAINS', 'IfcRelContainedInSpatialStructure: geen ruimtelijke structuurelementen als RelatedElements (WR31)', cat, sev);
      m.of('IfcRelContainedInSpatialStructure').forEach(function (r) { rCont.check(); m.refs(m.get(r, 'RelatedElements')).forEach(function (e) { if (m.isA(e, 'IfcSpatialStructureElement')) rCont.fail(m.label(r) + ': bevat ' + m.label(e)); }); });
      // plaatsing voor shape representation
      var rPl = res.rule('WR-PLACEMENT', 'IfcProduct: ObjectPlacement aanwezig bij een vormrepresentatie (PlacementForShapeRepresentation)', cat, sev);
      m.of('IfcProduct').forEach(function (p) { var rep = m.ref(m.get(p, 'Representation')); if (!rep) return; rPl.check(); if (m.isA(rep, 'IfcProductDefinitionShape') && !m.get(p, 'ObjectPlacement')) rPl.fail(m.label(p) + ': heeft vorm maar geen ObjectPlacement'); });
      // PredefinedType USERDEFINED
      var rPdt = res.rule('WR-PREDEFINED', 'USERDEFINED vereist ObjectType/ElementType (CorrectPredefinedType)', cat, sev, note43);
      var pdt = X.pdt || {};
      m.M.forEach(function (inst) {
        if (!inst.n) return;
        var x = inst.n, def = null;
        while (x && !def) { def = pdt[x]; x = S.ents[x] && S.ents[x].s; }
        if (!def) return;
        var v = m.get(inst, def[1]); if (v === undefined) return;
        rPdt.check();
        if (v && v.e === 'USERDEFINED') { var o = m.get(inst, def[2]); if (!o || (o.s !== undefined && !sval(o))) rPdt.fail(m.label(inst) + ': ' + def[1] + ' = .USERDEFINED. maar ' + def[2] + ' is leeg (' + def[0] + ')'); }
      });
      // CorrectTypeAssigned
      if (sk !== 'IFC2X3') {
        var rTy = res.rule('WR-TYPEASSIGNED', 'Type-object hoort bij de klasse (CorrectTypeAssigned)', cat, sev, note43);
        var typed = X.typed || {};
        m.of('IfcObject').forEach(function (o) {
          var t = m.typeOf(o); if (!t) return;
          var x = o.n, def = null;
          while (x && !def) { def = typed[x]; x = S.ents[x] && S.ents[x].s; }
          if (!def) return;
          var want = S.upper[def[1]]; if (!want) return;
          rTy.check();
          if (!m.isA(t, want)) rTy.fail(m.label(o) + ': getypeerd door ' + t.n + ', verwacht ' + want);
        });
        var rCa = res.rule('WR-CHANGEACTION', 'IfcOwnerHistory: ChangeAction past bij LastModifiedDate (CorrectChangeAction)', cat, sev);
        m.of('IfcOwnerHistory').forEach(function (oh) {
          rCa.check();
          var lm = m.get(oh, 'LastModifiedDate'), ca = m.get(oh, 'ChangeAction');
          if (!lm && ca && ['NOTDEFINED', 'NOCHANGE'].indexOf(ca.e) < 0) rCa.fail(m.label(oh) + ': ChangeAction .' + ca.e + '. zonder LastModifiedDate');
        });
        var rSp = res.rule('WR-SINGLEPROJECT', 'Hooguit één IfcProject (globale regel IfcSingleProjectInstance)', cat, sev);
        rSp.check(); if (m.of('IfcProject').length > 1) rSp.fail(m.of('IfcProject').length + ' instanties van IfcProject');
      } else {
        var rTd = res.rule('WR-TYPEDBY', 'IfcObject: hooguit één type via IfcRelDefinesByType (WR1)', cat, sev);
        m.of('IfcObject').forEach(function (o) { var t = m.rel().typedBy.get(o.id); if (!t) return; rTd.check(); if (t.length > 1) rTd.fail(m.label(o) + ': ' + t.length + ' typen'); });
      }
    }

    /* ---------------------------------------------- normatieve regels en praktijk (buildingSMART) */
    function normativeRules(m, res, out) {
      var S = m.S, sk = m.skey, R = m.rel(), prec = m.precision();
      var NR = 'Normatieve regels', PR = 'Praktijkregels';
      var is4 = sk !== 'IFC2X3', is43 = sk === 'IFC4X3';
      function rule(code, title, cat, sev, info) { return res.rule(code, title, cat || NR, sev || 'fout', info); }
      function emptyVal(v) { return v === null || v === undefined || (v && v.s !== undefined && sval(v) === ''); }

      // IFC102 verouderde entiteiten
      var dep = RD.deprecated[sk] || { entities: [], attrs: [], values: [], explicit: [] };
      var r102 = rule('IFC102', 'Geen verouderde (deprecated) entiteiten, attributen of waarden');
      r102.check();
      dep.entities.concat(dep.explicit).forEach(function (en) { var l = m.of(en, true); if (l.length) r102.fail(l.length + '× ' + en + ' (verouderd), bv. #' + l[0].id); });
      dep.attrs.forEach(function (p) { if (!m.has(p[0])) return; m.of(p[0]).forEach(function (i) { var v = m.get(i, p[1]); if (v !== undefined && !emptyVal(v)) r102.fail(m.label(i) + ': verouderd attribuut ' + p[1] + ' is gevuld'); }); });
      dep.values.forEach(function (p) { if (!m.has(p[0])) return; m.of(p[0], true).forEach(function (i) { var v = m.get(i, p[1]); if (v && v.e && p[2].indexOf(v.e) >= 0) r102.fail(m.label(i) + ': verouderde waarde ' + p[1] + ' = .' + v.e + '.'); }); });
      if (is43) m.of('IfcShapeRepresentation').forEach(function (rep) { if (m.str(rep, 'RepresentationType') === 'PointCloud') r102.fail(m.label(rep) + ": RepresentationType 'PointCloud' is verouderd"); });
      m.of('IfcPropertySet').forEach(function (p) { if (m.str(p, 'Name') === 'Pset_Draughting') r102.fail(m.label(p) + ': Pset_Draughting is verouderd'); });

      // PJS003 GUID
      var r003 = rule('PJS003', 'GlobalId: 22 tekens uit de officiële tekenset, eerste teken 0–3');
      m.of('IfcRoot').forEach(function (i) { r003.check(); var g = sval(i.args[0]); if (g === null || !GUIDCH.test(g)) r003.fail(m.label(i) + ": ongeldige GlobalId '" + g + "'"); });
      // PJS101
      var r101p = rule('PJS101', 'Precies één IfcProject', PR, 'waarschuwing');
      r101p.check(); var np = m.of('IfcProject').length; if (np !== 1) r101p.fail(np + ' instanties van IfcProject');
      // PJS001 conversie-eenheden
      var r001 = rule('PJS001', 'Conversie-eenheden met juiste naam, factor en SI-basis');
      var prj = m.of('IfcProject')[0], ua = prj && m.ref(m.get(prj, 'UnitsInContext'));
      var SIP = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 1e1, DECI: 1e-1, CENTI: 1e-2, MILLI: 1e-3, MICRO: 1e-6, NANO: 1e-9, PICO: 1e-12 };
      var SIBASE = { AREAUNIT: 'SQUARE_METRE', LENGTHUNIT: 'METRE', VOLUMEUNIT: 'CUBIC_METRE', PLANEANGLEUNIT: 'RADIAN' };
      m.refs(ua && m.get(ua, 'Units')).forEach(function (u) {
        if (!m.isA(u, 'IfcConversionBasedUnit')) return;
        r001.check();
        var ut = m.get(u, 'UnitType'); ut = ut && ut.e; var nm = (m.str(u, 'Name') || '').toLowerCase();
        var defs = RD.convUnits.filter(function (d) { return d.u === ut; });
        var d = defs.filter(function (x) { return x.n === nm; })[0];
        if (SIBASE[ut] && !d) r001.fail(m.label(u) + ": naam '" + nm + "' niet in de tabel voor " + ut + ' (' + defs.map(function (x) { return x.n; }).join(', ') + ')');
        var cf = m.ref(m.get(u, 'ConversionFactor')), uc = cf && m.ref(m.get(cf, 'UnitComponent'));
        if (cf && uc && !m.isA(uc, 'IfcSIUnit')) r001.fail(m.label(u) + ': UnitComponent is geen IfcSIUnit');
        if (uc && m.isA(uc, 'IfcSIUnit') && SIBASE[ut]) { var un = m.get(uc, 'Name'); if (un && un.e !== SIBASE[ut]) r001.fail(m.label(u) + ': gebaseerd op ' + un.e + ', verwacht ' + SIBASE[ut]); }
        if (d && cf && uc && m.isA(uc, 'IfcSIUnit')) {
          var val = num(m.get(cf, 'ValueComponent')), pre = m.get(uc, 'Prefix');
          var exp = d.f * (SIP[d.p] || 1) / (SIP[pre && pre.e] || 1);
          if (ut === 'AREAUNIT' || ut === 'VOLUMEUNIT') exp = d.f; // tabel in SI zonder prefix
          if (!(Math.abs(val - exp) <= 1e-6 * Math.abs(exp))) r001.fail(m.label(u) + ': conversiefactor ' + val + ', verwacht ' + exp);
        }
      });
      // PJS002
      if (is4) {
        var r002 = rule('PJS002', 'Alleen toegestane definities gedeclareerd aan het project (IfcRelDeclares)');
        var allowed = RD.projectDecl[sk] || [];
        (m.of('IfcRelDeclares') || []).forEach(function (rd) {
          var c = m.ref(m.get(rd, 'RelatingContext')); if (!c || !m.isA(c, 'IfcProject')) return;
          m.refs(m.get(rd, 'RelatedDefinitions')).forEach(function (o) { r002.check(); if (!allowed.some(function (a) { return m.isA(o, a); })) r002.fail(m.label(o) + ' is aan het project gedeclareerd; alleen ' + allowed.join(', ')); });
        });
      }
      // OJT001
      if (is4) {
        var rOjt = rule('OJT001', 'Juist gebruik van PredefinedType bij object en type');
        m.of('IfcObject').forEach(function (o) {
          var pt = m.get(o, 'PredefinedType'); if (pt === undefined) return;
          var t = m.typeOf(o);
          if (!t && pt && pt.e === 'USERDEFINED') { rOjt.check(); if (emptyVal(m.get(o, 'ObjectType'))) rOjt.fail(m.label(o) + ': .USERDEFINED. zonder ObjectType'); }
          if (t) { var tp = m.get(t, 'PredefinedType'); if (tp && tp.e && tp.e.indexOf('NOTDEFINED') !== 0) { rOjt.check(); if (pt) rOjt.fail(m.label(o) + ': PredefinedType .' + pt.e + '. op het object terwijl het type .' + tp.e + '. vastlegt'); } }
        });
        m.of('IfcTypeObject').forEach(function (t) { var pt = m.get(t, 'PredefinedType'); if (pt && pt.e === 'USERDEFINED') { rOjt.check(); if (emptyVal(m.get(t, 'ElementType'))) rOjt.fail(m.label(t) + ': .USERDEFINED. zonder ElementType'); } });
      }
      // SPS001 (IFC2X3, CoordinationView 2.0)
      if (sk === 'IFC2X3' && /CoordinationView_V2\.0/i.test(out.header.mvd || '')) {
        var r1 = rule('SPS001', 'Basisopbouw: hooguit één IfcSite, minstens één IfcBuilding, gekoppeld aan site of project');
        r1.check();
        var sites = m.of('IfcSite'), blds = m.of('IfcBuilding');
        if (sites.length > 1) r1.fail(sites.length + ' instanties van IfcSite (maximaal 1)');
        if (!blds.length) r1.fail('Geen IfcBuilding');
        blds.forEach(function (b) { var p = (R.aggParent.get(b.id) || [])[0]; if (sites.length && !(p && m.isA(p, 'IfcSite'))) r1.fail(m.label(b) + ' is niet aan de IfcSite gekoppeld'); if (!sites.length && !(p && m.isA(p, 'IfcProject'))) r1.fail(m.label(b) + ' is niet aan het IfcProject gekoppeld'); });
      }
      // SPS002
      if (is4) {
        var r2 = rule('SPS002', 'Ruimtelijke opbouw volgens de compositietabel van buildingSMART');
        var comp = {}; RD.spatialComp.forEach(function (row) { (comp[row[0]] || (comp[row[0]] = [])).push(row[1]); });
        m.of('IfcSpatialElement').forEach(function (se) {
          var allowedP = comp[se.n]; if (!allowedP) return;
          r2.check();
          var p = (R.aggParent.get(se.id) || [])[0];
          if (!p) r2.fail(m.label(se) + ' is nergens in geaggregeerd (verwacht onder ' + allowedP.join('/') + ')');
          else if (!allowedP.some(function (a) { return S.ents[a] && m.isA(p, a) && (p.n === a || !comp[p.n] || a === p.n || S.isSub(p.n, a)); })) r2.fail(m.label(se) + ' onder ' + p.n + '; toegestaan: ' + allowedP.join(', '));
        });
        m.of('IfcProject').forEach(function (p) { r2.check(); if (R.aggParent.get(p.id)) r2.fail(m.label(p) + ' mag niet geaggregeerd zijn'); });
      }
      // SPS003 / SPS005 / SPS007
      var r3 = rule('SPS003', 'Geaggregeerde elementen niet ook ruimtelijk bevat');
      var r5 = rule('SPS005', 'Element heeft precies één ruimtelijke relatie (nest, aggregatie, containment, hechting, sparing)');
      var r7 = rule('SPS007', 'Ruimtelijke containment volgens het concept (IfcRelContainedInSpatialStructure)');
      m.of('IfcElement').forEach(function (e) {
        var dec = !!R.aggParent.get(e.id) || (sk === 'IFC2X3' && !!R.nestParent.get(e.id));
        var cont = !!R.contained.get(e.id);
        r3.check(); if (dec && cont) r3.fail(m.label(e) + ' is geaggregeerd én ruimtelijk bevat');
        var kinds = [is4 && !!R.nestParent.get(e.id), !!R.aggParent.get(e.id) || (sk === 'IFC2X3' && !!R.nestParent.get(e.id)), cont, !!R.adheres.get(e.id), !!R.voids.get(e.id)].filter(Boolean).length;
        r5.check(); if (kinds !== 1) r5.fail(m.label(e) + ': ' + kinds + ' ruimtelijke relaties (verwacht precies 1)');
        r7.check();
        if (!m.isA(e, 'IfcFeatureElement') && !dec && !cont) r7.fail(m.label(e) + ' is niet in de ruimtelijke structuur opgenomen');
        var ap = (R.aggParent.get(e.id) || [])[0];
        if (ap && m.isA(ap, 'IfcElement') && cont) r7.fail(m.label(e) + ' is onderdeel van ' + m.label(ap) + ' en mag niet zelf bevat zijn');
      });
      if (m.has('IfcGrid')) m.of('IfcGrid').forEach(function (g) { r7.check(); if (!R.contained.get(g.id)) r7.fail(m.label(g) + ' (raster) is niet ruimtelijk bevat'); });
      m.of('IfcAnnotation').forEach(function (a) { var np2 = (R.nestParent.get(a.id) || [])[0]; if (np2 && m.isA(np2, 'IfcAnnotation')) return; r7.check(); if (!R.contained.get(a.id)) r7.fail(m.label(a) + ' (annotatie) is niet ruimtelijk bevat'); });
      m.of('IfcProduct').forEach(function (p) { if (m.isA(p, 'IfcElement') || p.n === 'IfcGrid' || p.n === 'IfcAnnotation') return; if (!R.contained.get(p.id)) return; r7.check(); r7.fail(m.label(p) + ' is geen element en mag niet via IfcRelContainedInSpatialStructure bevat zijn'); });
      // BLT001/002
      if (is4) {
        var b1 = rule('BLT001', 'Deuren: UserDefinedOperationType alleen bij USERDEFINED; type bepaalt OperationType');
        var b2 = rule('BLT002', 'Ramen: UserDefinedPartitioningType alleen bij USERDEFINED; type bepaalt PartitioningType');
        [[b1, 'IfcDoor', 'OperationType', 'UserDefinedOperationType', 'IfcDoorType'], [b2, 'IfcWindow', 'PartitioningType', 'UserDefinedPartitioningType', 'IfcWindowType']].forEach(function (c) {
          m.of(c[1]).concat(m.of(c[4])).forEach(function (i) {
            var ud = m.get(i, c[3]), ot = m.get(i, c[2]);
            var typed = m.isA(i, 'IfcObject') && m.typeOf(i);
            if (!emptyVal(ud) && !typed) { c[0].check(); if (!(ot && ot.e === 'USERDEFINED')) c[0].fail(m.label(i) + ': ' + c[3] + ' gevuld maar ' + c[2] + ' is niet .USERDEFINED.'); }
            if (m.isA(i, c[1]) && typed && m.isA(typed, c[4])) { c[0].check(); if (ot) c[0].fail(m.label(i) + ': ' + c[2] + ' op de occurrence terwijl het type die vastlegt'); }
          });
        });
      }
      // GEM111 / GEM112 / GEM113
      var g111 = rule('GEM111', 'Geen dubbele punten in IfcPolyLoop/IfcPolyline; gesloten polyline sluit met hetzelfde punt');
      function dist(a, b) { var s = 0; for (var k = 0; k < Math.max(a.length, b.length); k++) { var d = (a[k] || 0) - (b[k] || 0); s += d * d; } return Math.sqrt(s); }
      function dupIn(cs, from, to) { for (var i = from; i < to; i++) for (var j = i + 1; j < to; j++) if (dist(cs[i], cs[j]) < prec) return [i, j]; return null; }
      m.of('IfcPolyLoop').forEach(function (pl) { g111.check(); var cs = m.refs(m.get(pl, 'Polygon')).map(function (p) { return m.coords(p) || []; }); if (cs.length > 400) return; var d = dupIn(cs, 0, cs.length); if (d) g111.fail(m.label(pl) + ': punten ' + (d[0] + 1) + ' en ' + (d[1] + 1) + ' vallen samen'); });
      m.of('IfcPolyline').forEach(function (pl) {
        g111.check(); var pr = m.get(pl, 'Points') || []; var cs = m.refs(pr).map(function (p) { return m.coords(p) || []; }); if (cs.length < 2 || cs.length > 400) return;
        var closed = dist(cs[0], cs[cs.length - 1]) < prec;
        var d = closed ? dupIn(cs, 0, cs.length - 1) : dupIn(cs, 0, cs.length);
        if (d) g111.fail(m.label(pl) + ': punten ' + (d[0] + 1) + ' en ' + (d[1] + 1) + ' vallen samen');
        if (closed && pr[0].r !== pr[pr.length - 1].r) g111.fail(m.label(pl) + ': gesloten, maar eerste en laatste punt zijn verschillende IfcCartesianPoint-instanties');
      });
      if (m.has('IfcIndexedPolyCurve')) {
        var g112 = rule('GEM112', 'Geen samenvallende opeenvolgende punten in IfcIndexedPolyCurve');
        var g113 = rule('GEM113', 'Bogen in IfcIndexedPolyCurve niet op drie colineaire punten');
        m.of('IfcIndexedPolyCurve').forEach(function (pc) {
          var pl = m.ref(m.get(pc, 'Points')); var cl = pl ? (m.get(pl, 'CoordList') || []).map(function (c) { return c.map(num); }) : [];
          var segs = m.get(pc, 'Segments'), seq = [];
          if (!segs) seq = cl.map(function (_, k) { return k + 1; });
          else segs.forEach(function (s) { var ix = (s.v || []).map(num); ix.forEach(function (x, k) { if (!seq.length || k > 0) seq.push(x); }); if (s.t === 'IFCARCINDEX' && ix.length === 3) { g113.check(); var a = cl[ix[0] - 1], b = cl[ix[1] - 1], c = cl[ix[2] - 1]; if (a && b && c) { var u = [b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0)], v = [c[0] - a[0], c[1] - a[1], (c[2] || 0) - (a[2] || 0)]; var cr = Math.sqrt(Math.pow(u[1] * v[2] - u[2] * v[1], 2) + Math.pow(u[2] * v[0] - u[0] * v[2], 2) + Math.pow(u[0] * v[1] - u[1] * v[0], 2)); var lv = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; if (cr / lv < prec) g113.fail(m.label(pc) + ': boog ' + ix.join(',') + ' op colineaire punten'); } } });
          g112.check();
          for (var k = 1; k < seq.length; k++) { var p1 = cl[seq[k - 1] - 1], p2 = cl[seq[k] - 1]; if (p1 && p2 && dist(p1, p2) < prec) { g112.fail(m.label(pc) + ': punten ' + seq[k - 1] + ' en ' + seq[k] + ' vallen samen'); break; } }
        });
      }
      // GEM001 en BRP002 (topologie van gesloten schillen en vlakkensets)
      var g001 = rule('GEM001', 'Gesloten schil: elke rand precies 2× gebruikt, elke gerichte rand 1×', NR, 'fout');
      var b002 = rule('BRP002', 'Verbonden vlakkenset vormt één samenhangend geheel', NR, 'fout');
      function key(c) { return c.join(','); } // exacte coördinaten, zoals de bSI-implementatie
      function loopsOfFaceSet(fs) {
        return m.refs(m.get(fs, 'CfsFaces')).map(function (f) {
          return m.refs(m.get(f, 'Bounds')).map(function (b) { var lp = m.ref(m.get(b, 'Bound')); var o = m.get(b, 'Orientation'); var pts = lp && lp.n === 'IfcPolyLoop' ? m.refs(m.get(lp, 'Polygon')).map(function (p) { return key(m.coords(p) || []); }) : null; if (pts && o && o.e === 'F') pts.reverse(); return pts; }).filter(Boolean);
        });
      }
      function edgeCheck(loops, label) {
        var und = new Map(), dir = new Map();
        loops.forEach(function (face) { face.forEach(function (lp) { for (var k = 0; k < lp.length; k++) { var a = lp[k], b = lp[(k + 1) % lp.length]; if (a === b) continue; var u = a < b ? a + '|' + b : b + '|' + a; und.set(u, (und.get(u) || 0) + 1); var d = a + '>' + b; dir.set(d, (dir.get(d) || 0) + 1); } }); });
        var bad = 0, badDir = 0; und.forEach(function (c) { if (c !== 2) bad++; }); dir.forEach(function (c) { if (c !== 1) badDir++; });
        if (bad) g001.fail(label + ': ' + bad + ' randen niet precies 2× gebruikt (schil niet gesloten)');
        else if (badDir) g001.fail(label + ': ' + badDir + ' gerichte randen dubbel (vlakken inconsistent georiënteerd)');
      }
      function components(loops) {
        var par = {}; function f(x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }
        function u(a, b) { if (par[a] === undefined) par[a] = a; if (par[b] === undefined) par[b] = b; var ra = f(a), rb = f(b); if (ra !== rb) par[ra] = rb; }
        loops.forEach(function (face) { face.forEach(function (lp) { for (var k = 0; k < lp.length; k++) u(lp[k], lp[(k + 1) % lp.length]); }); });
        var roots = {}; Object.keys(par).forEach(function (k) { roots[f(k)] = 1; }); return Object.keys(roots).length;
      }
      var brepShells = new Set();
      m.of('IfcFacetedBrep').forEach(function (b) { var o = m.get(b, 'Outer'); if (o && o.r) brepShells.add(o.r); });
      m.of('IfcConnectedFaceSet').forEach(function (fs) {
        var loops = loopsOfFaceSet(fs);
        if (loops.length > 20000) return;
        b002.check(); var nc = components(loops); if (nc > 1) b002.fail(m.label(fs) + ': ' + nc + ' losse delen');
        if (fs.n === 'IfcClosedShell' && brepShells.has(fs.id)) { g001.check(); edgeCheck(loops, m.label(fs)); }
      });
      if (m.has('IfcTriangulatedFaceSet')) {
        m.of('IfcTessellatedFaceSet').forEach(function (fs) {
          var cl = m.get(fs, 'Closed'); if (!cl || cl.e !== 'T') return;
          var pn = m.get(fs, 'PnIndex'); pn = pn ? pn.map(num) : null;
          var cpl = m.ref(m.get(fs, 'Coordinates')); var cl = cpl ? (m.get(cpl, 'CoordList') || []) : [];
          var mp = function (i) { var c = cl[(pn ? pn[i - 1] : i) - 1]; return c ? c.map(num).join(',') : 'x' + i; };
          var loops;
          if (m.isA(fs, 'IfcTriangulatedFaceSet')) loops = (m.get(fs, 'CoordIndex') || []).map(function (t) { return [t.map(num).map(mp)]; });
          else loops = m.refs(m.get(fs, 'Faces')).map(function (f) { var out2 = [(m.get(f, 'CoordIndex') || []).map(num).map(mp)]; (m.get(f, 'InnerCoordIndices') || []).forEach(function (inn) { out2.push(inn.map(num).map(mp).reverse()); }); return out2; });
          if (loops.length > 200000) return;
          g001.check(); edgeCheck(loops, m.label(fs));
        });
      }
      // GEM003/GEM004 representaties
      var g003 = rule('GEM003', 'Unieke RepresentationIdentifier per product', NR, 'fout');
      var g004 = rule('GEM004', 'RepresentationIdentifier en RepresentationType uit de toegestane lijsten', NR, 'fout');
      var ids = RD.repIds[sk], types = RD.repTypes[sk] || [];
      m.of('IfcProduct').forEach(function (p) {
        var pr = m.ref(m.get(p, 'Representation')); if (!pr) return;
        var reps = m.refs(m.get(pr, 'Representations')), seen = {};
        g003.check();
        reps.forEach(function (rep) {
          var id = m.str(rep, 'RepresentationIdentifier');
          if (id) { if (seen[id]) g003.fail(m.label(p) + ": identifier '" + id + "' dubbel"); seen[id] = 1; }
          g004.check();
          if (ids && id && ids.indexOf(id) < 0) g004.fail(m.label(p) + ": RepresentationIdentifier '" + id + "' niet toegestaan");
          if (rep.n === 'IfcShapeRepresentation') { var rt = m.str(rep, 'RepresentationType'); if (rt && types.indexOf(rt) < 0) g004.fail(m.label(p) + ": RepresentationType '" + rt + "' niet toegestaan"); }
        });
      });
      // MPD001
      var mpd = rule('MPD001', 'IfcMappedItem: zelfde RepresentationIdentifier en -Type als de bron');
      m.of('IfcShapeRepresentation').forEach(function (rep) {
        var mapped = m.refs(m.get(rep, 'Items')).filter(function (i) { return i.n === 'IfcMappedItem'; }); if (!mapped.length) return;
        var pid = m.str(rep, 'RepresentationIdentifier'), tps = {};
        mapped.forEach(function (mi) { var src = m.ref(m.get(mi, 'MappingSource')); var mr = src && m.ref(m.get(src, 'MappedRepresentation')); if (!mr) return; mpd.check(); var cid = m.str(mr, 'RepresentationIdentifier'); if (cid !== pid) mpd.fail(m.label(rep) + ": identifier '" + pid + "' ≠ bron '" + cid + "'"); tps[m.str(mr, 'RepresentationType')] = 1; });
        if (Object.keys(tps).length > 1) mpd.fail(m.label(rep) + ': gemapte representaties met verschillende typen (' + Object.keys(tps).join(', ') + ')');
      });
      // GEM002 ruimten
      var g002 = rule('GEM002', 'IfcSpace heeft één Body-representatie (SweptSolid, Clipping, Brep of Tessellation); bij Brep ook FootPrint');
      m.of('IfcSpace').forEach(function (sp) {
        g002.check();
        var pr = m.ref(m.get(sp, 'Representation')); var reps = pr ? m.refs(m.get(pr, 'Representations')) : [];
        var bodies = reps.filter(function (r) { return m.str(r, 'RepresentationIdentifier') === 'Body'; });
        if (bodies.length !== 1) { g002.fail(m.label(sp) + ': ' + bodies.length + ' Body-representaties'); return; }
        var bt = m.str(bodies[0], 'RepresentationType');
        if (['SweptSolid', 'Clipping', 'Brep', 'Tessellation'].indexOf(bt) < 0) g002.fail(m.label(sp) + ": Body is '" + bt + "'");
        if (bt === 'Brep' && reps.filter(function (r) { return m.str(r, 'RepresentationIdentifier') === 'FootPrint'; }).length !== 1) g002.fail(m.label(sp) + ': Brep-Body zonder FootPrint');
      });
      // GEM051 / GEM052
      var g51 = rule('GEM051', 'Geometrische context aanwezig met ContextType Model, Plan of NotDefined', PR, 'waarschuwing');
      m.of(is4 ? 'IfcContext' : 'IfcProject').forEach(function (p) {
        g51.check(); var cs = m.refs(m.get(p, 'RepresentationContexts'));
        if (!cs.length) g51.fail(m.label(p) + ': geen RepresentationContexts');
        cs.forEach(function (c) { if (!m.isA(c, 'IfcGeometricRepresentationContext')) g51.fail(m.label(c) + ' is geen IfcGeometricRepresentationContext'); var ct = m.str(c, 'ContextType'); if (['Model', 'Plan', 'NotDefined'].indexOf(ct) < 0) g51.fail(m.label(c) + ": ContextType '" + ct + "'"); });
      });
      if (is4) {
        var g52 = rule('GEM052', 'Subcontexten aanwezig met geldige ContextIdentifier', PR, 'waarschuwing');
        var subs = m.of('IfcGeometricRepresentationSubContext');
        m.of('IfcGeometricRepresentationContext', true).forEach(function (c) { g52.check(); if (!subs.some(function (s) { var pc = m.get(s, 'ParentContext'); return pc && pc.r === c.id; })) g52.fail(m.label(c) + ': geen subcontext'); });
        var cids = RD.ctxIds[sk] || [];
        subs.forEach(function (s) { g52.check(); var ci = m.str(s, 'ContextIdentifier'); if (!ci) g52.fail(m.label(s) + ': ContextIdentifier leeg'); else if (cids.length && cids.indexOf(ci) < 0) g52.fail(m.label(s) + ": ContextIdentifier '" + ci + "' niet toegestaan"); });
      }
      // PSE001 / QTY001 / PSE002
      psetRules(m, res, 'PSE001', 'Standaard property sets (Pset_) correct: naam, properties, typen, toepasbaarheid', 'IfcPropertySet', 'Pset_', RD.psets[sk], 'HasProperties');
      if (RD.qtos[sk]) psetRules(m, res, 'QTY001', 'Standaard hoeveelheden (Qto_) correct: naam, hoeveelheden, typen, toepasbaarheid', 'IfcElementQuantity', 'Qto_', RD.qtos[sk], 'Quantities');
      var p2 = rule('PSE002', "Eigen property sets beginnen niet met een variant van 'Pset'", PR, 'waarschuwing');
      m.of('IfcPropertySet').forEach(function (ps) { var n = m.str(ps, 'Name') || ''; p2.check(); if (n.indexOf('Pset_') !== 0 && /^[Pp][Ss][Ee][Tt]/.test(n)) p2.fail(m.label(ps) + ": naam lijkt op een standaard-Pset"); });
      // GRF001 / GRF004 / GRF006
      if (is43) {
        var gr1 = rule('GRF001', 'Alle geometrische contexten delen dezelfde coördinaatoperatie');
        var ctxs = m.of('IfcGeometricRepresentationContext', true);
        if (ctxs.length > 1) {
          gr1.check();
          var ops = ctxs.map(function (c) { return m.of('IfcCoordinateOperation').filter(function (o) { var s = m.get(o, 'SourceCRS'); return s && s.r === c.id; }).map(function (o) { return ser(o.args.slice(1)); }).join('|'); });
          if (ops.some(function (o) { return o !== ops[0]; })) gr1.fail('Contexten hebben verschillende coördinaatoperaties');
        }
        var gr6 = rule('GRF006', "CRS zonder EPSG-code moet WellKnownText hebben en Name 'WKT'");
        m.of('IfcCoordinateReferenceSystem').forEach(function (c) { gr6.check(); var n = m.str(c, 'Name') || '', w = m.get(c, 'WellKnownText'); if (n.indexOf('EPSG:') !== 0 && (!w || n !== 'WKT')) gr6.fail(m.label(c) + ": Name '" + n + "' zonder EPSG en zonder WKT-specificatie"); if (w && n !== 'WKT') gr6.fail(m.label(c) + ": WellKnownText gevuld, maar Name is niet 'WKT'"); });
      }
      if (is4) {
        var gr4 = rule('GRF004', "EPSG-verwijzing heeft de vorm 'EPSG:<getal>'", NR, 'fout', 'Alleen de vorm wordt gecontroleerd; de officiële dienst toetst ook of de code in de EPSG-database bestaat.');
        m.of('IfcCoordinateReferenceSystem').forEach(function (c) { ['Name', 'GeodeticDatum', 'VerticalDatum'].forEach(function (a) { var v = m.str(c, a); if (v && v.indexOf('EPSG:') === 0) { gr4.check(); if (!/^EPSG:\d+$/.test(v)) gr4.fail(m.label(c) + '.' + a + ": '" + v + "' is geen geldige EPSG-code"); } }); });
      }
      // GRP001 acyclische groepen
      var grp = rule('GRP001', 'Groepen verwijzen niet (indirect) naar zichzelf');
      m.of('IfcGroup').forEach(function (g) {
        grp.check(); var seen = {}, stack = [g.id], cyc = false;
        while (stack.length && !cyc) { var x = stack.pop(); (R.groupOf.get(x) || []).forEach(function (p) { if (!p) return; if (p.id === g.id) cyc = true; if (!seen[p.id]) { seen[p.id] = 1; stack.push(p.id); } }); }
        if (cyc) grp.fail(m.label(g) + ' bevat zichzelf via groepstoewijzing');
      });
      // OJP001
      if (!is43) {
        var oj = rule('OJP001', 'Onderdelen van een element plaatsen relatief aan de plaatsing van dat element');
        m.of('IfcElement').forEach(function (e) {
          var p = (R.aggParent.get(e.id) || [])[0]; if (!p || !m.isA(p, 'IfcElement')) return;
          oj.check(); var lp = m.ref(m.get(e, 'ObjectPlacement'));
          if (!lp || lp.n !== 'IfcLocalPlacement') { oj.fail(m.label(e) + ': geen IfcLocalPlacement'); return; }
          var rt = m.get(lp, 'PlacementRelTo'), pp = m.get(p, 'ObjectPlacement');
          if (!rt || !pp || rt.r !== pp.r) oj.fail(m.label(e) + ': PlacementRelTo wijst niet naar de plaatsing van ' + m.label(p));
        });
      }
      // SWE001 / SWE002 profielen
      var sw1 = rule('SWE001', 'Willekeurige profielcontouren snijden zichzelf niet');
      function polyPts(c) {
        if (!c) return null;
        if (c.n === 'IfcPolyline') return m.refs(m.get(c, 'Points')).map(function (p) { return m.coords(p) || [0, 0]; });
        if (c.n === 'IfcIndexedPolyCurve' && !m.get(c, 'Segments')) { var pl = m.ref(m.get(c, 'Points')); return pl ? (m.get(pl, 'CoordList') || []).map(function (x) { return x.map(num); }) : null; }
        if (c.n === 'IfcIndexedPolyCurve') { var pl2 = m.ref(m.get(c, 'Points')); var cl = pl2 ? (m.get(pl2, 'CoordList') || []).map(function (x) { return x.map(num); }) : []; if (m.get(c, 'Segments').some(function (s) { return s.t === 'IFCARCINDEX'; })) return null; var seq = []; m.get(c, 'Segments').forEach(function (s) { (s.v || []).map(num).forEach(function (ix, k) { if (!seq.length || k > 0) seq.push(cl[ix - 1]); }); }); return seq.filter(Boolean); }
        return null;
      }
      function selfIntersects(pts) {
        var n = pts.length; if (n < 4 || n > 1500) return false;
        var closed = dist(pts[0], pts[n - 1]) < prec; var segs = [];
        for (var i = 0; i < n - 1; i++) segs.push([pts[i], pts[i + 1]]);
        function orient(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
        for (var i2 = 0; i2 < segs.length; i2++) for (var j = i2 + 2; j < segs.length; j++) {
          if (closed && i2 === 0 && j === segs.length - 1) continue;
          var a = segs[i2][0], b = segs[i2][1], c = segs[j][0], d = segs[j][1];
          var o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
          var e2 = prec * prec;
          if (((o1 > e2 && o2 < -e2) || (o1 < -e2 && o2 > e2)) && ((o3 > e2 && o4 < -e2) || (o3 < -e2 && o4 > e2))) return true;
        }
        return false;
      }
      m.of('IfcArbitraryClosedProfileDef').forEach(function (p) {
        var curves = [m.ref(m.get(p, 'OuterCurve'))].concat(m.refs(m.get(p, 'InnerCurves') || []));
        curves.forEach(function (c) { var pts = polyPts(c); if (!pts) return; sw1.check(); if (selfIntersects(pts)) sw1.fail(m.label(p) + ': contour ' + m.label(c) + ' snijdt zichzelf'); });
      });
      if (is4) {
        var sw2 = rule('SWE002', 'IfcDerivedProfileDef zonder spiegeling (determinant > 0)');
        m.of('IfcDerivedProfileDef', true).forEach(function (p) {
          sw2.check(); var op = m.ref(m.get(p, 'Operator')); if (!op) return;
          var a1 = m.ref(m.get(op, 'Axis1')), a2 = m.ref(m.get(op, 'Axis2'));
          var u = a1 ? (m.get(a1, 'DirectionRatios') || []).map(num) : [1, 0];
          var v = a2 ? (m.get(a2, 'DirectionRatios') || []).map(num) : [-u[1], u[0]];
          var sc = num(m.get(op, 'Scale')); if (!isFinite(sc)) sc = 1; var sc2 = num(m.get(op, 'Scale2')); if (!isFinite(sc2)) sc2 = sc;
          var det = (u[0] * v[1] - u[1] * v[0]) * sc * sc2;
          if (!(det > 0)) sw2.fail(m.label(p) + ': transformatie spiegelt (determinant ' + det.toFixed(3) + '); gebruik IfcMirroredProfileDef');
        });
      }
      // SPS008 (praktijk)
      var s8 = rule('SPS008', 'Bouwlagen (en in IFC4+ sites/infra-bouwwerken) hebben geen eigen geometrie', PR, 'waarschuwing');
      m.of('IfcBuildingStorey').concat(is4 ? m.of('IfcSite') : []).concat(is43 ? ['IfcBridge', 'IfcMarineFacility', 'IfcRailway', 'IfcRoad'].reduce(function (a, c) { return a.concat(m.of(c)); }, []) : []).forEach(function (x) { s8.check(); if (m.get(x, 'Representation')) s8.fail(m.label(x) + ' heeft een eigen representatie'); });
      // LIP002 (praktijk, 4.3)
      if (is43) { var l2 = rule('LIP002', 'IfcLinearPlacement heeft CartesianPosition', PR, 'waarschuwing'); m.of('IfcLinearPlacement').forEach(function (lp) { l2.check(); if (!m.get(lp, 'CartesianPosition')) l2.fail(m.label(lp) + ': CartesianPosition ontbreekt'); }); }
      // IFC106 (praktijk) resource-entiteiten bereikbaar vanuit IfcRoot
      var r106 = rule('IFC106', 'Resource-entiteiten worden (indirect) gebruikt door een object (IfcRoot)', PR, 'waarschuwing');
      var reach = new Set(), q = [];
      m.M.forEach(function (inst) { if (inst.n && S.isSub(inst.n, 'IfcRoot')) { reach.add(inst.id); q.push(inst); } });
      var back = [['IfcStyledItem', 'Item'], ['IfcCoordinateOperation', 'SourceCRS'], ['IfcPresentationLayerAssignment', 'AssignedItems'], ['IfcGeometricRepresentationSubContext', 'ParentContext'], ['IfcMaterialProperties', 'Material'], ['IfcProfileProperties', 'ProfileDefinition'], ['IfcMaterialDefinitionRepresentation', 'RepresentedMaterial'], ['IfcIndexedColourMap', 'MappedTo'], ['IfcTextureCoordinate', 'Maps'], ['IfcIndexedTextureMap', 'MappedTo'], ['IfcShapeAspect', 'PartOfProductDefinitionShape'], ['IfcWellKnownText', 'CoordinateReferenceSystem']].filter(function (b) { return S.ents[b[0]]; });
      function walk() {
        while (q.length) {
          var inst = q.pop();
          (function f(v) { if (!v) return; if (Array.isArray(v)) { v.forEach(f); return; } if (v.r !== undefined) { if (!reach.has(v.r) && m.M.has(v.r)) { reach.add(v.r); q.push(m.M.get(v.r)); } } else if (v.t !== undefined) f(v.v); })(inst.args);
        }
      }
      walk();
      for (var it = 0; it < 6; it++) {
        var added = 0;
        back.forEach(function (b) { m.of(b[0]).forEach(function (x) { if (reach.has(x.id)) return; var v = m.get(x, b[1]); var tg = Array.isArray(v) ? v : [v]; if (tg.some(function (t) { return t && t.r !== undefined && reach.has(t.r); })) { reach.add(x.id); q.push(x); added++; } }); });
        walk(); if (!added) break;
      }
      var orphan = {}; var orphanN = 0;
      m.M.forEach(function (inst) { if (!inst.n || reach.has(inst.id)) return; r106.check(); orphanN++; orphan[inst.n] = (orphan[inst.n] || 0) + 1; });
      if (!orphanN) r106.check();
      Object.keys(orphan).sort(function (a, b) { return orphan[b] - orphan[a]; }).forEach(function (n) { r106.fails += 0; r106.fail(orphan[n] + '× ' + n + ' niet gebruikt door een object'); });
      r106.fails = orphanN;
    }

    function psetRules(m, res, code, title, cls, prefix, defs, listAttr) {
      if (!defs) return;
      var r = res.rule(code, title, 'Normatieve regels', 'fout');
      var R = m.rel(), S = m.S;
      var typePsets = new Map();
      m.of('IfcTypeObject').forEach(function (t) { m.refs(m.get(t, 'HasPropertySets')).forEach(function (p) { var l = typePsets.get(p.id); if (!l) typePsets.set(p.id, l = []); l.push(t); }); });
      function ptypeOf(o) {
        if (m.isA(o, 'IfcTypeObject')) { var p = m.get(o, 'PredefinedType'); if (!p) return null; return p.e === 'USERDEFINED' ? sval(m.get(o, 'ElementType')) : p.e; }
        var pp = m.get(o, 'PredefinedType');
        if (pp && pp.e) return pp.e === 'USERDEFINED' ? sval(m.get(o, 'ObjectType')) : pp.e;
        var t = m.typeOf(o); if (t) { var tp = m.get(t, 'PredefinedType'); if (tp && tp.e) return tp.e === 'USERDEFINED' ? sval(m.get(t, 'ElementType')) : tp.e; }
        return null;
      }
      m.of(cls).forEach(function (ps) {
        var name = m.str(ps, 'Name') || '';
        if (name.indexOf(prefix) !== 0) return;
        r.check();
        var d = defs[name];
        if (!d) { r.fail(m.label(ps) + ": '" + name + "' is geen standaard " + (prefix === 'Pset_' ? 'property set' : 'quantity set') + ' in ' + S.name); return; }
        var ents = d.ae.map(function (x) { return x[0]; });
        function check(o, isType) {
          var correct = ents.filter(function (en) { return S.ents[en] && m.isA(o, en); });
          if (isType) {
            if (['PSET_OCCURRENCEDRIVEN', 'PSET_PERFORMANCEDRIVEN', 'QTO_OCCURRENCEDRIVEN'].indexOf(d.t) >= 0) r.fail(m.label(ps) + ' (' + d.t + ') hoort bij een object, niet bij type ' + m.label(o));
            ents.forEach(function (en) { if ((S.ents[en + 'Type'] && m.isA(o, en + 'Type')) || (S.ents[en + 'Style'] && m.isA(o, en + 'Style'))) correct.push(en); });
          } else if (d.t === 'PSET_TYPEDRIVENONLY' || d.t === 'QTO_TYPEDRIVENONLY') r.fail(m.label(ps) + ' (' + d.t + ') mag alleen aan typen hangen; gekoppeld aan ' + m.label(o));
          if (!correct.length) { r.fail(m.label(ps) + ' gekoppeld aan ' + m.label(o) + '; toegestaan: ' + ents.join(', ')); return; }
          var allowedPt = d.ae.filter(function (x) { return correct.indexOf(x[0]) >= 0; }).map(function (x) { return x[1]; });
          if (allowedPt.indexOf(null) < 0) { var ob = ptypeOf(o); ob = ob ? ob.toUpperCase() : null; if (allowedPt.indexOf(ob) < 0) r.fail(m.label(ps) + ' vereist PredefinedType ' + allowedPt.join('/') + ', ' + m.label(o) + ' heeft ' + ob); }
        }
        var objs = R.psetObjs.get(ps.id) || [];
        objs.forEach(function (o) { check(o, m.isA(o, 'IfcTypeObject')); });
        (typePsets.get(ps.id) || []).forEach(function (t) { check(t, true); });
        m.refs(m.get(ps, listAttr)).forEach(function (p) {
          var pn = m.str(p, 'Name'), pd = d.p[pn];
          if (!pd) { r.fail(m.label(ps) + ": '" + pn + "' is geen standaard property/hoeveelheid van " + name); return; }
          if (pd[0] && S.ents[pd[0]] && !m.isA(p, pd[0])) { r.fail(m.label(ps) + '.' + pn + ': ' + p.n + ', verwacht ' + pd[0]); return; }
          if (prefix !== 'Pset_') return;
          if (p.n === 'IfcPropertySingleValue') { var nv = m.get(p, 'NominalValue'); if (nv && nv.t && pd[1] && S.typeUpper[nv.t] !== pd[1].trim()) r.fail(m.label(ps) + '.' + pn + ': waarde ' + S.typeUpper[nv.t] + ', verwacht ' + pd[1]); }
          else if (p.n === 'IfcPropertyEnumeratedValue' && pd[2] && pd[2].length) { (m.get(p, 'EnumerationValues') || []).forEach(function (ev) { var x = plain(ev); if (pd[2].indexOf(x) < 0) r.fail(m.label(ps) + '.' + pn + ": waarde '" + x + "' niet in " + pd[2].join(', ')); }); }
        });
        if (prefix === 'Qto_') { var mm = m.str(ps, 'MethodOfMeasurement'); if (mm !== 'BaseQuantities') r.fail(m.label(ps) + ": MethodOfMeasurement is '" + mm + "', verwacht 'BaseQuantities'"); }
      });
    }

    return { validate: validate, load: load, Model: Model, schemas: SCH };
  }

  var api = { createChecker: createChecker, decodeStr: decodeStr, plain: plain, sval: sval, num: num, Model: Model, DERIVED: DERIVED };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IfcChecker = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
