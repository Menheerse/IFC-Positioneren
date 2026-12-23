/* Vergelijkt twee IFC-modellen per object: oud (A) en nieuw (B). Koppelt op GlobalId en daarna, als dat aan staat, op klasse + Tag
 * (zoals het ElementId van Revit). Vereist lezer.js; voor de 3D-weergave ook geom.js.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, L = node ? require('./lezer.js') : root.IfcLezer, { num, sval, plain, DERIVED } = L;
  const Geo = () => node ? require('./geom.js') : root.IfcGeom;
  const SOORT = ['Attributen', 'Klasse', 'Type', 'Eigenschappen', 'Classificatie', 'Materiaal', 'Bouwlaag', 'Positie', 'Geometrie'];
  const LIMIT = 100000, MAXCH = 60;
  const fmt = x => { if (!isFinite(x)) return String(x); const r = +x.toPrecision(10); return String(Math.abs(r) < 1e-9 ? 0 : r); };
  const uniq = a => a.filter((v, i) => v && a.indexOf(v) === i);
  const same = (x, y) => x === y || (isFinite(x) && isFinite(y) && x !== '' && y !== '' && x != null && y != null && Math.abs(x - y) <= 1e-6 * Math.max(1, Math.abs(x)));

  /* Eén model: gegevens van een object, pas opgezocht als ze nodig zijn. */
  function side(m, opts, prog) {
    const R = m.rel(), ls = m.lengthScale(), abs = new Map(), psC = new Map(), old = m.skey === 'IFC2X3';
    const nrm = v => { const l = Math.hypot(v[0], v[1], v[2] || 0) || 1; return [v[0] / l, v[1] / l, (v[2] || 0) / l]; }, I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    function mat(ax) {
      if (!ax) return I;
      const loc = m.ref(m.get(ax, 'Location')), c = loc ? m.coords(loc) || [0, 0, 0] : [0, 0, 0], D = a => { const d = m.ref(m.get(ax, a)); return d ? (m.get(d, 'DirectionRatios') || []).map(num) : null; };
      const d3 = ax.n === 'IfcAxis2Placement3D', z = nrm(d3 && D('Axis') || [0, 0, 1]); let x = D('RefDirection') || (Math.abs(z[0]) < 0.99999 ? [1, 0, 0] : [0, 0, 1]);
      if (!d3) x = [x[0], x[1], 0];
      const t = x[0] * z[0] + x[1] * z[1] + (x[2] || 0) * z[2]; x = nrm([x[0] - t * z[0], x[1] - t * z[1], (x[2] || 0) - t * z[2]]);
      const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
      return [x[0], y[0], z[0], c[0] || 0, x[1], y[1], z[1], c[1] || 0, x[2], y[2], z[2], c[2] || 0];
    }
    const mul = (A, B) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o.push(A[i * 4] * B[j] + A[i * 4 + 1] * B[4 + j] + A[i * 4 + 2] * B[8 + j] + (j === 3 ? A[i * 4 + 3] : 0)); return o; };
    function place(pl, d) {
      if (!pl || d > 60) return I; let r = abs.get(pl.id); if (r) return r;
      const rel = pl.n === 'IfcLocalPlacement' ? 'RelativePlacement' : pl.n === 'IfcLinearPlacement' && m.get(pl, 'CartesianPosition') ? 'CartesianPosition' : null;
      r = rel ? mul(place(m.ref(m.get(pl, 'PlacementRelTo')), d + 1), mat(m.ref(m.get(pl, rel)))) : I; abs.set(pl.id, r); return r;
    }
    const first = (M, id) => { const l = M.get(id); return l ? l[0] : 0; };
    const S = {
      m, ls,
      pos(e) { const p = m.get(e, 'ObjectPlacement'); if (!p) return null; const M = place(m.ref(p), 0); return { p: [M[3] * ls, M[7] * ls, M[11] * ls], r: [M[0], M[4], M[8], M[2], M[6], M[10]] }; },
      storey(e) {
        for (let cur = e.id, g = 0; cur && g++ < 50;) {
          const c = first(R.contained, cur);
          if (c) { for (let x = c, h = 0; x && h++ < 50; x = first(R.parent, x)) { const s = m.inst(x); if (m.isA(s, 'IfcBuildingStorey') || (m.has('IfcFacilityPart') && m.isA(s, 'IfcFacilityPart'))) return m.str(s, 'Name') || '#' + x; } const s = m.inst(c); return m.str(s, 'Name') || s.n; }
          cur = first(R.parent, cur) || first(R.nest, cur) || first(R.voids, cur);
        }
        return '';
      },
      classif(e) {
        const out = [], t = m.typeOf(e);
        for (const id of [e.id, t && t.id]) for (const c of (id && R.cls.get(id)) || []) {
          const x = m.inst(c); if (!x) continue; const ref = m.isA(x, 'IfcClassificationReference'); let src = ref ? m.ref(m.get(x, 'ReferencedSource')) : null;
          for (let g = 0; src && m.isA(src, 'IfcClassificationReference') && g++ < 20;) src = m.ref(m.get(src, 'ReferencedSource'));
          const sys = src ? m.str(src, 'Name') : ''; out.push((sys ? sys + ' ' : '') + ((ref && m.str(x, old ? 'ItemReference' : 'Identification')) || m.str(x, 'Name') || ''));
        }
        return uniq(out).sort().join('; ');
      },
      mat(e) {
        const names = [], mm = x => { const t = num(m.get(x, 'LayerThickness')); return isFinite(t) ? ' ' + fmt(t * ls * 1000) + ' mm' : ''; };
        const walk = (x, d) => {
          if (!x || d > 10) return; const each = a => { for (const y of m.refs(m.get(x, a))) walk(y, d + 1); };
          if (x.n === 'IfcMaterial') names.push(m.str(x, 'Name')); else if (x.n === 'IfcMaterialList') each('Materials');
          else if (x.n === 'IfcMaterialLayerSetUsage') walk(m.ref(m.get(x, 'ForLayerSet')), d + 1); else if (/^IfcMaterialProfileSetUsage/.test(x.n)) walk(m.ref(m.get(x, 'ForProfileSet')), d + 1);
          else if (x.n === 'IfcMaterialLayerSet') each('MaterialLayers'); else if (x.n === 'IfcMaterialProfileSet') each('MaterialProfiles'); else if (x.n === 'IfcMaterialConstituentSet') each('MaterialConstituents');
          else if (m.isA(x, 'IfcMaterialLayer')) { const y = m.ref(m.get(x, 'Material')); names.push({ s: (y ? m.str(y, 'Name') : '?') + mm(x) }); } else walk(m.ref(m.get(x, 'Material')), d + 1);
        };
        const t = m.typeOf(e); for (const id of R.mat.get(e.id) || (t && R.mat.get(t.id)) || []) walk(m.inst(id), 0);
        return names.filter((v, i) => v && (v.s || names.indexOf(v) === i)).map(v => v.s || v).join('; ');   // gelijke lagen tellen elk mee
      },
      type(e) { const t = m.typeOf(e); return t ? t.n + ': ' + (m.str(t, 'Name') || '') : ''; },
      attr(e) {
        const o = {}; for (const k of ['Name', 'Description', 'ObjectType', 'Tag', 'LongName']) { const v = m.get(e, k); if (v !== undefined) o[k] = sval(v) || ''; }
        const pre = (x, own) => { const p = m.get(x, 'PredefinedType'); return p && p.e && p.e !== 'NOTDEFINED' ? (p.e === 'USERDEFINED' ? m.str(x, own) || 'USERDEFINED' : p.e) : ''; }, t = m.typeOf(e);
        o.PredefinedType = pre(e, 'ObjectType') || (t ? pre(t, 'ElementType') : ''); return o;
      },
      pset(id) {   // één set: [naam, waarde], onthouden omdat sets vaak gedeeld zijn
        let L = psC.get(id); if (L) return L; L = []; if (psC.size > 50000) psC.clear();
        const ps = m.inst(id), pn = ps ? m.str(ps, 'Name') || ps.n : '', str = v => v == null ? null : Array.isArray(v) ? v.map(str).join(', ') : typeof v === 'number' ? fmt(v) : typeof v === 'boolean' ? (v ? 'True' : 'False') : String(v);
        const add = (list, pre, d) => { for (const p of list) {
          const k = pre + m.str(p, 'Name'), g = a => plain(m.get(p, a));
          if (p.n === 'IfcComplexProperty' && d < 5) add(m.refs(m.get(p, 'HasProperties')), k + '.', d + 1);
          else if (p.n === 'IfcPhysicalComplexQuantity' && d < 5) add(m.refs(m.get(p, 'HasQuantities')), k + '.', d + 1);
          else if (m.isA(p, 'IfcPhysicalSimpleQuantity')) { const v = num(p.args[3]); L.push([k, isFinite(v) ? fmt(v) : null]); }
          else if (p.n === 'IfcPropertyTableValue') L.push([k, str(g('DefiningValues')) + ' → ' + str(g('DefinedValues'))]);
          else L.push([k, p.n === 'IfcPropertySingleValue' ? str(g('NominalValue')) : p.n === 'IfcPropertyEnumeratedValue' ? str(g('EnumerationValues')) : p.n === 'IfcPropertyListValue' ? str(g('ListValues')) : p.n === 'IfcPropertyBoundedValue' ? str(g('LowerBoundValue')) + ' … ' + str(g('UpperBoundValue')) : p.n]);
        } };
        if (ps) { if (m.isA(ps, 'IfcPropertySet')) add(m.refs(m.get(ps, 'HasProperties')), pn + '.', 0); else if (m.isA(ps, 'IfcElementQuantity')) add(m.refs(m.get(ps, 'Quantities')), pn + '.', 0); }
        psC.set(id, L); return L;
      },
      props(e) {   // eigen sets gaan voor die van het type
        const o = new Map(), t = m.typeOf(e), refs = v => Array.isArray(v) ? v.map(x => x.r) : [];
        for (const id of [...(R.psets.get(e.id) || []), ...(t ? [...refs(m.get(t, 'HasPropertySets')), ...(R.psets.get(t.id) || [])] : [])]) for (const [k, v] of S.pset(id)) if (!o.has(k)) o.set(k, v);
        return o;
      },
      reps(e) { const pr = m.ref(m.get(e, 'Representation')), o = new Map(); for (const r of pr ? m.refs(m.get(pr, 'Representations')) : []) o.set(m.str(r, 'RepresentationIdentifier') || '?', r); return o; },
    };
    // lijst met objecten
    const recs = new Map(), byTag = new Map(), all = m.ids('IfcProduct').length; let total = 0, dup = 0, noGid = 0, seen = 0;
    m.of('IfcProduct').forEach(e => { if (++seen % 200 === 0 && prog) prog(seen / all);
      if (!opts.openings && m.isA(e, 'IfcFeatureElement')) return; if (m.has('IfcPort') && m.isA(e, 'IfcPort')) return;
      total++; const gid = sval(e.args[0]); if (!gid) { noGid++; return; } if (recs.has(gid)) { dup++; return; }
      const tag = m.str(e, 'Tag') || '', r = { id: e.id, gid, cls: e.n, name: m.str(e, 'Name') || '', tag }; recs.set(gid, r);
      if (tag) { const k = e.n + '|' + tag, l = byTag.get(k); if (l) l.push(r); else byTag.set(k, [r]); }
    });
    return Object.assign(S, { recs, byTag, total, dup, noGid });
  }

  /* Zelfde vorm? Loopt beide vormen tegelijk door, los van de regelnummers. Lengtes mogen 0,1 mm afwijken, andere getallen 0,00001. */
  function shapes(A, B) {
    const a = A.m, b = B.m, memo = new Map(), NOLEN = /Angle|Scale|Slope|Index|Knot|Multiplicit|Weight|Degree|Ratio/, SHARED = /MAP$|SHELL$|FACESET$|PROFILEDEF|LIST[23]D$|BREP$|SOLID$/;
    const val = (x, y, len, d) => {
      if (x === y) return true; if (x == null || y == null) return false;
      if (x === DERIVED || y === DERIVED) return x === y;
      if (Array.isArray(x)) { if (!Array.isArray(y) || x.length !== y.length) return false; for (let i = 0; i < x.length; i++) if (!val(x[i], y[i], len, d)) return false; return true; }
      if (x.r !== undefined) return y.r !== undefined && ent(x.r, y.r, d + 1);
      if (x.n !== undefined) return y.n !== undefined && (len ? Math.abs(x.n * A.ls - y.n * B.ls) <= 1.0001e-4 : Math.abs(x.n - y.n) <= 1e-5);
      if (x.t !== undefined) return x.t === y.t && val(x.v, y.v, len && x.t !== 'IFCPARAMETERVALUE', d);
      return x.s === y.s && x.e === y.e && x.b === y.b;
    };
    /* Snelle weg: loopt de bytes van beide regels tegelijk langs en volgt de verwijzingen. 1 = gelijk, 0 = anders (in een verwijzing),
       -1 = de tekst wijkt af, dan beslist de vergelijking op waarde hieronder. Scheelt bij gelijke vormen bijna al het inlezen. */
    const ba = a.b, bb = b.b, fast = A.ls === B.ls;
    function quick(i, j, d) {
      let p = a.start[i], q = b.start[j], str = false; if (!p || !q || d > 200) return -1;
      for (;;) {
        const c = ba[p]; if (c !== bb[q]) return -1;
        if (c === 39) str = !str;
        else if (!str) {
          if (c === 59) return 1;
          if (c === 35) { let r = 0, t = 0; p++; q++; while (ba[p] >= 48 && ba[p] <= 57) r = r * 10 + ba[p++] - 48; while (bb[q] >= 48 && bb[q] <= 57) t = t * 10 + bb[q++] - 48; if (!ent(r, t, d + 1)) return 0; continue; }
        }
        p++; q++;
      }
    }
    function ent(i, j, d) {
      if (fast) { const key = d < 4 ? i + '|' + j : null, k = key ? memo.get(key) : undefined; if (k !== undefined) return k; if (key) memo.set(key, true); const f = quick(i, j, d); if (f >= 0) { if (key) memo.set(key, !!f); return !!f; } if (key) memo.delete(key); }
      const x = a.inst(i, true), y = b.inst(j, true); if (!x || !y) return !x && !y; if (x.type !== y.type || d > 200) return false;
      const key = SHARED.test(x.type) ? i + '|' + j : null; if (key) { const k = memo.get(key); if (k !== undefined) return k; memo.set(key, true); }
      let ok = x.args.length === y.args.length;
      if (ok && x.type === 'IFCDIRECTION') { const n = v => { const c = v.args[0].map(num), l = Math.hypot(...c) || 1; return c.map(q => q / l); }, p = n(x), q = n(y); ok = p.length === q.length && p.every((v, k) => Math.abs(v - q[k]) <= 1e-5); }
      else if (ok) { const N = x.n ? a.S.names(x.n) : []; for (let k = 0; ok && k < x.args.length; k++) ok = val(x.args[k], y.args[k], !NOLEN.test(N[k] || ''), d); }
      if (key) memo.set(key, ok); return ok;
    }
    return (r, s) => {
      if (a.str(r, 'RepresentationType') !== b.str(s, 'RepresentationType')) return false;
      const x = (a.get(r, 'Items') || []).map(v => v.r), y = (b.get(s, 'Items') || []).map(v => v.r); if (x.length !== y.length) return false;
      let k = 0; while (k < x.length && ent(x[k], y[k], 0)) k++; if (k === x.length) return true; if (x.length > 60) return false;
      const rest = y.slice(k); for (const i of x.slice(k)) { const q = rest.findIndex(j => ent(i, j, 0)); if (q < 0) return false; rest.splice(q, 1); } return true;   // andere volgorde mag
    };
  }

  const deg = r => Math.round(Math.atan2(r[1], r[0]) * 1800 / Math.PI) / 10, m3 = p => p.map(v => (Math.round(v * 1000) / 1000).toFixed(3)).join(', ');
  function differ(A, B, opts) {
    const ign = opts.ignore || {}, tol = Math.max(0.001, +opts.posTol || 0) / 1000 + 1e-9, ax = opts.axes || {}, shape = ign.Geometrie ? null : shapes(A, B);
    const sh = opts.corr || [0, 0, 0];   // verschuiving van het hele model (m), al vastgesteld
    return (ra, rb) => {
      const ch = [], x = A.m.inst(ra.id), y = B.m.inst(rb.id), add = (cat, key, p, q) => { if (!ign[cat]) ch.push({ cat, key, a: p == null || p === '' ? '—' : String(p), b: q == null || q === '' ? '—' : String(q) }); };
      if (ra.cls !== rb.cls) add('Klasse', 'IFC-klasse', ra.cls, rb.cls);
      if (!ign.Attributen) { if (ra.gid !== rb.gid) add('Attributen', 'GlobalId', ra.gid, rb.gid); const p = A.attr(x), q = B.attr(y); for (const k in p) if (k in q && (k === 'PredefinedType' ? p[k].toUpperCase() !== q[k].toUpperCase() : p[k] !== q[k])) add('Attributen', k, p[k], q[k]); }
      for (const [cat, f, key] of [['Type', 'type', 'Type-object'], ['Bouwlaag', 'storey', 'Bouwlaag'], ['Classificatie', 'classif', 'Classificatie'], ['Materiaal', 'mat', 'Materiaal']]) if (!ign[cat]) { const p = A[f](x), q = B[f](y); if (p !== q) add(cat, key, p, q); }
      if (!ign.Eigenschappen) { const p = A.props(x), q = B.props(y), keys = [...p.keys()]; for (const k of q.keys()) if (!p.has(k)) keys.push(k); for (const k of keys.sort()) { const v = p.get(k), w = q.get(k); if (!same(v, w)) add('Eigenschappen', k, p.has(k) ? v : '(ontbreekt)', q.has(k) ? w : '(ontbreekt)'); } }
      const p = A.pos(x), q = B.pos(y);
      if (p && q) {
        const d = [0, 1, 2].map(k => q.p[k] - p.p[k] - sh[k]);
        if (!ign.Positie) {
          const l = Math.hypot(...['x', 'y', 'z'].map((k, i) => ax[k] === false ? 0 : d[i]));
          if (l > tol) add('Positie', 'Verplaatst ' + fmt(l < 0.01 ? Math.round(l * 1e4) / 10 : Math.round(l * 1000)) + ' mm', m3(p.p.map((v, k) => v + sh[k])), m3(q.p));
          if (opts.rotation !== false && p.r.some((v, i) => Math.abs(v - q.r[i]) > 1e-4)) { let g = Math.round((deg(q.r) - deg(p.r)) * 10) / 10; if (g > 180) g -= 360; else if (g <= -180) g += 360; add('Positie', 'Gedraaid', 'richting ' + deg(p.r) + '°', 'richting ' + deg(q.r) + '°' + (g ? ' (' + (g > 0 ? '+' : '') + fmt(g) + '°)' : ' (gekanteld)')); }
        }
      } else if (!p !== !q) add('Positie', 'Plaatsing', p ? 'aanwezig' : 'geen', q ? 'aanwezig' : 'geen');
      if (shape) { const g = A.reps(x), h = B.reps(y); for (const k of new Set([...g.keys(), ...h.keys()])) { const r = g.get(k), s = h.get(k); if (r && s ? !shape(r, s) : true) add('Geometrie', 'Vorm (' + k + ')', r ? A.m.str(r, 'RepresentationType') || 'aanwezig' : '(geen)', s ? (B.m.str(s, 'RepresentationType') || 'aanwezig') + (r ? ' (gewijzigd)' : '') : '(geen)'); } }
      return ch;
    };
  }

  /* Driehoeken voor de 3D-weergave: alles van B, plus de verwijderde en de oude versie van gewijzigde objecten uit A. */
  function mesh(A, B, items, say, cap, sh) {
    const gA = Geo().createGeometry(A.m), gB = Geo().createGeometry(B.m), byA = new Map(), byB = new Map(), objs = [];
    items.forEach((it, i) => { if (it.ida) byA.set(it.ida, i); if (it.idb) byB.set(it.idb, i); });
    const O = [B, gB, A, gA], org = []; for (let k = 0; k < 4 && !org.length; k += 2) for (const r of O[k].recs.values()) { const o = O[k + 1].origin(O[k].m.inst(r.id)); if (o) org.push(o); }
    if (org.length && !B.recs.size) for (const o of org) for (let k = 0; k < 3; k++) o[k] += sh[k];
    const off = [0, 1, 2].map(k => { const v = org.map(o => o[k]).sort((a, b) => a - b); return v.length ? Math.round(v[v.length >> 1]) : 0; });
    let pos = new Float32Array(1 << 20), oid = new Uint32Array(1 << 18), nv = 0, noGeom = 0, cut = false, n = 0; const tot = B.recs.size + items.length;
    const add = (side, S, g, r, s, item) => {
      if (++n % 20 === 0) say('3D-weergave opbouwen', n / tot); if (cut) return;
      const tri = g.product(S.m.inst(r.id)); if (!tri) { noGeom++; return; }
      const vc = tri.length / 3; if (nv + vc > cap) { cut = true; return; }
      while ((nv + vc) * 3 > pos.length) { const q = new Float32Array(pos.length * 2); q.set(pos); pos = q; } while (nv + vc > oid.length) { const q = new Uint32Array(oid.length * 2); q.set(oid); oid = q; }
      const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < tri.length; i++) { const k = i % 3, v = tri[i] - off[k] + (side === 'a' ? sh[k] : 0); pos[nv * 3 + i] = v; if (v < bb[k]) bb[k] = v; if (v > bb[k + 3]) bb[k + 3] = v; }
      oid.fill(objs.length, nv, nv + vc); nv += vc; objs.push({ side, s, item, cls: r.cls, name: r.name, gid: r.gid, bb });
    };
    for (const r of B.recs.values()) { const i = byB.get(r.id); add('b', B, gB, r, i === undefined ? 'same' : items[i].s, i === undefined ? -1 : i); }
    for (const r of A.recs.values()) { const i = byA.get(r.id); if (i !== undefined) add('a', A, gA, r, items[i].s === 'removed' ? 'removed' : 'old', i); }
    return { pos: pos.slice(0, nv * 3), oid: oid.slice(0, nv), objs, offset: off, noGeom, truncated: cut };
  }

  function compare(bufA, bufB, defs, opts, say) {
    opts = opts || {}; say = say || (() => {}); const t0 = Date.now();
    /* Voortgang: elk onderdeel krijgt een vast deel van de balk, naar hoe lang het bij zware modellen duurt. Hooguit 10 meldingen per seconde. */
    const v3 = opts.view !== false, K = v3 ? .72 : 1, share = bufA.length / ((bufA.length + bufB.length) || 1), Z = { lees: .3 * K, plaats: .4 * K, object: .98 * K, beeld: .99 }; let last = -1e9, lastP = 0;
    const part = (from, to) => (s, f, extra) => { const now = Date.now(), p = Math.max(lastP, from + (to - from) * Math.min(1, f)); if (f > 0 && now - last < 100) return; last = now; lastP = p; say(s, p, extra || ''); };
    const read = (b, w, p) => { p(w + ' inlezen', 0); try { return side(new L.Model(b, defs, f => p(w + ' inlezen', f * .8)), opts, f => p(w + ' inlezen', .8 + f * .2)); } catch (e) { throw new Error(w + ': ' + e.message); } };
    const A = read(bufA, 'Oud model', part(0, Z.lees * share)), B = read(bufB, 'Nieuw model', part(Z.lees * share, Z.lees)), pPl = part(Z.lees, Z.plaats), pOb = part(Z.plaats, Z.object), nt = v => v.toLocaleString('nl-NL');
    const counts = { same: 0, changed: 0, added: 0, removed: 0 }, byCat = {}, byKey = new Map(), cls = new Map(), cl = c => { let x = cls.get(c); if (!x) cls.set(c, x = { cls: c, a: 0, b: 0, same: 0, changed: 0, added: 0, removed: 0 }); return x; };
    for (const r of A.recs.values()) cl(r.cls).a++; for (const r of B.recs.values()) cl(r.cls).b++;
    const pairs = [], hit = new Set(); let lone = []; for (const r of A.recs.values()) { const q = B.recs.get(r.gid); if (q) { pairs.push([r, q]); hit.add(q.gid); } else lone.push(r); }
    const byGid = pairs.length; let byTagN = 0;
    if (opts.tag !== false) lone = lone.filter(r => { const c = r.tag ? (B.byTag.get(r.cls + '|' + r.tag) || []).filter(q => !hit.has(q.gid)) : []; if (c.length !== 1 || A.byTag.get(r.cls + '|' + r.tag).length > 1) return true; pairs.push([r, c[0]]); hit.add(c[0].gid); byTagN++; return false; });
    const items = [], put = (s, r, S, extra) => { counts[s]++; cl(r.cls)[s]++; if (items.length < LIMIT) items.push(Object.assign({ s, gid: r.gid, cls: r.cls, name: r.name, storey: S.storey(S.m.inst(r.id)), cats: [], changes: [] }, extra)); };
    /* Is het hele model verschoven (bijvoorbeeld door IFC Positioneren of een ander nulpunt)? Dan heeft het merendeel precies dezelfde
       verplaatsing. Die wordt gemeld en, als dat aan staat, weggerekend: elk object wordt dan op zijn verwachte plek gecontroleerd. */
    let shift = null; { const mv = new Map(); let placed = 0; let i = 0; pPl('Plaatsing vergelijken', 0);
      for (const [r, q] of pairs) { if (++i % 100 === 0) pPl('Plaatsing vergelijken', i / pairs.length, nt(i) + ' van ' + nt(pairs.length)); const p = A.pos(A.m.inst(r.id)), w = p && B.pos(B.m.inst(q.id)); if (!w) continue; placed++; const d = [0, 1, 2].map(k => w.p[k] - p.p[k]), k = d.map(v => Math.round(v * 100)).join(); let x = mv.get(k); if (!x) mv.set(k, x = { n: 0, s: [0, 0, 0] }); x.n++; for (let i = 0; i < 3; i++) x.s[i] += d[i]; }
      let top = null; for (const x of mv.values()) if (!top || x.n > top.n) top = x;
      if (top && top.n >= 3 && top.n >= placed * .5) { const d = top.s.map(v => Math.round(v / top.n * 1e4) / 1e4); if (Math.hypot(...d) > .0005) shift = { d, n: 0, placed, used: opts.shift !== false }; } }
    const corr = shift && shift.used ? shift.d : [0, 0, 0], diff = differ(A, B, Object.assign({}, opts, { corr }));
    if (shift) for (const [r, q] of pairs) { const p = A.pos(A.m.inst(r.id)), w = p && B.pos(B.m.inst(q.id)); if (w && Math.hypot(...[0, 1, 2].map(k => w.p[k] - p.p[k] - shift.d[k])) <= Math.max(.001, +opts.posTol || 0) / 1000 + 1e-9) shift.n++; }
    pairs.forEach(([r, q], n) => {
      if (n % 10 === 0) pOb('Objecten vergelijken', n / pairs.length, nt(n) + ' van ' + nt(pairs.length));
      const ch = diff(r, q); if (!ch.length) { counts.same++; cl(q.cls).same++; return; }
      const cats = uniq(ch.map(c => c.cat)); for (const c of cats) byCat[c] = (byCat[c] || 0) + 1;
      for (const c of ch) if (c.cat === 'Eigenschappen') byKey.set(c.key, (byKey.get(c.key) || 0) + 1);
      put('changed', q, B, { ida: r.id, idb: q.id, tag: r.gid !== q.gid, cats, changes: ch.slice(0, MAXCH), more: Math.max(0, ch.length - MAXCH) });
    });
    for (const r of lone) put('removed', r, A, { ida: r.id }); for (const r of B.recs.values()) if (!hit.has(r.gid)) put('added', r, B, { idb: r.id });
    const ord = { changed: 0, added: 1, removed: 2 }, co = new Intl.Collator('nl', { numeric: true }).compare; items.sort((x, y) => ord[x.s] - ord[y.s] || co(x.storey, y.storey) || co(x.cls, y.cls) || co(x.name, y.name)); items.forEach((x, i) => { x.nr = i; });
    const info = S => ({ sid: S.m.sid, total: S.total, dup: S.dup, noGid: S.noGid, system: S.m.system, stamp: S.m.stamp, unit: S.ls, storeys: (l => { S.m.of('IfcBuildingStorey').forEach(s => { const e = num(S.m.get(s, 'Elevation')); l.push({ name: S.m.str(s, 'Name') || '#' + s.id, elev: isFinite(e) ? Math.round(e * S.ls * 1000) / 1000 : null }); }); return l.sort((x, y) => (x.elev || 0) - (y.elev || 0)); })([]) });
    let view = null; if (opts.view !== false) { const p3 = part(Z.object, Z.beeld); p3('3D-weergave opbouwen', 0); try { view = mesh(A, B, items, p3, opts.maxVerts || 6e6, corr); } catch (e) { view = { error: String(e && e.message || e) }; } }
    last = -1e9; part(Z.beeld, 1)('Resultaat klaarzetten', 0);
    return { a: info(A), b: info(B), counts, byGid, byTag: byTagN, byCat, byKey: [...byKey].sort((x, y) => y[1] - x[1]).slice(0, 25), byClass: [...cls.values()].sort((x, y) => (y.changed + y.added + y.removed) - (x.changed + x.added + x.removed) || co(x.cls, y.cls)),
      items, truncated: counts.changed + counts.added + counts.removed - items.length, shift, view, opts: { ignore: opts.ignore || {}, axes: opts.axes || {}, rotation: opts.rotation !== false, posTol: +opts.posTol || 0, tag: opts.tag !== false, openings: !!opts.openings, shift: opts.shift !== false }, ms: Date.now() - t0 };
  }
  const api = { compare, SOORT };
  if (node) module.exports = api; else root.IfcVergelijk = api;
})(typeof self !== 'undefined' ? self : globalThis);
