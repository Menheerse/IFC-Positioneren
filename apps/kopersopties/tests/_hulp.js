// Hulpjes voor de tests van de Kopersopties-app: de IFC-lezer (ifc-lezer.js) in Node draaien en een klein E-model maken.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// laadt ifc-lezer.js zoals in de browser zonder worker (window.__ifcParse) en geeft parse(tekst of bytes, naam) terug.
// bestand: een andere versie van de lezer (bijv. de oude, om te vergelijken)
function lezer(bestand) {
  const ctx = { window: {}, self: { postMessage() {} }, console, setTimeout, Promise, Map, Set, Math, JSON, RegExp, String, Number, Array, Object, Error, TextDecoder, TextEncoder, Uint8Array, Uint32Array, Int32Array, Float64Array, Float32Array, ArrayBuffer, DataView };
  vm.createContext(ctx);
  for (const f of voorLezer()) vm.runInContext(f.code, ctx, { filename: f.naam });
  vm.runInContext(fs.readFileSync(bestand || path.join(__dirname, '..', 'ifc-lezer.js'), 'utf8'), ctx, { filename: 'ifc-lezer.js' });
  return (data, name) => {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const file = { name, size: bytes.length, text: async () => new TextDecoder().decode(bytes), arrayBuffer: async () => bytes.slice().buffer };
    return ctx.window.__ifcParse(file, 1, () => {});
  };
}
// scripts die in de pagina vóór de lezer staan (zelfde volgorde als in app.html)
function voorLezer() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'app.html'), 'utf8'), root = path.join(__dirname, '..', '..', '..');
  const i = html.indexOf('/*__FILE:apps/kopersopties/ifc-lezer.js__*/'), before = html.slice(0, i);
  return [...before.matchAll(/\/\*__FILE:([A-Za-z0-9_./-]+)__\*\//g)].map(m => ({ naam: m[1], code: fs.readFileSync(path.join(root, m[1]), 'utf8') }));
}

// klein IFC2X3-E-model: één bouwlaag op +2700 mm met elektrapunten (naam, type, x, y, z in mm)
function eModel(points, schema = 'IFC2X3') {
  const L = []; let n = 0; const e = s => { L.push(`#${++n}=${s};`); return n; };
  const p0 = e('IFCCARTESIANPOINT((0.,0.,0.))'), ax0 = e(`IFCAXIS2PLACEMENT3D(#${p0},$,$)`), lp0 = e(`IFCLOCALPLACEMENT($,#${ax0})`);
  const u = e('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)'), ua = e(`IFCUNITASSIGNMENT((#${u}))`);
  const proj = e(`IFCPROJECT('0proj000000000000000001',$,'Test',$,$,$,$,$,#${ua})`);
  const site = e(`IFCSITE('0site000000000000000001',$,'Terrein',$,$,#${lp0},$,$,.ELEMENT.,$,$,$,$,$)`);
  const bld = e(`IFCBUILDING('0bld0000000000000000001',$,'Gebouw',$,$,#${lp0},$,$,.ELEMENT.,$,$,$)`);
  const ps = e('IFCCARTESIANPOINT((0.,0.,2700.))'), axs = e(`IFCAXIS2PLACEMENT3D(#${ps},$,$)`), lps = e(`IFCLOCALPLACEMENT(#${lp0},#${axs})`);
  const st = e(`IFCBUILDINGSTOREY('0st00000000000000000001',$,'01 eerste verdieping',$,$,#${lps},$,$,.ELEMENT.,2700.)`);
  e(`IFCRELAGGREGATES('0ag00000000000000000001',$,$,$,#${proj},(#${site}))`);
  e(`IFCRELAGGREGATES('0ag00000000000000000002',$,$,$,#${site},(#${bld}))`);
  e(`IFCRELAGGREGATES('0ag00000000000000000003',$,$,$,#${bld},(#${st}))`);
  const ids = points.map((q, i) => {
    const p = e(`IFCCARTESIANPOINT((${q.x}.,${q.y}.,${q.z}.))`), ax = e(`IFCAXIS2PLACEMENT3D(#${p},$,$)`), lp = e(`IFCLOCALPLACEMENT(#${lps},#${ax})`);
    const gid = ('0el' + String(i).padStart(19, '0')).slice(0, 22);
    return e(`${q.type || 'IFCFLOWTERMINAL'}('${gid}',$,'${q.name}',$,$,#${lp},$,$)`);
  });
  e(`IFCRELCONTAINEDINSPATIALSTRUCTURE('0ct00000000000000000001',$,$,$,(${ids.map(i => '#' + i).join(',')}),#${st})`);
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('e.ifc','2026-12-14T00:00:00',(''),(''),'','test','');\nFILE_SCHEMA(('${schema}'));\nENDSEC;\nDATA;\n${L.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
}

const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
// functies uit app.js (die verder niet los te laden is): van de naam tot de haakjes weer kloppen, uitgevoerd in een eigen omgeving
function uitApp(namen, omgeving) {
  const js = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const haal = (naam) => {
    const m = new RegExp(`^(?:async )?function ${naam}\\(|^const ${naam} = `, 'm').exec(js); if (!m) throw new Error(`${naam} staat niet in app.js`); let i = m.index, d = 0, z = false;
    for (; i < js.length; i++) { const c = js[i]; if (c === '{' || c === '(' || c === '[') { d++; z = z || c === '{'; } else if (c === '}' || c === ')' || c === ']') d--; if (d === 0 && ((c === '}' && z) || (c === ';' && js.startsWith('const', m.index)))) break; }
    return js.slice(m.index, i + 1).replace(/^const (\w+) = /, 'var $1 = ');
  };
  const ctx = { console, setTimeout, ...omgeving }; vm.createContext(ctx); vm.runInContext(namen.map(haal).join('\n'), ctx); return ctx;
}

module.exports = { uitApp, lezer, eModel, assert };
