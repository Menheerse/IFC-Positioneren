// Haalt src/core.js en src/page.html terug uit een gebouwde index.html (bijvoorbeeld de gepubliceerde app).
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
const page = html.slice(0, s) + '/*__CORE__*/' + html.slice(rest);
const root = path.join(__dirname, '..');
fs.mkdirSync(path.join(root, 'src'), { recursive: true });
fs.writeFileSync(path.join(root, 'src', 'core.js'), core);
fs.writeFileSync(path.join(root, 'src', 'page.html'), page);
console.log(`src/core.js (${(core.length / 1024).toFixed(0)} kB) en src/page.html (${(page.length / 1024).toFixed(0)} kB) geschreven.`);
