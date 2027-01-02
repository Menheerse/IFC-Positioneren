/* Feedback: een melding met een afbeelding van het scherm. Gedeeld door IFC Positioneren en Kopersopties.
   - De app maakt de afbeelding zelf (kopie van de pagina in een svg, daarna naar png); schermopname van de browser is niet nodig.
   - Draait de app in Claude, dan komt de melding in een lijst bij de app (db + assets). Anders gaat hij per e-mail.
   - Zonder klik op Versturen gaat er niets weg.
   Gebruik: Feedback.start({ app, versie, mail, knopVoor, teken(), gegevens() }) */
const Feedback = (() => {
  const SOORT = ['Fout', 'Wens', 'Vraag'], STATUS = { open: 'Open', bezig: 'In behandeling', opgelost: 'Opgelost' };
  const schoon = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
  const esc = s => schoon(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---- tekst van de melding (ook getest in Node) ---- */
  const regels = g => Object.entries(g || {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}: ${schoon(v)}`);
  const onderwerp = m => `[${m.app} v${m.versie}] ${m.soort}: ${Array.from(schoon(m.tekst).trim().split('\n')[0]).slice(0, 60).join('')}`;
  function mailTekst(m, beeld) {
    return `${schoon(m.tekst).trim()}\n\n${beeld === 'plak' ? '>>> Klik hier en plak de afbeelding met Ctrl+V <<<\n\n' : beeld === 'bijlage' ? '(Voeg de opgeslagen afbeelding toe als bijlage.)\n\n' : ''}---\nApp: ${m.app} v${m.versie}\nSoort: ${m.soort}\n${regels(m.gegevens).join('\n')}`;
  }
  // mailprogramma's kappen lange links af: de gegevens worden ingekort, de tekst zelf zo lang mogelijk bewaard
  function mailLink(aan, m, beeld, max = 1900) {
    const maak = (t) => `mailto:${aan}?subject=${encodeURIComponent(onderwerp(m))}&body=${encodeURIComponent(t.replace(/\n/g, '\r\n'))}`;
    let t = mailTekst(m, beeld), u = maak(t), kort = false;
    while (u.length > max && t.length > 40) { kort = true; t = Array.from(t).slice(0, Math.floor(Array.from(t).length * .93)).join(''); u = maak(t + '\n(ingekort)'); }
    return { url: u, kort };
  }

  /* ---- afbeelding van het scherm ---- */
  const laad = (src) => new Promise((ok, nee) => { const i = new Image(), t = setTimeout(() => nee(new Error('te traag')), 15000); i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); nee(new Error('niet te laden')); }; i.src = src; });
  async function naarData(src) {
    if (/^data:/.test(src)) return src;
    const i = await laad(src), f = Math.min(1, 2600 / Math.max(i.naturalWidth, 1)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.naturalWidth * f)); c.height = Math.max(1, Math.round(i.naturalHeight * f)); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/png');
  }
  function kopie(n, wacht) {
    if (n.nodeType === 3) return document.createTextNode(schoon(n.data));
    if (n.nodeType !== 1 || /^(script|style|link|noscript|iframe|template)$/i.test(n.tagName)) return null;
    if (n.classList.contains('fb-dlg')) return null;
    const html = n.namespaceURI === 'http://www.w3.org/1999/xhtml', cs = html ? getComputedStyle(n) : null;
    if (n.tagName === 'CANVAS') {
      const i = document.createElement('img'); if (cs.display === 'none') { i.style.display = 'none'; return i; }
      i.id = n.id; i.setAttribute('class', n.getAttribute('class') || '');
      for (const k of ['position', 'left', 'top', 'zIndex', 'opacity', 'visibility', 'margin', 'background']) i.style[k] = cs[k];
      i.style.display = 'block'; i.style.width = n.offsetWidth + 'px'; i.style.height = n.offsetHeight + 'px'; i.style.maxWidth = 'none';
      try { if (n.width && n.height) i.src = n.toDataURL('image/png'); } catch { /* beveiligd canvas */ }
      return i;
    }
    const k = n.cloneNode(false); for (const a of [...k.attributes]) if (/^on/i.test(a.name)) k.removeAttribute(a.name); else if (schoon(a.value) !== a.value) k.setAttribute(a.name, schoon(a.value));
    if (html && cs.display === 'none') { k.style.display = 'none'; return k; }
    if (n.tagName === 'INPUT') { if (n.type === 'checkbox' || n.type === 'radio') n.checked ? k.setAttribute('checked', '') : k.removeAttribute('checked'); else if (n.type !== 'file') k.setAttribute('value', schoon(n.value)); return k; }
    if (n.tagName === 'TEXTAREA') { k.textContent = schoon(n.value); return k; }
    if (n.tagName === 'SELECT') { const o = n.selectedOptions[0], e = document.createElement('option'); e.textContent = o ? schoon(o.textContent) : ''; k.append(e); k.style.width = n.offsetWidth + 'px'; return k; }
    if (n.tagName === 'IMG' || n.tagName === 'image') {
      const src = n.tagName === 'IMG' ? n.currentSrc || n.src : n.getAttribute('href') || n.getAttributeNS('http://www.w3.org/1999/xlink', 'href'), at = n.tagName === 'IMG' ? 'src' : 'href';
      k.removeAttribute('srcset'); if (src) { k.removeAttribute(at); wacht.push(naarData(src).then(d => k.setAttribute(at, d), () => {})); } return k;
    }
    if (html && cs.position === 'sticky') k.dataset.fbVast = 1;
    for (const c of n.childNodes) { const q = kopie(c, wacht); if (q) k.append(q); }
    // stand van de schuifbalken
    if (html && n !== document.body && (n.scrollTop || n.scrollLeft)) for (const c of k.children) { if (c.dataset && c.dataset.fbVast) c.style.zIndex = 9; else c.style.translate = `${-n.scrollLeft}px ${-n.scrollTop}px`; }
    return k;
  }
  async function foto(teken) {
    const w = innerWidth, h = innerHeight, root = document.documentElement, wacht = [];
    if (teken) { try { teken(); } catch { /* zonder verse tekening */ } }
    const body = kopie(document.body, wacht); await Promise.all(wacht);
    body.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml'); body.style.marginTop = `${-scrollY}px`; body.style.marginLeft = `${-scrollX}px`; body.style.width = `${root.clientWidth}px`; body.style.minHeight = `${h}px`;
    const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n'), donker = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    const bg = getComputedStyle(document.body).backgroundColor, font = getComputedStyle(root).fontSize;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" data-theme="${donker ? 'dark' : 'light'}" style="font-size:${font}"><style>${esc(css)}</style><foreignObject x="0" y="0" width="${w}" height="${h}">${new XMLSerializer().serializeToString(body)}</foreignObject></svg>`;
    const i = await laad('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)); if (i.decode) await i.decode().catch(() => {});
    const f = Math.min(Math.max(1, Math.min(devicePixelRatio || 1, 1.5)), 2400 / w), c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
    const x = c.getContext('2d'); x.fillStyle = bg && !/, 0\)$/.test(bg) ? bg : '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
    x.getImageData(0, 0, 1, 1); return c;   // geeft een fout als de browser het beeld afschermt
  }
  // lukt de hele pagina niet, dan alleen de grote tekening
  function fotoTekening(teken) {
    if (teken) { try { teken(); } catch { /* */ } }
    const L = [...document.querySelectorAll('canvas')].filter(c => c.width > 200 && c.getClientRects().length && !c.closest('.fb-dlg')); if (!L.length) return null;
    const r = L.map(c => c.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0], c = document.createElement('canvas'); c.width = Math.round(r.width); c.height = Math.round(r.height);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); for (const q of L) { const b = q.getBoundingClientRect(); x.drawImage(q, b.left - r.left, b.top - r.top, b.width, b.height); }
    try { x.getImageData(0, 0, 1, 1); return c; } catch { return null; }
  }

  /* ---- scherm ---- */
  const CSS = `.fb-dlg{position:fixed;inset:0;z-index:400;background:rgba(10,14,17,.55);display:flex;align-items:center;justify-content:center;padding:12px}.fb-dlg[hidden],.fb-dlg [hidden]{display:none!important}
.fb-box{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-top:5px solid var(--accent);border-radius:6px;padding:14px 16px;width:100%;max-width:1060px;max-height:calc(100vh - 24px);overflow:auto;display:flex;flex-direction:column;gap:10px}
.fb-box>*,#fbN>*{flex:none}.fb-box h3{margin:0}.fb-box p{margin:0}.fb-rij{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.fb-rij .fb-sp{flex:1 1 auto}
.fb-box button{min-height:34px;padding:5px 10px;font-size:13.5px}.fb-box button[aria-pressed=true],.fb-box button[aria-selected=true]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.fb-beeld{border:1px solid var(--line);border-radius:5px;background:var(--paper);text-align:center;line-height:0;overflow:hidden}.fb-beeld canvas{position:static;display:inline-block;width:auto;height:auto;background:none;max-width:100%;max-height:46vh;touch-action:none;cursor:crosshair}.fb-beeld p{line-height:1.4;padding:18px}
.fb-box textarea{width:100%;min-height:84px;box-sizing:border-box;font:inherit;padding:8px;border:1px solid var(--line);border-radius:5px;background:var(--paper);color:var(--ink);resize:vertical}
.fb-box .fb-m{color:var(--muted);font-size:13px}.fb-box .fb-fout{color:var(--bad,#b3261e)}.fb-box pre{margin:4px 0 0;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}.fb-box label{display:inline-flex;gap:6px;align-items:center;font-size:13.5px}
.fb-li{border-top:1px solid var(--line);padding:9px 0;display:flex;gap:10px;align-items:flex-start}.fb-li>div{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}.fb-li img{width:120px;max-height:80px;object-fit:cover;border:1px solid var(--line);border-radius:4px;cursor:zoom-in}.fb-li.groot{flex-wrap:wrap}.fb-li.groot img{width:100%;max-height:none;cursor:zoom-out}.fb-tag{font-size:12px;border:1px solid var(--line);border-radius:3px;padding:0 5px}`;
  const HTML = `<div class="fb-box" role="dialog" aria-modal="true" aria-labelledby="fbT">
<div class="fb-rij"><h3 id="fbT">Feedback</h3><span class="fb-sp"></span><span class="fb-rij" id="fbTabs" role="tablist" hidden><button type="button" role="tab" id="fbTN" aria-selected="true">Nieuwe melding</button><button type="button" role="tab" id="fbTL" aria-selected="false">Meldingen</button></span><button type="button" id="fbX" title="Sluiten (Esc)">Sluiten</button></div>
<div id="fbN" style="display:flex;flex-direction:column;gap:10px">
<div class="fb-rij" id="fbGer" role="group" aria-label="Tekenen op de afbeelding"><button type="button" data-g="pijl" aria-pressed="true">Pijl</button><button type="button" data-g="kader" aria-pressed="false">Kader</button><button type="button" data-g="pen" aria-pressed="false">Pen</button><button type="button" data-g="zwart" aria-pressed="false" title="Sleep over namen of gegevens die niet mee mogen">Onleesbaar maken</button><button type="button" id="fbTerug">Ongedaan maken</button><span class="fb-sp"></span><button type="button" id="fbWeg">Afbeelding weglaten</button></div>
<div class="fb-beeld" id="fbB"></div>
<p class="fb-m">Een andere afbeelding? Plak hem met Ctrl+V.</p>
<div class="fb-rij" id="fbS" role="group" aria-label="Soort melding">${SOORT.map((s, i) => `<button type="button" data-s="${s}" aria-pressed="${!i}">${s}</button>`).join('')}</div>
<textarea id="fbTxt" aria-label="Omschrijving" maxlength="6000" placeholder="Wat deed je, wat gebeurde er en wat had je verwacht?"></textarea>
<div><label><input type="checkbox" id="fbG" checked> Gegevens over de app en het model meesturen</label><details><summary class="fb-m">Bekijk wat er meegaat</summary><pre id="fbGt"></pre></details></div>
<p class="fb-m" id="fbU"></p>
<div class="fb-rij"><span class="fb-sp"></span><button type="button" class="primary" id="fbV">Versturen</button></div></div>
<div id="fbK" hidden style="display:flex;flex-direction:column;gap:10px"></div><div id="fbL" hidden></div></div>`;

  function start(O) {
    const fouten = []; const fout = t => { t = schoon(t).slice(0, 300); if (t && fouten[fouten.length - 1] !== t) { fouten.push(t); if (fouten.length > 3) fouten.shift(); } };
    addEventListener('error', e => { if (e.message) fout(`${e.message}${e.lineno ? ` (regel ${e.lineno})` : ''}`); });
    addEventListener('unhandledrejection', e => fout(e.reason && e.reason.message || e.reason));
    const claude = window.claude && typeof window.claude.use === 'function', gebruik = n => claude ? Promise.resolve().then(() => window.claude.use(n)).catch(() => null) : Promise.resolve(null);
    const opTijd = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const d = document.createElement('div'); d.className = 'fb-dlg'; d.hidden = true; d.innerHTML = HTML; document.body.append(d);
    const q = s => d.querySelector(s), knop = document.createElement('button'); knop.type = 'button'; knop.id = 'fbBtn'; knop.className = O.knopKlas || 'small'; knop.textContent = 'Feedback'; knop.title = 'Meld een fout, wens of vraag met een afbeelding van het scherm (F9)'; knop.setAttribute('aria-haspopup', 'dialog');
    O.knopVoor.before(knop);
    let db = null, as = null, dbP = null, basis = null, cv = null, vorm = [], ger = 'pijl', soort = 'Fout', geg = {}, terug = null, bezig = false, stop = null, lijst = [];
    const verbind = () => dbP || (dbP = Promise.all([gebruik('db'), gebruik('assets')]).then(([a, b]) => { db = a; as = b; if (db) luister(); return db; }));

    /* tekenen op de afbeelding */
    const teken1 = (x, v, u) => {
      const [a, b] = [v.p[0], v.p[v.p.length - 1]]; x.strokeStyle = x.fillStyle = v.g === 'zwart' ? '#000' : '#e01b1b'; x.lineWidth = u; x.lineCap = x.lineJoin = 'round';
      if (v.g === 'zwart') { const R = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]; x.fillRect(...R); x.strokeStyle = '#888'; x.lineWidth = u / 3; x.strokeRect(...R); return; }
      x.beginPath(); if (v.g === 'kader') x.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]); else if (v.g === 'pen') v.p.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p));
      else { const h = Math.atan2(b[1] - a[1], b[0] - a[0]), l = u * 5; x.moveTo(...a); x.lineTo(...b); x.moveTo(b[0] - l * Math.cos(h - .5), b[1] - l * Math.sin(h - .5)); x.lineTo(...b); x.lineTo(b[0] - l * Math.cos(h + .5), b[1] - l * Math.sin(h + .5)); }
      x.stroke();
    };
    const hertek = () => { if (!cv) return; const x = cv.getContext('2d'); x.drawImage(basis, 0, 0); const u = Math.max(3, cv.width / 380); for (const v of vorm) if (v.g !== 'zwart') teken1(x, v, u); for (const v of vorm) if (v.g === 'zwart') teken1(x, v, u); };
    function zetBeeld(c) {
      basis = c; vorm = []; cv = null; q('#fbB').textContent = ''; for (const b of q('#fbGer').querySelectorAll('button')) b.disabled = !c;
      if (!c) { const p = document.createElement('p'); p.className = 'fb-m'; p.textContent = 'Geen afbeelding.'; q('#fbB').append(p); return; }
      cv = document.createElement('canvas'); cv.width = c.width; cv.height = c.height; cv.setAttribute('aria-label', 'Afbeelding van het scherm'); q('#fbB').append(cv); hertek();
      const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; }; let v = null;
      cv.onpointerdown = e => { if (e.button) return; cv.setPointerCapture(e.pointerId); v = { g: ger, p: [pt(e)] }; vorm.push(v); e.preventDefault(); };
      cv.onpointermove = e => { if (!v) return; if (v.g === 'pen' || v.p.length < 2) v.p.push(pt(e)); else v.p[1] = pt(e); hertek(); };
      cv.onpointerup = cv.onpointercancel = () => { if (!v) return; const a = v.p[0], b = v.p[v.p.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 4 && v.p.length < 4) vorm.pop(); v = null; hertek(); };
    }
    const png = () => cv ? new Promise(r => cv.toBlob(r, 'image/png')) : Promise.resolve(null);
    d.addEventListener('paste', async e => { const f = [...(e.clipboardData ? e.clipboardData.files : [])].find(f => /^image\//.test(f.type)); if (!f || q('#fbN').hidden) return; e.preventDefault();
      const u = URL.createObjectURL(f); try { const i = await laad(u), s = Math.min(1, 2400 / i.naturalWidth), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * s); c.height = Math.round(i.naturalHeight * s); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); zetBeeld(c); } catch { uit('Deze afbeelding kan de app niet lezen.', 1); } URL.revokeObjectURL(u); });

    /* openen en sluiten */
    const uit = (t, mis) => { q('#fbU').textContent = t || ''; q('#fbU').className = mis ? 'fb-fout' : 'fb-m'; };
    const toon = w => { for (const [i, t] of [['#fbN', 'n'], ['#fbK', 'k'], ['#fbL', 'l']]) { q(i).hidden = t !== w; } q('#fbTN').setAttribute('aria-selected', w !== 'l'); q('#fbTL').setAttribute('aria-selected', w === 'l'); };
    const waar = () => claude ? 'De melding komt met de afbeelding in de lijst bij deze app.' : `Je mailprogramma opent met een bericht aan ${O.mail}. Er gaat niets weg voordat je daar zelf op verzenden klikt.`;
    async function open() {
      if (!d.hidden || bezig) return; bezig = true; terug = document.activeElement; if (terug === document.body || !terug) terug = knop;
      let c = null, mis = ''; try { c = await opTijd(foto(O.teken), 25000); } catch { c = null; } if (!c) { c = fotoTekening(O.teken); mis = c ? 'Alleen de tekening staat op de afbeelding; de rest van het scherm lukte niet.' : 'De app kon geen afbeelding maken. Plak er zelf een met Ctrl+V (Windows+Shift+S maakt een schermafdruk).'; }
      geg = {}; try { Object.assign(geg, O.gegevens()); } catch { /* zonder appgegevens */ }
      geg['Laatste fout'] = fouten.join(' | '); geg.Scherm = `${innerWidth} × ${innerHeight}, schaal ${Math.round((devicePixelRatio || 1) * 100) / 100}`; geg.Browser = navigator.userAgent; geg.Geopend = claude ? 'in Claude' : location.protocol === 'file:' ? 'als bestand' : location.host; geg.Tijd = new Date().toLocaleString('nl-NL');
      q('#fbGt').textContent = regels(geg).join('\n'); q('#fbTabs').hidden = !claude; q('#fbV').textContent = claude ? 'Versturen' : 'E-mail openen'; q('#fbV').disabled = false;
      zetBeeld(c); uit(mis || waar(), 0); toon('n'); d.hidden = false; bezig = false; q('#fbTxt').focus(); if (claude) verbind();
    }
    const sluit = () => { if (bezig) return; d.hidden = true; if (terug && terug.isConnected) terug.focus(); };
    knop.onclick = open; q('#fbX').onclick = sluit;
    addEventListener('keydown', e => { if (e.key === 'F9' && !e.ctrlKey && !e.altKey && d.hidden) { e.preventDefault(); open(); } if (d.hidden) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); sluit(); return; }
      if (e.key === 'Tab') { const L = [...d.querySelectorAll('button,textarea,input,summary,a')].filter(x => !x.disabled && x.getClientRects().length), i = L.indexOf(document.activeElement); if (i < 0 || (e.shiftKey ? i === 0 : i === L.length - 1)) { e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus(); } } }, true);
    for (const t of ['keydown', 'keyup', 'click', 'pointerdown', 'wheel']) d.addEventListener(t, e => e.stopPropagation());   // sneltoetsen van de app doen niets in dit venster
    q('#fbGer').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; ger = b.dataset.g; for (const k of q('#fbGer').querySelectorAll('[data-g]')) k.setAttribute('aria-pressed', k === b); };
    q('#fbTerug').onclick = () => { vorm.pop(); hertek(); }; q('#fbWeg').onclick = () => zetBeeld(null);
    q('#fbS').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; soort = b.dataset.s; for (const k of q('#fbS').children) k.setAttribute('aria-pressed', k === b); };
    q('#fbTN').onclick = () => toon('n'); q('#fbTL').onclick = async () => { toon('l'); tekenLijst(); await opTijd(verbind(), 15000); tekenLijst(); };

    /* versturen */
    const klaar = (kop, tekst, knoppen) => { const k = q('#fbK'); k.textContent = ''; const a = document.createElement('p'), b = document.createElement('p'), r = document.createElement('div'); a.style.fontWeight = 600; a.textContent = kop; b.textContent = tekst; r.className = 'fb-rij';
      for (const [t, f] of knoppen) { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.onclick = async () => { const m = await f(); if (m) b.textContent = m; }; r.append(x); } k.append(a, b, r); toon('k'); };
    async function bewaar(m, blob) {
      const naam = `feedback_${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.png`;
      try { const dl = claude ? await opTijd(gebruik('downloads'), 8000) : null; if (dl) { await dl.save({ filename: naam, data: blob }); return 'Afbeelding opgeslagen.'; } } catch { return 'Opslaan is niet gelukt.'; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = naam; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return 'De afbeelding staat bij je downloads. Voeg hem toe als bijlage.';
    }
    const kopieer = blob => navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(() => true, () => false);
    async function perMail(m) {
      const blob = await png(); let hoe = ''; if (blob) { try { hoe = await kopieer(blob) ? 'plak' : 'bijlage'; } catch { hoe = 'bijlage'; } if (hoe === 'bijlage') await bewaar(m, blob); }
      const L = mailLink(O.mail, m, hoe), a = document.createElement('a'); a.href = L.url; a.click();
      klaar('Het bericht staat klaar in je mailprogramma', (hoe === 'plak' ? 'De afbeelding is gekopieerd. Klik in het bericht op de aangegeven plek, druk op Ctrl+V en verzend het. ' : hoe === 'bijlage' ? 'De afbeelding staat bij je downloads. Voeg hem toe als bijlage en verzend het bericht. ' : 'Verzend het bericht. ') + (L.kort ? 'De tekst was lang en is in de mail ingekort; met Tekst kopiëren heb je hem helemaal. ' : '') + `Opent er niets? Kopieer de tekst en mail die zelf naar ${O.mail}.`, [
        ...(blob ? [['Afbeelding opnieuw kopiëren', async () => await kopieer(blob) ? 'Afbeelding gekopieerd. Plak hem in het bericht met Ctrl+V.' : bewaar(m, blob)], ['Afbeelding opslaan', () => bewaar(m, blob)]] : []),
        ['Tekst kopiëren', () => navigator.clipboard.writeText(`${onderwerp(m)}\n\n${mailTekst(m, '')}`).then(() => 'Tekst gekopieerd.', () => 'Kopiëren is niet gelukt.')], ['Terug naar de melding', () => { toon('n'); }]]);
    }
    async function inLijst(m) {
      if (!await opTijd(verbind(), 15000)) { uit('De lijst is hier niet bereikbaar. Je melding is nog niet verstuurd; probeer het zo nog eens.', 1); return; }
      let beeld = ''; const blob = await png();
      if (blob) { if (!as) { uit('De afbeelding kan hier niet mee. Kies Afbeelding weglaten om alleen de tekst te versturen.', 1); return; } beeld = (await as.upload(blob)).id; }
      try { await db.collection('feedback').add({ app: m.app, versie: m.versie, soort: m.soort, tekst: m.tekst, gegevens: m.gegevens, beeld, status: 'open', antwoord: '', opgelostIn: '', datum: new Date().toISOString() }); }
      catch (e) { if (beeld) as.delete(beeld).catch(() => {}); throw e; }
      q('#fbTxt').value = ''; klaar('Melding verstuurd', 'Hij staat in de lijst bij Meldingen. Vraag Claude in de chat om de feedback te bekijken.', [['Meldingen bekijken', () => { q('#fbTL').click(); }], ['Sluiten', () => { bezig = false; sluit(); }]]);
    }
    q('#fbV').onclick = async () => {
      if (bezig) return; const tekst = q('#fbTxt').value.trim(); if (!tekst) { uit('Vul eerst in wat er aan de hand is.', 1); q('#fbTxt').focus(); return; }
      const g = {}; if (q('#fbG').checked) for (const [k, v] of Object.entries(geg)) if (v != null && v !== '') g[k] = schoon(v).slice(0, 2000);
      const m = { app: O.app, versie: O.versie, soort, tekst: schoon(tekst), gegevens: g }; bezig = true; q('#fbV').disabled = true; uit('Bezig…');
      try { await (claude ? inLijst(m) : perMail(m)); if (!q('#fbN').hidden) return; uit(waar()); } catch (e) { uit(`Versturen is niet gelukt: ${e && e.message || e}`, 1); } finally { bezig = false; q('#fbV').disabled = false; }
    };

    /* lijst met meldingen (alleen in Claude) */
    function luister() { if (stop) return; try { stop = db.collection('feedback').orderBy('datum', 'desc').limit(200).onSnapshot(s => { lijst = s.docs.map(x => ({ id: x.id, ...x.data() })); const n = lijst.filter(x => x.status !== 'opgelost').length; q('#fbTL').textContent = n ? `Meldingen (${n} open)` : 'Meldingen'; if (!q('#fbL').hidden) tekenLijst(); }, () => { stop = null; }); } catch { stop = null; } }
    function tekenLijst() {
      const L = q('#fbL'); if (!db) { L.innerHTML = '<p class="fb-m">Meldingen laden… Blijft dit staan, sluit dit venster en open het opnieuw.</p>'; return; }
      if (!lijst.length) { L.innerHTML = '<p class="fb-m">Er zijn nog geen meldingen.</p>'; return; }
      L.innerHTML = lijst.map(m => `<div class="fb-li">${/^[\w-]+$/.test(m.beeld || '') ? `<img src="/_blob/${m.beeld}" alt="Afbeelding bij de melding" loading="lazy">` : ''}<div><div class="fb-rij"><span class="fb-tag">${esc(m.soort)}</span><b>${esc(STATUS[m.status] || m.status)}${m.opgelostIn ? ` in v${esc(m.opgelostIn)}` : ''}</b><span class="fb-m">${esc(new Date(m.datum).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' }))} · v${esc(m.versie)}</span></div><p style="white-space:pre-wrap">${esc(m.tekst)}</p>${m.antwoord ? `<p class="fb-m">Antwoord: ${esc(m.antwoord)}</p>` : ''}</div><button type="button" data-weg="${esc(m.id)}">Verwijderen</button></div>`).join('');
    }
    q('#fbL').onclick = async e => {
      if (e.target.tagName === 'IMG') { e.target.closest('.fb-li').classList.toggle('groot'); return; } const b = e.target.closest('[data-weg]'); if (!b) return;
      if (!b.dataset.zeker) { b.dataset.zeker = 1; b.textContent = 'Echt verwijderen?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.zeker; b.textContent = 'Verwijderen'; } }, 4000); return; }
      const m = lijst.find(x => x.id === b.dataset.weg); b.disabled = true; try { await db.doc('feedback/' + b.dataset.weg).delete(); if (m && m.beeld && as) await as.delete(m.beeld).catch(() => {}); } catch { b.disabled = false; b.textContent = 'Niet gelukt'; }
    };
    return { open, foto: () => foto(O.teken) };
  }
  return { start, onderwerp, mailTekst, mailLink, regels };
})();
if (typeof module !== 'undefined') module.exports = Feedback;
