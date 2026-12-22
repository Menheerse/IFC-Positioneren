/* B-IM modelvergelijking — twee IFC-modellen (IFC2x3, IFC4, IFC4.3) per object vergelijken.
 * Koppeling op GlobalId, optioneel aanvullend op Tag (bv. Revit ElementId) voor objecten met een nieuwe GlobalId.
 * Vereist checker.js (Model, sval, plain, num).
 */
(function (root) {
  'use strict';
  var C = (typeof module !== 'undefined' && module.exports) ? require('./checker.js') : root.IfcChecker;
  var sval = C.sval, num = C.num, DERIVED = C.DERIVED;
  function Geo() { return (typeof module !== 'undefined' && module.exports) ? require('./geom.js') : root.IfcGeom; }

  function cyrb53(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0, ch; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  function fmtNum(x) { if (!isFinite(x)) return String(x); var r = +x.toPrecision(10); return String(Math.abs(r) < 1e-9 ? 0 : r); }

  function summarize(m, opts) {
    var S = m.S, R = m.rel(), sk = m.skey, ls = m.lengthScale();
    var precMm = opts.posTol || 1; // mm
    // --- plaatsing (absoluut, in meter)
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
    function mul(A, B) { var o = []; for (var i = 0; i < 3; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 3; k++) s += A[i * 4 + k] * B[k * 4 + j]; if (j === 3) s += A[i * 4 + 3]; o.push(s); } return o; }
    function abs(pl, depth) {
      if (!pl || depth > 60) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
      if (absCache.has(pl.id)) return absCache.get(pl.id);
      var res;
      if (pl.n === 'IfcLocalPlacement') res = mul(abs(m.ref(m.get(pl, 'PlacementRelTo')), depth + 1), mat(m.ref(m.get(pl, 'RelativePlacement'))));
      else if (pl.n === 'IfcLinearPlacement' && m.get(pl, 'CartesianPosition')) res = mul(abs(m.ref(m.get(pl, 'PlacementRelTo')), depth + 1), mat(m.ref(m.get(pl, 'CartesianPosition'))));
      else res = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
      absCache.set(pl.id, res); return res;
    }
    // --- geometrie-vingerafdruk (recursief, getallen afgerond; onafhankelijk van #nummers)
    var fpCache = new Map(), scale = ls;
    function fp(id, depth) {
      if (fpCache.has(id)) return fpCache.get(id);
      var inst = m.M.get(id); if (!inst || depth > 200) return 'x';
      fpCache.set(id, '…'); // cyclusbescherming
      var parts = [inst.type];
      (function walk(v) {
        if (v === null || v === undefined) { parts.push('$'); return; }
        if (v === DERIVED) { parts.push('*'); return; }
        if (Array.isArray(v)) { parts.push('('); v.forEach(walk); parts.push(')'); return; }
        if (v.r !== undefined) { parts.push('#' + fp(v.r, depth + 1)); return; }
        if (v.n !== undefined) { var x = parseFloat(v.n); parts.push(String(Math.round(x * scale * 1e4) / 1e4)); return; }
        if (v.t !== undefined) { parts.push(v.t + '('); walk(v.v); parts.push(')'); return; }
        if (v.s !== undefined) { parts.push("'" + v.s + "'"); return; }
        if (v.e !== undefined) { parts.push('.' + v.e + '.'); return; }
        parts.push('?');
      })(inst.args);
      var h = cyrb53(parts.join(','));
      fpCache.set(id, h); return h;
    }
    function geomOf(e) {
      var pr = m.ref(m.get(e, 'Representation')); if (!pr) return null;
      var reps = m.refs(m.get(pr, 'Representations'));
      if (!reps.length) return null;
      var out = {};
      reps.forEach(function (rep) { var idf = m.str(rep, 'RepresentationIdentifier') || '?'; var items = (m.get(rep, 'Items') || []).map(function (i) { return fp(i.r, 0); }).sort(); out[idf] = (m.str(rep, 'RepresentationType') || '') + ':' + cyrb53(items.join('|')); });
      return out;
    }
    // --- overige gegevens
    function storeyOf(e) {
      var cur = e, g = 0;
      while (cur && g++ < 50) {
        var c = (R.contained.get(cur.id) || [])[0];
        if (c) { var x = c, h = 0; while (x && h++ < 50) { if (m.isA(x, 'IfcBuildingStorey') || (S.ents.IfcFacilityPart && m.isA(x, 'IfcFacilityPart'))) return m.str(x, 'Name') || ('#' + x.id); x = (R.aggParent.get(x.id) || [])[0]; } return (m.str(c, 'Name') || c.n); }
        cur = (R.aggParent.get(cur.id) || [])[0] || (R.nestParent.get(cur.id) || [])[0] || (R.voids.get(cur.id) || [])[0];
      }
      return null;
    }
    function classOf(e) {
      var out = [];
      function scan(x) { (R.classOf.get(x.id) || []).forEach(function (c) { if (!c) return; var code = m.isA(c, 'IfcClassificationReference') ? (sval(m.get(c, sk === 'IFC2X3' ? 'ItemReference' : 'Identification')) || sval(m.get(c, 'Name'))) : sval(m.get(c, 'Name')); var src = m.isA(c, 'IfcClassificationReference') ? m.ref(m.get(c, 'ReferencedSource')) : null; var g = 0; while (src && m.isA(src, 'IfcClassificationReference') && g++ < 20) src = m.ref(m.get(src, 'ReferencedSource')); var sys = src ? sval(m.get(src, 'Name')) : ''; out.push((sys ? sys + ' ' : '') + (code || '')); }); }
      scan(e); var t = m.typeOf(e); if (t) scan(t);
      return out.filter(function (v, i, a) { return a.indexOf(v) === i; }).sort().join('; ');
    }
    function matsOf(e) {
      var names = [];
      function add(v) { var s = sval(v); if (s && names.indexOf(s) < 0) names.push(s); }
      function walk(x, d) {
        if (!x || d > 10) return; var n = x.n;
        if (n === 'IfcMaterial') add(m.get(x, 'Name'));
        else if (n === 'IfcMaterialList') m.refs(m.get(x, 'Materials')).forEach(function (y) { walk(y, d + 1); });
        else if (n === 'IfcMaterialLayerSetUsage') walk(m.ref(m.get(x, 'ForLayerSet')), d + 1);
        else if (/^IfcMaterialProfileSetUsage/.test(n)) walk(m.ref(m.get(x, 'ForProfileSet')), d + 1);
        else if (n === 'IfcMaterialLayerSet') m.refs(m.get(x, 'MaterialLayers')).forEach(function (l) { var t = num(m.get(l, 'LayerThickness')); var mm = m.ref(m.get(l, 'Material')); names.push((mm ? sval(m.get(mm, 'Name')) : '?') + (isFinite(t) ? ' ' + fmtNum(t * ls * 1000) + ' mm' : '')); });
        else if (n === 'IfcMaterialProfileSet') m.refs(m.get(x, 'MaterialProfiles')).forEach(function (p) { walk(m.ref(m.get(p, 'Material')), d + 1); });
        else if (n === 'IfcMaterialConstituentSet') m.refs(m.get(x, 'MaterialConstituents')).forEach(function (p) { walk(m.ref(m.get(p, 'Material')), d + 1); });
        else if (m.isA(x, 'IfcMaterialLayer') || m.isA(x, 'IfcMaterialProfile') || n === 'IfcMaterialConstituent') walk(m.ref(m.get(x, 'Material')), d + 1);
      }
      var mats = (R.matOf.get(e.id) || []).filter(Boolean);
      if (!mats.length) { var t = m.typeOf(e); if (t) mats = (R.matOf.get(t.id) || []).filter(Boolean); }
      mats.forEach(function (x) { walk(x, 0); });
      return names.join('; ');
    }
    function valStr(v) {
      if (v === null || v === undefined) return null;
      if (Array.isArray(v)) return v.map(valStr).join(', ');
      if (typeof v === 'number') return fmtNum(v);
      if (typeof v === 'boolean') return v ? 'True' : 'False';
      return String(v);
    }
    function propsOf(e) {
      var out = {};
      m.psetsOf(e).forEach(function (x) {
        var ps = x.pset, pn = m.str(ps, 'Name') || ps.n;
        if (m.isA(ps, 'IfcPropertySet')) m.refs(m.get(ps, 'HasProperties')).forEach(function (p) {
          var k = pn + '.' + m.str(p, 'Name'); if (out[k] !== undefined) return;
          var v;
          if (p.n === 'IfcPropertySingleValue') v = C.plain(m.get(p, 'NominalValue'));
          else if (p.n === 'IfcPropertyEnumeratedValue') v = C.plain(m.get(p, 'EnumerationValues'));
          else if (p.n === 'IfcPropertyListValue') v = C.plain(m.get(p, 'ListValues'));
          else if (p.n === 'IfcPropertyBoundedValue') v = [C.plain(m.get(p, 'LowerBoundValue')), C.plain(m.get(p, 'UpperBoundValue'))];
          else v = p.n;
          out[k] = valStr(v);
        });
        else if (m.isA(ps, 'IfcElementQuantity')) m.refs(m.get(ps, 'Quantities')).forEach(function (q) {
          var k = pn + '.' + m.str(q, 'Name'); if (out[k] !== undefined) return;
          var a = S.attrs(q.n).filter(function (at) { return /Value$/.test(at.name) && at.name !== 'Formula'; })[0];
          var v = a ? num(q.args[a.idx]) : NaN;
          out[k] = isFinite(v) ? fmtNum(v) : null;
        });
      });
      return out;
    }
    function ptype(e) {
      var t = m.typeOf(e), p = m.get(e, 'PredefinedType');
      var v = p && p.e && p.e !== 'NOTDEFINED' ? (p.e === 'USERDEFINED' ? sval(m.get(e, 'ObjectType')) || 'USERDEFINED' : p.e) : null;
      if (!v && t) { var tp = m.get(t, 'PredefinedType'); if (tp && tp.e && tp.e !== 'NOTDEFINED') v = tp.e === 'USERDEFINED' ? sval(m.get(t, 'ElementType')) || 'USERDEFINED' : tp.e; }
      return v;
    }
    var recs = new Map(), byTag = new Map(), total = 0;
    var cls = opts.includeOpenings ? 'IfcProduct' : 'IfcProduct';
    m.of(cls).forEach(function (e) {
      if (!opts.includeOpenings && m.isA(e, 'IfcFeatureElement')) return;
      if (S.ents.IfcPort && m.isA(e, 'IfcPort')) return;
      total++;
      var gid = sval(e.args[0]);
      var Mx = m.get(e, 'ObjectPlacement') ? abs(m.ref(m.get(e, 'ObjectPlacement')), 0) : null;
      var t = m.typeOf(e);
      var rec = {
        id: e.id, gid: gid, cls: e.n, name: m.str(e, 'Name') || '',
        attr: { Name: m.str(e, 'Name'), Description: m.str(e, 'Description'), ObjectType: m.str(e, 'ObjectType'), Tag: m.get(e, 'Tag') !== undefined ? m.str(e, 'Tag') : undefined, LongName: m.get(e, 'LongName') !== undefined ? m.str(e, 'LongName') : undefined, PredefinedType: ptype(e) },
        type: t ? (t.n + ': ' + (m.str(t, 'Name') || '')) : null,
        storey: storeyOf(e), cls2: classOf(e), mat: matsOf(e), props: propsOf(e),
        pos: Mx ? [Mx[3] * ls, Mx[7] * ls, Mx[11] * ls] : null,
        rot: Mx ? [Mx[0], Mx[4], Mx[8], Mx[2], Mx[6], Mx[10]] : null,
        geom: geomOf(e)
      };
      if (gid) recs.set(gid, rec);
      var tag = rec.attr.Tag; if (tag) { var l = byTag.get(e.n + '|' + tag); if (!l) byTag.set(e.n + '|' + tag, l = []); l.push(rec); }
    });
    return { recs: recs, byTag: byTag, total: total, sid: m.skey, unit: ls };
  }

  function diff(a, b, opts) {
    var ch = [], tol = (opts.posTol || 1) / 1000, ign = opts.ignore || {};
    function add(cat, key, x, y) { if (ign[cat]) return; ch.push({ cat: cat, key: key, a: x === undefined || x === null || x === '' ? '—' : String(x), b: y === undefined || y === null || y === '' ? '—' : String(y) }); }
    if (a.cls !== b.cls) add('Klasse', 'IFC-klasse', a.cls, b.cls);
    Object.keys(a.attr).forEach(function (k) { var x = a.attr[k], y = b.attr[k]; if (x === undefined || y === undefined) return; var nx = x || '', ny = y || ''; if (k === 'PredefinedType') { nx = nx.toUpperCase(); ny = ny.toUpperCase(); } if (nx !== ny) add('Attributen', k, x, y); });
    if ((a.type || '') !== (b.type || '')) add('Type', 'Type-object', a.type, b.type);
    if ((a.storey || '') !== (b.storey || '')) add('Bouwlaag', 'Bouwlaag', a.storey, b.storey);
    if (a.cls2 !== b.cls2) add('Classificatie', 'Classificatie', a.cls2, b.cls2);
    if (a.mat !== b.mat) add('Materiaal', 'Materiaal', a.mat, b.mat);
    var keys = {}; Object.keys(a.props).concat(Object.keys(b.props)).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).sort().forEach(function (k) {
      var x = a.props[k], y = b.props[k];
      if (x === y) return;
      if (x !== undefined && y !== undefined && x !== null && y !== null) { var nx = parseFloat(x), ny = parseFloat(y); if (isFinite(nx) && isFinite(ny) && /^-?[\d.eE+-]+$/.test(x) && /^-?[\d.eE+-]+$/.test(y) && Math.abs(nx - ny) <= 1e-6 * Math.max(1, Math.abs(nx))) return; }
      add('Eigenschappen', k, x === undefined ? '(ontbreekt)' : x, y === undefined ? '(ontbreekt)' : y);
    });
    if (a.pos && b.pos) {
      var ax = opts.axes || { x: true, y: true, z: true };
      var d = Math.hypot(ax.x === false ? 0 : a.pos[0] - b.pos[0], ax.y === false ? 0 : a.pos[1] - b.pos[1], ax.z === false ? 0 : a.pos[2] - b.pos[2]);
      if (d > tol) add('Positie', 'Verplaatst ' + fmtNum(Math.round(d * 1000)) + ' mm', a.pos.map(function (v) { return (Math.round(v * 1000) / 1000).toFixed(3); }).join(', '), b.pos.map(function (v) { return (Math.round(v * 1000) / 1000).toFixed(3); }).join(', '));
      var rd = 0; for (var i = 0; i < 6; i++) rd = Math.max(rd, Math.abs(a.rot[i] - b.rot[i]));
      if (rd > 1e-4 && opts.rotation !== false) { var ang = Math.round(Math.atan2(b.rot[1], b.rot[0]) * 1800 / Math.PI) / 10 - Math.round(Math.atan2(a.rot[1], a.rot[0]) * 1800 / Math.PI) / 10; add('Positie', 'Gedraaid', 'richting ' + (Math.round(Math.atan2(a.rot[1], a.rot[0]) * 1800 / Math.PI) / 10) + '°', 'richting ' + (Math.round(Math.atan2(b.rot[1], b.rot[0]) * 1800 / Math.PI) / 10) + '°' + (ang ? ' (Δ ' + ang + '°)' : '')); }
    } else if (!!a.pos !== !!b.pos) add('Positie', 'Plaatsing', a.pos ? 'aanwezig' : 'geen', b.pos ? 'aanwezig' : 'geen');
    var ga = a.geom || {}, gb = b.geom || {};
    var gk = {}; Object.keys(ga).concat(Object.keys(gb)).forEach(function (k) { gk[k] = 1; });
    Object.keys(gk).forEach(function (k) { if (ga[k] !== gb[k]) add('Geometrie', 'Representatie ' + k, ga[k] ? ga[k].split(':')[0] || 'aanwezig' : '(geen)', gb[k] ? (gb[k].split(':')[0] || 'aanwezig') + (ga[k] ? ' (gewijzigd)' : '') : '(geen)'); });
    return ch;
  }

  // driehoeksnet voor de 3D-weergave: alle objecten van B, plus verwijderde en (oude versie van) gewijzigde objecten van A
  function buildMesh(mA, mB, A, B, items, opts, prog) {
    var gA = Geo().createGeometry(mA), gB = Geo().createGeometry(mB);
    var byA = new Map(), byB = new Map();
    items.forEach(function (it, i) { if (it.ida) byA.set(it.ida, i); if (it.idb) byB.set(it.idb, i); });
    var org = [];
    B.recs.forEach(function (r) { var e = mB.M.get(r.id), o = e && gB.origin(e); if (o) org.push(o); });
    if (!org.length) A.recs.forEach(function (r) { var e = mA.M.get(r.id), o = e && gA.origin(e); if (o) org.push(o); });
    function med(k) { var v = org.map(function (o) { return o[k]; }).sort(function (a, b) { return a - b; }); return v.length ? Math.round(v[v.length >> 1]) : 0; }
    var off = [med(0), med(1), med(2)];
    var cap = opts.maxVerts || 6000000, pos = new Float32Array(1 << 20), oid = new Uint32Array(1 << 18), nv = 0, objs = [], noGeom = 0, cut = false;
    function add(side, g, e, s, item, rec) {
      if (cut) return;
      var tri = g.product(e);
      if (!tri) { noGeom++; return; }
      var vc = tri.length / 3;
      if (nv + vc > cap) { cut = true; return; }
      while ((nv + vc) * 3 > pos.length) { var np = new Float32Array(pos.length * 2); np.set(pos); pos = np; }
      while (nv + vc > oid.length) { var no = new Uint32Array(oid.length * 2); no.set(oid); oid = no; }
      var k = objs.length, bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (var i = 0; i < tri.length; i += 3) {
        var x = tri[i] - off[0], y = tri[i + 1] - off[1], z = tri[i + 2] - off[2], j = (nv * 3) + i;
        pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
        if (x < bb[0]) bb[0] = x; if (y < bb[1]) bb[1] = y; if (z < bb[2]) bb[2] = z; if (x > bb[3]) bb[3] = x; if (y > bb[4]) bb[4] = y; if (z > bb[5]) bb[5] = z;
      }
      oid.fill(k, nv, nv + vc); nv += vc;
      objs.push({ side: side, s: s, item: item === undefined ? -1 : item, cls: rec.cls, name: rec.name, gid: rec.gid, storey: rec.storey, bb: bb.map(function (v) { return Math.round(v * 1000) / 1000; }) });
    }
    var n = 0, tot = B.recs.size + items.length;
    B.recs.forEach(function (r) { var e = mB.M.get(r.id); if (!e) return; var i = byB.get(r.id); add('b', gB, e, i === undefined ? 'same' : items[i].s, i, r); if (++n % 2000 === 0) prog('3D-geometrie opbouwen… ' + n + ' objecten', 0.9 + 0.08 * n / tot); });
    A.recs.forEach(function (r) { var i = byA.get(r.id); if (i === undefined) return; var e = mA.M.get(r.id); if (!e) return; add('a', gA, e, items[i].s === 'removed' ? 'removed' : 'old', i, r); });
    return { pos: pos.slice(0, nv * 3), oid: oid.slice(0, nv), objs: objs, offset: off, noGeom: noGeom, truncated: cut, verts: nv };
  }

  function createComparer(checker) {
    function compare(textA, textB, opts) {
      opts = opts || {};
      var prog = opts.onProgress || function () {};
      prog('Model A inlezen…', 0.05);
      var LA = checker.load(textA);
      if (!LA.model) throw new Error('Model A: schema ' + (LA.sid || '?') + ' wordt niet ondersteund (IFC2X3, IFC4, IFC4X3_ADD2).');
      prog('Model B inlezen…', 0.25);
      var LB = checker.load(textB);
      if (!LB.model) throw new Error('Model B: schema ' + (LB.sid || '?') + ' wordt niet ondersteund (IFC2X3, IFC4, IFC4X3_ADD2).');
      prog('Objecten van model A analyseren…', 0.45);
      var A = summarize(LA.model, opts);
      prog('Objecten van model B analyseren…', 0.65);
      var B = summarize(LB.model, opts);
      prog('Vergelijken…', 0.85);
      var items = [], counts = { same: 0, changed: 0, added: 0, removed: 0 }, byClass = {}, byCat = {};
      function cl(c) { return byClass[c] || (byClass[c] = { cls: c, a: 0, b: 0, same: 0, changed: 0, added: 0, removed: 0 }); }
      A.recs.forEach(function (r) { cl(r.cls).a++; });
      B.recs.forEach(function (r) { cl(r.cls).b++; });
      var matchedB = new Set(), pairs = [];
      A.recs.forEach(function (ra, gid) { var rb = B.recs.get(gid); if (rb) { pairs.push([ra, rb, 'GlobalId']); matchedB.add(gid); } });
      var unA = [], tagMatched = 0;
      A.recs.forEach(function (ra, gid) { if (!B.recs.has(gid)) unA.push(ra); });
      if (opts.matchTag !== false) {
        unA = unA.filter(function (ra) {
          if (!ra.attr.Tag) return true;
          var cand = (B.byTag.get(ra.cls + '|' + ra.attr.Tag) || []).filter(function (rb) { return !matchedB.has(rb.gid) && !A.recs.has(rb.gid); });
          if (cand.length !== 1) return true;
          pairs.push([ra, cand[0], 'Tag']); matchedB.add(cand[0].gid); tagMatched++; return false;
        });
      }
      var LIMIT = opts.limit || 30000;
      pairs.forEach(function (p) {
        var d = diff(p[0], p[1], opts);
        if (p[2] === 'Tag' && !(opts.ignore || {}).Attributen) d.unshift({ cat: 'Attributen', key: 'GlobalId', a: p[0].gid, b: p[1].gid });
        if (!d.length) { counts.same++; cl(p[1].cls).same++; return; }
        counts.changed++; cl(p[1].cls).changed++;
        var cats = {}; d.forEach(function (x) { cats[x.cat] = 1; }); Object.keys(cats).forEach(function (c) { byCat[c] = (byCat[c] || 0) + 1; });
        if (items.length < LIMIT) items.push({ s: 'changed', gid: p[1].gid, cls: p[1].cls, name: p[1].name || p[0].name, storey: p[1].storey || p[0].storey, ida: p[0].id, idb: p[1].id, match: p[2], cats: Object.keys(cats), changes: d.slice(0, 60), more: Math.max(0, d.length - 60) });
      });
      unA.forEach(function (ra) { counts.removed++; cl(ra.cls).removed++; if (items.length < LIMIT) items.push({ s: 'removed', gid: ra.gid, cls: ra.cls, name: ra.name, storey: ra.storey, ida: ra.id, cats: [], changes: [] }); });
      B.recs.forEach(function (rb, gid) { if (matchedB.has(gid)) return; counts.added++; cl(rb.cls).added++; if (items.length < LIMIT) items.push({ s: 'added', gid: gid, cls: rb.cls, name: rb.name, storey: rb.storey, idb: rb.id, cats: [], changes: [] }); });
      var ord = { changed: 0, added: 1, removed: 2 };
      items.sort(function (x, y) { return ord[x.s] - ord[y.s] || (x.storey || '').localeCompare(y.storey || '') || x.cls.localeCompare(y.cls) || (x.name || '').localeCompare(y.name || ''); });
      // bouwlagen
      function storeys(m) { return m.of('IfcBuildingStorey').map(function (s) { var e = num(m.get(s, 'Elevation')); return { name: m.str(s, 'Name') || '#' + s.id, elev: isFinite(e) ? Math.round(e * m.lengthScale() * 1000) / 1000 : null }; }); }
      var mesh = null;
      if (opts.geometry && Geo()) { prog('3D-geometrie opbouwen…', 0.9); try { mesh = buildMesh(LA.model, LB.model, A, B, items, opts, prog); } catch (e) { mesh = { error: String(e && e.message || e) }; } }
      prog('Klaar', 1);
      return {
        a: { name: opts.nameA || 'A', sid: LA.sid, total: A.total, storeys: storeys(LA.model), system: LA.parsed.header.FILE_NAME ? sval(LA.parsed.header.FILE_NAME[5]) : '' },
        b: { name: opts.nameB || 'B', sid: LB.sid, total: B.total, storeys: storeys(LB.model), system: LB.parsed.header.FILE_NAME ? sval(LB.parsed.header.FILE_NAME[5]) : '' },
        counts: counts, tagMatched: tagMatched, byCat: byCat,
        byClass: Object.keys(byClass).map(function (k) { return byClass[k]; }).sort(function (x, y) { return (y.changed + y.added + y.removed) - (x.changed + x.added + x.removed) || x.cls.localeCompare(y.cls); }),
        items: items, truncated: counts.changed + counts.added + counts.removed > items.length,
        crossSchema: LA.sid !== LB.sid, mesh: mesh
      };
    }
    return { compare: compare };
  }

  var api = { createComparer: createComparer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IfcComparer = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
