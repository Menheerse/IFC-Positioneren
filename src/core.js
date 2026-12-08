/* IFC-kern: STEP-bestand indexeren, plaatsingen uitrekenen, verplaatsen en samenvoegen.
   Werkt op bytes, zodat alles wat niet wijzigt exact gelijk blijft. */
const IFC = (() => {
  const dec = new TextDecoder('latin1');
  const enc = new TextEncoder();
  const MAX_ID = 150e6;

  function is(b, s, str) {
    for (let i = 0; i < str.length; i++) if (b[s + i] !== str.charCodeAt(i)) return false;
    return true;
  }
  function findData(b) {
    const n = b.length;
    for (let i = 0; i < n - 5; i++) {
      if (b[i] === 68 && b[i + 1] === 65 && b[i + 2] === 84 && b[i + 3] === 65 && b[i + 4] === 59) {
        const prev = i > 0 ? b[i - 1] : 10;
        if (!((prev >= 65 && prev <= 90) || prev === 95 || (prev >= 97 && prev <= 122))) return i + 5;
      }
    }
    return -1;
  }

  /* Eén doorloop: van elke entiteit begin en eind vastleggen. */
  function scan(bytes) {
    const n = bytes.length;
    let p = findData(bytes);
    if (p < 0) throw new Error('Geen DATA-sectie gevonden. Dit lijkt geen IFC-bestand in STEP-formaat (.ifc).');
    const dataStart = p;
    let cap = 1 << 20;
    let starts = new Uint32Array(cap), ends = new Uint32Array(cap);
    let maxId = 0, count = 0, dataEnd = -1;
    const placements = [], projects = [], grids = [], rooted = [];
    while (p < n) {
      const c = bytes[p];
      if (c === 35) {
        const s = p; p++;
        let id = 0, d;
        while ((d = bytes[p]) >= 48 && d <= 57) { id = id * 10 + (d - 48); p++; }
        while (bytes[p] === 32 || bytes[p] === 9 || bytes[p] === 10 || bytes[p] === 13) p++;
        let kind = 0;
        if (bytes[p] === 61) {
          p++;
          while (bytes[p] === 32 || bytes[p] === 9 || bytes[p] === 10 || bytes[p] === 13) p++;
          const ts = p;
          while (((d = bytes[p]) >= 65 && d <= 90) || (d >= 48 && d <= 57) || d === 95) p++;
          const tl = p - ts;
          if (tl === 17 && is(bytes, ts, 'IFCLOCALPLACEMENT')) kind = 1;
          else if (tl === 10 && is(bytes, ts, 'IFCPROJECT')) kind = 2;
          else if (tl === 7 && is(bytes, ts, 'IFCGRID')) kind = 3;
          else if (tl > 6 && bytes[p] === 40 && bytes[p + 1] === 39 && !is(bytes, ts + 3, 'REL') && !is(bytes, ts + 3, 'PROP') && !is(bytes, ts + 3, 'ELEMENTQ')) kind = 4;
        }
        let inStr = false;
        for (; p < n; p++) {
          const ch = bytes[p];
          if (ch === 39) inStr = !inStr;
          else if (ch === 59 && !inStr) break;
        }
        p++;
        if (id > 0) {
          if (id > MAX_ID) throw new Error('Dit bestand gebruikt uitzonderlijk hoge entiteitnummers en kan hier niet worden verwerkt.');
          if (id >= cap) {
            while (id >= cap) cap *= 2;
            const s2 = new Uint32Array(cap), e2 = new Uint32Array(cap);
            s2.set(starts); e2.set(ends); starts = s2; ends = e2;
          }
          starts[id] = s; ends[id] = Math.min(p, n);
          if (id > maxId) maxId = id;
          count++;
          if (kind === 1) placements.push(id);
          else if (kind === 2) projects.push(id);
          else if (kind === 3) grids.push(id);
          else if (kind === 4) rooted.push(id);
        }
      } else if (c === 47 && bytes[p + 1] === 42) {
        p += 2;
        while (p < n && !(bytes[p] === 42 && bytes[p + 1] === 47)) p++;
        p += 2;
      } else if (c === 69) { dataEnd = p; break; }
      else p++;
    }
    if (count === 0) throw new Error('Geen entiteiten gevonden in dit bestand.');
    const truncated = dataEnd < 0;
    if (truncated) dataEnd = n;
    return { bytes, starts, ends, maxId, count, dataStart, dataEnd, truncated,
      placementIds: placements, projectId: projects[0] || 0, gridIds: grids, rootedIds: rooted, memo: new Map() };
  }

  function splitArgs(s) {
    const out = []; let depth = 0, inStr = false, st = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c === 39) inStr = !inStr;
      else if (!inStr) {
        if (c === 40) depth++;
        else if (c === 41) depth--;
        else if (c === 44 && depth === 0) { out.push(s.slice(st, i).trim()); st = i + 1; }
      }
    }
    out.push(s.slice(st).trim());
    return out;
  }
  function entity(m, id) {
    const s = m.starts[id];
    if (!id || !s) return null;
    const t = dec.decode(m.bytes.subarray(s, m.ends[id]));
    const eq = t.indexOf('='), open = t.indexOf('(', eq), close = t.lastIndexOf(')');
    if (eq < 0 || open < 0 || close < open) return null;
    return { type: t.slice(eq + 1, open).trim(), args: splitArgs(t.slice(open + 1, close)) };
  }
  const ref = a => (a && a.charCodeAt(0) === 35) ? parseInt(a.slice(1), 10) : 0;
  const refs = a => { const r = []; if (a) for (const x of a.matchAll(/#(\d+)/g)) r.push(+x[1]); return r; };
  function nums(a) {
    const v = a.replace(/[()]/g, '').split(',').map(Number);
    return [v[0] || 0, v[1] || 0, v[2] || 0];
  }
  /* Snel: coördinaten van een IfcCartesianPoint of IfcDirection rechtstreeks uit de bytes. */
  function coords(m, id) {
    const b = m.bytes, e = m.ends[id]; let p = m.starts[id];
    const out = [0, 0, 0];
    if (!id || !p) return out;
    while (p < e && b[p] !== 40) p++; p++;
    while (p < e && b[p] !== 40) p++; p++;
    let k = 0;
    while (p < e && k < 3) {
      let c = b[p];
      while (c === 32 || c === 10 || c === 13 || c === 9) c = b[++p];
      if (c === 41) break;
      const st = p;
      // getal direct uit de bytes: alle cijfers als geheel getal, daarna één deling of vermenigvuldiging met een macht van 10
      // (exact gelijk aan parseFloat zolang er hooguit 15 cijfers zijn; anders gewoon parseFloat)
      let neg = false, M = 0, nd = 0, dec = 0, ex = 0, ok = true;
      if (c === 45) { neg = true; c = b[++p]; } else if (c === 43) c = b[++p];
      while (c >= 48 && c <= 57) { M = M * 10 + (c - 48); nd++; c = b[++p]; }
      if (c === 46) { c = b[++p]; while (c >= 48 && c <= 57) { M = M * 10 + (c - 48); nd++; dec++; c = b[++p]; } }
      if (c === 69 || c === 101) { c = b[++p]; let en = false; if (c === 45) { en = true; c = b[++p]; } else if (c === 43) c = b[++p]; while (c >= 48 && c <= 57) { ex = ex * 10 + (c - 48); c = b[++p]; } if (en) ex = -ex; }
      while (p < e && (c = b[p]) !== 44 && c !== 41) { if (c !== 32) ok = false; p++; }
      let v;
      const E = ex - dec;
      if (ok && nd <= 15 && E >= -22 && E <= 22) v = E < 0 ? M / POW10[-E] : M * POW10[E];
      else v = parseFloat(String.fromCharCode.apply(null, b.subarray(st, p)));
      if (neg && v === v && ok && nd <= 15 && E >= -22 && E <= 22) v = -v;
      out[k++] = isFinite(v) ? v : 0;
      if (b[p] === 44) p++;
    }
    return out;
  }
  const POW10 = []; for (let i = 0, v = 1; i <= 22; i++, v *= 10) POW10.push(v);
  function frefs(m, id) {
    const b = m.bytes, e = m.ends[id]; let p = m.starts[id]; const out = [];
    if (!id || !p) return out;
    while (p < e && b[p] !== 61) p++;
    for (; p < e; p++) if (b[p] === 35) { let v = 0, d; p++; while ((d = b[p]) >= 48 && d <= 57) { v = v * 10 + d - 48; p++; } out.push(v); p--; }
    return out;
  }
  function typeIs(m, id, str) {
    const b = m.bytes; let p = m.starts[id];
    if (!id || !p) return false;
    const e = m.ends[id];
    while (p < e && b[p] !== 61) p++; p++;
    while (b[p] === 32) p++;
    const c = b[p + str.length];
    return is(b, p, str) && !((c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c === 95);
  }

  /* Matrix: [xx,xy,xz, yx,yy,yz, zx,zy,zz, ox,oy,oz] (kolommen + oorsprong). */
  const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  function rot(A, v) {
    return [A[0] * v[0] + A[3] * v[1] + A[6] * v[2], A[1] * v[0] + A[4] * v[1] + A[7] * v[2], A[2] * v[0] + A[5] * v[1] + A[8] * v[2]];
  }
  function mul(A, B) {
    const x = rot(A, [B[0], B[1], B[2]]), y = rot(A, [B[3], B[4], B[5]]), z = rot(A, [B[6], B[7], B[8]]);
    const o = rot(A, [B[9], B[10], B[11]]);
    return [x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2], o[0] + A[9], o[1] + A[10], o[2] + A[11]];
  }
  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null; }
  function axisMatrix(m, id) {
    const e = entity(m, id);
    if (!e) return IDENT;
    let o = [0, 0, 0], z = [0, 0, 1], x = [1, 0, 0];
    if (e.type === 'IFCAXIS2PLACEMENT3D') {
      if (ref(e.args[0])) o = coords(m, ref(e.args[0]));
      if (ref(e.args[1])) z = coords(m, ref(e.args[1]));
      if (ref(e.args[2])) x = coords(m, ref(e.args[2]));
    } else if (e.type === 'IFCAXIS2PLACEMENT2D') {
      if (ref(e.args[0])) o = coords(m, ref(e.args[0]));
      if (ref(e.args[1])) x = coords(m, ref(e.args[1]));
    } else return IDENT;
    z = norm(z) || [0, 0, 1];
    const d = x[0] * z[0] + x[1] * z[1] + x[2] * z[2];
    x = norm([x[0] - d * z[0], x[1] - d * z[1], x[2] - d * z[2]]);
    if (!x) x = norm(Math.abs(z[2]) < 0.9 ? [-z[1], z[0], 0] : [1, 0, 0]);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return [x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2], o[0], o[1], o[2]];
  }
  function placementMatrix(m, id, depth) {
    if (!id) return IDENT;
    const hit = m.memo.get(id);
    if (hit) return hit;
    const e = entity(m, id);
    let W = IDENT;
    if (e && e.type === 'IFCLOCALPLACEMENT' && (depth || 0) < 200) {
      const parent = ref(e.args[0]);
      const local = axisMatrix(m, ref(e.args[1]));
      if (parent) W = mul(placementMatrix(m, parent, (depth || 0) + 1), local);
      else { W = local; if (!m.rootsDone) m.roots.push(id); }
    }
    m.memo.set(id, W);
    return W;
  }

  function lengthUnit(m) {
    const prefix = { '$': 1, '.MILLI.': 1e-3, '.CENTI.': 1e-2, '.DECI.': 1e-1, '.KILO.': 1e3, '.MICRO.': 1e-6 };
    const si = e => (prefix[e.args[2]] !== undefined ? prefix[e.args[2]] : 1);
    const pr = entity(m, m.projectId);
    if (!pr) return null;
    const ua = entity(m, ref(pr.args[8]));
    if (!ua) return null;
    for (const id of refs(ua.args[0])) {
      const u = entity(m, id);
      if (!u) continue;
      if (u.type === 'IFCSIUNIT' && u.args[1] === '.LENGTHUNIT.') return si(u);
      if (u.type === 'IFCCONVERSIONBASEDUNIT' && u.args[1] === '.LENGTHUNIT.') {
        const mw = entity(m, ref(u.args[3]));
        if (!mw) continue;
        const val = /\(\s*([-+0-9.eE]+)\s*\)/.exec(mw.args[0]);
        const base = entity(m, ref(mw.args[1]));
        if (val) return parseFloat(val[1]) * (base && base.type === 'IFCSIUNIT' ? si(base) : 1);
      }
    }
    return null;
  }

  /* Bestand inlezen: index, eenheid, plaatsingspunten (in mm) en stramienen. */
  function load(bytes, name) {
    const m = scan(bytes);
    m.name = name;
    m.roots = [];
    const head = dec.decode(bytes.subarray(0, Math.min(m.dataStart, 65536)));
    const sm = /FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i.exec(head);
    m.schema = sm ? sm[1].toUpperCase() : 'ONBEKEND';
    const u = lengthUnit(m);
    m.unitKnown = u !== null;
    m.unit = u === null ? 1 : u;
    const f = m.unit * 1000;
    m.f = f;
    const np = m.placementIds.length;
    const pts = new Float64Array(np * 3);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < np; i++) {
      const W = placementMatrix(m, m.placementIds[i], 0);
      for (let k = 0; k < 3; k++) {
        const v = W[9 + k] * f;
        pts[i * 3 + k] = v;
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
    m.grids = [];
    for (const gid of m.gridIds) {
      const g = entity(m, gid);
      if (!g) continue;
      const W = placementMatrix(m, ref(g.args[5]), 0);
      for (const aid of [...refs(g.args[7]), ...refs(g.args[8])]) {
        const ax = entity(m, aid);
        if (!ax) continue;
        const cu = entity(m, ref(ax.args[1]));
        if (!cu || cu.type !== 'IFCPOLYLINE') continue;
        const line = refs(cu.args[0]).map(pid => {
          const q = rot(W, coords(m, pid));
          const w = [(q[0] + W[9]) * f, (q[1] + W[10]) * f, (q[2] + W[11]) * f];
          for (let k = 0; k < 3; k++) { if (w[k] < min[k]) min[k] = w[k]; if (w[k] > max[k]) max[k] = w[k]; }
          return w;
        });
        if (line.length > 1) m.grids.push({ tag: (ax.args[0] || '').replace(/^'|'$/g, ''), pts: line });
      }
    }
    m.pts = pts; m.segs = new Float64Array(0); m.nseg = 0; m.geomDone = false; m.prodIds = []; m.prodBB = []; m.prodSeg = []; m.prodType = []; m.prodPl = []; m.prodClass = null;
    const stride = Math.max(1, Math.ceil(np / 15000));
    const disp = new Float64Array(Math.ceil(np / stride) * 3);
    for (let i = 0, j = 0; i < np; i += stride, j++) { disp[j * 3] = pts[i * 3]; disp[j * 3 + 1] = pts[i * 3 + 1]; disp[j * 3 + 2] = pts[i * 3 + 2]; }
    m.disp = disp;
    m.rootsDone = true;
    m.angle = angleUnit(m);
    bounds(m);
    return m;
  }

  /* Grenzen zonder uitschieters (1e tot 99e percentiel), zodat één verdwaald object het beeld niet verpest. */
  function bounds(m) {
    const xs = [[], [], []];
    const take = (A, n, cap) => { const st = Math.max(1, Math.ceil(n / cap)) * 3; for (let i = 0; i < n * 3; i += st) { xs[0].push(A[i]); xs[1].push(A[i + 1]); xs[2].push(A[i + 2]); } };
    if (m.nseg) take(m.segs, m.nseg * 2, 60000); else take(m.pts, m.pts.length / 3, 30000);
    for (const g of m.grids) for (const q of g.pts) { xs[0].push(q[0]); xs[1].push(q[1]); xs[2].push(q[2]); }
    m.min = [0, 0, 0]; m.max = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const a = Float64Array.from(xs[k]).sort(); const n = a.length;
      if (!n) continue;
      const lo = a[Math.floor((n - 1) * 0.01)], hi = a[Math.ceil((n - 1) * 0.99)];
      m.min[k] = lo; m.max[k] = hi;
    }
  }
  function angleUnit(m) {
    const pr = entity(m, m.projectId); const ua = pr && entity(m, ref(pr.args[8]));
    if (ua) for (const id of refs(ua.args[0])) {
      const u = entity(m, id);
      if (u && u.type === 'IFCCONVERSIONBASEDUNIT' && u.args[1] === '.PLANEANGLEUNIT.') {
        const mw = entity(m, ref(u.args[3])); const val = mw && /\(\s*([-+0-9.eE]+)\s*\)/.exec(mw.args[0]);
        if (val) return parseFloat(val[1]);
      }
    }
    return 1;
  }

  /* --- Geometrie als draadmodel: per object de randen van de vorm, in stappen zodat de app blijft reageren. --- */
  const SKIP = new Set(['IFCOPENINGELEMENT', 'IFCOPENINGSTANDARDCASE', 'IFCVIRTUALELEMENT', 'IFCANNOTATION', 'IFCGRID']);
  const HIDE = new Set(['IFCSPACE', 'IFCSPATIALZONE']);
  const NOBODY = /^'(Axis|Box|FootPrint|Annotation|Profile|Reference|CoG|Clearance|Lighting|Survey)'$/i;
  /* Driehoeken maken van een vlak (buitenrand + gaten), in 3D. Gaten worden via een brug in de buitenrand opgenomen,
     daarna oren knippen. Geeft een lijst met driehoeken [a, b, c] (punten). */
  function triangulate(loops) {
    loops = loops.map(L => { const o = []; for (const q of L) { const l = o[o.length - 1]; if (!l || Math.abs(l[0] - q[0]) + Math.abs(l[1] - q[1]) + Math.abs(l[2] - q[2]) > 1e-9) o.push(q); }
      if (o.length > 2) { const a = o[0], b = o[o.length - 1]; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-9) o.pop(); } return o; }).filter(L => L.length >= 3);
    if (!loops.length) return [];
    const O = loops[0]; let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < O.length; k++) { const a = O[k], b = O[(k + 1) % O.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const [iu, iv] = az >= ax && az >= ay ? [0, 1] : ax >= ay ? [1, 2] : [2, 0];
    const area = L => { let s = 0; for (let k = 0; k < L.length; k++) { const a = L[k], b = L[(k + 1) % L.length]; s += a[iu] * b[iv] - b[iu] * a[iv]; } return s / 2; };
    let poly = O.slice(); if (area(poly) < 0) poly.reverse();
    if (loops.length === 1) {   // snel: een bolle veelhoek zonder gaten is een waaier
      let convex = true;
      for (let k = 0, n = poly.length; k < n && convex; k++) { const a = poly[k], b = poly[(k + 1) % n], c = poly[(k + 2) % n]; if ((b[iu] - a[iu]) * (c[iv] - a[iv]) - (b[iv] - a[iv]) * (c[iu] - a[iu]) < -1e-9) convex = false; }
      if (convex) { const t = []; for (let k = 1; k + 1 < poly.length; k++) t.push([poly[0], poly[k], poly[k + 1]]); return t; }
    }
    const holes = loops.slice(1).map(h => (area(h) > 0 ? h.slice().reverse() : h.slice()));
    holes.sort((a, b) => Math.max(...b.map(q => q[iu])) - Math.max(...a.map(q => q[iu])));
    for (const h of holes) {
      let hi = 0; for (let k = 1; k < h.length; k++) if (h[k][iu] > h[hi][iu]) hi = k;
      const hp = h[hi]; let best = -1, bx = Infinity;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length];
        if ((a[iv] > hp[iv]) === (b[iv] > hp[iv])) continue;
        const x = a[iu] + (hp[iv] - a[iv]) / (b[iv] - a[iv]) * (b[iu] - a[iu]);
        if (x >= hp[iu] - 1e-9 && x < bx) { bx = x; best = a[iu] > b[iu] ? k : (k + 1) % poly.length; }
      }
      if (best < 0) continue;
      const ring = []; for (let k = 0; k <= h.length; k++) ring.push(h[(hi + k) % h.length]);
      poly = [...poly.slice(0, best + 1), ...ring, poly[best], ...poly.slice(best + 1)];
    }
    const tris = [], V = poly.slice();
    const cross = (a, b, c) => (b[iu] - a[iu]) * (c[iv] - a[iv]) - (b[iv] - a[iv]) * (c[iu] - a[iu]);
    const inside = (p, a, b, c) => cross(a, b, p) >= -1e-12 && cross(b, c, p) >= -1e-12 && cross(c, a, p) >= -1e-12;
    let guard = 0;
    while (V.length > 3 && guard++ < 100000) {
      let cut = false;
      for (let k = 0; k < V.length; k++) {
        const a = V[(k + V.length - 1) % V.length], b = V[k], c = V[(k + 1) % V.length];
        if (cross(a, b, c) <= 1e-12) continue;
        let ok = true;
        for (const q of V) { if (q === a || q === b || q === c) continue; if (inside(q, a, b, c)) { ok = false; break; } }
        if (!ok) continue;
        tris.push([a, b, c]); V.splice(k, 1); cut = true; break;
      }
      if (!cut) { for (let k = 1; k + 1 < V.length; k++) tris.push([V[0], V[k], V[k + 1]]); return tris; }
    }
    if (V.length === 3) tris.push([V[0], V[1], V[2]]);
    return tris;
  }

  /* opts.mesh: in plaats van randen worden driehoeken gemaakt, alleen voor de objecten in opts.ids.
     Uitkomst per object in m.mesh: Float32Array met per hoekpunt x, y, z, nx, ny, nz (mm, ten opzichte van m.meshOrigin). */

  /* ---------- Booleaanse bewerkingen op driehoeksnetten (BSP, naar het idee van csg.js) ----------
     Invoer en uitvoer: platte lijst x,y,z per hoekpunt, drie hoekpunten per driehoek. */
  const CEPS = 1e-5;
  function cPoly(v) {
    const a = v[0], b = v[1], c = v[2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz);
    if (!(l > 1e-12)) return null;
    nx /= l; ny /= l; nz /= l;
    return { v, n: [nx, ny, nz], w: nx * a[0] + ny * a[1] + nz * a[2] };
  }
  /* Rekenbudget per bewerking: bij een vlak model met veel bijna-gelijke vlakken kan het opdelen ontsporen (eindeloos en steeds meer geheugen).
     Dan stoppen we en blijft de vorm zonder uitsparing. */
  let cWork = 0; const CWORK_MAX = 400000;
  function cSplit(P, poly, coF, coB, F, B) {
    if (++cWork > CWORK_MAX) throw new Error('csg-budget');
    const n = P.n, w = P.w, V = poly.v, T = new Array(V.length); let type = 0;
    for (let i = 0; i < V.length; i++) { const t = n[0] * V[i][0] + n[1] * V[i][1] + n[2] * V[i][2] - w; const ty = t < -CEPS ? 2 : t > CEPS ? 1 : 0; type |= ty; T[i] = ty; }
    if (type === 0) (n[0] * poly.n[0] + n[1] * poly.n[1] + n[2] * poly.n[2] > 0 ? coF : coB).push(poly);
    else if (type === 1) F.push(poly);
    else if (type === 2) B.push(poly);
    else {
      const f = [], b = [];
      for (let i = 0; i < V.length; i++) {
        const j = (i + 1) % V.length, ti = T[i], tj = T[j], vi = V[i], vj = V[j];
        if (ti !== 2) f.push(vi); if (ti !== 1) b.push(vi);
        if ((ti | tj) === 3) {
          const di = n[0] * vi[0] + n[1] * vi[1] + n[2] * vi[2], dj = n[0] * vj[0] + n[1] * vj[1] + n[2] * vj[2];
          const t = (w - di) / (dj - di), q = [vi[0] + (vj[0] - vi[0]) * t, vi[1] + (vj[1] - vi[1]) * t, vi[2] + (vj[2] - vi[2]) * t];
          f.push(q); b.push(q);
        }
      }
      if (f.length >= 3) F.push({ v: f, n: poly.n, w: poly.w });
      if (b.length >= 3) B.push({ v: b, n: poly.n, w: poly.w });
    }
  }
  function cNode(polys) { const nd = { P: null, F: null, B: null, L: [] }; if (polys && polys.length) cBuild(nd, polys); return nd; }
  function cBuild(root, polys) {
    const st = [[root, polys]];
    while (st.length) {
      const [nd, ps] = st.pop(); if (!ps.length) continue;
      if (!nd.P) nd.P = { n: ps[0].n, w: ps[0].w };
      const F = [], B = [];
      for (const p of ps) cSplit(nd.P, p, nd.L, nd.L, F, B);
      if (F.length) { if (!nd.F) nd.F = { P: null, F: null, B: null, L: [] }; st.push([nd.F, F]); }
      if (B.length) { if (!nd.B) nd.B = { P: null, F: null, B: null, L: [] }; st.push([nd.B, B]); }
    }
  }
  function cNodes(root) { const out = [], st = [root]; while (st.length) { const n = st.pop(); out.push(n); if (n.F) st.push(n.F); if (n.B) st.push(n.B); } return out; }
  function cInvert(root) {
    for (const n of cNodes(root)) {
      for (const p of n.L) { p.v.reverse(); p.n = [-p.n[0], -p.n[1], -p.n[2]]; p.w = -p.w; }
      if (n.P) n.P = { n: [-n.P.n[0], -n.P.n[1], -n.P.n[2]], w: -n.P.w };
      const t = n.F; n.F = n.B; n.B = t;
    }
  }
  function cClipPolys(root, polys) {
    const out = [], st = [[root, polys]];
    while (st.length) {
      const [nd, ps] = st.pop();
      if (!nd.P) { for (const p of ps) out.push(p); continue; }
      const F = [], B = [];
      for (const p of ps) cSplit(nd.P, p, F, B, F, B);
      if (nd.F) st.push([nd.F, F]); else for (const p of F) out.push(p);
      if (nd.B) st.push([nd.B, B]);
    }
    return out;
  }
  function cClipTo(a, b) { for (const n of cNodes(a)) n.L = cClipPolys(b, n.L); }
  function cAll(root) { const out = []; for (const n of cNodes(root)) for (const p of n.L) out.push(p); return out; }
  function cFrom(t, c) { const out = []; for (let k = 0; k + 8 < t.length; k += 9) { const p = cPoly([[t[k] - c[0], t[k + 1] - c[1], t[k + 2] - c[2]], [t[k + 3] - c[0], t[k + 4] - c[1], t[k + 5] - c[2]], [t[k + 6] - c[0], t[k + 7] - c[1], t[k + 8] - c[2]]]); if (p) out.push(p); } return out; }
  function cTo(polys, c) { const t = []; for (const p of polys) { const V = p.v; for (let i = 1; i + 1 < V.length; i++) for (const q of [V[0], V[i], V[i + 1]]) t.push(q[0] + c[0], q[1] + c[1], q[2] + c[2]); } return t; }
  /* Driehoeken naar buiten gericht: bij een negatieve inhoud alles omdraaien. */
  function outward(t, c) {
    let v = 0;
    for (let k = 0; k + 8 < t.length; k += 9) {
      const ax = t[k] - c[0], ay = t[k + 1] - c[1], az = t[k + 2] - c[2], bx = t[k + 3] - c[0], by = t[k + 4] - c[1], bz = t[k + 5] - c[2], cx = t[k + 6] - c[0], cy = t[k + 7] - c[1], cz = t[k + 8] - c[2];
      v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    }
    if (v >= 0) return t;
    const o = t.slice(); for (let k = 0; k + 8 < o.length; k += 9) for (let j = 0; j < 3; j++) { o[k + 3 + j] = t[k + 6 + j]; o[k + 6 + j] = t[k + 3 + j]; }
    return o;
  }
  function tbox(t) { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let k = 0; k < t.length; k += 3) for (let a = 0; a < 3; a++) { const v = t[k + a]; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; } return [mn, mx]; }
  const tover = (a, b) => a[0][0] <= b[1][0] && a[1][0] >= b[0][0] && a[0][1] <= b[1][1] && a[1][1] >= b[0][1] && a[0][2] <= b[1][2] && a[1][2] >= b[0][2];
  /* a min b (op = 'sub') of a doorsnede b (op = 'int'). Bij te veel driehoeken of een fout komt a ongewijzigd terug (null bij int). */
  function csg(a, b, op) {
    if (!a.length || !b.length) return op === 'int' ? [] : a;
    const ba = tbox(a), bb = tbox(b);
    if (!tover(ba, bb)) return op === 'int' ? [] : a;
    if (a.length / 9 > 6000 || b.length / 9 > 3000) return op === 'int' ? b : a;
    const c = [0, 1, 2].map(k => (ba[0][k] + ba[1][k]) / 2);
    a = outward(a, c); b = outward(b, c);
    cWork = 0;
    try {
      const A = cNode(cFrom(a, c)), B = cNode(cFrom(b, c));
      if (op === 'sub') { cInvert(A); cClipTo(A, B); cClipTo(B, A); cInvert(B); cClipTo(B, A); cInvert(B); cBuild(A, cAll(B)); cInvert(A); }
      else { cInvert(A); cClipTo(B, A); cInvert(B); cClipTo(A, B); cClipTo(B, A); cBuild(A, cAll(B)); cInvert(A); }
      return cTo(cAll(A), c);
    } catch (e) { return op === 'int' ? b : a; }
  }

  /* ---------- Kleuren en sparingen: één keer per model alles verzamelen ---------- */
  function lookOf(m) { return look(m); }   // voor functies met een eigen 'look'
  function look(m) {
    if (m.look) return m.look;
    const N = m.maxId + 1, b = m.bytes, styleOf = new Map(), voidsOf = new Map(), matOf = new Map(), matRep = new Map(), typeOf = new Map();
    for (let id = 1; id < N; id++) {
      if (!m.starts[id]) continue;
      let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32 || b[q] === 10 || b[q] === 13 || b[q] === 9) q++;
      if (b[q] !== 73) continue;
      const c3 = b[q + 3];
      if (c3 === 82) {   // IFCREL…
        if (is(b, q, 'IFCRELVOIDSELEMENT(')) { const r = entity(m, id); if (r) { const h = ref(r.args[4]), o = ref(r.args[5]); if (h && o) { let l = voidsOf.get(h); if (!l) voidsOf.set(h, l = []); l.push(o); } } }
        else if (is(b, q, 'IFCRELASSOCIATESMATERIAL(')) { const r = entity(m, id); if (r) { const mt = ref(r.args[5]); for (const o of refs(r.args[4])) matOf.set(o, mt); } }
        else if (is(b, q, 'IFCRELDEFINESBYTYPE(')) { const r = entity(m, id); if (r) { const t = ref(r.args[5]); for (const o of refs(r.args[4])) typeOf.set(o, t); } }
      } else if (c3 === 83) { if (is(b, q, 'IFCSTYLEDITEM(')) { const r = entity(m, id); if (r) { const it = ref(r.args[0]); if (it && !styleOf.has(it)) styleOf.set(it, r.args[1]); else if (!it) styleOf.set(-id, r.args[1]); } } }
      else if (c3 === 77) { if (is(b, q, 'IFCMATERIALDEFINITIONREPRESENTATION(')) { const r = entity(m, id); if (r) matRep.set(ref(r.args[3]), refs(r.args[2])); } }
    }
    return (m.look = { styleOf, voidsOf, matOf, matRep, typeOf, col: new Map() });
  }
  /* Kleur uit een lijst stijlen: RGBA als één getal (0 = geen kleur gevonden). */
  function styleColour(m, arg, depth) {
    if ((depth || 0) > 6) return 0;
    for (const sid of refs(arg)) {
      const s = entity(m, sid); if (!s) continue;
      if (s.type === 'IFCPRESENTATIONSTYLEASSIGNMENT') { const c = styleColour(m, s.args[0], (depth || 0) + 1); if (c) return c; }
      else if (s.type === 'IFCSURFACESTYLE') {
        for (const rid of refs(s.args[2])) {
          const r = entity(m, rid); if (!r || !/^IFCSURFACESTYLE(RENDERING|SHADING)$/.test(r.type)) continue;
          const ce = entity(m, ref(r.args[0])); if (!ce || ce.type !== 'IFCCOLOURRGB') continue;
          const ch = k => Math.max(0, Math.min(255, Math.round((parseFloat(ce.args[k]) || 0) * 255)));
          const tr = parseFloat(r.args[1]); const a = isFinite(tr) ? Math.max(25, Math.round((1 - Math.max(0, Math.min(1, tr))) * 255)) : 255;
          return (ch(1) | ch(2) << 8 | ch(3) << 16 | a << 24) >>> 0;
        }
      }
    }
    return 0;
  }
  function itemColour(m, L, id, depth) {
    if (depth > 6) return 0;
    if (L.col.has(id)) return L.col.get(id);
    let c = 0; const st = L.styleOf.get(id);
    if (st) c = styleColour(m, st);
    if (!c) {
      const e = entity(m, id);
      if (e && e.type === 'IFCMAPPEDITEM') { const src = entity(m, ref(e.args[0])), rp = src && entity(m, ref(src.args[1])); if (rp) for (const it of refs(rp.args[3])) { c = itemColour(m, L, it, depth + 1); if (c) break; } }
      else if (e && /^IFCBOOLEAN(CLIPPING)?RESULT$/.test(e.type)) c = itemColour(m, L, ref(e.args[1]), depth + 1);
    }
    L.col.set(id, c); return c;
  }
  function materialColour(m, L, mid, depth) {
    if (!mid || depth > 5) return 0;
    const key = -1e9 - mid; if (L.col.has(key)) return L.col.get(key);
    const e = entity(m, mid); let c = 0;
    if (e) {
      if (e.type === 'IFCMATERIAL') { for (const rid of L.matRep.get(mid) || []) { const r = entity(m, rid); if (!r) continue; for (const it of refs(r.args[3])) { const st = entity(m, it); if (st && st.type === 'IFCSTYLEDITEM') c = styleColour(m, st.args[1]); if (c) break; } if (c) break; } }
      else {
        let next = [];
        if (e.type === 'IFCMATERIALLAYERSETUSAGE' || e.type === 'IFCMATERIALPROFILESETUSAGE') next = [ref(e.args[0])];
        else if (e.type === 'IFCMATERIALLAYERSET' || e.type === 'IFCMATERIALLIST') next = refs(e.args[0]);
        else if (e.type === 'IFCMATERIALLAYER') next = [ref(e.args[0])];
        else if (e.type === 'IFCMATERIALCONSTITUENTSET' || e.type === 'IFCMATERIALPROFILESET') next = refs(e.args[2]);
        else if (e.type === 'IFCMATERIALCONSTITUENT' || e.type === 'IFCMATERIALPROFILE') next = [ref(e.args[2])];
        for (const n of next) { c = materialColour(m, L, n, depth + 1); if (c) break; }
      }
    }
    L.col.set(key, c); return c;
  }

  function geometry(m, opts) {
    const MESH = !!(opts && opts.mesh), INST = MESH && !!opts.inst;
    const f = m.f, ids = MESH ? opts.ids : m.rootedIds, N = ids.length;
    let curProd = 0, noInst = false;
    const L = MESH ? look(m) : null;
    if (MESH && !m.meshCol) m.meshCol = new Map();
    if (MESH) {
      if (!m.mesh) m.mesh = new Map();
      if (!m.meshOrigin) m.meshOrigin = [0, 1, 2].map(k => Math.round((m.min[k] + m.max[k]) / 2));
      if (!m.memo) m.memo = new Map();
      if (INST) { if (!m.mapMesh) m.mapMesh = new Map(); if (!m.instOut) m.instOut = []; }
    }
    let tbuf = [];
    const tri = (M, a, b, c) => {
      if (tbuf.length > 2700000) return;
      for (const q of [a, b, c]) tbuf.push((M[0] * q[0] + M[3] * q[1] + M[6] * q[2] + M[9]) * f, (M[1] * q[0] + M[4] * q[1] + M[7] * q[2] + M[10]) * f, (M[2] * q[0] + M[5] * q[1] + M[8] * q[2] + M[11]) * f);
    };
    const face = (M, loops) => { for (const t of triangulate(loops)) tri(M, t[0], t[1], t[2]); };
    const cap = Math.min(1500, Math.max(30, Math.floor(500000 / Math.max(1, m.placementIds.length))));
    let i = 0, buf = [], products = 0;
    const fl = x => parseFloat(x) || 0;
    const add = (M, a, b) => {
      buf.push((M[0] * a[0] + M[3] * a[1] + M[6] * a[2] + M[9]) * f, (M[1] * a[0] + M[4] * a[1] + M[7] * a[2] + M[10]) * f, (M[2] * a[0] + M[5] * a[1] + M[8] * a[2] + M[11]) * f,
        (M[0] * b[0] + M[3] * b[1] + M[6] * b[2] + M[9]) * f, (M[1] * b[0] + M[4] * b[1] + M[7] * b[2] + M[10]) * f, (M[2] * b[0] + M[5] * b[1] + M[8] * b[2] + M[11]) * f);
    };
    const poly = (M, pts, closed) => {
      for (let k = 0; k + 1 < pts.length; k++) add(M, pts[k], pts[k + 1]);
      if (closed && pts.length > 2) add(M, pts[pts.length - 1], pts[0]);
    };
    const box = (M, pts) => {
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (const q of pts) for (let k = 0; k < 3; k++) { if (q[k] < mn[k]) mn[k] = q[k]; if (q[k] > mx[k]) mx[k] = q[k]; }
      if (!isFinite(mn[0])) return;
      const c = (a, b, d) => [a ? mx[0] : mn[0], b ? mx[1] : mn[1], d ? mx[2] : mn[2]];
      for (const z of [0, 1]) { add(M, c(0, 0, z), c(1, 0, z)); add(M, c(1, 0, z), c(1, 1, z)); add(M, c(1, 1, z), c(0, 1, z)); add(M, c(0, 1, z), c(0, 0, z)); }
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) add(M, c(a, b, 0), c(a, b, 1));
    };
    const circle = (A, r, a0, a1) => {
      const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 8))), out = [];
      for (let k = 0; k <= n; k++) { const t = a0 + (a1 - a0) * k / n, q = rot(A, [r * Math.cos(t), r * Math.sin(t), 0]); out.push([q[0] + A[9], q[1] + A[10], q[2] + A[11]]); }
      return out;
    };
    function curve(id, depth) {
      const e = entity(m, id);
      if (!e || (depth || 0) > 6) return [];
      switch (e.type) {
        case 'IFCPOLYLINE': return refs(e.args[0]).map(r => coords(m, r));
        case 'IFCINDEXEDPOLYCURVE': {
          const pl = entity(m, ref(e.args[0])); if (!pl) return [];
          const dim = pl.type === 'IFCCARTESIANPOINTLIST2D' ? 2 : 3, v = pl.args[0].replace(/[()]/g, '').split(',').map(Number), P = [];
          for (let k = 0; k + dim <= v.length; k += dim) P.push(dim === 2 ? [v[k], v[k + 1], 0] : [v[k], v[k + 1], v[k + 2]]);
          if (!e.args[1] || e.args[1].charAt(0) !== '(') return P;
          const out = [];
          for (const g of e.args[1].matchAll(/\(([\d,\s]+)\)/g)) for (const ix of g[1].split(',')) { const q = P[+ix - 1]; if (q && out[out.length - 1] !== q) out.push(q); }
          return out;
        }
        case 'IFCCOMPOSITECURVE': {
          const out = [];
          for (const s of refs(e.args[0])) { const se = entity(m, s); if (!se) continue; let c = curve(ref(se.args[2]), (depth || 0) + 1); if (se.args[1] === '.F.') c = c.slice().reverse(); for (const q of c) out.push(q); }
          return out;
        }
        case 'IFCCIRCLE': return circle(axisMatrix(m, ref(e.args[0])), fl(e.args[1]), 0, 2 * Math.PI);
        case 'IFCTRIMMEDCURVE': {
          const b = entity(m, ref(e.args[0])); if (!b) return [];
          const tp = a => { const r = /#(\d+)/.exec(a); return r ? coords(m, +r[1]) : null; };
          const tv = a => { const r = /IFCPARAMETERVALUE\(([^)]+)\)/.exec(a); return r ? parseFloat(r[1]) : null; };
          const p1 = tp(e.args[1]), p2 = tp(e.args[2]), v1 = tv(e.args[1]), v2 = tv(e.args[2]), sense = e.args[3] !== '.F.';
          if (b.type === 'IFCLINE') {
            if (p1 && p2) return [p1, p2];
            const o = coords(m, ref(b.args[0])), ve = entity(m, ref(b.args[1]));
            if (!ve || v1 === null || v2 === null) return [];
            const d = norm(coords(m, ref(ve.args[0]))) || [1, 0, 0], mg = fl(ve.args[1]) || 1;
            return [v1, v2].map(t => [o[0] + d[0] * mg * t, o[1] + d[1] * mg * t, o[2] + d[2] * mg * t]);
          }
          if (b.type === 'IFCCIRCLE') {
            const A = axisMatrix(m, ref(b.args[0])), r = fl(b.args[1]);
            const ang = q => { const d = [q[0] - A[9], q[1] - A[10], q[2] - A[11]]; return Math.atan2(d[0] * A[3] + d[1] * A[4] + d[2] * A[5], d[0] * A[0] + d[1] * A[1] + d[2] * A[2]); };
            let a0 = p1 ? ang(p1) : v1 !== null ? v1 * m.angle : 0, a1 = p2 ? ang(p2) : v2 !== null ? v2 * m.angle : 2 * Math.PI;
            if (sense) { while (a1 <= a0 + 1e-9) a1 += 2 * Math.PI; } else { while (a1 >= a0 - 1e-9) a1 -= 2 * Math.PI; }
            return circle(A, r, a0, a1);
          }
          return [];
        }
      }
      return [];
    }
    function profile(id, depth) {
      const e = entity(m, id);
      if (!e || (depth || 0) > 4) return [];
      const t = e.type, a = e.args;
      const place = (pts, arg) => { const r = ref(arg); if (!r) return pts; const A = axisMatrix(m, r); return pts.map(q => { const w = rot(A, q); return [w[0] + A[9], w[1] + A[10], 0]; }); };
      const rect = (x, y) => [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0]];
      if (t === 'IFCRECTANGLEPROFILEDEF' || t === 'IFCROUNDEDRECTANGLEPROFILEDEF' || t === 'IFCRECTANGLEHOLLOWPROFILEDEF') return [place(rect(fl(a[3]) / 2, fl(a[4]) / 2), a[2])];
      if (t === 'IFCCIRCLEPROFILEDEF' || t === 'IFCCIRCLEHOLLOWPROFILEDEF') return [place(circle(IDENT, fl(a[3]), 0, 2 * Math.PI).slice(0, -1), a[2])];
      if (t === 'IFCELLIPSEPROFILEDEF') { const c = circle(IDENT, 1, 0, 2 * Math.PI).slice(0, -1); return [place(c.map(q => [q[0] * fl(a[3]), q[1] * fl(a[4]), 0]), a[2])]; }
      if (t === 'IFCARBITRARYCLOSEDPROFILEDEF') return [curve(ref(a[2]))];
      if (t === 'IFCARBITRARYPROFILEDEFWITHVOIDS') return [curve(ref(a[2])), ...refs(a[3]).map(r => curve(r))];
      if (t === 'IFCISHAPEPROFILEDEF' || t === 'IFCASYMMETRICISHAPEPROFILEDEF') {
        const w = fl(a[3]) / 2, h = fl(a[4]) / 2, tw = fl(a[5]) / 2, tf = fl(a[6]);
        return [place([[-w, -h, 0], [w, -h, 0], [w, -h + tf, 0], [tw, -h + tf, 0], [tw, h - tf, 0], [w, h - tf, 0], [w, h, 0], [-w, h, 0], [-w, h - tf, 0], [-tw, h - tf, 0], [-tw, -h + tf, 0], [-w, -h + tf, 0]], a[2])];
      }
      if (/^IFC[LUTCZ]SHAPEPROFILEDEF$/.test(t)) { const d = fl(a[3]), w = fl(a[4]) || d; return [place(rect(w / 2, d / 2), a[2])]; }
      if (t === 'IFCCOMPOSITEPROFILEDEF') return refs(a[2]).flatMap(r => profile(r, (depth || 0) + 1));
      if (t === 'IFCDERIVEDPROFILEDEF') return profile(ref(a[2]), (depth || 0) + 1);
      return [];
    }
    /* Vlakkenmodel: alleen randen tekenen waar twee vlakken een knik maken (of die maar bij één vlak horen). */
    function featureEdges(M, P, faces) {
      const E = new Map();
      for (const idx of faces) {
        const n = idx.length; if (n < 3) continue;
        let nx = 0, ny = 0, nz = 0;
        for (let k = 0; k < n; k++) { const a = P[idx[k]], b = P[idx[(k + 1) % n]]; if (!a || !b) continue; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        for (let k = 0; k < n; k++) {
          const a = idx[k], b = idx[(k + 1) % n]; if (a === b) continue;
          const key = a < b ? a * 67108864 + b : b * 67108864 + a, h = E.get(key);
          if (!h) E.set(key, [a, b, nx, ny, nz, 1]);
          else if (Math.abs(h[2] * nx + h[3] * ny + h[4] * nz) > 0.92) h[5] = 0;   // vlakken die minder dan ~23° knikken (ronde vormen, bochten) krijgen geen rand
        }
      }
      for (const h of E.values()) if (h[5] && P[h[0]] && P[h[1]]) add(M, P[h[0]], P[h[1]]);
    }
    function shell(id, M) {
      const faces = frefs(m, id);
      if (MESH) {
        for (const fid of faces) {
          const loops = [];
          for (const bid of frefs(m, fid)) {
            const lr = frefs(m, bid)[0];
            if (!typeIs(m, lr, 'IFCPOLYLOOP')) continue;
            const L = frefs(m, lr).map(pid => coords(m, pid));
            if (typeIs(m, bid, 'IFCFACEOUTERBOUND')) loops.unshift(L); else loops.push(L);
          }
          if (loops.length) face(M, loops);
          if (tbuf.length > 2700000) return;
        }
        return;
      }
      const P = [], key = new Map(), key2 = new Map(), byId = new Map(), F = [];
      const st = faces.length > 8000 ? Math.ceil(faces.length / 400) : 1;
      for (let k = 0; k < faces.length; k += st) for (const bid of frefs(m, faces[k])) {
        const lr = frefs(m, bid)[0];
        if (!typeIs(m, lr, 'IFCPOLYLOOP')) continue;
        const idx = [];
        for (const pid of frefs(m, lr)) {
          // eerst op puntnummer (meestal hergebruikt), alleen bij een nieuw punt op coördinaten
          let ix = byId.get(pid);
          if (ix === undefined) {
            const q = coords(m, pid), h = (q[0] * 3.1 + q[1]) * 7.3 + q[2];   // getal als sleutel; bij een treffer de coördinaten controleren
            ix = key.get(h);
            if (ix === undefined || P[ix][0] !== q[0] || P[ix][1] !== q[1] || P[ix][2] !== q[2]) {
              const ks = q[0] + ',' + q[1] + ',' + q[2];
              if (ix !== undefined) ix = key2.get(ks);
              if (ix === undefined) { ix = P.length; P.push(q); if (!key.has(h)) key.set(h, ix); else key2.set(ks, ix); }
            }
            byId.set(pid, ix);
          }
          idx.push(ix);
        }
        F.push(idx);
      }
      if (st > 1) box(M, P); else featureEdges(M, P, F);
    }
    function faceset(e, M) {
      const pl = entity(m, ref(e.args[0])); if (!pl) return;
      const v = pl.args[0].replace(/[()]/g, '').split(',').map(Number), P = [null];
      for (let k = 0; k + 3 <= v.length; k += 3) P.push([v[k], v[k + 1], v[k + 2]]);
      if (MESH) {
        if (e.type === 'IFCTRIANGULATEDFACESET') {
          const src = e.args.find((a, k) => k >= 1 && a.startsWith('(('));
          if (src) for (const g of src.matchAll(/\(([\d,\s]+)\)/g)) { const ix = g[1].split(',').map(Number), a = P[ix[0]], b = P[ix[1]], c = P[ix[2]]; if (a && b && c) tri(M, a, b, c); }
        } else for (const fid of refs(e.args[2])) {
          const fe = entity(m, fid); if (!fe) continue;
          const L = fe.args[0].replace(/[()]/g, '').split(',').map(x => P[+x]).filter(Boolean), loops = [L];
          if (fe.args[1] && fe.args[1].startsWith('((')) for (const g of fe.args[1].matchAll(/\(([\d,\s]+)\)/g)) loops.push(g[1].split(',').map(x => P[+x]).filter(Boolean));
          face(M, loops);
        }
        return;
      }
      const F = [];
      if (e.type === 'IFCTRIANGULATEDFACESET') {
        const src = e.args.find((a, k) => k >= 1 && a.startsWith('(('));
        if (src) for (const g of src.matchAll(/\(([\d,\s]+)\)/g)) F.push(g[1].split(',').map(Number));
      } else for (const fid of refs(e.args[2])) { const fe = entity(m, fid); if (fe) F.push(fe.args[0].replace(/[()]/g, '').split(',').map(Number)); }
      if (F.length > 60000) box(M, P.slice(1)); else featureEdges(M, P, F);
    }
    function advanced(id, M) {
      if (MESH) return;
      const seen = new Set();
      for (const fid of frefs(m, id)) for (const bid of frefs(m, fid)) {
        if (!typeIs(m, bid, 'IFCFACEOUTERBOUND') && !typeIs(m, bid, 'IFCFACEBOUND')) continue;
        const lr = frefs(m, bid)[0];
        if (!typeIs(m, lr, 'IFCEDGELOOP')) continue;
        for (const oe of frefs(m, lr)) {
          const ed = frefs(m, oe)[0];
          if (!ed || seen.has(ed)) continue; seen.add(ed);
          const r = frefs(m, ed); if (r.length < 2) continue;
          add(M, coords(m, frefs(m, r[0])[0]), coords(m, frefs(m, r[1])[0]));
        }
      }
    }
    function operator(id) {
      const e = entity(m, id);
      if (!e || !e.type.startsWith('IFCCARTESIANTRANSFORMATIONOPERATOR3D')) return IDENT;
      const a = e.args, sc = parseFloat(a[3]) || 1, o = ref(a[2]) ? coords(m, ref(a[2])) : [0, 0, 0];
      const z = norm(ref(a[4]) ? coords(m, ref(a[4])) : [0, 0, 1]) || [0, 0, 1];
      let x = ref(a[0]) ? coords(m, ref(a[0])) : [1, 0, 0];
      const d = x[0] * z[0] + x[1] * z[1] + x[2] * z[2];
      x = norm([x[0] - d * z[0], x[1] - d * z[1], x[2] - d * z[2]]) || [1, 0, 0];
      const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
      return [x[0] * sc, x[1] * sc, x[2] * sc, y[0] * sc, y[1] * sc, y[2] * sc, z[0] * sc, z[1] * sc, z[2] * sc, o[0], o[1], o[2]];
    }
    function item(id, M, depth) {
      if (depth > 8 || buf.length > 600000) return;
      const e = entity(m, id);
      if (!e) return;
      switch (e.type) {
        case 'IFCMAPPEDITEM': {
          const src = entity(m, ref(e.args[0])); if (!src) return;
          const M2 = mul(mul(M, operator(ref(e.args[1]))), axisMatrix(m, ref(src.args[0])));
          const rp = entity(m, ref(src.args[1]));
          if (INST && depth === 0 && curProd && !noInst) {
            // herhaalde vorm: één keer omzetten (in eigen coördinaten, mm), per gebruik alleen de matrix bewaren
            const key = ref(e.args[0]);
            if (!m.mapMesh.has(key)) { const save = tbuf; tbuf = []; if (rp) for (const it of refs(rp.args[3])) item(it, IDENT, 1); m.mapMesh.set(key, packMesh(tbuf, [0, 0, 0])); tbuf = save; }
            if (m.mapMesh.get(key).length) m.instOut.push({ map: key, M: M2, prod: curProd });
            return;
          }
          if (rp) for (const it of refs(rp.args[3])) item(it, M2, depth + 1);
          return;
        }
        case 'IFCEXTRUDEDAREASOLID': case 'IFCEXTRUDEDAREASOLIDTAPERED': {
          const P = ref(e.args[1]) ? mul(M, axisMatrix(m, ref(e.args[1]))) : M;
          const n = norm(ref(e.args[2]) ? coords(m, ref(e.args[2])) : [0, 0, 1]) || [0, 0, 1], dep = fl(e.args[3]);
          if (MESH) {
            const loops = profile(ref(e.args[0]), 0).map(L => { const o = L.slice(); if (o.length > 2) { const a = o[0], b = o[o.length - 1]; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1e-9) o.pop(); } return o; }).filter(L => L.length >= 3);
            const pip = (q, L) => { let c = false; for (let k = 0, j = L.length - 1; k < L.length; j = k++) { const a = L[k], b = L[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
            const area = L => { let s = 0; for (let k = 0, j = L.length - 1; k < L.length; j = k++) s += (L[j][0] - L[k][0]) * (L[j][1] + L[k][1]); return s / 2; };
            const outer = loops.filter((L, k) => !loops.some((O, j) => j !== k && pip(L[0], O)));
            // buitenrand linksom, gaten rechtsom; gaat de extrusie 'omlaag', dan worden alle driehoeken omgedraaid: zo wijzen de vlakken naar buiten
            const flip = n[2] * dep < 0;
            for (const L of loops) { const ccw = area(L) > 0, want = outer.includes(L); if (ccw !== want) L.reverse(); }
            const T = flip ? (a, b, c) => tri(P, a, c, b) : (a, b, c) => tri(P, a, b, c);
            const up = q => [q[0] + n[0] * dep, q[1] + n[1] * dep, q[2] + n[2] * dep];
            for (const O of outer) {
              const holes = loops.filter(L => L !== O && pip(L[0], O));
              for (const t of triangulate([O, ...holes])) {
                const ccw = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) > 0;
                const [x, y, z] = ccw ? t : [t[0], t[2], t[1]];
                T(x, z, y); T(up(x), up(y), up(z));
              }
            }
            for (const L of loops) for (let k = 0; k < L.length; k++) { const a = L[k], b = L[(k + 1) % L.length]; T(a, b, up(b)); T(a, up(b), up(a)); }
            return;
          }
          for (const loop of profile(ref(e.args[0]), 0)) {
            if (loop.length < 2) continue;
            const top = loop.map(q => [q[0] + n[0] * dep, q[1] + n[1] * dep, q[2] + n[2] * dep]);
            poly(P, loop, true); poly(P, top, true);
            // lengteranden alleen op echte hoeken van het profiel (bij een rond profiel geen strepen langs de buis)
            const L = loop.length, closed = L > 2 && Math.abs(loop[0][0] - loop[L - 1][0]) + Math.abs(loop[0][1] - loop[L - 1][1]) < 1e-9, N = closed ? L - 1 : L, corner = [];
            for (let k = 0; k < N; k++) {
              const a = loop[(k - 1 + N) % N], q = loop[k], b2 = loop[(k + 1) % N];
              const ux = q[0] - a[0], uy = q[1] - a[1], vx = b2[0] - q[0], vy = b2[1] - q[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
              if (!lu || !lv || (ux * vx + uy * vy) / (lu * lv) < 0.92) corner.push(k);
            }
            const st = Math.max(1, Math.ceil(corner.length / 16));
            for (let j = 0; j < corner.length; j += st) add(P, loop[corner[j]], top[corner[j]]);
          }
          return;
        }
        case 'IFCBOOLEANCLIPPINGRESULT': case 'IFCBOOLEANRESULT': {
          if (!MESH) { item(ref(e.args[1]), M, depth + 1); return; }
          const save = tbuf; tbuf = []; item(ref(e.args[1]), M, depth + 1); const A = tbuf; tbuf = [];
          const op = e.args[0], B = A.length ? operand(ref(e.args[2]), M, depth + 1, A) : [];
          tbuf = save;
          const res = !B.length ? A : op === '.DIFFERENCE.' ? csg(A, B, 'sub') : op === '.INTERSECTION.' ? csg(A, B, 'int') : A.concat(B);
          for (let k = 0; k < res.length; k++) tbuf.push(res[k]);
          return;
        }
        case 'IFCFACETEDBREP': case 'IFCFACETEDBREPWITHVOIDS': shell(ref(e.args[0]), M); return;
        case 'IFCSHELLBASEDSURFACEMODEL': case 'IFCFACEBASEDSURFACEMODEL': for (const r of refs(e.args[0])) shell(r, M); return;
        case 'IFCCLOSEDSHELL': case 'IFCOPENSHELL': case 'IFCCONNECTEDFACESET': shell(id, M); return;
        case 'IFCTRIANGULATEDFACESET': case 'IFCPOLYGONALFACESET': faceset(e, M); return;
        case 'IFCADVANCEDBREP': case 'IFCADVANCEDBREPWITHVOIDS': advanced(ref(e.args[0]), M); return;
        case 'IFCSWEPTDISKSOLID': if (!MESH) poly(M, curve(ref(e.args[0])), false); return;
      }
    }
    /* Tweede deel van een booleaanse bewerking als driehoeken (mm, in het stelsel van het model). Halfruimtes worden een groot blok
       aan de kant van het materiaal, zo groot dat het eerste deel er ruim in past. */
    function operand(id, M, depth, A) {
      const e = entity(m, id); if (!e) return [];
      if (!/HALFSPACE/.test(e.type)) { const save = tbuf; tbuf = []; item(id, M, depth); const r = tbuf; tbuf = save; return r; }
      const pe = entity(m, ref(e.args[0])); if (!pe || pe.type !== 'IFCPLANE') return [];
      const PL = mul(M, axisMatrix(m, ref(pe.args[0]))), ab = tbox(A);
      const o = [(PL[9]) * f, (PL[10]) * f, (PL[11]) * f], c = [0, 1, 2].map(k => (ab[0][k] + ab[1][k]) / 2);
      const diag = Math.hypot(ab[1][0] - ab[0][0], ab[1][1] - ab[0][1], ab[1][2] - ab[0][2]);
      const sc = Math.hypot(PL[0], PL[1], PL[2]) || 1, R = ((Math.hypot(c[0] - o[0], c[1] - o[1], c[2] - o[2]) + diag) * 1.5 + 10) / f / sc;
      const agree = e.args[1] !== '.F.', z0 = agree ? -R : 0, z1 = agree ? 0 : R;
      const save = tbuf; tbuf = [];
      const bx = (Q, x0, x1, y0, y1, za, zb) => {
        const v = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? zb : za];
        const F = [[0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0], [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1], [0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0], [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0], [1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1]];
        for (const q of F) { const a = v(q[0], q[1], q[2]), b = v(q[3], q[4], q[5]), cc = v(q[6], q[7], q[8]), d = v(q[9], q[10], q[11]); tri(Q, a, b, cc); tri(Q, a, cc, d); }
      };
      bx(PL, -R, R, -R, R, z0, z1);
      let H = tbuf; tbuf = [];
      if (e.type === 'IFCPOLYGONALBOUNDEDHALFSPACE') {
        // begrensd: alleen binnen de rand (een prisma langs de z van Position)
        const PP = mul(M, axisMatrix(m, ref(e.args[2]))), L = curve(ref(e.args[3])).slice();
        if (L.length > 2) { const a0 = L[0], a1 = L[L.length - 1]; if (Math.abs(a0[0] - a1[0]) + Math.abs(a0[1] - a1[1]) < 1e-9) L.pop(); }
        if (L.length >= 3) {
          let s = 0; for (let k = 0, j = L.length - 1; k < L.length; j = k++) s += (L[j][0] - L[k][0]) * (L[j][1] + L[k][1]);
          if (s < 0) L.reverse();
          const up = q => [q[0], q[1], R], dn = q => [q[0], q[1], -R];
          for (const t of triangulate([L])) { const ccw = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) > 0; const [x, y, z] = ccw ? t : [t[0], t[2], t[1]]; tri(PP, dn(x), dn(z), dn(y)); tri(PP, up(x), up(y), up(z)); }
          for (let k = 0; k < L.length; k++) { const a = L[k], b = L[(k + 1) % L.length]; tri(PP, dn(a), dn(b), up(b)); tri(PP, dn(a), up(b), up(a)); }
          const prism = tbuf; tbuf = [];
          H = csg(H, prism, 'int');
        }
      }
      tbuf = save;
      return H;
    }
    function flush() {
      let n = buf.length / 6; if (!n) return;
      const st = n > cap ? Math.ceil(n / cap) : 1, keep = Math.ceil(n / st);
      if ((m.nseg + keep) * 6 > m.segs.length) { const g = new Float64Array(Math.max(m.segs.length * 2, (m.nseg + keep) * 6, 6000)); g.set(m.segs.subarray(0, m.nseg * 6)); m.segs = g; }
      for (let k = 0; k < n; k += st) { const o = m.nseg * 6; for (let j = 0; j < 6; j++) m.segs[o + j] = buf[k * 6 + j]; m.nseg++; }
      buf = [];
    }
    return {
      get progress() { return N ? i / N : 1; },
      get products() { return products; },
      step(ms) {
        const t0 = Date.now();
        while (i < N) {
          const id = ids[i++];
          try {
            const e = entity(m, id);
            if (e && e.args.length >= 7 && !SKIP.has(e.type)) {
              const pl = ref(e.args[5]), rp = ref(e.args[6]);
              if (rp && typeIs(m, rp, 'IFCPRODUCTDEFINITIONSHAPE')) {
                const W = typeIs(m, pl, 'IFCLOCALPLACEMENT') ? placementMatrix(m, pl, 0) : IDENT;
                const pds = entity(m, rp), reps = pds ? refs(pds.args[2]).map(r => entity(m, r)).filter(Boolean) : [];
                let body = reps.filter(r => /^'(Body|Facetation|Tessellation)'$/i.test(r.args[1]));
                if (!body.length) body = reps.filter(r => !NOBODY.test(r.args[1]));
                if (MESH) {
                  curProd = id;
                  const ops = L.voidsOf.get(id);
                  noInst = !!(ops && ops.length);
                  if (!HIDE.has(e.type)) for (const r of body) for (const it of refs(r.args[3])) item(it, W, 0);
                  if (noInst && tbuf.length) {
                    // sparingen uit het object snijden
                    let host = tbuf; tbuf = [];
                    for (const oid of ops) {
                      const oe = entity(m, oid); if (!oe || oe.args.length < 7) continue;
                      const opl = ref(oe.args[5]), orp = entity(m, ref(oe.args[6])); if (!orp) continue;
                      const OW = typeIs(m, opl, 'IFCLOCALPLACEMENT') ? placementMatrix(m, opl, 0) : IDENT;
                      const oreps = refs(orp.args[2]).map(r => entity(m, r)).filter(Boolean);
                      let ob = oreps.filter(r => /^'(Body|Facetation|Tessellation)'$/i.test(r.args[1])); if (!ob.length) ob = oreps.filter(r => !NOBODY.test(r.args[1]));
                      for (const r of ob) for (const it of refs(r.args[3])) item(it, OW, 1);
                      const cut = tbuf; tbuf = [];
                      if (cut.length) host = csg(host, cut, 'sub');
                    }
                    tbuf = host;
                  }
                  noInst = false;
                  // kleur: van de vorm zelf, anders van het materiaal van het object of van zijn type
                  let col = 0;
                  for (const r of body) { for (const it of refs(r.args[3])) { col = itemColour(m, L, it, 0); if (col) break; } if (col) break; }
                  if (!col) col = materialColour(m, L, L.matOf.get(id), 0) || materialColour(m, L, L.matOf.get(L.typeOf.get(id)), 0);
                  if (col) m.meshCol.set(id, col);
                  m.mesh.set(id, packMesh(tbuf, m.meshOrigin)); tbuf = [];
                  if (m.mesh.get(id).length) products++;
                  continue;
                }
                for (const r of body) for (const it of refs(r.args[3])) item(it, W, 0);
                // omhullende van dit object (in mm, in het stelsel van het model), voor de uitsnede met de 3D-box
                const B = m.prodBB, o = B.length;
                if (buf.length) {
                  B.push(Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity);
                  for (let k = 0; k < buf.length; k += 3) for (let a = 0; a < 3; a++) { const v = buf[k + a]; if (v < B[o + a]) B[o + a] = v; if (v > B[o + 3 + a]) B[o + 3 + a] = v; }
                } else B.push(W[9] * f, W[10] * f, W[11] * f, W[9] * f, W[10] * f, W[11] * f);
                m.prodIds.push(id); m.prodType.push(e.type); m.prodPl.push(pl);
                const s0 = m.nseg;
                if (HIDE.has(e.type)) buf = [];
                else { if (buf.length) products++; flush(); }
                m.prodSeg.push(s0, m.nseg - s0);
              }
            }
          } catch (err) { buf = []; tbuf = []; if (MESH && !m.mesh.has(id)) m.mesh.set(id, new Float32Array(0)); }
          if (Date.now() - t0 > ms) break;
        }
        if (MESH) { if (i >= N) m.memo = null; return i >= N; }
        if (i >= N && !m.geomDone) { m.geomDone = true; m.memo = null; if (m.nseg) bounds(m); }
        return i >= N;
      }
    };
  }

  /* Randen van één element voor snappen in 3D: uit de driehoeken (stride 6: positie + normaal) de buitenranden en de
     knikken (hoek > ~8°) halen; diagonalen binnen een plat vlak vallen weg. Uitvoer: lijnstukken t.o.v. O (mm). */
  function featureEdges(g, O) {
    const n = g ? g.length / 18 : 0, E = new Map(), q = v => Math.round(v * 2);
    if (!n || n > 200000) return { O, seg: new Float32Array(0) };
    const key = (a, b) => { const ka = q(g[a]) + ',' + q(g[a + 1]) + ',' + q(g[a + 2]), kb = q(g[b]) + ',' + q(g[b + 1]) + ',' + q(g[b + 2]); return ka === kb ? null : ka < kb ? ka + '|' + kb : kb + '|' + ka; };
    for (let t = 0; t < n; t++) {
      const o = t * 18, nx = g[o + 3], ny = g[o + 4], nz = g[o + 5];
      for (const [a, b] of [[o, o + 6], [o + 6, o + 12], [o + 12, o]]) {
        const k = key(a, b); if (!k) continue;
        const e = E.get(k);
        if (!e) E.set(k, { a, b, nx, ny, nz, c: 1, f: false });
        else { e.c++; if (e.nx * nx + e.ny * ny + e.nz * nz < 0.99) e.f = true; }
      }
    }
    const out = [];
    for (const e of E.values()) if (e.c === 1 || e.f) out.push(g[e.a], g[e.a + 1], g[e.a + 2], g[e.b], g[e.b + 1], g[e.b + 2]);
    return { O, seg: new Float32Array(out) };
  }
  function packMesh(t, O) {
    const n = t.length / 9, out = new Float32Array(n * 18);
    for (let k = 0; k < n; k++) {
      const o = k * 9, ax = t[o], ay = t[o + 1], az = t[o + 2], bx = t[o + 3] - ax, by = t[o + 4] - ay, bz = t[o + 5] - az, cx = t[o + 6] - ax, cy = t[o + 7] - ay, cz = t[o + 8] - az;
      let nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let j = 0; j < 3; j++) { const q = k * 18 + j * 6; out[q] = t[o + j * 3] - O[0]; out[q + 1] = t[o + j * 3 + 1] - O[1]; out[q + 2] = t[o + j * 3 + 2] - O[2]; out[q + 3] = nx; out[q + 4] = ny; out[q + 5] = nz; }
    }
    return out;
  }

  function num(v) {
    if (Math.abs(v) < 1e-12) v = 0;
    const s = String(+v.toPrecision(15));
    if (s.includes('e')) {
      let [a, b] = s.split('e');
      if (!a.includes('.')) a += '.';
      return a + 'E' + b.replace('+', '');
    }
    return s.includes('.') ? s : s + '.';
  }
  const isIdent = T => !T || T.every((v, i) => Math.abs(v - IDENT[i]) < 1e-12);

  /* Elke wortelplaatsing (zonder bovenliggende plaatsing) krijgt een nieuwe as-plaatsing T × oud. */
  /* Verplaatste losse elementen (m.elMove: productnummer -> verschuiving in bestandseenheden, in het stelsel van het bestand):
     hun eigen plaatsing krijgt een nieuwe as-plaatsing met een verschoven oorsprong. Alles wat eraan hangt (sparingen, aansluitpunten) gaat mee. */
  function moveReps(m) {
    const out = new Map();
    if (!m.elMove || !m.elMove.size) return out;
    if (!m.memo) m.memo = new Map();
    for (const [pid, d] of m.elMove) {
      const e = entity(m, pid); if (!e || e.args.length < 6) continue;
      const pl = ref(e.args[5]), pe = entity(m, pl); if (!pe || pe.type !== 'IFCLOCALPLACEMENT' || out.has(pl)) continue;
      const parent = ref(pe.args[0]), P = parent ? placementMatrix(m, parent, 0) : IDENT, rel = axisMatrix(m, ref(pe.args[1])).slice();
      // verschuiving terugrekenen naar het stelsel van de bovenliggende plaatsing
      const ax = k => { const l = Math.hypot(P[k], P[k + 1], P[k + 2]) || 1; return (P[k] * d[0] + P[k + 1] * d[1] + P[k + 2] * d[2]) / (l * l); };
      rel[9] += ax(0); rel[10] += ax(3); rel[11] += ax(6);
      out.set(pl, { parent, rel });
    }
    return out;
  }
  const moveCount = m => m.elMove ? m.elMove.size : 0;
  function placementReps(m, T) {
    const reps = []; let next = m.maxId + 1;
    const mv = moveReps(m), ident = isIdent(T);
    const axisText = (n, M) => `#${n}=IFCCARTESIANPOINT((${num(M[9])},${num(M[10])},${num(M[11])}));\n` +
        `#${n + 1}=IFCDIRECTION((${num(M[6])},${num(M[7])},${num(M[8])}));\n` +
        `#${n + 2}=IFCDIRECTION((${num(M[0])},${num(M[1])},${num(M[2])}));\n` +
        `#${n + 3}=IFCAXIS2PLACEMENT3D(#${n},#${n + 1},#${n + 2});`;
    // eerst een vast blok van 4 nummers per verplaatst element, daarna 4 per wortelplaatsing
    const mvBase = next; next += 4 * moveCount(m);
    let k = 0;
    for (const [pl, x] of mv) {
      const n = mvBase + 4 * k++;
      if (!x.parent && !ident) continue;   // wortel én model verplaatst: hieronder in één keer
      reps.push({ start: m.starts[pl], end: m.ends[pl], text: `#${pl}=IFCLOCALPLACEMENT(${x.parent ? '#' + x.parent : '$'},#${n + 3});\n` + axisText(n, x.rel) });
    }
    if (ident) { if (m.coding) next = codingAdd(m, reps, next); return { reps, maxId: next - 1 }; }
    for (const id of m.roots) {
      const e = entity(m, id);
      if (!e) continue;
      const own = mv.get(id), M = mul(T, own ? own.rel : axisMatrix(m, ref(e.args[1])));
      const n = next; next += 4;
      reps.push({ start: m.starts[id], end: m.ends[id], text:
        `#${id}=IFCLOCALPLACEMENT($,#${n + 3});\n` +
        `#${n}=IFCCARTESIANPOINT((${num(M[9])},${num(M[10])},${num(M[11])}));\n` +
        `#${n + 1}=IFCDIRECTION((${num(M[6])},${num(M[7])},${num(M[8])}));\n` +
        `#${n + 2}=IFCDIRECTION((${num(M[0])},${num(M[1])},${num(M[2])}));\n` +
        `#${n + 3}=IFCAXIS2PLACEMENT3D(#${n},#${n + 1},#${n + 2});` });
    }
    for (const r of mapConvReps(m, T)) reps.push(r);
    if (m.coding) next = codingAdd(m, reps, next);
    return { reps, maxId: next - 1 };
  }
  /* Ligging van een model volgens het bestand zelf: plaatsing van site en gebouw, ware noord, lengte-/breedtegraad
     en georeferentie (IfcMapConversion of Revits ePSet_MapConversion). Alle maten in mm, hoeken in graden. */
  function georef(m) {
    const b = m.bytes, f = m.f, out = { schema: m.schema || '', site: null, building: null, trueNorth: null, lat: null, lon: null, elev: null, map: null, crs: '' };
    let site = 0, bld = 0, ctx = 0, mc = 0;
    const want = ['IFCSITE(', 'IFCBUILDING(', 'IFCGEOMETRICREPRESENTATIONCONTEXT(', 'IFCMAPCONVERSION('];
    for (let id = 1; id <= m.maxId && !(site && bld && ctx && mc); id++) {
      if (!m.starts[id]) continue;
      let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32) q++;
      if (b[q] !== 73) continue;
      if (!site && is(b, q, want[0])) site = id; else if (!bld && is(b, q, want[1])) bld = id;
      else if (!ctx && is(b, q, want[2])) { const c = entity(m, id); if (c && /'Model'/i.test(c.args[1] || '') || (c && c.args[5] && c.args[5] !== '$')) ctx = id; }
      else if (!mc && is(b, q, want[3])) mc = id;
    }
    const plc = id => { const e = entity(m, id); if (!e) return null; const tmp = !m.memo; if (tmp) m.memo = new Map(); const W = placementMatrix(m, ref(e.args[5]), 0); if (tmp) m.memo = null; return { name: unq(e.args[2]), p: [W[9] * f, W[10] * f, W[11] * f], rot: Math.atan2(W[1], W[0]) * 180 / Math.PI }; };
    if (site) {
      out.site = plc(site);
      const e = entity(m, site), dms = a => { if (!a || a[0] !== '(') return null; const v = a.slice(1, -1).split(',').map(Number); if (!v.length || v.some(x => !isFinite(x))) return null; return v[0] + (v[1] || 0) / 60 + (v[2] || 0) / 3600 + (v[3] || 0) / 3.6e9; };
      if (e) { out.lat = dms(e.args[9]); out.lon = dms(e.args[10]); const h = parseFloat(e.args[11]); out.elev = isFinite(h) ? h * f : null; }
    }
    if (bld) out.building = plc(bld);
    // nulpuntobjecten (bijv. Revit-familie 'HM_Nulpunt'): plaats en richting van hun invoegpunt
    out.markers = [];
    const MK = /nulpunt|nul-punt|0-punt|\bnulp\b|project ?base ?point|survey ?point|basispunt|meetpunt/i;
    const tmp = !m.memo; if (tmp) m.memo = new Map();
    for (const pid of m.prodIds || []) {
      if (out.markers.length >= 20) break;
      const e = entity(m, pid); if (!e) continue;
      const nm = unq(e.args[2]); if (!MK.test(nm) && !MK.test(unq(e.args[4]))) continue;
      const W = placementMatrix(m, ref(e.args[5]), 0);
      out.markers.push({ id: pid, name: nm, p: [W[9] * f, W[10] * f, W[11] * f], rot: Math.atan2(W[1], W[0]) * 180 / Math.PI });
    }
    if (tmp) m.memo = null;
    if (ctx) { const c = entity(m, ctx), d = c && ref(c.args[5]); if (d) { const v = coords(m, d); if (v[0] || v[1]) out.trueNorth = Math.atan2(v[0], v[1]) * 180 / Math.PI; } }
    // georeferentie
    let G = null;
    if (mc) {
      const e = entity(m, mc), a = e.args, n = v => { const x = parseFloat(v); return isFinite(x) ? x : null; };
      let unitMm = 1000; const crs = entity(m, ref(a[1])), u = crs && crs.args.length > 6 ? entity(m, ref(crs.args[6])) : null;
      if (crs) out.crs = unq(crs.args[0]);
      if (u && u.type === 'IFCSIUNIT') unitMm = { MILLI: 1, CENTI: 10, DECI: 100, KILO: 1e6 }[(u.args[2] || '').replace(/\./g, '')] || 1000;
      const sc = n(a[7]) != null ? n(a[7]) : f / unitMm;
      G = { E: n(a[2]) || 0, N: n(a[3]) || 0, H: n(a[4]) || 0, xa: n(a[5]), xo: n(a[6]), unitMm, s: sc * unitMm / f, src: 'IfcMapConversion' };
    } else {
      const R = relIndex(m);
      for (const id of [m.projectId, site]) {
        if (G || !id) continue;
        for (const ps of R.props.get(id) || []) {
          const e = entity(m, ps); if (!e || e.type !== 'IFCPROPERTYSET') continue;
          const nm = unq(e.args[2]); if (!/mapconversion|projectedcrs/i.test(nm)) continue;
          const P = {}; for (const pid of refs(e.args[4])) { const p = entity(m, pid); if (p && p.type === 'IFCPROPERTYSINGLEVALUE') { const v = /\(([^)]*)\)/.exec(p.args[2] || ''); P[unq(p.args[0]).toLowerCase()] = v ? v[1].replace(/^'|'$/g, '') : ''; } }
          if (/projectedcrs/i.test(nm)) { out.crs = P.name || out.crs; continue; }
          const E = parseFloat(P.eastings), N = parseFloat(P.northings);
          if (!isFinite(E) || !isFinite(N)) continue;
          const unitMm = Math.abs(E) > 1e6 || Math.abs(N) > 1e6 ? 1 : 1000, sc = parseFloat(P.scale);
          G = { E, N, H: parseFloat(P.orthogonalheight) || 0, xa: parseFloat(P.xaxisabscissa), xo: parseFloat(P.xaxisordinate), unitMm, s: isFinite(sc) ? sc * unitMm / f : 1, src: nm };
        }
      }
    }
    if (G) {
      let xa = isFinite(G.xa) ? G.xa : null, xo = isFinite(G.xo) ? G.xo : null; if (xa == null && xo == null) { xa = 1; xo = 0; }
      out.map = { E: G.E * G.unitMm, N: G.N * G.unitMm, H: G.H * G.unitMm, rot: Math.atan2(xo || 0, xa || 0) * 180 / Math.PI, s: G.s, src: G.src };
    }
    return out;
  }
  /* Georeferentie (IfcMapConversion, IFC4): schuift het model, dan schuift de koppeling naar de kaart (bijv. RD) mee,
     zodat elk punt in RD op dezelfde plek blijft. T zet oude bestandscoördinaten om in nieuwe (draaiing om Z + verschuiving). */
  function mapConvIds(m) {
    if (m.mapConv) return m.mapConv;
    const out = [], b = m.bytes;
    for (let id = 1; id <= m.maxId; id++) {
      if (!m.starts[id]) continue;
      let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32) q++;
      if (b[q] === 73 && b[q + 3] === 77 && is(b, q, 'IFCMAPCONVERSION(')) out.push(id);
    }
    return (m.mapConv = out);
  }
  function mapConvReps(m, T) {
    const out = [];
    if (!T || isIdent(T)) return out;
    for (const id of mapConvIds(m)) {
      const e = entity(m, id); if (!e || e.args.length < 5) continue;
      const a = e.args, f = v => { const x = parseFloat(v); return isFinite(x) ? x : null; };
      const E0 = f(a[2]) || 0, N0 = f(a[3]) || 0, H0 = f(a[4]) || 0;
      let xa = f(a[5]), xo = f(a[6]); if (xa == null && xo == null) { xa = 1; xo = 0; } xa = xa || 0; xo = xo || 0;
      const L = Math.hypot(xa, xo) || 1, ct = xa / L, st = xo / L;
      // schaal bestandseenheid → kaarteenheid: uit Scale, anders uit de MapUnit van het doelstelsel (meestal meter)
      let sc = a.length > 7 ? f(a[7]) : null;
      if (sc == null) {
        let unitMm = 1000; const crs = entity(m, ref(a[1])), u = crs && crs.args.length > 6 ? entity(m, ref(crs.args[6])) : null;
        if (u && u.type === 'IFCSIUNIT') { const pre = (u.args[2] || '').replace(/\./g, ''); unitMm = { MILLI: 1, CENTI: 10, DECI: 100, KILO: 1e6 }[pre] || 1000; }
        else if (u && u.type === 'IFCCONVERSIONBASEDUNIT') unitMm = /FOOT/i.test(u.args[2] || '') ? 304.8 : 1000;
        sc = m.f / unitMm;
      }
      // oud punt p = Rᵀ(p' − t); kaart = E0 + sc·Rθ·p  ⇒ nieuwe hoek θ − α en nieuwe E0, N0, H0
      const c = T[0], s = T[1], tx = T[9], ty = T[10], tz = T[11];
      const bx = c * tx + s * ty, by = -s * tx + c * ty;   // Rᵀt
      const E1 = E0 - sc * (ct * bx - st * by), N1 = N0 - sc * (st * bx + ct * by), H1 = H0 - sc * tz;
      const nc = ct * c + st * s, ns = st * c - ct * s;   // cos/sin(θ − α)
      const na = a.slice();
      na[2] = num(E1); na[3] = num(N1); na[4] = num(H1); na[5] = num(nc); na[6] = num(ns);
      if (na.length < 8) { while (na.length < 7) na.push('$'); }
      out.push({ start: m.starts[id], end: m.ends[id], text: `#${id}=IFCMAPCONVERSION(${na.join(',')});` });
    }
    return out;
  }
  function pieces(m, reps, from, to) {
    reps.sort((a, b) => a.start - b.start);
    const out = []; let cur = from;
    for (const r of reps) {
      if (r.start < cur || r.end > to) continue;
      if (r.start > cur) out.push(m.bytes.subarray(cur, r.start));
      if (r.text) out.push(enc.encode(r.text));
      cur = r.end;
    }
    if (to > cur) out.push(m.bytes.subarray(cur, to));
    return out;
  }
  const tail = m => m.truncated ? enc.encode('\nENDSEC;\nEND-ISO-10303-21;\n') : m.bytes.subarray(m.dataEnd);

  function exportSingle(m, T, salt) {
    const { reps } = placementReps(m, T);
    if (!salt) return [...pieces(m, reps, 0, m.dataEnd), tail(m)];
    return [m.bytes.subarray(0, m.dataStart), ...pieces(m, reps, m.dataStart, m.dataEnd).map(pc => renumber(pc, id => id, salt)), tail(m)];
  }

  /* Alle #-verwijzingen buiten tekstwaarden hernummeren. */
  /* Nieuwe GlobalId voor een kopie: vast afgeleid van de oude id en het kenmerk van de kopie. */
  const G64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
  const isG = c => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 36;
  function newGuid(src, at, salt, out, o) {
    let h1 = (0x811c9dc5 ^ salt) >>> 0, h2 = (0x9e3779b9 + salt) >>> 0;
    for (let k = 0; k < 22; k++) { h1 = Math.imul(h1 ^ src[at + k], 16777619) >>> 0; h2 = Math.imul(h2 + src[at + k] + k, 2246822519) >>> 0; h2 ^= h2 >>> 13; }
    for (let k = 0; k < 22; k++) {
      h1 = Math.imul(h1 ^ (h2 >>> 7) ^ src[at + k], 2654435761) >>> 0; h1 ^= h1 >>> 15; h2 = Math.imul(h2 ^ h1, 3266489917) >>> 0; h2 ^= h2 >>> 16;
      out[o + k] = G64.charCodeAt(k === 0 ? h2 & 3 : (h1 ^ h2) & 63);
    }
  }
  function renumber(src, map, salt) {
    const n = src.length;
    let out = new Uint8Array(Math.ceil(n * 1.2) + 64), o = 0, inStr = false, stmt = true;
    for (let i = 0; i < n; i++) {
      const c = src[i];
      if (o + 48 > out.length) { const b = new Uint8Array(out.length * 2); b.set(out.subarray(0, o)); out = b; }
      if (salt && !inStr) {
        if (c === 59) stmt = true;
        else if (c === 40 && stmt) {
          stmt = false;
          if (src[i + 1] === 39 && src[i + 24] === 39 && src[i + 25] === 44 && src[i + 2] >= 48 && src[i + 2] <= 51) {
            let ok = true; for (let k = 3; k < 24; k++) if (!isG(src[i + k])) { ok = false; break; }
            if (ok) { out[o++] = 40; out[o++] = 39; newGuid(src, i + 2, salt, out, o); o += 22; out[o++] = 39; i += 24; continue; }
          }
        }
      }
      if (c === 39) { inStr = !inStr; out[o++] = c; }
      else if (c === 35 && !inStr && src[i + 1] >= 48 && src[i + 1] <= 57) {
        let id = 0, j = i + 1, d;
        while ((d = src[j]) >= 48 && d <= 57) { id = id * 10 + (d - 48); j++; }
        const s = String(map(id));
        out[o++] = 35;
        for (let k = 0; k < s.length; k++) out[o++] = s.charCodeAt(k);
        i = j - 1;
      } else out[o++] = c;
    }
    return out.subarray(0, o);
  }

  const MARK = '/* IFCPOS1 ';
  const asc = s => s.replace(/\*\//g, '*\\u002f').replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const marker = o => enc.encode('\n' + MARK + asc(JSON.stringify(o)) + ' */\n');
  const lat = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
  const text = (m, id) => (id && m.starts[id]) ? dec.decode(m.bytes.subarray(m.starts[id], m.ends[id])) : '';
  function concat(parts) {
    const out = new Uint8Array(parts.reduce((a, q) => a + q.length, 0)); let o = 0;
    for (const q of parts) { out.set(q, o); o += q.length; }
    return out;
  }
  /* Een eerder met deze app samengevoegd bestand weer opdelen in de oorspronkelijke modellen. */
  function split(bytes) {
    const n = bytes.length, pat = enc.encode(MARK), marks = [];
    for (let i = bytes.indexOf(47); i >= 0 && i + pat.length < n; i = bytes.indexOf(47, i + 1)) {   // native zoeken naar '/', snel ook bij GB-bestanden
      if (bytes[i + 1] !== 42) continue;
      let k = 2; while (k < pat.length && bytes[i + k] === pat[k]) k++;
      if (k < pat.length) continue;
      let j = i + pat.length; while (j < n - 1 && !(bytes[j] === 42 && bytes[j + 1] === 47)) j++;
      try { marks.push({ start: i, end: j + 2, meta: JSON.parse(dec.decode(bytes.subarray(i + pat.length, j))) }); } catch (e) { return null; }
      i = j + 1;
    }
    if (marks.length < 2 || !marks[0].meta.base) return null;
    const ds = findData(bytes); if (ds < 0) return null;
    let de = -1;
    for (let i = n - 7; i > marks[marks.length - 1].end - 1; i--) if (is(bytes, i, 'ENDSEC;')) { de = i; break; }
    if (de < 0) return null;
    const out = [];
    let baseBytes = concat([bytes.subarray(0, marks[0].start), enc.encode('\n'), bytes.subarray(de)]);
    if (marks[0].meta.projLine) {
      const sc = scan(baseBytes), pj = sc.projectId;
      if (pj) baseBytes = concat([baseBytes.subarray(0, sc.starts[pj]), lat(marks[0].meta.projLine), baseBytes.subarray(sc.ends[pj])]);
    }
    out.push({ bytes: baseBytes, name: marks[0].meta.name || 'klantmodel.ifc' });
    for (let k = 1; k < marks.length; k++) {
      const mt = marks[k].meta, block = bytes.subarray(marks[k].end, k + 1 < marks.length ? marks[k + 1].start : de);
      const map = id => (mt.proj && id === mt.baseProj) ? mt.proj : (id > mt.offset ? id - mt.offset : id);
      out.push({ name: mt.name || ('onderdeel ' + k + '.ifc'),
        bytes: concat([bytes.subarray(0, ds), lat('\n' + (mt.projLine || '') + '\n'), renumber(block, map), enc.encode('\nENDSEC;\nEND-ISO-10303-21;\n')]) });
    }
    return out;
  }

  /* Uitsnede: een nieuw bestand zonder de opgegeven objecten. Relaties worden opgeschoond en alles
     waar daarna niets meer naar verwijst (vormen, eigenschappen, typen) vervalt, zodat het bestand echt kleiner wordt. */
  function filter(m, dropIds) {
    const R = new Set(dropIds), N = m.maxId + 1, b = m.bytes, mark = new Uint8Array(N);
    const tpos = id => { const e = m.ends[id]; let q = m.starts[id]; while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32 || b[q] === 10 || b[q] === 13 || b[q] === 9) q++; return q; };
    const rels = [], inverse = [], layers = [], always = [];
    for (let id = 1; id < N; id++) {
      if (!m.starts[id]) continue;
      const q = tpos(id);
      if (is(b, q, 'IFCREL')) rels.push(id);
      else if (is(b, q, 'IFCSTYLEDITEM(') || is(b, q, 'IFCMAPCONVERSION(')) inverse.push([id, 0]);
      else if (is(b, q, 'IFCMATERIALDEFINITIONREPRESENTATION(') || is(b, q, 'IFCSHAPEASPECT(')) inverse.push([id, 1]);
      else if (is(b, q, 'IFCPRESENTATIONLAYER')) layers.push(id);
      else if (is(b, q, 'IFCMATERIALPROPERTIES(') || is(b, q, 'IFCEXTENDEDMATERIALPROPERTIES(')) always.push(id);
    }
    // een sparing verdwijnt samen met het object waar hij in zit
    for (const id of rels) if (typeIs(m, id, 'IFCRELVOIDSELEMENT')) { const e = entity(m, id); if (e && R.has(ref(e.args[4]))) R.add(ref(e.args[5])); }
    // objecten zonder eigen vorm die aan een weggelaten object vastzitten (zoals aansluitpunten van leidingen) gaan mee:
    // hun plaatsing hangt dan (via PlacementRelTo) onder de plaatsing van dat object
    const plDrop = new Set();
    for (const id of R) { const e = entity(m, id); if (e && e.args.length > 5) { const pl = ref(e.args[5]); if (pl) plDrop.add(pl); } }
    // een plaatsing die ook door een bouwlaag/ruimte of een meegaand object wordt gebruikt, is gedeeld (bijv. een raster of
    // proxy die rechtstreeks de plaatsing van de bouwlaag gebruikt): daaronder valt niets automatisch weg
    if (plDrop.size) for (const id of m.rootedIds) {
      if (R.has(id)) continue;
      const e = entity(m, id); if (!e || e.args.length <= 5) continue;
      const pl = ref(e.args[5]); if (pl) plDrop.delete(pl);
    }
    if (plDrop.size) {
      const memo = new Map(), SPATIAL = /^IFC(SITE|BUILDING|BUILDINGSTOREY|SPACE|PROJECT)$/;
      const under = start => {
        const chain = []; let pl = start, res = false;
        for (let k = 0; pl && k < 16; k++) {
          if (memo.has(pl)) { res = memo.get(pl); break; }
          if (plDrop.has(pl) && pl !== start) { res = true; break; }
          chain.push(pl);
          const e = entity(m, pl); pl = e && e.type === 'IFCLOCALPLACEMENT' ? ref(e.args[0]) : 0;
        }
        for (const c of chain) memo.set(c, res);
        return res;
      };
      for (const id of m.rootedIds) {
        if (R.has(id)) continue;
        const e = entity(m, id); if (!e || e.args.length <= 5 || SPATIAL.test(e.type)) continue;
        if (e.args.length > 6 && ref(e.args[6])) continue;   // heeft een eigen vorm: blijft
        const pl = ref(e.args[5]); if (pl && typeIs(m, pl, 'IFCLOCALPLACEMENT') && under(pl)) R.add(id);
      }
    }
    // een type (met zijn eigen vormen) of een systeem/groep gaat alleen mee als minstens één van zijn objecten meegaat
    const users = new Map();
    for (const id of rels) {
      let k = -1, objs = 4;
      if (typeIs(m, id, 'IFCRELDEFINESBYTYPE')) k = 5; else if (typeIs(m, id, 'IFCRELASSIGNSTOGROUP')) k = 6; else continue;
      const e = entity(m, id); if (!e) continue;
      const host = ref(e.args[k]); if (!host) continue;
      const live = refs(e.args[objs]).some(x => !R.has(x));
      users.set(host, (users.get(host) || false) || live);
    }
    for (const [host, live] of users) if (!live) R.add(host);
    for (const id of R) if (id < N) mark[id] = 2;
    const rewrite = new Map(), roots = always.slice();
    for (const id of rels) {
      const e = entity(m, id); if (!e) continue;
      let drop = false, changed = false;
      for (let k = 4; k < e.args.length && !drop; k++) {
        const a = e.args[k];
        if (a.charCodeAt(0) === 35) { if (R.has(ref(a))) drop = true; }
        else if (a.charCodeAt(0) === 40) {
          const ids = refs(a); if (!ids.length) continue;
          const kept = ids.filter(x => !R.has(x));
          if (!kept.length) drop = true;
          else if (kept.length < ids.length) { e.args[k] = '(' + kept.map(x => '#' + x).join(',') + ')'; changed = true; }
        }
      }
      if (drop) mark[id] = 2;
      else { roots.push(id); if (changed) rewrite.set(id, `#${id}=${e.type}(${e.args.join(',')});`); }
    }
    if (m.projectId) roots.push(m.projectId);
    for (const id of m.gridIds) roots.push(id);
    for (const id of m.rootedIds) if (!R.has(id)) { const e = entity(m, id); if (e && e.args.length > 5 && typeIs(m, ref(e.args[5]), 'IFCLOCALPLACEMENT')) roots.push(id); }
    const stack = [];
    const walk = start => {
      stack.push(start);
      while (stack.length) {
        const id = stack.pop();
        if (id >= N || mark[id] || !m.starts[id]) continue;
        mark[id] = 1;
        for (const r of frefs(m, id)) if (r < N && !mark[r]) stack.push(r);
      }
    };
    for (const id of roots) walk(id);
    // losse aanhangsels (kleur, laag, kaartprojectie) blijven alleen als hun onderwerp blijft
    for (const [id, last] of inverse) { if (mark[id]) continue; const r = frefs(m, id); const anchor = last ? r[r.length - 1] : r[0]; if (anchor && mark[anchor] === 1) walk(id); }
    for (const id of layers) {
      const e = entity(m, id); if (!e || mark[id]) continue;
      const ids = refs(e.args[2]), kept = ids.filter(x => mark[x] === 1);
      if (!kept.length) continue;
      mark[id] = 1;
      for (let k = 3; k < e.args.length; k++) for (const r of refs(e.args[k])) walk(r);
      if (kept.length < ids.length) { e.args[2] = '(' + kept.map(x => '#' + x).join(',') + ')'; rewrite.set(id, `#${id}=${e.type}(${e.args.join(',')});`); }
    }
    const head = b.subarray(0, m.dataStart), end = enc.encode('ENDSEC;\nEND-ISO-10303-21;\n'), rw = new Map();
    let size = head.length + 1 + end.length, kept = 0;
    for (let id = 1; id < N; id++) if (mark[id] === 1) {
      kept++;
      if (rewrite.has(id)) { const t = lat(rewrite.get(id)); rw.set(id, t); size += t.length + 1; } else size += m.ends[id] - m.starts[id] + 1;
    }
    const out = new Uint8Array(size); let o = 0;
    out.set(head, o); o += head.length; out[o++] = 10;
    for (let id = 1; id < N; id++) if (mark[id] === 1) {
      const t = rw.get(id) || b.subarray(m.starts[id], m.ends[id]);
      out.set(t, o); o += t.length; out[o++] = 10;
    }
    out.set(end, o);
    return { bytes: out, kept, total: m.count };
  }

  /* Tekst uit een IFC-string: aanhalingstekens weg en \X2\…\X0\, \X\hh en \S\ omzetten. */
  function unq(a) {
    if (!a || a[0] !== "'") return '';
    let s = a.slice(1, -1).replace(/''/g, "'");
    s = s.replace(/\\X2\\([0-9A-Fa-f]+)\\X0\\/g, (_, h) => { let o = ''; for (let i = 0; i + 4 <= h.length; i += 4) o += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return o; });
    s = s.replace(/\\X\\([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    s = s.replace(/\\S\\(.)/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128));
    return s.trim();
  }
  /* Classificatiecodes per object (direct, of via het type van het object). Per object een lijst sleutels
     'systeem\u0001code\u0001naam'. */
  function classes(m) {
    const N = m.maxId + 1, b = m.bytes, rels = [], typeRels = [];
    for (let id = 1; id < N; id++) {
      if (!m.starts[id]) continue;
      let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32 || b[q] === 10 || b[q] === 13 || b[q] === 9) q++;
      if (b[q] !== 73 || b[q + 3] !== 82) continue;   // snel: alleen IFCREL…
      if (is(b, q, 'IFCRELASSOCIATESCLASSIFICATION(')) rels.push(id);
      else if (is(b, q, 'IFCRELDEFINESBYTYPE(')) typeRels.push(id);
    }
    const info = new Map();
    const refInfo = rid => {
      if (info.has(rid)) return info.get(rid);
      const e = entity(m, rid); let r = null;
      if (e && e.type === 'IFCCLASSIFICATIONREFERENCE') {
        let sys = '', src = ref(e.args[3]);
        for (let k = 0; k < 6 && src; k++) { const se = entity(m, src); if (!se) break; if (se.type === 'IFCCLASSIFICATION') { sys = unq(se.args[3]); break; } if (se.type === 'IFCCLASSIFICATIONREFERENCE') { src = ref(se.args[3]); continue; } break; }
        const code = unq(e.args[1]), name = unq(e.args[2]);
        if (code || name) r = sys + '\u0001' + code + '\u0001' + name;
      }
      info.set(rid, r); return r;
    };
    const direct = new Map();
    for (const id of rels) {
      const e = entity(m, id); if (!e) continue;
      const k = refInfo(ref(e.args[5])); if (!k) continue;
      for (const o of refs(e.args[4])) { let l = direct.get(o); if (!l) direct.set(o, l = []); if (!l.includes(k)) l.push(k); }
    }
    const typeOf = new Map();
    for (const id of typeRels) { const e = entity(m, id); if (!e) continue; const t = ref(e.args[5]); for (const o of refs(e.args[4])) typeOf.set(o, t); }
    m.prodClass = m.prodIds.map(id => (direct.get(id) || direct.get(typeOf.get(id)) || []).slice());
    // NL-SfB die niet als NL-SfB-classificatie is meegegeven, maar wel af te leiden is:
    //  - uit 'Uniformat' (Revit Assembly Code; vaak NL-SfB 4-cijferig of NEN 2699 6-cijferig): de eerste 4 cijfers
    //  - uit de typenaam of naam (bijv. 'NLRS_22_WA_beton', '23_PBT_FL_breedplaat'): 2 cijfers (hoofdgroep)
    // Deze komen erbij als 'NL-SfB (afgeleid uit …)', zodat boom, filter en staat ze kunnen gebruiken; de toets meldt ze apart.
    const isSfb = k => /sfb/i.test(k.split('\u0001')[0]) && !/afgeleid/i.test(k);
    const UNI = /uniformat|2699|assembly/i, NM = /(?:^|[_:])([1-9]\d)(?=[_.\s-]|$)/;
    const tName = new Map();
    m.prodIds.forEach((id, i) => {
      const L = m.prodClass[i];
      for (const k of L) {
        const [sys, code] = k.split('\u0001'); if (isSfb(k) || /afgeleid/i.test(sys)) continue;
        const dg = String(code || '').replace(/[^\d]/g, '');
        if (UNI.test(sys) && dg.length >= 2 && dg[0] !== '0') { L.push(`NL-SfB (afgeleid uit ${sys || 'classificatie'})\u0001${dg.length >= 4 ? dg.slice(0, 2) + '.' + dg.slice(2, 4) : dg.slice(0, 2)}\u0001`); break; }
      }
      const t = typeOf.get(id); let tn = tName.get(t);
      if (t && tn === undefined) { const te = entity(m, t); tn = te ? unq(te.args[2]) : ''; tName.set(t, tn); }
      const e = entity(m, id), nm = e ? unq(e.args[2]) : '';
      for (const [src, txt] of [['typenaam', tn], ['naam', nm]]) { const r = txt && NM.exec(String(txt).split(':').slice(0, 2).join(':')); if (r) { L.push(`NL-SfB (afgeleid uit ${src})\u0001${r[1]}\u0001`); break; } }
    });
    return m.prodClass;
  }

  /* --- Gegevens van één element: attributen, bouwlaag, type, eigenschappen en hoeveelheden --- */
  function relIndex(m) {
    if (m.rel) return m.rel;
    const N = m.maxId + 1, b = m.bytes, props = new Map(), typeOf = new Map(), inStruct = new Map(), groups = new Map(), covers = new Map();
    const push = (map, k, v) => { let l = map.get(k); if (!l) map.set(k, l = []); l.push(v); };
    for (let id = 1; id < N; id++) {
      if (!m.starts[id]) continue;
      let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32 || b[q] === 10 || b[q] === 13 || b[q] === 9) q++;
      if (b[q] !== 73 || b[q + 3] !== 82) continue;
      if (is(b, q, 'IFCRELDEFINESBYPROPERTIES(')) { const r = entity(m, id); if (r) for (const o of refs(r.args[4])) for (const ps of refs(r.args[5])) push(props, o, ps); }
      else if (is(b, q, 'IFCRELDEFINESBYTYPE(')) { const r = entity(m, id); if (r) for (const o of refs(r.args[4])) typeOf.set(o, ref(r.args[5])); }
      else if (is(b, q, 'IFCRELCONTAINEDINSPATIALSTRUCTURE(')) { const r = entity(m, id); if (r) for (const o of refs(r.args[4])) inStruct.set(o, ref(r.args[5])); }
      else if (is(b, q, 'IFCRELAGGREGATES(')) { const r = entity(m, id); if (r) for (const o of refs(r.args[5])) if (!inStruct.has(o)) inStruct.set(o, -ref(r.args[4])); }
      else if (is(b, q, 'IFCRELASSIGNSTOGROUP(')) { const r = entity(m, id); if (r) { const g = ref(r.args[6]); for (const o of refs(r.args[4])) push(groups, o, g); } }
      else if (is(b, q, 'IFCRELCOVERSBLDGELEMENTS(')) { const r = entity(m, id); if (r) { const h = ref(r.args[4]); for (const c of refs(r.args[5])) covers.set(c, h); } }
    }
    return (m.rel = { props, typeOf, inStruct, groups, covers });
  }
  const UNIT_BASE = { METRE: 'm', SQUARE_METRE: 'm²', CUBIC_METRE: 'm³', GRAM: 'g', SECOND: 's', DEGREE_CELSIUS: '°C', KELVIN: 'K', NEWTON: 'N', PASCAL: 'Pa', WATT: 'W' };
  const UNIT_PRE = { MILLI: 'm', CENTI: 'c', DECI: 'd', KILO: 'k', MEGA: 'M', MICRO: 'µ' };
  function units(m) {
    if (m.units) return m.units;
    const out = {}, pr = entity(m, m.projectId), ua = pr && entity(m, ref(pr.args[8]));
    if (ua) for (const id of refs(ua.args[0])) {
      const u = entity(m, id); if (!u) continue;
      const kind = (u.args[1] || '').replace(/\./g, '');
      if (u.type === 'IFCSIUNIT') {
        const base = UNIT_BASE[(u.args[3] || '').replace(/\./g, '')]; if (!base) continue;
        const pre = UNIT_PRE[(u.args[2] || '').replace(/\./g, '')] || '';
        out[kind] = /^m[²³]$/.test(base) ? pre + 'm' + base.slice(1) : pre + base;
      } else if (u.type === 'IFCCONVERSIONBASEDUNIT') out[kind] = unq(u.args[2]).toLowerCase();
    }
    return (m.units = out);
  }
  const MEASURE_UNIT = { LENGTHMEASURE: 'LENGTHUNIT', POSITIVELENGTHMEASURE: 'LENGTHUNIT', NONNEGATIVELENGTHMEASURE: 'LENGTHUNIT', AREAMEASURE: 'AREAUNIT', VOLUMEMEASURE: 'VOLUMEUNIT', MASSMEASURE: 'MASSUNIT',
    PLANEANGLEMEASURE: 'PLANEANGLEUNIT', POSITIVEPLANEANGLEMEASURE: 'PLANEANGLEUNIT', THERMODYNAMICTEMPERATUREMEASURE: 'THERMODYNAMICTEMPERATUREUNIT' };
  const QUANTITY_UNIT = { IFCQUANTITYLENGTH: 'LENGTHUNIT', IFCQUANTITYAREA: 'AREAUNIT', IFCQUANTITYVOLUME: 'VOLUMEUNIT', IFCQUANTITYWEIGHT: 'MASSUNIT', IFCQUANTITYTIME: 'TIMEUNIT' };
  const fmtNum = x => x.toLocaleString('nl-NL', { maximumFractionDigits: 4 });
  function valText(m, a, unitKind) {
    if (!a || a === '$' || a === '*') return '';
    const mm = /^([A-Z0-9_]+)\s*\(([\s\S]*)\)$/.exec(a);
    let kind = '', v = a.trim();
    if (mm) { kind = mm[1].replace(/^IFC/, ''); v = mm[2].trim(); }
    if (v[0] === "'") return unq(v);
    if (v === '.T.') return 'Ja';
    if (v === '.F.') return 'Nee';
    if (v === '.U.') return 'Onbekend';
    if (/^\.[A-Z0-9_]+\.$/.test(v)) return v.slice(1, -1);
    if (/^[-+]?[0-9.]+(E[-+]?[0-9]+)?$/i.test(v)) {
      const x = parseFloat(v); if (!isFinite(x)) return v;
      const u = units(m)[unitKind || MEASURE_UNIT[kind]];
      return fmtNum(x) + (u ? ' ' + u : '');
    }
    return v;
  }
  function propList(m, ids) {
    const out = [];
    for (const id of ids) {
      const e = entity(m, id); if (!e) continue;
      const name = unq(e.args[0]); let value = '';
      if (e.type === 'IFCPROPERTYSINGLEVALUE') value = valText(m, e.args[2]);
      else if (e.type === 'IFCPROPERTYENUMERATEDVALUE' || e.type === 'IFCPROPERTYLISTVALUE') {
        const a = e.args[2] || ''; value = a.startsWith('(') ? splitArgs(a.slice(1, -1)).map(x => valText(m, x)).filter(Boolean).join(', ') : valText(m, a);
      } else if (e.type === 'IFCPROPERTYBOUNDEDVALUE') {
        const up = valText(m, e.args[2]), lo = valText(m, e.args[3]); value = lo && up ? `${lo} – ${up}` : lo || up;
      } else if (QUANTITY_UNIT[e.type] || e.type === 'IFCQUANTITYCOUNT') value = valText(m, e.args[3], QUANTITY_UNIT[e.type]);
      else if (e.type === 'IFCCOMPLEXPROPERTY') value = `(${refs(e.args[3]).length} onderdelen)`;
      else continue;
      // ruwe getalwaarde (in de eenheid van het model) en de eenheid, voor rapporten
      let num = NaN, unit = '';
      const raw = e.type === 'IFCPROPERTYSINGLEVALUE' ? e.args[2] : QUANTITY_UNIT[e.type] || e.type === 'IFCQUANTITYCOUNT' ? e.args[3] : null;
      if (raw) { const mm = /^(?:[A-Z0-9_]+\s*\()?\s*([-+]?[0-9.]+(?:E[-+]?[0-9]+)?)\s*\)?$/i.exec(raw.trim()); if (mm) { num = parseFloat(mm[1]); const sp = value.lastIndexOf(' '); if (sp > 0 && /\d/.test(value[0] === '-' ? value[1] : value[0])) unit = value.slice(sp + 1); } }
      out.push(isFinite(num) ? { name, value, num, unit } : { name, value });
    }
    return out;
  }
  function psetOf(m, id, fromType) {
    const e = entity(m, id); if (!e) return null;
    if (e.type === 'IFCPROPERTYSET') return { name: unq(e.args[2]), props: propList(m, refs(e.args[4])), fromType };
    if (e.type === 'IFCELEMENTQUANTITY') return { name: unq(e.args[2]), props: propList(m, refs(e.args[5])), fromType, quantities: true };
    return null;
  }
  /* Boomstructuur: per object de bouwlaag (via IfcRelContainedInSpatialStructure, en voor onderdelen via het object waar ze bij horen) en de naam. */
  function tree(m) {
    const R = relIndex(m), storeys = [], sIdx = new Map(), N = m.prodIds.length, st = new Int32Array(N).fill(-1), names = new Array(N);
    const storeyOf = (id, depth) => {
      let x = id;
      for (let k = 0; k < 12 && x; k++) {
        const c = R.inStruct.get(x); if (c === undefined) return 0;
        const p = Math.abs(c);
        if (typeIs(m, p, 'IFCBUILDINGSTOREY')) return p;
        x = p;
      }
      return 0;
    };
    const addStorey = sid => {
      if (sIdx.has(sid)) return sIdx.get(sid);
      const e = entity(m, sid), el = e ? parseFloat(e.args[9]) : NaN;
      const k = storeys.length; storeys.push({ id: sid, name: e ? (unq(e.args[2]) || unq(e.args[7]) || 'Bouwlaag #' + sid) : 'Bouwlaag', elev: isFinite(el) ? el * m.f : null });
      sIdx.set(sid, k); return k;
    };
    for (let i = 0; i < N; i++) {
      const pid = m.prodIds[i], s = storeyOf(pid);
      if (s) st[i] = addStorey(s);
      const e = entity(m, pid); names[i] = e ? (unq(e.args[2]) || '') : '';
    }
    // ook lege bouwlagen tonen
    for (const [o, c] of R.inStruct) if (c < 0 && typeIs(m, o, 'IFCBUILDINGSTOREY')) addStorey(o);
    return { storeys, st, names };
  }
  function info(m, pid) {
    const e = entity(m, pid); if (!e) return null;
    const R = relIndex(m), a = e.args, el = a.length >= 8;
    const out = { id: pid, type: e.type, guid: unq(a[0]), name: unq(a[2]), description: unq(a[3]), objectType: unq(a[4]), tag: el ? unq(a[7]) : '', psets: [] };
    let sid = R.inStruct.get(pid), via = null;
    for (let k = 0; k < 8 && sid < 0; k++) { via = via || -sid; sid = R.inStruct.get(-sid); }   // onderdeel van een samenstelling
    const se = sid > 0 && entity(m, sid);
    if (se) out.storey = { type: se.type, name: unq(se.args[2]) };
    if (via) { const ve = entity(m, via); if (ve) out.partOf = { type: ve.type, name: unq(ve.args[2]) }; }
    for (const ps of R.props.get(pid) || []) { const s = psetOf(m, ps, false); if (s) out.psets.push(s); }
    const tid = R.typeOf.get(pid), te = tid && entity(m, tid);
    const SD = systems(m), pi = m.prodIds.indexOf(pid), sk = pi >= 0 ? SD.of[pi] : -1;
    if (sk >= 0) out.system = SD.sys[sk];
    if (te) { out.typeObject = { type: te.type, name: unq(te.args[2]) }; for (const ps of refs(te.args[5])) { const s = psetOf(m, ps, true); if (s) out.psets.push(s); } }
    return out;
  }

  /* Alle objecten met dezelfde waarde voor een eigenschap (pset + naam), van het object zelf of van zijn type.
     Geeft de productnummers terug. Eigenschappensets die door veel objecten gedeeld worden, worden maar één keer bekeken. */
  function findProp(m, psetName, propName, value, fromType) {
    const R = relIndex(m), memo = new Map(), out = [];
    const hit = ps => {
      if (memo.has(ps)) return memo.get(ps);
      const s = psetOf(m, ps, false); let r = false;
      if (s && s.name === psetName) for (const q of s.props) if (q.name === propName && q.value === value) { r = true; break; }
      memo.set(ps, r); return r;
    };
    const typeHit = new Map();
    const typeMatches = tid => {
      if (typeHit.has(tid)) return typeHit.get(tid);
      const te = entity(m, tid); let r = false;
      if (te) for (const ps of refs(te.args[5])) if (hit(ps)) { r = true; break; }
      typeHit.set(tid, r); return r;
    };
    for (const pid of m.prodIds) {
      let ok = false;
      if (!fromType) { for (const ps of R.props.get(pid) || []) if (hit(ps)) { ok = true; break; } }
      else { const t = R.typeOf.get(pid); ok = !!t && typeMatches(t); }
      if (ok) out.push(pid);
    }
    return out;
  }
  /* Rapport: welke eigenschappen (set + naam) komen voor, bij hoeveel objecten (van het object zelf of van zijn type),
     en hoe vaak als getal. Eenmalig per model; sets die gedeeld worden, worden één keer gelezen. */
  function propCatalog(m) {
    if (m.propCat) return m.propCat;
    const R = relIndex(m), cat = new Map(), psK = new Map(), tK = new Map(), pK = new Map();
    const NUMV = /^(?:[A-Z0-9_]+\s*\()?\s*[-+]?[0-9.]+(?:E[-+]?[0-9]+)?\s*\)?$/i;
    const prop = id => {   // [naam, getal?]; eigenschappen worden in Revit vaak gedeeld door sets
      let r = pK.get(id); if (r !== undefined) return r;
      const e = entity(m, id); r = null;
      if (e) { const q = QUANTITY_UNIT[e.type] || e.type === 'IFCQUANTITYCOUNT', raw = e.type === 'IFCPROPERTYSINGLEVALUE' ? e.args[2] : q ? e.args[3] : null;
        if (q || /^IFCPROPERTY(SINGLE|ENUMERATED|LIST|BOUNDED)VALUE$|^IFCCOMPLEXPROPERTY$/.test(e.type)) r = [unq(e.args[0]), !!(raw && NUMV.test(raw.trim()))]; }
      pK.set(id, r); return r;
    };
    const keysOf = ps => {
      if (psK.has(ps)) return psK.get(ps);
      const e = entity(m, ps); let r = [];
      if (e && (e.type === 'IFCPROPERTYSET' || e.type === 'IFCELEMENTQUANTITY')) { const nm = unq(e.args[2]), qs = e.type === 'IFCELEMENTQUANTITY'; for (const id of refs(e.args[qs ? 5 : 4])) { const p = prop(id); if (p) r.push([nm + '\u0001' + p[0], qs, p[1]]); } }
      psK.set(ps, r); return r;
    };
    const add = (L, i, own) => { for (const [k, q, num] of L) { let c = cat.get(k); if (!c) cat.set(k, c = { n: 0, num: 0, q, typ: 0, last: -1 }); if (c.last !== i) { c.last = i; c.n++; if (num) c.num++; if (!own) c.typ++; } } };
    for (let i = 0; i < m.prodIds.length; i++) {
      const pid = m.prodIds[i];
      for (const ps of R.props.get(pid) || []) add(keysOf(ps), i, true);
      const tid = R.typeOf.get(pid);
      if (tid) { let L = tK.get(tid); if (!L) { const te = entity(m, tid); L = []; if (te) for (const ps of refs(te.args[5])) L.push(...keysOf(ps)); tK.set(tid, L); } add(L, i, false); }
    }
    return (m.propCat = [...cat].map(([k, c]) => { const [pset, prop] = k.split('\u0001'); return { pset, prop, n: c.n, num: c.num, q: c.q, typ: c.typ }; }));
  }
  /* Rapport: waarden per object voor de gevraagde sleutels ('set\u0001naam', of '@guid', '@name', '@desc', '@objtype', '@tag', '@typename').
     Een eigenschap van het object zelf gaat voor die van zijn type. Geeft tekst, getal (NaN als geen getal) en eenheid per sleutel. */
  function propValues(m, pids, keys) {
    const R = relIndex(m), K = keys.length, T = new Array(pids.length * K).fill(''), N = new Float64Array(pids.length * K).fill(NaN), U = new Array(K).fill('');
    const want = new Map(), basic = [];
    keys.forEach((k, j) => { if (k[0] === '@') basic.push([k, j]); else { const [ps, pr] = k.split('\u0001'); let w = want.get(ps); if (!w) want.set(ps, w = new Map()); let l = w.get(pr); if (!l) w.set(pr, l = []); l.push(j); } });
    const memo = new Map(), tmemo = new Map(), vmemo = new Map();
    const look = ps => {
      if (memo.has(ps)) return memo.get(ps);
      const e = entity(m, ps); let r = null;
      if (e && (e.type === 'IFCPROPERTYSET' || e.type === 'IFCELEMENTQUANTITY')) {
        const w = want.get(unq(e.args[2]));
        if (w) { r = []; for (const id of refs(e.args[e.type === 'IFCELEMENTQUANTITY' ? 5 : 4])) {
          let v = vmemo.get(id);
          if (v === undefined) { const pe = entity(m, id), l = pe && w.get(unq(pe.args[0])); v = l ? propList(m, [id])[0] || null : null; vmemo.set(id, v); }
          const l = v && w.get(v.name); if (l) for (const j of l) r.push([j, v.value, v.num === undefined ? NaN : v.num, v.unit || '']); } }
      }
      memo.set(ps, r); return r;
    };
    pids.forEach((pid, x) => {
      const o = x * K, put = r => { if (r) for (const [j, t, n, u] of r) { T[o + j] = t; N[o + j] = n; if (u && !U[j]) U[j] = u; } };
      const tid = R.typeOf.get(pid);
      if (want.size) {
        if (tid) { let tl = tmemo.get(tid); if (!tl) { const te = entity(m, tid); tmemo.set(tid, tl = te ? refs(te.args[5]) : []); } for (const ps of tl) put(look(ps)); }
        for (const ps of R.props.get(pid) || []) put(look(ps));
      }
      if (basic.length) {
        const e = entity(m, pid), a = e ? e.args : [];
        for (const [k, j] of basic) {
          let v = '';
          if (k === '@guid') v = unq(a[0]); else if (k === '@name') v = unq(a[2]); else if (k === '@desc') v = unq(a[3]); else if (k === '@objtype') v = unq(a[4]);
          else if (k === '@tag') v = a.length >= 8 ? unq(a[7]) : '';
          else if (k === '@typename') { const te = tid && entity(m, tid); v = te ? unq(te.args[2]) : ''; }
          else if (k === '@mat') { const L = lookOf(m), mm = m.matMemo || (m.matMemo = new Map()), one = mid => { if (!mid) return ''; let s = mm.get(mid); if (s === undefined) { const o = []; matNames(m, mid, o, 0); mm.set(mid, s = o.join(', ')); } return s; }; v = one(L.matOf.get(pid)) || (tid ? one(L.matOf.get(tid)) : ''); }
          T[o + j] = v || '';
        }
      }
    });
    return { t: T, n: N, u: U };
  }
  /* Toets BIM basis ILS: per element de kenmerken die de toets nodig heeft (bits in flags), plus projectgegevens.
     Wat geometrie nodig heeft (nulpunt, bouwlaaghoogtes, doublures) en de classificatie doet de pagina. */
  const ILS_SKIP = /^IFC(SPACE|OPENINGELEMENT|OPENINGSTANDARDCASE|ANNOTATION|GRID|SITE|BUILDING|BUILDINGSTOREY|VIRTUALELEMENT|ZONE|SPATIALZONE|EXTERNALSPATIALELEMENT|GEOGRAPHICELEMENT)$/;
  const ILS_LB = /^IFC(WALL|SLAB|BEAM|COLUMN|MEMBER|PLATE|FOOTING|PILE)$/;
  const ILS_EXT = /^IFC(WALL|SLAB|BEAM|COLUMN|MEMBER|PLATE|DOOR|WINDOW|ROOF|COVERING|CURTAINWALL|RAILING|RAMP|STAIR|CHIMNEY|SHADINGDEVICE)$/;
  // FireRating alleen waar brandwerendheid gebruikelijk gevraagd wordt (scheidingsconstructies); de rest telt als info
  const ILS_FR = /^IFC(WALL|SLAB|ROOF|DOOR|WINDOW|CURTAINWALL)$/, ILS_FR2 = /^IFC(BEAM|COLUMN|MEMBER|PLATE|COVERING|STAIR|RAMP|CHIMNEY)$/;
  // namen die meetellen (hoofdletters, spaties en leestekens tellen niet)
  // eigenschapsnaam zonder ILS-codenummer ervoor: '4.5 Brandwerendheid' telt als 'Brandwerendheid' (projectsets zoals 'ILS SWINN')
  const ilsBare = s => String(s).replace(/^\s*\d{1,2}\.\d{1,2}[a-z]?[\s_\-.:]+/i, '');
  const ILS_PN = { loadbearing: 0, isloadbearing: 0, dragend: 0, isexternal: 1, external: 1, uitwendig: 1, extern: 1, firerating: 2, brandwerendheid: 2, fireresistance: 2, fireresistancerating: 2, brandwerendheidmin: 2, wbdbo: 2 };
  const ILS_MEP = /^IFC(FLOW|DISTRIBUTION|ENERGYCONVERSION|PIPE|DUCT|CABLE|AIRTERMINAL|VALVE|PUMP|FAN|BOILER|CHILLER|COIL|TANK|SANITARYTERMINAL|LIGHTFIXTURE|LAMP|OUTLET|SWITCHINGDEVICE|PROTECTIVEDEVICE|ELECTRIC|JUNCTIONBOX|UNITARYEQUIPMENT|AIRTOAIRHEATRECOVERY|DAMPER|FILTER|FIRESUPPRESSIONTERMINAL|SPACEHEATER|WASTETERMINAL|STACKTERMINAL|ALARM|SENSOR|ACTUATOR|CONTROLLER|FLOWMETER|FLOWINSTRUMENT|HEATEXCHANGER|HUMIDIFIER|COMPRESSOR|CONDENSER|COOLEDBEAM|COOLINGTOWER|EVAPORAT|MEDICALDEVICE|INTERCEPTOR|COMMUNICATIONSAPPLIANCE|AUDIOVISUALAPPLIANCE|TRANSFORMER|MOTORCONNECTION|SOLARDEVICE|BURNER|ENGINE|TUBEBUNDLE)/;
  const ILS_F = { skip: 1, noName: 2, noType: 4, noMat: 8, proxy: 16, notDef: 32, lbApp: 64, lbMiss: 128, extApp: 256, extMiss: 512, frApp: 1024, frMiss: 2048, mep: 4096, frOther: 8192, frOtherHas: 16384 };
  function ilsData(m) {
    const R = relIndex(m), N = m.prodIds.length, b = m.bytes, flags = new Uint16Array(N);
    const mat = new Set(), spaces = [], zones = [], counts = { site: 0, building: 0, system: 0 }, tags = new Array(N).fill(''), apps = [];
    for (let id = 1; id <= m.maxId; id++) {
      if (!m.starts[id]) continue;
      let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32 || b[q] === 10 || b[q] === 13 || b[q] === 9) q++;
      if (b[q] !== 73) continue;
      if (is(b, q, 'IFCRELASSOCIATESMATERIAL(')) { const r = entity(m, id); if (r) for (const o of refs(r.args[4])) mat.add(o); }
      else if (is(b, q, 'IFCSPACE(')) spaces.push(id);
      else if (is(b, q, 'IFCZONE(')) zones.push(id);
      else if (is(b, q, 'IFCAPPLICATION(')) { const r = entity(m, id); if (r) apps.push([unq(r.args[2]), unq(r.args[1])].filter(Boolean).join(' ')); }
      else if (is(b, q, 'IFCSITE(')) counts.site++;
      else if (is(b, q, 'IFCBUILDING(')) counts.building++;
      else if (is(b, q, 'IFCSYSTEM(') || is(b, q, 'IFCDISTRIBUTIONSYSTEM(') || is(b, q, 'IFCDISTRIBUTIONCIRCUIT(') || is(b, q, 'IFCBUILDINGSYSTEM(')) counts.system++;
    }
    // LoadBearing / IsExternal / FireRating: per eigenschappenset eenmalig
    const psMemo = new Map(), tMemo = new Map(), pn = s => ilsBare(s).toLowerCase().replace(/[^a-z0-9]/g, '');
    const psVals = ps => {
      let r = psMemo.get(ps); if (r !== undefined) return r;
      r = 0; const e = entity(m, ps);
      if (e && e.type === 'IFCPROPERTYSET') for (const id of refs(e.args[4])) {
        const p = entity(m, id); if (!p) continue;
        const k = ILS_PN[pn(unq(p.args[0]))]; if (k === undefined) continue;
        let v = '';
        if (p.type === 'IFCPROPERTYSINGLEVALUE') v = valText(m, p.args[2]);
        else if (p.type === 'IFCPROPERTYENUMERATEDVALUE' || p.type === 'IFCPROPERTYLISTVALUE') v = (p.args[2] || '').replace(/[()$\s]/g, '').replace(/^\.U\.$/, '');
        if (v && v !== 'Onbekend') r |= 1 << k;
      }
      psMemo.set(ps, r); return r;
    };
    const typeVals = tid => { let r = tMemo.get(tid); if (r !== undefined) return r; r = 0; const te = entity(m, tid); if (te) for (const ps of refs(te.args[5])) r |= psVals(ps); tMemo.set(tid, r); return r; };
    for (let i = 0; i < N; i++) {
      const t = (m.prodType[i] || '').replace(/(STANDARDCASE|ELEMENTEDCASE)$/, '');
      if (ILS_SKIP.test(t)) { flags[i] = ILS_F.skip; continue; }
      const pid = m.prodIds[i], e = entity(m, pid), a = e ? e.args : [], tid = R.typeOf.get(pid);
      let f = 0;
      if (!unq(a[2])) f |= ILS_F.noName;
      if (a.length >= 8) tags[i] = unq(a[7]);
      if (!tid && !unq(a[4])) f |= ILS_F.noType;
      if (!mat.has(pid) && !(tid && mat.has(tid))) f |= ILS_F.noMat;
      if (t === 'IFCBUILDINGELEMENTPROXY') f |= ILS_F.proxy;
      const last = (a[a.length - 1] || '').trim(); if (last === '.NOTDEFINED.' || (last === '.USERDEFINED.' && !unq(a[4]))) f |= ILS_F.notDef;
      if (ILS_MEP.test(t)) f |= ILS_F.mep;
      const lb = ILS_LB.test(t), ex = ILS_EXT.test(t), fr = ILS_FR.test(t), fr2 = ILS_FR2.test(t);
      if (lb || ex || fr || fr2) {
        let v = tid ? typeVals(tid) : 0; for (const ps of R.props.get(pid) || []) v |= psVals(ps);
        if (lb) { f |= ILS_F.lbApp; if (!(v & 1)) f |= ILS_F.lbMiss; }
        if (ex) { f |= ILS_F.extApp; if (!(v & 2)) f |= ILS_F.extMiss; }
        if (fr) { f |= ILS_F.frApp; if (!(v & 4)) f |= ILS_F.frMiss; }
        if (fr2) { f |= ILS_F.frOther; if (v & 4) f |= ILS_F.frOtherHas; }
      }
      flags[i] = f;
    }
    const inZone = new Set();
    for (const [o, gl] of R.groups) if (gl.some(g => zones.includes(g))) inZone.add(o);
    const sp = spaces.map(id => { const e = entity(m, id), a = e ? e.args : []; return { id, name: unq(a[2]), long: unq(a[7]), zone: inZone.has(id) }; });
    const pr = entity(m, m.projectId), TR = tree(m), tmp = !m.memo; if (tmp) m.memo = new Map();
    const storeys = TR.storeys.map(st => { const e = entity(m, st.id); let z = st.elev; if (e) { const W = placementMatrix(m, ref(e.args[5]), 0); z = W[11] * m.f; } return { name: st.name, elev: st.elev, z }; });
    if (tmp) m.memo = null;
    // Revit-export? (FILE_NAME in de kop of IfcApplication)
    let head = ''; for (let k = 0; k < Math.min(b.length, 6000); k++) head += String.fromCharCode(b[k]);
    const app = apps.join(' · '), revit = /revit/i.test(app) || /FILE_NAME\s*\([\s\S]*?revit/i.test(head.slice(0, head.indexOf('ENDSEC') > 0 ? head.indexOf('ENDSEC') : head.length));
    return { flags, F: ILS_F, st: TR.st, names: TR.names, tags, app, revit, storeys, schema: m.schema || '', project: pr ? unq(pr.args[2]) || unq(pr.args[5]) : '', spaces: sp, zones: zones.length, counts };
  }
  /* Toets-export: elk afwijkend object krijgt de kleur van zijn (eerste) toetsregel, een eigenschappenset 'Toets ILS' met alle regels
     waaraan het niet voldoet, en per toetsregel een IfcGroup (zo kun je in een viewer per regel filteren).
     cols: [[productId, [regelnummers]]], rules: [{ label, st: 'fail'|'warn', rgb: [r, g, b] (0–1) }]. */
  /* Systeemcodering meenemen in de export: elementen met een afgeleid of handmatig systeem worden aan dat IfcSystem
     gekoppeld (IfcRelAssignsToGroup), uit hun oude systeem gehaald (bij handmatig wijzigen) en krijgen een eigenschappenset
     'Edited by B-IM' met wat er is aangepast. list: [{ pid, sys (entity-id of 0), was (entity-id of 0), how, name, type, wasName }] */
  function setCoding(m, list) {
    if (!list || !list.length) { m.coding = null; return 0; }
    m.coding = { list, n: 0 };
    m.coding.n = codingBuild(m, 0).n;
    return m.coding.n;
  }
  function codingAdd(m, reps, next) { const c = codingBuild(m, next); reps.push(...c.reps); return next + c.n; }
  function codingBuild(m, start) {
    const L = m.coding.list, b = m.bytes, N = m.maxId + 1, reps = [], add = []; let id = start;
    const S = t => "'" + String(t).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/[^\x20-\x7e]/g, c => '\\X2\\' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '\\X0\\') + "'";
    const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
    let seed = 0x2545F491 ^ L.length; const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };   // vast per export, zelfde aantal regels
    const G = () => { let g = B64[Math.floor(rnd() * 4)]; for (let k = 1; k < 22; k++) g += B64[Math.floor(rnd() * 64)]; return "'" + g + "'"; };
    if (m.codingOH === undefined) { m.codingOH = 0; m.codingRels = []; for (let k = 1; k < N; k++) { if (!m.starts[k]) continue; let q = m.starts[k]; const e = m.ends[k]; while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32 || b[q] === 10 || b[q] === 13 || b[q] === 9) q++; if (!m.codingOH && is(b, q, 'IFCOWNERHISTORY(')) m.codingOH = k; else if (is(b, q, 'IFCRELASSIGNSTOGROUP(')) m.codingRels.push(k); } }
    const OH = m.codingOH ? '#' + m.codingOH : '$';
    // 1. uit het oude systeem halen (alleen bij handmatig naar een ander systeem of naar geen systeem)
    const out = new Map(); for (const x of L) if (x.was && x.was !== x.sys) { let s2 = out.get(x.was); if (!s2) out.set(x.was, s2 = new Set()); s2.add(x.pid); }
    if (out.size) for (const rid of m.codingRels) {
      const r = entity(m, rid); if (!r) continue; const g = ref(r.args[6]), rm = out.get(g); if (!rm) continue;
      const mem = refs(r.args[4]); if (!mem.some(o => rm.has(o))) continue;
      const keep = mem.filter(o => !rm.has(o)); r.args[4] = '(' + keep.map(o => '#' + o).join(',') + ')';
      if (keep.length) reps.push({ start: m.starts[rid], end: m.ends[rid], text: `#${rid}=IFCRELASSIGNSTOGROUP(${r.args.join(',')});` });
      else reps.push({ start: m.starts[rid], end: m.ends[rid], text: '' });
    }
    // 2. aan het nieuwe systeem koppelen
    const into = new Map(); for (const x of L) if (x.sys && x.sys !== x.was) { let l = into.get(x.sys); if (!l) into.set(x.sys, l = []); l.push('#' + x.pid); }
    for (const [g, mem] of into) for (let a = 0; a < mem.length; a += 5000) add.push(`#${id++}=IFCRELASSIGNSTOGROUP(${G()},${OH},${S('Edited by B-IM')},$,(${mem.slice(a, a + 5000).join(',')}),$,#${g});`);
    // 3. eigenschappenset 'Edited by B-IM' per element, gedeeld per soort wijziging
    const sets = new Map();
    for (const x of L) { const k = [x.how, x.name, x.type, x.wasName].join('\u0001'); let l = sets.get(k); if (!l) sets.set(k, l = { x, pids: [] }); l.pids.push('#' + x.pid); }
    const prop = (nm, v) => { const p = id++; add.push(`#${p}=IFCPROPERTYSINGLEVALUE(${S(nm)},$,IFCLABEL(${S(v)}),$);`); return '#' + p; };
    for (const { x, pids } of sets.values()) {
      const ps = [prop('Edited by B-IM', x.how === 'handmatig' ? 'Systeem handmatig aangepast' : 'Systeem afgeleid van het element eronder (isolatie)'), prop('Aangepaste parameters', 'System Name; System Type'),
        prop('System Name', x.name || '(geen)'), prop('System Type', x.type || ''), prop('Oorspronkelijk systeem', x.wasName || '(geen)')];
      const pset = id++; add.push(`#${pset}=IFCPROPERTYSET(${G()},${OH},${S('Edited by B-IM')},$,(${ps.join(',')}));`);
      for (let a = 0; a < pids.length; a += 5000) add.push(`#${id++}=IFCRELDEFINESBYPROPERTIES(${G()},${OH},$,$,(${pids.slice(a, a + 5000).join(',')}),#${pset});`);
    }
    if (add.length) reps.push({ start: m.dataEnd, end: m.dataEnd, text: '\n' + add.join('\n') + '\n' });
    return { reps, n: id - start };
  }
  function colourExport(m, cols, rules) {
    const ifc4 = /IFC4/i.test(m.schema || ''), N = m.maxId + 1, b = m.bytes, item = new Map(), reps = [];
    const S = t => "'" + String(t).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/[^\x20-\x7e]/g, c => '\\X2\\' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '\\X0\\') + "'";
    const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
    const G = () => { let g = B64[Math.floor(Math.random() * 4)]; for (let k = 1; k < 22; k++) g += B64[Math.floor(Math.random() * 64)]; return "'" + g + "'"; };
    const seen = new Set();
    const addItems = (rep, k, depth) => {   // IfcShapeRepresentation → items (en via IfcMappedItem de bron)
      if (depth > 6 || seen.has(rep + ':' + k)) return; seen.add(rep + ':' + k);
      const r = entity(m, rep); if (!r) return;
      for (const it of refs(r.args[3])) {
        if (!item.has(it)) item.set(it, k);
        const ie = entity(m, it);
        if (ie && ie.type === 'IFCMAPPEDITEM') { const map = entity(m, ref(ie.args[0])); if (map) addItems(ref(map.args[1]), k, depth + 1); }
      }
    };
    for (const [pid, ks] of cols) {
      const e = entity(m, pid); if (!e || !ks.length) continue;
      const pds = entity(m, ref(e.args[6])); if (!pds) continue;
      for (const rep of refs(pds.args[2])) addItems(rep, ks[0], 0);
    }
    let id = m.maxId + 10, oh = 0; const add = [], style = [];
    for (let k = 1; k < N && !oh; k++) {
      if (!m.starts[k]) continue;
      let q = m.starts[k]; const e = m.ends[k]; while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32 || b[q] === 10 || b[q] === 13 || b[q] === 9) q++;
      if (is(b, q, 'IFCOWNERHISTORY(')) oh = k;
    }
    const OH = oh ? '#' + oh : '$';
    rules.forEach((r, k) => {
      const c = id++, sh = id++, ss = id++, [cr, cg, cb] = r.rgb;
      add.push(`#${c}=IFCCOLOURRGB($,${cr.toFixed(3)},${cg.toFixed(3)},${cb.toFixed(3)});`, `#${sh}=IFCSURFACESTYLESHADING(#${c}${ifc4 ? ',0.' : ''});`, `#${ss}=IFCSURFACESTYLE(${S('Toets: ' + r.label)},.BOTH.,(#${sh}));`);
      if (ifc4) style[k] = ss; else { const pa = id++; add.push(`#${pa}=IFCPRESENTATIONSTYLEASSIGNMENT((#${ss}));`); style[k] = pa; }
    });
    const styled = new Set();
    for (let k = 1; k < N; k++) {
      if (!m.starts[k]) continue;
      let q = m.starts[k]; const e = m.ends[k]; while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32 || b[q] === 10 || b[q] === 13 || b[q] === 9) q++;
      if (!is(b, q, 'IFCSTYLEDITEM(')) continue;
      const se = entity(m, k); const it = se && ref(se.args[0]); if (!it || !item.has(it)) continue;
      styled.add(it); reps.push({ start: m.starts[k], end: m.ends[k], text: `#${k}=IFCSTYLEDITEM(#${it},(#${style[item.get(it)]}),${se.args[2] || '$'});` });
    }
    for (const [it, k] of item) if (!styled.has(it)) add.push(`#${id++}=IFCSTYLEDITEM(#${it},(#${style[k]}),$);`);
    // eigenschappenset 'Toets ILS' per object
    const TXT = t => `IFCTEXT(${S(t)})`, LBL = t => `IFCLABEL(${S(t)})`;
    const prop = (nm, v) => { const p = id++; add.push(`#${p}=IFCPROPERTYSINGLEVALUE(${S(nm)},$,${v},$);`); return p; };
    for (const [pid, ks, why] of cols) {
      if (!ks.length) continue;
      const fail = ks.some(k => rules[k].st === 'fail');
      const p1 = prop('Uitkomst', LBL(fail ? 'Voldoet niet' : 'Aandacht')), p2 = prop('Kleur volgens', LBL(rules[ks[0]].label)), p3 = prop('Toetsregels', TXT(ks.map(k => rules[k].label).join('; '))), p4 = prop('Aantal regels', `IFCINTEGER(${ks.length})`);
      const p5 = why ? prop('Reden', TXT(why)) : 0;   // per element: waarom (ontbreekt / verkeerd ingevuld, met waarde)
      const ps = id++; add.push(`#${ps}=IFCPROPERTYSET(${G()},${OH},'Toets ILS',$,(#${p1},#${p2},#${p3},#${p4}${p5 ? ',#' + p5 : ''}));`);
      add.push(`#${id++}=IFCRELDEFINESBYPROPERTIES(${G()},${OH},$,$,(#${pid}),#${ps});`);
    }
    // een groep per toetsregel
    rules.forEach((r, k) => {
      const mem = cols.filter(([, ks]) => ks.includes(k)).map(([pid]) => '#' + pid); if (!mem.length) return;
      const g = id++; add.push(`#${g}=IFCGROUP(${G()},${OH},${S('Toets ILS – ' + r.label)},${S(r.st === 'fail' ? 'Voldoet niet' : 'Aandacht')},$);`);
      for (let a = 0; a < mem.length; a += 5000) add.push(`#${id++}=IFCRELASSIGNSTOGROUP(${G()},${OH},$,$,(${mem.slice(a, a + 5000).join(',')}),$,#${g});`);
    });
    reps.push({ start: m.dataEnd, end: m.dataEnd, text: '\n' + add.join('\n') + '\n' });
    return [...pieces(m, reps, 0, m.dataEnd), tail(m)];
  }
  /* Toets ILS O&E: heeft een object (of zijn type) een ingevulde eigenschap met een van deze namen (in welke set dan ook)?
     names: per sleutel een lijst namen; hoofdletters, spaties en leestekens tellen niet. Geeft 1/0 per object en sleutel. */
  /* opts.pset: (genormaliseerde) naam of regex van de eigenschappenset waarin de waarde hoort; dan 1 = in die set,
     2 = alleen in een andere set (opts.where krijgt dan per object/sleutel de naam van die set). */
  function propPresence(m, ids, names, opts) {
    const R = relIndex(m), K = names.length, out = new Uint8Array(ids.length * K), norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, ''), pnorm = s => norm(ilsBare(s));
    const PS = opts && opts.pset ? new RegExp(opts.pset) : null, whereIx = PS ? new Uint16Array(ids.length * K) : null, whereL = [''], whereM = new Map();
    const want = new Map(), attr = []; names.forEach((l, k) => { for (const nm of l) { if (nm[0] === '@') { attr.push([k, nm.slice(1)]); continue; } const n = norm(nm); let a = want.get(n); if (!a) want.set(n, a = []); a.push(k); } });
    // attributen van het object zelf: @Name, @Description, @ObjectType, @LongName (IfcSpatialStructureElement), @Tag (IfcElement)
    const AT = { Name: 2, Description: 3, ObjectType: 4 };
    const psMemo = new Map(), tMemo = new Map();
    const ps = id => {
      let r = psMemo.get(id); if (r) return r;
      r = []; const e = entity(m, id);
      const psn = e ? unq(e.args[2] || '') : '', inPS = !PS || PS.test(norm(psn)); let wi = 0;
      if (PS && !inPS) { wi = whereM.get(psn); if (wi === undefined) { wi = whereL.push(psn) - 1; whereM.set(psn, wi); } }
      r.code = inPS ? 1 : 2; r.wi = wi;
      if (e && (e.type === 'IFCPROPERTYSET' || e.type === 'IFCELEMENTQUANTITY')) for (const pid of refs(e.args[e.type === 'IFCPROPERTYSET' ? 4 : 5])) {
        const p = entity(m, pid); if (!p) continue; const ks = want.get(pnorm(unq(p.args[0]))); if (!ks) continue;
        let v = '';
        if (p.type === 'IFCPROPERTYSINGLEVALUE') v = valText(m, p.args[2]); else if (QUANTITY_UNIT[p.type] || p.type === 'IFCQUANTITYCOUNT') v = valText(m, p.args[3]);
        else if (p.type === 'IFCPROPERTYENUMERATEDVALUE' || p.type === 'IFCPROPERTYLISTVALUE') v = (p.args[2] || '').replace(/[()$]/g, '').trim();
        if (v && v !== 'Onbekend') r.push(...ks);
      }
      psMemo.set(id, r); return r;
    };
    ids.forEach((id, x) => {
      const o = x * K, put = (l, c, wi) => { for (const k of l) { const cur = out[o + k]; if (!cur || c < cur) { out[o + k] = c; if (whereIx) whereIx[o + k] = wi || 0; } } };
      const tid = R.typeOf.get(id);
      if (tid) { let tl = tMemo.get(tid); if (!tl) { tl = []; const te = entity(m, tid); if (te) for (const p of refs(te.args[5])) tl.push(ps(p)); tMemo.set(tid, tl); } for (const r of tl) put(r, r.code, r.wi); }
      for (const p of R.props.get(id) || []) { const r = ps(p); put(r, r.code, r.wi); }
      if (attr.length) { const e = entity(m, id), a = e ? e.args : [];
        for (const [k, nm] of attr) { const ix = AT[nm] != null ? AT[nm] : nm === 'LongName' ? (/^IFC(SPACE|BUILDINGSTOREY|BUILDING|SITE|ZONE)$/.test(e && e.type) ? 7 : -1) : nm === 'Tag' ? (a.length >= 8 && !/^IFC(SPACE|BUILDINGSTOREY|BUILDING|SITE)$/.test(e && e.type) ? 7 : -1) : -1;
          if (ix >= 0 && unq(a[ix] || '').trim()) out[o + k] = 1; } }
    });
    if (opts && PS) opts.where = { ix: whereIx, names: whereL };
    return out;
  }
  /* IDS (buildingSMART Information Delivery Specification): toets per specificatie.
     specs: [{ app: [facet], req: [facet], min, max }], facet: { t: 'entity'|'attribute'|'property'|'classification'|'material'|'partOf',
     name, pdt, value, pset, base, system, card: 'required'|'prohibited'|'optional' }; een waarde is een 'matcher':
     { eq } | { en: [] } | { re } | { min, max, minEx, maxEx, len, minLen, maxLen } (null = alleen aanwezig zijn).
     Geeft per specificatie: app (objectnummers die eraan voldoen), fail: per eis de objectnummers die niet voldoen. */
  function idsCheck(m, specs) {
    let lastV = null;   // gevonden waarde bij de laatste toets (voor 'verkeerd ingevuld: …')
    const SD = solData(m), cls = classes(m), N = m.prodIds.length, R = relIndex(m);
    const num = v => { const x = parseFloat(String(v).replace(',', '.')); return /^[-+]?\d*[.,]?\d+(e[-+]?\d+)?$/i.test(String(v).trim()) ? x : NaN; };
    const reC = new Map(), rx = p => { let r = reC.get(p); if (!r) { try { r = new RegExp('^(?:' + p.replace(/\\p\{[^}]*\}/g, '.') + ')$', 'u'); } catch (e) { r = /^$/; } reC.set(p, r); } return r; };
    const eq1 = (a, b) => { if (a == null) return false; a = String(a); b = String(b);
      if (a === b) return true; const x = num(a), y = num(b);
      if (isFinite(x) && isFinite(y)) return Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(y));
      if (/^(true|false)$/i.test(a) && /^(true|false)$/i.test(b)) return a.toLowerCase() === b.toLowerCase();
      return false; };
    const match = (mt, v) => {
      if (!mt) return v != null && v !== '';
      if (v == null) return false;
      if (mt.eq != null) return eq1(v, mt.eq);
      if (mt.en) return mt.en.some(e => eq1(v, e));
      if (mt.re != null && !rx(mt.re).test(String(v))) return false;
      const x = num(v);
      if (mt.min != null && !(x >= mt.min)) return false; if (mt.max != null && !(x <= mt.max)) return false;
      if (mt.minEx != null && !(x > mt.minEx)) return false; if (mt.maxEx != null && !(x < mt.maxEx)) return false;
      const L = String(v).length;
      if (mt.len != null && L !== mt.len) return false; if (mt.minLen != null && L < mt.minLen) return false; if (mt.maxLen != null && L > mt.maxLen) return false;
      return true; };
    const pdtOf = i => { const e = entity(m, m.prodIds[i]); if (!e) return ''; const a = e.args, l = (a[a.length - 1] || '').trim();
      let v = /^\.[A-Z0-9_]+\.$/.test(l) ? l.slice(1, -1) : '';
      if (!v || v === 'NOTDEFINED') { const t = R.typeOf.get(m.prodIds[i]), te = t && entity(m, t); if (te) { const q = (te.args[te.args.length - 1] || '').trim(); if (/^\.[A-Z0-9_]+\.$/.test(q)) v = q.slice(1, -1); if (v === 'USERDEFINED') v = unq(te.args[te.args.length - 2] || '') || v; } }
      if (v === 'USERDEFINED') v = unq(a[4]) || v; return v; };
    const attrOf = (i, n) => { const d = SD[i]; if (!d) return null; const e = entity(m, m.prodIds[i]), a = e ? e.args : [];
      switch (String(n).toLowerCase()) { case 'globalid': return d.guid; case 'name': return d.name || null; case 'description': return d.desc || null; case 'objecttype': return unq(a[4]) || null;
        case 'tag': return d.tag || null; case 'longname': return /^IFC(SPACE|BUILDINGSTOREY|BUILDING|SITE|ZONE)$/.test(e && e.type) ? unq(a[7]) || null : null; case 'predefinedtype': return pdtOf(i) || null; default: return null; } };
    // 'match' | 'mismatch' | 'absent'
    const facet = (f, i) => {
      const d = SD[i]; if (!d) return 'absent';
      if (f.t === 'entity') { if (!match(f.name, d.ifc.toUpperCase()) && !(f.name && f.name.eq && d.ifc.toUpperCase() === String(f.name.eq).toUpperCase())) return 'mismatch'; return !f.pdt || match(f.pdt, pdtOf(i)) || (f.pdt.eq && String(pdtOf(i)).toUpperCase() === String(f.pdt.eq).toUpperCase()) ? 'match' : 'mismatch'; }
      if (f.t === 'attribute') { const v = attrOf(i, f.name && f.name.eq || ''); if (v == null || v === '') return 'absent'; lastV = v; return match(f.value, v) ? 'match' : 'mismatch'; }
      if (f.t === 'property') { let seen = false;
        for (const ps of d.ps) { if (ps.cls || !match(f.pset, ps.name)) continue; for (const [k, v] of ps.props) { if (!match(f.base, k)) continue; if (v == null || v === '') continue; seen = true; if (lastV == null) lastV = v; if (match(f.value, v)) return 'match'; } }
        return seen ? 'mismatch' : 'absent'; }
      if (f.t === 'classification') { const L = (cls[i] || []).filter(k => !/afgeleid/i.test(k)); let seen = false;
        for (const k of L) { const [sys, code, nm] = k.split('\u0001'); if (f.system && !match(f.system, sys)) continue; seen = true; if (lastV == null) lastV = code || nm; if (!f.value || match(f.value, code) || match(f.value, nm)) return 'match'; }
        return seen ? 'mismatch' : 'absent'; }
      if (f.t === 'material') { const L = d.mat ? d.mat.split(', ') : []; if (!L.length) return 'absent'; lastV = d.mat; return !f.value || L.some(x => match(f.value, x)) ? 'match' : 'mismatch'; }
      return 'match';   // partOf e.d.: niet getoetst
    };
    return specs.map(sp => {
      const app = []; for (let i = 0; i < N; i++) if (SD[i] && sp.app.every(f => facet(f, i) === 'match')) app.push(i);
      const why = sp.req.map(() => new Map());
      const fail = sp.req.map((f, j) => app.filter(i => { lastV = null; const r = facet(f, i), bad = f.card === 'prohibited' ? r === 'match' : f.card === 'optional' ? r === 'mismatch' : r !== 'match'; if (bad) why[j].set(i, [r, lastV]); return bad; }));
      return { app, fail, why };
    });
  }
  /* Systemen (IfcSystem en subtypes) per object, via IfcRelAssignsToGroup. Het systeemtype staat bij Revit in ObjectType,
     vaak met een code ervoor (W5501_Gekoeld water); daaruit volgt een NL-SfB-code (55.01). */
  const SYS_T = /^IFC(SYSTEM|DISTRIBUTIONSYSTEM|DISTRIBUTIONCIRCUIT|BUILDINGSYSTEM|BUILTSYSTEM)$/;
  const SYS_CODE = /^\s*[A-Za-z]{0,3}[\s_\-]?(\d{2})(?:[.\s]?(\d{1,2}))?(?!\d)[\s_\-.:]*/;
  function sysCode(s) {
    const r = SYS_CODE.exec(s || ''); if (!r || +r[1] < 10) return null;
    return { code: r[1] + (r[2] ? '.' + r[2].padStart(2, '0') : ''), rest: s.slice(r[0].length).trim() };
  }
  function systems(m) {
    if (m.sysData) return m.sysData;
    const R = relIndex(m), list = [], idx = new Map(), of = new Int32Array(m.prodIds.length).fill(-1);
    const sysIdx = gid => {
      if (idx.has(gid)) return idx.get(gid);
      const e = entity(m, gid); let k = -1;
      if (e && SYS_T.test(e.type)) {
        const name = unq(e.args[2]) || ('Systeem #' + gid), ot = unq(e.args[4] || ''), pt = e.type === 'IFCDISTRIBUTIONSYSTEM' || e.type === 'IFCDISTRIBUTIONCIRCUIT' ? (e.args[6] || '').replace(/\./g, '') : '';
        const type = ot || (pt && pt !== 'NOTDEFINED' && pt !== 'USERDEFINED' ? pt : '') || name;
        const c = sysCode(type) || sysCode(name);
        k = list.push({ id: gid, name, type, code: c ? c.code : '', label: c && c.rest ? c.rest : type }) - 1;
      }
      idx.set(gid, k); return k;
    };
    for (let i = 0; i < m.prodIds.length; i++) {
      const gl = R.groups.get(m.prodIds[i]); if (!gl) continue;
      for (const g of gl) { const k = sysIdx(g); if (k >= 0) { of[i] = k; break; } }
    }
    const der = list.length ? coverSystems(m, of, R.covers) : { n: 0, flag: null };
    const out = { sys: list, of, derived: der.flag, derivedN: der.n, pending: !!der.pending };
    if (!der.pending) m.sysData = out;   // pas vastleggen als de omhullenden er waren (nodig voor de ligging)
    return out;
  }
  /* Isolatie (IfcCovering) zonder systeem krijgt het systeem van het element waar hij omheen zit:
     1. via IfcRelCoversBldgElements als die er is; 2. anders op ligging: het systeemelement (leiding, kanaal, hulpstuk)
     dat het meest binnen de omhullende van de isolatie valt. Geeft { n: aantal, flag: Uint8Array (1 = afgeleid) }. */
  const HOST_T = /FLOWSEGMENT|FLOWFITTING|PIPESEGMENT|PIPEFITTING|DUCTSEGMENT|DUCTFITTING|FLOWCONTROLLER|VALVE|FLOWTERMINAL|ENERGYCONVERSION|FLOWMOVINGDEVICE|FLOWSTORAGE|FLOWTREATMENT|DISTRIBUTIONCHAMBER/;
  function coverSystems(m, of, covers) {
    const n = m.prodIds.length, flag = new Uint8Array(n), T = m.prodType, B = m.prodBB; let cnt = 0, pending = false;
    const todo = [];
    for (let i = 0; i < n; i++) if (of[i] < 0 && /^IFCCOVERING/.test(T[i] || '')) todo.push(i);
    if (!todo.length) return { n: 0, flag: null };
    const ix = new Map(); for (let i = 0; i < n; i++) ix.set(m.prodIds[i], i);
    const rest = [];
    for (const i of todo) {
      const h = covers && covers.get(m.prodIds[i]), j = h != null ? ix.get(h) : undefined;
      if (j !== undefined && of[j] >= 0) { of[i] = of[j]; flag[i] = 1; cnt++; } else rest.push(i);
    }
    if (rest.length) {
      if (!B || B.length < n * 6) pending = true;
      else cnt += coverByBox(B, T, of, flag, rest, n);
    }
    return { n: cnt, flag, pending };
  }
  function coverByBox(B, T, of, flag, rest, n) {
    const C = 1000, cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z, cl = v => Math.floor(v / C);
    for (let j = 0; j < n; j++) {
      if (of[j] < 0 || flag[j] || !HOST_T.test(T[j] || '')) continue;
      const o = j * 6; if (!isFinite(B[o])) continue;
      const x0 = cl(B[o]), x1 = cl(B[o + 3]), y0 = cl(B[o + 1]), y1 = cl(B[o + 4]), z0 = cl(B[o + 2]), z1 = cl(B[o + 5]);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 4000) continue;   // reusachtig element: geen leiding
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const k = key(x, y, z); let l = cells.get(k); if (!l) cells.set(k, l = []); l.push(j); }
    }
    const ext = (o, a) => Math.max(B[o + 3 + a] - B[o + a], 1);
    let cnt = 0;
    for (const i of rest) {
      const o = i * 6; if (!isFinite(B[o])) continue;
      const tol = 5, seen = new Set(); let best = -1, bs = 0, bd = Infinity;
      const x0 = cl(B[o] - tol), x1 = cl(B[o + 3] + tol), y0 = cl(B[o + 1] - tol), y1 = cl(B[o + 4] + tol), z0 = cl(B[o + 2] - tol), z1 = cl(B[o + 5] + tol);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 4000) continue;
      const vi = ext(o, 0) * ext(o, 1) * ext(o, 2);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (const j of cells.get(key(x, y, z)) || []) {
        if (seen.has(j)) continue; seen.add(j);
        const p = j * 6; let ov = 1;
        for (let a = 0; a < 3; a++) { const lo = Math.max(B[o + a] - tol, B[p + a]), hi = Math.min(B[o + 3 + a] + tol, B[p + 3 + a]); const L = hi - lo; if (L < 0) { ov = 0; break; } ov *= Math.max(L, Math.min(1, ext(p, a))); }
        if (!ov) continue;
        const vj = ext(p, 0) * ext(p, 1) * ext(p, 2), sc = ov / vj, d = Math.abs(Math.log(vi / vj));   // aandeel van het element binnen de isolatie; daarna de maat die het best past
        if (sc > bs + 1e-6 || (Math.abs(sc - bs) <= 1e-6 && d < bd)) { best = j; bs = sc; bd = d; }
      }
      if (best >= 0 && bs >= 0.5) { of[i] = of[best]; flag[i] = 1; cnt++; }
    }
    return cnt;
  }

  /* GlobalId per object (in de volgorde van prodIds). */
  function guids(m) {
    const b = m.bytes, out = new Array(m.prodIds.length);
    for (let i = 0; i < m.prodIds.length; i++) {
      const id = m.prodIds[i]; let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 40) q++;   // (
      while (q < e && b[q] !== 39) q++;   // '
      let r = q + 1; while (r < e && b[r] !== 39) r++;
      let s = ''; for (let k = q + 1; k < r; k++) s += String.fromCharCode(b[k]); out[i] = s;
    }
    return out;
  }
  /* Systeemafkorting per object (Revit: 'System Abbreviation', bijv. TL, RL, DWA), anders de letters vóór het nummer
     in de systeemnaam ('TL 6' → TL). Geeft { list: afkortingen, of: Int32Array index per object (-1 = geen) }. */
  const ABBR_P = /^(system abbreviation|systeemafkorting|systeem afkorting|systemabbreviation)$/i;
  function sysAbbr(m) {
    if (m.abbrData) return m.abbrData;
    const b = m.bytes, R = relIndex(m), psVal = new Map(), list = [], idx = new Map(), of = new Int32Array(m.prodIds.length).fill(-1);
    // 1. eigenschappen met die naam, en de sets waarin ze staan
    const propVal = new Map();
    for (let id = 1; id <= m.maxId; id++) {
      if (!m.starts[id]) continue;
      let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32) q++;
      if (b[q] !== 73 || b[q + 3] !== 80) continue;   // IFCP…
      if (is(b, q, 'IFCPROPERTYSINGLEVALUE(')) { const p = entity(m, id); if (p && ABBR_P.test(unq(p.args[0]))) { const v = /\(\s*'([^']*)'/.exec(p.args[2] || ''); if (v && v[1].trim()) propVal.set(id, v[1].trim()); } }
    }
    if (propVal.size) for (let id = 1; id <= m.maxId; id++) {
      if (!m.starts[id]) continue;
      let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32) q++;
      if (b[q] !== 73 || !is(b, q, 'IFCPROPERTYSET(')) continue;
      const ps = entity(m, id); if (!ps) continue;
      for (const pid of refs(ps.args[4])) if (propVal.has(pid)) { psVal.set(id, propVal.get(pid)); break; }
    }
    const L = psVal.size ? look(m) : null, S = systems(m);
    const add = v => { let k = idx.get(v); if (k === undefined) { k = list.push(v) - 1; idx.set(v, k); } return k; };
    for (let i = 0; i < m.prodIds.length; i++) {
      const pid = m.prodIds[i]; let v = null;
      if (psVal.size) {
        for (const ps of R.props.get(pid) || []) if (psVal.has(ps)) { v = psVal.get(ps); break; }
        if (!v) { const t = L.typeOf.get(pid); if (t) { const te = entity(m, t); if (te) for (const ps of refs(te.args[5])) if (psVal.has(ps)) { v = psVal.get(ps); break; } } }
      }
      if (!v && S.of[i] >= 0) { const mm = /^\s*([A-Za-z]{1,5})[\s_\-]*\d/.exec(S.sys[S.of[i]].name); if (mm) v = mm[1]; }
      if (v) of[i] = add(v.toUpperCase());
    }
    // hulpstukken zonder systeem (bochten, koppelingen): afkorting overnemen van wat erop aansluit (poorten)
    const via = new Uint8Array(of.length);
    if (list.length && of.some(k => k < 0)) {
      const idx = new Map(); m.prodIds.forEach((p, i) => idx.set(p, i));
      const portEl = new Map(), pairs = [];
      for (let id = 1; id <= m.maxId; id++) {
        if (!m.starts[id]) continue;
        let q = m.starts[id]; const e = m.ends[id];
        while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32) q++;
        if (b[q] !== 73 || b[q + 3] !== 82) continue;   // IFCR…
        if (is(b, q, 'IFCRELCONNECTSPORTTOELEMENT(')) { const r = entity(m, id); if (r) portEl.set(ref(r.args[4]), ref(r.args[5])); }
        else if (is(b, q, 'IFCRELCONNECTSPORTS(')) { const r = entity(m, id); if (r) pairs.push([ref(r.args[4]), ref(r.args[5])]); }
        else if (is(b, q, 'IFCRELNESTS(')) { const r = entity(m, id); if (r) { const el = ref(r.args[4]); if (idx.has(el)) for (const pt of refs(r.args[5])) portEl.set(pt, el); } }
      }
      const nb = new Map(), link = (x, y) => { let l = nb.get(x); if (!l) nb.set(x, l = []); l.push(y); };
      for (const [pa, pb] of pairs) { const ea = idx.get(portEl.get(pa)), eb = idx.get(portEl.get(pb)); if (ea == null || eb == null || ea === eb) continue; link(ea, eb); link(eb, ea); }
      let front = []; for (let i = 0; i < of.length; i++) if (of[i] >= 0 && nb.has(i)) front.push(i);
      while (front.length) { const nx = []; for (const i of front) for (const j of nb.get(i) || []) if (of[j] < 0) { of[j] = of[i]; via[j] = 1; nx.push(j); } front = nx; }
    }
    return (m.abbrData = { list, of, via, fromProp: psVal.size > 0 });
  }
  /* Kleur per afkorting: gangbare Nederlandse afkortingen gekoppeld aan een regel uit de kleurtabel. */
  const ABBR_COL = { TL: 'M570F', TLL: 'M570F', IL: 'M570F', INB: 'M570F', RL: 'M570R', RTL: 'M570R', AL: 'M570HR', AFL: 'M570HR', AZ: 'M570HR', VL: 'M570A', BL: 'M570A', BUL: 'M570A', UL: 'M570E', UBL: 'M570E', EL: 'M570E', LBK: 'M570',
    DWA: 'M5232', VWA: 'M5232', VW: 'M5232', HWA: 'M521', RWA: 'M521', RIO: 'M5235', GW: 'M5236', VET: 'M523', PERS: 'M5233P',
    DBL: 'M6514', NBL: 'M6515', SPR: 'M530P', SPK: 'M530P', SP: 'M530P', BRL: 'M6515',
    KW: 'M531', DW: 'M531', TW: 'M531', WW: 'M532F', WWC: 'M5327', CIRC: 'M5327', CW: 'M5327',
    CV: 'M561', CVA: 'M561F', CVT: 'M561F', CVR: 'M561R', VVA: 'M561FU', VVT: 'M561FU', VVR: 'M561RU', LTA: 'M561F', LTR: 'M561R',
    GKW: 'M5501', GKA: 'M5501', GKR: 'M5502', KWA: 'M5501', KWR: 'M5502', VKA: 'M5501', VKT: 'M5501', VKR: 'M5502', KA: 'M5501', KR: 'M5502', KT: 'M5501',
    WKO: 'M5337F', BRA: 'M5337F', BRR: 'M5337R', GLY: 'M5505', CND: 'M5627', CO: 'M5627', CLL: 'M5627', CON: 'M5627', GAS: 'M5411', AG: 'M5411', PL: 'M5421', VAC: 'M5422', RGA: 'M5124', RG: 'M5124' };
  function abbrColours(list, str) {
    const T = colTable(str), byCode = new Map(T.map(r => [r.code.toUpperCase(), r]));
    return list.map(a => { const c = ABBR_COL[a.toUpperCase()]; const r = c && byCode.get(c); return r ? { code: r.code, desc: r.desc, rgb: r.rgb, abbr: a } : null; });
  }

  /* Kleurtabel per systeemtype (code | NL-SfB | omschrijving | kleur). Koppelen: eerst op code (W5501 = M5501),
     dan op NL-SfB-nummer, en bij meer regels met hetzelfde nummer op de omschrijving (aanvoer/retour telt zwaar). */
  const SYSCOL = 'M5124|5124|Rookgasleiding|cccc00;M521|5210|Regenwater|ffbf7f;M522|5220|Faecalien|ff7f00;M5224|5224|Faecalien persleiding|ff7f00;M522F|5220|Faecalien|ff7f00;M522R|5220|Faecalienafvoer|ff7f00;M523|5230|Afvalwater|ff7f00;M5232|5232|Vuilwaterafvoer|ff7f00;M5233A|5233|Ont- en beluchting|994c00;M5233P|5233|Vuilwaterafvoer persleiding|ff7f00;M5234|5234|Lekwaterafvoer|ff7f00;M5235|5235|Rioolwater|ff7f00;M5236|5236|Grijswater|99724c;M524|5240|Riolering|ff7f00;M5251|5251|Chemicaliën afvoer|ff7f00;M5253|5253|Radioactief afvalwater|ff7f00;M530M|5300|Hoofdsprinklerleiding|ff0000;M530P|5300|Sprinklerleiding|ff0000;M531|5310|Drinkwater|007fff;M5315|5315|Voedingwater|007fff;M5316|5316|Hydrofoor- of hogedruk kw|007fff;M5322F|5322|Verwarmd tapwater hoge druk|ff3f00;M5322HPR|5322|Verwarmd tapwater hoge druk, retour|ff9f7f;M5325|5325|Warm water, aanvoer|ff3f00;M5326|5326|Warm water, retour|ff9f7f;M5327|5327|Warmwatercirculatie|ff9f7f;M5328|5328|Hydrofoor- of hogedruk ww|ff3f00;M532F|5320|Verwarmd tapwater|ff3f00;M532R|5320|Verwarmd tapwater, retour|ff9f7f;M5331F|5331|Onthard water|004c98;M5331R|5331|Onthard water, retour|7fbfff;M5332F|5332|Demiwater|004c98;M5332R|5332|Demiwater, retour|7fbfff;M5335|5335|Gedecarboneerd water|004c98;M5336F|5336|Aquadest|004c98;M5336R|5336|Aquadest, retour|7fbfff;M5337F|5337|Bronwater|004c98;M5337R|5337|Bronwater, retour|7fbfff;M5338F|5338|Omgekeerde osmose-water|004c98;M5338R|5338|Omgekeerde osmose-water, retour|7fbfff;M533F|5330|Bedrijfswater|004c98;M533R|5330|Bedrijfswater, retour|7fbfff;M534|5340|Gebruiksstoom en -condens|d6d6d6;M541|5410|Brandstofgassen|ffbf00;M5411|5411|Aardgas|ffbf00;M5412|5412|Butaan|ffbf00;M5413|5413|Propaan|ffbf00;M5414|5414|LPG|ffbf00;M5415|5415|Methaan|ffbf00;M5416|5416|Ontworpen gasleiding|ffbf00;M5416U|5416|Ontworpen ondergrondse gasleiding|ffbf00;M5417|5417|Bestaande gasleiding|ffbf00;M5417U|5417|Bestaande ondergrondse gasleiding|ffbf00;M5418|5418|Verwijderde gasleiding|ffbf00;M5418U|5418|Verwijderde ondergrondse gasleiding|ffbf00;M5419|5419|Gewijzigde gasleiding|ffbf00;M5419U|5419|Gewijzigde ondergrondse gasleiding|ffbf00;M542|5420|Perslucht en vacuüm|00cccc;M5421|5421|Perslucht|00cccc;M5422|5422|Vacuüm|00cccc;M543|5430|Medische gassen|bf00ff;M5431|5431|Zuurstof|bf00ff;M5432|5432|Carbogeen|bf00ff;M5433|5433|Lachgas|bf00ff;M5434|5434|Koolzuur|bf00ff;M5435|5435|Medische luchtvoorziening|bf00ff;M5436|5436|Medische perslucht|bf00ff;M5437|5437|Narcosegasafvoer|bf00ff;M544|5440|Technische gassen|980026;M5441|5441|Stikstof|980026;M5442|5442|Waterstof|980026;M5443|5443|Argon|980026;M5444|5444|Helium|980026;M5445|5445|Acetyleen|980026;M5448E|5448|Ethyleenoxide|980026;M5448FF|5448|Freon|980026;M5448FR|5448|Freon, retour|980026;M5449|5449|Isobutaan|980026;M5452|5452|Menggas|980026;M5453|5453|Ammoniak|980026;M5454|5454|Etheen|980026;M5455|5455|Keuzegas|980026;M5456|5456|Argonmethaan|980026;M550|5500|Koude-opwekking|ff00ff;M5501|5501|Gekoeld water, aanvoer|ff00ff;M5502|5502|Gekoeld water, retour|00ffff;M5503|5503|Koelwater, aanvoer|ff00ff;M5504|5504|Koelwater, retour|00ffff;M5505|5505|Glycol/watermengsel|ff00ff;M5506|5506|Glycol/watermengsel, retour|00ffff;M5507|5507|Separaat gekoeld water|ff00ff;M5508|5508|Separaat gekoeld water, retour|00ffff;M561|5610|CV|ff003f;M5614|5614|Expansieleiding|ff003f;M561F|5610|CV, aanvoer|ff003f;M561FU|5610|Vloerverwarming, aanvoer|ff003f;M561R|5610|CV, retour|0000ff;M561RU|5610|Vloerverwarming, retour|0000ff;M562|5620|Stoom|d6d6d6;M5625|5625|Spui-, aftap-, afblaasleiding|d6d6d6;M5626|5626|Verklikkerleiding|d6d6d6;M5627|5627|Condens|d6d6d6;M5628|5628|Condensdruk|d6d6d6;M570|5700|Luchtbehandeling|00ff00;M570A|5700|Aanzuig buitenlucht|00ff00;M570E|5700|Uitblaas unit|00bfff;M570F|5700|Luchtbehandeling toevoer|007f00;M570HF|5700|Inblaas woning|007f00;M570HR|5700|Afzuig woning|007298;M570R|5700|Luchtbehandeling, retour|007298;M570SA|5700|Luchtsysteem A|007f00;M570SB|5700|Luchtsysteem B|007298;M570SC|5700|Luchtsysteem C|007f00;M570SD|5700|Luchtsysteem D|007298;M570SMC|5700|Rookafzuiging|cccc00;M580|5800|Regeling klimaat en sanitair|4c0098;M591|5910|Brandstoffen|4c2600;M5911|5911|Lichte olie, aanvoer|4c2600;M5912|5912|Lichte olie, retour|4c2600;M5913|5913|Zware olie, aanvoer|4c2600;M5914|5914|Zware olie, retour|4c2600;M5915|5915|Olievulleiding|4c2600;M5916|5916|Thermische olie, aanvoer|4c2600;M5917|5917|Thermische olie, retour|4c2600;M5918|5918|Beluchtingsleiding olie|4c2600;M651|651|Brand|ff0000;M6514|6514|Droge brandleiding|ff0000;M6515|6515|Natte brandleiding|ff0000;M6516|6516|Droge sprinkler|ff0000;M6517|6517|Natte sprinkler|ff0000;M6518|6518|Koolzuur (blusgas)|ff0000;M651HR|6510|Sprinkler hydraulische referentiepunten|ff0000;M653|6530|Overlast, detectie, alarmering|ff0000;E6111|6111|Centrale hoogspanning|7f00ff;E6112|6112|Centrale laagspanning|7f00ff;E6113|6113|Noodstroomaggregaat++|7f00ff;E6114|6114|No-break installatie++|7f00ff;E6121|6121|Veiligheidsaarding|7f00ff;E6121C|6121|Veiligheidsaarding, leiding|7f00ff;E6122|6122|Bliksemafleiding|7f00ff;E6122C|6122|Bliksemafleiding, leiding|7f00ff;E6123|6123|Medische aarding++|7f00ff;E6130|6130|Kabeltracé|7f00ff;E6130|6130|Kabeltracé, arcering|7f00ff;E6131CL|6131|Ladderbaan|7f00ff;E6131CT|6131|Kabelgoot|7f00ff;E6131FT|6131|Vloergoot|7f00ff;E6131ST|6131|Plintgoot|7f00ff;E6131WT|6131|Wandgoot|7f00ff;E6132|6132|Lege buis|7f00ff;E6211|6211|Hoogspanning|bf7fff;E6212|6212|Laagspanning++|bf7fff;E6212S|6212|Laagspanning++ kastscheiding|bf7fff;E6220|6220|Kabels|bf7fff;E6221|6221|Wandcontactdoos 400 V|bf7fff;E6222|6222|Wandcontactdoos 230 V|bf7fff;E6222BS|6222|EIB bussystemen|bf7fff;E6223|6223|Zonweringsinstallatie++|bf7fff;E6311|6311|Binnenverlichting|ffff00;E6312|6312|Buitenverlichting|ffff00;E6321|6321|Noodverlichting decentraal|ffff00;E6322|6322|Reclameverlichting++|ffff00;E6331|6331|Beletinstallatie 230V|ffff00;E6332|6332|Oproepinstallatie 230V|ffff00;E6350|6350|Noodverlichting centraal|ffff00;E6411|6411|Beletinstallatie 24V|cc0099;E6412|6412|Oproepinstallatie 24V|cc0099;E6413|6413|Zusteroproepinstallatie++|cc0099;E6415|6415|Tijdschakelingen|cc0099;E6421|6421|Geluidsinstallatie|cc0099;E6422|6422|Telefooninstallatie|cc0099;E6423|6423|Intercominstallatie|cc0099;E6430|6430|TV-distributie|cc0099;E6431|6431|Videoinstallatie|cc0099;E6441|6441|Datacommunicatie|cc0099;E6511|6511|Brandmeldinstallatie|ff0000;E6512|6512|Ontruimingsinstallatie|cc0099;E6521|6521|Bewakingsinstallatie|00ffbf;E6522|6522|Toegangscontrole|00ffbf;E6523|6523|Toegangscontrole intercom|00ffbf;E6524|6524|CCTV|00ffbf;E6531|6531|Overige signalering|00ffbf;E6541|6541|Sociale signalering|00ffbf;E6542|6542|Portofooninstallatie++|00ffbf;E659|659|Beveiliging|00ffbf;E6711|6711|Gebouwbeheer signalering|4c0098;E6721|6721|Gebouwbeheer automatisering|4c0098;E6811|6811|Regelinstallatie|4c0098;E6821|6821|Transport|7f00ff;E6931|6931|Gebruiker|7f00ff;F6411|6411|Signalering diversen|cc0099;F6411IE|6411|Signalering ontruimingsinstallatie|cc0099;F6411IL|6411|Signalering transparant- en noodverlichting|cc0099;F6411IO|6411|Signalering gebod|cc0099;F6411IP|6411|Signalering verbod|cc0099;F6411IS|6411|Signalering aanduidingen|cc0099;F651|6510|Brandbeveiliging|ff0000;F6511D|6511|Brandbeveiliging, detectie|ff0000;F6511E|6511|Brandbeveiliging, ontruimingsinstallatie|ff0000;F6512|6512|Brandbeveiliging, deurvergrendeling en -ontgrendeling|ff0000;F6611|6611|Rampenbestrijding|ff0000';
  function colTable(str) { return (str || SYSCOL).split(';').map(r => { const [code, sfb, desc, hex] = r.split('|'); return { code, sfb, desc, rgb: parseInt(hex, 16) }; }); }
  const words = t => (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 1);
  const dirOf = t => /retour|afvoer|afzuig|uitblaas|return|exhaust/i.test(t) ? -1 : /aanvoer|toevoer|inblaas|supply/i.test(t) ? 1 : 0;
  function sysColour(s, T) {
    const text = (s.type || '') + ' ' + (s.name || ''), tok = (/^\s*([A-Za-z]{0,3}\d{3,4}[A-Za-z]*)/.exec(s.type || '') || /^\s*([A-Za-z]{0,3}\d{3,4}[A-Za-z]*)/.exec(s.name || '') || [])[1];
    if (!tok) return null;
    const up = tok.toUpperCase(), digits = up.replace(/[^0-9]/g, ''), byCode = new Map(T.map(r => [r.code.toUpperCase(), r]));
    for (const c of [up, 'M' + up.replace(/^[A-Z]+/, ''), 'E' + up.replace(/^[A-Z]+/, '')]) if (byCode.has(c)) return byCode.get(c);
    let cand = T.filter(r => r.sfb === digits);
    if (!cand.length && digits.length === 3) cand = T.filter(r => r.sfb === digits + '0' || r.sfb === digits);
    if (!cand.length && digits.length === 4 && digits[3] !== '0') cand = T.filter(r => r.sfb === digits.slice(0, 3) + '0');
    if (!cand.length) return null;
    if (cand.length === 1) return cand[0];
    const rest = (sysCode(s.type) || { rest: s.type || '' }).rest, rw = new Set(words(rest)), d = dirOf(text);
    let best = null, bs = -1e9;
    for (const r of cand) {
      const dw = words(r.desc); let sc = dw.filter(w => rw.has(w)).length * 2 - dw.filter(w => !rw.has(w)).length * .5;
      if (r.desc.toLowerCase() === rest.toLowerCase()) sc += 10;
      const rd = dirOf(r.desc); sc += rd === d ? 3 : (rd && d ? -6 : -1);
      if (/\d[A-Z]+$/.test(r.code)) sc -= .2;   // codes zonder letter erachter gaan voor bij gelijke stand
      if (sc > bs) { bs = sc; best = r; }
    }
    return best;
  }
  /* Kleur per systeem: [rgb of -1] en de gekoppelde code. */
  function sysColours(list, str) { const T = colTable(str); return list.map(s => { const r = sysColour(s, T); return r ? { rgb: r.rgb, code: r.code, desc: r.desc } : null; }); }
  /* Alle objecten van hetzelfde elementtype (IfcTypeObject). */
  function sameType(m, pid) {
    const R = relIndex(m), t = R.typeOf.get(pid); if (!t) return [];
    return m.prodIds.filter(p => R.typeOf.get(p) === t);
  }

  /* Gegevens om de discipline van een model te herkennen: programma uit de kop, systemen en de elementtypes (IfcTypeObject) per object. */
  function discInfo(m, deep) {
    const head = new TextDecoder('latin1').decode(m.bytes.subarray(0, Math.min(m.dataStart || 0, 30000)));
    let app = '', pre = '', desc = '';
    const fn = /FILE_NAME\s*\(([\s\S]*?)\);/i.exec(head);
    if (fn) { const a = splitArgs(fn[1]); pre = unq(a[4] || ''); app = unq(a[5] || ''); }
    const fd = /FILE_DESCRIPTION\s*\(([\s\S]*?)\);/i.exec(head); if (fd) desc = fd[1].slice(0, 300);
    // licht: alleen de kop; de elementtypes alleen als de relaties al gelezen zijn (of op verzoek), systemen alleen op verzoek
    const typeCounts = {}, R = deep ? relIndex(m) : m.rel;
    if (R) for (const pid of m.prodIds) { const t = R.typeOf.get(pid); if (!t) continue; const e = entity(m, t); if (e) typeCounts[e.type] = (typeCounts[e.type] || 0) + 1; }
    const systems = new Map(), N = deep ? m.maxId + 1 : 0, b = m.bytes;
    for (let id = 1; id < N && systems.size < 400; id++) {
      if (!m.starts[id]) continue;
      let q = m.starts[id]; const e = m.ends[id];
      while (q < e && b[q] !== 61) q++; q++; while (b[q] === 32 || b[q] === 10 || b[q] === 13 || b[q] === 9) q++;
      if (b[q] !== 73 || (b[q + 3] !== 83 && b[q + 3] !== 68)) continue;
      if (is(b, q, 'IFCSYSTEM(') || is(b, q, 'IFCDISTRIBUTIONSYSTEM(') || is(b, q, 'IFCDISTRIBUTIONCIRCUIT(') || is(b, q, 'IFCBUILDINGSYSTEM(')) {
        const r = entity(m, id); if (!r) continue;
        const name = [unq(r.args[2]), unq(r.args[4] || '')].filter(Boolean).join(' '), pt = r.args.length > 6 ? (r.args[r.args.length - 1] || '').replace(/\./g, '') : '';
        const k = name + '|' + pt; systems.set(k, (systems.get(k) || 0) + 1);
      }
    }
    return { app, pre, desc, typeCounts, systems: [...systems].map(([k, n]) => { const [name, pt] = k.split('|'); return { name, pt, n }; }) };
  }

  /* Hoeveelheden (IfcElementQuantity) per object, omgerekend naar m, m², m³ en kg. Ook die van het elementtype tellen mee als het object zelf ze niet heeft.
     Geeft per gevraagd product: [lengte, oppervlak, inhoud, gewicht] (NaN = onbekend) en de naam van het elementtype. */
  function qFactors(m) {
    if (m.qf) return m.qf;
    const f = { L: m.f / 1000, A: 1, V: 1, M: 1 }, pr = entity(m, m.projectId), ua = pr && entity(m, ref(pr.args[8]));
    const PRE = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 10, DECI: 1e-1, CENTI: 1e-2, MILLI: 1e-3, MICRO: 1e-6, NANO: 1e-9 };
    if (ua) for (const id of refs(ua.args[0])) {
      const u = entity(m, id); if (!u || u.type !== 'IFCSIUNIT') continue;
      const kind = (u.args[1] || '').replace(/\./g, ''), pre = PRE[(u.args[2] || '').replace(/\./g, '')] || 1, base = (u.args[3] || '').replace(/\./g, '');
      if (kind === 'AREAUNIT' && base === 'SQUARE_METRE') f.A = pre * pre;
      else if (kind === 'VOLUMEUNIT' && base === 'CUBIC_METRE') f.V = pre * pre * pre;
      else if (kind === 'MASSUNIT' && base === 'GRAM') f.M = pre / 1000;
    }
    return (m.qf = f);
  }
  const Q_L = /^(length|lengte|nominallength|netlength|grosslength)$/i, Q_A = [/^netsidearea$/i, /^netarea$/i, /^grosssidearea$/i, /^grossarea$/i, /^netsurfacearea$/i, /^outersurfacearea$/i, /^grosssurfacearea$/i, /^area$/i, /^oppervlak/i],
    Q_V = [/^netvolume$/i, /^grossvolume$/i, /^volume$/i, /^inhoud/i], Q_M = [/^netweight$/i, /^grossweight$/i, /^weight$/i, /^mass$/i, /^gewicht/i];
  function qOfSet(m, ps, out) {
    const e = entity(m, ps); if (!e || e.type !== 'IFCELEMENTQUANTITY') return;
    const f = qFactors(m), got = { A: [], V: [], M: [] };
    for (const qid of refs(e.args[5])) {
      const q = entity(m, qid); if (!q) continue;
      const name = unq(q.args[0]), v = parseFloat(q.args[3]); if (!isFinite(v)) continue;
      if (q.type === 'IFCQUANTITYLENGTH' && Q_L.test(name) && isNaN(out[0])) out[0] = v * f.L;
      else if (q.type === 'IFCQUANTITYAREA') { const k = Q_A.findIndex(r => r.test(name)); if (k >= 0) got.A.push([k, v * f.A]); }
      else if (q.type === 'IFCQUANTITYVOLUME') { const k = Q_V.findIndex(r => r.test(name)); if (k >= 0) got.V.push([k, v * f.V]); }
      else if (q.type === 'IFCQUANTITYWEIGHT') { const k = Q_M.findIndex(r => r.test(name)); if (k >= 0) got.M.push([k, v * f.M]); }
    }
    const best = l => l.sort((a, b) => a[0] - b[0])[0][1];
    if (got.A.length && isNaN(out[1])) out[1] = best(got.A);
    if (got.V.length && isNaN(out[2])) out[2] = best(got.V);
    if (got.M.length && isNaN(out[3])) out[3] = best(got.M);
  }
  function quantities(m, pids) {
    const R = relIndex(m), cache = m.qCache || (m.qCache = new Map()), q = new Float64Array(pids.length * 4), tn = new Array(pids.length);
    for (let j = 0; j < pids.length; j++) {
      const pid = pids[j]; let c = cache.get(pid);
      if (!c) {
        const out = [NaN, NaN, NaN, NaN];
        for (const ps of R.props.get(pid) || []) qOfSet(m, ps, out);
        const t = R.typeOf.get(pid), te = t && entity(m, t);
        if (te) for (const ps of refs(te.args[5])) qOfSet(m, ps, out);
        c = { q: out, t: te ? (unq(te.args[2]) || te.type) : '' }; cache.set(pid, c);
      }
      q.set(c.q, j * 4); tn[j] = c.t;
    }
    return { q, tn };
  }

  /* Maten per object (Solibri-ITO-kolommen): [hoogte m, dikte mm, breedte mm, profielbreedte mm, profielhoogte mm, diameter mm, onderoppervlak m²].
     Uit de hoeveelheden (eerst het object, dan zijn type); profielmaten uit de vorm (geëxtrudeerd profiel). NaN = onbekend. */
  const D_H = /^(height|hoogte|nominalheight|overallheight)$/i, D_W = /^(width|breedte|nominalwidth|overallwidth)$/i, D_T = /^(thickness|dikte|nominalthickness|depth)$/i,
    D_FA = /^(grossfootprintarea|netfootprintarea|footprintarea|crosssectionarea|grosscrosssectionarea|netcrosssectionarea)$/i;
  function dimsOfSet(m, ps, o) {
    const e = entity(m, ps); if (!e || e.type !== 'IFCELEMENTQUANTITY') return;
    const f = qFactors(m);
    for (const qid of refs(e.args[5])) {
      const q = entity(m, qid); if (!q) continue;
      const name = unq(q.args[0]), v = parseFloat(q.args[3]); if (!isFinite(v)) continue;
      if (q.type === 'IFCQUANTITYLENGTH') {
        if (D_H.test(name) && isNaN(o[0])) o[0] = v * f.L;
        else if (D_W.test(name) && isNaN(o[2])) o[2] = v * f.L * 1000;
        else if (D_T.test(name) && isNaN(o[1])) o[1] = v * f.L * 1000;
      } else if (q.type === 'IFCQUANTITYAREA' && D_FA.test(name) && isNaN(o[6])) o[6] = v * f.A;
    }
  }
  function profileOf(m, rep, depth) {
    if (!rep || depth > 4) return null;
    const pe = entity(m, rep); if (!pe) return null;
    let reps = [];
    if (pe.type === 'IFCPRODUCTDEFINITIONSHAPE') reps = refs(pe.args[2]);
    else if (pe.type === 'IFCSHAPEREPRESENTATION') reps = [rep];
    for (const r of reps) {
      const re = entity(m, r); if (!re || re.type !== 'IFCSHAPEREPRESENTATION') continue;
      if (/^'(Axis|FootPrint|Box|BoundingBox|Annotation|Reference)'$/i.test(re.args[1] || '')) continue;
      for (const it of refs(re.args[3])) {
        const ie = entity(m, it); if (!ie) continue;
        if (ie.type === 'IFCMAPPEDITEM') { const map = entity(m, ref(ie.args[0])); const x = map && profileOf(m, ref(map.args[1]), depth + 1); if (x) return x; continue; }
        if (ie.type !== 'IFCEXTRUDEDAREASOLID' && ie.type !== 'IFCEXTRUDEDAREASOLIDTAPERED') continue;
        const pr = entity(m, ref(ie.args[0])); if (!pr) continue;
        const a = pr.args, F = m.f;
        if (/^IFC(RECTANGLE|ROUNDEDRECTANGLE|RECTANGLEHOLLOW)PROFILEDEF$/.test(pr.type)) return [parseFloat(a[3]) * F, parseFloat(a[4]) * F, NaN];
        if (/^IFCCIRCLE(HOLLOW)?PROFILEDEF$/.test(pr.type)) { const d = 2 * parseFloat(a[3]) * F; return [d, d, d]; }
        if (/^IFC(I|T|U|L|Z|C)SHAPEPROFILEDEF$|^IFCASYMMETRICISHAPEPROFILEDEF$/.test(pr.type)) { const w = parseFloat(a[3]) * F, h = parseFloat(a[4]) * F; return pr.type === 'IFCLSHAPEPROFILEDEF' || pr.type === 'IFCZSHAPEPROFILEDEF' ? [h, w, NaN] : [w, h, NaN]; }
        return null;
      }
    }
    return null;
  }
  function dims(m, pids) {
    const R = relIndex(m), cache = m.dCache || (m.dCache = new Map()), out = new Float64Array(pids.length * 7);
    for (let j = 0; j < pids.length; j++) {
      const pid = pids[j]; let c = cache.get(pid);
      if (!c) {
        c = [NaN, NaN, NaN, NaN, NaN, NaN, NaN];
        for (const ps of R.props.get(pid) || []) dimsOfSet(m, ps, c);
        const t = R.typeOf.get(pid), te = t && entity(m, t);
        if (te) for (const ps of refs(te.args[5])) dimsOfSet(m, ps, c);
        const e = entity(m, pid);
        // wanden en vloeren: de 'breedte' in de hoeveelheden is de dikte
        if (e && /^IFC(WALL|SLAB|ROOF|COVERING|PLATE|CURTAINWALL)/.test(e.type) && isNaN(c[1]) && !isNaN(c[2])) { c[1] = c[2]; c[2] = NaN; }
        const pr = e && e.args.length > 6 ? profileOf(m, ref(e.args[6]), 0) : null;
        if (pr) { if (isFinite(pr[0])) c[3] = pr[0]; if (isFinite(pr[1])) c[4] = pr[1]; if (isFinite(pr[2])) c[5] = pr[2]; }
        cache.set(pid, c);
      }
      out.set(c, j * 7);
    }
    return out;
  }

  function check(base, others) {
    const issues = [];
    if (!base.projectId) issues.push(`${base.name}: geen IfcProject gevonden.`);
    for (const o of others) {
      if (o.schema !== base.schema) issues.push(`${o.name} heeft schema ${o.schema}, het klantmodel ${base.schema}. Laat het opnieuw exporteren in ${base.schema}.`);
      if (Math.abs(o.unit - base.unit) > 1e-9 * Math.max(o.unit, base.unit)) issues.push(`${o.name} gebruikt een andere lengte-eenheid (${unitName(o.unit)}) dan het klantmodel (${unitName(base.unit)}). Laat het opnieuw exporteren in ${unitName(base.unit)}.`);
    }
    return issues;
  }
  function unitName(u) {
    if (Math.abs(u - 0.001) < 1e-12) return 'mm';
    if (Math.abs(u - 1) < 1e-12) return 'm';
    if (Math.abs(u - 0.01) < 1e-12) return 'cm';
    return u + ' m';
  }

  /* Samenvoegen: het klantmodel blijft de basis. Van elk ander model vervalt het IfcProject
     en gaan alle verwijzingen ernaar naar het project van het klantmodel. */
  /* Samenvoegen in delen, zodat elk model (ook in een eigen worker) zijn eigen deel kan maken:
     maxIdAfter geeft het hoogste nummer na verplaatsen; mergeOther maakt het deel van een los model met een gegeven nummerverschuiving;
     mergeBase maakt het klantmodel met de extra representatiecontexten van de anderen. merge() zet ze in elkaar. */
  const maxIdAfter = (m, T) => m.maxId + 4 * moveCount(m) + (isIdent(T) ? 0 : 4 * m.roots.length) + (m.coding ? m.coding.n : 0);
  function mergeOther(m, T, salt, name, offset, baseProj) {
    const r = placementReps(m, T), proj = m.projectId, ctx = [], parts = [];
    if (proj) {
      const pe = entity(m, proj);
      if (pe) for (const c of refs(pe.args[7])) ctx.push('#' + (c + offset));
      r.reps.push({ start: m.starts[proj], end: m.ends[proj], text: '' });
    }
    const map = id => (id === proj && proj ? baseProj : id + offset);
    parts.push(marker({ name: name || m.name, offset, baseProj: proj ? baseProj : 0, proj, projLine: text(m, proj) }));
    for (const pc of pieces(m, r.reps, m.dataStart, m.dataEnd)) parts.push(renumber(pc, map, salt));
    return { parts, ctx, maxId: r.maxId };
  }
  function mergeBase(base, baseT, extraCtx, hasOthers) {
    const b = placementReps(base, baseT);
    const mark = hasOthers ? marker({ base: true, name: base.name, projLine: text(base, base.projectId) }) : null;
    if (extraCtx.length && base.projectId) {
      const pe = entity(base, base.projectId);
      if (pe && pe.args.length >= 9) {
        const cur = pe.args[7].startsWith('(') ? pe.args[7].slice(1, -1).trim() : '';
        pe.args[7] = '(' + [cur, ...extraCtx].filter(Boolean).join(',') + ')';
        b.reps.push({ start: base.starts[base.projectId], end: base.ends[base.projectId],
          text: `#${base.projectId}=IFCPROJECT(${pe.args.join(',')});` });
      }
    }
    return { head: pieces(base, b.reps, 0, base.dataEnd), marker: mark, tail: [enc.encode('\n'), tail(base)] };
  }
  function merge(base, baseT, others) {
    let running = maxIdAfter(base, baseT);
    const ctx = [], parts = [];
    for (const { m, T, salt, name } of others) {
      const r = mergeOther(m, T, salt, name, running, base.projectId);
      running += r.maxId; ctx.push(...r.ctx); parts.push(...r.parts);
    }
    const B = mergeBase(base, baseT, ctx, others.length > 0);
    return [...B.head, ...(B.marker ? [B.marker] : []), ...parts, ...B.tail];
  }

  /* Zip met één bestand; gecomprimeerd als de browser dat kan. */
  let crcT = null;
  function crc32(parts) {
    if (!crcT) { crcT = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[i] = c >>> 0; } }
    let c = 0xFFFFFFFF;
    for (const p of parts) for (let i = 0; i < p.length; i++) c = crcT[(c ^ p[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  async function zip(filename, parts) { return zipBlob(filename, new Blob(parts)); }
  /* Zip uit een Blob, in stukken gelezen: ook bij GB-bestanden blijft het geheugen beperkt. */
  async function zipBlob(filename, src) {
    const size = src.size;
    if (size > 0xFFFFFFF0) throw new Error('Het resultaat is groter dan 4 GB en past niet in een zip.');
    let crc = 0xFFFFFFFF;
    if (!crcT) crc32([]);
    const rd = src.stream().getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; for (let i = 0; i < value.length; i++) crc = crcT[(crc ^ value[i]) & 255] ^ (crc >>> 8); }
    crc = (crc ^ 0xFFFFFFFF) >>> 0;
    let body = src, method = 0;
    if (typeof CompressionStream !== 'undefined') {
      try {
        body = await new Response(src.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob();
        method = 8;
      } catch (e) { body = src; method = 0; }
    }
    const nameB = enc.encode(filename), d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true);
    lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, body.size, true); lh.setUint32(22, size, true); lh.setUint16(26, nameB.length, true);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true); cd.setUint16(10, method, true);
    cd.setUint16(12, time, true); cd.setUint16(14, date, true); cd.setUint32(16, crc, true);
    cd.setUint32(20, body.size, true); cd.setUint32(24, size, true); cd.setUint16(28, nameB.length, true);
    const cdOff = 30 + nameB.length + body.size;
    const eo = new DataView(new ArrayBuffer(22));
    eo.setUint32(0, 0x06054b50, true); eo.setUint16(8, 1, true); eo.setUint16(10, 1, true);
    eo.setUint32(12, 46 + nameB.length, true); eo.setUint32(16, cdOff, true);
    return new Blob([lh, nameB, body, cd, nameB, eo]);
  }

  /* Voorbeeldmodellen, zodat de app niet leeg opent. */
  function demo(kind, rich) {
    const L = []; let n = 0, g = 0;
    const add = s => { n++; L.push('#' + n + '=' + s + ';'); return n; };
    const guid = () => { g++; return "'" + (kind === 'klant' ? '0K' : '1L') + String(g).padStart(20, '0') + "'"; };
    const r = v => num(v);
    const pt = (x, y, z) => add(`IFCCARTESIANPOINT((${r(x)},${r(y)},${r(z)}))`);
    const o = pt(0, 0, 0), dz = add('IFCDIRECTION((0.,0.,1.))'), dx = add('IFCDIRECTION((1.,0.,0.))');
    const wcs = add(`IFCAXIS2PLACEMENT3D(#${o},#${dz},#${dx})`);
    const ctx = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5,#${wcs},$)`);
    const mm = add('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)');
    const ua = add(`IFCUNITASSIGNMENT((#${mm}))`);
    const title = kind === 'klant' ? 'Voorbeeld klantmodel' : 'Voorbeeld trappenhuis';
    const proj = add(`IFCPROJECT(${guid()},$,'${title}',$,$,$,$,(#${ctx}),#${ua})`);
    const sPl = add(`IFCLOCALPLACEMENT($,#${wcs})`);
    const site = add(`IFCSITE(${guid()},$,'Terrein',$,$,#${sPl},$,$,.ELEMENT.,$,$,$,$,$)`);
    const bPl = add(`IFCLOCALPLACEMENT(#${sPl},#${wcs})`);
    const bld = add(`IFCBUILDING(${guid()},$,'${title}',$,$,#${bPl},$,$,.ELEMENT.,$,$,$)`);
    const stPl = add(`IFCLOCALPLACEMENT(#${bPl},#${wcs})`);
    const st = add(`IFCBUILDINGSTOREY(${guid()},$,'00 begane grond',$,$,#${stPl},$,$,.ELEMENT.,0.)`);
    add(`IFCRELAGGREGATES(${guid()},$,$,$,#${proj},(#${site}))`);
    add(`IFCRELAGGREGATES(${guid()},$,$,$,#${site},(#${bld}))`);
    add(`IFCRELAGGREGATES(${guid()},$,$,$,#${bld},(#${st}))`);
    const xs = kind === 'klant' ? [0, 7200, 14400, 21600, 28800, 36000] : [0, 3600];
    const ys = kind === 'klant' ? [0, 5400, 10800, 16200] : [0, 5400];
    const xt = kind === 'klant' ? ['1', '2', '3', '4', '5', '6'] : ['T1', 'T2'];
    const yt = kind === 'klant' ? ['A', 'B', 'C', 'D'] : ['TA', 'TB'];
    const over = kind === 'klant' ? 2400 : 1200;
    const axis = (tag, a, b) => {
      const pl = add(`IFCPOLYLINE((#${pt(a[0], a[1], 0)},#${pt(b[0], b[1], 0)}))`);
      return add(`IFCGRIDAXIS('${tag}',#${pl},.T.)`);
    };
    const U = xs.map((x, i) => axis(xt[i], [x, -over], [x, ys[ys.length - 1] + over]));
    const V = ys.map((y, i) => axis(yt[i], [-over, y], [xs[xs.length - 1] + over, y]));
    const gPl = add(`IFCLOCALPLACEMENT(#${stPl},#${wcs})`);
    add(`IFCGRID(${guid()},$,'Stramien',$,$,#${gPl},$,(${U.map(i => '#' + i).join(',')}),(${V.map(i => '#' + i).join(',')}),$,$)`);
    const els = [], solids = {};
    const solid = (w, d, h) => {
      const k = w + 'x' + d + 'x' + h;
      if (!solids[k]) { const pr = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,$,${r(w)},${r(d)})`); solids[k] = add(`IFCEXTRUDEDAREASOLID(#${pr},#${wcs},#${dz},${r(h)})`); }
      return solids[k];
    };
    // kleuren per soort element (glas deels doorzichtig)
    const COL = { IFCCOLUMN: [.62, .62, .6, 0], IFCWALL: [.74, .47, .37, 0], IFCSLAB: [.8, .8, .77, 0], IFCSTAIRFLIGHT: [.68, .68, .64, 0], IFCWINDOW: [.55, .76, .88, .6] };
    const styles = {}, styled = new Set();
    const styleOf = type => { const c = COL[type]; if (!c) return 0; if (!styles[type]) { const rgbId = add(`IFCCOLOURRGB($,${r(c[0])},${r(c[1])},${r(c[2])})`); const rd = add(`IFCSURFACESTYLERENDERING(#${rgbId},${r(c[3])},$,$,$,$,$,$,.NOTDEFINED.)`); styles[type] = add(`IFCSURFACESTYLE('${type.slice(3).toLowerCase()}',.BOTH.,(#${rd}))`); } return styles[type]; };
    const el = (type, name, x, y, z, dim, extra) => {
      const ax = add(`IFCAXIS2PLACEMENT3D(#${pt(x, y, z)},$,$)`);
      const pl = add(`IFCLOCALPLACEMENT(#${stPl},#${ax})`);
      let shape = '$';
      if (dim) {
        const so = solid(dim[0], dim[1], dim[2]), sty = rich ? styleOf(type) : 0;
        if (sty && !styled.has(so)) { styled.add(so); add(`IFCSTYLEDITEM(#${so},(#${sty}),$)`); }
        const sr = add(`IFCSHAPEREPRESENTATION(#${ctx},'Body','SweptSolid',(#${so}))`); shape = '#' + add(`IFCPRODUCTDEFINITIONSHAPE($,$,(#${sr}))`);
      }
      const id = add(`${type}(${guid()},$,'${name}',$,$,#${pl},${shape},$,${extra || '$'})`);
      if (type !== 'IFCOPENINGELEMENT') { els.push(id); elType.push(type); }
      // uitgebreid voorbeeld: basishoeveelheden (m, m², m³) zoals een tekenpakket ze meegeeft
      if (rich && dim && type !== 'IFCOPENINGELEMENT') {
        const [dx, dy, dz] = dim, L = Math.max(dx, dy, dz) / 1000, V = dx * dy * dz / 1e9, qs = [];
        const ql = (n, v) => qs.push(add(`IFCQUANTITYLENGTH('${n}',$,$,${r(v)})`)), qa = (n, v) => qs.push(add(`IFCQUANTITYAREA('${n}',$,$,${r(v)})`)), qv = (n, v) => qs.push(add(`IFCQUANTITYVOLUME('${n}',$,$,${r(v)})`));
        if (type === 'IFCWALL') { ql('Length', Math.max(dx, dy)); qa('NetSideArea', Math.max(dx, dy) * dz / 1e6); }
        else if (type === 'IFCSLAB') qa('NetArea', dx * dy / 1e6);
        else if (type === 'IFCWINDOW') qa('Area', dx * dz / 1e6);
        else ql('Length', L * 1000);   // lengte in de lengte-eenheid van het project (mm)
        qv('NetVolume', V);
        const qe = add(`IFCELEMENTQUANTITY(${guid()},$,'BaseQuantities',$,$,(${qs.map(x => '#' + x).join(',')}))`);
        add(`IFCRELDEFINESBYPROPERTIES(${guid()},$,$,$,(#${id}),#${qe})`);
      }
      return id;
    };
    const elType = [];
    if (kind === 'klant') {
      xs.forEach((x, i) => ys.forEach((y, j) => el('IFCCOLUMN', `Kolom ${yt[j]}${xt[i]}`, x, y, 0, [400, 400, 3200])));
      const zuid = el('IFCWALL', 'Gevel zuid', 18000, -300, 0, [36800, 200, 3200]); el('IFCWALL', 'Gevel noord', 18000, 16500, 0, [36800, 200, 3200]);
      // ramen in de zuidgevel: sparing in de wand en een glazen raam erin
      if (rich) [3600, 10800, 18000, 25200, 32400].forEach((x, i) => {
        const op = el('IFCOPENINGELEMENT', 'Sparing raam ' + (i + 1), x, -300, 900, [2400, 400, 1500], '.OPENING.');
        add(`IFCRELVOIDSELEMENT(${guid()},$,$,$,#${zuid},#${op})`);
        el('IFCWINDOW', 'Raam ' + (i + 1), x, -300, 900, [2400, 60, 1500], `1500.,2400.,.WINDOW.,$,$`);
      });
      el('IFCWALL', 'Gevel west', -300, 8100, 0, [200, 17000, 3200]); el('IFCWALL', 'Gevel oost', 36300, 8100, 0, [200, 17000, 3200]);
      el('IFCSLAB', 'Vloer', 18000, 8100, -250, [36800, 17000, 250]);
    } else {
      xs.forEach(x => ys.forEach(y => el('IFCCOLUMN', 'Kolom trappenhuis', x, y, 0, [300, 300, 5600])));
      for (let i = 0; i < 16; i++) el('IFCSTAIRFLIGHT', 'Trede ' + (i + 1), 900, 600 + i * 270, i * 175, [1400, 270, 175]);
      for (let i = 0; i < 16; i++) el('IFCSTAIRFLIGHT', 'Trede ' + (i + 17), 2700, 4650 - i * 270, 2800 + i * 175, [1400, 270, 175]);
      el('IFCSLAB', 'Bordes', 1800, 5000, 2600, [3200, 800, 200]);
    }
    // trappenhuis (uitgebreid voorbeeld): bovenste trap en bordes op een tweede bouwlaag
    const up = rich && kind !== 'klant' ? new Set(els.filter((_, i) => elType[i] === 'IFCSTAIRFLIGHT').slice(16).concat(els.filter((_, i) => elType[i] === 'IFCSLAB'))) : new Set();
    add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},$,$,$,(${els.filter(i => !up.has(i)).map(i => '#' + i).join(',')}),#${st})`);
    if (up.size) {
      const st2Ax = add(`IFCAXIS2PLACEMENT3D(#${pt(0, 0, 2800)},$,$)`), st2Pl = add(`IFCLOCALPLACEMENT(#${bPl},#${st2Ax})`);
      const st2 = add(`IFCBUILDINGSTOREY(${guid()},$,'01 eerste verdieping',$,$,#${st2Pl},$,$,.ELEMENT.,2800.)`);
      add(`IFCRELAGGREGATES(${guid()},$,$,$,#${bld},(#${st2}))`);
      add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},$,$,$,(${[...up].map(i => '#' + i).join(',')}),#${st2})`);
    }
    const sfb = add("IFCCLASSIFICATION('BIM Loket',$,$,'NL-SfB',$,$,$)");
    const codes = { IFCWALL: ['21.1', 'Buitenwanden; constructief'], IFCSLAB: ['23.1', 'Vloeren; constructief'], IFCSTAIRFLIGHT: ['24.1', 'Trappen; constructief'], IFCCOLUMN: ['28.1', 'Hoofddraagconstructies; kolommen'] };
    for (const [type, [code, name]] of Object.entries(codes)) {
      const list = els.filter((_, i) => elType[i] === type); if (!list.length) continue;
      const cr = add(`IFCCLASSIFICATIONREFERENCE($,'${code}','${name}',#${sfb},$,$)`);
      add(`IFCRELASSOCIATESCLASSIFICATION(${guid()},$,$,$,(${list.map(i => '#' + i).join(',')}),#${cr})`);
    }
    const psets = { IFCCOLUMN: ['Pset_ColumnCommon', [['LoadBearing', 'IFCBOOLEAN(.T.)'], ['IsExternal', 'IFCBOOLEAN(.F.)'], ['Reference', "IFCIDENTIFIER('K400')"]]],
      IFCWALL: ['Pset_WallCommon', [['LoadBearing', 'IFCBOOLEAN(.T.)'], ['IsExternal', 'IFCBOOLEAN(.T.)'], ['FireRating', "IFCLABEL('60 min')"]]],
      IFCSLAB: ['Pset_SlabCommon', [['LoadBearing', 'IFCBOOLEAN(.T.)'], ['IsExternal', 'IFCBOOLEAN(.F.)']]],
      IFCSTAIRFLIGHT: ['Pset_StairFlightCommon', [['NumberOfRiser', 'IFCCOUNTMEASURE(16.)'], ['RiserHeight', 'IFCPOSITIVELENGTHMEASURE(175.)'], ['TreadLength', 'IFCPOSITIVELENGTHMEASURE(270.)']]] };
    for (const [type, [pname, list]] of Object.entries(psets)) {
      const objs = els.filter((_, i) => elType[i] === type); if (!objs.length) continue;
      const pr = list.map(([n, v]) => add(`IFCPROPERTYSINGLEVALUE('${n}',$,${v},$)`));
      const ps = add(`IFCPROPERTYSET(${guid()},$,'${pname}',$,(${pr.map(i => '#' + i).join(',')}))`);
      add(`IFCRELDEFINESBYPROPERTIES(${guid()},$,$,$,(${objs.map(i => '#' + i).join(',')}),#${ps})`);
    }
    const text = "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');\n" +
      `FILE_NAME('${title}.ifc','2026-01-01T00:00:00',(''),(''),'','IFC Positioneren','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n` +
      L.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;\n';
    return enc.encode(text);
  }

  /* ---------- Solibri: classificaties (.classification) en ITO's (.ito) ----------
     Beide zijn Java-serialisatie (een .ito is een zip met daarin zo'n bestand). javaRead leest dat formaat
     in gewone objecten: { cls, f: velden, ann: extra gegevens }, arrays als { cls, arr }, enums als { cls, enum }. */
  function javaRead(buf) {
    const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let p = 0;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const u1 = () => b[p++], u2 = () => { const v = dv.getUint16(p); p += 2; return v; }, i4 = () => { const v = dv.getInt32(p); p += 4; return v; };
    const i8 = () => { const v = dv.getBigInt64(p); p += 8; return Number(v); }, f4 = () => { const v = dv.getFloat32(p); p += 4; return v; }, f8 = () => { const v = dv.getFloat64(p); p += 8; return v; };
    const utf = n => { let s = '', e = p + n; while (p < e) { const c = b[p++]; if (c < 0x80) s += String.fromCharCode(c); else if ((c & 0xe0) === 0xc0) s += String.fromCharCode(((c & 0x1f) << 6) | (b[p++] & 0x3f)); else { const c2 = b[p++], c3 = b[p++]; s += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f)); } } return s; };
    if (u2() !== 0xaced) throw new Error('Geen Solibri-bestand'); u2();
    const H = []; const nh = o => { H.push(o); return o; };
    function classDesc() {
      const t = u1();
      if (t === 0x70) return null; if (t === 0x71) return H[i4() - 0x7e0000];
      if (t === 0x7d) { const d = nh({ name: 'proxy', fields: [], flags: 2 }); const n = i4(); for (let k = 0; k < n; k++) utf(u2()); annotation(); d.sup = classDesc(); return d; }
      if (t !== 0x72) throw new Error('Onbekend Solibri-formaat');
      const name = utf(u2()); p += 8; const d = nh({ name }); d.flags = u1(); const n = u2(); d.fields = [];
      for (let k = 0; k < n; k++) { const tc = String.fromCharCode(u1()), fn = utf(u2()); let cn = null; if (tc === 'L' || tc === '[') cn = content(); d.fields.push({ tc, fn, cn }); }
      annotation(); d.sup = classDesc(); return d;
    }
    function annotation() { const out = []; for (;;) { const t = b[p]; if (t === 0x78) { p++; return out; } if (t === 0x77) { p++; const n = u1(); p += n; continue; } if (t === 0x7a) { p++; const n = i4(); p += n; continue; } out.push(content()); } }
    function prim(tc) { switch (tc) { case 'B': return (u1() << 24) >> 24; case 'C': return String.fromCharCode(u2()); case 'D': return f8(); case 'F': return f4(); case 'I': return i4(); case 'J': return i8(); case 'S': return (u2() << 16) >> 16; case 'Z': return !!u1(); default: return content(); } }
    function content() {
      const t = u1();
      switch (t) {
        case 0x70: return null;
        case 0x71: return H[i4() - 0x7e0000];
        case 0x74: return nh({ s: utf(u2()) });
        case 0x7c: return nh({ s: utf(i8()) });
        case 0x76: { const d = classDesc(); return nh({ cls: d && d.name, isClass: true }); }
        case 0x72: case 0x7d: p--; return classDesc();
        case 0x7e: { const d = classDesc(); const o = nh({ cls: d.name, enum: null }); o.enum = content(); return o; }
        case 0x75: { const d = classDesc(); const o = nh({ cls: d.name, arr: [] }); const n = i4(); const et = d.name[1]; for (let k = 0; k < n; k++) o.arr.push(prim(et === 'L' || et === '[' ? 'L' : et)); return o; }
        case 0x73: {
          const d = classDesc(); const o = nh({ cls: d.name, f: {}, ann: [] }); const chain = []; for (let c = d; c; c = c.sup) chain.unshift(c);
          for (const c of chain) {
            if (c.flags & 0x04) { o.ann.push(...annotation()); continue; }
            for (const fd of c.fields) o.f[fd.fn] = prim(fd.tc);
            if (c.flags & 0x01) o.ann.push(...annotation());
          }
          return o;
        }
        case 0x77: { const n = u1(); p += n; return content(); }
        case 0x79: H.length = 0; return content();
        default: throw new Error('Onbekend Solibri-formaat');
      }
    }
    const root = content(), seen = new Set();
    const fix = x => { if (!x || typeof x !== 'object') return x; if ('s' in x && Object.keys(x).length === 1) return x.s; if (seen.has(x)) return x; seen.add(x); for (const k of Object.keys(x)) x[k] = fix(x[k]); return x; };
    return fix(root);
  }
  const jVec = v => v && v.f && v.f.elementData ? v.f.elementData.arr.slice(0, v.f.elementCount) : [];
  const jShort = c => (c || '').split('.').pop();
  const jColour = mi => mi && mi.f && typeof mi.f.red === 'number' ? ((Math.round(mi.f.red * 255) << 16) | (Math.round(mi.f.green * 255) << 8) | Math.round(mi.f.blue * 255)) : -1;
  /* Een kolom (classificatie) of eigenschapsverwijzing (ITO) als { k: 'comp' | 'id' | 'ps' | 'cls', id, pset, prop }. */
  function solRef(r) {
    if (!r || !r.cls) return null;
    const c = jShort(r.cls);
    if (c === 'IdentificationPropertyReference') return { k: 'id', id: r.f.type && r.f.type.f ? r.f.type.f.ordinal : -1 };
    if (c === 'PropertySetPropertyReference' || c === 'ClassificationPropertyReference') return { k: 'ps', pset: r.f.propertySet || r.f.classificationName || '', prop: r.f.property || r.f.classificationName || '' };
    return { k: '?', c };
  }
  function solCol(c) {
    const t = jShort(c.cls);
    if (t === 'ComponentClassificationColumn') return { k: 'comp', name: c.f.name };
    const r = solRef(c.f.propertySetRef || c.f.propertyRef || c.f.propertyReference) || { k: '?' };
    r.name = c.f.name; return r;
  }
  /* .classification → { name, method (0 eerste, 1 meest specifieke, 2 alle passende regels), cols, rows: [{ p: patronen, name, col }], filters } */
  function solibriClassification(bytes) {
    const o = javaRead(bytes);
    if (!o || jShort(o.cls) !== 'Classification') throw new Error('Geen Solibri-classificatie');
    const F = o.f, cols = ((F.classificationColumns && F.classificationColumns.ann) || []).filter(x => x && x.cls).map(solCol);
    const colour = new Map();
    for (const r of jVec(F.defaultData)) { const a = jVec(r); if (typeof a[0] === 'string') colour.set(a[0], jColour(a[1])); }
    const rows = [];
    for (const r of jVec(F.data)) {
      const a = jVec(r); if (a.length < cols.length + 1) continue;
      const p = a.slice(0, cols.length).map(x => typeof x === 'string' ? x : x && x.cls ? jShort(x.cls) : '*');
      const name = a[cols.length]; if (typeof name !== 'string') continue;
      const col = jColour(a[cols.length + 1]);
      rows.push({ p, name, col: col >= 0 ? col : (colour.has(name) ? colour.get(name) : -1) });
      if (col >= 0 && !colour.has(name)) colour.set(name, col);
    }
    const filters = jVec(F.filters).map(fl => ({ state: fl.f.filterState && fl.f.filterState.enum, cls: jShort(fl.f.clazz && fl.f.clazz.cls), rel: !!(fl.f.propertyReference && /Relation/.test(fl.f.propertyReference.cls)) }));
    const method = F.classificationMethodOrdinal === 2 || F.isMultiName ? 2 : F.classificationMethodOrdinal === 1 ? 1 : F.useFirstMatchMethod === false ? 1 : 0;
    return { kind: 'classification', name: F.name || 'Classificatie', method, cols, rows, filters, colour, names: [...colour.keys()] };
  }

  /* .ito (het bestand in de zip) → { name, filters: [{ cls: classificatie, vals: [namen], ex: uitsluiten }], cols: [{ t, name, grp, sum, ... }] }
     t: 'comp' componentsoort, 'cls' classificatie (cls), 'id' identificatie (id: Solibri-nummer), 'mat' materiaal, 'q' hoeveelheid (q: Solibri-veldnaam),
     'ps' eigenschap (pset, prop), 'formula' Excel-formule, 'count' aantal, 'colour' kleur. */
  function solibriIto(bytes) {
    const o = javaRead(bytes);
    if (!o || jShort(o.cls) !== 'ItoSettings') throw new Error('Geen Solibri-ITO');
    const F = o.f, cols = [], filters = [];
    for (const c of ((F.columns && F.columns.ann) || []).filter(x => x && x.cls)) {
      const t = jShort(c.cls), f = c.f, b = { name: f.name || '', grp: !!f.isGrouping, sum: !!(f.operator && f.operator.enum === 'SUM') };
      if (t === 'ComponentTypeColumn') cols.push({ ...b, t: 'comp' });
      else if (t === 'ClassificationColumn') cols.push({ ...b, t: 'cls', cls: f.classification || f.name });
      else if (t === 'IdentificationTypeColumn') cols.push({ ...b, t: 'id', id: f.identificationType && f.identificationType.f ? f.identificationType.f.ordinal : -1 });
      else if (t === 'MaterialColumn') cols.push({ ...b, t: 'mat' });
      else if (t === 'PropertyColumn') cols.push({ ...b, t: 'q', q: String(f.fieldName || '').replace(/^IdentificationType\./, '') });
      else if (t === 'PropertySetColumn') cols.push(/^__FORMULA/.test(f.propertySetName || '') ? { ...b, t: 'formula', f: f.propertyName } : { ...b, t: 'ps', pset: f.propertySetName || '', prop: f.propertyName || '' });
      else if (t === 'CountColumn') cols.push({ ...b, t: 'count' });
      else if (t === 'CustomColorColumn') cols.push({ ...b, t: 'colour' });
      else cols.push({ ...b, t: '?', c: t });
    }
    for (const fl of jVec(F.filters)) {
      const r = fl && fl.f && fl.f.propertyReference; if (!r || !r.f) continue;
      const lst = (fl.ann || []).find(x => x && x.ann), vals = lst ? lst.ann.filter(v => typeof v === 'string') : [];
      filters.push({ cls: r.f.name || r.f.classificationName || r.f.propertySet || '', vals, ex: !!(fl.f.filterState && fl.f.filterState.enum === 'exclude'), ref: jShort(r.cls) });
    }
    return { kind: 'ito', name: F.name || 'ITO', items: !F.isPlainReport && !F.useGrouping, cols, filters };
  }

  /* Solibri-componentsoort per IFC-klasse: [klassenaam, weergavenaam]. Algemene installatieklassen (IFC2x3) krijgen de soort van hun type. */
  const SOL_COMP = {
    WALL: ['SWall', 'Wall'], WALLSTANDARDCASE: ['SWall', 'Wall'], WALLELEMENTEDCASE: ['SWall', 'Wall'], CURTAINWALL: ['SCurtainWall', 'Curtain Wall'],
    BEAM: ['SBeam', 'Beam'], BEAMSTANDARDCASE: ['SBeam', 'Beam'], COLUMN: ['SColumn', 'Column'], COLUMNSTANDARDCASE: ['SColumn', 'Column'], MEMBER: ['SBeam', 'Beam'], MEMBERSTANDARDCASE: ['SBeam', 'Beam'],
    SLAB: ['SSlab', 'Slab'], SLABSTANDARDCASE: ['SSlab', 'Slab'], SLABELEMENTEDCASE: ['SSlab', 'Slab'], ROOF: ['SRoof', 'Roof'], COVERING: ['SCovering', 'Covering'],
    DOOR: ['SDoor', 'Door'], DOORSTANDARDCASE: ['SDoor', 'Door'], WINDOW: ['SWindow', 'Window'], WINDOWSTANDARDCASE: ['SWindow', 'Window'],
    STAIR: ['SStair', 'Stair'], STAIRFLIGHT: ['SStair', 'Stair'], RAMP: ['SRamp', 'Ramp'], RAMPFLIGHT: ['SRamp', 'Ramp'], RAILING: ['SRailing', 'Railing'],
    PLATE: ['SPlate', 'Plate'], PILE: ['SPile', 'Pile'], FOOTING: ['SFooting', 'Footing'], FURNISHINGELEMENT: ['SFurniture', 'Furniture'], FURNITURE: ['SFurniture', 'Furniture'],
    BUILDINGELEMENTPROXY: ['SObject', 'Object'], ELEMENTASSEMBLY: ['SAssembly', 'Assembly'], TRANSPORTELEMENT: ['STransportElement', 'Transport Element'], SPACE: ['SSpace', 'Space'], OPENINGELEMENT: ['SOpening', 'Opening'],
    DUCTSEGMENT: ['SDuct', 'Duct'], DUCTFITTING: ['SDuctFitting', 'Duct Fitting'], PIPESEGMENT: ['SPipe', 'Pipe'], PIPEFITTING: ['SPipeFitting', 'Pipe Fitting'], FLOWSEGMENT: ['SFlowSegment', 'Flow Segment'],
    AIRTERMINAL: ['SAirTerminal', 'Air Terminal'], AIRTERMINALBOX: ['SAirTerminalBox', 'Air Terminal Box'], VALVE: ['SValve', 'Valve'], PUMP: ['SPump', 'Pump'], FAN: ['SFan', 'Fan'], DAMPER: ['SDamper', 'Damper'],
    LIGHTFIXTURE: ['SLightFixture', 'Light Fixture'], JUNCTIONBOX: ['SJunctionBox', 'Junction Box'], CABLECARRIERSEGMENT: ['SCableCarrier', 'Cable Carrier'], CABLECARRIERFITTING: ['SCableCarrierFitting', 'Cable Carrier Fitting'],
    SANITARYTERMINAL: ['SSanitaryTerminal', 'Sanitary Terminal'], WASTETERMINAL: ['SWasteTerminal', 'Waste Terminal'], FIRESUPPRESSIONTERMINAL: ['SFireSuppressionTerminal', 'Fire Suppression Terminal'],
    FLOWTERMINAL: ['SFlowTerminal', 'Flow Terminal'], SPACEHEATER: ['SSpaceHeater', 'Space Heater'], BOILER: ['SBoiler', 'Boiler'], HEATEXCHANGER: ['SHeatExchanger', 'Heat Exchanger'],
    AIRTOAIRHEATRECOVERY: ['SAirToAirHeatRecovery', 'Air To Air Heat Recovery'], DUCTSILENCER: ['SDuctSilencer', 'Duct Silencer'], FLOWMETER: ['SFlowMeter', 'Flow Meter'],
    ELECTRICAPPLIANCE: ['SElectricAppliance', 'Electric Appliance'], ENERGYCONVERSIONDEVICE: ['SEnergyConversionDevice', 'Energy Conversion Device'], DISCRETEACCESSORY: ['SDiscreteAccessory', 'Discrete Accessory'],
    DISTRIBUTIONELEMENT: ['SDistributionElement', 'Distribution Element'], FLOWFITTING: ['SFlowFitting', 'Flow Fitting'], FLOWCONTROLLER: ['SFlowController', 'Flow Controller'], FLOWMOVINGDEVICE: ['SFlowMovingDevice', 'Flow Moving Device']
  };
  const SOL_GENERIC = /^(FLOWTERMINAL|FLOWSEGMENT|FLOWFITTING|FLOWCONTROLLER|FLOWMOVINGDEVICE|ENERGYCONVERSIONDEVICE|DISTRIBUTIONELEMENT|DISTRIBUTIONFLOWELEMENT|FLOWSTORAGEDEVICE|FLOWTREATMENTDEVICE|DISTRIBUTIONCONTROLELEMENT)$/;

  /* Waarde van een IFC-eigenschap als tekst zoals Solibri hem toont (True/False, getallen zonder overbodige punt). */
  function solVal(a) {
    if (!a || a === '$' || a === '*') return null;
    const mm = /^[A-Z0-9_]+\s*\(([\s\S]*)\)$/.exec(a); let v = (mm ? mm[1] : a).trim();
    if (v[0] === "'") return unq(v);
    if (v === '.T.') return 'True'; if (v === '.F.') return 'False'; if (v === '.U.') return 'Unknown';
    if (/^\.[A-Z0-9_]+\.$/.test(v)) return v.slice(1, -1);
    if (/^[-+]?[0-9.]+(E[-+]?[0-9]+)?$/i.test(v)) { const x = parseFloat(v); return isFinite(x) ? String(+x.toPrecision(12)) : v; }
    return v;
  }
  function matNames(m, mid, out, depth) {
    if (!mid || depth > 5) return;
    const e = entity(m, mid); if (!e) return;
    if (e.type === 'IFCMATERIAL') { const n = unq(e.args[0]); if (n && !out.includes(n)) out.push(n); return; }
    let next = [];
    if (e.type === 'IFCMATERIALLAYERSETUSAGE' || e.type === 'IFCMATERIALPROFILESETUSAGE') next = [ref(e.args[0])];
    else if (e.type === 'IFCMATERIALLAYERSET' || e.type === 'IFCMATERIALLIST') next = refs(e.args[0]);
    else if (e.type === 'IFCMATERIALLAYER') next = [ref(e.args[0])];
    else if (e.type === 'IFCMATERIALCONSTITUENTSET' || e.type === 'IFCMATERIALPROFILESET') next = refs(e.args[2]);
    else if (e.type === 'IFCMATERIALCONSTITUENT' || e.type === 'IFCMATERIALPROFILE') next = [ref(e.args[2])];
    for (const n of next) matNames(m, n, out, depth + 1);
  }
  /* Per object de gegevens waar Solibri-regels naar kijken. Eén keer per model opgebouwd (m.solData). */
  function solData(m) {
    if (m.solData) return m.solData;
    const R = relIndex(m), L = look(m), T = tree(m), cls = classes(m), N = m.prodIds.length;
    const typeName = new Map(), matMemo = new Map(), psMemo = new Map();
    const mats = mid => { if (!mid) return ''; if (matMemo.has(mid)) return matMemo.get(mid); const o = []; matNames(m, mid, o, 0); const s = o.join(', '); matMemo.set(mid, s); return s; };
    const pset = id => {
      if (psMemo.has(id)) return psMemo.get(id);
      const e = entity(m, id); let r = null;
      if (e && (e.type === 'IFCPROPERTYSET' || e.type === 'IFCELEMENTQUANTITY')) {
        r = { name: unq(e.args[2]), props: new Map() };
        for (const pid of refs(e.args[e.type === 'IFCPROPERTYSET' ? 4 : 5])) {
          const p = entity(m, pid); if (!p) continue;
          const n = unq(p.args[0]); let v = null;
          if (p.type === 'IFCPROPERTYSINGLEVALUE') v = solVal(p.args[2]);
          else if (p.type === 'IFCPROPERTYENUMERATEDVALUE') { const a = p.args[1] || ''; v = a.startsWith('(') ? splitArgs(a.slice(1, -1)).map(solVal).filter(x => x != null).join(', ') : solVal(a); }
          else if (/^IFCQUANTITY/.test(p.type)) v = solVal(p.args[3]);
          if (n && v != null) r.props.set(n, v);
        }
      }
      psMemo.set(id, r); return r;
    };
    // onderdelen van een samenstelling: de samenstelling zelf telt dan niet mee (Solibri-filter "decomposes")
    const isWhole = new Set(); for (const [o, c] of R.inStruct) if (c < 0) isWhole.add(-c);
    const out = new Array(N);
    for (let i = 0; i < N; i++) {
      const pid = m.prodIds[i], e = entity(m, pid); if (!e) { out[i] = null; continue; }
      const t = e.type.replace(/^IFC/, ''), tid = R.typeOf.get(pid);
      let te = null; if (tid) { te = typeName.get(tid); if (te === undefined) { const x = entity(m, tid); te = x ? { name: unq(x.args[2]), type: x.type, psets: refs(x.args[5]) } : null; typeName.set(tid, te); } }
      let ct = t;
      if (SOL_GENERIC.test(t) && te) { const tt = te.type.replace(/^IFC|TYPE$/g, ''); if (SOL_COMP[tt]) ct = tt; }
      if (t === 'COVERING' && /CEILING/.test(e.args[8] || '')) ct = 'CEILING';
      const comp = ct === 'CEILING' ? ['SCeiling', 'Suspended Ceiling'] : (SOL_COMP[ct] || ['SObject', 'Object']);
      const ps = [];
      for (const id of R.props.get(pid) || []) { const s = pset(id); if (s) ps.push(s); }
      if (te) for (const id of te.psets) { const s = pset(id); if (s && !ps.some(x => x.name === s.name)) ps.push(s); }
      // classificaties: Solibri toont ze als eigenschappenset met de naam van het classificatiesysteem
      for (const k of cls[i] || []) { const [sys, code, name] = k.split('\u0001'); const sn = sys || 'Undefined'; let s = ps.find(x => x.cls && x.name === sn); if (!s) ps.push(s = { name: sn, props: new Map(), cls: true }); const v = code || name; const old = s.props.get(sn); s.props.set(sn, old ? old + '\u0002' + v : v); }
      out[i] = { ifc: e.type, comp, compAll: [...comp, 'Entity', 'SEntity'], whole: isWhole.has(pid), name: unq(e.args[2]), type: te ? te.name : unq(e.args[4]), floor: T.st[i] >= 0 ? T.storeys[T.st[i]].name : '',
        mat: mats(L.matOf.get(pid)) || (tid ? mats(L.matOf.get(tid)) : ''), desc: unq(e.args[3]), tag: e.args.length > 7 ? unq(e.args[7]) : '', guid: unq(e.args[0]), ps };
    }
    return (m.solData = out);
  }
  const SOL_ID = { 0: 'model', 1: 'type', 2: 'floor', 3: 'desc', 4: 'name', 5: 'tag', 6: 'guid', 35: 'mat' };
  const globRx = new Map();
  function glob(p) {
    let r = globRx.get(p); if (r) return r;
    r = new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[\\s\\S]*').replace(/\?/g, '[\\s\\S]') + '$', 'i');
    globRx.set(p, r); return r;
  }
  /* Waarde(n) van één kolom voor één object (array; leeg = ontbreekt). res: uitkomsten van andere classificaties op naam. */
  function solColVal(d, col, model, res) {
    if (col.k === 'comp') return d.compAll;
    if (col.k === 'id') { const f = SOL_ID[col.id]; return [f === 'model' ? model : f ? d[f] || '' : '']; }
    if (col.k === 'ps') {
      if (res && res.has(col.pset)) { const v = res.get(col.pset); return v ? (Array.isArray(v) ? v : [v]) : []; }
      const rx = /[*?]/.test(col.pset) ? glob(col.pset) : null, out = [];
      for (const s of d.ps) if (rx ? rx.test(s.name) : s.name === col.pset) { const v = s.props.get(col.prop); if (v != null) out.push(...String(v).split('\u0002')); }
      return out;
    }
    return [];
  }
  /* Naam van een passende regel. '=A' is de componentsoort, '=1', '=2' … de waarde in die kolom. */
  function solName(row, rx, vals, d) {
    const n = row.name;
    if (n[0] !== '=') return n;
    if (n === '=A') return d.comp[1];
    const c = parseInt(n.slice(1), 10) - 1, v = vals[c]; if (!v || !v.length) return null;
    if (rx[c]) { for (const x of v) if (rx[c].test(x)) return x; }
    return v[0];
  }
  /* Past classificatie C toe op model m. lookup(naam) geeft een andere classificatie (voor kolommen die naar een classificatie verwijzen).
     Geeft per object de naam (method 0/1) of lijst namen (method 2), of null. Objecten met dezelfde waarden worden samen beoordeeld. */
  function solibriClassify(m, C, model, lookup, memo) {
    memo = memo || new Map();
    if (memo.has(C.name)) return memo.get(C.name);
    memo.set(C.name, null);   // tegen kringverwijzingen
    const D = solData(m), N = D.length, res = new Array(N).fill(null);
    // uitkomsten van classificaties waar deze naar verwijst
    const deps = new Map();
    for (const col of C.cols) if (col.k === 'ps') { const o = lookup && lookup(col.pset); if (o && o !== C) deps.set(col.pset, solibriClassify(m, o, model, lookup, memo)); else if (memo.get(col.pset)) deps.set(col.pset, memo.get(col.pset)); }
    const excl = new Set(C.filters.filter(f => f.state !== 'include' && !f.rel).map(f => f.cls)), noWhole = C.filters.some(f => f.state === 'exclude' && f.rel);
    const cache = new Map(), rowRx = C.rows.map(r => r.p.map((p, c) => p === '*' || (C.cols[c].k === 'comp' && /^S?Entity$/.test(p)) ? null : glob(p)));
    // methode 1: de meest specifieke passende regel (meeste voorwaarden, dan de langste); bij gelijkspel de bovenste
    const spec = rowRx.map((rx, k) => rx.reduce((a, x, c) => a + (x ? 1000 + C.rows[k].p[c].replace(/[*?]/g, '').length : 0), 0));
    for (let i = 0; i < N; i++) {
      const d = D[i]; if (!d || excl.has(d.comp[0]) || (noWhole && d.whole)) continue;
      const dv = new Map(); for (const [k, v] of deps) dv.set(k, v[i]);
      const vals = C.cols.map(c => solColVal(d, c, model, dv));
      const key = d.comp[1] + '\u0001' + vals.map(v => v.join('\u0002')).join('\u0001');
      let r = cache.get(key);
      if (r === undefined) {
        r = C.method === 2 ? [] : null; let best = -1;
        for (let k = 0; k < C.rows.length; k++) {
          const rx = rowRx[k]; let ok = true;
          // ontbrekende waarde: alleen '*' past; de regel moet wel minstens één aanwezige waarde of echte voorwaarde hebben
          let any = false;
          for (let c = 0; c < rx.length && ok; c++) { const v = vals[c]; if (v.length) any = true; if (!rx[c]) continue; any = true; ok = false; for (const x of v) if (rx[c].test(x)) { ok = true; break; } }
          if (!ok || !any) continue;
          const n = solName(C.rows[k], rx, vals, d);
          if (!n) continue;
          if (C.method === 0) { r = n; break; }
          if (C.method === 1) { if (best < spec[k]) { best = spec[k]; r = n; } } else if (!r.includes(n)) r.push(n);
        }
        if (C.method === 2 && !r.length) r = null;
        cache.set(key, r);
      }
      res[i] = r;
    }
    memo.set(C.name, res); return res;
  }

  return { load, split, geometry, featureEdges, coverByBox, setCoding, triangulate, csg, look, tree, findProp, propCatalog, propValues, ilsData, propPresence, colourExport, idsCheck, sameType, discInfo, quantities, dims, systems, sysCode, sysColours, colTable, classes, georef, guids, sysAbbr, abbrColours, abbrTable: () => Object.entries(ABBR_COL), javaRead, solibriClassification, solibriIto, solibriClassify, solData, info, filter, exportSingle, merge, mergeBase, mergeOther, maxIdAfter, zipBlob, check, zip, demo, unitName, IDENT };
})();
if (typeof module !== 'undefined') module.exports = IFC;
