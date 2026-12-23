/* Rapport van de plugin Vergelijken. Opmaak en pagina komen uit het rapport van IFC-toets en verkleiner (plugins/toets/rapport.js), zodat beide hetzelfde ogen. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports, B = () => node ? require('../toets/rapport.js') : root.IfcRapport;
  const SLAB = { changed: 'Gewijzigd', added: 'Toegevoegd', removed: 'Verwijderd' };
  const WAT = { Attributen: 'naam, omschrijving, ObjectType, Tag, PredefinedType', Klasse: 'de IFC-klasse, bijvoorbeeld IfcWall', Type: 'het type-object waar het element bij hoort', Eigenschappen: 'eigenschappen en hoeveelheden, ook die van het type', Classificatie: 'bijvoorbeeld NL-SfB', Materiaal: 'materialen en laagdikten', Bouwlaag: 'de bouwlaag waar het element in zit', Positie: 'verplaatst of gedraaid', Geometrie: 'de vorm zelf, los van de plaats' };
  const schema = s => s === 'IFC2X3' ? 'IFC2x3' : /^IFC4X3/.test(s) ? 'IFC4.3' : s;
  const mmTxt = v => B().nf(v * 1000, Math.abs(v * 1000 % 1) > .05 ? 1 : 0) + ' mm';
  const extra = `.rapport .st{display:grid;grid-template-columns:110px minmax(0,1fr) 80px;gap:10px;align-items:center;margin:6px 0}.rapport .st i{display:block;height:20px;border-radius:3px;min-width:2px}.rapport .st b{text-align:right}
.rapport .k-same{background:#aab4bb}.rapport .k-changed{background:#D9611F}.rapport .k-added{background:#26A060}.rapport .k-removed{background:#C93A3A}
.rapport .dot{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px}
.rapport .oud{color:var(--bad)}.rapport .nieuw{color:var(--good,#1c7a52)}.rapport td.ob{width:34%}
.rapport figure{margin:14px 0}.rapport figure img{width:100%;border:1px solid var(--line);border-radius:6px;background:#eef0ed}.rapport figcaption{font-size:13px;color:var(--muted)}
.rapport button.in3d{font:500 12px/1 inherit;font-family:inherit;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-radius:4px;padding:5px 7px;margin-top:4px;cursor:pointer}.rapport button.in3d:hover{border-color:var(--accent)}
.rapport tr.nu td{background:var(--tint)}`;

  /* Tabel met objecten; o.max = hoeveel, o.knop = knop Toon in 3D (alleen in de app) */
  function objecten(items, o) {
    const { esc, nf } = B(), L = items.slice(0, o.max);
    const ob = (i, n) => `<td class="ob"${n > 1 ? ` rowspan="${n}"` : ''}><b>${esc(i.name || 'zonder naam')}</b><br><small>${esc(i.cls)}${i.storey ? ' · ' + esc(i.storey) : ''}<br>${esc(i.gid)}</small>${o.knop ? `<br><button type="button" class="in3d" data-i="${i.nr}">Toon in 3D</button>` : ''}</td>`;
    const rows = L.map(i => {
      if (!i.changes.length) return `<tr data-o="${i.nr}">${ob(i, 1)}<td colspan="3">${i.s === 'added' ? 'Staat alleen in het nieuwe model.' : 'Staat alleen in het oude model.'}</td></tr>`;
      const c = i.changes.map(x => `<td>${esc(x.key)}<br><small>${esc(x.cat)}</small></td><td class="oud">${esc(x.a)}</td><td class="nieuw">${esc(x.b)}</td>`); if (i.more) c.push(`<td colspan="3"><small>en nog ${nf(i.more)} wijzigingen</small></td>`);
      return c.map((t, k) => `<tr data-o="${i.nr}">${k ? '' : ob(i, c.length)}${t}</tr>`).join('');
    }).join('');
    return `<table><thead><tr><th>Object</th><th>Wat</th><th>Oud</th><th>Nieuw</th></tr></thead><tbody>${rows}</tbody></table>${items.length > L.length ? `<p class="mut">En nog ${nf(items.length - L.length)} objecten. De volledige lijst staat in het CSV-bestand.</p>` : ''}`;
  }

  /* r = resultaat van compare.js, n = { a, b } bestandsnamen, o = { img, lijst: false in de app (daar is de lijst te filteren) } */
  function report(r, n, o) {
    o = o || {}; const { esc, nf } = B(), c = r.counts, dif = c.changed + c.added + c.removed, tot = c.same + dif, pct = x => tot ? x / tot * 100 : 0, one = (x, e, m) => `${nf(x)} ${x === 1 ? e : m}`;
    const S = r.shift, gone = !(c.same + c.changed), bits = [c.changed && one(c.changed, 'gewijzigd', 'gewijzigd'), c.added && one(c.added, 'toegevoegd', 'toegevoegd'), c.removed && one(c.removed, 'verwijderd', 'verwijderd')].filter(Boolean);
    let h = `<h2 class="eerste">Rapport vergelijking</h2><p class="kern">${!tot ? 'In beide modellen staan geen objecten om te vergelijken.' : gone ? 'De modellen hebben geen enkel object gemeen. Waarschijnlijk zijn het geen twee versies van hetzelfde model.' : !dif ? `Geen verschillen: alle ${nf(tot)} objecten zijn gelijk op de vergeleken onderdelen.` : `Van de ${nf(tot)} objecten ${c.same === 1 ? 'is er 1' : `zijn er ${nf(c.same)}`} gelijk gebleven${bits.length > 1 ? ', ' + bits.slice(0, -1).join(', ') : ''} en ${bits[bits.length - 1]}.`}${S ? ` Het hele model is ${S.used ? '' : 'waarschijnlijk '}verschoven.` : ''}</p>`;
    h += `<table><thead><tr><th></th><th>Oud model</th><th>Nieuw model</th></tr></thead><tbody>${[['Bestand', esc(n.a), esc(n.b)], ['IFC-versie', schema(r.a.sid), schema(r.b.sid)], ['Programma', esc(r.a.system || 'onbekend'), esc(r.b.system || 'onbekend')], ['Datum van export', esc(r.a.stamp.replace('T', ' ').slice(0, 16)), esc(r.b.stamp.replace('T', ' ').slice(0, 16))], ['Objecten', nf(r.a.total), nf(r.b.total)]].map(x => `<tr><td><b>${x[0]}</b></td><td>${x[1]}</td><td>${x[2]}</td></tr>`).join('')}</tbody></table>`;
    const note = t => { h += `<div class="note">${t}</div>`; };
    if (r.a.sid !== r.b.sid) note(`<b>Verschillende IFC-versies.</b> ${schema(r.a.sid)} en ${schema(r.b.sid)} schrijven klassen en vormen anders op. Een deel van de verschillen komt daardoor en niet door een wijziging in het ontwerp.`);
    if (S) note(S.used ? `<b>Het hele model is verschoven</b> met X ${mmTxt(S.d[0])}, Y ${mmTxt(S.d[1])} en Z ${mmTxt(S.d[2])}. Deze verschuiving is weggerekend. ${S.n === S.placed ? `Alle ${nf(S.placed)} gekoppelde objecten staan precies op de verwachte plek.` : `${nf(S.n)} van de ${nf(S.placed)} gekoppelde objecten staan precies op de verwachte plek; de andere staan hieronder als verplaatst, voor zover de gekozen assen dat meetellen.`} Controleer of dit de bedoelde verschuiving is.`
      : `<b>Het hele model lijkt verschoven</b> met X ${mmTxt(S.d[0])}, Y ${mmTxt(S.d[1])} en Z ${mmTxt(S.d[2])} (${nf(S.n)} van de ${nf(S.placed)} objecten). Zet <b>Verschuiving van het hele model wegrekenen</b> aan om alleen de echte verplaatsingen te zien.`);
    for (const [s, w] of [[r.a, 'oude'], [r.b, 'nieuwe']]) if (s.dup || s.noGid) note(`In het ${w} model ${s.dup + s.noGid === 1 ? 'is 1 object' : `zijn ${nf(s.dup + s.noGid)} objecten`} niet vergeleken, omdat ${s.dup ? 'hun GlobalId dubbel voorkomt' : ''}${s.dup && s.noGid ? ' of ' : ''}${s.noGid ? 'de GlobalId ontbreekt' : ''}. Los dit op in het bronmodel.`);
    if (tot) h += `<h2>Resultaat</h2>${[['same', 'Gelijk'], ['changed', 'Gewijzigd'], ['added', 'Toegevoegd'], ['removed', 'Verwijderd']].map(([k, t]) => `<div class="st"><span>${t}</span><i class="k-${k}" style="width:${c[k] ? Math.max(.5, pct(c[k])) : 0}%"></i><b>${nf(c[k])}</b></div>`).join('')}`;
    if (o.img) h += `<figure><img src="${o.img}" alt="3D-weergave van de verschillen"><figcaption>${[['same', 'gelijk'], ['changed', 'gewijzigd'], ['added', 'toegevoegd'], ['removed', 'verwijderd of oude vorm']].map(([k, t]) => `<span class="dot k-${k}"></span>${t}`).join(' &nbsp; ')}</figcaption></figure>`;
    const cats = Object.keys(WAT), ign = r.opts.ignore;
    h += `<h2>Wat is er vergeleken</h2><table><thead><tr><th>Onderdeel</th><th class="r">Gewijzigde objecten</th></tr></thead><tbody>${cats.map(k => `<tr><td><b>${k === 'Klasse' ? 'IFC-klasse' : k}</b><br><small>${WAT[k]}</small></td><td class="r ${ign[k] ? 'info' : r.byCat[k] ? 'waarschuwing' : ''}">${ign[k] ? 'niet vergeleken' : nf(r.byCat[k] || 0)}</td></tr>`).join('')}</tbody></table>`;
    if (r.byKey.length) h += `<h3>Meest gewijzigde eigenschappen</h3><table><thead><tr><th>Eigenschap</th><th class="r">Objecten</th></tr></thead><tbody>${r.byKey.slice(0, 15).map(x => `<tr><td>${esc(x[0])}</td><td class="r">${nf(x[1])}</td></tr>`).join('')}</tbody></table>`;
    const cl = r.byClass.filter(x => x.changed + x.added + x.removed);
    if (cl.length) h += `<h2>Per IFC-klasse</h2><table><thead><tr><th>Klasse</th><th class="r">Oud</th><th class="r">Nieuw</th><th class="r">Gewijzigd</th><th class="r">Toegev.</th><th class="r">Verwijderd</th></tr></thead><tbody>${cl.map(x => `<tr><td>${esc(x.cls)}</td>${[x.a, x.b, x.changed, x.added, x.removed].map(v => `<td class="r">${nf(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const key = s => s.name + '|' + s.elev, sa = new Set(r.a.storeys.map(key)), sb = new Set(r.b.storeys.map(key));
    if ([...sa].some(x => !sb.has(x)) || [...sb].some(x => !sa.has(x))) { const names = [...new Set([...r.a.storeys, ...r.b.storeys].map(s => s.name))], pe = (l, m) => { const s = l.filter(x => x.name === m); return s.length ? s.map(x => x.elev === null ? 'aanwezig' : nf(x.elev, 3) + ' m').join(', ') : '(geen)'; };
      h += `<h2>Bouwlagen</h2><table><thead><tr><th>Bouwlaag</th><th class="r">Peil oud</th><th class="r">Peil nieuw</th></tr></thead><tbody>${names.map(m => { const p = pe(r.a.storeys, m), q = pe(r.b.storeys, m); return `<tr><td>${esc(m)}</td><td class="r">${p}</td><td class="r ${p === q ? '' : 'waarschuwing'}">${q}</td></tr>`; }).join('')}</tbody></table>`; }
    if (o.lijst !== false) for (const s of ['changed', 'added', 'removed']) { const L = r.items.filter(i => i.s === s); if (L.length) h += `<h2>${SLAB[s]} (${nf(c[s])})</h2>${objecten(L, { max: 1000 })}`; }
    return h;
  }
  function uitleg(r) {
    const { nf } = B(), A = r.opts.axes, uit = ['x', 'y', 'z'].filter(k => A[k] === false).map(k => k.toUpperCase());
    return `<h2>Zo is er vergeleken</h2><p>Objecten zijn gekoppeld op hun GlobalId${r.opts.tag ? `${r.byTag ? `; ${nf(r.byTag)} objecten met een nieuwe GlobalId zijn gekoppeld op klasse en Tag` : ', en anders op klasse en Tag'} (in Revit het ElementId)` : ''}. Wat alleen in het nieuwe model staat is toegevoegd, wat alleen in het oude model staat is verwijderd. Sparingen zijn ${r.opts.openings ? 'meegenomen' : 'niet meegenomen'}.</p>
    ${r.opts.ignore.Positie ? '' : `<p>Een object telt als verplaatst vanaf ${Math.max(.001, r.opts.posTol).toLocaleString('nl-NL', { maximumFractionDigits: 3 })} mm.${uit.length ? ` Niet meegeteld: ${uit.join(', ')}.` : ''}${r.opts.rotation ? '' : ' Draaiing telt niet mee.'}</p>`}
    ${r.opts.ignore.Geometrie ? '' : '<p>De vorm is vergeleken zoals die in het bestand is beschreven, met een marge van 0,1 mm. Is dezelfde vorm op een andere manier opgeschreven, bijvoorbeeld als losse vlakken in plaats van een extrusie, dan telt dat als gewijzigd.</p>'}
    <p class="mut">Regels die in het bestand nergens aan vastzitten, zoals losse hoeveelheden uit Revit, horen bij geen object en staan daarom niet in dit rapport. Deze vergelijking toetst niet of de modellen aan de IFC-standaard voldoen; daarvoor is het tabblad Verkleinen.</p>`;
  }
  const css = () => B().css + extra;
  const doc = (r, n, when, versie, img) => B().pagina(`Vergelijking ${n.a} - ${n.b}`, `Vergelijken ${versie || ''} · ${when}`, `<style>${extra}</style>${report(r, n, { img })}${uitleg(r)}`);
  function csv(r) {
    const q = v => { let s = String(v == null ? '' : v); if (/^[=+@\t]/.test(s) || /^-[^\d]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };   // geen tekst als formule laten uitvoeren
    const out = [['Status', 'GlobalId', 'Klasse', 'Naam', 'Bouwlaag', 'Soort', 'Wat', 'Oud', 'Nieuw', 'Regel oud', 'Regel nieuw']];
    for (const i of r.items) for (const x of i.changes.length ? i.changes : [{}]) out.push([SLAB[i.s], i.gid, i.cls, i.name, i.storey, x.cat, x.key, x.a, x.b, i.ida ? '#' + i.ida : '', i.idb ? '#' + i.idb : '']);
    return '\ufeff' + out.map(l => l.map(q).join(';')).join('\r\n');
  }
  const api = { report, uitleg, objecten, doc, csv, css, SLAB };
  if (node) module.exports = api; else root.IfcVerschil = api;
})(typeof self !== 'undefined' ? self : globalThis);
