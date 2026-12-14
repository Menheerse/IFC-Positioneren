// Hulpjes voor de tests van de Kopersopties-app: de IFC-lezer (ifc-lezer.js) in Node draaien en een klein E-model maken.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// laadt ifc-lezer.js zoals in de browser zonder worker (window.__ifcParse) en geeft parse(tekst, naam) terug
function lezer() {
  const ctx = { window: {}, self: { postMessage() {} }, console, setTimeout, Promise, Map, Set, Math, JSON, RegExp, String, Number, Array, Object, Error };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'ifc-lezer.js'), 'utf8'), ctx, { filename: 'ifc-lezer.js' });
  return (text, name) => ctx.window.__ifcParse({ name, text: async () => text }, 1, () => {});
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
module.exports = { lezer, eModel, assert };
