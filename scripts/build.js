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

const out = page.replace(MARK, () => core);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'index.html'), out);
console.log(`dist/index.html gebouwd (${(out.length / 1024).toFixed(0)} kB)`);
