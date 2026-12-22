/* Rapport van de plugin IFC-toets: maakt HTML van het resultaat van de rekenkern. Zelfde opmaak in de app, de losse app en het opgeslagen rapport. */
(function (root) {
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=(x,d=0)=>Number(x).toLocaleString('nl-NL',{minimumFractionDigits:d,maximumFractionDigits:d});
const mb=b=>b>=1e6?nf(b/1e6,1)+' MB':nf(b/1e3,1)+' kB';
// De officiële validatieservice van buildingSMART neemt alleen uitgepakte .ifc-bestanden tot 256 MB aan.
const MAXV=256e6,tooBig=b=>b>MAXV;
const cancelTxt=b=>`Officiële validatie geannuleerd: het model is ${mb(b)} en de service van buildingSMART accepteert maximaal 256 MB.`;
function official(r){if(!tooBig(r.size))return'';const n=r.newSize;
  return`<div class="note"><b>${cancelTxt(r.size)}</b><br>${n?'De toets in deze app en het verkleinen zijn':'De toets in deze app is'} gewoon uitgevoerd. ${n&&r.ok&&!tooBig(n)?`Het nieuwe bestand is ${mb(n)} en past wel. Sla het op als .ifc en upload het zelf bij de <a href="https://validate.buildingsmart.org/">validatieservice</a>.`:n&&r.ok?`Ook het nieuwe bestand is met ${mb(n)} nog te groot.${r.opt.round?'':' Afronden van coördinaten kan het verder verkleinen.'}`:''}</div>`}
function report(r,name){
  const M=r.before.model,I=r.before.issues,by=c=>I.filter(x=>x.cat===c),sum=(L,s)=>L.filter(x=>x.sev===s).reduce((a,x)=>a+x.count,0),E=sum(I,'fout'),W=sum(I,'waarschuwing'),A=r.after,save=r.newSize?1-r.newSize/r.size:0,ok=r.ok;
  const C=[['STEP','STEP-bestandsopbouw (ISO 10303-21)','leesbaarheid, nummering, verwijzingen, tekencodering, header'],['Schema','IFC-schema '+r.schema,'bestaan van entiteiten, aantal en type attributen, verplichte velden, lijstgrenzen, enumeraties, GUID’s'],['Model','Modelregels','project en eenheden, ruimtelijke structuur, typen, sparingen, plaatsingen, eigenschapsnamen'],['Praktijk','Goede praktijk','locatie, materialen, klassen, standaard-eigenschappensets, lege bouwlagen']];
  const sev={fout:0,waarschuwing:1,info:2};
  const concl=(E?`Het model bevat ${nf(E)} ${E===1?'fout':'fouten'} ten opzichte van de getoetste regels`:'Het model heeft geen fouten op de getoetste regels')+(W?`${E?' en':', wel'} ${nf(W)} ${W===1?'waarschuwing':'waarschuwingen'}`:'')+'. ';
  const act=r.skipped?`Er is geen nieuw bestand gemaakt: ${esc(r.skipped)}.`:ok?(save>0?`Het bestand is ${nf(save*100)}% kleiner geworden, zonder dat er ${r.opt.types?'andere informatie dan de gekozen typen':r.opt.round?'informatie (behalve de afronding)':'informatie'} verloren is.`:'Het bestand kon niet kleiner.'):'De controle achteraf vond verschillen, daarom is het nieuwe bestand niet vrijgegeven.';
  let h=`<h2 class="eerste">Rapport: ${esc(name)}</h2><p class="kern">${concl}${act}</p><p class="mut">${[M?.project,r.schema,r.view,r.app].filter(Boolean).map(esc).join(' · ')}${r.stamp?' · export van '+esc(r.stamp.replace('T',' ').slice(0,16)):''}</p>`;
  h+=official(r);
  if(r.newSize){const w=Math.max(.5,r.newSize/r.size*100);h+=`<div class="bar"><span>Origineel</span><i style="width:100%"></i><b>${mb(r.size)}</b></div><div class="bar n"><span>Nieuw</span><i style="width:${Math.min(100,w)}%"></i><b>${mb(r.newSize)}</b></div>`}
  h+=`<h2>Toets aan de IFC-standaard</h2><table><thead><tr><th>Onderdeel</th><th class="r">Fouten</th><th class="r">Waarsch.</th></tr></thead><tbody>${C.map(([k,t,d])=>`<tr><td><b>${esc(t)}</b><br><small>${d}</small></td><td class="r ${sum(by(k),'fout')?'fout':''}">${nf(sum(by(k),'fout'))}</td><td class="r ${sum(by(k),'waarschuwing')?'waarschuwing':''}">${nf(sum(by(k),'waarschuwing'))}</td></tr>`).join('')}</tbody></table>`;
  if(I.length)h+=`<h3>Bevindingen</h3><table><thead><tr><th>Bevinding</th><th>Soort</th><th class="r">Aantal</th></tr></thead><tbody>${[...I].sort((a,b)=>sev[a.sev]-sev[b.sev]||b.count-a.count).map(x=>`<tr><td>${esc(x.title)}<ul class="ex">${x.ex.map(e=>`<li>${esc(e)}</li>`).join('')}${x.count>x.ex.length&&x.ex.length?`<li>en nog ${nf(x.count-x.ex.length)}</li>`:''}</ul></td><td class="${x.sev}">${x.sev==='info'?'ter info':x.sev}</td><td class="r">${nf(x.count)}</td></tr>`).join('')}</tbody></table>`;
  h+=`<p class="mut">Deze toets is geen officiële certificering. De formele WHERE-regels uit het schema zijn niet volledig opgenomen, en geometrische fouten zoals open of zichzelf snijdende volumes worden niet onderzocht. ${tooBig(r.size)?'':'Voor een officieel oordeel kun je het bestand zelf uploaden bij de <a href="https://validate.buildingsmart.org/">validatieservice van buildingSMART</a>.'}</p>`;
  if(r.log){const L=r.log,rows=[];
    if(L.merged)rows.push(['Exact gelijke gegevens samengevoegd','Punten, vlakken, vormen, eigenschapswaarden en hoeveelheden die letterlijk hetzelfde zijn, staan nog één keer in het bestand. Elk object verwijst daarnaar.',L.merged]);
    if(L.garbage)rows.push(['Losse geometrie verwijderd','Punten en vormen waar niets in het bestand naar verwijst.',L.garbage]);
    if(L.types)rows.push(['Typen zonder object verwijderd','Op jouw keuze, met hun geometrie en eigenschappen. In totaal '+nf(L.typeEntities)+' entiteiten.',L.types]);
    if(r.opt.round)rows.push(['Coördinaten afgerond','Op 0,001 mm. Georeferentie en punten die anders zouden samenvallen zijn exact gebleven.','']);
    rows.push(['Compacter genummerd en geschreven','Veelgebruikte gegevens kregen korte nummers; overbodige spaties en nullen zijn weg.','']);
    h+=`<h2>Wat is er aangepast</h2><table><thead><tr><th>Bewerking</th><th class="r">Aantal</th></tr></thead><tbody>${rows.map(x=>`<tr><td><b>${x[0]}</b><br><small>${x[1]}</small></td><td class="r">${x[2]===''?'':nf(x[2])}</td></tr>`).join('')}</tbody></table>`;
    const mt=Object.entries(L.mergedBy).sort((a,b)=>b[1]-a[1]).slice(0,8);if(mt.length)h+=`<p class="mut">Meest samengevoegd: ${mt.map(([a,b])=>esc(a)+' '+nf(b)).join(', ')}.</p>`;
    const P=r.proof,B=A.model,cmp=[['Entiteiten in het bestand',M.entities,B.entities],['Objecten, typen, sets en relaties met GUID',M.rooted,B.rooted],['Bouwelementen',M.elements,B.elements],['Typen',M.types,B.types],['Eigenschappensets',M.psets,B.psets],['Sparingen',M.openings,B.openings],['Fouten in de toets',r.errB,r.errA]];
    h+=`<h2>Controle op informatieverlies</h2><p>${P.ok?`<b>Geen verschillen.</b> Het nieuwe bestand is opnieuw ingelezen en vergeleken met het origineel. Alle ${nf(P.rooted)} objecten, typen, sets en relaties zijn gelijk, inclusief alles waarnaar ze verwijzen, zoals geometrie, eigenschappen en stijlen${r.opt.round?' (coördinaten vergeleken na afronding)':''}${r.opt.types?'. De verwijderde typen tellen niet mee, en relaties zijn alleen op GUID vergeleken':''}.`:`<b class="fout">Er zijn verschillen gevonden:</b> ${nf(P.lost)} ontbrekend, ${nf(P.added)} onverwacht. Het nieuwe bestand is niet vrijgegeven.`}</p>
    <table><thead><tr><th>Onderdeel</th><th class="r">Origineel</th><th class="r">Nieuw</th></tr></thead><tbody>${cmp.map(x=>`<tr><td>${x[0]}</td><td class="r">${nf(x[1])}</td><td class="r">${nf(x[2])}</td></tr>`).join('')}</tbody></table>`}
  if(M){const hm=M.heavy[0]?.vlakken||1,tb=r.size,bm=M.bytes[0]?.[2]||1,thin=(n,v,w)=>`<div class="thin"><span>${n}</span><b>${v}</b><i style="width:${Math.max(.4,w*100)}%"></i></div>`;
    h+=`<h2>Waar de omvang vandaan komt</h2><div class="two"><div><h3>Per soort gegeven</h3>${M.bytes.slice(0,8).map(x=>thin(esc(x[0]),mb(x[2])+' · '+nf(x[2]/tb*100)+'%',x[2]/bm)).join('')}</div>`;
    if(M.heavy.length)h+=`<div><h3>Zwaarste onderdelen (vlakken)</h3>${M.heavy.slice(0,8).map(x=>thin(`${esc(x.naam)} <small>${esc(x.soort)}, ${nf(x.aantal)}×</small>`,nf(x.vlakken),x.vlakken/hm)).join('')}</div>`;
    h+='</div>';if(M.faces>1e5&&M.heavy.length)h+=`<p>Het model bevat ${nf(M.faces)} vlakken. De grootste extra winst zit in het bronmodel: vereenvoudig de profielen en families hierboven en exporteer opnieuw.</p>`;
    h+=`<h2>Inhoud van het model</h2><div class="two"><div><h3>Bouwlagen</h3><table><thead><tr><th>Bouwlaag</th><th class="r">Peil</th><th class="r">Elementen</th></tr></thead><tbody>${M.storeys.map(s=>`<tr><td>${esc(s.naam)}</td><td class="r">${nf(s.peil)}</td><td class="r">${nf(s.aantal)}</td></tr>`).join('')}</tbody></table></div><div><h3>Bouwelementen</h3><table><thead><tr><th>Klasse</th><th class="r">Aantal</th></tr></thead><tbody>${M.inv.map(x=>`<tr><td>${esc(x[0])}</td><td class="r">${nf(x[1])}</td></tr>`).join('')}</tbody></table></div></div>`;
    if(M.psetNames.length)h+=`<h3>Eigenschappensets</h3><p>${M.psetNames.map(x=>esc(x[0])+' <small>('+nf(x[1])+')</small>').join(', ')}</p>`}
  return h}

const CSS=`.rapport{font:14.5px/1.5 var(--font-body,system-ui,sans-serif);color:var(--ink);overflow-wrap:break-word}
.rapport *{box-sizing:border-box;min-width:0}
.rapport h2{font:600 13px/1.2 var(--font-body,system-ui,sans-serif);letter-spacing:.06em;text-transform:uppercase;color:var(--navy);padding-left:8px;border-left:3px solid var(--accent);margin:30px 0 10px}
.rapport h2.eerste{font-size:20px;letter-spacing:.01em;text-transform:none;margin-top:4px}
.rapport h3{font:600 14.5px/1.3 var(--font-body,system-ui,sans-serif);margin:18px 0 6px}
.rapport p{margin:6px 0;max-width:75ch}.rapport .kern{font-size:16px}.rapport a{color:inherit}
.rapport small,.rapport .mut{color:var(--muted);font-size:13px}
.rapport table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
.rapport th,.rapport td{text-align:left;padding:6px 10px 6px 0;border-bottom:1px solid var(--faint);vertical-align:top;overflow-wrap:anywhere}
.rapport th{font-weight:600;font-size:12.5px;color:var(--muted);border-bottom-color:var(--line)}
.rapport .r{text-align:right;white-space:nowrap}
.rapport .fout{color:var(--bad);font-weight:600}.rapport .waarschuwing{color:var(--accent);font-weight:600}.rapport .info{color:var(--muted)}
.rapport .ex{font-size:12.5px;color:var(--muted);margin:3px 0 0;padding:0;list-style:none}
.rapport .bar{display:grid;grid-template-columns:76px minmax(0,1fr) 80px;gap:10px;align-items:center;margin:6px 0;padding:0;border:0}
.rapport .bar i{display:block;height:20px;background:var(--navy);border-radius:3px;min-width:2px}.rapport .bar.n i{background:var(--accent)}.rapport .bar b{text-align:right;white-space:nowrap}
.rapport .two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:0 36px}
.rapport .thin{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;margin:8px 0}.rapport .thin i{grid-column:1/-1;height:5px;border-radius:2px;background:var(--navy)}
.rapport .note{background:var(--tint);border:1px solid var(--accent);border-radius:6px;padding:10px 12px;margin:12px 0;max-width:80ch}
@media print{.rapport h2,.rapport h3{break-after:avoid}.rapport tr,.rapport .thin,.rapport .bar{break-inside:avoid}.rapport i{print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;
const KLEUR='--panel:#fff;--ink:#1a2329;--muted:#46535b;--line:#d3d8d4;--faint:#e4e8e3;--accent:#D9611F;--navy:#0E2F45;--bad:#b3261e;--tint:rgba(229,112,42,.10)';
const LOGO=`<svg width="44" height="44" viewBox="0 0 200 200" aria-hidden="true"><polygon points="100,20 169.3,60 100,100 30.7,60" fill="#E5702A"/><polygon points="30.7,60 100,100 100,180 30.7,140" fill="#0E2F45"/><polygon points="100,100 169.3,60 169.3,140 100,180" fill="#0E2F45" fill-opacity="0.8"/><g stroke="#ffffff" fill="none"><line x1="65.35" y1="40" x2="134.65" y2="80" stroke-width="2.5"/><line x1="134.65" y1="40" x2="65.35" y2="80" stroke-width="2.5"/><line x1="30.7" y1="86.7" x2="100" y2="126.7" stroke-width="4"/><line x1="30.7" y1="113.3" x2="100" y2="153.3" stroke-width="4"/><line x1="100" y1="126.7" x2="169.3" y2="86.7" stroke-width="4"/><line x1="100" y1="153.3" x2="169.3" y2="113.3" stroke-width="4"/><polyline points="30.7,60 100,100 169.3,60" stroke-width="6"/><line x1="100" y1="100" x2="100" y2="180" stroke-width="6"/></g><circle cx="100" cy="60" r="8" fill="#ffffff"/><circle cx="100" cy="60" r="3.5" fill="#0E2F45"/></svg>`;
// los HTML-bestand, ook om af te drukken of als PDF te bewaren
const doc=(res,name,when,versie)=>`<!DOCTYPE html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IFC-rapport ${esc(name)}</title><style>:root{color-scheme:light;${KLEUR}}body{margin:0;background:#fff}main{max-width:980px;margin:auto;padding:20px 16px 48px}.kop{display:flex;align-items:center;gap:12px;border-bottom:3px solid var(--accent);padding-bottom:12px;margin-bottom:20px;font:600 15px/1.3 system-ui,sans-serif;color:var(--navy)}.kop span{font-weight:400;color:var(--muted);display:block;font-size:13px}${CSS}</style></head><body><main><div class="kop">${LOGO}<div>B-IM Menheerse<span>IFC-toets en verkleiner ${esc(versie||'')} · ${esc(when)}</span></div></div><div class="rapport">${report(res,name)}</div></main></body></html>`;
const api={report,doc,css:CSS,mb,nf,esc,tooBig,cancelTxt};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.IfcRapport=api;
})(typeof self!=='undefined'?self:globalThis);
