/* B-IM geometrie — eenvoudige tessellatie van IFC-geometrie voor de 3D-weergave (IFC2x3, IFC4, IFC4.3).
 * Ondersteunt: extrusies, omwentelingen, buisvormen (swept disk), faceted/advanced breps (vlakke en cilindrische vlakken),
 * driehoeks- en polygoonnetten, surface models, mapped items, CSG-primitieven, bounding boxes.
 * Booleaanse aftrekkingen (sparingen) worden niet uitgerekend: van een boolean wordt het eerste deel getoond.
 * Vereist lezer.js (Model, num).
 */
(function (root) {
  'use strict';
  var C = (typeof module !== 'undefined' && module.exports) ? require('./lezer.js') : root.IfcLezer;
  var num = C.num;
  var I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

  function mul(A, B) { var o = new Array(12); for (var i = 0; i < 3; i++) for (var j = 0; j < 4; j++) { var s = A[i * 4] * B[j] + A[i * 4 + 1] * B[4 + j] + A[i * 4 + 2] * B[8 + j]; if (j === 3) s += A[i * 4 + 3]; o[i * 4 + j] = s; } return o; }
  function tp(M, x, y, z) { return [M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]]; }
  function nrm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function basis(z, x, c) { // kolommen x,y,z + oorsprong c
    z = nrm(z); x = x || (Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
    var d = dot(x, z); x = nrm([x[0] - d * z[0], x[1] - d * z[1], x[2] - d * z[2]]);
    if (!isFinite(x[0]) || Math.hypot(x[0], x[1], x[2]) < 0.5) x = nrm(Math.abs(z[0]) < 0.9 ? cross([0, 1, 0], z) : cross(z, [1, 0, 0]));
    var y = cross(z, x);
    return [x[0], y[0], z[0], c[0], x[1], y[1], z[1], c[1], x[2], y[2], z[2], c[2]];
  }

  /* ---------- 2D-driehoeksindeling (ear clipping met gaten) */
  function area2(p) { var a = 0; for (var i = 0, n = p.length; i < n; i++) { var q = p[i], r = p[(i + 1) % n]; a += q[0] * r[1] - r[0] * q[1]; } return a / 2; }
  function clean(p) { var o = []; for (var i = 0; i < p.length; i++) { var q = p[i], l = o[o.length - 1]; if (!l || Math.abs(l[0] - q[0]) + Math.abs(l[1] - q[1]) > 1e-9) o.push(q); } while (o.length > 2 && Math.abs(o[0][0] - o[o.length - 1][0]) + Math.abs(o[0][1] - o[o.length - 1][1]) <= 1e-9) o.pop(); return o; }
  function segX(a, b, c, d) { // echte kruising van ab en cd
    function o(p, q, r) { var v = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return v > 1e-12 ? 1 : v < -1e-12 ? -1 : 0; }
    var o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
    return o1 * o2 < 0 && o3 * o4 < 0;
  }
  // geeft [indexdriehoeken] in de samengevoegde puntenlijst pts (outer gevolgd door gaten)
  function triangulate(outer, holes) {
    var pts = [], poly = [];
    outer = clean(outer); if (outer.length < 3) return { pts: pts, tris: [] };
    if (area2(outer) < 0) outer = outer.slice().reverse();
    outer.forEach(function (p) { poly.push(pts.length); pts.push(p); });
    var hs = (holes || []).map(clean).filter(function (h) { return h.length >= 3; }).map(function (h) { return area2(h) > 0 ? h.slice().reverse() : h; });
    if (hs.length && poly.length + hs.reduce(function (s, h) { return s + h.length; }, 0) < 4000) {
      hs = hs.map(function (h) { var mi = 0; for (var i = 1; i < h.length; i++) if (h[i][0] > h[mi][0]) mi = i; return { h: h, mi: mi, mx: h[mi][0] }; }).sort(function (a, b) { return b.mx - a.mx; });
      hs.forEach(function (H) {
        var base = pts.length; H.h.forEach(function (p) { pts.push(p); });
        var hp = pts[base + H.mi], best = -1, bd = Infinity;
        for (var k = 0; k < poly.length; k++) {
          var v = pts[poly[k]], d = (v[0] - hp[0]) * (v[0] - hp[0]) + (v[1] - hp[1]) * (v[1] - hp[1]);
          if (d >= bd) continue;
          var ok = true;
          for (var e = 0; e < poly.length && ok; e++) { var a = pts[poly[e]], b = pts[poly[(e + 1) % poly.length]]; if (segX(hp, v, a, b)) ok = false; }
          for (var e2 = 0; e2 < H.h.length && ok; e2++) { if (segX(hp, v, H.h[e2], H.h[(e2 + 1) % H.h.length])) ok = false; }
          if (ok) { bd = d; best = k; }
        }
        if (best < 0) return;
        var ring = []; for (var i = 0; i <= H.h.length; i++) ring.push(base + (H.mi + i) % H.h.length);
        var ins = ring.concat([poly[best]]);
        poly = poly.slice(0, best + 1).concat(ins, poly.slice(best + 1));
      });
    }
    var tris = [], idx = poly.slice(), n = idx.length;
    if (n > 2500) { for (var f = 1; f < n - 1; f++) tris.push(idx[0], idx[f], idx[f + 1]); return { pts: pts, tris: tris }; }
    function cr(a, b, c) { var A = pts[a], B = pts[b], Cc = pts[c]; return (B[0] - A[0]) * (Cc[1] - A[1]) - (B[1] - A[1]) * (Cc[0] - A[0]); }
    function inside(p, a, b, c) { var P = pts[p], A = pts[a], B = pts[b], Cc = pts[c]; if ((P[0] === A[0] && P[1] === A[1]) || (P[0] === B[0] && P[1] === B[1]) || (P[0] === Cc[0] && P[1] === Cc[1])) return false; var d1 = (B[0] - A[0]) * (P[1] - A[1]) - (B[1] - A[1]) * (P[0] - A[0]), d2 = (Cc[0] - B[0]) * (P[1] - B[1]) - (Cc[1] - B[1]) * (P[0] - B[0]), d3 = (A[0] - Cc[0]) * (P[1] - Cc[1]) - (A[1] - Cc[1]) * (P[0] - Cc[0]); return d1 >= -1e-12 && d2 >= -1e-12 && d3 >= -1e-12; }
    var guard = 0, i0 = 0;
    while (idx.length > 3 && guard++ < 100000) {
      var L = idx.length, found = false;
      for (var t = 0; t < L; t++) {
        var ii = (i0 + t) % L, a = idx[(ii + L - 1) % L], b = idx[ii], c = idx[(ii + 1) % L];
        if (cr(a, b, c) <= 1e-14) continue;
        var ear = true;
        for (var q = 0; q < L && ear; q++) { var p = idx[q]; if (p === a || p === b || p === c) continue; var pp = idx[(q + L - 1) % L], pn = idx[(q + 1) % L]; if (cr(pp, p, pn) > 1e-14) continue; if (inside(p, a, b, c)) ear = false; }
        if (!ear) continue;
        tris.push(a, b, c); idx.splice(ii, 1); i0 = ii % idx.length; found = true; break;
      }
      if (!found) { // vastgelopen (zelfdoorsnijding): neem het minst slechte hoekpunt
        var bi = 0, bv = -Infinity; for (var u = 0; u < idx.length; u++) { var v2 = cr(idx[(u + idx.length - 1) % idx.length], idx[u], idx[(u + 1) % idx.length]); if (v2 > bv) { bv = v2; bi = u; } }
        if (bv > 1e-14) tris.push(idx[(bi + idx.length - 1) % idx.length], idx[bi], idx[(bi + 1) % idx.length]);
        idx.splice(bi, 1);
      }
    }
    if (idx.length === 3 && cr(idx[0], idx[1], idx[2]) > 1e-14) tris.push(idx[0], idx[1], idx[2]);
    return { pts: pts, tris: tris };
  }
  // 3D-veelhoek (met gaten) -> driehoeken (vlakke array x,y,z,...)
  function polyFace(outer, holes, out) {
    if (outer.length < 3) return;
    if (outer.length === 3 && !(holes && holes.length)) { push3(out, outer[0]); push3(out, outer[1]); push3(out, outer[2]); return; }
    var nx = 0, ny = 0, nz = 0;
    for (var i = 0, n = outer.length; i < n; i++) { var a = outer[i], b = outer[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    var ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    var pr = az >= ax && az >= ay ? function (p) { return [p[0], p[1]]; } : ax >= ay ? function (p) { return [p[1], p[2]]; } : function (p) { return [p[2], p[0]]; };
    var all = outer.slice(); (holes || []).forEach(function (h) { all = all.concat(h); });
    var key = new Map(); all.forEach(function (p) { var q = pr(p); key.set(q[0] + ',' + q[1], p); });
    var T = triangulate(outer.map(pr), (holes || []).map(function (h) { return h.map(pr); }));
    for (var k = 0; k < T.tris.length; k++) { var q2 = T.pts[T.tris[k]]; push3(out, key.get(q2[0] + ',' + q2[1]) || [q2[0], q2[1], 0]); }
  }
  function push3(out, p) { out.push(p[0], p[1], p[2]); }

  function createGeometry(m) {
    var ls = m.lengthScale();
    var aScale = 1;
    (function () {
      var prj = m.of('IfcProject')[0], ua = prj && m.ref(m.get(prj, 'UnitsInContext'));
      m.refs(ua && m.get(ua, 'Units')).forEach(function (u) {
        var ut = m.get(u, 'UnitType'); if (!ut || ut.e !== 'PLANEANGLEUNIT') return;
        if (m.isA(u, 'IfcConversionBasedUnit')) { var cf = m.ref(m.get(u, 'ConversionFactor')), v = cf && num(m.get(cf, 'ValueComponent')); if (isFinite(v) && v > 0) aScale = v; }
      });
    })();
    var segScale = 1 / ls; // lengte in projecteenheden per meter
    function nseg(r, ang) { var rm = Math.abs(r) * ls; var n = Math.ceil(Math.max(8, Math.min(48, 10 + rm * 24)) * (ang === undefined ? 1 : Math.abs(ang) / (2 * Math.PI))); return Math.max(2, n); }
    function P(v) { var p = m.ref(v); return p ? (m.coords(p) || [0, 0, 0]) : null; }
    function dir(v, def) { var d = m.ref(v); if (!d) return def; var r = (m.get(d, 'DirectionRatios') || []).map(num); return [r[0] || 0, r[1] || 0, r[2] || 0]; }
    function place(ax) { // Axis2Placement2D/3D -> matrix
      if (!ax) return I;
      var c = P(m.get(ax, 'Location')) || [0, 0, 0]; c = [c[0] || 0, c[1] || 0, c[2] || 0];
      if (ax.n === 'IfcAxis2Placement3D') return basis(dir(m.get(ax, 'Axis'), [0, 0, 1]), dir(m.get(ax, 'RefDirection'), null), c);
      if (ax.n === 'IfcAxis2Placement2D') { var x = dir(m.get(ax, 'RefDirection'), [1, 0, 0]); return basis([0, 0, 1], [x[0], x[1], 0], c); }
      if (ax.n === 'IfcAxis1Placement') return basis(dir(m.get(ax, 'Axis'), [0, 0, 1]), null, c);
      return I;
    }
    function cto(op) { // IfcCartesianTransformationOperator2D/3D(nonUniform)
      if (!op) return I;
      var o = P(m.get(op, 'LocalOrigin')) || [0, 0, 0]; o = [o[0] || 0, o[1] || 0, o[2] || 0];
      var s = num(m.get(op, 'Scale')); if (!isFinite(s)) s = 1;
      var s2 = num(m.get(op, 'Scale2')), s3 = num(m.get(op, 'Scale3')); if (!isFinite(s2)) s2 = s; if (!isFinite(s3)) s3 = s;
      var a1 = dir(m.get(op, 'Axis1'), null), a2 = dir(m.get(op, 'Axis2'), null), a3 = dir(m.get(op, 'Axis3'), null);
      var x = nrm(a1 || [1, 0, 0]), z, y;
      if (/3D/.test(op.n)) { z = nrm(a3 || (a1 && a2 ? cross(a1, a2) : [0, 0, 1])); var B = basis(z, x, o); B[0] *= s; B[4] *= s; B[8] *= s; B[1] *= s2; B[5] *= s2; B[9] *= s2; B[2] *= s3; B[6] *= s3; B[10] *= s3; return B; }
      y = a2 ? nrm(a2) : [-x[1], x[0], 0];
      return [x[0] * s, y[0] * s2, 0, o[0], x[1] * s, y[1] * s2, 0, o[1], 0, 0, 1, 0];
    }

    /* ---------- curven -> punten */
    function arc3(a, b, c, out) { // cirkelboog door drie punten (2D of 3D)
      var A = [a[0], a[1], a[2] || 0], B = [b[0], b[1], b[2] || 0], Cc = [c[0], c[1], c[2] || 0];
      var u = sub(B, A), v = sub(Cc, A), w = cross(u, v), ww = dot(w, w);
      if (ww < 1e-18) { out.push(a, c); return; }
      var t1 = cross(w, u), t2 = cross(v, w), f = 1 / (2 * ww);
      var ctr = [A[0] + (t1[0] * dot(v, v) + t2[0] * dot(u, u)) * f, A[1] + (t1[1] * dot(v, v) + t2[1] * dot(u, u)) * f, A[2] + (t1[2] * dot(v, v) + t2[2] * dot(u, u)) * f];
      var r = Math.hypot(A[0] - ctr[0], A[1] - ctr[1], A[2] - ctr[2]);
      var M = basis(nrm(w), sub(A, ctr), ctr);
      function ang(p) { var q = sub(p, ctr); return Math.atan2(dot(q, [M[1], M[5], M[9]]), dot(q, [M[0], M[4], M[8]])); }
      var e = ang(Cc); if (e <= 0) e += 2 * Math.PI;
      var n = nseg(r, e), dim = a.length;
      for (var i = 0; i <= n; i++) { var t = e * i / n, p = tp(M, r * Math.cos(t), r * Math.sin(t), 0); out.push(dim === 2 ? [p[0], p[1]] : p); }
    }
    function conicPts(c, t1, t2, sense) {
      var M = place(m.ref(m.get(c, 'Position'))), r1, r2;
      if (c.n === 'IfcCircle') r1 = r2 = num(m.get(c, 'Radius')); else { r1 = num(m.get(c, 'SemiAxis1')); r2 = num(m.get(c, 'SemiAxis2')); }
      if (t1 === undefined) { t1 = 0; t2 = 2 * Math.PI; sense = true; }
      var span = sense ? t2 - t1 : t1 - t2; while (span <= 1e-9) span += 2 * Math.PI; while (span > 2 * Math.PI + 1e-9) span -= 2 * Math.PI;
      var n = nseg(Math.max(r1, r2), span), o = [];
      for (var i = 0; i <= n; i++) { var t = t1 + (sense ? 1 : -1) * span * i / n; o.push(tp(M, r1 * Math.cos(t), r2 * Math.sin(t), 0)); }
      return o;
    }
    function conicParam(c, p) { var M = place(m.ref(m.get(c, 'Position'))), q = sub([p[0], p[1], p[2] || 0], [M[3], M[7], M[11]]); var r1 = c.n === 'IfcCircle' ? 1 : num(m.get(c, 'SemiAxis1')), r2 = c.n === 'IfcCircle' ? 1 : num(m.get(c, 'SemiAxis2')); return Math.atan2(dot(q, [M[1], M[5], M[9]]) / r2, dot(q, [M[0], M[4], M[8]]) / r1); }
    function trimVal(list, c) {
      var par, pt;
      (list || []).forEach(function (v) { if (v && v.r !== undefined) pt = P(v); else if (v && v.t !== undefined) par = num(v.v); else if (v && v.n !== undefined) par = num(v); });
      return { par: par, pt: pt };
    }
    function curvePts(c, depth) {
      if (!c || (depth = depth || 0) > 30) return [];
      var n = c.n;
      if (n === 'IfcPolyline') return m.refs(m.get(c, 'Points')).map(function (p) { return m.coords(p) || [0, 0]; });
      if (n === 'IfcIndexedPolyCurve') {
        var pl = m.ref(m.get(c, 'Points')), L = pl ? (m.get(pl, 'CoordList') || []).map(function (r) { return r.map(num); }) : [];
        var segs = m.get(c, 'Segments'), out = [];
        if (!Array.isArray(segs) || !segs.length) return L;
        segs.forEach(function (sg) {
          var ix = (sg.v || []).map(function (x) { return num(x) - 1; });
          var part = [];
          if (sg.t === 'IFCARCINDEX' && ix.length === 3 && L[ix[0]] && L[ix[1]] && L[ix[2]]) arc3(L[ix[0]], L[ix[1]], L[ix[2]], part);
          else ix.forEach(function (k) { if (L[k]) part.push(L[k]); });
          if (out.length && part.length) part.shift();
          out = out.concat(part);
        });
        return out;
      }
      if (n === 'IfcCompositeCurve' || n === 'IfcCompositeCurveOnSurface' || n === 'IfcGradientCurve' || n === 'IfcSegmentedReferenceCurve') {
        var o = [];
        m.refs(m.get(c, 'Segments')).forEach(function (s) {
          var pc = m.ref(m.get(s, 'ParentCurve')); if (!pc) return;
          var q = curvePts(pc, depth + 1); var ss = m.get(s, 'SameSense'); if (ss && ss.e === 'F') q = q.slice().reverse();
          if (s.n === 'IfcCurveSegment') { var M = place(m.ref(m.get(s, 'Placement'))); q = q.map(function (p) { var r = tp(M, p[0], p[1], p[2] || 0); return p.length === 2 ? [r[0], r[1]] : r; }); }
          if (o.length && q.length) { var l = o[o.length - 1]; if (Math.abs(l[0] - q[0][0]) + Math.abs(l[1] - q[0][1]) < 1e-6) q = q.slice(1); }
          o = o.concat(q);
        });
        return o;
      }
      if (n === 'IfcTrimmedCurve') {
        var bc = m.ref(m.get(c, 'BasisCurve')), a = trimVal(m.get(c, 'Trim1')), b = trimVal(m.get(c, 'Trim2'));
        var sense = (m.get(c, 'SenseAgreement') || {}).e !== 'F';
        if (!bc) return [];
        if (bc.n === 'IfcCircle' || bc.n === 'IfcEllipse') {
          var dim = curveDim2(bc);
          var t1 = a.par !== undefined ? a.par * aScale : a.pt ? conicParam(bc, a.pt) : 0, t2 = b.par !== undefined ? b.par * aScale : b.pt ? conicParam(bc, b.pt) : 2 * Math.PI;
          if (aScale === 1 && (Math.abs(t1) > 2 * Math.PI + 0.01 || Math.abs(t2) > 2 * Math.PI + 0.01)) { t1 *= Math.PI / 180; t2 *= Math.PI / 180; }
          if (a.pt && b.pt && a.par === undefined) { t1 = conicParam(bc, a.pt); t2 = conicParam(bc, b.pt); }
          var pts = conicPts(bc, t1, t2, sense);
          return dim === 2 ? pts.map(function (p) { return [p[0], p[1]]; }) : pts;
        }
        if (bc.n === 'IfcLine') {
          var p0 = P(m.get(bc, 'Pnt')) || [0, 0, 0], vec = m.ref(m.get(bc, 'Dir')), dd = vec ? dir(m.get(vec, 'Orientation'), [1, 0, 0]) : [1, 0, 0], mag = vec ? num(m.get(vec, 'Magnitude')) : 1;
          var dn = nrm([dd[0], dd[1], dd[2] || 0]); if (!isFinite(mag)) mag = 1;
          function at(t) { var q = [p0[0] + dn[0] * mag * t, p0[1] + dn[1] * mag * t, (p0[2] || 0) + dn[2] * mag * t]; return p0.length === 2 ? [q[0], q[1]] : q; }
          var s1 = a.pt || (a.par !== undefined ? at(a.par) : p0), s2 = b.pt || (b.par !== undefined ? at(b.par) : at(1));
          return sense ? [s1, s2] : [s2, s1];
        }
        var bp = curvePts(bc, depth + 1);
        if (bc.n === 'IfcPolyline' && a.par !== undefined && b.par !== undefined) { var i1 = Math.max(0, Math.floor(Math.min(a.par, b.par)) - 1), i2 = Math.min(bp.length - 1, Math.ceil(Math.max(a.par, b.par)) - 1); bp = bp.slice(i1, i2 + 1); }
        return sense ? bp : bp.slice().reverse();
      }
      if (n === 'IfcCircle' || n === 'IfcEllipse') { var d2 = curveDim2(c); var q2 = conicPts(c); return d2 === 2 ? q2.map(function (p) { return [p[0], p[1]]; }) : q2; }
      if (n === 'IfcOffsetCurve2D' || n === 'IfcOffsetCurve3D' || n === 'IfcOffsetCurve') return curvePts(m.ref(m.get(c, 'BasisCurve')), depth + 1);
      if (/BSpline/.test(n)) return m.refs(m.get(c, 'ControlPointsList')).map(function (p) { return m.coords(p) || [0, 0]; });
      return [];
    }
    function curveDim2(c) { var pos = m.ref(m.get(c, 'Position')); return pos && pos.n === 'IfcAxis2Placement2D' ? 2 : 3; }

    /* ---------- profielen -> [{outer:[[x,y]], holes:[[...]]}] */
    function circ(r, cx, cy, n) { var o = []; n = n || nseg(r); for (var i = 0; i < n; i++) { var t = 2 * Math.PI * i / n; o.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return o; }
    function rect(w, h) { return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]; }
    function G(e, a) { return num(m.get(e, a)); }
    function profile(p, depth) {
      if (!p || (depth = depth || 0) > 20) return [];
      var n = p.n, shapes = null;
      if (n === 'IfcArbitraryClosedProfileDef' || n === 'IfcArbitraryProfileDefWithVoids') {
        var oc = curvePts(m.ref(m.get(p, 'OuterCurve'))).map(function (q) { return [q[0], q[1]]; });
        var hs = n === 'IfcArbitraryProfileDefWithVoids' ? m.refs(m.get(p, 'InnerCurves')).map(function (c) { return curvePts(c).map(function (q) { return [q[0], q[1]]; }); }) : [];
        return oc.length >= 3 ? [{ outer: oc, holes: hs }] : [];
      }
      if (n === 'IfcCompositeProfileDef') { var all = []; m.refs(m.get(p, 'Profiles')).forEach(function (q) { all = all.concat(profile(q, depth + 1)); }); return all; }
      if (n === 'IfcDerivedProfileDef' || n === 'IfcMirroredProfileDef') {
        var M = cto(m.ref(m.get(p, 'Operator'))); if (n === 'IfcMirroredProfileDef') M = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
        return profile(m.ref(m.get(p, 'ParentProfile')), depth + 1).map(function (s) { function f(q) { var r = tp(M, q[0], q[1], 0); return [r[0], r[1]]; } return { outer: s.outer.map(f), holes: s.holes.map(function (h) { return h.map(f); }) }; });
      }
      if (n === 'IfcCenterLineProfileDef') {
        var cl = curvePts(m.ref(m.get(p, 'Curve'))), th = G(p, 'Thickness') / 2, res = [];
        for (var i = 0; i + 1 < cl.length; i++) { var a = cl[i], b = cl[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * th, ny = dx / l * th; res.push({ outer: [[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny]], holes: [] }); }
        return res;
      }
      var w, h, t, tf, tw;
      switch (n) {
        case 'IfcRectangleProfileDef': case 'IfcRoundedRectangleProfileDef': shapes = [{ outer: rect(G(p, 'XDim'), G(p, 'YDim')), holes: [] }]; break;
        case 'IfcRectangleHollowProfileDef': w = G(p, 'XDim'); h = G(p, 'YDim'); t = G(p, 'WallThickness'); shapes = [{ outer: rect(w, h), holes: [rect(w - 2 * t, h - 2 * t)] }]; break;
        case 'IfcCircleProfileDef': shapes = [{ outer: circ(G(p, 'Radius'), 0, 0), holes: [] }]; break;
        case 'IfcCircleHollowProfileDef': var r0 = G(p, 'Radius'); shapes = [{ outer: circ(r0, 0, 0), holes: [circ(r0 - G(p, 'WallThickness'), 0, 0, nseg(r0))] }]; break;
        case 'IfcEllipseProfileDef': var e1 = G(p, 'SemiAxis1'), e2 = G(p, 'SemiAxis2'), ne = nseg(Math.max(e1, e2)), eo = []; for (var k = 0; k < ne; k++) { var tt = 2 * Math.PI * k / ne; eo.push([e1 * Math.cos(tt), e2 * Math.sin(tt)]); } shapes = [{ outer: eo, holes: [] }]; break;
        case 'IfcIShapeProfileDef': w = G(p, 'OverallWidth'); h = G(p, 'OverallDepth'); tw = G(p, 'WebThickness'); tf = G(p, 'FlangeThickness');
          shapes = [{ outer: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, -h / 2 + tf], [tw / 2, -h / 2 + tf], [tw / 2, h / 2 - tf], [w / 2, h / 2 - tf], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, h / 2 - tf], [-tw / 2, h / 2 - tf], [-tw / 2, -h / 2 + tf], [-w / 2, -h / 2 + tf]], holes: [] }]; break;
        case 'IfcAsymmetricIShapeProfileDef': var bw = G(p, 'BottomFlangeWidth'), tw2 = G(p, 'TopFlangeWidth'), bt = G(p, 'BottomFlangeThickness'), tt2 = G(p, 'TopFlangeThickness'); h = G(p, 'OverallDepth'); tw = G(p, 'WebThickness'); if (!isFinite(tt2)) tt2 = bt;
          shapes = [{ outer: [[-bw / 2, -h / 2], [bw / 2, -h / 2], [bw / 2, -h / 2 + bt], [tw / 2, -h / 2 + bt], [tw / 2, h / 2 - tt2], [tw2 / 2, h / 2 - tt2], [tw2 / 2, h / 2], [-tw2 / 2, h / 2], [-tw2 / 2, h / 2 - tt2], [-tw / 2, h / 2 - tt2], [-tw / 2, -h / 2 + bt], [-bw / 2, -h / 2 + bt]], holes: [] }]; break;
        case 'IfcLShapeProfileDef': h = G(p, 'Depth'); w = G(p, 'Width'); if (!isFinite(w)) w = h; t = G(p, 'Thickness');
          shapes = [{ outer: [[0, 0], [w, 0], [w, t], [t, t], [t, h], [0, h]].map(function (q) { return [q[0] - w / 2, q[1] - h / 2]; }), holes: [] }]; break;
        case 'IfcTShapeProfileDef': h = G(p, 'Depth'); w = G(p, 'FlangeWidth'); tw = G(p, 'WebThickness'); tf = G(p, 'FlangeThickness');
          shapes = [{ outer: [[-tw / 2, -h / 2], [tw / 2, -h / 2], [tw / 2, h / 2 - tf], [w / 2, h / 2 - tf], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, h / 2 - tf], [-tw / 2, h / 2 - tf]], holes: [] }]; break;
        case 'IfcUShapeProfileDef': h = G(p, 'Depth'); w = G(p, 'FlangeWidth'); tw = G(p, 'WebThickness'); tf = G(p, 'FlangeThickness');
          shapes = [{ outer: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, -h / 2 + tf], [-w / 2 + tw, -h / 2 + tf], [-w / 2 + tw, h / 2 - tf], [w / 2, h / 2 - tf], [w / 2, h / 2], [-w / 2, h / 2]], holes: [] }]; break;
        case 'IfcCShapeProfileDef': h = G(p, 'Depth'); w = G(p, 'Width'); t = G(p, 'WallThickness'); var gi = G(p, 'Girth'); if (!isFinite(gi)) gi = t;
          shapes = [{ outer: [[w / 2, -h / 2 + gi], [w / 2, -h / 2], [-w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [w / 2, h / 2 - gi], [w / 2 - t, h / 2 - gi], [w / 2 - t, h / 2 - t], [-w / 2 + t, h / 2 - t], [-w / 2 + t, -h / 2 + t], [w / 2 - t, -h / 2 + t], [w / 2 - t, -h / 2 + gi]], holes: [] }]; break;
        case 'IfcZShapeProfileDef': h = G(p, 'Depth'); w = G(p, 'FlangeWidth'); tw = G(p, 'WebThickness'); tf = G(p, 'FlangeThickness');
          shapes = [{ outer: [[-tw / 2, -h / 2], [w - tw / 2, -h / 2], [w - tw / 2, -h / 2 + tf], [tw / 2, -h / 2 + tf], [tw / 2, h / 2], [-w + tw / 2, h / 2], [-w + tw / 2, h / 2 - tf], [-tw / 2, h / 2 - tf]], holes: [] }]; break;
        case 'IfcTrapeziumProfileDef': var bx = G(p, 'BottomXDim'), tx = G(p, 'TopXDim'), yd = G(p, 'YDim'), to = G(p, 'TopXOffset');
          shapes = [{ outer: [[-bx / 2, -yd / 2], [bx / 2, -yd / 2], [-bx / 2 + to + tx, yd / 2], [-bx / 2 + to, yd / 2]], holes: [] }]; break;
        default: return [];
      }
      var bad = shapes.some(function (s) { return s.outer.some(function (q) { return !isFinite(q[0]) || !isFinite(q[1]); }); });
      if (bad) return [];
      var pos = m.ref(m.get(p, 'Position'));
      if (pos) { var Mp = place(pos); shapes = shapes.map(function (s) { function f(q) { var r = tp(Mp, q[0], q[1], 0); return [r[0], r[1]]; } return { outer: s.outer.map(f), holes: s.holes.map(function (hh) { return hh.map(f); }) }; }); }
      return shapes;
    }

    /* ---------- vaste lichamen */
    function extrude(shapes, M, d, depth, out) {
      var dx = d[0] * depth, dy = d[1] * depth, dz = d[2] * depth;
      shapes.forEach(function (s) {
        var T = triangulate(s.outer, s.holes);
        for (var k = 0; k < T.tris.length; k += 3) {
          var a = T.pts[T.tris[k]], b = T.pts[T.tris[k + 1]], c = T.pts[T.tris[k + 2]];
          push3(out, tp(M, a[0], a[1], 0)); push3(out, tp(M, c[0], c[1], 0)); push3(out, tp(M, b[0], b[1], 0));
          push3(out, tp(M, a[0] + dx, a[1] + dy, dz)); push3(out, tp(M, b[0] + dx, b[1] + dy, dz)); push3(out, tp(M, c[0] + dx, c[1] + dy, dz));
        }
        [clean(s.outer)].concat((s.holes || []).map(clean)).forEach(function (L) {
          for (var i = 0, n = L.length; i < n; i++) {
            var a = L[i], b = L[(i + 1) % n];
            var p1 = tp(M, a[0], a[1], 0), p2 = tp(M, b[0], b[1], 0), p3 = tp(M, b[0] + dx, b[1] + dy, dz), p4 = tp(M, a[0] + dx, a[1] + dy, dz);
            push3(out, p1); push3(out, p2); push3(out, p3); push3(out, p1); push3(out, p3); push3(out, p4);
          }
        });
      });
    }
    function rotPt(p, o, ax, t) { var v = sub(p, o), c = Math.cos(t), s = Math.sin(t), k = cross(ax, v), d = dot(ax, v); return [o[0] + v[0] * c + k[0] * s + ax[0] * d * (1 - c), o[1] + v[1] * c + k[1] * s + ax[1] * d * (1 - c), o[2] + v[2] * c + k[2] * s + ax[2] * d * (1 - c)]; }
    function revolve(shapes, M, axisPl, angle, out) {
      var o = P(m.get(axisPl, 'Location')) || [0, 0, 0]; o = [o[0] || 0, o[1] || 0, o[2] || 0];
      var ax = nrm(dir(m.get(axisPl, 'Axis'), [0, 0, 1]));
      var full = Math.abs(Math.abs(angle) - 2 * Math.PI) < 1e-3;
      var rmax = 0; shapes.forEach(function (s) { s.outer.forEach(function (q) { rmax = Math.max(rmax, Math.hypot(q[0] - o[0], q[1] - o[1])); }); });
      var n = nseg(rmax, angle);
      shapes.forEach(function (s) {
        [clean(s.outer)].concat(s.holes.map(clean)).forEach(function (L) {
          var rings = []; for (var i = 0; i <= n; i++) rings.push(L.map(function (q) { return rotPt([q[0], q[1], 0], o, ax, angle * i / n); }));
          for (var j = 0; j < n; j++) for (var k = 0, l = L.length; k < l; k++) {
            var a = rings[j][k], b = rings[j][(k + 1) % l], c = rings[j + 1][(k + 1) % l], d = rings[j + 1][k];
            push3(out, tp(M, a[0], a[1], a[2])); push3(out, tp(M, b[0], b[1], b[2])); push3(out, tp(M, c[0], c[1], c[2]));
            push3(out, tp(M, a[0], a[1], a[2])); push3(out, tp(M, c[0], c[1], c[2])); push3(out, tp(M, d[0], d[1], d[2]));
          }
        });
        if (!full) [0, angle].forEach(function (t) { var tmp = []; polyFace(s.outer.map(function (q) { return rotPt([q[0], q[1], 0], o, ax, t); }), s.holes.map(function (h) { return h.map(function (q) { return rotPt([q[0], q[1], 0], o, ax, t); }); }), tmp); for (var q = 0; q < tmp.length; q += 3) push3(out, tp(M, tmp[q], tmp[q + 1], tmp[q + 2])); });
      });
    }
    function tube(pts, r, out) {
      var n = Math.max(6, Math.min(16, nseg(r) / 2 | 0));
      for (var i = 0; i + 1 < pts.length; i++) {
        var a = [pts[i][0], pts[i][1], pts[i][2] || 0], b = [pts[i + 1][0], pts[i + 1][1], pts[i + 1][2] || 0], d = sub(b, a), l = Math.hypot(d[0], d[1], d[2]); if (l < 1e-12) continue;
        var M = basis(d, null, a);
        for (var k = 0; k < n; k++) {
          var t1 = 2 * Math.PI * k / n, t2 = 2 * Math.PI * (k + 1) / n;
          var p1 = tp(M, r * Math.cos(t1), r * Math.sin(t1), 0), p2 = tp(M, r * Math.cos(t2), r * Math.sin(t2), 0), p3 = tp(M, r * Math.cos(t2), r * Math.sin(t2), l), p4 = tp(M, r * Math.cos(t1), r * Math.sin(t1), l);
          push3(out, p1); push3(out, p2); push3(out, p3); push3(out, p1); push3(out, p3); push3(out, p4);
          if (i === 0) { push3(out, a); push3(out, p2); push3(out, p1); }
          if (i + 2 === pts.length) { push3(out, b); push3(out, p4); push3(out, p3); }
        }
      }
    }
    function box(M, x, y, z, out) {
      var c = [[0, 0, 0], [x, 0, 0], [x, y, 0], [0, y, 0], [0, 0, z], [x, 0, z], [x, y, z], [0, y, z]].map(function (q) { return tp(M, q[0], q[1], q[2]); });
      [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].forEach(function (f) { push3(out, c[f[0]]); push3(out, c[f[1]]); push3(out, c[f[2]]); });
    }
    function cone(M, r1, r2, h, out) {
      var n = nseg(Math.max(r1, r2));
      for (var k = 0; k < n; k++) {
        var t1 = 2 * Math.PI * k / n, t2 = 2 * Math.PI * (k + 1) / n;
        var a = tp(M, r1 * Math.cos(t1), r1 * Math.sin(t1), 0), b = tp(M, r1 * Math.cos(t2), r1 * Math.sin(t2), 0), c = tp(M, r2 * Math.cos(t2), r2 * Math.sin(t2), h), d = tp(M, r2 * Math.cos(t1), r2 * Math.sin(t1), h);
        push3(out, a); push3(out, b); push3(out, c); push3(out, a); push3(out, c); push3(out, d);
        push3(out, tp(M, 0, 0, 0)); push3(out, b); push3(out, a); push3(out, tp(M, 0, 0, h)); push3(out, d); push3(out, c);
      }
    }
    function sphere(M, r, out) {
      var nu = nseg(r), nv = Math.max(6, nu / 2 | 0);
      function sp(i, j) { var u = 2 * Math.PI * i / nu, v = Math.PI * j / nv - Math.PI / 2; return tp(M, r * Math.cos(v) * Math.cos(u), r * Math.cos(v) * Math.sin(u), r * Math.sin(v)); }
      for (var i = 0; i < nu; i++) for (var j = 0; j < nv; j++) { var a = sp(i, j), b = sp(i + 1, j), c = sp(i + 1, j + 1), d = sp(i, j + 1); push3(out, a); push3(out, b); push3(out, c); push3(out, a); push3(out, c); push3(out, d); }
    }
    /* ---------- vlakken (breps) */
    function edgeLoopPts(loop) {
      if (loop.n === 'IfcPolyLoop') return m.refs(m.get(loop, 'Polygon')).map(function (p) { var c = m.coords(p) || [0, 0, 0]; return [c[0], c[1], c[2] || 0]; });
      if (loop.n === 'IfcEdgeLoop') {
        var out = [];
        m.refs(m.get(loop, 'EdgeList')).forEach(function (oe) {
          var orient = (m.get(oe, 'Orientation') || {}).e !== 'F';
          var ec = m.ref(m.get(oe, 'EdgeElement')); if (!ec) return;
          var vs = P(m.get(m.ref(m.get(ec, 'EdgeStart')), 'VertexGeometry')), ve = P(m.get(m.ref(m.get(ec, 'EdgeEnd')), 'VertexGeometry'));
          var geo = m.ref(m.get(ec, 'EdgeGeometry')), same = (m.get(ec, 'SameSense') || {}).e !== 'F', seg = null;
          if (geo && (geo.n === 'IfcCircle' || geo.n === 'IfcEllipse') && vs && ve) {
            var t1 = conicParam(geo, vs), t2 = conicParam(geo, ve); if (Math.abs(t1 - t2) < 1e-9 && vs.every(function (v, i) { return Math.abs(v - ve[i]) < 1e-9; })) t2 = t1 + (same ? 2 * Math.PI : -2 * Math.PI);
            seg = conicPts(geo, t1, t2, same);
          } else if (geo && (geo.n === 'IfcPolyline' || geo.n === 'IfcTrimmedCurve' || geo.n === 'IfcIndexedPolyCurve' || /BSpline/.test(geo.n))) { seg = curvePts(geo); if (!same) seg = seg.slice().reverse(); }
          if (!seg || seg.length < 2) seg = [vs || [0, 0, 0], ve || [0, 0, 0]];
          seg = seg.map(function (p) { return [p[0], p[1], p[2] || 0]; });
          if (!orient) seg = seg.slice().reverse();
          if (out.length) seg = seg.slice(1);
          out = out.concat(seg);
        });
        if (out.length > 2) { var f = out[0], l = out[out.length - 1]; if (Math.abs(f[0] - l[0]) + Math.abs(f[1] - l[1]) + Math.abs(f[2] - l[2]) < 1e-9) out.pop(); }
        return out;
      }
      return [];
    }
    function face(f, out) {
      var bounds = m.refs(m.get(f, 'Bounds')), outer = null, holes = [];
      bounds.forEach(function (b) { var pts = edgeLoopPts(m.ref(m.get(b, 'Bound')) || {}); if ((m.get(b, 'Orientation') || {}).e === 'F') pts.reverse(); if (b.n === 'IfcFaceOuterBound' && !outer) outer = pts; else holes.push(pts); });
      if (!outer) { if (!holes.length) return; var bi = 0; holes.forEach(function (h, i) { if (h.length > holes[bi].length) bi = i; }); outer = holes.splice(bi, 1)[0]; }
      var surf = f.n === 'IfcAdvancedFace' || f.n === 'IfcFaceSurface' ? m.ref(m.get(f, 'FaceSurface')) : null;
      if (surf && surf.n === 'IfcCylindricalSurface') { cylFace(surf, [outer].concat(holes), out); return; }
      polyFace(outer, holes, out);
    }
    function cylFace(s, loops, out) { // via parameterruimte (hoek, hoogte)
      var M = place(m.ref(m.get(s, 'Position'))), r = num(m.get(s, 'Radius'));
      var X = [M[0], M[4], M[8]], Y = [M[1], M[5], M[9]], Z = [M[2], M[6], M[10]], O = [M[3], M[7], M[11]];
      var uv = loops.map(function (L) { var prev = null, o = []; L.forEach(function (p) { var q = sub(p, O), a = Math.atan2(dot(q, Y), dot(q, X)); if (prev !== null) { while (a - prev > Math.PI) a -= 2 * Math.PI; while (a - prev < -Math.PI) a += 2 * Math.PI; } prev = a; o.push([a, dot(q, Z)]); }); return o; });
      function at(a, z) { return [O[0] + r * (Math.cos(a) * X[0] + Math.sin(a) * Y[0]) + z * Z[0], O[1] + r * (Math.cos(a) * X[1] + Math.sin(a) * Y[1]) + z * Z[1], O[2] + r * (Math.cos(a) * X[2] + Math.sin(a) * Y[2]) + z * Z[2]]; }
      var spans = uv.map(function (L) { return L.length ? L[L.length - 1][0] - L[0][0] + (L.length > 1 ? (L[L.length - 1][0] - L[L.length - 2][0]) : 0) : 0; });
      if (uv.length === 2 && Math.abs(Math.abs(spans[0]) - 2 * Math.PI) < 0.6 && Math.abs(Math.abs(spans[1]) - 2 * Math.PI) < 0.6) { // volledige mantel tussen twee cirkels
        var z0 = uv[0].reduce(function (s, p) { return s + p[1]; }, 0) / uv[0].length, z1 = uv[1].reduce(function (s, p) { return s + p[1]; }, 0) / uv[1].length, n = nseg(r);
        for (var k = 0; k < n; k++) { var a1 = 2 * Math.PI * k / n, a2 = 2 * Math.PI * (k + 1) / n; var p1 = at(a1, z0), p2 = at(a2, z0), p3 = at(a2, z1), p4 = at(a1, z1); push3(out, p1); push3(out, p2); push3(out, p3); push3(out, p1); push3(out, p3); push3(out, p4); }
        return;
      }
      var T = triangulate(uv[0], uv.slice(1));
      for (var t = 0; t < T.tris.length; t++) { var q2 = T.pts[T.tris[t]]; push3(out, at(q2[0], q2[1])); }
    }
    function faces(list, out) { list.forEach(function (f) { face(f, out); }); }

    /* ---------- items */
    var cache = new Map();
    function item(it, depth) {
      if (!it || depth > 40) return [];
      // alleen gedeelde vormen (onder een mapped item) onthouden; de rest komt één keer voor en zou alleen geheugen kosten
      if (depth && cache.has(it.id)) return cache.get(it.id);
      if (depth) cache.set(it.id, []);
      var out = [], n = it.n;
      try {
        if (n === 'IfcMappedItem') {
          var src = m.ref(m.get(it, 'MappingSource')), Mo = place(m.ref(m.get(src, 'MappingOrigin'))), Mt = cto(m.ref(m.get(it, 'MappingTarget'))), MM = mul(Mt, Mo);
          var rep = m.ref(m.get(src, 'MappedRepresentation'));
          m.refs(m.get(rep, 'Items')).forEach(function (s) { xform(item(s, depth + 1), MM, out); });
        } else if (n === 'IfcExtrudedAreaSolid' || n === 'IfcExtrudedAreaSolidTapered') {
          var d = nrm(dir(m.get(it, 'ExtrudedDirection'), [0, 0, 1]));
          extrude(profile(m.ref(m.get(it, 'SweptArea'))), place(m.ref(m.get(it, 'Position'))), d, num(m.get(it, 'Depth')), out);
        } else if (n === 'IfcRevolvedAreaSolid' || n === 'IfcRevolvedAreaSolidTapered') {
          var ang = num(m.get(it, 'Angle')) * aScale; if (aScale === 1 && Math.abs(ang) > 2 * Math.PI + 0.01) ang *= Math.PI / 180;
          revolve(profile(m.ref(m.get(it, 'SweptArea'))), place(m.ref(m.get(it, 'Position'))), m.ref(m.get(it, 'Axis')), ang, out);
        } else if (n === 'IfcSweptDiskSolid' || n === 'IfcSweptDiskSolidPolygonal') {
          tube(curvePts(m.ref(m.get(it, 'Directrix'))), num(m.get(it, 'Radius')), out);
        } else if (n === 'IfcSurfaceCurveSweptAreaSolid' || n === 'IfcFixedReferenceSweptAreaSolid' || n === 'IfcDirectrixCurveSweptAreaSolid') {
          var dr = curvePts(m.ref(m.get(it, 'Directrix'))), Mp = place(m.ref(m.get(it, 'Position'))), sh = profile(m.ref(m.get(it, 'SweptArea')));
          var tmp = []; for (var i = 0; i + 1 < dr.length; i++) { var a = [dr[i][0], dr[i][1], dr[i][2] || 0], b = [dr[i + 1][0], dr[i + 1][1], dr[i + 1][2] || 0], dd = sub(b, a), l = Math.hypot(dd[0], dd[1], dd[2]); if (l < 1e-12) continue; var Bm = basis(dd, [0, 0, 1], a); if (Math.abs(dd[2]) / l > 0.99) Bm = basis(dd, null, a); var Bx = [Bm[1], Bm[2], Bm[0], Bm[3], Bm[5], Bm[6], Bm[4], Bm[7], Bm[9], Bm[10], Bm[8], Bm[11]]; extrude(sh, Bx, [0, 0, 1], l, tmp); }
          xform(tmp, Mp, out);
        } else if (n === 'IfcFacetedBrep' || n === 'IfcFacetedBrepWithVoids' || n === 'IfcAdvancedBrep' || n === 'IfcAdvancedBrepWithVoids' || n === 'IfcManifoldSolidBrep') {
          faces(m.refs(m.get(m.ref(m.get(it, 'Outer')), 'CfsFaces')), out);
        } else if (n === 'IfcClosedShell' || n === 'IfcOpenShell' || n === 'IfcConnectedFaceSet') {
          faces(m.refs(m.get(it, 'CfsFaces')), out);
        } else if (n === 'IfcFaceBasedSurfaceModel') {
          m.refs(m.get(it, 'FbsmFaces')).forEach(function (fs) { faces(m.refs(m.get(fs, 'CfsFaces')), out); });
        } else if (n === 'IfcShellBasedSurfaceModel') {
          m.refs(m.get(it, 'SbsmBoundary')).forEach(function (fs) { faces(m.refs(m.get(fs, 'CfsFaces')), out); });
        } else if (n === 'IfcFace' || n === 'IfcFaceSurface' || n === 'IfcAdvancedFace') {
          face(it, out);
        } else if (n === 'IfcTriangulatedFaceSet' || n === 'IfcTriangulatedIrregularNetwork') {
          var cl = m.ref(m.get(it, 'Coordinates')), L = (m.get(cl, 'CoordList') || []).map(function (r) { return r.map(num); });
          var pn = m.get(it, 'PnIndex'), pi = Array.isArray(pn) && pn.length ? pn.map(num) : null;
          (m.get(it, 'CoordIndex') || []).forEach(function (tri) { var q = tri.map(function (x) { var k = num(x); return L[(pi ? pi[k - 1] : k) - 1]; }); if (q[0] && q[1] && q[2]) { push3(out, q[0]); push3(out, q[1]); push3(out, q[2]); } });
        } else if (n === 'IfcPolygonalFaceSet') {
          var cl2 = m.ref(m.get(it, 'Coordinates')), L2 = (m.get(cl2, 'CoordList') || []).map(function (r) { return r.map(num); });
          var pn2 = m.get(it, 'PnIndex'), pi2 = Array.isArray(pn2) && pn2.length ? pn2.map(num) : null;
          function pt(x) { var k = num(x); return L2[(pi2 ? pi2[k - 1] : k) - 1]; }
          m.refs(m.get(it, 'Faces')).forEach(function (f) { var o = (m.get(f, 'CoordIndex') || []).map(pt).filter(Boolean); var hs = f.n === 'IfcIndexedPolygonalFaceWithVoids' ? (m.get(f, 'InnerCoordIndices') || []).map(function (h) { return h.map(pt).filter(Boolean); }) : []; polyFace(o, hs, out); });
        } else if (n === 'IfcBooleanResult' || n === 'IfcBooleanClippingResult') {
          var op = (m.get(it, 'Operator') || {}).e;
          out = item(m.ref(m.get(it, 'FirstOperand')), depth + 1).slice();
          if (op === 'UNION') out = out.concat(item(m.ref(m.get(it, 'SecondOperand')), depth + 1));
        } else if (n === 'IfcCsgSolid') {
          out = item(m.ref(m.get(it, 'TreeRootExpression')), depth + 1);
        } else if (n === 'IfcBlock') {
          box(place(m.ref(m.get(it, 'Position'))), num(m.get(it, 'XLength')), num(m.get(it, 'YLength')), num(m.get(it, 'ZLength')), out);
        } else if (n === 'IfcRectangularPyramid') {
          var Mq = place(m.ref(m.get(it, 'Position'))), xl = num(m.get(it, 'XLength')), yl = num(m.get(it, 'YLength')), hh = num(m.get(it, 'Height'));
          var c4 = [[0, 0, 0], [xl, 0, 0], [xl, yl, 0], [0, yl, 0]].map(function (q) { return tp(Mq, q[0], q[1], q[2]); }), top = tp(Mq, xl / 2, yl / 2, hh);
          [[0, 2, 1], [0, 3, 2]].forEach(function (f) { push3(out, c4[f[0]]); push3(out, c4[f[1]]); push3(out, c4[f[2]]); });
          for (var e = 0; e < 4; e++) { push3(out, c4[e]); push3(out, c4[(e + 1) % 4]); push3(out, top); }
        } else if (n === 'IfcRightCircularCylinder') {
          var rc = num(m.get(it, 'Radius')); cone(place(m.ref(m.get(it, 'Position'))), rc, rc, num(m.get(it, 'Height')), out);
        } else if (n === 'IfcRightCircularCone') {
          cone(place(m.ref(m.get(it, 'Position'))), num(m.get(it, 'BottomRadius')), 0, num(m.get(it, 'Height')), out);
        } else if (n === 'IfcSphere') {
          sphere(place(m.ref(m.get(it, 'Position'))), num(m.get(it, 'Radius')), out);
        } else if (n === 'IfcBoundingBox') {
          var cr = P(m.get(it, 'Corner')) || [0, 0, 0];
          box([1, 0, 0, cr[0], 0, 1, 0, cr[1], 0, 0, 1, cr[2] || 0], num(m.get(it, 'XDim')), num(m.get(it, 'YDim')), num(m.get(it, 'ZDim')), out);
        }
      } catch (err) { out = []; }
      for (var z = 0; z < out.length; z++) if (!isFinite(out[z])) { out = []; break; }
      if (depth) cache.set(it.id, out);
      return out;
    }
    function xform(src, M, out) { for (var i = 0; i < src.length; i += 3) { var x = src[i], y = src[i + 1], z = src[i + 2]; out.push(M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]); } }

    /* ---------- plaatsing van producten */
    var absCache = new Map();
    function abs(pl, depth) {
      if (!pl || depth > 60) return I;
      if (absCache.has(pl.id)) return absCache.get(pl.id);
      var res = I;
      if (pl.n === 'IfcLocalPlacement') res = mul(abs(m.ref(m.get(pl, 'PlacementRelTo')), depth + 1), place(m.ref(m.get(pl, 'RelativePlacement'))));
      else if (pl.n === 'IfcLinearPlacement' && m.get(pl, 'CartesianPosition')) res = mul(abs(m.ref(m.get(pl, 'PlacementRelTo')), depth + 1), place(m.ref(m.get(pl, 'CartesianPosition'))));
      absCache.set(pl.id, res); return res;
    }
    var PREF = ['Body', 'Facetation', 'Body-FallBack', 'Mesh', 'Surface'];
    function chooseRep(e) {
      var pr = m.ref(m.get(e, 'Representation')); if (!pr) return null;
      var reps = m.refs(m.get(pr, 'Representations')); if (!reps.length) return null;
      for (var i = 0; i < PREF.length; i++) { var r = reps.filter(function (x) { return m.str(x, 'RepresentationIdentifier') === PREF[i]; })[0]; if (r) return r; }
      var r2 = reps.filter(function (x) { var t = m.str(x, 'RepresentationType') || '', id = m.str(x, 'RepresentationIdentifier') || ''; return !/^(Curve|Curve2D|Curve3D|Annotation2D|Point|PointCloud|GeometricCurveSet|GeometricSet)$/.test(t) && !/^(Axis|FootPrint|Profile|Annotation|Reference|Box|CoG|Clearance|Lighting)$/.test(id); })[0];
      if (r2) return r2;
      return reps.filter(function (x) { return m.str(x, 'RepresentationIdentifier') === 'Box' || m.str(x, 'RepresentationType') === 'BoundingBox'; })[0] || null;
    }
    // driehoeken van een product in wereldcoördinaten (meter), als vlakke array
    function product(e) {
      var rep = chooseRep(e); if (!rep) return null;
      var M = m.get(e, 'ObjectPlacement') ? abs(m.ref(m.get(e, 'ObjectPlacement')), 0) : I;
      var S = M.map(function (v, i) { return (i % 4 === 3) ? v * ls : v * ls; });
      var out = [];
      m.refs(m.get(rep, 'Items')).forEach(function (it) { xform(item(it, 0), S, out); });
      return out.length ? out : null;
    }
    function origin(e) { var M = m.get(e, 'ObjectPlacement') ? abs(m.ref(m.get(e, 'ObjectPlacement')), 0) : null; return M ? [M[3] * ls, M[7] * ls, M[11] * ls] : null; }
    return { product: product, origin: origin, segScale: segScale };
  }

  var api = { createGeometry: createGeometry, triangulate: triangulate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IfcGeom = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
