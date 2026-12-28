// Haalt src/core.js en src/page.html terug uit een gebouwde index.html (bijvoorbeeld de gepubliceerde app).
// src/zip.js, src/bcf.js en de plugins (plugins/<id>/) worden niet teruggeschreven: die staan los in de repo.
// Gebruik: node scripts/split-from-artifact.js pad/naar/index.html
const fs = require('fs');
const path = require('path');

const file = process.argv[2];
if (!file) { console.error('Gebruik: node scripts/split-from-artifact.js index.html'); process.exit(1); }
const html = fs.readFileSync(file, 'utf8');
const START = '/* IFC-kern: STEP-bestand indexeren';
const s = html.indexOf(START);
if (s < 0 || html.indexOf(START, s + 1) >= 0) { console.error('IFC-kern niet (of meer dan één keer) gevonden.'); process.exit(1); }
const END = '\n})();\n';
const e = html.indexOf(END, s);
if (e < 0) { console.error('Einde van de IFC-kern niet gevonden.'); process.exit(1); }
const coreEnd = e + END.length;
// bij het bouwen is de export-regel van core.js weggehaald; de lege regel die overblijft hoort bij de kern
const rest = html[coreEnd] === '\n' ? coreEnd + 1 : coreEnd;
const core = html.slice(s, coreEnd) + "if (typeof module !== 'undefined') module.exports = IFC;\n";
let page = html.slice(0, s) + '/*__CORE__*/' + html.slice(rest);
// zip (src/zip.js) en de plugins (plugins/<id>/) staan in hun eigen bestanden: terug naar de markeringen
const ZS = '/* Zip met meerdere bestanden', ZE = "})(typeof self !== 'undefined' ? self : globalThis);\n";
const zs = page.indexOf(ZS), ze = zs < 0 ? -1 : page.indexOf(ZE, zs);
if (zs < 0 || ze < 0) { console.error('Zip-code (src/zip.js) niet gevonden.'); process.exit(1); }
page = page.slice(0, zs) + '/*__ZIP__*/' + page.slice(ze + ZE.length);
// BCF (src/bcf.js) ook
const BS = '/* BCF 2.1 (BIM Collaboration Format) maken', bs = page.indexOf(BS), be = bs < 0 ? -1 : page.indexOf(ZE, bs);
if (bs >= 0 && be > 0) page = page.slice(0, bs) + '/*__FILE:src/bcf.js__*/' + page.slice(be + ZE.length);
const PB = '<!--plugins:begin-->', PE = '<!--plugins:end-->', pb = page.indexOf(PB), pe = page.indexOf(PE);
if (pb < 0 || pe < pb) { console.error('Pluginblok niet gevonden.'); process.exit(1); }
page = page.slice(0, pb) + '<!--__PLUGINS__-->' + page.slice(pe + PE.length);
// een testversie (TEST-label) hoort niet in src/page.html
page = page.replace('<title>TEST · ', '<title>').replace(/<span class="ver" style="[^"]*" title="Testversie: nog niet live gezet">TEST<\/span>/, '');
const root = path.join(__dirname, '..');
fs.mkdirSync(path.join(root, 'src'), { recursive: true });
fs.writeFileSync(path.join(root, 'src', 'core.js'), core);
fs.writeFileSync(path.join(root, 'src', 'page.html'), page);
console.log(`src/core.js (${(core.length / 1024).toFixed(0)} kB) en src/page.html (${(page.length / 1024).toFixed(0)} kB) geschreven.`);
