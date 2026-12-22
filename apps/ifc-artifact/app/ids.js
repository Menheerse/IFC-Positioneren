/* B-IM IDS-toetsing — buildingSMART Information Delivery Specification 1.0.
 * Bevat een eigen kleine XML-parser (werkt ook in een Web Worker zonder DOMParser).
 * Vereist checker.js (Model, decodeStr) en engine.js.
 */
(function (root) {
  'use strict';
  var C = (typeof module !== 'undefined' && module.exports) ? require('./checker.js') : root.IfcChecker;
  var sval = C.sval, decodeStr = C.decodeStr;

  /* ------------------------------------------------------------------ XML */
  function parseXml(xml) {
    var i = 0, L = xml.length;
    var rootEl = { name: '#root', attrs: {}, children: [], text: '' }, stack = [rootEl];
    function ent(s) { return s.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, function (_, e) { if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)); return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e]; }); }
    while (i < L) {
      var lt = xml.indexOf('<', i);
      if (lt < 0) { stack[stack.length - 1].text += ent(xml.slice(i)); break; }
      if (lt > i) stack[stack.length - 1].text += ent(xml.slice(i, lt));
      if (xml.startsWith('<!--', lt)) { i = xml.indexOf('-->', lt) + 3; continue; }
      if (xml.startsWith('<![CDATA[', lt)) { var ce = xml.indexOf(']]>', lt); stack[stack.length - 1].text += xml.slice(lt + 9, ce); i = ce + 3; continue; }
      if (xml[lt + 1] === '?' || xml[lt + 1] === '!') { i = xml.indexOf('>', lt) + 1; continue; }
      var gt = lt + 1, q = null;
      for (; gt < L; gt++) { var ch = xml[gt]; if (q) { if (ch === q) q = null; } else if (ch === '"' || ch === "'") q = ch; else if (ch === '>') break; }
      var tag = xml.slice(lt + 1, gt);
      i = gt + 1;
      if (tag[0] === '/') { stack.pop(); continue; }
      var self = tag[tag.length - 1] === '/';
      if (self) tag = tag.slice(0, -1);
      var m = /^([^\s]+)/.exec(tag), nm = m[1];
      var el = { name: nm.replace(/^.*:/, ''), prefix: nm.indexOf(':') >= 0 ? nm.split(':')[0] : '', attrs: {}, children: [], text: '' };
      tag.slice(nm.length).replace(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g, function (_, k, __, a, b) { el.attrs[k.replace(/^.*:/, '')] = ent(a !== undefined ? a : b); return ''; });
      stack[stack.length - 1].children.push(el);
      if (!self) stack.push(el);
    }
    return rootEl.children.filter(function (c) { return c.name; })[0];
  }
  function kids(el, name) { return (el && el.children || []).filter(function (c) { return !name || c.name === name; }); }
  function kid(el, name) { return kids(el, name)[0] || null; }

  /* ------------------------------------------------------------------ waarde-restricties */
  function parseValue(el) { // <name>/<value>/... met simpleValue of xs:restriction
    if (!el) return null;
    var sv = kid(el, 'simpleValue');
    if (sv) return { simple: sv.text };
    var r = kid(el, 'restriction');
    if (!r) return { simple: el.text.trim() };
    var out = { base: (r.attrs.base || '').replace(/^.*:/, ''), enumeration: [], patterns: [] };
    kids(r).forEach(function (c) {
      var v = c.attrs.value;
      if (c.name === 'enumeration') out.enumeration.push(v);
      else if (c.name === 'pattern') out.patterns.push(v);
      else if (c.name === 'length' || c.name === 'minLength' || c.name === 'maxLength') out[c.name] = parseInt(v, 10);
      else if (/^(min|max)(In|Ex)clusive$/.test(c.name)) out[c.name] = v;
    });
    if (!out.enumeration.length) delete out.enumeration;
    if (!out.patterns.length) delete out.patterns;
    return out;
  }
  // XSD-regex -> JS-regex (impliciet verankerd)
  function xsdRegex(p) {
    var s = p.replace(/\\i/g, '[A-Za-z_:]').replace(/\\c/g, '[-A-Za-z0-9._:]').replace(/\\p\{IsBasicLatin\}/g, '[\\x00-\\x7F]');
    try { return new RegExp('^(?:' + s + ')$', 'u'); } catch (e) { try { return new RegExp('^(?:' + s + ')$'); } catch (e2) { return null; } }
  }
  var NUMRE = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
  var INTRE = /^[+-]?\d+$/;
  function eqNum(x, v) { var e = 1e-6, d = Math.abs(v) * e + e; d += d * 1e-9; return (v - d) <= x && x <= (v + d); }

  // vergelijkt een modelwaarde {kind,value} met een IDS-waarde-specificatie
  // kind: 'string' | 'number' | 'integer' | 'boolean' | 'logical' | 'object' | 'list'
  function matchValue(spec, mv) {
    if (!spec) return true;
    if (mv === null || mv === undefined) return false;
    var k = mv.kind, v = mv.value;
    function cmpOne(s) {
      if (k === 'boolean') return s === (v ? 'true' : 'false');
      if (k === 'number') return NUMRE.test(s) && eqNum(v, parseFloat(s));
      if (k === 'integer') return INTRE.test(s) && parseInt(s, 10) === v || (NUMRE.test(s) && !INTRE.test(s) && false);
      return s === String(v);
    }
    if (spec.simple !== undefined) return cmpOne(spec.simple);
    if (spec.enumeration && !spec.enumeration.some(cmpOne)) return false;
    if (spec.patterns) { if (k !== 'string') return false; if (!spec.patterns.some(function (p) { var re = xsdRegex(p); return re && re.test(v); })) return false; }
    var str = String(v);
    if (spec.length !== undefined && (k !== 'string' || [...str].length !== spec.length)) return false;
    if (spec.minLength !== undefined && (k !== 'string' || [...str].length < spec.minLength)) return false;
    if (spec.maxLength !== undefined && (k !== 'string' || [...str].length > spec.maxLength)) return false;
    var bounds = ['minInclusive', 'maxInclusive', 'minExclusive', 'maxExclusive'].filter(function (b) { return spec[b] !== undefined; });
    if (bounds.length) {
      if (k !== 'number' && k !== 'integer') return false;
      for (var b = 0; b < bounds.length; b++) {
        var lim = parseFloat(spec[bounds[b]]);
        if (bounds[b] === 'minInclusive' && !(v >= lim)) return false;
        if (bounds[b] === 'maxInclusive' && !(v <= lim)) return false;
        if (bounds[b] === 'minExclusive' && !(v > lim)) return false;
        if (bounds[b] === 'maxExclusive' && !(v < lim)) return false;
      }
    }
    return true;
  }
  function matchName(spec, name) { // namen (pset, property, attribuut, systeem)
    if (!spec) return true;
    if (name === null || name === undefined) return false;
    return matchValue(spec, { kind: 'string', value: name });
  }
  function specStrings(spec) { return spec ? (spec.simple !== undefined ? [spec.simple] : (spec.enumeration || [])) : []; }

  /* ------------------------------------------------------------------ IDS inlezen */
  function parseIds(xml) {
    var doc = parseXml(xml);
    if (!doc || doc.name !== 'ids') throw new Error('Geen IDS-bestand (root-element <ids> ontbreekt).');
    var info = kid(doc, 'info') || { children: [] };
    var out = { title: (kid(info, 'title') || {}).text || '', version: (kid(info, 'version') || {}).text || '', author: (kid(info, 'author') || {}).text || '', specs: [] };
    kids(kid(doc, 'specifications'), 'specification').forEach(function (sp, n) {
      var app = kid(sp, 'applicability') || { attrs: {}, children: [] }, req = kid(sp, 'requirements');
      out.specs.push({
        name: sp.attrs.name || ('Specificatie ' + (n + 1)), identifier: sp.attrs.identifier || '', description: sp.attrs.description || '', instructions: sp.attrs.instructions || '',
        ifcVersion: (sp.attrs.ifcVersion || '').split(/\s+/).filter(Boolean),
        minOccurs: app.attrs.minOccurs !== undefined ? parseInt(app.attrs.minOccurs, 10) : 1,
        maxOccurs: app.attrs.maxOccurs === undefined || app.attrs.maxOccurs === 'unbounded' ? Infinity : parseInt(app.attrs.maxOccurs, 10),
        applicability: kids(app).map(facet), requirements: req ? kids(req).map(facet) : [], reqDescription: req ? req.attrs.description || '' : ''
      });
    });
    return out;
  }
  function facet(el) {
    var f = { type: el.name, cardinality: el.attrs.cardinality || 'required', instructions: el.attrs.instructions || '' };
    if (el.name === 'entity') { f.name = parseValue(kid(el, 'name')); f.predefinedType = parseValue(kid(el, 'predefinedType')); }
    else if (el.name === 'attribute') { f.name = parseValue(kid(el, 'name')); f.value = parseValue(kid(el, 'value')); }
    else if (el.name === 'property') { f.propertySet = parseValue(kid(el, 'propertySet')); f.baseName = parseValue(kid(el, 'baseName')); f.value = parseValue(kid(el, 'value')); f.dataType = el.attrs.dataType ? el.attrs.dataType : null; }
    else if (el.name === 'classification') { f.value = parseValue(kid(el, 'value')); f.system = parseValue(kid(el, 'system')); f.uri = el.attrs.uri || null; }
    else if (el.name === 'material') { f.value = parseValue(kid(el, 'value')); f.uri = el.attrs.uri || null; }
    else if (el.name === 'partOf') { f.relation = el.attrs.relation || null; var en = kid(el, 'entity'); f.entity = en ? facet(en) : null; }
    return f;
  }

  /* ------------------------------------------------------------------ toetsen */
  function createIdsChecker(rulesData) {
    var MAP2X3 = rulesData.ids2x3map || {};
    var UNITMEASURE = {
      IFCLENGTHMEASURE: 'LENGTHUNIT', IFCPOSITIVELENGTHMEASURE: 'LENGTHUNIT', IFCNONNEGATIVELENGTHMEASURE: 'LENGTHUNIT',
      IFCAREAMEASURE: 'AREAUNIT', IFCVOLUMEMEASURE: 'VOLUMEUNIT', IFCMASSMEASURE: 'MASSUNIT', IFCTIMEMEASURE: 'TIMEUNIT',
      IFCPLANEANGLEMEASURE: 'PLANEANGLEUNIT', IFCPOSITIVEPLANEANGLEMEASURE: 'PLANEANGLEUNIT', IFCTHERMODYNAMICTEMPERATUREMEASURE: 'THERMODYNAMICTEMPERATUREUNIT'
    };
    var QTYTYPE = { IFCQUANTITYLENGTH: ['LengthValue', 'IFCLENGTHMEASURE'], IFCQUANTITYAREA: ['AreaValue', 'IFCAREAMEASURE'], IFCQUANTITYVOLUME: ['VolumeValue', 'IFCVOLUMEMEASURE'], IFCQUANTITYCOUNT: ['CountValue', 'IFCCOUNTMEASURE'], IFCQUANTITYWEIGHT: ['WeightValue', 'IFCMASSMEASURE'], IFCQUANTITYTIME: ['TimeValue', 'IFCTIMEMEASURE'], IFCQUANTITYNUMBER: ['NumberValue', 'IFCNUMERICMEASURE'] };
    var SIP = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 1e1, DECI: 1e-1, CENTI: 1e-2, MILLI: 1e-3, MICRO: 1e-6, NANO: 1e-9, PICO: 1e-12, FEMTO: 1e-15, ATTO: 1e-18 };

    function run(model, ids, opts) {
      opts = opts || {};
      var m = model, S = m.S, sk = m.skey, R = m.rel();
      var schemaId = sk === 'IFC4X3' ? 'IFC4X3_ADD2' : sk;
      var unitF = {};
      (function units() {
        var prj = m.of(sk === 'IFC2X3' ? 'IfcProject' : 'IfcContext')[0]; var ua = prj && m.ref(m.get(prj, 'UnitsInContext'));
        m.refs(ua && m.get(ua, 'Units')).forEach(function (u) { var f = unitFactor(u); if (f) unitF[f.type] = f; });
      })();
      function unitFactor(u) {
        if (!u) return null;
        var ut = m.get(u, 'UnitType'); ut = ut && ut.e; if (!ut) return null;
        if (u.n === 'IfcSIUnit') {
          var p = m.get(u, 'Prefix'), nm = m.get(u, 'Name'); var f = SIP[p && p.e] || 1;
          if (ut === 'AREAUNIT') f = f * f; else if (ut === 'VOLUMEUNIT') f = f * f * f;
          if (ut === 'MASSUNIT') f = f / 1000; // gram -> kilogram
          var off = nm && nm.e === 'DEGREE_CELSIUS' ? 273.15 : 0;
          return { type: ut, f: f, off: off };
        }
        if (m.isA(u, 'IfcConversionBasedUnit')) {
          var cf = m.ref(m.get(u, 'ConversionFactor')); var vc = cf && C.num(m.get(cf, 'ValueComponent')); var base = cf && unitFactor(m.ref(m.get(cf, 'UnitComponent')));
          if (isFinite(vc)) return { type: ut, f: vc * (base ? base.f : 1), off: 0 };
        }
        return null;
      }
      function toSI(val, typeName, unitRef) {
        var ut = UNITMEASURE[typeName]; if (!ut) return val;
        var f = unitRef ? unitFactor(m.ref(unitRef)) : unitF[ut];
        if (!f) return val;
        return val * f.f + (f.off || 0);
      }
      // waarde in model -> {kind, value, dataType}
      function mval(v, typeName, unitRef) {
        if (v === null || v === undefined || v === C.DERIVED) return null;
        if (v.t !== undefined) return mval(v.v, v.t, unitRef);
        var tn = typeName ? S.typeUpper[typeName] || typeName : null;
        var base = tn ? S.simpleBase(tn) : null;
        if (v.e !== undefined) {
          if (v.e === 'T' || v.e === 'F') return { kind: 'boolean', value: v.e === 'T', dataType: typeName };
          if (v.e === 'U') return null;
          return { kind: 'string', value: v.e, dataType: typeName };
        }
        if (v.s !== undefined) { var s = decodeStr(v.s); return s === '' ? { kind: 'string', value: '', empty: true, dataType: typeName } : { kind: 'string', value: s, dataType: typeName }; }
        if (v.n !== undefined) {
          var x = parseFloat(v.n);
          if (base === 'INTEGER' || (!base && !/[.eE]/.test(v.n))) return { kind: 'integer', value: Math.round(toSI(x, typeName, unitRef)), dataType: typeName };
          return { kind: 'number', value: toSI(x, typeName, unitRef), dataType: typeName };
        }
        if (v.r !== undefined) return { kind: 'object', value: v.r };
        if (Array.isArray(v)) return v.length ? { kind: 'list', value: v } : { kind: 'list', value: v, empty: true };
        return null;
      }

      // ---- facetten
      function entityName(f) { return specStrings(f.name); }
      function validEntity(n) { return !!S.upper[n] || (sk === 'IFC2X3' && !!MAP2X3[n]); }
      function entityMatch(f, el) {
        var up = el.type, ok = false;
        if (f.name.simple !== undefined || f.name.enumeration) ok = specStrings(f.name).some(function (n) { return n === up || (sk === 'IFC2X3' && MAP2X3[n] && mapMatch(n, el)); });
        else ok = matchName(f.name, up);
        if (!ok) return false;
        if (f.predefinedType) { return predefinedTypes(el).some(function (pt) { return matchName(f.predefinedType, pt); }); }
        return true;
      }
      function mapMatch(n, el) { var mp = MAP2X3[n]; if (el.n !== mp[0]) return false; var t = m.typeOf(el); return !!t && t.n === mp[1]; }
      function predefinedTypes(el) { // [opgeloste waarde, en bij USERDEFINED ook de enumwaarde]
        var out = []; var t = m.isA(el, 'IfcObject') ? m.typeOf(el) : null;
        var src = null;
        if (t) { var tp = m.get(t, 'PredefinedType'); if (tp && tp.e && tp.e !== 'NOTDEFINED') src = t; }
        if (!src) src = el;
        var p = m.get(src, 'PredefinedType');
        var res = predefinedType(el); if (res) out.push(res);
        if (p && p.e === 'USERDEFINED' && out.indexOf('USERDEFINED') < 0) out.push('USERDEFINED');
        return out;
      }
      function predefinedType(el) {
        function own(x) {
          var p = m.get(x, 'PredefinedType'); if (!p || !p.e) return null;
          if (p.e === 'USERDEFINED') { var o = sval(m.get(x, m.isA(x, 'IfcTypeObject') ? (m.get(x, 'ElementType') !== undefined ? 'ElementType' : m.get(x, 'ProcessType') !== undefined ? 'ProcessType' : 'ElementType') : 'ObjectType')); return o || 'USERDEFINED'; }
          return p.e;
        }
        var t = m.isA(el, 'IfcObject') ? m.typeOf(el) : null;
        if (t) { var tp = own(t); if (tp && tp !== 'NOTDEFINED') return tp; }
        var p2 = own(el);
        if (p2) return p2;
        return null;
      }
      function attributeEval(f, el) {
        var names = S.attrs(el.n).filter(function (a) { return matchName(f.name, a.name); });
        if (!names.length) return { ok: false, msg: 'attribuut ' + label(f.name) + ' bestaat niet' };
        var last = null;
        for (var k = 0; k < names.length; k++) {
          var a = names[k], r;
          var v = el.args[a.idx];
          var mv = a.derived ? null : mval(v, typeof a.type === 'string' ? a.type.toUpperCase() : null);
          if (a.derived) r = { ok: false, msg: a.name + ' is afgeleid' };
          else if (!mv) r = { ok: false, msg: a.name + ' is leeg', absent: true };
          else if (mv.empty) r = { ok: false, msg: a.name + ' is leeg' };
          else if (f.value && (mv.kind === 'object' || mv.kind === 'list')) r = { ok: false, msg: a.name + ': waardecontrole op objecten/lijsten niet mogelijk' };
          else if (f.value && !matchValue(f.value, mv)) r = { ok: false, msg: a.name + " = '" + mv.value + "' voldoet niet aan " + label(f.value) };
          else r = { ok: true };
          if (r.ok) return r;
          if (!last || (last.absent && !r.absent)) last = r;
        }
        return last;
      }
      function propsOf(el) { // [{pset:name, props:[{name, values:[mv], dataType, kind}]}]
        var out = [], byName = {};
        function addSet(name, props, inherited) {
          if (byName[name]) { // occurrence overschrijft type per property
            var cur = byName[name];
            props.forEach(function (p) { if (!cur.props.some(function (q) { return q.name === p.name; })) cur.props.push(p); });
            return;
          }
          var s = { pset: name, props: props.slice(), inherited: inherited }; byName[name] = s; out.push(s);
        }
        function fromPset(ps) {
          var nm = sval(m.get(ps, 'Name'));
          if (m.isA(ps, 'IfcPropertySet')) return [nm, m.refs(m.get(ps, 'HasProperties')).map(prop)];
          if (m.isA(ps, 'IfcElementQuantity')) return [nm, m.refs(m.get(ps, 'Quantities')).map(qty)];
          if (m.isA(ps, 'IfcPreDefinedPropertySet') || m.isA(ps, 'IfcPropertySetDefinition')) { // voorgedefinieerde sets: attributen als properties
            var attrs = S.attrs(ps.n).filter(function (a) { return !S.isSub('IfcRoot', a.name) && ['GlobalId', 'OwnerHistory', 'Name', 'Description'].indexOf(a.name) < 0; });
            return [sval(m.get(ps, 'Name')) || ps.n, attrs.map(function (a) { var t = typeof a.type === 'string' ? a.type.toUpperCase() : null; var mv = mval(ps.args[a.idx], t); return { name: a.name, values: mv ? [mv] : [], dataType: mv && mv.dataType ? mv.dataType : t }; })];
          }
          return null;
        }
        function prop(p) {
          var nm = sval(m.get(p, 'Name')), vals = [], dt = null, unsupported = false;
          var unit = m.get(p, 'Unit');
          if (p.n === 'IfcPropertySingleValue') { var v = m.get(p, 'NominalValue'); dt = v && v.t || null; var mv = mval(v, null, unit); if (mv) vals.push(mv); }
          else if (p.n === 'IfcPropertyEnumeratedValue') { (m.get(p, 'EnumerationValues') || []).forEach(function (v) { dt = dt || v.t; var mv = mval(v, null, unit); if (mv) vals.push(mv); }); }
          else if (p.n === 'IfcPropertyListValue') { (m.get(p, 'ListValues') || []).forEach(function (v) { dt = dt || v.t; var mv = mval(v, null, unit); if (mv) vals.push(mv); }); }
          else if (p.n === 'IfcPropertyBoundedValue') { ['UpperBoundValue', 'LowerBoundValue', 'SetPointValue'].forEach(function (a) { var v = m.get(p, a); if (v) { dt = dt || v.t; var mv = mval(v, null, unit); if (mv) vals.push(mv); } }); }
          else if (p.n === 'IfcPropertyTableValue') { ['DefiningValues', 'DefinedValues'].forEach(function (a) { (m.get(p, a) || []).forEach(function (v) { dt = dt || v.t; var mv = mval(v, null, unit); if (mv) vals.push(mv); }); }); }
          else unsupported = true; // complex / reference
          return { name: nm, values: vals, dataType: dt, unsupported: unsupported };
        }
        function qty(q) {
          var qt = QTYTYPE[q.type]; var nm = sval(m.get(q, 'Name'));
          if (!qt) return { name: nm, values: [], dataType: null, unsupported: true };
          var mv = mval(m.get(q, qt[0]), qt[1], m.get(q, 'Unit'));
          return { name: nm, values: mv ? [mv] : [], dataType: qt[1] };
        }
        // occurrence eerst (overschrijft), dan type
        (R.objPsets.get(el.id) || []).forEach(function (ps) { var r = fromPset(ps); if (r && r[0] !== null) addSet(r[0], r[1], false); });
        if (m.isA(el, 'IfcTypeObject')) m.refs(m.get(el, 'HasPropertySets')).forEach(function (ps) { var r = fromPset(ps); if (r && r[0] !== null) addSet(r[0], r[1], false); });
        var t = m.isA(el, 'IfcObject') ? m.typeOf(el) : null;
        if (t) {
          m.refs(m.get(t, 'HasPropertySets')).forEach(function (ps) { var r = fromPset(ps); if (r && r[0] !== null) addSet(r[0], r[1], true); });
          (R.objPsets.get(t.id) || []).forEach(function (ps) { var r = fromPset(ps); if (r && r[0] !== null) addSet(r[0], r[1], true); });
        }
        // materiaaleigenschappen
        if (m.isA(el, 'IfcMaterialDefinition') || el.n === 'IfcMaterial') {
          m.of('IfcMaterialProperties').forEach(function (mp) {
            var mat = m.get(mp, 'Material'); if (!mat || mat.r !== el.id) return;
            var nm = sval(m.get(mp, 'Name'));
            var list = m.get(mp, 'Properties') !== undefined ? m.refs(m.get(mp, 'Properties')) : m.refs(m.get(mp, 'ExtendedProperties'));
            addSet(nm, list.map(prop), false);
          });
        }
        return out;
      }
      function propertyEval(f, el) {
        var sets = propsOf(el).filter(function (s) { return matchName(f.propertySet, s.pset); });
        if (!sets.length) return { ok: false, absent: true, msg: 'property set ' + label(f.propertySet) + ' ontbreekt' };
        var found = 0;
        for (var k = 0; k < sets.length; k++) {
          var props = sets[k].props.filter(function (p) { return matchName(f.baseName, p.name); });
          if (!props.length) return { ok: false, absent: true, msg: sets[k].pset + ': property ' + label(f.baseName) + ' ontbreekt' };
          for (var j = 0; j < props.length; j++) {
            var p = props[j]; found++;
            if (p.unsupported) return { ok: false, msg: sets[k].pset + '.' + p.name + ': complexe/referentie-properties worden niet ondersteund' };
            var vals = p.values.filter(function (v) { return !v.empty; });
            if (!vals.length) return { ok: false, msg: sets[k].pset + '.' + p.name + ' heeft geen waarde' };
            if (f.dataType) { vals = vals.filter(function (v) { return (v.dataType || p.dataType || '').toUpperCase() === f.dataType.toUpperCase(); }); if (!vals.length) return { ok: false, msg: sets[k].pset + '.' + p.name + ': datatype ' + p.dataType + ', verwacht ' + f.dataType }; }
            if (f.value && !vals.some(function (v) { return matchValue(f.value, v); })) return { ok: false, msg: sets[k].pset + '.' + p.name + " = '" + p.values.map(function (v) { return v.value; }).join(', ') + "' voldoet niet aan " + label(f.value) };
          }
        }
        return { ok: found > 0 };
      }
      function classificationsOf(el) { // [{system, ids:[...]}]
        function refsOf(x) {
          var out = [];
          (R.classOf.get(x.id) || []).forEach(function (c) {
            if (!c) return;
            var ids = [], sys = null, cur = c, g = 0;
            if (m.isA(c, 'IfcClassification')) { out.push({ system: sval(m.get(c, 'Name')), ids: [] }); return; }
            while (cur && g++ < 50) {
              if (m.isA(cur, 'IfcClassificationReference')) { var idv = sval(m.get(cur, sk === 'IFC2X3' ? 'ItemReference' : 'Identification')); if (idv) ids.push(idv); cur = m.ref(m.get(cur, 'ReferencedSource')); }
              else if (m.isA(cur, 'IfcClassification')) { sys = sval(m.get(cur, 'Name')); break; }
              else break;
            }
            out.push({ system: sys, ids: ids, full: !!sys });
          });
          return out;
        }
        var own = refsOf(el);
        if (!m.isA(el, 'IfcRoot') && m.has('IfcExternalReferenceRelationship')) m.of('IfcExternalReferenceRelationship').forEach(function (er) { if (!(m.get(er, 'RelatedResourceObjects') || []).some(function (x) { return x.r === el.id; })) return; var c = m.ref(m.get(er, 'RelatingReference')); if (!c || !m.isA(c, 'IfcClassificationReference')) return; var ids = [], cur = c, sys = null, g = 0; while (cur && g++ < 50) { if (m.isA(cur, 'IfcClassificationReference')) { var idv = sval(m.get(cur, 'Identification')); if (idv) ids.push(idv); cur = m.ref(m.get(cur, 'ReferencedSource')); } else { if (m.isA(cur, 'IfcClassification')) sys = sval(m.get(cur, 'Name')); break; } } own.push({ system: sys, ids: ids }); });
        var t = m.isA(el, 'IfcObject') ? m.typeOf(el) : null;
        if (t) { var ts = refsOf(t); ts.forEach(function (x) { if (!own.some(function (o) { return o.system === x.system; })) own.push(x); }); }
        return own;
      }
      function classificationEval(f, el) {
        var cl = classificationsOf(el);
        if (!cl.length) return { ok: false, absent: true, msg: 'geen classificatie' };
        var cand = cl.filter(function (c) { return !f.system || matchName(f.system, c.system); });
        if (!cand.length) return { ok: false, msg: 'geen classificatie in systeem ' + label(f.system) };
        if (!f.value) return { ok: true };
        var ok = cand.some(function (c) { return c.ids.some(function (id) { return matchName(f.value, id); }); });
        return ok ? { ok: true } : { ok: false, msg: 'classificatie ' + cand.map(function (c) { return c.ids[0]; }).join(', ') + ' voldoet niet aan ' + label(f.value) };
      }
      function materialNames(el) {
        function direct(x) { return (R.matOf.get(x.id) || []).filter(Boolean); }
        var mats = direct(el);
        if (!mats.length && m.isA(el, 'IfcObject')) { var t = m.typeOf(el); if (t) mats = direct(t); }
        var names = [];
        function add(v) { var s = sval(v); if (s) names.push(s); }
        function walk(x) {
          if (!x) return;
          var n = x.n;
          if (n === 'IfcMaterial') { add(m.get(x, 'Name')); add(m.get(x, 'Category')); }
          else if (n === 'IfcMaterialList') m.refs(m.get(x, 'Materials')).forEach(walk);
          else if (n === 'IfcMaterialLayerSetUsage') walk(m.ref(m.get(x, 'ForLayerSet')));
          else if (n === 'IfcMaterialProfileSetUsage' || n === 'IfcMaterialProfileSetUsageTapering') walk(m.ref(m.get(x, 'ForProfileSet')));
          else if (n === 'IfcMaterialLayerSet') { add(m.get(x, 'LayerSetName')); m.refs(m.get(x, 'MaterialLayers')).forEach(walk); }
          else if (m.isA(x, 'IfcMaterialLayer')) { add(m.get(x, 'Name')); add(m.get(x, 'Category')); walk(m.ref(m.get(x, 'Material'))); }
          else if (n === 'IfcMaterialProfileSet') { add(m.get(x, 'Name')); m.refs(m.get(x, 'MaterialProfiles')).forEach(walk); }
          else if (m.isA(x, 'IfcMaterialProfile')) { add(m.get(x, 'Name')); add(m.get(x, 'Category')); walk(m.ref(m.get(x, 'Material'))); }
          else if (n === 'IfcMaterialConstituentSet') { add(m.get(x, 'Name')); m.refs(m.get(x, 'MaterialConstituents')).forEach(walk); }
          else if (n === 'IfcMaterialConstituent') { add(m.get(x, 'Name')); add(m.get(x, 'Category')); walk(m.ref(m.get(x, 'Material'))); }
        }
        mats.forEach(walk);
        return { any: mats.length > 0, names: names };
      }
      function materialEval(f, el) {
        var mt = materialNames(el);
        if (!mt.any) return { ok: false, absent: true, msg: 'geen materiaal' };
        if (!f.value) return { ok: true };
        return mt.names.some(function (n) { return matchName(f.value, n); }) ? { ok: true } : { ok: false, msg: 'materiaal ' + (mt.names.join(', ') || '(zonder naam)') + ' voldoet niet aan ' + label(f.value) };
      }
      function partOfEval(f, el) {
        var rel = f.relation ? f.relation.toUpperCase() : null;
        function wholeOk(w) { return !f.entity || entityMatch(f.entity, w); }
        var cands = [];
        function chain(map, start) { var out = [], cur = start, g = 0; while (cur && g++ < 100) { var p = (map.get(cur.id) || [])[0]; if (!p) break; out.push(p); cur = p; } return out; }
        if (!rel || rel === 'IFCRELAGGREGATES') cands = cands.concat(chain(R.aggParent, el));
        if (!rel || rel === 'IFCRELASSIGNSTOGROUP') cands = cands.concat((R.groupOf.get(el.id) || []).filter(Boolean));
        if (!rel || rel === 'IFCRELCONTAINEDINSPATIALSTRUCTURE') {
          var c0 = (R.contained.get(el.id) || [])[0];
          if (c0) { cands.push(c0); cands = cands.concat(chain(R.aggParent, c0)); }
        }
        if (!rel || rel === 'IFCRELNESTS') cands = cands.concat(chain(R.nestParent, el));
        if (!rel || rel === 'IFCRELVOIDSELEMENT IFCRELFILLSELEMENT' || rel === 'IFCRELVOIDSELEMENT' || rel === 'IFCRELFILLSELEMENT') {
          (R.fills.get(el.id) || []).forEach(function (op) { if (!op) return; (R.voids.get(op.id) || []).forEach(function (h) { if (h) cands.push(h); }); });
          (R.voids.get(el.id) || []).forEach(function (h) { if (h) cands.push(h); });
        }
        return cands.some(wholeOk) ? { ok: true } : { ok: false, absent: true, msg: 'niet onderdeel van ' + (f.entity ? label(f.entity.name) : 'een geheel') + (rel ? ' via ' + rel : '') };
      }
      function label(spec) { if (!spec) return ''; if (spec.simple !== undefined) return "'" + spec.simple + "'"; if (spec.enumeration) return '[' + spec.enumeration.join(', ') + ']'; if (spec.patterns) return '/' + spec.patterns.join('|') + '/'; return 'restrictie'; }

      function evalFacet(f, el) {
        switch (f.type) {
          case 'entity': return entityMatch(f, el) ? { ok: true } : { ok: false, msg: 'entiteit ' + el.type + (f.predefinedType ? '.' + predefinedType(el) : '') + ' voldoet niet aan ' + label(f.name) + (f.predefinedType ? ' / ' + label(f.predefinedType) : '') };
          case 'attribute': return attributeEval(f, el);
          case 'property': return propertyEval(f, el);
          case 'classification': return classificationEval(f, el);
          case 'material': return materialEval(f, el);
          case 'partOf': return partOfEval(f, el);
        }
        return { ok: false, msg: 'onbekend facet ' + f.type };
      }
      function applies(f, el) {
        if (f.type === 'entity') return entityMatch(f, el);
        var r = evalFacet(f, el); return r.ok;
      }
      // IDS-validiteit (beperkt)
      function invalidReason(spec) {
        var all = spec.applicability.concat(spec.requirements);
        for (var k = 0; k < all.length; k++) {
          var f = all[k];
          var ents = f.type === 'entity' ? [f] : f.type === 'partOf' && f.entity ? [f.entity] : [];
          for (var e = 0; e < ents.length; e++) {
            var nm = ents[e].name; if (!nm) return 'entity-facet zonder naam';
            var list = specStrings(nm);
            if (nm.patterns) { if (!m.of('IfcRoot').length) {} }
            for (var q = 0; q < list.length; q++) { if (list[q] !== list[q].toUpperCase()) return "entiteitnaam '" + list[q] + "' moet in hoofdletters"; if (!validEntity(list[q])) return "entiteit '" + list[q] + "' bestaat niet in " + schemaId; }
          }
          if (f.type === 'property' && f.dataType) {
            var dt = f.dataType.toUpperCase(); if (dt !== f.dataType) return "dataType '" + f.dataType + "' moet in hoofdletters";
            if (!S.typeUpper[dt]) return "dataType '" + f.dataType + "' bestaat niet in " + schemaId;
            var tn = S.typeUpper[dt], base = S.simpleBase(tn);
            var vals = specStrings(f.value);
            if (base === 'INTEGER' && vals.some(function (v) { return !INTRE.test(v); })) return 'gehele waarde met decimalen voor ' + f.dataType;
            if ((base === 'REAL' || base === 'NUMBER' || base === 'INTEGER') && vals.some(function (v) { return !NUMRE.test(v); })) return "ongeldig getal in waarde voor " + f.dataType;
            if (base === 'BOOLEAN' && vals.some(function (v) { return v !== 'true' && v !== 'false'; })) return 'booleans moeten als true/false';
            if (f.value && f.value.patterns && base !== 'STRING') return 'patroon op een niet-tekstwaarde';
          }
          if (f.type === 'attribute' && f.name && f.name.simple !== undefined) {
            var ok = false, isInv = false, isDer = false, typ = null;
            var app = spec.applicability.filter(function (x) { return x.type === 'entity'; })[0];
            var en = app ? specStrings(app.name).map(function (n) { return S.upper[n] || (MAP2X3[n] && MAP2X3[n][0]); }).filter(Boolean) : [];
            en.forEach(function (n) {
              var a = S.attrs(n).filter(function (x) { return x.name === f.name.simple; })[0];
              if (a) { ok = true; if (a.derived) isDer = true; typ = a.type; }
              var x = n; while (x) { (S.ents[x].inv || []).forEach(function (iv) { if (iv[0] === f.name.simple) isInv = true; }); x = S.ents[x].s; }
            });
            if (en.length) {
              if (isInv) return "inverse attribuut '" + f.name.simple + "' kan niet worden gecontroleerd";
              if (isDer) return "afgeleid attribuut '" + f.name.simple + "' kan niet worden gecontroleerd";
              if (!ok) return "attribuut '" + f.name.simple + "' bestaat niet";
              if (f.value && typ) {
                var t2 = Array.isArray(typ) ? null : typ;
                if (Array.isArray(typ)) return 'waardecontrole op een lijstattribuut is niet mogelijk';
                if (S.ents[t2]) return 'waardecontrole op een objectverwijzing is niet mogelijk';
                if (S.types[t2] && S.types[t2].k === 'select') return 'waardecontrole op een select-attribuut is niet mogelijk';
                var b2 = S.simpleBase(t2), vals2 = specStrings(f.value);
                if (b2 === 'INTEGER' && vals2.some(function (v) { return !INTRE.test(v); })) return 'gehele waarde met decimalen';
                if ((b2 === 'REAL' || b2 === 'NUMBER') && vals2.some(function (v) { return !NUMRE.test(v); })) return 'ongeldig getal';
                if ((b2 === 'BOOLEAN' || b2 === 'LOGICAL') && vals2.some(function (v) { return v !== 'true' && v !== 'false'; })) return 'booleans moeten als true/false';
                if (f.value.patterns && b2 !== 'STRING' && !(S.types[t2] && S.types[t2].k === 'enum')) return 'patroon op een niet-tekstwaarde';
              }
            }
          }
          if (f.type === 'partOf' && f.relation) {
            var okRel = ['IFCRELAGGREGATES', 'IFCRELASSIGNSTOGROUP', 'IFCRELCONTAINEDINSPATIALSTRUCTURE', 'IFCRELNESTS', 'IFCRELVOIDSELEMENT IFCRELFILLSELEMENT'];
            if (okRel.indexOf(f.relation) < 0) return "onbekende partOf-relatie '" + f.relation + "'";
            if (f.relation === 'IFCRELASSIGNSTOGROUP' && f.entity && f.entity.predefinedType && sk === 'IFC2X3') {}
          }
        }
        if (spec.maxOccurs === 0 && spec.requirements.length) return 'verboden specificatie (maxOccurs=0) mag geen eisen hebben';
        return null;
      }

      var all = []; m.M.forEach(function (inst) { if (inst.n) all.push(inst); });
      all.sort(function (a, b) { return a.id - b.id; });
      var results = ids.specs.map(function (spec) {
        var r = { name: spec.name, identifier: spec.identifier, description: spec.description, instructions: spec.instructions, ifcVersion: spec.ifcVersion, minOccurs: spec.minOccurs, maxOccurs: spec.maxOccurs, applicable: 0, passed: 0, failed: 0, failures: [], status: 'pass', facets: spec.requirements.map(function (f) { return describe(f); }), appl: spec.applicability.map(describe) };
        if (spec.ifcVersion.length && spec.ifcVersion.indexOf(schemaId) < 0 && !(schemaId === 'IFC4X3_ADD2' && spec.ifcVersion.indexOf('IFC4X3') >= 0)) r.versionNote = 'Specificatie is opgesteld voor ' + spec.ifcVersion.join(', ') + '; model is ' + schemaId;
        var inv = invalidReason(spec);
        if (inv) { r.status = 'invalid'; r.note = 'Ongeldige IDS-specificatie: ' + inv; return r; }
        all.forEach(function (el) {
          if (!spec.applicability.length) return;
          for (var k = 0; k < spec.applicability.length; k++) if (!applies(spec.applicability[k], el)) return;
          r.applicable++;
          var fails = [];
          spec.requirements.forEach(function (f, idx) {
            var res = evalFacet(f, el);
            if (f.cardinality === 'prohibited') { if (res.ok) fails.push({ facet: idx, msg: 'verboden: ' + describe(f) + ' is wel aanwezig' }); }
            else if (f.cardinality === 'optional') { if (!res.ok && !res.absent) fails.push({ facet: idx, msg: res.msg }); }
            else if (!res.ok) fails.push({ facet: idx, msg: res.msg });
          });
          if (fails.length) { r.failed++; if (r.failures.length < 200) r.failures.push({ id: el.id, label: m.label(el), msgs: fails.map(function (x) { return x.msg; }) }); }
          else r.passed++;
        });
        if (spec.maxOccurs === 0) { r.status = r.applicable > 0 ? 'fail' : 'pass'; if (r.applicable) r.note = r.applicable + ' objecten voldoen aan een verboden toepasbaarheid'; }
        else if (r.failed) r.status = 'fail';
        else if (r.applicable < spec.minOccurs) { r.status = 'fail'; r.note = 'Minstens ' + spec.minOccurs + ' toepasbaar object vereist, gevonden ' + r.applicable; }
        else if (spec.maxOccurs !== Infinity && r.applicable > spec.maxOccurs) { r.status = 'fail'; r.note = 'Hooguit ' + spec.maxOccurs + ' toepasbare objecten toegestaan, gevonden ' + r.applicable; }
        return r;
      });
      return { title: ids.title, version: ids.version, specs: results, schema: schemaId };
    }
    function describe(f) {
      var c = f.cardinality && f.cardinality !== 'required' ? ' (' + ({ optional: 'optioneel', prohibited: 'verboden' }[f.cardinality] || f.cardinality) + ')' : '';
      function l(s) { if (!s) return '…'; if (s.simple !== undefined) return s.simple; if (s.enumeration) return s.enumeration.join(' of '); if (s.patterns) return 'patroon ' + s.patterns.join(' | '); var b = []; ['minInclusive', 'minExclusive', 'maxInclusive', 'maxExclusive', 'length', 'minLength', 'maxLength'].forEach(function (k) { if (s[k] !== undefined) b.push(k + ' ' + s[k]); }); return b.join(', ') || 'restrictie'; }
      switch (f.type) {
        case 'entity': return 'Entiteit ' + l(f.name) + (f.predefinedType ? ' (' + l(f.predefinedType) + ')' : '') + c;
        case 'attribute': return 'Attribuut ' + l(f.name) + (f.value ? ' = ' + l(f.value) : ' gevuld') + c;
        case 'property': return 'Property ' + l(f.propertySet) + '.' + l(f.baseName) + (f.dataType ? ' [' + f.dataType + ']' : '') + (f.value ? ' = ' + l(f.value) : '') + c;
        case 'classification': return 'Classificatie' + (f.system ? ' ' + l(f.system) : '') + (f.value ? ' ' + l(f.value) : '') + c;
        case 'material': return 'Materiaal' + (f.value ? ' ' + l(f.value) : '') + c;
        case 'partOf': return 'Onderdeel van ' + (f.entity ? l(f.entity.name) : '…') + (f.relation ? ' via ' + f.relation : '') + c;
      }
      return f.type;
    }
    return { run: run };
  }

  var api = { parseIds: parseIds, parseXml: parseXml, createIdsChecker: createIdsChecker, matchValue: matchValue };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IdsChecker = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
