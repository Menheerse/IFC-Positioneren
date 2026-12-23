/* Plugin Modellen vergelijken (plugins/vergelijken/).
 * - Tabblad Vergelijken: twee versies van een model per object vergelijken, met 3D-weergave, rapport en lijst (CSV).
 * De rekenkern (lezer.js, geom.js, compare.js) draait in een eigen Web Worker, die daarna stopt zodat het geheugen vrijkomt.
 * Het schema (plug-toets-schemas) en de opmaak van het rapport komen uit de plugin toets.
 */
(function () {
  'use strict';
  const ID = 'vergelijken', ACC = '.ifc,.ifczip,.zip,.IFC';
  const stem = n => String(n).replace(/\.ifc$/i, '').replace(/[^\p{L}\d._ -]/gu, '').slice(0, 60).trim() || 'model';
  const SOORT = ['Attributen', 'Klasse', 'Type', 'Eigenschappen', 'Classificatie', 'Materiaal', 'Bouwlaag', 'Positie', 'Geometrie'], AS = [['x', 'X'], ['y', 'Y'], ['z', 'Z (hoogte)'], ['rot', 'Draaiing']];
  const vink = (k, t, s, v) => `<label class="check"><input type="checkbox" data-gv="${k}"${v === false ? '' : ' checked'}><span>${t}${s ? `<small>${s}</small>` : ''}</span></label>`;

  const HTML = `
<style>
  .gv-slot { border: 1px solid var(--line); border-left: 4px solid var(--navy); border-radius: 6px; padding: 8px 10px; display: grid; gap: 6px; margin: 8px 0; }
  .gv-slot b { font-size: 13px; }
  .gv-slot .gv-r { display: flex; gap: 6px; } .gv-slot select { flex: 1 1 0; min-width: 0; }
  .gv-opt { display: grid; gap: 6px; margin: 8px 0; } .gv-opt .check { align-items: flex-start; font-size: 13px; } .gv-opt .check input { flex: none; margin: 2px 0 0; accent-color: var(--accent); }
  .gv-opt small { display: block; color: var(--muted); font-size: 12px; } .gv-opt .gv-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; }
  .gv-more summary { cursor: pointer; font-size: 13px; padding: 6px 0; text-decoration: underline; text-underline-offset: 3px; }
  .gv-more p { font-size: 13px; font-weight: 600; margin: 10px 0 4px; } .gv-more input[type=number] { width: 80px; }
  .gv-list { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 8px; }
  .gv-list li { border: 1px solid var(--line); border-left: 4px solid var(--navy); border-radius: 6px; padding: 8px 10px; font-size: 13px; display: grid; gap: 6px; }
  .gv-list li.bad { border-left-color: var(--bad); } .gv-list li.warn { border-left-color: var(--accent); } .gv-list li.ok { border-left-color: var(--good); }
  .gv-list .gv-n { font-weight: 600; overflow-wrap: anywhere; } .gv-list .gv-s { display: flex; justify-content: space-between; gap: 10px; font-variant-numeric: tabular-nums; } .gv-list .gv-s span:last-child { white-space: nowrap; } .gv-list progress { width: 100%; height: 8px; accent-color: var(--accent); } .gv-list .row { display: flex; flex-wrap: wrap; gap: 6px; }
  #gvDlg .helpbox { max-width: 1180px; width: 100%; }
  .gv-3d { position: relative; height: min(56vh, 560px); min-height: 280px; border: 1px solid var(--line); border-radius: 6px; background: var(--paper); overflow: hidden; }
  .gv-3d canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: grab; outline-offset: -3px; }
  .gv-3d:fullscreen { height: 100vh; border-radius: 0; }
  .gv-tb { position: absolute; top: 8px; right: 8px; display: flex; gap: 4px; }
  .gv-info { position: absolute; left: 8px; bottom: 8px; max-width: min(380px, calc(100% - 16px)); max-height: 60%; overflow: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 6px; padding: 8px 10px; font-size: 12.5px; overflow-wrap: anywhere; }
  .gv-info table { border-collapse: collapse; margin: 6px 0; } .gv-info td { padding: 2px 8px 2px 0; vertical-align: top; } .gv-info .a { color: var(--bad); } .gv-info .b { color: var(--good); }
  .gv-leg { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; font-size: 13px; margin: 8px 0; } .gv-leg label { display: inline-flex; gap: 5px; align-items: center; } .gv-leg input { accent-color: var(--accent); } .gv-leg i { flex: none; width: 12px; height: 12px; border-radius: 2px; display: inline-block; }
  .gv-leg input[type=range] { width: 130px; accent-color: var(--accent); }
  .gv-f { display: flex; flex-wrap: wrap; gap: 6px; margin: 20px 0 6px; } .gv-f select { flex: 0 1 auto; width: auto; } .gv-f input { flex: 1 1 200px; min-width: 0; min-height: 36px; padding: 0 8px; font-size: 14px; }
  #gvDlg [data-r] { margin-top: 22px; }
  [data-plug-drop].over { outline: 3px dashed var(--accent); outline-offset: -3px; }
</style>
<div class="head"><h2>Modellen vergelijken</h2></div>
<p class="sub">Vergelijkt twee versies van een model en laat zien wat er gewijzigd, toegevoegd en verwijderd is. Alles gebeurt in deze browser; er gaat niets naar een server.</p>
${[['a', 'Oud model'], ['b', 'Nieuw model']].map(([k, t]) => `<div class="gv-slot"><b id="gv-l${k}">${t}</b><div class="gv-r"><select data-gv="s${k}" aria-labelledby="gv-l${k}" title="Kies een geladen model"></select><label class="btn small" title="Kies een bestand: .ifc, .ifczip of .zip. Kies je er twee tegelijk, dan worden beide vakken gevuld."><input class="vh" type="file" data-gv="f${k}" accept="${ACC}" multiple aria-label="${t}: bestand kiezen">Bestand…</label></div></div>`).join('')}
<div class="row"><button type="button" class="small primary" data-gv="go" disabled>Vergelijken</button><button type="button" class="small" data-gv="swap" title="Oud en nieuw omwisselen">Omwisselen</button><button type="button" class="small" data-gv="new" title="Maak de keuzes en resultaten leeg">Nieuwe vergelijking</button></div>
<div class="gv-opt">
  ${vink('shift', 'Verschuiving van het hele model wegrekenen', 'Staat het hele model op een andere plek, dan zie je alleen wat daarbinnen is verplaatst. Het rapport noemt de verschuiving.')}
  ${vink('view', '3D-weergave maken', 'Toont de verschillen in kleur. Uitzetten scheelt tijd en geheugen.')}
  <details class="gv-more"><summary>Wat vergelijken?</summary>
    <div class="gv-2">${SOORT.map(k => vink('c-' + k, k === 'Klasse' ? 'IFC-klasse' : k)).join('')}</div>
    <p>Positie controleren op</p>
    <div class="gv-2">${AS.map(([k, t]) => vink('p-' + k, t)).join('')}</div>
    <label class="check" style="margin-top:6px"><span>Verplaatst vanaf</span><input type="number" min="0" step="0.1" value="1" data-gv="tol"><span>mm</span></label>
    <p>Objecten</p>
    ${vink('tag', 'Ook koppelen op Tag', 'Voor objecten met een nieuwe GlobalId maar dezelfde klasse en Tag (in Revit het ElementId).')}
    ${vink('open', 'Sparingen meenemen', '', false)}
  </details>
</div>
<ul class="gv-list" data-gv="list" aria-live="polite"></ul>`;

  function wire(root, api) {
    const V = window.IfcVerschil, { esc, nf } = window.IfcRapport, q = k => root.querySelector(`[data-gv="${k}"]`), versie = 'v' + (((window.IfcPos.meta || {})[ID] || {}).versie || '');
    const say = (t, c) => { if (api.setMsg) api.setMsg(t, c); }, slot = { a: null, b: null }; let src = null, SCH = null, jobs = [], run = null;

    /* --- keuze van de twee modellen: een geladen model { ref, name } of een bestand { file, name } --- */
    function fill() {
      const ms = api.models ? api.models() : [];
      for (const k of ['a', 'b']) {
        const s = slot[k], sel = q('s' + k); if (s && s.ref && !ms.some(x => x.ref === s.ref)) slot[k] = null;
        const cur = slot[k], opt = [`<option value="">${ms.length ? 'Kies een model of bestand' : 'Kies een bestand'}</option>`]; if (cur && cur.file) opt.push(`<option value="f" selected>${esc(cur.name)}</option>`);
        if (ms.length) opt.push(`<optgroup label="Geladen modellen">${ms.map((x, i) => `<option value="${i}"${cur && cur.ref === x.ref ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`);
        const html = opt.join(''); if (sel._h !== html) { sel._h = html; sel.innerHTML = html; } sel.title = cur ? cur.name : 'Kies een geladen model'; sel._m = ms;
      }
      q('go').disabled = !(slot.a && slot.b) || !!run;
    }
    for (const k of ['a', 'b']) {
      q('s' + k).addEventListener('change', e => { const v = e.target.value, m = e.target._m[+v]; if (v !== 'f') slot[k] = v !== '' && m ? { ref: m.ref, name: m.name } : null; e.target._h = ''; fill(); });
      q('f' + k).addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; take(fs, k); });
    }
    async function take(fs, k) {
      if (!fs.length) return;
      const U = await window.IfcZip.ifcFiles(fs, { busy: async n => { say(`${n} uitpakken…`); if (api.paint) await api.paint(); } }), L = U.files.filter(f => /\.ifc$/i.test(f.name));
      if (U.errs.length || !L.length) { say(U.errs.join(' ') || 'Dit is geen IFC-bestand.', 'bad'); if (!L.length) return; }
      const S = f => ({ file: f, name: f.name });
      if (L.length === 1) slot[k || (slot.a && !slot.b ? 'b' : 'a')] = S(L[0]);
      else { const two = L.slice(0, 2).sort((x, y) => x.lastModified - y.lastModified); slot.a = S(two[0]); slot.b = S(two[1]); say(`${L.length > 2 ? `Er zijn ${L.length} IFC's gekozen; de eerste twee zijn gebruikt. ` : ''}Het bestand met de oudste datum staat bij Oud model. Klopt dat niet, tik dan op Omwisselen.`); }
      if (!U.errs.length && L.length === 1) say(`${L[0].name} gekozen.`); fill();
    }
    q('swap').addEventListener('click', () => { [slot.a, slot.b] = [slot.b, slot.a]; fill(); });
    q('new').addEventListener('click', () => { if (run) run.stop(); slot.a = slot.b = null; jobs = []; q('list').innerHTML = ''; fill(); });
    root.setAttribute('data-plug-drop', '');
    for (const t of ['dragover', 'dragleave', 'drop']) root.addEventListener(t, e => { e.preventDefault(); e.stopPropagation(); root.classList.toggle('over', t === 'dragover'); if (t === 'drop') { const s = e.target.closest && e.target.closest('.gv-slot'); take([...e.dataTransfer.files], s ? (s.querySelector('[data-gv=sa]') ? 'a' : 'b') : null); } });
    root.addEventListener('pointerenter', fill); root.addEventListener('focusin', e => { if (e.target.tagName !== 'SELECT') fill(); });
    if (window.IntersectionObserver) new IntersectionObserver(l => { if (l.some(x => x.isIntersecting)) fill(); }).observe(root);

    /* --- instellingen --- */
    const pos = () => { const on = q('c-Positie').checked; for (const [k] of AS) q('p-' + k).disabled = !on; q('tol').disabled = !on; }; q('c-Positie').addEventListener('change', pos);
    const opts = () => { const ignore = {}; for (const k of SOORT) if (!q('c-' + k).checked) ignore[k] = true; if (AS.every(([k]) => !q('p-' + k).checked)) ignore.Positie = true;
      return { ignore, axes: { x: q('p-x').checked, y: q('p-y').checked, z: q('p-z').checked }, rotation: q('p-rot').checked, posTol: Math.max(0, +q('tol').value || 0), tag: q('tag').checked, openings: q('open').checked, view: q('view').checked, shift: q('shift').checked }; };

    /* --- rekenen --- */
    const start = (msg, tr, prog) => { let w, rej; const p = new Promise((res, r) => {
      rej = r; if (!src) src = URL.createObjectURL(new Blob(['lezer', 'geom', 'compare', 'worker'].map(k => api.asset(k) + '\n'), { type: 'text/javascript' }));
      w = new Worker(src); w.onmessage = ({ data: d }) => { if (d.t === 'p') return prog(d); w.terminate(); if (d.t === 'err') r(new Error(d.m)); else res(d.res); };
      w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); w.terminate(); r(new Error('De berekening is gestopt (meestal te weinig geheugen in de browser). Probeer het zonder 3D-weergave.')); };
      w.postMessage(msg, tr);
    }); return { p, stop: () => { w.terminate(); rej(new Error('Gestopt.')); } }; };
    q('go').addEventListener('click', async () => {
      if (!slot.a || !slot.b || run) return;
      const j = { a: slot.a.name, b: slot.b.name, opt: opts(), li: document.createElement('li'), t0: Date.now(), d: { s: 'Voorbereiden', p: 0 } }, A = slot.a, B = slot.b; run = { stop() {} };
      for (const x of jobs) if (x.res && x.res.view) { if (!x.img) try { x.img = shot(x); } catch (e) {} x.res.view = null; x.old = true; draw(x); }   // alleen de laatste vergelijking houdt zijn 3D-weergave (geheugen)
      jobs.push(j); q('list').prepend(j.li); draw(j); fill(); say(`${j.a} en ${j.b} vergelijken…`); const klok = setInterval(() => toon(j), 1000); if (api.paint) await api.paint();
      try {
        SCH = SCH || JSON.parse(api.asset('schemas', 'toets')); const tr = [];
        const inp = async (s, w) => { j.d = { s: w + ' klaarzetten', p: 0 }; toon(j); if (s.file) return { file: s.file }; const b = await api.raw(s.ref), u = b.byteOffset === 0 && b.buffer.byteLength === b.length ? b.buffer : b.slice().buffer; tr.push(u); return { buf: u }; };
        const msg = { schema: SCH, opt: j.opt, a: await inp(A, 'Oud model'), b: await inp(B, 'Nieuw model') };
        if (jobs.includes(j)) { run = start(msg, tr, d => { j.d = d; toon(j); }); j.res = await run.p; j.when = new Date().toLocaleString('nl-NL', { dateStyle: 'long', timeStyle: 'short' }); say('Vergelijking klaar: ' + kort(j.res) + '.', 'good'); }
      } catch (e) { j.err = String(e && e.message || e); if (jobs.includes(j)) say(j.err, 'bad'); }
      clearInterval(klok); run = null; draw(j); fill();
    });
    /* stap, percentage en tijd; de tijd loopt elke seconde door, zodat je ook bij een lange stap ziet dat er gewerkt wordt */
    function toon(j) { const s = j.li.querySelector('[data-s]'), p = j.li.querySelector('progress'); if (!s || !p) return; const t = Math.round((Date.now() - j.t0) / 1000); s.innerHTML = `<span>${esc(j.d.s)}…${j.d.x ? ' ' + esc(j.d.x) : ''}</span><span>${Math.floor(j.d.p * 100)}% · ${t < 60 ? t + ' s' : Math.floor(t / 60) + ' min ' + t % 60 + ' s'}</span>`; p.value = j.d.p; }
    const kort = r => { const c = r.counts; return c.changed + c.added + c.removed ? `${nf(c.changed)} gewijzigd, ${nf(c.added)} toegevoegd, ${nf(c.removed)} verwijderd` : 'geen verschillen'; };
    function draw(j) {
      const r = j.res, li = j.li; let h = `<div class="gv-n">${esc(j.a)} → ${esc(j.b)}</div>`; li.className = j.err ? 'bad' : r ? (r.counts.changed + r.counts.added + r.counts.removed ? 'warn' : 'ok') : '';
      if (j.err) h += `<div>${esc(j.err)}</div>`; else if (!r) h += '<div data-s class="gv-s">Bezig…</div><progress max="1" value="0" aria-label="Voortgang van de vergelijking"></progress>';
      else h += `<div>${kort(r)[0].toUpperCase() + kort(r).slice(1)}; ${nf(r.counts.same)} gelijk</div>${r.shift ? `<div>Het hele model is verschoven: X ${nf(r.shift.d[0] * 1000)}, Y ${nf(r.shift.d[1] * 1000)}, Z ${nf(r.shift.d[2] * 1000)} mm${r.shift.used ? ' (weggerekend)' : ''}</div>` : ''}<div class="row"><button type="button" class="small primary" data-a="open">Rapport bekijken</button><button type="button" class="small" data-a="pdf" title="Het rapport als PDF, klaar om te versturen of af te drukken">Rapport opslaan (PDF)</button><button type="button" class="small" data-a="rep" title="Het rapport als webpagina, te openen in elke browser">Rapport opslaan (HTML)</button><button type="button" class="small" data-a="csv" title="Alle verschillen als lijst, te openen in Excel">Lijst opslaan (CSV)</button></div>`;
      li.innerHTML = h;
      for (const b of li.querySelectorAll('[data-a]')) b.addEventListener('click', async () => {
        if (b.dataset.a === 'open') return open(j, b);
        b.disabled = true; const fn = `${stem(j.a)} - ${stem(j.b)} vergelijking`;
        try {
          if (b.dataset.a === 'csv') await api.saveFile(fn + '.csv', new Blob([V.csv(r)], { type: 'text/csv;charset=utf-8' }));
          else { if (r.view && r.view.objs && !j.img) try { j.img = shot(j); } catch (e) { console.warn(e); } const html = V.doc(r, j, j.when, versie, j.img);
            if (b.dataset.a === 'rep') await api.saveFile(fn + '.html', new Blob([html], { type: 'text/html' }));
            else { say('PDF maken…'); if (api.paint) await api.paint(); const pdf = await window.IfcPdf(html, { voortgang: f => say(`PDF maken… ${Math.round(f * 100)}%`) }); await api.saveFile(fn + '.pdf', pdf); say('Rapport opgeslagen als PDF.', 'good'); } }
        } catch (e) { say(e && e.code === 'declined' ? 'Opslaan geannuleerd.' : 'Opslaan lukte niet: ' + (e && e.message || e), 'bad'); }
        b.disabled = false;
      });
    }

    /* --- 3D --- */
    const has3d = r => r.view && r.view.objs && r.view.objs.length;
    function jpg(v, host) { const url = v.snapshot(), cv = host.querySelector('canvas'), c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.fillStyle = '#eef0ed'; x.fillRect(0, 0, c.width, c.height); x.drawImage(cv, 0, 0); return url && c.toDataURL('image/jpeg', .88); }
    function shot(j) {   // beeld voor het opgeslagen rapport, buiten beeld getekend
      if (!has3d(j.res)) return ''; const h = document.createElement('div'); h.className = 'gv-3d'; h.style.cssText = 'position:fixed;left:-4000px;top:0;width:1200px;height:680px'; root.appendChild(h);
      const v = window.IfcViewer(h, j.res.view, {}); if (!v) { h.remove(); return ''; } try { v.set({ same: 'ghost' }); return jpg(v, h); } finally { v.destroy(); h.remove(); }
    }

    /* --- venster met 3D-weergave, rapport en doorzoekbare lijst --- */
    let dlg = null, back = null, cur = null;
    function close() { if (dlg.hidden) return; if (cur && cur.v) cur.v.destroy(); cur = null; dlg.hidden = true; if (back && back.focus) back.focus(); }
    function open(j, from) {
      if (!dlg) {
        dlg = document.createElement('div'); dlg.className = 'dlg'; dlg.id = 'gvDlg'; dlg.hidden = true;
        dlg.innerHTML = '<div class="helpbox" role="dialog" aria-modal="true" aria-label="Rapport vergelijking"><div class="helphead"><h2>Rapport vergelijking</h2><button type="button" title="Sluit het rapport">Sluiten</button></div><div class="helpbody" tabindex="0" style="padding-top:16px"></div></div>';
        document.body.appendChild(dlg); dlg.querySelector('button').addEventListener('click', close); dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
        dlg.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.fullscreenElement) { e.stopPropagation(); close(); } });
      }
      back = from; const r = j.res, body = dlg.querySelector('.helpbody'), n = r.items.length, c = r.counts;
      body.innerHTML = `<div data-3d></div><div data-r></div>${n ? `<div class="gv-f"><select data-f="s" aria-label="Toon">${[['', 'Alle verschillen'], ['changed', `Gewijzigd (${nf(c.changed)})`], ['added', `Toegevoegd (${nf(c.added)})`], ['removed', `Verwijderd (${nf(c.removed)})`]].map(x => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select><select data-f="c" aria-label="Soort wijziging"><option value="">Alle soorten</option>${Object.keys(r.byCat).map(k => `<option>${esc(k)}</option>`).join('')}</select><input type="search" data-f="q" placeholder="Zoek op naam, klasse, bouwlaag of GlobalId" aria-label="Zoeken in de verschillen"></div><div data-l></div><div class="row" style="margin-top:8px"><button type="button" class="small" data-m>Meer tonen</button></div>` : ''}<div data-u></div>`;
      const sh = (k, h) => { const e = body.querySelector(`[data-${k}]`), s = e.shadowRoot || e.attachShadow({ mode: 'open' }); s.innerHTML = `<style>${V.css()}</style><div class="rapport">${h}</div>`; return s; };
      sh('r', V.report(r, j, { lijst: false, img: r.view ? '' : j.img })); sh('u', V.uitleg(r)); dlg.hidden = false; body.scrollTop = 0; dlg.querySelector('button').focus();
      cur = { j, v: null }; const go3d = view3d(j, body); if (!n) return;
      const F = k => body.querySelector(`[data-f="${k}"]`), more = body.querySelector('[data-m]'); let L = [], max = 100, sr = null;
      const list = () => { sr = sh('l', L.length ? V.objecten(L, { max, knop: !!cur.v }).replace(/<p class="mut">En nog[^]*$/, '') : '<p class="mut">Geen verschillen met deze keuze.</p>'); more.hidden = L.length <= max; more.textContent = `Meer tonen (nog ${nf(L.length - max)})`; };
      const filter = () => { const s = F('s').value, k = F('c').value, t = F('q').value.trim().toLowerCase(), on = s || k || t; L = r.items.filter(i => (!s || i.s === s) && (!k || i.cats.includes(k)) && (!t || `${i.name} ${i.cls} ${i.storey} ${i.gid}`.toLowerCase().includes(t))); max = 100; list(); if (cur.v) { const S = on ? new Set(L.map(i => i.nr)) : null; cur.v.set({ match: S ? i => S.has(i) : null }); } };
      let tm = 0; F('s').onchange = F('c').onchange = filter; F('q').oninput = () => { clearTimeout(tm); tm = setTimeout(filter, 200); }; more.onclick = () => { max += 200; list(); }; filter();
      body.querySelector('[data-l]').shadowRoot.addEventListener('click', e => { const b = e.target.closest('.in3d'); if (b && cur && cur.v) { go3d.pick(+b.dataset.i); body.scrollTo({ top: 0, behavior: 'smooth' }); } });
      cur.reveal = nr => { let k = L.findIndex(i => i.nr === nr); if (k < 0) { F('s').value = F('c').value = F('q').value = ''; filter(); k = L.findIndex(i => i.nr === nr); } if (k >= max) { max = k + 50; list(); } const tr = sr.querySelectorAll(`[data-o="${nr}"]`); sr.querySelectorAll('.nu').forEach(x => x.classList.remove('nu')); tr.forEach(x => x.classList.add('nu')); if (tr[0]) tr[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); };
    }
    function view3d(j, body) {
      const r = j.res, g = r.view, at = body.querySelector('[data-3d]'), note = t => { at.innerHTML = `<p class="sub">${esc(t)}</p>`; return {}; };
      if (!has3d(r)) return j.opt.view && !j.old ? note('De 3D-weergave is niet beschikbaar' + (g && g.error ? ': ' + g.error : ': er zijn geen vormen gevonden.')) : j.old ? note('De 3D-weergave is er alleen voor de laatste vergelijking; hieronder staat het beeld.') : {};
      const K = [['changed', 'Gewijzigd', '#E5702A'], ['added', 'Toegevoegd', '#26A060'], ['removed', 'Verwijderd', '#D64040'], ['old', 'Oude vorm of plek', 'rgba(214,64,64,.4)']], sp = g.objs.some(o => o.cls === 'IfcSpace');
      at.innerHTML = `<div class="gv-3d"><div class="gv-tb">${[['home', 'Alles'], ['top', 'Boven'], ['front', 'Voor'], ['iso', '3D'], ['fs', 'Volledig scherm']].map(x => `<button type="button" class="small" data-v="${x[0]}">${x[1]}</button>`).join('')}</div><div class="gv-info" hidden></div></div>
<div class="gv-leg">${K.map(x => `<label><input type="checkbox" data-k="${x[0]}" checked><i style="background:${x[2]}"></i>${x[1]}</label>`).join('')}<label><i style="background:#C4CAD0"></i>Gelijk <select data-same aria-label="Gelijke objecten"><option value="ghost">doorzichtig</option><option value="normal">tonen</option><option value="hidden">verbergen</option></select></label>${sp ? '<label><input type="checkbox" data-k="spaces">Ruimten</label>' : ''}<label>Doorsnede <input type="range" min="0" max="1000" value="1000" aria-label="Hoogte van de doorsnede"><span data-cut>uit</span></label></div>
<p class="sub">Slepen draait, Shift of rechts slepen schuift, scrollen zoomt en klikken kiest een object. Sparingen zijn in deze weergave niet uit wanden en vloeren gesneden.${g.truncated ? ' <b>Het model is te groot om helemaal te tonen; een deel van de objecten ontbreekt hier. Het rapport is wel volledig.</b>' : ''}</p>`;
      const box = at.querySelector('.gv-3d'), inf = box.querySelector('.gv-info'); let v = null;
      const info = o => { if (!o) { inf.hidden = true; return; } const it = o.item >= 0 ? r.items[o.item] : null;
        inf.innerHTML = `<b>${esc(o.name || 'zonder naam')}</b><br>${esc(o.cls)}${it && it.storey ? ' · ' + esc(it.storey) : ''} · ${o.s === 'old' ? 'oude versie' : it ? V.SLAB[it.s].toLowerCase() : 'gelijk'}${it && it.changes.length ? `<table>${it.changes.slice(0, 6).map(x => `<tr><td>${esc(x.key)}</td><td class="a">${esc(x.a)}</td><td class="b">${esc(x.b)}</td></tr>`).join('')}</table>${it.changes.length > 6 ? `en nog ${nf(it.changes.length - 6 + (it.more || 0))}` : ''}` : ''}${it ? '<div class="row" style="margin-top:6px"><button type="button" class="small">Toon in de lijst</button></div>' : ''}`;
        inf.hidden = false; const b = inf.querySelector('button'); if (b) b.onclick = () => cur.reveal && cur.reveal(o.item); };
      try { v = window.IfcViewer(box, g, { onSelect: info }); } catch (e) { console.warn(e); }
      if (!v) return note('Deze browser kan de 3D-weergave niet tonen (WebGL2 ontbreekt).');
      box.insertBefore(box.querySelector('canvas'), box.firstChild); cur.v = v; v.set({ same: 'ghost' });
      at.querySelectorAll('[data-k]').forEach(x => x.addEventListener('change', () => v.set({ [x.dataset.k]: x.checked }))); at.querySelector('[data-same]').addEventListener('change', e => v.set({ same: e.target.value }));
      at.querySelectorAll('[data-v]').forEach(b => { if (b.dataset.v === 'fs' && !box.requestFullscreen) b.remove(); b.addEventListener('click', () => { const k = b.dataset.v; if (k === 'home') v.home(); else if (k === 'fs') { if (document.fullscreenElement) document.exitFullscreen(); else box.requestFullscreen().catch(() => say('Volledig scherm mag niet in dit venster.', 'bad')); } else v.view(k); }); });
      const rg = at.querySelector('input[type=range]'), z0 = v.bb[2], z1 = v.bb[5]; rg.addEventListener('input', () => { const f = rg.value / 1000, z = z0 + (z1 - z0) * f; v.clip(f > .999 ? 1e9 : z); at.querySelector('[data-cut]').textContent = f > .999 ? 'uit' : nf(z + g.offset[2], 1) + ' m'; });
      return { pick: nr => { if (!v.selectItem(nr)) say('Dit object heeft geen 3D-vorm.'); } };
    }
    fill();
    const KEYS = ['shift', 'view', 'tag', 'open', ...SOORT.map(k => 'c-' + k), ...AS.map(([k]) => 'p-' + k)], DEF = Object.fromEntries(KEYS.map(k => [k, q(k).checked]));
    return { get: () => { const o = {}; for (const k of KEYS) if (q(k).checked !== DEF[k]) o[k] = q(k).checked; if (+q('tol').value !== 1) o.tol = +q('tol').value; return Object.keys(o).length ? o : null; }, set: o => { for (const k of KEYS) q(k).checked = o && typeof o[k] === 'boolean' ? o[k] : DEF[k]; q('tol').value = o && isFinite(o.tol) ? +o.tol : 1; pos(); } };
  }

  let panel = null;
  IfcPos.plugin({
    id: ID,
    init(api) { if (api.addTab) panel = wire(api.addTab('Vergelijken', HTML, { title: 'Twee versies van een model vergelijken, met 3D-weergave en rapport (plugin Modellen vergelijken)' }), api); },
    // alleen instellingen die afwijken van de standaard
    project: { save: () => panel && panel.get(), load: d => { if (panel) panel.set(d); } },
  });
})();
