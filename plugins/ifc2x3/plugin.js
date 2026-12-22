/* Plugin IFC4 naar IFC2x3 (plugins/ifc2x3/).
 * - Exportstap 'schema.unify': bij samenvoegen van IFC2x3- en IFC4-modellen worden de IFC4-modellen eerst omgezet.
 * - Tabblad Omzetten: losse bestanden of geladen modellen omzetten, met een kort rapport per bestand.
 * Draait in de app (profiel werkbank) en in de losse app (profiel ifc4-naar-ifc2x3, standalone.html).
 * De engine (convert.js) en de schemadata (ifc-schemas.json) staan als tekst in de pagina en starten pas bij het eerste gebruik,
 * in een eigen Web Worker.
 */
(function () {
  'use strict';
  const ID = 'ifc2x3';

  /* --- omzetten in een eigen worker (pas bij gebruik) --- */
  function converter(api) {
    let w = null, seq = 0; const wait = new Map();
    function worker() {
      if (w) return w;
      const src = api.asset('engine') + `
;let CONV = null;
self.onmessage = ev => { const d = ev.data;
  try {
    if (!CONV) CONV = self.IfcConverter.createConverter(JSON.parse(d.schemas || self.SCH)); if (d.schemas) { self.SCH = d.schemas; if (!d.buf) return; }
    const u = new Uint8Array(d.buf); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    const r = CONV.convert(t, { fileName: d.name, onProgress: (m, p) => self.postMessage({ id: d.id, progress: p, msg: m }) });
    const o = new Uint8Array(r.ifc.length); for (let i = 0; i < r.ifc.length; i++) o[i] = r.ifc.charCodeAt(i) & 255;
    const rep = { sourceSchema: r.report.sourceSchema, seconds: r.report.seconds, inCount: r.report.inCount, outCount: r.report.outCount, messages: r.report.messages.map(m => ({ level: m.level, text: m.text, count: m.count })), mappings: r.report.mappings.filter(x => x.kind !== 'identiek').map(x => ({ from: x.from, to: x.to, count: x.count, kind: x.kind })), errors: r.report.validation ? r.report.validation.errorCount : 0 };
    self.postMessage({ id: d.id, done: true, buf: o.buffer, report: rep }, [o.buffer]);
  } catch (e) { self.postMessage({ id: d.id, error: String(e && e.message || e) }); } };`;
      w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      w.onmessage = ev => { const m = ev.data, x = wait.get(m.id); if (!x) return;
        if (m.error) { wait.delete(m.id); x.rej(new Error(m.error)); } else if (m.done) { wait.delete(m.id); x.res(m); } else if (x.prog) x.prog(m); };
      w.onerror = ev => { if (ev && ev.preventDefault) ev.preventDefault(); const err = new Error('Het omzetten naar IFC2x3 is gestopt (meestal te weinig geheugen in de browser). Probeer het met een kleiner model of een 3D-box.'); for (const x of wait.values()) x.rej(err); wait.clear(); try { w.terminate(); } catch (e) {} w = null; };
      w.postMessage({ schemas: api.asset('schemas') });
      return w;
    }
    return (buf, name, prog) => new Promise((res, rej) => { const id = ++seq; wait.set(id, { res, rej, prog }); worker().postMessage({ id, buf, name }, [buf]); });
  }

  // IFC-versie uit de kop van het bestand
  function schemaOf(bytes) {
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 8192)));
    const m = /FILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i.exec(head); return m ? m[1].toUpperCase() : '';
  }
  const stem = n => String(n).replace(/\.ifc$/i, '');

  /* --- paneel (tabblad Omzetten in de app, hele pagina in de losse app) --- */
  const HTML = `
<style>
  .cv-list { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 6px; }
  .cv-list li { border: 1px solid var(--line, #d0d4da); border-radius: 6px; padding: 6px 8px; font-size: 12.5px; }
  .cv-list li.bad { border-color: var(--bad, #c0392b); }
  .cv-list .cv-n { font-weight: 600; overflow-wrap: anywhere; }
  .cv-list details { margin-top: 4px; }
  .cv-list summary { cursor: pointer; color: var(--muted, #667); }
  .cv-list table { border-collapse: collapse; margin-top: 4px; width: 100%; }
  .cv-list td { padding: 1px 4px; vertical-align: top; }
  .cv-list td.n { text-align: right; white-space: nowrap; }
  .cv-list .warn { color: var(--accent); }
</style>
<div class="head"><h2>Omzetten naar IFC2x3</h2></div>
<p class="sub">Zet IFC4- en IFC4.3-bestanden om naar IFC2x3 TC1. Alles gebeurt in deze browser; er gaat niets naar een server.</p>
<div class="row">
  <label class="btn primary small" title="Kies een of meer IFC4- of IFC4.3-bestanden (.ifc, .ifczip of .zip); je krijgt ze terug als IFC2x3"><input class="vh" type="file" data-cv="files" accept=".ifc,.ifczip,.zip,.IFC" multiple>IFC's kiezen…</label>
  <button type="button" class="small" data-cv="loaded" title="Zet de geladen IFC4- en IFC4.3-modellen om zoals het bestand is (zonder verplaatsing)">Geladen IFC4-modellen</button>
</div>
<p class="sub" data-cv="info" aria-live="polite"></p>
<ul class="cv-list" data-cv="list"></ul>`;

  function wire(root, api, convert) {
    const q = k => root.querySelector(`[data-cv="${k}"]`), esc = api.esc;
    const list = q('list'), info = q('info');
    const say = (t, cls) => { info.textContent = t; if (api.setMsg) api.setMsg(t, cls); };
    function show(name, rep, note, bad) {
      const li = document.createElement('li'); if (bad) li.className = 'bad';
      if (!rep) { li.innerHTML = `<div class="cv-n">${esc(name)}</div><div>${esc(note || '')}</div>`; list.prepend(li); return; }
      const warns = rep.messages.filter(m => m.level === 'warn'), maps = rep.mappings.reduce((t, x) => t + x.count, 0);
      const bits = [`${rep.sourceSchema} → IFC2x3`, maps ? `${maps.toLocaleString('nl-NL')} objecten naar een andere entiteit` : 'geen entiteiten vervangen', warns.length ? `${warns.length} aandachtspunt${warns.length === 1 ? '' : 'en'}` : 'geen aandachtspunten'];
      if (rep.errors) bits.push(`${rep.errors} schemafout${rep.errors === 1 ? '' : 'en'}`);
      const msgs = rep.messages.map(m => `<tr><td class="${m.level === 'warn' ? 'warn' : ''}">${m.level === 'warn' ? 'Let op' : 'Info'}</td><td>${esc(m.text)}</td><td class="n">${m.count > 1 ? '×' + m.count : ''}</td></tr>`).join('');
      const mp = rep.mappings.map(x => `<tr><td>${esc(x.from)}</td><td>→ ${esc(x.to)}</td><td class="n">${x.count}</td></tr>`).join('');
      li.innerHTML = `<div class="cv-n">${esc(name)}</div><div>${esc(bits.join(' · '))}${note ? ' · ' + esc(note) : ''}</div>`
        + (msgs || mp ? `<details><summary>Rapport</summary>${mp ? `<table>${mp}</table>` : ''}${msgs ? `<table>${msgs}</table>` : ''}</details>` : '');
      list.prepend(li);
    }
    async function run(items) {   // items: [{ name, bytes }]
      const out = [];
      for (const [k, it] of items.entries()) {
        const sch = schemaOf(it.bytes);
        if (sch === 'IFC2X3') { show(it.name, null, 'Is al IFC2x3; niet omgezet.'); continue; }
        if (!/^IFC4/.test(sch)) { show(it.name, null, `IFC-versie ${sch || 'onbekend'} kan niet worden omgezet (alleen IFC4 en IFC4.3).`, true); continue; }
        say(`${it.name} omzetten (${k + 1} van ${items.length})…`); if (api.paint) await api.paint();
        try {
          const buf = it.bytes.byteOffset === 0 && it.bytes.buffer.byteLength === it.bytes.length ? it.bytes.buffer : it.bytes.slice().buffer;
          const r = await convert(buf, it.name, p => { if (p.msg) info.textContent = `${it.name}: ${p.msg}`; });
          out.push({ name: stem(it.name) + '_IFC2X3.ifc', data: new Uint8Array(r.buf) }); show(it.name, r.report);
        } catch (e) { show(it.name, null, 'Omzetten lukte niet: ' + (e && e.message || e), true); }
      }
      if (!out.length) { say('Er is niets omgezet.', 'bad'); return; }
      try { await api.saveFiles(out, out.length === 1 ? out[0].name : 'omgezet_IFC2X3.zip'); say(`Klaar: ${out.length} ${out.length === 1 ? 'bestand' : 'bestanden'} omgezet naar IFC2x3.`, 'good'); }
      catch (e) { say(e && e.code === 'declined' ? 'Opslaan geannuleerd.' : 'Opslaan lukte niet: ' + (e && e.message || e), 'bad'); }
    }
    q('files').addEventListener('change', async ev => {
      const fs = [...ev.target.files]; ev.target.value = ''; if (!fs.length) return;
      const U = await window.IfcZip.ifcFiles(fs, { busy: async n => { say(`${n} uitpakken…`); if (api.paint) await api.paint(); } });
      for (const t of U.errs) { const p = t.indexOf(': '); show(p > 0 ? t.slice(0, p) : t, null, p > 0 ? t.slice(p + 2) : '', true); }
      const items = []; for (const f of U.files) items.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
      await run(items);
    });
    const lb = q('loaded');
    if (!api.models) lb.remove();   // losse app: er zijn geen geladen modellen
    else lb.addEventListener('click', async () => {
      const ms = api.models().filter(x => /^IFC4/.test(x.schema));
      if (!ms.length) { say('Er zijn geen IFC4- of IFC4.3-modellen geladen.', 'bad'); return; }
      lb.disabled = true;
      try { const items = []; for (const x of ms) items.push({ name: x.name, bytes: await api.raw(x.ref) }); await run(items); }
      finally { lb.disabled = false; }
    });
    return { show };
  }

  IfcPos.plugin({
    id: ID,
    init(api) {
      const convert = converter(api);
      let panel = null;
      if (api.addTab) panel = wire(api.addTab('Omzetten', HTML, { title: 'IFC4- en IFC4.3-bestanden omzetten naar IFC2x3 (plugin IFC4 naar IFC2x3)' }), api, convert);
      else if (api.mount) panel = wire(api.mount(HTML), api, convert);
      // exportstap: zet de gegeven modellen om; geeft per model een tijdelijk (onzichtbaar) model terug om mee samen te voegen
      if (api.exportStep) api.exportStep('schema.unify', async list => {
        const out = new Map(), reps = [];
        for (const [k, md] of list.entries()) {
          api.setMsg(`${md.name} omzetten van ${md.m.schema} naar IFC2x3 (${k + 1} van ${list.length})…`); await api.paint();
          const raw = await api.raw(md);
          const r = await convert(raw.buffer, md.name, p => { if (p.msg) api.setMsg(`${md.name}: ${p.msg}`); });
          const tm = await api.loadModel(new Uint8Array(r.buf), md.name);
          out.set(md, tm); reps.push({ md, rep: r.report });
          if (panel) panel.show(md.name, r.report, 'bij samenvoegen');
        }
        return { out, reps };
      });
    },
  });
})();
