/* Zip met meerdere bestanden (deflate waar de browser dat kan). Gedeeld door de app en de losse apps uit de bouwprofielen. */
(function (root) {
  'use strict';
  async function zipMany(files) {
    const crcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
    const parts = [], central = []; let off = 0; const d = new Date();
    const dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    for (const f of files) {
      const data = f.data instanceof Uint8Array ? f.data : typeof f.data === 'string' ? new TextEncoder().encode(f.data) : new Uint8Array(await f.data.arrayBuffer()), name = new TextEncoder().encode(f.name);   // data: Uint8Array, tekst (UTF-8) of Blob
      let c = 0xFFFFFFFF; for (let i = 0; i < data.length; i++) c = crcT[(c ^ data[i]) & 255] ^ (c >>> 8); c = (c ^ 0xFFFFFFFF) >>> 0;
      let body = data, method = 0;
      if (typeof CompressionStream !== 'undefined') try { const z = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); if (z.length < data.length) { body = z; method = 8; } } catch (e) {}
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, c, true); h.setUint32(18, body.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(h.buffer, name, body);
      const z = new DataView(new ArrayBuffer(46)); z.setUint32(0, 0x02014b50, true); z.setUint16(4, 20, true); z.setUint16(6, 20, true); z.setUint16(8, 0x0800, true); z.setUint16(10, method, true); z.setUint16(12, dt, true); z.setUint16(14, dd, true); z.setUint32(16, c, true); z.setUint32(20, body.length, true); z.setUint32(24, data.length, true); z.setUint16(28, name.length, true); z.setUint32(42, off, true);
      central.push(z.buffer, name); off += 30 + name.length + body.length;
    }
    let cl = 0; for (const x of central) cl += x.byteLength;
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
  }
  const api = { zipMany };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IfcZip = api;
})(typeof self !== 'undefined' ? self : globalThis);
