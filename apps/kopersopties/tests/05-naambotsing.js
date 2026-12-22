// Kopersopties: app.js mag geen functies van de IFC-lezer overschrijven (beide staan als script in dezelfde pagina).
const fs = require('fs'), path = require('path');
const { assert } = require('./_hulp');
const functies = f => new Set([...fs.readFileSync(path.join(__dirname, '..', f), 'utf8').matchAll(/^(?:async )?function\*? (\w+)/gm)].map(m => m[1]));
const app = functies('app.js'), dubbel = [...functies('ifc-lezer.js')].filter(n => app.has(n));
assert(!dubbel.length, 'geen dubbele functienamen in app.js en ifc-lezer.js' + (dubbel.length ? ': ' + dubbel.join(', ') : ''));
