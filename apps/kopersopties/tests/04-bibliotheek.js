// Kopersopties: bibliotheek-IFC lezen; de meegeleverde bibliotheek dekt alle symbolen van de tool.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { assert } = require('./_hulp');
const root = path.join(__dirname, '..');

// de lezer laden zoals in de hoofdthread (window.__ifcLib)
const ctx = { window: {}, self: { postMessage() {} }, console, setTimeout, TextDecoder, TextEncoder };
vm.createContext(ctx);
const html = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
const voor = html.slice(0, html.indexOf('/*__FILE:apps/kopersopties/ifc-lezer.js__*/'));
for (const m of voor.matchAll(/\/\*__FILE:([A-Za-z0-9_./-]+)__\*\//g)) vm.runInContext(fs.readFileSync(path.join(root, '..', '..', m[1]), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'ifc-lezer.js'), 'utf8'), ctx);

(async () => {
  const b = fs.readFileSync(path.join(root, 'bibliotheek', 'elektra_bibliotheek.ifc'));
  const lib = await ctx.window.__ifcLib({ name: 'elektra_bibliotheek.ifc', arrayBuffer: async () => new Uint8Array(b).buffer });
  assert(lib.schema === 'IFC2X3' && lib.U === 1, 'schema en eenheid (mm) gelezen');
  assert(lib.items.length > 59 && lib.skip === 0, `alle objecten hebben een bruikbare vorm (${lib.items.length})`);
  const keys = JSON.parse('[' + fs.readFileSync(path.join(root, 'app.js'), 'utf8').match(/"keys": \[([^\]]+)\]/)[1] + ']');
  const heeft = new Set(lib.items.flatMap((i) => i.keys));
  const mist = keys.filter((k) => !heeft.has(/^ap3?$/.test(k) ? 'll' : k));
  assert(!mist.length, `alle ${keys.length} symbolen van de tool hebben een object` + (mist.length ? ': mist ' + mist.join(', ') : ''));
  const cee = lib.items.find((i) => i.keys.includes('cee'));
  assert(cee && /^IFCSHAPEREPRESENTATION\(/.test(lib.geo[cee.rep]), 'CEE 400V: vorm als STEP-tekst');
  const open = Object.values(lib.geo).join('').match(/#\d+/g).map((r) => +r.slice(1)).filter((r) => lib.geo[r] == null);
  assert(new Set(open).size === 1, 'alleen de context wijst naar buiten de vorm');
})();
