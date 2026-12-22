// Laadt de rekenkern zoals in de Web Worker: engine.js en regels.js achter elkaar.
const fs = require('fs'), path = require('path'), M = module.constructor, m = new M();
const lees = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
m._compile(lees('engine.js').replace(/\nif\(typeof module[^\n]*\n?$/, '\n') + lees('regels.js') + '\nmodule.exports={run,parse,validate,prepSchema,args,bsiRegels,REGELS};', path.join(__dirname, '..', 'rekenkern.js'));
const S = JSON.parse(lees('schemas.json')), B = JSON.parse(lees('bsi-data.json')), E = m.exports;
module.exports = { ...E, S, B, start: (b, opt) => E.run(b, S, opt || {}, () => {}, B), toets: b => { const x = E.parse(b), SC = S[x.schema] ? E.prepSchema(S[x.schema]) : null; return { m: x, SC, regels: E.bsiRegels(x, SC, B) }; } };
