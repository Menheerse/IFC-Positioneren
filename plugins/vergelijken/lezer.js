/* Leest een IFC-bestand (STEP) voor het vergelijken: eerst alleen een index van alle regels, een regel zelf pas als hij nodig is.
 * Zo passen ook twee zware modellen tegelijk in het geheugen. Attribuutnamen komen uit plugins/toets/schemas.json (IFC2x3, IFC4, IFC4.3).
 * Waarden: { r } verwijzing, { n } getal, { s } tekst, { e } enumeratie, { t, v } waarde met type, null = $, DERIVED = *, lijst = array.
 */
(function (root) {
  'use strict';
  const DERIVED = { d: 1 };
  const chars = (b, i, j) => { let s = ''; for (; i < j; i++) s += String.fromCharCode(b[i]); return s; };
  const U8 = new TextDecoder('utf-8', { fatal: true }), L1 = new TextDecoder('latin1');
  const text = (b, i, j) => { for (let k = i; k < j; k++) if (b[k] > 127) { const p = b.subarray(i, j); try { return U8.decode(p); } catch (e) { return L1.decode(p); } } return chars(b, i, j); };
  function decodeStr(raw) {
    if (raw == null) return null;
    let s = raw.replace(/''/g, "'"); if (s.indexOf('\\') < 0) return s;
    const hex = n => (_, h) => { let o = ''; for (let i = 0; i < h.length; i += n) o += String.fromCodePoint(Math.min(0x10FFFF, parseInt(h.substr(i, n), 16))); return o; };
    return s.replace(/\\X2\\((?:[0-9A-Fa-f]{4})+)\\X0\\/g, hex(4)).replace(/\\X4\\((?:[0-9A-Fa-f]{8})+)\\X0\\/g, hex(8)).replace(/\\X\\([0-9A-Fa-f]{2})/g, hex(2))
      .replace(/\\S\\(.)/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128)).replace(/\\P.\\/g, '').replace(/\\\\/g, '\\');
  }
  const num = v => !v ? NaN : v.n !== undefined ? v.n : v.t !== undefined ? num(v.v) : NaN;
  const sval = v => !v ? null : v.s !== undefined ? decodeStr(v.s) : v.t !== undefined ? sval(v.v) : v.e !== undefined ? v.e : null;
  function plain(v) {
    if (v == null || v === DERIVED) return null;
    if (Array.isArray(v)) return v.map(plain);
    if (v.t !== undefined) return plain(v.v);
    if (v.s !== undefined) return decodeStr(v.s);
    if (v.n !== undefined) return v.n;
    if (v.e !== undefined) return v.e === 'T' ? true : v.e === 'F' ? false : v.e === 'U' ? null : v.e;
    return null;
  }

  /* --- waarden lezen uit de bytes vanaf positie i --- */
  function reader(b) {
    let i = 0;
    const ws = () => { for (;;) { const c = b[i]; if (c === 32 || c === 10 || c === 13 || c === 9) { i++; continue; } if (c === 47 && b[i + 1] === 42) { i += 2; while (i < b.length && !(b[i] === 42 && b[i + 1] === 47)) i++; i += 2; continue; } return c; } };
    const word = () => { const s = i; for (;;) { const c = b[i]; if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 95) i++; else break; } return chars(b, s, i).toUpperCase(); };
    function value() {
      const c = ws();
      if (c === 35) { i++; let r = 0; while (b[i] >= 48 && b[i] <= 57) r = r * 10 + b[i++] - 48; return { r }; }
      if (c === 36) { i++; return null; }
      if (c === 42) { i++; return DERIVED; }
      if (c === 40) return list();
      if ((c >= 48 && c <= 57) || c === 45 || c === 43) { const s = i++; for (;;) { const d = b[i]; if ((d >= 48 && d <= 57) || d === 46 || d === 69 || d === 101 || d === 43 || d === 45) i++; else break; } return { n: +chars(b, s, i) }; }
      if (c === 39) { const s = ++i; for (;;) { if (i >= b.length) throw new Error('een tekst is niet afgesloten.'); if (b[i] === 39) { if (b[i + 1] === 39) { i += 2; continue; } break; } i++; } return { s: text(b, s, i++) }; }
      if (c === 46) { const s = ++i; while (i < b.length && b[i] !== 46) i++; return { e: chars(b, s, i++).toUpperCase() }; }
      if (c === 34) { const s = ++i; while (i < b.length && b[i] !== 34) i++; return { b: chars(b, s, i++) }; }
      const t = word(); if (!t || ws() !== 40) throw new Error('onverwacht teken op positie ' + i + '.');
      i++; const v = value(); if (ws() !== 41) throw new Error('haakje ontbreekt op positie ' + i + '.'); i++; return { t, v };
    }
    function list() {
      i++; const out = []; if (ws() === 41) { i++; return out; }
      for (;;) { out.push(value()); const c = ws(); i++; if (c === 44) continue; if (c === 41) return out; throw new Error('komma of haakje ontbreekt op positie ' + (i - 1) + '.'); }
    }
    return { at: p => { i = p; }, ws, word, list };
  }

  /* --- schema: alleen wat nodig is om attributen op naam te vinden --- */
  class Schema {
    constructor(def) { this.ents = {}; this.upper = {}; this._a = {}; this._s = new Map(); for (const [name, sup, , own] of def.E) { this.ents[name] = { s: sup < 0 ? null : def.E[sup][0], own: own.map(x => x[0]) }; this.upper[name.toUpperCase()] = name; } }
    names(n) { return this._a[n] || (this._a[n] = (this.ents[n].s ? this.names(this.ents[n].s) : []).concat(this.ents[n].own)); }
    attrIndex(n, a) { return this.names(n).indexOf(a); }
    isSub(a, b) { const k = a + '>' + b; let r = this._s.get(k); if (r === undefined) { r = false; for (let x = a; x; x = this.ents[x] ? this.ents[x].s : null) if (x === b) { r = true; break; } this._s.set(k, r); } return r; }
  }
  const SCH = new Map(), KEY = s => s === 'IFC2X3' ? 'IFC2X3' : s === 'IFC4' ? 'IFC4' : /^IFC4X3/.test(s) ? 'IFC4X3_ADD2' : null;
  const schema = (defs, k) => { let s = SCH.get(k); if (!s) SCH.set(k, s = new Schema(defs[k])); return s; };

  const KEEP = 200000;   // zoveel gelezen regels onthouden; daarna opnieuw beginnen
  class Model {
    constructor(bytes, defs, prog) {
      const b = this.b = bytes, rd = this.rd = reader(b), N = b.length;
      // kop
      let p = 0; const hdr = this.header = {}; let data = -1;
      for (; p < N; p++) {
        const c = b[p];
        if (c === 39) { p++; while (p < N && b[p] !== 39) p++; continue; }
        if (c === 47 && b[p + 1] === 42) { p += 2; while (p < N && !(b[p] === 42 && b[p + 1] === 47)) p++; p++; continue; }
        if ((c | 32) === 102 && /^FILE_(DESCRIPTION|NAME|SCHEMA)/i.test(chars(b, p, p + 16))) { rd.at(p); const w = rd.word(); if (rd.ws() === 40) { try { hdr[w] = rd.list(); } catch (e) {} } p += w.length - 1; continue; }
        if ((c | 32) === 100 && /^DATA\s*;/i.test(chars(b, p, p + 12)) && !/[A-Za-z0-9_]/.test(String.fromCharCode(b[p - 1] || 32))) { data = p; break; }
      }
      if (data < 0) throw new Error('dit is geen IFC-bestand (geen DATA-deel gevonden).');
      this.sid = ((hdr.FILE_SCHEMA && hdr.FILE_SCHEMA[0] || []).map(x => (sval(x) || '').toUpperCase())[0]) || '';
      this.skey = KEY(this.sid);
      if (!this.skey) throw new Error('IFC-versie ' + (this.sid || 'onbekend') + ' kan niet worden vergeleken (wel IFC2x3, IFC4 en IFC4.3).');
      this.system = hdr.FILE_NAME ? sval(hdr.FILE_NAME[5]) || '' : ''; this.stamp = hdr.FILE_NAME ? sval(hdr.FILE_NAME[1]) || '' : '';
      const S = this.S = schema(defs, this.skey);
      // index: beginpositie per nummer, en per soort de nummers van alles met een GlobalId
      let start = new Uint32Array(1 << 20); this.byName = {}; const rooted = new Map(); let n = 0;
      p = data + 4; while (b[p] !== 59) p++; p++;
      while (p < N) {
        const c = b[p];
        if (c === 35) {
          let id = 0, q = p + 1; while (b[q] >= 48 && b[q] <= 57) id = id * 10 + b[q++] - 48;
          if (id >= start.length) { if (id > 4e8) throw new Error('regelnummer #' + id + ' is te hoog om te verwerken.'); const g = new Uint32Array(Math.max(id + 1, start.length * 2)); g.set(start); start = g; }
          while (b[q] <= 32) q++; if (b[q] === 61) q++; while (b[q] <= 32) q++;
          start[id] = q; if ((++n & 65535) === 0 && prog) prog(p / N);
          const s = q; while ((b[q] | 32) >= 97 && (b[q] | 32) <= 122 || (b[q] >= 48 && b[q] <= 57)) q++;
          if (q > s) { // soort: alleen opzoeken, niet bewaren als het geen object met GlobalId is
            const w = chars(b, s, q); let k = rooted.get(w);
            if (k === undefined) { const nm = S.upper[w.toUpperCase()]; k = nm && (S.isSub(nm, 'IfcRoot') || nm === 'IfcProject') ? (this.byName[nm] || (this.byName[nm] = [])) : null; rooted.set(w, k); }
            if (k) k.push(id);
          }
          p = q;
          for (; p < N; p++) { const d = b[p]; if (d === 59) break; if (d === 39) { p++; while (p < N && b[p] !== 39) p++; } else if (d === 47 && b[p + 1] === 42) { p += 2; while (p < N && !(b[p] === 42 && b[p + 1] === 47)) p++; p++; } }
          p++; continue;
        }
        if (c === 47 && b[p + 1] === 42) { p += 2; while (p < N && !(b[p] === 42 && b[p + 1] === 47)) p++; p += 2; continue; }
        if ((c | 32) === 101) break;   // ENDSEC
        p++;
      }
      if (!n) throw new Error('er staan geen gegevens in dit bestand.');
      this.start = start; this.count = n; this.cache = new Map(); this._of = {}; this._rel = null;
      this.M = { get: id => this.inst(id) };   // zoals geom.js het verwacht
    }
    inst(id, los) {   // los: niet onthouden (voor vormen, die komen meestal maar één keer langs)
      let e = this.cache.get(id); if (e !== undefined) return e;
      const p = this.start[id]; if (!p) return null;
      if (!los && this.cache.size >= KEEP) this.cache.clear();
      const rd = this.rd; rd.at(p);
      if (rd.ws() === 40) e = { id, type: '', n: undefined, args: [] };   // samengestelde regel; komt in IFC niet voor
      else { const type = rd.word(); rd.ws(); try { e = { id, type, n: this.S.upper[type], args: rd.list() }; } catch (x) { throw new Error('regel #' + id + ': ' + x.message); } }
      if (!los) this.cache.set(id, e); return e;
    }
    ids(cls) { let c = this._of[cls]; if (!c) { c = this._of[cls] = []; for (const n in this.byName) if (this.S.isSub(n, cls)) for (const i of this.byName[n]) c.push(i); c.sort((x, y) => x - y); } return c; }
    of(cls) { const c = this.ids(cls), m = this; return { length: c.length, get 0() { return c.length ? m.inst(c[0]) : undefined; }, forEach(f) { for (const id of c) f(m.inst(id)); } }; }
    has(cls) { return !!this.S.ents[cls]; }
    isA(e, cls) { return !!e && !!e.n && this.S.isSub(e.n, cls); }
    get(e, a) { if (!e || !e.n) return undefined; const k = this.S.attrIndex(e.n, a); return k < 0 ? undefined : e.args[k]; }
    ref(v) { return v && v.r !== undefined ? this.inst(v.r) : null; }
    refs(v) { const o = []; if (Array.isArray(v)) for (const x of v) { const e = this.ref(x); if (e) o.push(e); } return o; }
    str(e, a) { return sval(this.get(e, a)); }
    coords(p) { const c = this.get(p, 'Coordinates'); return Array.isArray(c) ? c.map(num) : null; }
    /* relaties: alleen nummers */
    rel() {
      if (this._rel) return this._rel;
      const R = this._rel = {}, m = this, ids = v => Array.isArray(v) ? v.filter(x => x && x.r).map(x => x.r) : v && v.r ? [v.r] : v && v.t ? ids(v.v) : [];
      const map = (key, cls, from, to) => { const M = R[key] = new Map(); if (!m.has(cls)) return; m.of(cls).forEach(r => { const t = ids(m.get(r, to)); if (t.length) for (const o of ids(m.get(r, from))) { const l = M.get(o); if (l) l.push(...t); else M.set(o, t.slice()); } }); };
      map('parent', 'IfcRelAggregates', 'RelatedObjects', 'RelatingObject'); map('nest', 'IfcRelNests', 'RelatedObjects', 'RelatingObject');
      map('contained', 'IfcRelContainedInSpatialStructure', 'RelatedElements', 'RelatingStructure'); map('voids', 'IfcRelVoidsElement', 'RelatedOpeningElement', 'RelatingBuildingElement');
      map('type', 'IfcRelDefinesByType', 'RelatedObjects', 'RelatingType'); map('psets', 'IfcRelDefinesByProperties', 'RelatedObjects', 'RelatingPropertyDefinition');
      map('cls', 'IfcRelAssociatesClassification', 'RelatedObjects', 'RelatingClassification'); map('mat', 'IfcRelAssociatesMaterial', 'RelatedObjects', 'RelatingMaterial');
      return R;
    }
    typeOf(e) { const t = this.rel().type.get(e.id); return t ? this.inst(t[0]) : null; }
    lengthScale() {   // projecteenheid -> meter
      if (this._ls !== undefined) return this._ls;
      const PRE = { MILLI: 1e-3, CENTI: 1e-2, DECI: 1e-1, KILO: 1e3 }, pre = u => { const p = u && this.get(u, 'Prefix'); return PRE[p && p.e] || 1; };
      let f = 1; const ua = this.ref(this.get(this.of('IfcProject')[0], 'UnitsInContext'));
      for (const u of this.refs(this.get(ua, 'Units'))) {
        const t = this.get(u, 'UnitType'); if (!t || t.e !== 'LENGTHUNIT') continue;
        if (u.n === 'IfcSIUnit') f = pre(u); else if (this.isA(u, 'IfcConversionBasedUnit')) { const cf = this.ref(this.get(u, 'ConversionFactor')), v = num(this.get(cf, 'ValueComponent')); if (isFinite(v)) f = v * pre(this.ref(this.get(cf, 'UnitComponent'))); }
      }
      return (this._ls = f);
    }
  }
  const api = { Model, DERIVED, num, sval, plain, decodeStr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.IfcLezer = api;
})(typeof self !== 'undefined' ? self : globalThis);
