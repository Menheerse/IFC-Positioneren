// Zet een gebouwde of gedownloade Kopersopties-app (één HTML-bestand, bijv. de artifact "Kopersopties elektra")
// om naar de bronbestanden in apps/kopersopties/. Daarna bouwt `npm run build` hem terug als dist/kopersopties.html.
// Gebruik: node scripts/split-kopersopties.js pad/naar/kopersopties.html
// Wat er gebeurt:
//   - de IFC-lezer (staat twee keer in de pagina: als worker-tekst en als gewone script) -> ifc-lezer.js
//   - pdf.js (worker en hoofdbestand) en pdf-lib -> vendor/  (externe bibliotheken, ongewijzigd)
//   - de app zelf -> app.js
//   - de rest -> app.html, met /*__FILE:pad__*/ op de plek van elk bestand
//   - het versienummer uit de pagina -> app.json
//   - Google Fonts -> systeemlettertypen (de repo laadt niets van internet)
const fs = require('fs');
const path = require('path');

const src = process.argv[2];
if (!src) { console.error('Gebruik: node scripts/split-kopersopties.js <kopersopties.html>'); process.exit(1); }
const root = path.join(__dirname, '..'), dir = 'apps/kopersopties';
let html = fs.readFileSync(src, 'utf8');

// testversie terug naar normaal (zoals scripts/bouw.js die maakt)
html = html.replace('<title>TEST · ', '<title>').replace(/<span class="ver" style="[^"]*" title="Testversie: nog niet live gezet">TEST<\/span>/, '');

// gedeelde bestanden uit de repo (kern, zip) terug naar hun markering; ze worden niet teruggeschreven
for (const f of ['src/core.js', 'src/zip.js']) {
  const txt = fs.readFileSync(path.join(root, f), 'utf8');
  if (html.includes(txt)) html = html.split(txt).join(`/*__FILE:${f}__*/`);
  else if (html.includes(txt.slice(0, 60))) console.warn(`Let op: ${f} in de pagina wijkt af van de repo; blijft als tekst in app.html staan.`);
}
const blocks = [];
for (const m of html.matchAll(/<script([^>]*)>/g)) {
  const s = m.index + m[0].length, e = html.indexOf('</script>', s);
  blocks.push({ attrs: m[1], s, e, body: html.slice(s, e) });
}
const pick = (test, what) => { const b = blocks.filter(test); if (b.length < 1) { console.error(`Niet gevonden: ${what}`); process.exit(1); } return b; };
// de IFC-lezer staat in de worker-tekst na de kern; alleen het lezer-deel wordt een bestand
for (const b of blocks) { const k = b.body.indexOf('/* IFC-lezer (STEP, IFC2x3/IFC4) voor de kopersoptietool'); if (k > 0) { b.s += k; b.body = b.body.slice(k); } }
const lezer = pick(b => b.body.startsWith('/* IFC-lezer (STEP, IFC2x3/IFC4) voor de kopersoptietool'), 'IFC-lezer');
if (lezer.some(b => b.body !== lezer[0].body)) { console.error('De twee kopieën van de IFC-lezer verschillen; eerst gelijk maken.'); process.exit(1); }
const files = [
  ...lezer.map(b => [b, 'ifc-lezer.js']),
  [pick(b => /id="pdfw"/.test(b.attrs), 'pdf.js-worker')[0], 'vendor/pdf.worker.min.mjs'],
  [pick(b => /type="module"/.test(b.attrs) && !/id="pdfw"/.test(b.attrs), 'pdf.js')[0], 'vendor/pdf.min.mjs'],
  [pick(b => b.body.includes('github.com/Hopding/pdf-lib'), 'pdf-lib')[0], 'vendor/pdf-lib.min.js'],
  [pick(b => b.body.startsWith('/* Kopersopties elektra — hoofdapplicatie */'), 'app')[0], 'app.js'],
];
files.sort((a, b) => b[0].s - a[0].s);   // van achter naar voren vervangen, dan blijven de posities kloppen
fs.mkdirSync(path.join(root, dir, 'vendor'), { recursive: true });
for (const [b, f] of files) {
  const rel = `${dir}/${f}`;
  fs.writeFileSync(path.join(root, rel), b.body);
  html = html.slice(0, b.s) + `/*__FILE:${rel}__*/` + html.slice(b.e);
}
// regel van de repo: geen netwerkverkeer, dus systeemlettertypen in plaats van Google Fonts (zoals IFC Positioneren)
const gf = /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\n<link href="https:\/\/fonts\.googleapis\.com\/css2[^"]*" rel="stylesheet">\n/;
let fonts = false;
if (gf.test(html)) {
  fonts = true;
  html = html.replace(gf, '')
    .replace('Huisstijl B-IM: navy en oranje, IBM Plex Sans / Condensed / Mono.', 'Huisstijl B-IM: navy en oranje. Systeemlettertypen (geen Google Fonts, geen netwerkverkeer), zoals IFC Positioneren.')
    .replace(/--font-display: "IBM Plex Sans Condensed"[^;]*; --font-body: "IBM Plex Sans"[^;]*; --font-mono: "IBM Plex Mono"[^;]*;/,
      '--font-display: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; --font-body: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; --font-mono: ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace;')
    .split('font-family: "IBM Plex Mono", monospace;').join('font-family: var(--font-mono);');
}
fs.writeFileSync(path.join(root, dir, 'app.html'), html);

const v = /class="ver" title="Versie ([0-9.]+)/.exec(html);
const meta = path.join(root, dir, 'app.json');
const app = fs.existsSync(meta) ? JSON.parse(fs.readFileSync(meta, 'utf8')) : { id: 'kopersopties', naam: 'Kopersopties elektra' };
if (v) app.versie = v[1];
fs.writeFileSync(meta, JSON.stringify(app, null, 2) + '\n');
console.log(`${dir}/ bijgewerkt: app.html, app.js, ifc-lezer.js, vendor/ (3 bibliotheken), app.json (versie ${app.versie || '?'})`);
if (fonts) console.log('Google Fonts vervangen door systeemlettertypen. Verhoog het versienummer (patch) in app.html en app.json en noem het bij Wat is er nieuw.');
