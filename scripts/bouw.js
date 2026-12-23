// Bouwt één profiel uit profiles.json tot één zelfstandig HTML-bestand (zonder afhankelijkheden).
// Gebruikt door scripts/build.js en door de tests.
//
// Markeringen in een pagina:
//   /*__CORE__*/        de IFC-kern (src/core.js); alleen in pagina's die de kern gebruiken
//   /*__ZIP__*/         src/zip.js (zip met meerdere bestanden)
//   <!--__PLUGINS__-->  per plugin uit het profiel: zijn bestanden (assets) en plugin.js
//   /*__FILE:pad__*/    de inhoud van dat bestand (pad vanaf de root van de repo), bijv. in apps/kopersopties/app.html
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const MARKS = ['/*__CORE__*/', '/*__ZIP__*/', '<!--__PLUGINS__-->'];
const PB = '<!--plugins:begin-->', PE = '<!--plugins:end-->';

function profiles() { return JSON.parse(read('profiles.json')); }
function manifest(id) {
  const m = JSON.parse(read(`plugins/${id}/plugin.json`));
  if (m.id !== id) throw new Error(`plugins/${id}/plugin.json: id is ${m.id}, verwacht ${id}`);
  return m;
}

// HTML voor de plugins van een profiel: eerst de bestanden als tekst (pas gebruikt als de plugin ze nodig heeft), dan de code
function pluginBlock(ids) {
  let out = PB + '\n';
  for (const id of ids) {
    const m = manifest(id);
    for (const v of m.vereist || []) if (ids.indexOf(v) < 0 || ids.indexOf(v) > ids.indexOf(id)) throw new Error(`plugin ${id} heeft plugin ${v} nodig; zet die er in profiles.json vóór`);
    for (const [name, a] of Object.entries(m.assets || {})) {
      let txt = read(`plugins/${id}/${a.file}`);
      if (a.type === 'application/json') txt = JSON.stringify(JSON.parse(txt)).replace(/<\//g, '<\\/');
      else if (/<\/script/i.test(txt)) throw new Error(`plugins/${id}/${a.file} bevat </script en kan niet in de pagina`);
      out += `<script type="${a.type}" id="plug-${id}-${name}">${txt}</script>\n`;
    }
    const code = read(`plugins/${id}/${m.main || 'plugin.js'}`);
    if (/<\/script/i.test(code)) throw new Error(`plugins/${id}/plugin.js bevat </script`);
    const meta = { id: m.id, naam: m.naam, versie: m.versie, beschrijving: m.beschrijving };
    out += `<script>\nIfcPos.meta[${JSON.stringify(id)}] = ${JSON.stringify(meta)};\n${code}</script>\n`;
  }
  return out + PE;
}

// geeft { html, test } (test = dezelfde pagina met een TEST-label, of null)
function build(name, prof) {
  prof = prof || profiles()[name];
  if (!prof) throw new Error(`Onbekend profiel: ${name}`);
  const page = read(prof.pagina);
  for (const mk of MARKS) if (page.split(mk).length > 2) throw new Error(`${prof.pagina} bevat ${mk} meer dan één keer`);
  if ((prof.plugins || []).length && !page.includes('<!--__PLUGINS__-->')) throw new Error(`${prof.pagina} mist <!--__PLUGINS__--> maar het profiel heeft plugins`);
  let html = page;
  if (html.includes('/*__CORE__*/')) {
    const core = read('src/core.js').replace("if (typeof module !== 'undefined') module.exports = IFC;", '');
    html = html.replace('/*__CORE__*/', () => core);
  }
  html = html.replace('/*__ZIP__*/', () => read('src/zip.js')).replace('<!--__PLUGINS__-->', () => pluginBlock(prof.plugins || []));
  html = html.replace(/\/\*__FILE:([A-Za-z0-9_./-]+)__\*\//g, (_, f) => {
    if (f.includes('..')) throw new Error(`${prof.pagina}: ongeldig pad ${f}`);
    const txt = read(f); if (/<\/script/i.test(txt)) throw new Error(`${f} bevat </script en kan niet in de pagina`);
    return txt;
  });
  let test = null;
  if (prof.test) {
    test = html.replace(/<title>([^<]*)<\/title>/, '<title>TEST · $1</title>')
      .replace('<span class="ver" ', '<span class="ver" style="background:#e8601c;color:#fff;border-color:#e8601c;margin-right:6px" title="Testversie: nog niet live gezet">TEST</span><span class="ver" ');
    if (test === html || !test.includes('>TEST</span>')) throw new Error(`Testlabel kon niet worden geplaatst in ${prof.uit}`);
  }
  return { html, test };
}

module.exports = { build, profiles, manifest, pluginBlock, PB, PE };
