/* Plugin IFC-toets en verkleiner (plugins/toets/).
 * - Tabblad Verkleinen: bestanden of geladen modellen toetsen aan het IFC-schema, verkleinen zonder informatieverlies, met rapport.
 * Draait in de app (profiel werkbank) en in de losse app (profiel ifc-toets, standalone.html).
 * De rekenkern (engine.js + regels.js + worker.js) en de schemadata staan als tekst in de pagina. Elk bestand krijgt een eigen Web Worker,
 * die daarna stopt, zodat het geheugen weer vrijkomt.
 */
(function () {
  'use strict';
  const ID = 'toets';
  const stem = n => String(n).replace(/\.ifc$/i, '').replace(/[^\p{L}\d._ -]/gu, '');

  const HTML = `
<style>
  .tv-opt { display: grid; gap: 6px; margin: 10px 0; }
  .tv-opt .check { align-items: flex-start; font-size: 13px; }
  .tv-opt .check input { flex: none; margin: 2px 0 0; accent-color: var(--accent); }
  .tv-opt small { display: block; color: var(--muted); font-size: 12px; }
  .tv-uit { font-size: 12.5px; }
  .tv-uit summary { cursor: pointer; font-size: 13px; padding: 6px 0; text-decoration: underline; text-underline-offset: 3px; }
  .tv-uit p { margin: 6px 0; max-width: 70ch; } .tv-uit ul { margin: 6px 0; padding-left: 18px; max-width: 70ch; }
  .tv-list { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; }
  .tv-list li { border: 1px solid var(--line); border-left: 4px solid var(--navy); border-radius: 6px; padding: 8px 10px; font-size: 13px; display: grid; gap: 6px; }
  .tv-list li.bad { border-left-color: var(--bad); }
  .tv-list li.warn { border-left-color: var(--accent); }
  .tv-n { font-weight: 600; overflow-wrap: anywhere; }
  .tv-note { background: var(--tint); border-radius: 4px; padding: 6px 8px; font-size: 12.5px; }
  .tv-list progress { width: 100%; height: 8px; accent-color: var(--accent); }
  .tv-list .row { display: flex; flex-wrap: wrap; gap: 6px; }
  [data-plug-drop].over { outline: 3px dashed var(--accent); outline-offset: -3px; }
</style>
<div class="head"><h2>IFC toetsen en verkleinen</h2></div>
<p class="sub">Toetst aan het IFC-schema en de normatieve regels van buildingSMART, maakt het bestand kleiner en controleert of alle informatie er nog in zit. Alles gebeurt in deze browser; er gaat niets naar een server.</p>
<div class="row">
  <label class="btn primary small" title="Kies een of meer bestanden: .ifc, .ifczip of .zip. Slepen naar dit paneel kan ook."><input class="vh" type="file" data-tv="files" accept=".ifc,.ifczip,.zip,.IFC" multiple>IFC's kiezen…</label>
  <button type="button" class="small" data-tv="loaded" title="Toets en verklein de geladen modellen zoals het bestand is (zonder verplaatsing)">Geladen modellen</button>
</div>
<div class="tv-opt">
  <label class="check"><input type="checkbox" data-tv="round"><span>Afronden op 0,001 mm<small>Kleiner bestand; de georeferentie blijft exact.</small></span></label>
  <label class="check"><input type="checkbox" data-tv="types"><span>Ongebruikte typen verwijderen<small>Voor uitsneden: haalt typen weg die nergens in het model geplaatst zijn.</small></span></label>
  <label class="check"><input type="checkbox" data-tv="onlyCheck"><span>Alleen toetsen<small>Geen nieuw bestand, wel een rapport.</small></span></label>
  <details class="tv-uit">
    <summary>Uitleg bij deze keuzes</summary>
    <p><b>Ongebruikte typen verwijderen</b></p>
    <p>Een <i>type</i> is de bibliotheekversie, bijvoorbeeld "Overheaddeur 4000 × 4500". Een <i>object</i> is een deur die echt in het model staat. Maak je een uitsnede, dan blijven vaak ook de typen in het bestand waarvan geen enkel object meer over is, met hun volledige vorm. Dat kan het grootste deel van het bestand zijn.</p>
    <ul>
      <li><b>Verdwijnt:</b> die ongebruikte typen, met hun vorm en eigenschappen.</li>
      <li><b>Blijft gelijk:</b> alles wat in het model staat: objecten, plaats, vorm, eigenschappen en de typen die wel gebruikt zijn.</li>
      <li><b>Aanzetten:</b> bij een uitsnede die je deelt of bekijkt.</li>
      <li><b>Uit laten:</b> bij een compleet model, of als iemand de ongebruikte typen nog nodig heeft.</li>
    </ul>
    <p>Het rapport noemt hoeveel typen zijn verwijderd. Je originele bestand verandert niet.</p>
    <p><b>Afronden op 0,001 mm</b></p>
    <p>Coördinaten staan vaak met 15 cijfers in het bestand. Afronden op een duizendste millimeter zie je niet en scheelt ruimte. De georeferentie en punten waar afronden een fout zou geven, blijven exact.</p>
    <p><b>Alleen toetsen</b></p>
    <p>Je krijgt alleen het rapport; er wordt geen kleiner bestand gemaakt.</p>
  </details>
</div>
<ul class="tv-list" data-tv="list" aria-live="polite"></ul>`;

  function wire(root, api) {
    const R = window.IfcRapport, { esc, mb, nf } = R, q = k => root.querySelector(`[data-tv="${k}"]`), OPT = ['round', 'types', 'onlyCheck'];
    const versie = 'v' + (((window.IfcPos.meta || {})[ID] || {}).versie || '');
    const say = (t, cls) => { if (api.setMsg) api.setMsg(t, cls); };
    let src = null, SCH = null, BSI = null, busy = false; const jobs = [];
    const start = (msg, prog, transfer) => new Promise((res, rej) => {
      if (!src) src = URL.createObjectURL(new Blob([api.asset('engine'), '\n', api.asset('regels'), '\n', api.asset('worker')], { type: 'text/javascript' }));
      const w = new Worker(src);
      w.onmessage = ({ data: d }) => { if (d.t === 'p') { if (prog) prog(d); return; } w.terminate(); if (d.t === 'err') rej(new Error(d.m)); else res(d); };
      w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); w.terminate(); rej(new Error('De berekening is gestopt (meestal te weinig geheugen in de browser).')); };
      w.postMessage(msg, transfer || []);
    });
    const opts = () => Object.fromEntries(OPT.map(k => [k, q(k).checked]));

    /* --- rapport: in de losse app op de pagina, in IFC Positioneren in een venster --- */
    function fill(host, j) {   // eigen schaduwboom: de opmaak van app en rapport zitten elkaar niet in de weg
      const s = host.shadowRoot || host.attachShadow({ mode: 'open' });
      s.innerHTML = `<style>${R.css}</style><div class="rapport">${R.report(j.res, j.name)}</div>`;
    }
    let dlg = null, back = null;
    function open(j) {
      if (api.rapport) { let h = api.rapport.firstElementChild; if (!h) api.rapport.appendChild(h = document.createElement('div')); fill(h, j); api.rapport.scrollIntoView({ block: 'start' }); return; }
      if (!dlg) {
        dlg = document.createElement('div'); dlg.className = 'dlg'; dlg.id = 'tvDlg'; dlg.hidden = true;
        dlg.innerHTML = '<div class="helpbox" style="max-width:1040px" role="dialog" aria-modal="true" aria-label="Rapport IFC-toets"><div class="helphead"><h2>Rapport IFC-toets</h2><button type="button" title="Sluit het rapport">Sluiten</button></div><div class="helpbody" tabindex="0" style="padding-top:16px"><div></div></div></div>';
        document.body.appendChild(dlg);
        const close = () => { dlg.hidden = true; if (back && back.focus) back.focus(); };
        dlg.querySelector('button').addEventListener('click', close);
        dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
        dlg.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
      }
      back = document.activeElement; fill(dlg.querySelector('.helpbody > div'), j); dlg.hidden = false; dlg.querySelector('.helpbody').scrollTop = 0; dlg.querySelector('button').focus();
    }

    /* --- lijst met bestanden --- */
    const count = (r, s) => R.tel(r.before, s);
    function draw(j) {
      const li = j.li, r = j.res; li.className = j.err ? 'bad' : r ? (count(r, 'fout') ? 'bad' : count(r, 'waarschuwing') ? 'warn' : '') : '';
      let h = `<div class="tv-n">${esc(j.name)}</div>`;
      if (j.size && R.tooBig(j.size)) h += `<div class="tv-note">${esc(R.cancelTxt(j.size))} De overige stappen ${r ? 'zijn gewoon uitgevoerd' : 'gaan gewoon door'}.</div>`;
      if (j.err) h += `<div>${esc(j.err)}</div>`;
      else if (!r) h += `<div data-s>${j.run ? 'Bezig…' : 'In de wacht'}</div><progress max="1" value="0"></progress>`;
      else {
        const f = count(r, 'fout'), w = count(r, 'waarschuwing');
        h += `<div>${f ? nf(f) + (f === 1 ? ' fout' : ' fouten') : 'Geen fouten'}, ${w ? nf(w) + (w === 1 ? ' waarschuwing' : ' waarschuwingen') : 'geen waarschuwingen'}</div>`;
        if (r.newSize && r.ok) h += `<div>${mb(r.size)} → <b>${mb(r.newSize)}</b> (${nf(Math.max(0, 1 - r.newSize / r.size) * 100)}% kleiner), controle: geen verschillen</div>`;
        else h += `<div>${r.newSize ? 'Er zijn verschillen gevonden; het nieuwe bestand is niet vrijgegeven.' : 'Geen nieuw bestand: ' + esc(r.skipped)}</div>`;
        h += `<div class="row"><button type="button" class="small${j.blob ? '' : ' primary'}" data-a="open">Rapport bekijken</button>${j.blob ? '<button type="button" class="small primary" data-a="ifc">IFC opslaan</button>' : ''}<button type="button" class="small" data-a="pdf" title="Het rapport als PDF, klaar om te versturen of af te drukken">Rapport opslaan (PDF)</button><button type="button" class="small" data-a="rep" title="Het rapport als webpagina, te openen in elke browser">Rapport opslaan (HTML)</button></div>`;
      }
      li.innerHTML = h;
      for (const b of li.querySelectorAll('[data-a]')) b.addEventListener('click', async () => {
        if (b.dataset.a === 'open') { open(j); return; }
        b.disabled = true;
        try {
          if (b.dataset.a === 'ifc') await api.saveFiles([{ name: stem(j.name) + '_geoptimaliseerd.ifc', data: j.blob }], stem(j.name) + '_geoptimaliseerd.zip');
          else if (b.dataset.a === 'pdf') { say('PDF maken…'); if (api.paint) await api.paint(); const pdf = await window.IfcPdf(R.doc(r, j.name, j.when, versie), { voortgang: f => say(`PDF maken… ${Math.round(f * 100)}%`) }); await api.saveFile(stem(j.name) + '_rapport.pdf', pdf); say('Rapport opgeslagen als PDF.', 'good'); }
          else await api.saveFile(stem(j.name) + '_rapport.html', new Blob([R.doc(r, j.name, j.when, versie)], { type: 'text/html' }));
        } catch (e) { const t = e && e.code === 'declined' ? 'Opslaan geannuleerd.' : 'Opslaan lukte niet: ' + (e && e.message || e); say(t, 'bad'); if (!api.setMsg) { const d = document.createElement('div'); d.textContent = t; li.appendChild(d); } }
        b.disabled = false;
      });
    }
    function add(j) { j.li = document.createElement('li'); q('list').prepend(j.li); draw(j); jobs.push(j); }
    async function next() {
      if (busy) return; const j = jobs.find(x => !x.done); if (!j) return;
      busy = true; j.run = true; draw(j); say(`${j.name} toetsen${j.opt.onlyCheck ? '' : ' en verkleinen'}…`);
      const prog = d => { const s = j.li.querySelector('[data-s]'), p = j.li.querySelector('progress'); if (s) s.textContent = d.s + '…'; if (p) p.value = d.p; };
      try {
        SCH = SCH || JSON.parse(api.asset('schemas')); BSI = BSI || JSON.parse(api.asset('bsi'));
        const msg = { schema: SCH, bsi: BSI, opt: j.opt }; let tr = [];
        if (j.ref) { const b = await api.raw(j.ref); msg.buf = b.byteOffset === 0 && b.buffer.byteLength === b.length ? b.buffer : b.slice().buffer; tr = [msg.buf]; j.size = msg.buf.byteLength; draw(j); } else { msg.file = j.file; msg.entry = j.entry; }
        const d = await start(msg, prog, tr); j.res = d.res; j.blob = d.blob; j.when = new Date().toLocaleString('nl-NL', { dateStyle: 'long', timeStyle: 'short' });
        say(`${j.name}: klaar${d.blob ? `, ${mb(d.res.size)} → ${mb(d.res.newSize)}` : ''}.`, 'good');
      } catch (e) { j.err = String(e && e.message || e); say(`${j.name}: ${j.err}`, 'bad'); }
      j.done = true; busy = false; draw(j); if (api.rapport && j.res) open(j); next();
    }
    async function take(files) {
      for (const f of files) {
        try { const { items } = await start({ file: f, list: 1 }); for (const e of items) add({ name: e ? e.name : f.name, file: f, entry: e, size: e ? e.us : f.size, opt: opts() }); }
        catch (e) { add({ name: f.name, err: String(e && e.message || e), done: true }); }
      }
      next();
    }
    q('files').addEventListener('change', ev => { const fs = [...ev.target.files]; ev.target.value = ''; take(fs); });
    // slepen: naar het paneel, of in de losse app naar de hele pagina. In IFC Positioneren blijft slepen naar de tekening gewoon laden.
    const zone = api.models ? root : document.documentElement; zone.setAttribute('data-plug-drop', '');
    for (const t of ['dragover', 'dragleave', 'drop']) zone.addEventListener(t, e => { e.preventDefault(); e.stopPropagation(); zone.classList.toggle('over', t === 'dragover'); if (t === 'drop') take([...e.dataTransfer.files]); });
    const lb = q('loaded');
    if (!api.models) lb.remove();
    else lb.addEventListener('click', () => { const ms = api.models(); if (!ms.length) { say('Er zijn nog geen eigen modellen geladen.', 'bad'); return; } for (const x of ms) add({ name: x.name, ref: x.ref, opt: opts() }); next(); });
    return { get: opts, set: o => { for (const k of OPT) q(k).checked = !!(o && o[k]); } };
  }

  let panel = null;
  IfcPos.plugin({
    id: ID,
    init(api) {
      if (api.addTab) panel = wire(api.addTab('Verkleinen', HTML, { title: 'IFC-bestanden toetsen aan het IFC-schema en verkleinen zonder informatieverlies (plugin IFC-toets en verkleiner)' }), api);
      else if (api.mount) panel = wire(api.mount(HTML), api);
    },
    // alleen de instellingen, en alleen als er iets aan staat
    project: { save: () => { const o = panel && panel.get(); return o && Object.values(o).some(Boolean) ? o : null; }, load: d => { if (panel) panel.set(d); } },
  });
})();
