/* Zip met meerdere bestanden maken (deflate waar de browser dat kan) en IFC's uit een .ifczip of .zip lezen. Gedeeld door de app en de losse apps uit de bouwprofielen. */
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
  /* Inhoud van een zip (alleen de centrale map, dus snel, ook bij grote bestanden); null als het geen zip is. */
  async function zipList(file) {
    const h = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (!(h[0] === 80 && h[1] === 75 && (h[2] === 3 || h[2] === 5))) return null;
    const bad = () => new Error('dit zipbestand is beschadigd of onvolledig.');
    const at = Math.max(0, file.size - 65600), t = new DataView(await file.slice(at).arrayBuffer());
    let e = t.byteLength - 22; while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw bad();
    let n = t.getUint16(e + 10, true), size = t.getUint32(e + 12, true), off = t.getUint32(e + 16, true);
    const u64 = (v, p) => Number(v.getBigUint64(p, true));
    if ((n === 0xFFFF || size === 0xFFFFFFFF || off === 0xFFFFFFFF) && e >= 20 && t.getUint32(e - 20, true) === 0x07064b50) {   // zip64
      const o = u64(t, e - 12), z = new DataView(await file.slice(o, o + 56).arrayBuffer());
      if (z.byteLength < 56 || z.getUint32(0, true) !== 0x06064b50) throw bad();
      n = u64(z, 32); size = u64(z, 40); off = u64(z, 48);
    }
    const d = new DataView(await file.slice(off, off + size).arrayBuffer()), out = [];
    for (let p = 0, i = 0; i < n; i++) {
      if (p + 46 > d.byteLength || d.getUint32(p, true) !== 0x02014b50) throw bad();
      const flag = d.getUint16(p + 8, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), tm = d.getUint16(p + 12, true), dt = d.getUint16(p + 14, true);
      const it = { path: new TextDecoder(flag & 2048 ? 'utf-8' : 'latin1').decode(new Uint8Array(d.buffer, p + 46, nl)).replace(/\\/g, '/'), method: d.getUint16(p + 10, true), locked: !!(flag & 1), csize: d.getUint32(p + 20, true), size: d.getUint32(p + 24, true), off: d.getUint32(p + 42, true),
        time: dt ? new Date(1980 + (dt >> 9), ((dt >> 5) & 15) - 1, dt & 31, tm >> 11, (tm >> 5) & 63, (tm & 31) * 2).getTime() : 0 };
      for (let q = p + 46 + nl, end = q + xl; q + 4 <= end;) {   // zip64-maten in het extra veld
        const id = d.getUint16(q, true), len = d.getUint16(q + 2, true); let v = q + 4;
        if (id === 1) for (const k of ['size', 'csize', 'off']) if (it[k] === 0xFFFFFFFF && v + 8 <= q + 4 + len) { it[k] = u64(d, v); v += 8; }
        q += 4 + len;
      }
      it.name = it.path.split('/').pop(); out.push(it); p += 46 + nl + xl + cl;
    }
    return out;
  }
  async function zipRead(file, it) {   // één bestand uitpakken tot een File, zonder alles tegelijk in het werkgeheugen te houden
    if (it.locked) throw new Error('dit zipbestand heeft een wachtwoord.');
    if (it.method !== 0 && it.method !== 8) throw new Error('deze manier van inpakken kan de app niet lezen. Pak het bestand eerst zelf uit.');
    const h = new DataView(await file.slice(it.off, it.off + 30).arrayBuffer()), s = it.off + 30 + h.getUint16(26, true) + h.getUint16(28, true), body = file.slice(s, s + it.csize);
    let b = body;
    if (it.method === 8) { try { b = await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob(); } catch (e) { throw new Error('uitpakken lukte niet; het zipbestand is beschadigd of er is te weinig geheugen.'); } }
    if (b.size !== it.size) throw new Error('dit zipbestand is beschadigd of onvolledig.');
    return new File([b], it.name, { lastModified: it.time || file.lastModified });
  }
  /* Vervangt elke zip in de lijst door de IFC's die erin zitten; andere bestanden blijven zoals ze zijn, in dezelfde volgorde.
     opts: max = hoeveel bytes er uitgepakt nog bij mogen, want(naam, grootte) = alleen deze IFC's uitpakken, busy(naam) = melding vooraf.
     Geeft { files, errs }; een zip die niet lukt houdt de andere bestanden niet tegen. */
  async function ifcFiles(list, opts) {
    const O = opts || {}, files = [], errs = []; let left = O.max == null ? Infinity : O.max;
    for (const f of list) {
      try {
        const L = await zipList(f); if (!L) { files.push(f); left -= f.size; continue; }
        const real = L.filter(x => x.name && !/(^|\/)(__MACOSX\/|\._)/.test(x.path)), ifc = real.filter(x => /\.ifc$/i.test(x.name));
        if (!ifc.length) throw new Error(real.some(x => /\.ifcxml$/i.test(x.name)) ? 'hier zit alleen ifcXML in. De app leest IFC-bestanden (.ifc); exporteer het model als IFC.' : 'er zit geen IFC in dit zipbestand.');
        const twice = new Set(ifc.map(x => x.name.toLowerCase()).filter((x, i, a) => a.indexOf(x) !== i));
        for (const it of ifc) {
          if (O.want && !O.want(it.name, it.size)) continue;
          if (it.size > left) { errs.push(`${it.name} (uit ${f.name}) is niet geladen: uitgepakt is het ${Math.round(it.size / 1048576).toLocaleString('nl-NL')} MB, en dat past niet meer.`); continue; }
          if (O.busy) await O.busy(ifc.length > 1 ? `${it.name} (uit ${f.name})` : f.name);
          if (twice.has(it.name.toLowerCase())) it.name = it.path.replace(/\//g, '_');   // zelfde naam in verschillende mappen
          files.push(await zipRead(f, it)); left -= it.size;
        }
      } catch (e) { errs.push(`${f.name}: ${e && e.message || e}`); }
    }
    return { files, errs };
  }
  const api = { zipMany, zipList, ifcFiles };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IfcZip = api;
})(typeof self !== 'undefined' ? self : globalThis);
