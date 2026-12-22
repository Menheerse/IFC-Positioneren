// node test/run.js <in.ifc> [out.ifc]
const fs = require('fs');
const path = require('path');
const E = require(path.join(__dirname, '../app/engine.js'));
const schemas = JSON.parse(fs.readFileSync(path.join(__dirname, '../schemas/schemas.json'), 'utf8'));
const conv = E.createConverter(schemas);
const inp = process.argv[2];
const outp = process.argv[3] || inp.replace(/\.ifc$/i, '') + '_IFC2X3.ifc';
const t = Date.now();
const res = conv.convert(fs.readFileSync(inp, 'latin1'), { fileName: path.basename(outp) });
fs.writeFileSync(outp, res.ifc, 'latin1');
const r = res.report;
console.log(`in ${r.inCount}  out ${r.outCount}  ${((Date.now() - t) / 1000).toFixed(2)}s`);
console.log('validatie:', r.validation.checked, 'gecontroleerd,', r.validation.errorCount, 'fouten');
r.validation.errors.slice(0, 25).forEach(e => console.log('  ERR', e));
if (!process.env.QUIET) r.messages.forEach(m => console.log(`  [${m.level}] ${m.count > 1 ? m.count + 'x ' : ''}${m.text}${m.ids.length ? '  (#' + m.ids.slice(0, 3).join(', #') + ')' : ''}`));
