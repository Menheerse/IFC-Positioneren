// src/zip.js: zip met meerdere bestanden (tekst, Uint8Array, Blob), gecomprimeerd waar het kan; uit te pakken met zlib.
const zlib = require('zlib');
const { zipMany } = require('../src/zip.js');
const IFC = require('../src/core.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };

function unzip(buf) {   // centrale map lezen en elk bestand uitpakken
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); let e = buf.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true); const out = {};
  for (let i = 0; i < n; i++) {
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
    const name = buf.subarray(p + 46, p + 46 + nl).toString('utf8');
    const ds = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = buf.subarray(ds, ds + csize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : raw;
    out[name] = { data, method, size }; p += 46 + nl + xl + cl;
  }
  return out;
}

(async () => {
  const ifc = Buffer.from(IFC.demo('klant'));
  const blob = await zipMany([{ name: 'klant.ifc', data: new Uint8Array(ifc) }, { name: 'optielijst – é.csv', data: 'Code;Prijs\r\nAC102;125,00\r\n' }, { name: 'leeg.txt', data: new Blob(['x']) }]);
  const buf = Buffer.from(await blob.arrayBuffer()), z = unzip(buf);
  assert(Object.keys(z).length === 3, 'drie bestanden in de zip');
  assert(z['klant.ifc'] && Buffer.compare(z['klant.ifc'].data, ifc) === 0, 'IFC (Uint8Array) komt ongewijzigd terug');
  assert(z['optielijst – é.csv'] && z['optielijst – é.csv'].data.toString('utf8') === 'Code;Prijs\r\nAC102;125,00\r\n', 'tekst wordt UTF-8, ook in de bestandsnaam');
  assert(z['leeg.txt'] && z['leeg.txt'].data.toString() === 'x', 'Blob wordt meegenomen');
  if (typeof CompressionStream !== 'undefined') assert(z['klant.ifc'].method === 8 && buf.length < ifc.length / 2, `IFC gecomprimeerd (${(buf.length / 1024).toFixed(0)} kB zip voor ${(ifc.length / 1024).toFixed(0)} kB IFC)`);
})().catch(e => { console.error('FAIL', e); process.exitCode = 1; });
