/* B-IM IFC4 -> IFC2x3 converter engine (plugin ifc2x3; voorheen de losse app "IFC4 naar IFC2x3"). Versie: zie VERSION hieronder en plugin.json.
 * Bron:  IFC4 ADD2 TC1 (4.0.2.1)  -- buildingSMART, ISO 16739-1:2018
 * Doel:  IFC2x3 TC1   (2.3.0.1)  -- buildingSMART, ISO/PAS 16739:2005
 * Schemadata wordt gegenereerd uit de officiele EXPRESS-bestanden (buildingSMART/IFC4.x-development/reference_schemas).
 */
(function (root) {
  'use strict';

  var VERSION = '1.4.1';   // zelfde als plugins/ifc2x3/plugin.json (versie); de test controleert dat
  var DERIVED = { d: 1 };

  /* ------------------------------------------------------------------ schema helper */
  function Schema(def) {
    this.name = def.schema;
    this.types = def.types;
    this.ents = def.entities;
    this.upper = {};
    for (var n in this.ents) this.upper[n.toUpperCase()] = n;
    this.typeUpper = {};
    for (var t in this.types) this.typeUpper[t.toUpperCase()] = t;
    this._attrs = {};
    this._flat = {};
    this._sub = {};
  }
  Schema.prototype.attrs = function (n) {
    var c = this._attrs[n];
    if (c) return c;
    var e = this.ents[n];
    if (!e) return null;
    var list = e.s ? this.attrs(e.s).map(function (a) { return { name: a.name, type: a.type, opt: a.opt, derived: a.derived }; }) : [];
    if (e.redecl) list.forEach(function (a) { if (e.redecl[a.name] !== undefined) a.type = e.redecl[a.name]; });
    if (e.derived) list.forEach(function (a) { if (e.derived.indexOf(a.name) >= 0) a.derived = true; });
    e.attrs.forEach(function (a) { list.push({ name: a[0], type: a[1], opt: a[2], derived: false }); });
    list.forEach(function (a, i) { a.idx = i; });
    this._attrs[n] = list;
    return list;
  };
  Schema.prototype.attrIndex = function (n, an) {
    var l = this.attrs(n);
    for (var i = 0; i < l.length; i++) if (l[i].name === an) return i;
    return -1;
  };
  Schema.prototype.isSub = function (a, b) {
    if (!a || !b) return false;
    var key = a + '>' + b;
    var r = this._sub[key];
    if (r !== undefined) return r;
    var x = a;
    r = false;
    while (x) { if (x === b) { r = true; break; } var e = this.ents[x]; x = e ? e.s : null; }
    this._sub[key] = r;
    return r;
  };
  /* flatten a select into {ents:[...], types:{name:true}} */
  Schema.prototype.flat = function (sel) {
    var c = this._flat[sel];
    if (c) return c;
    var res = { ents: [], types: {} }, self = this, seen = {};
    (function walk(s) {
      if (seen[s]) return; seen[s] = true;
      self.types[s].v.forEach(function (m) {
        if (self.ents[m]) res.ents.push(m);
        else if (self.types[m] && self.types[m].k === 'select') walk(m);
        else if (self.types[m]) res.types[m] = true;
      });
    })(sel);
    this._flat[sel] = res;
    return res;
  };
  /* resolve a defined type down to simple/aggregate/enum/select/entity */
  Schema.prototype.base = function (t) {
    var guard = 0;
    while (typeof t === 'string' && this.types[t] && this.types[t].k === 'def' && guard++ < 20) t = this.types[t].t;
    return t;
  };
  Schema.prototype.simpleBase = function (t) {
    var b = this.base(t);
    if (typeof b === 'string' && /^(REAL|INTEGER|NUMBER|STRING|BOOLEAN|LOGICAL|BINARY)$/.test(b)) return b;
    return null;
  };

  /* ------------------------------------------------------------------ STEP parser */
  function parseStep(text) {
    var s = text, i = 0, L = s.length;
    function ws() {
      for (;;) {
        var c = s.charCodeAt(i);
        if (c === 32 || c === 10 || c === 13 || c === 9) { i++; continue; }
        if (c === 47 && s.charCodeAt(i + 1) === 42) { var e = s.indexOf('*/', i + 2); i = e < 0 ? L : e + 2; continue; }
        break;
      }
    }
    function kw() {
      var st = i;
      while (i < L) { var c = s.charCodeAt(i); if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 95 || c === 45) i++; else break; }
      return s.substring(st, i).toUpperCase();
    }
    function value() {
      ws();
      var c = s[i];
      if (c === '$') { i++; return null; }
      if (c === '*') { i++; return DERIVED; }
      if (c === '#') { i++; var st = i; while (i < L && s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57) i++; return { r: +s.substring(st, i) }; }
      if (c === "'") {
        i++; var st2 = i;
        for (;;) {
          var j = s.indexOf("'", i);
          if (j < 0) throw new Error('Onafgesloten string');
          if (s[j + 1] === "'") { i = j + 2; continue; }
          i = j + 1; return { s: s.substring(st2, j) };
        }
      }
      if (c === '.') { var j2 = s.indexOf('.', i + 1); var ev = s.substring(i + 1, j2).toUpperCase(); i = j2 + 1; return { e: ev }; }
      if (c === '"') { var j3 = s.indexOf('"', i + 1); var bv = s.substring(i + 1, j3); i = j3 + 1; return { b: bv }; }
      if (c === '(') return list();
      var cc = s.charCodeAt(i);
      if ((cc >= 48 && cc <= 57) || c === '-' || c === '+' || c === '.') {
        var st3 = i; i++;
        while (i < L) { var d = s.charCodeAt(i); if ((d >= 48 && d <= 57) || d === 46 || d === 69 || d === 101 || d === 43 || d === 45) i++; else break; }
        return { n: s.substring(st3, i) };
      }
      var k = kw();
      if (!k) throw new Error('Onverwacht teken "' + c + '" op positie ' + i);
      ws();
      if (s[i] !== '(') throw new Error('Verwacht ( na ' + k);
      i++;
      var v = value(); ws();
      if (s[i] !== ')') throw new Error('Verwacht ) na getypeerde waarde ' + k);
      i++;
      return { t: k, v: v };
    }
    function list() {
      i++; var out = []; ws();
      if (s[i] === ')') { i++; return out; }
      for (;;) {
        out.push(value()); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ')') { i++; return out; }
        throw new Error('Verwacht , of ) op positie ' + i);
      }
    }
    // header
    var dataPos = s.search(/\bDATA\s*;/i);
    if (dataPos < 0) throw new Error('Geen DATA-sectie gevonden; is dit wel een IFC (STEP) bestand?');
    var headerText = s.substring(0, dataPos);
    var header = {};
    ['FILE_DESCRIPTION', 'FILE_NAME', 'FILE_SCHEMA'].forEach(function (h) {
      var re = new RegExp('\\b' + h + '\\s*\\(', 'i');
      var m = re.exec(headerText);
      if (m) { i = m.index + m[0].length - 1; try { header[h] = list(); } catch (e) { header[h] = null; } }
    });
    i = dataPos + s.substring(dataPos).match(/^DATA\s*;/i)[0].length;
    var model = new Map(), complex = 0, maxId = 0, dupIds = [];
    try {
    for (;;) {
      ws();
      if (i >= L) break;
      if (s[i] !== '#') {
        if (/^ENDSEC/i.test(s.substr(i, 6))) break;
        throw new Error('Onverwachte inhoud in DATA op positie ' + i);
      }
      i++;
      var st = i; while (s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57) i++;
      var id = +s.substring(st, i);
      ws(); if (s[i] !== '=') throw new Error('Verwacht = bij #' + id); i++; ws();
      if (s[i] === '(') { // complex instance: skip
        var depth = 0, inStr = false;
        for (; i < L; i++) {
          var ch = s[i];
          if (inStr) { if (ch === "'") { if (s[i + 1] === "'") i++; else inStr = false; } continue; }
          if (ch === "'") inStr = true; else if (ch === '(') depth++; else if (ch === ')') { depth--; if (depth === 0) { i++; break; } }
        }
        complex++;
        ws(); if (s[i] === ';') i++;
        continue;
      }
      var type = kw(); ws();
      var args = list(); ws();
      if (s[i] === ';') i++;
      if (model.has(id)) dupIds.push(id);
      model.set(id, { id: id, type: type, args: args });
      if (id > maxId) maxId = id;
    }
    } catch (e) {
      var line = 1; for (var q = 0; q < i && q < L; q++) if (s.charCodeAt(q) === 10) line++;
      var ls = s.lastIndexOf('\n', i - 1) + 1, le = s.indexOf('\n', i); if (le < 0) le = L;
      e.line = line; e.pos = i; e.lineText = s.substring(ls, Math.min(le, ls + 200));
      e.message = 'Regel ' + line + ': ' + e.message;
      throw e;
    }
    return { header: header, model: model, maxId: maxId, complex: complex, dupIds: dupIds };
  }

  /* ------------------------------------------------------------------ STEP writer */
  function ser(v) {
    if (v === null || v === undefined) return '$';
    if (v === DERIVED) return '*';
    if (Array.isArray(v)) { var a = new Array(v.length); for (var i = 0; i < v.length; i++) a[i] = ser(v[i]); return '(' + a.join(',') + ')'; }
    if (v.r !== undefined) return '#' + v.r;
    if (v.s !== undefined) return "'" + v.s + "'";
    if (v.e !== undefined) return '.' + v.e + '.';
    if (v.n !== undefined) return v.n;
    if (v.t !== undefined) return v.t + '(' + ser(v.v) + ')';
    if (v.b !== undefined) return '"' + v.b + '"';
    return '$';
  }
  function real(x) {
    if (!isFinite(x)) x = 0;
    if (Math.abs(x) < 1e-12) return '0.';
    var s = String(+x.toPrecision(15));
    if (s.indexOf('e') >= 0) { var p = s.split('e'); var m = p[0]; if (m.indexOf('.') < 0) m += '.'; return m + 'E' + p[1]; }
    if (s.indexOf('.') < 0) s += '.';
    return s;
  }
  function str(x) { return { s: String(x).replace(/'/g, "''") }; }
  function unstr(v) { return v && v.s !== undefined ? v.s.replace(/''/g, "'") : null; }
  function num(v) { return v && v.n !== undefined ? parseFloat(v.n) : (v && v.t ? num(v.v) : NaN); }

  var B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
  function guid() {
    var bytes = new Uint8Array(16);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(bytes);
    else for (var k = 0; k < 16; k++) bytes[k] = Math.floor(Math.random() * 256);
    var n = 0n;
    for (var j = 0; j < 16; j++) n = (n << 8n) | BigInt(bytes[j]);
    var out = '';
    for (var q = 0; q < 22; q++) { out = B64[Number(n & 63n)] + out; n >>= 6n; }
    return out;
  }

  /* ------------------------------------------------------------------ mapping tables */
  // IFC4 klasse -> IFC2x3 klasse (waar naam/structuur afwijkt)
  var CLASS_MAP = {
    IfcDoorType: 'IfcDoorStyle',
    IfcWindowType: 'IfcWindowStyle',
    IfcMaterialProperties: 'IfcExtendedMaterialProperties',
    IfcExternalSpatialElement: 'IfcSpace',
    IfcSpatialZone: 'IfcSpace',
    IfcDistributionSystem: 'IfcSystem',
    IfcDistributionCircuit: 'IfcSystem',
    IfcBuildingSystem: 'IfcSystem',
    IfcBuiltSystem: 'IfcSystem'
  };
  // doelattribuut <- bronattribuut (per IFC2x3-klasse; geldt ook voor subklassen)
  var RENAMES = {
    IfcPerson: { Id: 'Identification' },
    IfcOrganization: { Id: 'Identification' },
    IfcExternalReference: { ItemReference: 'Identification' },
    IfcDocumentInformation: { DocumentId: 'Identification' },
    IfcExtendedMaterialProperties: { ExtendedProperties: 'Properties' },
    IfcWindowStyle: { OperationType: 'PartitioningType' },
    IfcRoof: { ShapeType: 'PredefinedType' },
    IfcStair: { ShapeType: 'PredefinedType' },
    IfcRamp: { ShapeType: 'PredefinedType' },
    IfcStairFlight: { NumberOfRiser: 'NumberOfRisers' },
    IfcReinforcingBar: { BarRole: 'PredefinedType' }
  };
  // standaardwaarde voor verplichte enumeraties zonder NOTDEFINED
  var ENUM_DEFAULTS = {
    IfcElementCompositionEnum: 'ELEMENT',
    IfcChangeActionEnum: 'NOCHANGE',
    IfcCurrencyEnum: 'EUR',
    IfcReflectanceMethodEnum: 'NOTDEFINED'
  };
  // nieuwe IFC4 meet-/waardetypen -> IFC2x3 equivalent (in volgorde van voorkeur)
  var TYPED_MAP = {
    IfcPositiveInteger: ['IfcInteger', 'IfcCountMeasure'],
    IfcNonNegativeLengthMeasure: ['IfcLengthMeasure', 'IfcPositiveLengthMeasure'],
    IfcDate: ['IfcLabel', 'IfcText'],
    IfcDateTime: ['IfcLabel', 'IfcText'],
    IfcTime: ['IfcLabel', 'IfcText'],
    IfcDuration: ['IfcLabel', 'IfcText'],
    IfcURIReference: ['IfcText', 'IfcLabel'],
    IfcLanguageId: ['IfcLabel', 'IfcIdentifier'],
    IfcCardinalPointReference: ['IfcInteger'],
    IfcSoundPowerLevelMeasure: ['IfcReal'],
    IfcSoundPressureLevelMeasure: ['IfcReal'],
    IfcTemperatureRateOfChangeMeasure: ['IfcReal'],
    IfcAreaDensityMeasure: ['IfcMassPerLengthMeasure', 'IfcReal']
  };
  var BASE_FALLBACK = { REAL: ['IfcReal'], NUMBER: ['IfcReal'], INTEGER: ['IfcInteger'], STRING: ['IfcLabel', 'IfcText', 'IfcIdentifier'], BOOLEAN: ['IfcBoolean'], LOGICAL: ['IfcLogical'] };

  /* ------------------------------------------------------------------ converter */
  function createConverter(schemaJson) {
    var S40 = new Schema(schemaJson.IFC4);
    var S43 = schemaJson.IFC4X3 ? new Schema(schemaJson.IFC4X3) : null;
    var S3 = new Schema(schemaJson.IFC2X3);

    function convert(text, options) {
      options = options || {};
      var t0 = Date.now();
      var progress = options.onProgress || function () {};
      var log = new Log();
      progress('Bestand inlezen…', 0.05);
      var parsed = parseStep(text);
      var schemaIds = (parsed.header.FILE_SCHEMA && parsed.header.FILE_SCHEMA[0] || []).map(function (x) { return (unstr(x) || '').toUpperCase(); });
      var sid = schemaIds[0] || '';
      if (sid === 'IFC2X3') throw new Error('Dit bestand is al IFC2X3; conversie is niet nodig.');
      var S4, srcLabel;
      if (sid === 'IFC4') { S4 = S40; srcLabel = 'IFC4 ADD2 TC1 (4.0.2.1)'; }
      else if (/^IFC4X3/.test(sid) && S43) {
        S4 = S43; srcLabel = 'IFC4.3 ADD2 (4.3.2.0)';
        if (sid !== 'IFC4X3_ADD2' && sid !== 'IFC4X3') log.warn('sid43', 'FILE_SCHEMA ' + sid + ' is een oudere/tussenversie van IFC4.3; gelezen met het officiële IFC4X3_ADD2-schema');
      }
      else if (/^IFC4X[12]/.test(sid)) throw new Error('Schema "' + sid + '" (IFC4.1/4.2) is door buildingSMART ingetrokken en wordt niet ondersteund. Exporteer naar IFC4 of IFC4.3.');
      else throw new Error('Onbekend of ontbrekend FILE_SCHEMA ("' + sid + '"). Verwacht: IFC4 of IFC4X3_ADD2.');
      if (parsed.complex) log.warn('complex', parsed.complex + ' complexe (multi-type) instanties overgeslagen');

      var M = parsed.model;
      var ctx = { maxId: parsed.maxId };
      function newId() { return ++ctx.maxId; }
      // entiteiten die in het bronschema ontbreken (bv. IFC4.3 zonder IfcPresentationStyleAssignment) gebruiken de IFC4-definitie
      function U(type) { return S4.upper[type] || S40.upper[type]; }
      function SS(n) { return S4.ents[n] ? S4 : S40; }
      function t4(inst) { return U(inst.type); }
      function get(inst, an) { var n = t4(inst); var k = SS(n).attrIndex(n, an); return k < 0 ? undefined : inst.args[k]; }
      function set(inst, an, v) { var n = t4(inst); var k = SS(n).attrIndex(n, an); if (k >= 0) inst.args[k] = v; }
      function make4(type, dict, id) {
        var n = U(type);
        var args = SS(n).attrs(n).map(function (a) { return dict[a.name] === undefined ? (a.derived ? DERIVED : null) : dict[a.name]; });
        var inst = { id: id || newId(), type: type, args: args };
        M.set(inst.id, inst);
        return inst;
      }
      function deref(v) { return v && v.r !== undefined ? M.get(v.r) : null; }
      function is4(inst, cls) { return inst && SS(t4(inst)).isSub(t4(inst), cls); }

      progress('Geometrie en relaties normaliseren…', 0.25);
      normalize();
      progress('Entiteiten en attributen omzetten…', 0.5);
      var out = mapAll();
      progress('Verwijzingen controleren…', 0.75);
      cascade(out);
      progress('Bestand schrijven…', 0.85);
      var ifc = write(out, parsed.header, options);
      progress('Valideren tegen IFC2X3 TC1…', 0.95);
      var validation = options.validate === false ? null : validate(out);
      progress('Klaar', 1);
      return {
        ifc: ifc,
        report: {
          version: VERSION,
          sourceSchema: sid,
          sourceLabel: srcLabel,
          seconds: (Date.now() - t0) / 1000,
          inCount: parsed.model.size,
          outCount: out.order.filter(function (id) { return !out.dropped.has(id); }).length,
          mappings: out.mapStats,
          messages: log.list(),
          validation: validation
        }
      };

      /* ---------------------------------------------- phase 0: IFC4 -> IFC4 normalisaties */
      function normalize() {
        var byType = {};
        M.forEach(function (inst) { (byType[inst.type] || (byType[inst.type] = [])).push(inst); });
        function each(type, fn) { (byType[type] || []).slice().forEach(fn); }
        var toDelete = new Set();
        var alias = new Map();

        /* -- eigenaarsgegevens (IfcOwnerHistory verplicht in IFC2x3) */
        var ohId = null;
        each('IFCOWNERHISTORY', function (o) { if (ohId === null) ohId = o.id; });
        var needOH = false;
        M.forEach(function (inst) { var n = t4(inst); if (n && S4.isSub(n, 'IfcRoot') && !inst.args[1]) needOH = true; });
        if (needOH && ohId === null) {
          var per = make4('IFCPERSON', { FamilyName: str('Onbekend') });
          var org = make4('IFCORGANIZATION', { Name: str('Onbekend') });
          var po = make4('IFCPERSONANDORGANIZATION', { ThePerson: { r: per.id }, TheOrganization: { r: org.id } });
          var app = make4('IFCAPPLICATION', { ApplicationDeveloper: { r: org.id }, Version: str(VERSION), ApplicationFullName: str('B-IM IFC4 naar IFC2x3 Converter'), ApplicationIdentifier: str('BIM-IFC4-IFC2X3') });
          var oh = make4('IFCOWNERHISTORY', { OwningUser: { r: po.id }, OwningApplication: { r: app.id }, ChangeAction: { e: 'NOCHANGE' }, CreationDate: { n: String(Math.floor(Date.now() / 1000)) } });
          ohId = oh.id;
          log.info('oh-new', 'IfcOwnerHistory aangemaakt (verplicht in IFC2x3, ontbrak in bron)');
        }
        if (needOH) {
          var cnt = 0;
          M.forEach(function (inst) { var n = t4(inst); if (n && S4.isSub(n, 'IfcRoot') && !inst.args[1]) { inst.args[1] = { r: ohId }; cnt++; } });
          log.info('oh-fill', cnt + ' objecten zonder OwnerHistory gekoppeld aan #' + ohId);
        }
        ctx.ohId = ohId;

        /* -- IFC4.3: IfcLinearPlacement -> IfcLocalPlacement via CartesianPosition */
        var lpOk = 0, lpLost = 0;
        each('IFCLINEARPLACEMENT', function (lp) {
          var cp = get(lp, 'CartesianPosition');
          var rel = deref(get(lp, 'RelativePlacement'));
          if (rel) toDelete.add(rel.id);
          if (cp && cp.r) { make4('IFCLOCALPLACEMENT', { PlacementRelTo: get(lp, 'PlacementRelTo'), RelativePlacement: cp }, lp.id); lpOk++; }
          else lpLost++;
        });
        if (lpOk) log.info('linplace', lpOk + ' IfcLinearPlacement omgezet naar IfcLocalPlacement (via CartesianPosition)');
        if (lpLost) log.warn('linplace-lost', lpLost + ' IfcLinearPlacement zonder CartesianPosition: positie langs de alignment kan in IFC2x3 niet worden vastgelegd; deze objecten verliezen hun plaatsing');
        if ((byType.IFCALIGNMENT || []).length) log.warn('align', (byType.IFCALIGNMENT || []).length + ' IfcAlignment omgezet naar IfcBuildingElementProxy; alignment-segmenten (horizontaal/verticaal/verkanting) en clothoïden bestaan niet in IFC2x3 en vervallen');

        /* -- IFC4.3: IfcRelAdheresToElement (bv. markeringen op wegdek) -> containment in de structuur van het gastelement */
        var containerOf = new Map(), aggParentOf = new Map();
        each('IFCRELCONTAINEDINSPATIALSTRUCTURE', function (r) { (get(r, 'RelatedElements') || []).forEach(function (e) { containerOf.set(e.r, get(r, 'RelatingStructure')); }); });
        each('IFCRELAGGREGATES', function (r) { (get(r, 'RelatedObjects') || []).forEach(function (e) { aggParentOf.set(e.r, get(r, 'RelatingObject')); }); });
        function findContainer(id) { var g = 0; while (id && g++ < 50) { if (containerOf.has(id)) return containerOf.get(id); var p = aggParentOf.get(id); id = p && p.r; } return null; }
        var adhered = 0, adhGroups = new Map();
        each('IFCRELADHERESTOELEMENT', function (r) {
          var host = get(r, 'RelatingElement'); var cont = host && findContainer(host.r);
          (get(r, 'RelatedSurfaceFeatures') || []).forEach(function (f) { if (cont && !containerOf.has(f.r)) { var l = adhGroups.get(cont.r); if (!l) adhGroups.set(cont.r, l = []); l.push(f); containerOf.set(f.r, cont); adhered++; } });
        });
        adhGroups.forEach(function (els, cid) { make4('IFCRELCONTAINEDINSPATIALSTRUCTURE', { GlobalId: str(guid()), OwnerHistory: ohId ? { r: ohId } : null, Name: str('Hechting (IfcRelAdheresToElement) omgezet'), RelatedElements: els, RelatingStructure: { r: cid } }); });
        if (adhered) log.info('adheres', adhered + ' oppervlakte-elementen (IfcRelAdheresToElement) opgenomen in de ruimtelijke structuur van hun gastelement');

        /* -- ruimtelijke zones die via containment zijn opgenomen: in IFC2x3 als IfcSpace via aggregatie (WR31) */
        var zoneMoved = 0;
        each('IFCRELCONTAINEDINSPATIALSTRUCTURE', function (r) {
          var rel = get(r, 'RelatedElements') || [];
          var zones = rel.filter(function (e) { var x = M.get(e.r); return x && (x.type === 'IFCSPATIALZONE' || x.type === 'IFCEXTERNALSPATIALELEMENT' || x.type === 'IFCSPACE'); });
          if (!zones.length) return;
          set(r, 'RelatedElements', rel.filter(function (e) { return zones.indexOf(e) < 0; }));
          if (!(get(r, 'RelatedElements') || []).length) toDelete.add(r.id);
          make4('IFCRELAGGREGATES', { GlobalId: str(guid()), OwnerHistory: get(r, 'OwnerHistory'), RelatingObject: get(r, 'RelatingStructure'), RelatedObjects: zones });
          zoneMoved += zones.length;
        });
        if (zoneMoved) log.info('zones', zoneMoved + ' ruimtelijke zones/ruimten van containment naar aggregatie verplaatst (IFC2x3 WR31)');

        /* -- IFC2x3: elke IfcObjectPlacement plaatst precies één product (inverse PlacesObject [1:1]) */
        var placeUse = new Map();
        M.forEach(function (inst) { var n = t4(inst); if (!n || !SS(n).isSub(n, 'IfcProduct')) return; var op = get(inst, 'ObjectPlacement'); if (op && op.r) { var l = placeUse.get(op.r); if (!l) placeUse.set(op.r, l = []); l.push(inst); } });
        var cloned = 0;
        placeUse.forEach(function (prods, pid) {
          var pl = M.get(pid); if (!pl || prods.length < 2) return;
          prods.slice(1).forEach(function (pr) { var c = { id: newId(), type: pl.type, args: pl.args.slice() }; M.set(c.id, c); set(pr, 'ObjectPlacement', { r: c.id }); placeUse.set(c.id, [pr]); cloned++; });
        });
        if (cloned) log.info('placeclone', cloned + ' gedeelde plaatsingen gedupliceerd: in IFC2x3 hoort elke IfcLocalPlacement bij precies één object');
        var unusedPl = 0;
        M.forEach(function (inst) { var n = t4(inst); if (n && SS(n).isSub(n, 'IfcObjectPlacement') && !placeUse.has(inst.id)) unusedPl++; });
        if (unusedPl) log.warn('placeorphan', unusedPl + ' plaatsingen zonder eigen object (alleen als referentie voor andere plaatsingen); IFC2x3 eist formeel één object per plaatsing');

        /* -- tessellatie (IfcTriangulatedFaceSet / IfcPolygonalFaceSet) -> IfcFacetedBrep / IfcFaceBasedSurfaceModel */
        var booleanOperands = new Set();
        ['IFCBOOLEANRESULT', 'IFCBOOLEANCLIPPINGRESULT'].forEach(function (bt) {
          each(bt, function (b) { [get(b, 'FirstOperand'), get(b, 'SecondOperand')].forEach(function (o) { if (o && o.r) booleanOperands.add(o.r); }); });
        });
        var converted = new Map(); // id -> 'brep'|'surface'
        var triCount = 0, polyCount = 0, faceCount = 0, skipped = 0;
        var extraItems = new Map(); // origineel item-id -> extra items (bij meerdere losse delen)
        function facesetToBrep(fs, faceLoops) {
          var coordsInst = deref(get(fs, 'Coordinates'));
          var pts = coordsInst ? get(coordsInst, 'CoordList') : null;
          if (!pts) { log.warn('fs-nocoord', 'Tessellatie zonder coördinaten overgeslagen'); return; }
          if (coordsInst) toDelete.add(coordsInst.id);
          var pn = get(fs, 'PnIndex');
          var cache = new Map(); // per coördinaat één IfcCartesianPoint
          function keyOf(ix) { var real = pn ? num(pn[ix - 1]) : ix; var c = pts[real - 1]; return c ? c.map(function (x) { return parseFloat(x.n); }).join(',') : null; }
          function pt(ix) {
            var real = pn ? num(pn[ix - 1]) : ix;
            var c = pts[real - 1];
            if (!c) return null;
            var k = keyOf(ix), p = cache.get(k);
            if (p) return p;
            p = { r: make4('IFCCARTESIANPOINT', { Coordinates: c.map(function (x) { return { n: x.n.indexOf('.') < 0 && x.n.indexOf('E') < 0 ? x.n + '.' : x.n }; }) }).id };
            cache.set(k, p);
            return p;
          }
          function loopKeys(idx) {
            var seq = [];
            for (var k = 0; k < idx.length; k++) { var key = keyOf(num(idx[k])); if (key === null) return null; if (seq.length && seq[seq.length - 1].k === key) continue; seq.push({ k: key, ix: num(idx[k]) }); }
            if (seq.length > 1 && seq[0].k === seq[seq.length - 1].k) seq.pop();
            var uniq = {}; seq.forEach(function (v) { uniq[v.k] = 1; });
            if (Object.keys(uniq).length < 3 || Object.keys(uniq).length !== seq.length) return Object.keys(uniq).length < 3 ? null : dedupe(seq);
            return seq;
          }
          function dedupe(seq) { var seen = {}, out = []; seq.forEach(function (v) { if (!seen[v.k]) { seen[v.k] = 1; out.push(v); } }); return out.length >= 3 ? out : null; }
          // vlakken verzamelen (sleutels per lus)
          var F = [];
          faceLoops.forEach(function (fl) {
            var outer = loopKeys(fl.outer);
            if (!outer) { skipped++; return; }
            var inner = (fl.inner || []).map(loopKeys).filter(Boolean);
            F.push({ outer: outer, inner: inner });
          });
          if (!F.length) { log.warn('fs-empty', 'Tessellatie zonder geldige vlakken verwijderd'); return; }
          // samenhangende delen (BRP002) via gedeelde hoekpunten
          var par = {};
          function fnd(x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; }
          function uni(a, b) { if (par[a] === undefined) par[a] = a; if (par[b] === undefined) par[b] = b; var ra = fnd(a), rb = fnd(b); if (ra !== rb) par[ra] = rb; }
          F.forEach(function (f) { [f.outer].concat(f.inner).forEach(function (lp) { for (var k = 0; k < lp.length; k++) uni(lp[k].k, lp[(k + 1) % lp.length].k); }); });
          var groups = new Map();
          F.forEach(function (f) { var r = fnd(f.outer[0].k); var g = groups.get(r); if (!g) groups.set(r, g = []); g.push(f); });
          var comps = Array.from(groups.values());
          // geslotenheid per deel (GEM001): elke rand 2x, elke gerichte rand 1x
          function isClosed(fs2) {
            var und = new Map(), dir = new Map();
            fs2.forEach(function (f) { [f.outer].concat(f.inner.map(function (l) { return l.slice().reverse(); })).forEach(function (lp) { for (var k = 0; k < lp.length; k++) { var a = lp[k].k, b = lp[(k + 1) % lp.length].k; var u = a < b ? a + '|' + b : b + '|' + a; und.set(u, (und.get(u) || 0) + 1); dir.set(a + '>' + b, (dir.get(a + '>' + b) || 0) + 1); } }); });
            var ok = true; und.forEach(function (c) { if (c !== 2) ok = false; }); dir.forEach(function (c) { if (c !== 1) ok = false; });
            return ok;
          }
          function makeFaces(fs2) {
            return fs2.map(function (f) {
              var bounds = [{ r: make4('IFCFACEOUTERBOUND', { Bound: { r: make4('IFCPOLYLOOP', { Polygon: f.outer.map(function (v) { return pt(v.ix); }) }).id }, Orientation: { e: 'T' } }).id }];
              f.inner.forEach(function (lp) { bounds.push({ r: make4('IFCFACEBOUND', { Bound: { r: make4('IFCPOLYLOOP', { Polygon: lp.map(function (v) { return pt(v.ix); }) }).id }, Orientation: { e: 'T' } }).id }); });
              return { r: make4('IFCFACE', { Bounds: bounds }).id };
            });
          }
          faceCount += F.length;
          var closed = get(fs, 'Closed');
          var force = booleanOperands.has(fs.id) || options.tessellationAsBrep;
          var allClosed = comps.every(isClosed);
          if (closed && closed.e === 'T' && !allClosed && !force) log.warn('fs-notclosed', 'Tessellaties gemarkeerd als gesloten (Closed=.T.) blijken open; omgezet als vlakkenmodel', fs.id);
          if (closed && closed.e !== 'F' && !(closed.e === 'T') && allClosed) log.info('fs-detclosed', 'Tessellaties zonder Closed-aanduiding die gesloten blijken, omgezet naar IfcFacetedBrep', fs.id);
          if ((allClosed && !(closed && closed.e === 'F')) || force) {
            comps.forEach(function (cp, k) {
              var sh = make4('IFCCLOSEDSHELL', { CfsFaces: makeFaces(cp) });
              var b = make4('IFCFACETEDBREP', { Outer: { r: sh.id } }, k === 0 ? fs.id : undefined);
              if (k > 0) { var l = extraItems.get(fs.id); if (!l) extraItems.set(fs.id, l = []); l.push(b.id); }
            });
            converted.set(fs.id, 'brep');
          } else {
            var sets = comps.map(function (cp) { return { r: make4('IFCCONNECTEDFACESET', { CfsFaces: makeFaces(cp) }).id }; });
            make4('IFCFACEBASEDSURFACEMODEL', { FbsmFaces: sets }, fs.id);
            converted.set(fs.id, 'surface');
          }
          if (comps.length > 1) log.info('fs-split', 'Tessellaties met meerdere losse delen gesplitst in afzonderlijke samenhangende vlakkensets (BRP002)', fs.id);
        }
        each('IFCTRIANGULATEDIRREGULARNETWORK', function (fs) {
          var ci = get(fs, 'CoordIndex') || [];
          facesetToBrep(fs, ci.map(function (tri) { return { outer: tri }; }));
          triCount++;
        });
        each('IFCTRIANGULATEDFACESET', function (fs) {
          var ci = get(fs, 'CoordIndex') || [];
          facesetToBrep(fs, ci.map(function (tri) { return { outer: tri }; }));
          triCount++;
        });
        each('IFCPOLYGONALFACESET', function (fs) {
          var fl = (get(fs, 'Faces') || []).map(function (fr) {
            var f = deref(fr); if (!f) return { outer: [] };
            toDelete.add(f.id);
            return { outer: get(f, 'CoordIndex') || [], inner: f.type === 'IFCINDEXEDPOLYGONALFACEWITHVOIDS' ? get(f, 'InnerCoordIndices') : [] };
          });
          facesetToBrep(fs, fl);
          polyCount++;
        });
        if (triCount || polyCount) log.info('fs', (triCount + polyCount) + ' tessellaties (' + triCount + ' IfcTriangulatedFaceSet, ' + polyCount + ' IfcPolygonalFaceSet) omgezet naar IfcFacetedBrep/IfcFaceBasedSurfaceModel (' + faceCount + ' vlakken)');
        if (skipped) log.warn('fs-degenerate', skipped + ' gedegenereerde vlakken (minder dan 3 unieke punten) overgeslagen');
        each('IFCINDEXEDCOLOURMAP', function () { log.warn('colourmap', 'IfcIndexedColourMap (kleur per vlak) bestaat niet in IFC2x3 en is weggelaten'); });
        each('IFCINDEXEDTRIANGLETEXTUREMAP', function () { log.warn('texmap', 'IfcIndexedTriangleTextureMap bestaat niet in IFC2x3 en is weggelaten'); });

        /* -- IfcIndexedPolyCurve -> IfcPolyline (bogen gediscretiseerd) */
        var pcCount = 0, arcCount = 0;
        each('IFCINDEXEDPOLYCURVE', function (pc) {
          var pl = deref(get(pc, 'Points'));
          var coords = pl ? get(pl, 'CoordList') : null;
          if (!coords) return;
          toDelete.add(pl.id);
          var dim = coords[0] ? coords[0].length : 2;
          var seq = []; // each: {raw:[...]} or {val:[...]}
          function pushIdx(ix) { var c = coords[ix - 1]; if (!c) return; var last = seq[seq.length - 1]; if (last && last.ix === ix) return; seq.push({ ix: ix, raw: c }); }
          var segs = get(pc, 'Segments');
          if (!segs || !segs.length) coords.forEach(function (c, k) { pushIdx(k + 1); });
          else segs.forEach(function (sg) {
            var idx = (sg.v || []).map(num);
            if (sg.t === 'IFCARCINDEX' && idx.length === 3) {
              arcCount++;
              var P = idx.map(function (ix) { var c = coords[ix - 1].map(num); while (c.length < 3) c.push(0); return c; });
              pushIdx(idx[0]);
              arcPoints(P[0], P[1], P[2]).forEach(function (q) { seq.push({ val: q.slice(0, dim) }); });
              pushIdx(idx[2]);
            } else idx.forEach(pushIdx);
          });
          var ptCache = {}; // zelfde index -> zelfde IfcCartesianPoint (GEM111: gesloten polyline sluit met hetzelfde punt)
          var refs = seq.map(function (p) {
            if (p.ix && ptCache[p.ix]) return ptCache[p.ix];
            var c = p.raw ? p.raw.map(function (x) { return { n: x.n.indexOf('.') < 0 && x.n.indexOf('E') < 0 ? x.n + '.' : x.n }; }) : p.val.map(function (x) { return { n: real(x) }; });
            var ref = { r: make4('IFCCARTESIANPOINT', { Coordinates: c }).id };
            if (p.ix) ptCache[p.ix] = ref;
            return ref;
          });
          if (refs.length < 2) return;
          make4('IFCPOLYLINE', { Points: refs }, pc.id);
          pcCount++;
        });
        if (pcCount) log.info('polycurve', pcCount + ' IfcIndexedPolyCurve omgezet naar IfcPolyline' + (arcCount ? ' (' + arcCount + ' bogen benaderd met lijnsegmenten)' : ''));

        /* -- IfcShapeRepresentation: RepresentationType bijwerken */
        var CURVE_TYPES = { Curve: 1, Curve3D: 1 };
        ['IFCSHAPEREPRESENTATION'].forEach(function (rt) {
          each(rt, function (rep) {
            var items = get(rep, 'Items') || [];
            if (extraItems.size) { var more = []; items.forEach(function (it) { (extraItems.get(it.r) || []).forEach(function (x) { more.push({ r: x }); }); }); if (more.length) { items = items.concat(more); set(rep, 'Items', items); } }
            var typ = unstr(get(rep, 'RepresentationType'));
            var kinds = items.map(function (it) { return converted.get(it.r); }).filter(Boolean);
            if (kinds.length || typ === 'Tessellation') {
              var allBrep = items.every(function (it) { return converted.get(it.r) === 'brep' || (M.get(it.r) && M.get(it.r).type === 'IFCFACETEDBREP'); });
              set(rep, 'RepresentationType', str(allBrep ? 'Brep' : 'SurfaceModel'));
            } else if (typ && CURVE_TYPES[typ]) {
              var gcs = make4('IFCGEOMETRICCURVESET', { Elements: items });
              set(rep, 'Items', [{ r: gcs.id }]);
              set(rep, 'RepresentationType', str('GeometricCurveSet'));
            } else if (typ === 'AdvancedBrep') {
              log.warn('advbrep', 'Representaties van type AdvancedBrep (NURBS) bestaan niet in IFC2x3; deze geometrie vervalt');
            }
          });
        });

        if (extraItems.size) {
          each('IFCSTYLEDITEM', function (si) { var it = get(si, 'Item'); (it && extraItems.get(it.r) || []).forEach(function (x) { var c = { id: newId(), type: si.type, args: si.args.slice() }; c.args[SS(t4(si)).attrIndex(t4(si), 'Item')] = { r: x }; M.set(c.id, c); (byType.IFCSTYLEDITEM || (byType.IFCSTYLEDITEM = [])).push(c); }); });
          each('IFCPRESENTATIONLAYERASSIGNMENT', function (la) { var ai = get(la, 'AssignedItems') || []; var add = []; ai.forEach(function (x) { (extraItems.get(x.r) || []).forEach(function (e) { add.push({ r: e }); }); }); if (add.length) set(la, 'AssignedItems', ai.concat(add)); });
        }
        /* -- IfcStyledItem: stijlen verpakken in één IfcPresentationStyleAssignment */
        var psaCache = new Map(), wrapped = 0;
        each('IFCSTYLEDITEM', function (si) {
          var styles = get(si, 'Styles') || [];
          var direct = [], all = [], hadPSA = false;
          styles.forEach(function (sr) {
            var st = deref(sr); if (!st) return;
            if (st.type === 'IFCPRESENTATIONSTYLEASSIGNMENT') { hadPSA = true; (get(st, 'Styles') || []).forEach(function (x) { all.push(x); }); }
            else { direct.push(sr); all.push(sr); }
          });
          if (!direct.length && styles.length <= 1) return;
          var key = all.map(function (x) { return x.r; }).join(',');
          var psa = psaCache.get(key);
          if (!psa) { psa = make4('IFCPRESENTATIONSTYLEASSIGNMENT', { Styles: all }); psaCache.set(key, psa); }
          set(si, 'Styles', [{ r: psa.id }]);
          wrapped++;
        });
        if (wrapped) log.info('styles', wrapped + ' IfcStyledItem-stijlen verpakt in IfcPresentationStyleAssignment (IFC2x3-structuur)');
        var transp = 0;
        each('IFCSURFACESTYLESHADING', function (sh) {
          var t = get(sh, 'Transparency');
          if (t && num(t) > 0) {
            make4('IFCSURFACESTYLERENDERING', { SurfaceColour: get(sh, 'SurfaceColour'), Transparency: t, ReflectanceMethod: { e: 'NOTDEFINED' } }, sh.id);
            transp++;
          }
        });
        if (transp) log.info('transp', transp + ' transparante IfcSurfaceStyleShading omgezet naar IfcSurfaceStyleRendering (transparantie behouden)');

        /* -- materialen: profiel- en constituentensets -> IfcMaterial / IfcMaterialList */
        var matSets = 0;
        function materialsOf(setInst, listAttr) {
          var mats = [], seen = {};
          (get(setInst, listAttr) || []).forEach(function (r) { var c = deref(r); var m = c ? get(c, 'Material') : null; if (m && m.r && !seen[m.r]) { seen[m.r] = 1; mats.push(m); } if (c) toDelete.add(c.id); });
          return mats;
        }
        [['IFCMATERIALCONSTITUENTSET', 'MaterialConstituents'], ['IFCMATERIALPROFILESET', 'MaterialProfiles']].forEach(function (p) {
          each(p[0], function (ms) {
            var mats = materialsOf(ms, p[1]);
            if (mats.length === 1) alias.set(ms.id, mats[0].r);
            else if (mats.length > 1) make4('IFCMATERIALLIST', { Materials: mats }, ms.id);
            matSets++;
          });
        });
        ['IFCMATERIALPROFILESETUSAGE', 'IFCMATERIALPROFILESETUSAGETAPERING'].forEach(function (tp) {
          each(tp, function (u) { var ps = get(u, 'ForProfileSet'); if (ps && ps.r) { alias.set(u.id, ps.r); toDelete.add(u.id); matSets++; } });
        });
        if (matSets) log.info('matsets', matSets + ' IFC4 materiaalsets (profiel/constituent) omgezet naar IfcMaterial of IfcMaterialList');

        /* -- property sets aan typen: IFC2x3 gebruikt IfcTypeObject.HasPropertySets */
        var typePsets = 0;
        each('IFCRELDEFINESBYPROPERTIES', function (rel) {
          var rpd = get(rel, 'RelatingPropertyDefinition');
          var psets = rpd && rpd.t ? (rpd.v || []) : (rpd ? [rpd] : []);
          var objs = get(rel, 'RelatedObjects') || [];
          var keep = [];
          objs.forEach(function (o) {
            var oi = deref(o);
            if (oi && is4(oi, 'IfcTypeObject')) {
              var hp = get(oi, 'HasPropertySets') || [];
              psets.forEach(function (p) { if (!hp.some(function (x) { return x.r === p.r; })) hp.push(p); });
              set(oi, 'HasPropertySets', hp);
              typePsets++;
            } else keep.push(o);
          });
          if (!keep.length) { toDelete.add(rel.id); return; }
          set(rel, 'RelatedObjects', keep);
          if (psets.length > 1 || (rpd && rpd.t)) {
            set(rel, 'RelatingPropertyDefinition', psets[0]);
            psets.slice(1).forEach(function (p) {
              make4('IFCRELDEFINESBYPROPERTIES', { GlobalId: str(guid()), OwnerHistory: get(rel, 'OwnerHistory'), RelatedObjects: keep, RelatingPropertyDefinition: p });
            });
          }
        });
        if (typePsets) log.info('typepsets', typePsets + ' property-set-koppelingen aan typen verplaatst naar IfcTypeObject.HasPropertySets');

        /* -- poorten: IfcRelNests (IFC4) -> IfcRelConnectsPortToElement (IFC2x3) */
        var ports = 0;
        each('IFCRELNESTS', function (rel) {
          var host = deref(get(rel, 'RelatingObject'));
          var rel_objs = get(rel, 'RelatedObjects') || [];
          if (!host || !is4(host, 'IfcElement') || !rel_objs.length) return;
          var allPorts = rel_objs.every(function (o) { return is4(deref(o), 'IfcPort'); });
          if (!allPorts) return;
          rel_objs.forEach(function (o) {
            make4('IFCRELCONNECTSPORTTOELEMENT', { GlobalId: str(guid()), OwnerHistory: get(rel, 'OwnerHistory'), RelatingPort: o, RelatedElement: { r: host.id } });
            ports++;
          });
          toDelete.add(rel.id);
        });
        if (ports) log.info('ports', ports + ' poorten van IfcRelNests omgezet naar IfcRelConnectsPortToElement');

        /* -- georeferentie: IfcMapConversion/IfcProjectedCRS -> ePSet_MapConversion / ePSet_ProjectedCRS op IfcSite */
        (byType.IFCMAPCONVERSIONSCALED || []).forEach(function (x) { (byType.IFCMAPCONVERSION || (byType.IFCMAPCONVERSION = [])).push(x); });
        each('IFCMAPCONVERSION', function (mc) {
          var crs = deref(get(mc, 'TargetCRS'));
          var host = (byType.IFCSITE || [])[0] || (byType.IFCPROJECT || [])[0];
          toDelete.add(mc.id);
          if (!host) return;
          function prop(name, typed, v) { if (v === null || v === undefined) return null; return { r: make4('IFCPROPERTYSINGLEVALUE', { Name: str(name), NominalValue: { t: typed, v: v } }).id }; }
          function realv(v) { return v ? { n: real(num(v)) } : null; }
          var p1 = [
            prop('Eastings', 'IFCLENGTHMEASURE', realv(get(mc, 'Eastings'))),
            prop('Northings', 'IFCLENGTHMEASURE', realv(get(mc, 'Northings'))),
            prop('OrthogonalHeight', 'IFCLENGTHMEASURE', realv(get(mc, 'OrthogonalHeight'))),
            prop('XAxisAbscissa', 'IFCREAL', realv(get(mc, 'XAxisAbscissa'))),
            prop('XAxisOrdinate', 'IFCREAL', realv(get(mc, 'XAxisOrdinate'))),
            prop('Scale', 'IFCREAL', get(mc, 'Scale') ? realv(get(mc, 'Scale')) : { n: '1.' })
          ].filter(Boolean);
          function attach(name, props) {
            var ps = make4('IFCPROPERTYSET', { GlobalId: str(guid()), OwnerHistory: ohId ? { r: ohId } : null, Name: str(name), HasProperties: props });
            make4('IFCRELDEFINESBYPROPERTIES', { GlobalId: str(guid()), OwnerHistory: ohId ? { r: ohId } : null, RelatedObjects: [{ r: host.id }], RelatingPropertyDefinition: { r: ps.id } });
          }
          attach('ePSet_MapConversion', p1);
          if (crs) {
            toDelete.add(crs.id);
            var unit = deref(get(crs, 'MapUnit'));
            var unitName = unit ? (unstr(get(unit, 'Name')) || (get(unit, 'Name') && get(unit, 'Name').e) || '') : '';
            if (unit && get(unit, 'Prefix') && get(unit, 'Prefix').e) unitName = get(unit, 'Prefix').e + unitName;
            var p2 = [
              prop('Name', 'IFCLABEL', get(crs, 'Name')),
              prop('Description', 'IFCTEXT', get(crs, 'Description')),
              prop('GeodeticDatum', 'IFCIDENTIFIER', get(crs, 'GeodeticDatum')),
              prop('VerticalDatum', 'IFCIDENTIFIER', get(crs, 'VerticalDatum')),
              prop('MapProjection', 'IFCIDENTIFIER', get(crs, 'MapProjection')),
              prop('MapZone', 'IFCIDENTIFIER', get(crs, 'MapZone')),
              unitName ? prop('MapUnit', 'IFCLABEL', str(unitName)) : null
            ].filter(Boolean);
            attach('ePSet_ProjectedCRS', p2);
          }
          log.info('georef', 'Georeferentie (IfcMapConversion' + (crs ? ' + IfcProjectedCRS' : '') + ') vastgelegd als ePSet_MapConversion' + (crs ? ' / ePSet_ProjectedCRS' : '') + ' op ' + S4.upper[host.type] + ' #' + host.id + ' (buildingSMART User Guide for Geo-referencing in IFC)');
        });

        /* -- classificatie */
        var clsRefCache = new Map(), clsFix = 0;
        each('IFCRELASSOCIATESCLASSIFICATION', function (rel) {
          var rc = deref(get(rel, 'RelatingClassification'));
          if (rc && rc.type === 'IFCCLASSIFICATION') {
            var ref = clsRefCache.get(rc.id);
            if (!ref) { ref = make4('IFCCLASSIFICATIONREFERENCE', { Name: get(rc, 'Name'), ReferencedSource: { r: rc.id } }); clsRefCache.set(rc.id, ref); }
            set(rel, 'RelatingClassification', { r: ref.id });
            clsFix++;
          }
        });
        each('IFCCLASSIFICATIONREFERENCE', function (cr) {
          var src = deref(get(cr, 'ReferencedSource')), guard = 0;
          while (src && src.type === 'IFCCLASSIFICATIONREFERENCE' && guard++ < 50) src = deref(get(src, 'ReferencedSource'));
          set(cr, 'ReferencedSource', src && src.type === 'IFCCLASSIFICATION' ? { r: src.id } : null);
        });
        if (clsFix) log.info('cls', clsFix + ' directe IfcClassification-koppelingen omgezet via IfcClassificationReference');

        /* -- ruimtes: PredefinedType INTERNAL/EXTERNAL -> InteriorOrExteriorSpace */
        ctx.spaceIO = new Map();
        each('IFCSPACE', function (sp) { var p = get(sp, 'PredefinedType'); if (p && (p.e === 'INTERNAL' || p.e === 'EXTERNAL')) ctx.spaceIO.set(sp.id, p.e); });
        each('IFCEXTERNALSPATIALELEMENT', function (sp) { ctx.spaceIO.set(sp.id, 'EXTERNAL'); });

        /* -- structuur-aandachtspunten voor IFC2x3 Coordination View 2.0 (bSI SPS001) */
        var nSites = (byType.IFCSITE || []).length, nBld = (byType.IFCBUILDING || []).length + ['IFCBRIDGE', 'IFCROAD', 'IFCRAILWAY', 'IFCMARINEFACILITY', 'IFCFACILITY'].reduce(function (a2, t) { return a2 + (byType[t] || []).length; }, 0);
        if (nSites > 1) log.warn('sites', nSites + ' IfcSite-instanties in het bronmodel; IFC2x3 Coordination View 2.0 staat er één toe (buildingSMART SPS001). De structuur is ongewijzigd overgenomen');
        if (!nBld) log.warn('nobuilding', 'Geen gebouw of bouwwerk in het bronmodel; IFC2x3 Coordination View 2.0 verwacht minstens één IfcBuilding (buildingSMART SPS001)');

        /* -- aliassen en opruimen */
        if (alias.size) {
          var resolve = function (id) { var g = 0; while (alias.has(id) && g++ < 20) id = alias.get(id); return id; };
          var fix = function (v) {
            if (!v) return v;
            if (Array.isArray(v)) { for (var k = 0; k < v.length; k++) v[k] = fix(v[k]); return v; }
            if (v.r !== undefined && alias.has(v.r)) return { r: resolve(v.r) };
            return v;
          };
          M.forEach(function (inst) { if (!alias.has(inst.id)) fix(inst.args); });
          alias.forEach(function (_, id) { M.delete(id); });
        }
        toDelete.forEach(function (id) { M.delete(id); });
      }

      /* ---------------------------------------------- phase A/B: per instance naar IFC2x3 */
      function targetClass(n4) {
        if (CLASS_MAP[n4]) return { cls: CLASS_MAP[n4], kind: 'hernoemd' };
        var e3 = S3.ents[n4];
        if (e3 && !e3.a) return { cls: n4, kind: 'identiek' };
        var x = S4.ents[n4] ? S4.ents[n4].s : null;
        while (x) {
          if (S3.ents[x] && !S3.ents[x].a) return { cls: x, kind: 'gegeneraliseerd' };
          if (S3.ents[x] && S3.ents[x].a) break;
          x = S4.ents[x].s;
        }
        if (S4.isSub(n4, 'IfcElement')) return { cls: 'IfcBuildingElementProxy', kind: 'gegeneraliseerd' };
        if (S4.isSub(n4, 'IfcElementType')) return { cls: 'IfcBuildingElementProxyType', kind: 'gegeneraliseerd' };
        if (S4.isSub(n4, 'IfcTypeProduct')) return { cls: 'IfcTypeProduct', kind: 'gegeneraliseerd' };
        if (S4.isSub(n4, 'IfcFacility')) return { cls: 'IfcBuilding', kind: 'gegeneraliseerd' };
        if (S4.isSub(n4, 'IfcFacilityPart')) return { cls: 'IfcBuildingStorey', kind: 'gegeneraliseerd' };
        if (S4.isSub(n4, 'IfcSpatialElement')) return { cls: 'IfcSpace', kind: 'gegeneraliseerd' };
        if (n4 === 'IfcAlignment' || n4 === 'IfcReferent') return { cls: 'IfcBuildingElementProxy', kind: 'gegeneraliseerd' };
        return { cls: null, kind: 'verwijderd' };
      }

      function mapAll() {
        var cls = new Map();      // id -> IFC2x3 class
        var orig = new Map();     // id -> IFC4 class
        var statMap = {};
        var tcCache = {};
        M.forEach(function (inst, id) {
          var n4 = U(inst.type);
          if (!n4) { log.warn('unknown', 'Onbekende entiteit ' + inst.type + ' (niet in ' + srcLabel + ') verwijderd', id); return; }
          var tc = tcCache[n4] || (tcCache[n4] = targetClass(n4));
          orig.set(id, n4);
          var key = n4 + '→' + (tc.cls || '—');
          var st = statMap[key] || (statMap[key] = { from: n4, to: tc.cls, kind: tc.kind, count: 0 });
          st.count++;
          if (tc.cls) cls.set(id, tc.cls);
        });
        Object.keys(statMap).forEach(function (k) {
          var st = statMap[k];
          if (st.kind === 'verwijderd') log.warn('drop-' + st.from, st.count + '× ' + st.from + ' heeft geen equivalent in IFC2x3 en is verwijderd');
          if (st.kind === 'gegeneraliseerd') log.info('gen-' + st.from, st.count + '× ' + st.from + ' gegeneraliseerd naar ' + st.to);
        });

        var out = { insts: new Map(), order: [], dropped: new Set(), dropReason: new Map(), cls: cls, orig: orig, mapStats: Object.keys(statMap).map(function (k) { return statMap[k]; }).sort(function (a, b) { return b.count - a.count; }) };
        var defaultAx2 = null;
        function addTarget(c3, args) { var id = newId(); out.insts.set(id, { id: id, cls: c3, args: args }); out.order.push(id); cls.set(id, c3); return id; }
        function ax2d() {
          if (defaultAx2) return defaultAx2;
          var p = addTarget('IfcCartesianPoint', [[{ n: '0.' }, { n: '0.' }]]);
          defaultAx2 = addTarget('IfcAxis2Placement2D', [{ r: p }, null]);
          return defaultAx2;
        }
        function renameFor(c3, an) {
          var x = c3;
          while (x) { if (RENAMES[x] && RENAMES[x][an]) return RENAMES[x][an]; x = S3.ents[x].s; }
          return null;
        }

        /* --- waarde naar IFC2x3-type: retourneert {v} of {bad:reden} */
        function coerce(v, te, extra) {
          if (v === null || v === undefined || v === DERIVED) return { v: null };
          if (Array.isArray(te)) {
            if (!Array.isArray(v)) return { bad: 'geen lijst' };
            var res = [], lost = 0;
            for (var k = 0; k < v.length; k++) { var r = coerce(v[k], te[1], extra); if (r.v === null || r.v === undefined) { lost++; continue; } res.push(r.v); }
            if (lost && extra) extra.lost = (extra.lost || 0) + lost;
            if (res.length < te[2]) return { bad: 'te weinig elementen (' + res.length + '<' + te[2] + ')' };
            return { v: res };
          }
          switch (te) {
            case 'REAL': case 'NUMBER':
              if (v.n === undefined) return { bad: 'geen getal' };
              if (te === 'REAL' && !/[.eE]/.test(v.n)) return { v: { n: v.n + '.' } };
              return { v: v };
            case 'INTEGER':
              if (v.n === undefined) return { bad: 'geen geheel getal' };
              if (/[.eE]/.test(v.n)) { var f = parseFloat(v.n); return { v: { n: String(Math.round(f)) } }; }
              return { v: v };
            case 'STRING': if (v.s !== undefined) return { v: v }; if (v.e !== undefined) return { v: { s: v.e } }; return { bad: 'geen tekst' };
            case 'BOOLEAN': if (v.e === 'T' || v.e === 'F') return { v: v }; if (v.e === 'U') return { v: { e: 'F' } }; return { bad: 'geen boolean' };
            case 'LOGICAL': if (v.e === 'T' || v.e === 'F' || v.e === 'U') return { v: v }; return { bad: 'geen logical' };
            case 'BINARY': if (v.b !== undefined) return { v: v }; return { bad: 'geen binary' };
          }
          var T = S3.types[te];
          if (T) {
            if (T.k === 'enum') {
              var ev = v.e !== undefined ? v.e : (v.s !== undefined ? unstr(v).toUpperCase().replace(/[^A-Z0-9_]/g, '_') : null);
              if (ev === null) return { bad: 'geen enumeratie' };
              if (T.v.indexOf(ev) >= 0) return { v: { e: ev } };
              return { bad: 'enum', enumType: te, orig: ev };
            }
            if (T.k === 'select') return coerceSelect(v, te, extra);
            return coerce(v.t ? v.v : v, T.t, extra); // defined type
          }
          if (S3.ents[te]) {
            if (v.r !== undefined) {
              var c = cls.get(v.r);
              if (!c) return { bad: 'verwijzing naar verwijderd element #' + v.r };
              if (S3.isSub(c, te)) return { v: v };
              return { bad: c + ' niet toegestaan (verwacht ' + te + ')' };
            }
            var ad = adaptToEntity(v, [te]);
            if (ad) return { v: ad };
            return { bad: 'verwacht verwijzing naar ' + te };
          }
          return { bad: 'onbekend type ' + te };
        }
        function coerceSelect(v, sel, extra) {
          var F = S3.flat(sel);
          if (v.r !== undefined) {
            var c = cls.get(v.r);
            if (!c) return { bad: 'verwijzing naar verwijderd element #' + v.r };
            for (var k = 0; k < F.ents.length; k++) if (S3.isSub(c, F.ents[k])) return { v: v };
            return { bad: c + ' niet toegestaan in ' + sel };
          }
          if (v.t !== undefined) {
            var tn = S3.typeUpper[v.t];
            if (tn && F.types[tn]) { var r = coerce(v.v, tn, extra); return r.v !== null && r.v !== undefined ? { v: { t: v.t, v: r.v } } : r; }
            var n4 = S4.typeUpper[v.t];
            var cands = (n4 && TYPED_MAP[n4]) || [];
            if (n4) { var sb = S4.simpleBase(n4); cands = cands.concat(sb ? BASE_FALLBACK[sb] || [] : []); }
            if (tn && !F.types[tn]) { var sb3 = S3.simpleBase(tn); cands = cands.concat(sb3 ? BASE_FALLBACK[sb3] : []); }
            for (var j = 0; j < cands.length; j++) {
              if (F.types[cands[j]]) { var r2 = coerce(v.v, cands[j], extra); if (r2.v !== null && r2.v !== undefined) { if (extra) extra.retyped = (extra.retyped || 0) + 1; return { v: { t: cands[j].toUpperCase(), v: r2.v } }; } }
            }
            return { bad: v.t + ' niet toegestaan in ' + sel };
          }
          if (v.e !== undefined) {
            for (var tt in F.types) { if (S3.types[tt] && S3.types[tt].k === 'enum' && S3.types[tt].v.indexOf(v.e) >= 0) return { v: v }; }
          }
          var ad = adaptToEntity(v, F.ents);
          if (ad) return { v: ad };
          return { bad: 'ongetypeerde waarde in select ' + sel };
        }
        function adaptToEntity(v, ents) {
          // ISO-datum/tijd als tekst -> IfcCalendarDate / IfcDateAndTime
          if (v.s === undefined) return null;
          var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?)?/.exec(unstr(v));
          if (!m) return null;
          var want = function (n) { return ents.some(function (e) { return S3.isSub(n, e); }); };
          var date = function () { return addTarget('IfcCalendarDate', [{ n: String(+m[3]) }, { n: String(+m[2]) }, { n: String(+m[1]) }]); };
          if (m[4] && want('IfcDateAndTime')) {
            var tm = addTarget('IfcLocalTime', [{ n: String(+m[4]) }, { n: String(+m[5]) }, m[6] ? { n: real(parseFloat(m[6])) } : null, null, null]);
            return { r: addTarget('IfcDateAndTime', [{ r: date() }, { r: tm }]) };
          }
          if (want('IfcCalendarDate')) return { r: date() };
          return null;
        }
        function makeDefault(a, c3) {
          var te = a.type;
          if (Array.isArray(te)) return undefined;
          if (te === 'IfcOwnerHistory') return ctx.ohId ? { r: ctx.ohId } : undefined;
          if (te === 'IfcGloballyUniqueId') return str(guid());
          if (te === 'IfcTimeStamp') return { n: String(Math.floor(Date.now() / 1000)) };
          if (te === 'IfcAxis2Placement2D' || (te === 'IfcAxis2Placement' && S3.isSub(c3, 'IfcProfileDef'))) return { r: ax2d() };
          var T = S3.types[te];
          if (T && T.k === 'enum') {
            if (ENUM_DEFAULTS[te] && T.v.indexOf(ENUM_DEFAULTS[te]) >= 0) return { e: ENUM_DEFAULTS[te] };
            var pref = ['NOTDEFINED', 'NOCHANGE', 'USERDEFINED'];
            for (var k = 0; k < pref.length; k++) if (T.v.indexOf(pref[k]) >= 0) return { e: pref[k] };
            return undefined;
          }
          var sb = S3.simpleBase(te);
          if (sb === 'BOOLEAN') return { e: 'F' };
          if (sb === 'LOGICAL') return { e: 'U' };
          if (sb === 'STRING') return str('');
          if (sb === 'REAL' || sb === 'NUMBER') return { n: '0.' };
          if (sb === 'INTEGER') return { n: '0' };
          return undefined;
        }

        var keepClass = options.keepClassInObjectType !== false;
        M.forEach(function (inst, id) {
          var c3 = cls.get(id);
          if (!c3) return;
          var n4 = orig.get(id);
          var src = SS(n4).attrs(n4), dict = {};
          for (var k = 0; k < src.length; k++) dict[src[k].name] = inst.args[k];
          // klasse-specifieke aanvullingen
          if (c3 === 'IfcSpace' && ctx.spaceIO.has(id) && !dict.InteriorOrExteriorSpace) dict.InteriorOrExteriorSpace = { e: ctx.spaceIO.get(id) };
          var tgt = S3.attrs(c3), args = new Array(tgt.length), extra = {}, drop = null;
          var badEnums = [];
          for (var j = 0; j < tgt.length; j++) {
            var a = tgt[j];
            if (a.derived) { args[j] = DERIVED; continue; }
            var v = dict[a.name];
            if (v === undefined) { var rn = renameFor(c3, a.name); if (rn) v = dict[rn]; }
            var r = coerce(v === undefined ? null : v, a.type, extra);
            if (r.bad === 'enum') { badEnums.push({ j: j, a: a, orig: r.orig, type: r.enumType }); args[j] = null; continue; }
            if (r.bad) { log.warn('bad-' + c3 + '.' + a.name, c3 + '.' + a.name + ': ' + r.bad.replace(/#\d+/, '#…') + (a.opt ? ' — waarde weggelaten' : ''), id); }
            var val = r.bad ? null : r.v;
            if (val === null && !a.opt) {
              var d = makeDefault(a, c3);
              if (d === undefined) { drop = c3 + '.' + a.name + ' is verplicht maar ontbreekt/ongeldig'; break; }
              if (v !== undefined && v !== null && v !== DERIVED && r.bad) log.warn('def-' + c3 + '.' + a.name, c3 + '.' + a.name + ': ongeldige waarde vervangen door standaardwaarde ' + ser(d), id);
              else log.info('def-' + c3 + '.' + a.name, c3 + '.' + a.name + ' (verplicht in IFC2x3) ingevuld met ' + (d.r ? 'standaardobject' : ser(d)), id);
              val = d;
            }
            args[j] = val;
          }
          // oorspronkelijke klasse vastleggen bij generalisatie
          if (keepClass && n4 !== c3 && !CLASS_MAP[n4]) {
            var oi = S3.attrIndex(c3, 'ObjectType'); if (oi < 0) oi = S3.attrIndex(c3, 'ElementType');
            if (oi >= 0 && !args[oi]) {
              var pd = dict.PredefinedType && dict.PredefinedType.e && dict.PredefinedType.e !== 'NOTDEFINED' && dict.PredefinedType.e !== 'USERDEFINED' ? '.' + dict.PredefinedType.e : '';
              args[oi] = str(n4 + pd);
            }
          }
          if (!drop) {
            // ongeldige enumeraties: USERDEFINED + ObjectType/ElementType, anders NOTDEFINED
            badEnums.forEach(function (b) {
              var T = S3.types[b.type];
              var otIdx = S3.attrIndex(c3, 'ObjectType'); if (otIdx < 0) otIdx = S3.attrIndex(c3, 'ElementType');
              if (T.v.indexOf('USERDEFINED') >= 0 && otIdx >= 0) {
                args[b.j] = { e: 'USERDEFINED' };
                if (!args[otIdx]) args[otIdx] = str(b.orig);
                log.info('enum-' + b.type, b.type + ': Bronwaarde .' + b.orig + '. bestaat niet in IFC2x3 → .USERDEFINED. met ' + S3.attrs(c3)[otIdx].name + '=\'' + b.orig + '\'', id);
              } else if (T.v.indexOf('NOTDEFINED') >= 0) {
                args[b.j] = { e: 'NOTDEFINED' };
                log.info('enum-' + b.type, b.type + ': Bronwaarde .' + b.orig + '. bestaat niet in IFC2x3 → .NOTDEFINED.', id);
              } else if (b.a.opt) {
                log.warn('enum-' + b.type, b.type + ': Bronwaarde .' + b.orig + '. bestaat niet in IFC2x3 — weggelaten', id);
              } else {
                var d = makeDefault(b.a, c3);
                if (d === undefined) drop = b.type + ' .' + b.orig + '. heeft geen IFC2x3-equivalent';
                else { args[b.j] = d; log.warn('enum-' + b.type, b.type + ': .' + b.orig + '. → ' + ser(d), id); }
              }
            });
          }
          if (drop) { out.dropped.add(id); out.dropReason.set(id, drop); log.warn('dropreq-' + c3, c3 + ' verwijderd: ' + drop, id); }
          if (extra.lost) log.warn('lost-' + c3, c3 + ': ongeldige elementen uit lijsten verwijderd', id);
          if (extra.retyped) log.info('retype', 'IFC4-waardetypen (bv. IfcPositiveInteger, IfcDate, IfcURIReference) omgezet naar IFC2x3-equivalent');
          out.insts.set(id, { id: id, cls: c3, args: args });
          out.order.push(id);
        });
        out.order.sort(function (a, b) { return a - b; });
        return out;
      }

      /* ---------------------------------------------- phase C: verwijderingen doorvoeren */
      function cascade(out) {
        var refBy = new Map();
        function scan(v, id) {
          if (!v) return;
          if (Array.isArray(v)) { for (var k = 0; k < v.length; k++) scan(v[k], id); return; }
          if (v.r !== undefined) { var l = refBy.get(v.r); if (!l) refBy.set(v.r, l = []); l.push(id); }
          else if (v.t !== undefined) scan(v.v, id);
        }
        out.insts.forEach(function (ti, id) { if (!out.dropped.has(id)) scan(ti.args, id); });
        var queue = Array.from(out.dropped);
        var gone = function (id) { return out.dropped.has(id) || !out.insts.has(id); };
        // verwijzingen naar elementen die nooit zijn omgezet staan al op $ (coerce), dus alleen fase-B drops
        var cascaded = 0;
        while (queue.length) {
          var did = queue.pop();
          (refBy.get(did) || []).forEach(function (rid) {
            if (gone(rid)) return;
            var ti = out.insts.get(rid);
            var attrs = S3.attrs(ti.cls);
            for (var j = 0; j < attrs.length; j++) {
              var a = attrs[j], v = ti.args[j];
              if (!v || a.derived) continue;
              var nv = strip(v);
              if (nv === v) continue;
              if (Array.isArray(a.type) && Array.isArray(nv) && nv.length < a.type[2]) nv = null;
              ti.args[j] = nv;
              if (nv === null && !a.opt) {
                out.dropped.add(rid); out.dropReason.set(rid, 'verwijst naar verwijderd element');
                queue.push(rid); cascaded++;
                log.warn('casc-' + ti.cls, ti.cls + ' verwijderd omdat een verplichte verwijzing (' + a.name + ') naar een verwijderd element wees', rid);
                return;
              }
            }
          });
        }
        function strip(v) {
          if (Array.isArray(v)) {
            var changed = false, res = [];
            for (var k = 0; k < v.length; k++) { var x = strip(v[k]); if (x !== v[k]) changed = true; if (x !== null) res.push(x); }
            return changed ? res : v;
          }
          if (v && v.r !== undefined && gone(v.r)) return null;
          return v;
        }
        if (cascaded) log.info('casc', cascaded + ' afhankelijke elementen mee verwijderd');
      }

      /* ---------------------------------------------- schrijven */
      function write(out, header, opt) {
        var fn = header.FILE_NAME || [];
        var now = new Date();
        var pad = function (x) { return (x < 10 ? '0' : '') + x; };
        var ts = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + 'T' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
        var name = opt.fileName ? str(opt.fileName) : (fn[0] || str('model.ifc'));
        var view = opt.viewDefinition || 'CoordinationView_V2.0';
        var lines = [
          'ISO-10303-21;',
          'HEADER;',
          "FILE_DESCRIPTION(('ViewDefinition [" + view + "]','Converted from " + sid + " by B-IM IFC4 naar IFC2x3 Converter " + VERSION + "'),'2;1');",
          'FILE_NAME(' + [ser(name), "'" + ts + "'", ser(fn[2] || [str('')]), ser(fn[3] || [str('')]), "'B-IM IFC4 naar IFC2x3 Converter " + VERSION + "'", ser(fn[5] || str('')), ser(fn[6] || str(''))].join(',') + ');',
          "FILE_SCHEMA(('IFC2X3'));",
          'ENDSEC;',
          'DATA;'
        ];
        for (var k = 0; k < out.order.length; k++) {
          var id = out.order[k];
          if (out.dropped.has(id)) continue;
          var ti = out.insts.get(id);
          lines.push('#' + id + '=' + ti.cls.toUpperCase() + ser(ti.args) + ';');
        }
        lines.push('ENDSEC;', 'END-ISO-10303-21;', '');
        return lines.join('\n');
      }

      /* ---------------------------------------------- validatie tegen IFC2X3 TC1 */
      function validate(out) {
        var errors = [], count = 0, checked = 0;
        function err(id, msg) { count++; if (errors.length < 200) errors.push('#' + id + ' ' + msg); }
        function chk(v, te) {
          if (Array.isArray(te)) {
            if (!Array.isArray(v)) return 'geen lijst';
            if (v.length < te[2]) return 'te weinig elementen';
            for (var k = 0; k < v.length; k++) { if (v[k] === null) return 'lege waarde in lijst'; var e = chk(v[k], te[1]); if (e) return e; }
            return null;
          }
          switch (te) {
            case 'REAL': return v.n !== undefined && /[.eE]/.test(v.n) ? null : 'geen REAL';
            case 'NUMBER': return v.n !== undefined ? null : 'geen NUMBER';
            case 'INTEGER': return v.n !== undefined && !/[.eE]/.test(v.n) ? null : 'geen INTEGER';
            case 'STRING': return v.s !== undefined ? null : 'geen STRING';
            case 'BOOLEAN': return v.e === 'T' || v.e === 'F' ? null : 'geen BOOLEAN';
            case 'LOGICAL': return v.e === 'T' || v.e === 'F' || v.e === 'U' ? null : 'geen LOGICAL';
            case 'BINARY': return v.b !== undefined ? null : 'geen BINARY';
          }
          var T = S3.types[te];
          if (T) {
            if (T.k === 'enum') return v.e !== undefined && T.v.indexOf(v.e) >= 0 ? null : 'ongeldige enum ' + ser(v) + ' voor ' + te;
            if (T.k === 'def') return v.t !== undefined ? 'getypeerde waarde niet toegestaan' : chk(v, T.t);
            var F = S3.flat(te);
            if (v.r !== undefined) {
              var c = out.cls.get(v.r);
              if (!c || out.dropped.has(v.r) || !out.insts.has(v.r)) return 'verwijzing naar ontbrekend #' + v.r;
              return F.ents.some(function (e) { return S3.isSub(c, e); }) ? null : c + ' niet in ' + te;
            }
            if (v.t !== undefined) { var tn = S3.typeUpper[v.t]; if (!tn || !F.types[tn]) return v.t + ' niet in ' + te; return chk(v.v, tn); }
            if (v.e !== undefined) { for (var tt in F.types) if (S3.types[tt].k === 'enum' && S3.types[tt].v.indexOf(v.e) >= 0) return null; }
            return 'ongetypeerde waarde in select ' + te;
          }
          if (S3.ents[te]) {
            if (v.r === undefined) return 'geen verwijzing (verwacht ' + te + ')';
            var c2 = out.cls.get(v.r);
            if (!c2 || out.dropped.has(v.r) || !out.insts.has(v.r)) return 'verwijzing naar ontbrekend #' + v.r;
            return S3.isSub(c2, te) ? null : c2 + ' is geen ' + te;
          }
          return 'onbekend type ' + te;
        }
        out.insts.forEach(function (ti, id) {
          if (out.dropped.has(id)) return;
          checked++;
          var e3 = S3.ents[ti.cls];
          if (!e3) return err(id, 'onbekende entiteit ' + ti.cls);
          if (e3.a) return err(id, 'abstracte entiteit ' + ti.cls);
          var attrs = S3.attrs(ti.cls);
          if (attrs.length !== ti.args.length) return err(id, ti.cls + ': ' + ti.args.length + ' attributen, verwacht ' + attrs.length);
          for (var j = 0; j < attrs.length; j++) {
            var a = attrs[j], v = ti.args[j];
            if (a.derived) { if (v !== DERIVED) err(id, ti.cls + '.' + a.name + ' moet * zijn'); continue; }
            if (v === null || v === undefined) { if (!a.opt) err(id, ti.cls + '.' + a.name + ' verplicht maar leeg'); continue; }
            var e = chk(v, a.type);
            if (e) err(id, ti.cls + '.' + a.name + ': ' + e);
          }
        });
        return { checked: checked, errorCount: count, errors: errors };
      }
    }

    return { convert: convert, version: VERSION, schemas: { source: [S40.name].concat(S43 ? [S43.name] : []), target: S3.name } };
  }

  /* ------------------------------------------------------------------ geometrie hulp */
  function arcPoints(p1, p2, p3) {
    var sub = function (a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; };
    var add = function (a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; };
    var mul = function (a, s) { return [a[0] * s, a[1] * s, a[2] * s]; };
    var dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
    var cross = function (a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; };
    var u = sub(p2, p1), v = sub(p3, p1), w = cross(u, v), ww = dot(w, w);
    if (ww < 1e-18) return [p2];
    var c = add(p1, mul(cross(sub(mul(v, dot(u, u)), mul(u, dot(v, v))), w), 1 / (2 * ww)));
    var e1 = sub(p1, c), r = Math.sqrt(dot(e1, e1));
    e1 = mul(e1, 1 / r);
    var n = mul(w, 1 / Math.sqrt(ww)), e2 = cross(n, e1);
    var ang = function (q) { var d = sub(q, c); var a = Math.atan2(dot(d, e2), dot(d, e1)); return a <= 0 ? a + 2 * Math.PI : a; };
    var a3 = ang(p3);
    var segs = Math.max(2, Math.ceil(a3 / (Math.PI / 18))); // ~10 graden per segment
    var pts = [];
    for (var k = 1; k < segs; k++) { var t = a3 * k / segs; pts.push(add(c, add(mul(e1, r * Math.cos(t)), mul(e2, r * Math.sin(t))))); }
    return pts;
  }

  function Log() { this.map = new Map(); }
  Log.prototype.add = function (level, key, text, id) {
    var m = this.map.get(key);
    if (!m) { m = { level: level, text: text, count: 0, ids: [] }; this.map.set(key, m); }
    m.count++;
    if (id !== undefined && m.ids.length < 10) m.ids.push(id);
  };
  Log.prototype.info = function (k, t, id) { this.add('info', k, t, id); };
  Log.prototype.warn = function (k, t, id) { this.add('warn', k, t, id); };
  Log.prototype.list = function () { var a = []; this.map.forEach(function (m) { a.push(m); }); var o = { warn: 0, info: 1 }; return a.sort(function (x, y) { return o[x.level] - o[y.level]; }); };

  var api = { createConverter: createConverter, parseStep: parseStep, Schema: Schema, DERIVED: DERIVED, ser: ser, version: VERSION };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IfcConverter = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
