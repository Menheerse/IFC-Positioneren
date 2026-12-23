/* Rapport opslaan als PDF. Zet de pagina uit rapport.js (pagina(...)) buiten beeld in A4-breedte op, leest waar de browser
 * elke tekst, lijn en afbeelding neerzet en schrijft die als echte PDF-tekst en -vlakken. Geen afdrukvenster en geen bibliotheek nodig.
 * Gebruik: const blob = await IfcPdf(html, { voet, voortgang }). Lettertype: Helvetica (zit in elke PDF-lezer); andere tekens, zoals ≤ en →, tekent tekens().
 */
(function (root) {
  'use strict';
  const W = t => t.split(' ').map(Number);
  // breedtes van Helvetica en Helvetica-Bold, tekens 32 t/m 255 in WinAnsi
  const HV = W('278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 0 556 0 222 556 333 1000 556 556 333 1000 667 333 1000 0 611 0 0 222 222 333 333 350 556 1000 333 1000 500 333 944 0 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 552 400 549 333 333 333 576 537 333 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 549 611 556 556 556 556 500 556 500');
  const HB = W('278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 0 556 0 278 556 500 1000 556 556 333 1000 667 333 1000 0 611 0 0 278 278 500 500 350 556 1000 333 1000 556 333 944 0 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 552 400 549 333 333 333 576 556 333 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 549 611 611 611 611 611 556 611 556');
  const X80 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
  /* Tekst in stukken: { c: codes } in Helvetica (WinAnsi), of { ch } voor een teken dat daar niet in zit (≤, →, ł, Δ, ...). Dat teken wordt apart getekend. */
  function stukken(s) {
    const o = []; let L = null; const put = c => { if (!L) o.push(L = { c: [] }); L.c.push(c); };
    for (const ch of s.normalize('NFC')) {
      const c = ch.codePointAt(0), k = X80.indexOf(ch);
      if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) put(c); else if (k >= 0) put(128 + k); else if (c < 32 || (c >= 0x2000 && c <= 0x200a) || c === 0x202f || c === 0x3000) put(32);
      else if (c === 0x2011) put(45); else if ((c >= 0x7f && c < 0xa0) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) || c === 0x2060 || c === 0xfeff || (c >= 0xfe00 && c <= 0xfe0f)) continue;
      else { o.push({ ch }); L = null; }
    }
    return o;
  }
  const width = (codes, bold) => { const T = bold ? HB : HV; let w = 0; for (const c of codes) w += T[c - 32] || 0; return w / 1000; };
  const lit = codes => { let s = '('; for (const c of codes) s += c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : String.fromCharCode(c); return s + ')'; };
  const N = v => String(Math.round(v * 100) / 100), latin = s => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
  const zip = async u => typeof CompressionStream === 'undefined' ? null : new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const rgb = s => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat), a = v.length > 3 ? v[3] : 1; return a <= 0.004 ? null : v.slice(0, 3).map(x => Math.round((x * a + 255 * (1 - a)) / 255 * 1000) / 1000); };

  const PX = 718, S = 538.6 / PX, PW = 595.28, PH = 841.89, MX = (PW - 538.6) / 2, TOP = 34, BOT = 44, HPX = (PH - TOP - BOT) / S;   // 190 mm breed, in beeldpunten van 1/96 inch
  /* Tekens buiten WinAnsi: elk teken scherp (1 bit, 200 punten per em) uit de browser in een eigen PDF-lettertype (Type 3), met een tabel zodat zoeken en kopiëren het echte teken geven. */
  function tekens(D) {
    const EM = 200, M = EM / 2, fonts = [], map = new Map(), cv = D.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    const get = (ch, bold) => {
      const key = (bold ? 'B' : 'R') + ch; let t = map.get(key); if (t) return t;
      let F = fonts[fonts.length - 1]; if (!F || F.length >= 255) fonts.push(F = []);
      const ft = `${bold ? 'bold ' : ''}${EM}px Arial, Helvetica, "Liberation Sans", sans-serif`; g.font = ft; const w = g.measureText(ch).width, W = cv.width = Math.ceil(w) + 2 * M, H = cv.height = EM * 2, by = Math.round(EM * 1.4);
      g.font = ft; g.fillText(ch, M, by); const d = g.getImageData(0, 0, W, H).data; let x0 = W, x1 = -1, y0 = H, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const u = 1000 / EM, wd = Math.round(w * u); let proc = `${wd} 0 0 0 0 0 d1`;
      if (x1 >= 0) {
        const iw = x1 - x0 + 1, ih = y1 - y0 + 1; let hex = '';
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x += 8) { let b = 0; for (let k = 0; k < 8; k++) b = b * 2 + (x + k <= x1 && d[(y * W + x + k) * 4 + 3] > 127 ? 0 : 1); hex += b.toString(16).padStart(2, '0'); }
        const bx = [(x0 - M) * u, (by - y1 - 1) * u, (x1 + 1 - M) * u, (by - y0) * u].map(N); proc = `${wd} 0 ${bx.join(' ')} d1\nq ${N(iw * u)} 0 0 ${N(ih * u)} ${bx[0]} ${bx[1]} cm\nBI /W ${iw} /H ${ih} /IM true /BPC 1 /F /AHx ID ${hex}>\nEI Q`;
      }
      F.push({ ch, w: wd, proc }); t = { f: fonts.length - 1, code: F.length, w: wd / 1000 }; map.set(key, t); return t;
    };
    return { get, fonts };
  }
  const rust = () => new Promise(r => setTimeout(r, 0));

  /* Waar mag een pagina ophouden? blocks = [boven, onder] van alles wat bij elkaar hoort, lines = idem voor elke tekstregel (vangnet) */
  function breaks(H, blocks, lines, tables, hpx) {
    const P = []; let y = 0;
    const cut = (list, from, to) => { let c = to, again = true; while (again) { again = false; for (const b of list) if (b[0] > from + 1 && b[0] < c - .5 && b[1] > c + .5) { c = b[0]; again = true; } } return c; };
    while (y < H - 1 && P.length < 5000) {
      const t = tables.find(q => y > q.h1 - .5 && y < q.bottom - 2 && q.h1 - q.h0 < hpx / 4), room = hpx - (t ? t.h1 - t.h0 : 0); let e = y + room;
      if (e < H) { const a = cut(blocks, y, e); if (a > y + room * .15) e = a; else { const b = cut(lines, y, e); if (b > y + 1) e = b; } } else e = H;
      P.push({ y0: y, y1: e, head: t || null }); y = e;
    }
    return P;
  }

  async function pdf(html, o) {
    o = o || {}; const step = o.voortgang || (() => {}), D = document;
    const css = (html.match(/<style>[^]*?<\/style>/g) || []).map(x => x.slice(7, -8)).join('\n').replace(/:root\b/g, ':host').replace(/(^|[}\s])body\{/g, '$1.body{');
    const body = (/<body>([^]*)<\/body>/.exec(html) || [0, html])[1].replace(/<style>[^]*?<\/style>/g, ''), title = D.createElement('textarea'); title.innerHTML = (/<title>([^<]*)/.exec(html) || [0, ''])[1];
    const host = D.createElement('div'); host.setAttribute('aria-hidden', 'true'); host.style.cssText = `position:absolute;left:-20000px;top:0;width:${PX}px;pointer-events:none`;
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = `<style>${css}
:host{all:initial;color-scheme:light;--good:#1c7a52}*{font-family:Arial,Helvetica,"Liberation Sans",sans-serif!important}
.body{width:${PX}px;background:#fff;-webkit-text-size-adjust:none;text-size-adjust:none}main{max-width:none!important;padding:0!important}.rapport{font-size:13px!important}.rapport .kern{font-size:14.5px!important}.rapport small,.rapport .mut,.rapport figcaption{font-size:11.5px!important}.rapport .ex{font-size:11px!important}</style><div class="body">${body}</div>`;
    // kleuren van het rapport staan op :host; "all:initial" raakt variabelen niet
    D.body.appendChild(host);
    try {
      const base = sr.querySelector('.body'), imgs = [...base.querySelectorAll('img')]; await Promise.all(imgs.map(i => i.decode ? i.decode().catch(() => {}) : 0));
      const O = base.getBoundingClientRect(), H = O.height, R = r => [r.left - O.left, r.top - O.top, r.right - O.left, r.bottom - O.top];
      const text = [], rect = [], pic = [], lines = [], blocks = [], tables = []; let n = 0;
      const box = (x0, y0, x1, y1, c) => { if (c && x1 > x0 && y1 > y0) rect.push([x0, y0, x1, y1, c]); };
      /* vlakken, lijnen, afbeeldingen en blokken */
      const all = base.querySelectorAll('*'), KEEP = /^(TR|FIGURE|P|LI)$/, KC = /^(thin|bar|bar n|st|note|kop)$/;
      for (const e of all) {
        if (++n % 1500 === 0) { step(.35 * n / all.length); await rust(); }
        if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue;
        const st = getComputedStyle(e), q = e.getBoundingClientRect(); if (!q.width && !q.height) continue; const [x0, y0, x1, y1] = R(q), tag = e.tagName.toUpperCase();
        if (tag === 'SVG') { pic.push({ y: y0, x: x0, w: q.width, h: q.height, svg: e }); continue; }
        if (tag === 'IMG') pic.push({ y: y0, x: x0, w: q.width, h: q.height, img: e });
        box(x0, y0, x1, y1, rgb(st.backgroundColor));
        const bw = k => parseFloat(st['border' + k + 'Width']) || 0, bc = k => rgb(st['border' + k + 'Color']);
        if (bw('Bottom')) box(x0, y1 - bw('Bottom'), x1, y1, bc('Bottom')); if (bw('Top')) box(x0, y0, x1, y0 + bw('Top'), bc('Top')); if (bw('Left')) box(x0, y0, x0 + bw('Left'), y1, bc('Left')); if (bw('Right')) box(x1 - bw('Right'), y0, x1, y1, bc('Right'));
        if (KEEP.test(tag) || KC.test(e.className)) blocks.push([y0, y1]);
        if (/^H[23]$/.test(tag)) { let b = y1 + 40, s = e.nextElementSibling; const r1 = s && (s.tagName === 'TABLE' ? s : s.querySelector('table')); if (r1 && r1.tBodies[0] && r1.tBodies[0].rows[0]) b = R(r1.tBodies[0].rows[0].getBoundingClientRect())[3]; else if (s) b = Math.min(R(s.getBoundingClientRect())[3], y1 + 120); blocks.push([y0, b]); }
        if (tag === 'TABLE' && e.tHead) { const h = R(e.tHead.getBoundingClientRect()); tables.push({ h0: h[1], h1: h[3], bottom: y1, x0, x1 }); if (e.tBodies[0] && e.tBodies[0].rows[0]) blocks.push([y0, R(e.tBodies[0].rows[0].getBoundingClientRect())[3]]); }
      }
      /* tabellen naast elkaar: geen kopregel herhalen, dat zou de andere kolom raken */
      for (const t of tables) t.alone = !tables.some(u => u !== t && u.h0 < t.bottom && u.bottom > t.h0);
      /* tekst: per regel één stuk */
      const rg = D.createRange(), tw = D.createTreeWalker(base, NodeFilter.SHOW_TEXT), nodes = []; for (let t; (t = tw.nextNode());) if (/\S/.test(t.data) && !t.parentElement.closest('svg')) nodes.push(t);
      let lastE = null, F = null; n = 0;
      for (const t of nodes) {
        if (++n % 1000 === 0) { step(.35 + .4 * n / nodes.length); await rust(); }
        const e = t.parentElement;
        if (e !== lastE) { const s = getComputedStyle(e); lastE = e; F = { fs: parseFloat(s.fontSize), b: +s.fontWeight >= 600, c: rgb(s.color) || [0, 0, 0], up: s.textTransform === 'uppercase', ls: parseFloat(s.letterSpacing) || 0, u: e.closest('a') !== null }; }
        const put = (a, b, r) => { let s = t.data.slice(a, b).replace(/\s+/g, ' ').trim(); if (!s || r.width < .1) return; if (F.up) s = s.toUpperCase(); const q = R(r); text.push({ x: q[0], w: r.width, y: q[1], base: q[1] + (r.height - 1.117 * F.fs) / 2 + .905 * F.fs, s, f: F }); lines.push([q[1], q[3]]); };
        const D0 = t.data, a0 = D0.search(/\S/), b0 = D0.trimEnd().length, rr = (a, b) => { rg.setStart(t, a); rg.setEnd(t, b); return [...rg.getClientRects()].filter(r => r.width > .1); };
        const L = rr(a0, b0); if (L.length === 1) { put(a0, b0, L[0]); continue; }
        // meer regels: woorden met dezelfde bovenkant samenvoegen; een afgebroken woord per teken
        let run = null; const flush = () => { if (run) put(run.a, run.b, { left: run.l, right: run.r, width: run.r - run.l, top: run.t, bottom: run.t + run.h, height: run.h }); run = null; };
        const add = (a, b, r) => { if (run && Math.abs(run.t - r.top) < 2 && r.left >= run.r - 2) { run.b = b; run.r = r.right; } else { flush(); run = { a, b, l: r.left, r: r.right, t: r.top, h: r.height }; } };
        for (const m of D0.matchAll(/\S+/g)) { const a = m.index, b = a + m[0].length, w = rr(a, b); if (w.length === 1) add(a, b, w[0]); else for (let i = a; i < b; i++) { const c = rr(i, i + 1); if (c.length) add(i, i + 1, c[0]); } }
        flush();
      }
      step(.78); await rust();
      /* afbeeldingen: JPEG gaat er zo in, de rest via een canvas */
      const jp = [];
      for (const p of pic) {
        let im = p.img; if (p.svg) { im = new Image(); const c = p.svg.cloneNode(true); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c)); try { await im.decode(); } catch (e) { continue; } }
        const w = p.svg ? Math.round(p.w * 4) : im.naturalWidth, h = p.svg ? Math.round(p.h * 4) : im.naturalHeight; if (!w || !h) continue;
        let url = p.img && /^data:image\/jpeg;base64,/.test(im.src) ? im.src : null; if (!url) { const cv = D.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h); url = cv.toDataURL('image/jpeg', .92); }
        const bin = atob(url.slice(url.indexOf(',') + 1)), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); jp.push({ p, w, h, u, nr: jp.length });
      }
      const G = tekens(D);
      /* tekst als PDF-opdrachten, met de breedte in em */
      const zet = (str, bold, fs) => { const n = bold ? 'B' : 'R'; let w = 0, k = 0, ops = '', f = n; for (const x of stukken(str)) { if (x.c) { if (f !== n) { ops += `/${n} ${N(fs)} Tf `; f = n; } w += width(x.c, bold); k += x.c.length; ops += lit(x.c) + ' Tj '; } else { const t = G.get(x.ch, bold), nm = 'T' + t.f; if (f !== nm) { ops += `/${nm} ${N(fs)} Tf `; f = nm; } w += t.w; k++; ops += `<${t.code.toString(16).padStart(2, '0')}> Tj `; } } return { w, k, ops }; };
      /* pagina's */
      const PG = breaks(H, blocks, lines, tables.filter(t => t.alone), HPX), out = PG.map(() => []);
      const at = y => { let a = 0, b = PG.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (PG[m].y0 <= y + .5) a = m; else b = m - 1; } return a; }, X = x => MX + x * S, col = (c, k) => c.map(N).join(' ') + ' ' + k;
      const Y = (pg, y, kop) => PH - TOP - (y - pg.y0 + (kop ? 0 : pg.head ? pg.head.h1 - pg.head.h0 : 0)) * S;
      const drawR = (i, r, y0, y1, kop) => out[i].push(`${col(r[4], 'rg')} ${N(X(r[0]))} ${N(Y(PG[i], y1, kop))} ${N((r[2] - r[0]) * S)} ${N(Math.max(.35, (y1 - y0) * S))} re f`);
      const drawT = (i, t, dy) => { const fs = t.f.fs * S, z = zet(t.s, t.f.b, fs), w0 = z.w * fs + t.f.ls * S * z.k, tz = Math.max(50, Math.min(150, w0 > 0 ? t.w * S / w0 * 100 : 100)), y = Y(PG[i], t.base + dy, dy !== 0 || t.kop);
        out[i].push(`BT /${t.f.b ? 'B' : 'R'} ${N(fs)} Tf ${N(tz)} Tz ${N(t.f.ls * S)} Tc ${col(t.f.c, 'rg')} ${N(X(t.x))} ${N(y)} Td ${z.ops}ET`); if (t.f.u) out[i].push(`${col(t.f.c, 'rg')} ${N(X(t.x))} ${N(y - 1.4)} ${N(t.w * S)} .5 re f`); };
      for (const r of rect) for (let i = at(r[1]); i < PG.length && PG[i].y0 < r[3] - .01; i++) { const a = Math.max(r[1], PG[i].y0), b = Math.min(r[3], PG[i].y1); if (b > a) drawR(i, r, a, b); }
      for (const q of jp) { const i = at(q.p.y); out[i].push(`q ${N(q.p.w * S)} 0 0 ${N(q.p.h * S)} ${N(X(q.p.x))} ${N(Y(PG[i], q.p.y + q.p.h))} cm /I${q.nr} Do Q`); }
      for (const t of text) drawT(at(t.y), t, 0);
      PG.forEach((p, i) => { if (!p.head) return; const h = p.head, inH = (a, b, x) => a >= h.h0 - .5 && b <= h.h1 + 1 && x >= h.x0 - 1 && x <= h.x1 + 1, d = p.y0 - h.h0; for (const r of rect) if (inH(r[1], r[3], r[0])) drawR(i, r, r[1] + d, r[3] + d, true); for (const t of text) if (inH(t.y, t.y, t.x)) drawT(i, t, d || 1e-9); });
      let voet = [...(o.voet || title.value)]; while (zet(voet.join(''), false, 7.5).w * 7.5 > 400) voet.pop(); voet = zet(voet.join(''), false, 7.5);
      PG.forEach((p, i) => { const s = zet(`Pagina ${i + 1} van ${PG.length}`, false, 7.5), w = s.w * 7.5; out[i].push(`.85 .87 .85 rg ${N(MX)} 34 538.6 .5 re f BT /R 7.5 Tf 100 Tz 0 Tc .27 .33 .36 rg ${N(MX)} 23 Td ${voet.ops}ET BT /R 7.5 Tf ${N(PW - MX - w)} 23 Td ${s.ops}ET`); });
      /* bestand schrijven: 1 catalogus, 2 paginalijst, 3-4 lettertypen, 5 gegevens, dan afbeeldingen, dan per pagina twee objecten */
      const parts = [], off = []; let len = 0; const w = u => { if (typeof u === 'string') u = latin(u); parts.push(u); len += u.length; }, obj = (k, s) => { off[k] = len; w(`${k} 0 obj\n${s}\nendobj\n`); }, stream = (k, dict, u) => { off[k] = len; w(`${k} 0 obj\n<<${dict}/Length ${u.length}>>\nstream\n`); w(u); w('\nendstream\nendobj\n'); };
      const I0 = 6, T0 = I0 + jp.length, ng = G.fonts.map(F => F.length + 2), TF = ng.map((x, i) => T0 + ng.slice(0, i).reduce((a, b) => a + b, 0)), P0 = T0 + ng.reduce((a, b) => a + b, 0), utf = s => { let h = 'FEFF'; for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0'); return `<${h}>`; };
      w('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'); obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(nl-NL)/ViewerPreferences<</DisplayDocTitle true>>>>'); obj(2, `<</Type/Pages/Count ${PG.length}/Kids[${PG.map((p, i) => P0 + i * 2 + ' 0 R').join(' ')}]>>`);
      obj(3, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'); obj(4, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
      const dt = new Date(), z2 = v => String(v).padStart(2, '0'); obj(5, `<</Title ${utf(title.value)}/Creator ${utf('IFC Positioneren')}/CreationDate(D:${dt.getFullYear()}${z2(dt.getMonth() + 1)}${z2(dt.getDate())}${z2(dt.getHours())}${z2(dt.getMinutes())}${z2(dt.getSeconds())})>>`);
      for (const q of jp) stream(I0 + q.nr, `/Type/XObject/Subtype/Image/Width ${q.w}/Height ${q.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, q.u);
      // eigen lettertypen: het lettertype zelf, de tabel naar Unicode en per teken een tekening
      for (const [i, F] of G.fonts.entries()) {
        const f0 = TF[i], h2 = v => v.toString(16).padStart(2, '0'), nm = F.map((x, k) => '/g' + (k + 1)).join('');
        obj(f0, `<</Type/Font/Subtype/Type3/FontBBox[0 0 0 0]/FontMatrix[.001 0 0 .001 0 0]/Resources<<>>/FirstChar 1/LastChar ${F.length}/Widths[${F.map(x => x.w).join(' ')}]/Encoding<</Type/Encoding/Differences[1${nm}]>>/CharProcs<<${F.map((x, k) => `/g${k + 1} ${f0 + 2 + k} 0 R`).join('')}>>/ToUnicode ${f0 + 1} 0 R>>`);
        const rows = F.map((x, k) => `<${h2(k + 1)}> ${utf(x.ch).replace('FEFF', '')}`); let bf = ''; for (let k = 0; k < rows.length; k += 100) { const q = rows.slice(k, k + 100); bf += `${q.length} beginbfchar\n${q.join('\n')}\nendbfchar\n`; }
        const cm = latin(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapType 2 def\n/CMapName /T${i} def\n1 begincodespacerange\n<00> <ff>\nendcodespacerange\n${bf}endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`); stream(f0 + 1, '', cm);
        for (let k = 0; k < F.length; k++) { const u = latin(F[k].proc), c = await zip(u); stream(f0 + 2 + k, c ? '/Filter/FlateDecode' : '', c || u); }
      }
      const res = `<</Font<</R 3 0 R/B 4 0 R${TF.map((x, i) => `/T${i} ${x} 0 R`).join('')}>>${jp.length ? `/XObject<<${jp.map(q => `/I${q.nr} ${I0 + q.nr} 0 R`).join('')}>>` : ''}>>`;
      for (let i = 0; i < PG.length; i++) {
        obj(P0 + i * 2, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PW} ${PH}]/Resources${res}/Contents ${P0 + i * 2 + 1} 0 R>>`); const u = latin(out[i].join('\n')), c = await zip(u); stream(P0 + i * 2 + 1, c ? '/Filter/FlateDecode' : '', c || u);
        if (i % 20 === 0) step(.8 + .2 * i / PG.length);
      }
      const k = P0 + PG.length * 2, x0 = len; w(`xref\n0 ${k}\n0000000000 65535 f \n`); for (let i = 1; i < k; i++) w(String(off[i]).padStart(10, '0') + ' 00000 n \n'); w(`trailer\n<</Size ${k}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${x0}\n%%EOF\n`);
      return new Blob(parts, { type: 'application/pdf' });
    } finally { host.remove(); }
  }
  pdf.stukken = stukken; pdf.breaks = breaks; pdf.width = width;
  if (typeof module !== 'undefined' && module.exports) module.exports = pdf; else root.IfcPdf = pdf;
})(typeof self !== 'undefined' ? self : globalThis);
