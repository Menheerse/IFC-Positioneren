/* Workerdeel van de plugin Vergelijken: beide bestanden lezen en compare.js starten (lezer.js, geom.js en compare.js staan hiervoor). */
onmessage = async ({ data: d }) => {
  try {
    const get = async x => { if (x.buf) return new Uint8Array(x.buf); if (x.file.size > 2.1e9) throw new Error(x.file.name + ' is groter dan 2 GB; dat past niet in het geheugen van de browser.'); return new Uint8Array(await x.file.arrayBuffer()); };
    postMessage({ t: 'p', s: 'Bestanden openen', p: 0 });
    const res = IfcVergelijk.compare(await get(d.a), await get(d.b), d.schema, d.opt, (s, p, x) => postMessage({ t: 'p', s, p, x }));
    postMessage({ t: 'done', res }, res.view && res.view.pos ? [res.view.pos.buffer, res.view.oid.buffer] : []);
  } catch (e) { postMessage({ t: 'err', m: e instanceof RangeError ? 'Te weinig geheugen in deze browser voor deze modellen. Zet de 3D-weergave uit, sluit andere tabbladen of gebruik een 64-bits browser op een computer.' : e.message }); }
};
