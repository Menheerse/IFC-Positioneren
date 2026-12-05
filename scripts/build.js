// Bouwt dist/index.html: src/page.html met src/core.js erin geplakt (één bestand, geen afhankelijkheden).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'src', 'page.html'), 'utf8');
const core = fs.readFileSync(path.join(root, 'src', 'core.js'), 'utf8')
  .replace("if (typeof module !== 'undefined') module.exports = IFC;", '');

const MARK = '/*__CORE__*/';
if (page.split(MARK).length !== 2) {
  console.error(`src/page.html moet precies één keer ${MARK} bevatten.`);
  process.exit(1);
}

// IFC4 -> IFC2x3 converter (uit de app 'IFC4 naar IFC2x3') en de schemadata, als tekst in de pagina; pas bij gebruik ingelezen
const conv = fs.readFileSync(path.join(root, 'src', 'convert.js'), 'utf8');
const schemas = fs.readFileSync(path.join(root, 'src', 'ifc-schemas.json'), 'utf8');
// standaard Solibri-classificaties en uittrekstaten (ITO's) van B-IM
const solStd = fs.readFileSync(path.join(root, 'src', 'solibri-std.json'), 'utf8');
for (const mk of ['/*__CONV__*/', '/*__SCHEMAS__*/', '/*__SOLSTD__*/']) if (page.split(mk).length !== 2) { console.error(`src/page.html moet precies één keer ${mk} bevatten.`); process.exit(1); }
const out = page.replace(MARK, () => core).replace('/*__CONV__*/', () => conv).replace('/*__SCHEMAS__*/', () => schemas).replace('/*__SOLSTD__*/', () => solStd.replace(/<\//g, '<\\/'));
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'index.html'), out);
console.log(`dist/index.html gebouwd (${(out.length / 1024).toFixed(0)} kB)`);

// testversie: dezelfde app met een duidelijk TEST-label, voor de aparte test-artifact. Eerst daar testen, dan pas live.
const test = out
  .replace('<title>IFC Positioneren</title>', '<title>TEST · IFC Positioneren</title>')
  .replace('<span class="ver" ', '<span class="ver" style="background:#e8601c;color:#fff;border-color:#e8601c;margin-right:6px" title="Testversie: nog niet live gezet">TEST</span><span class="ver" ');
if (test === out) { console.error('Testlabel kon niet worden geplaatst.'); process.exit(1); }
fs.writeFileSync(path.join(root, 'dist', 'test.html'), test);
console.log('dist/test.html gebouwd (testversie)');
