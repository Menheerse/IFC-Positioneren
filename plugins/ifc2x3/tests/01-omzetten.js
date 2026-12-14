// Plugin ifc2x3: omzetten van IFC4 naar IFC2x3 met de engine uit de plugin, en het resultaat weer inlezen met de kern.
const path = require('path');
const IFC = require('../../../src/core.js');
const C = require('../convert.js');
const manifest = require('../plugin.json');
const schemas = require('../ifc-schemas.json');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const cat = parts => Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.length)));

assert(manifest.versie === C.version, `één versienummer: plugin.json ${manifest.versie} = engine ${C.version}`);
const conv = C.createConverter(schemas);
const toText = b => { let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return t; };
const toBytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);

const out = {};
for (const kind of ['klant', 'trap']) {
  const src = IFC.demo(kind), M4 = IFC.load(src, kind + '.ifc');
  assert(M4.schema === 'IFC4', `${kind}: bronmodel is IFC4`);
  const r = conv.convert(toText(src), { fileName: kind + '.ifc' });
  assert(r.report.sourceSchema === 'IFC4', `${kind}: rapport noemt bron IFC4`);
  assert(!r.report.validation || r.report.validation.errorCount === 0, `${kind}: geen schemafouten`);
  assert(r.ifc.includes(`IFC4 naar IFC2x3 Converter ${manifest.versie}`), `${kind}: versie ${manifest.versie} in de kop van het bestand`);
  const M3 = IFC.load(toBytes(r.ifc), kind + '_IFC2X3.ifc');
  assert(M3.schema === 'IFC2X3', `${kind}: omgezet model is IFC2X3`);
  assert(M3.placementIds.length === M4.placementIds.length, `${kind}: evenveel plaatsingen (${M3.placementIds.length})`);
  assert(M3.roots.length === M4.roots.length, `${kind}: evenveel wortelplaatsingen`);
  out[kind] = M3;
}
// omgezette modellen samenvoegen, zoals de exportstap schema.unify in de app doet
assert(IFC.check(out.klant, [out.trap]).length === 0, 'samenvoegen na omzetten: geen bezwaren');
const merged = IFC.load(new Uint8Array(cat(IFC.merge(out.klant, null, [{ m: out.trap, T: null }]))), 'samen.ifc');
assert(merged.schema === 'IFC2X3', 'samengevoegd bestand is IFC2X3');
assert(merged.placementIds.length >= out.klant.placementIds.length + out.trap.placementIds.length - 1, 'samengevoegd: plaatsingen van beide modellen');
