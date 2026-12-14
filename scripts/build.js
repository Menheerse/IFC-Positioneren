// Bouwt elk profiel uit profiles.json naar dist/: per profiel één zelfstandig HTML-bestand, plus een testversie met TEST-label.
//   werkbank          -> dist/index.html en dist/test.html (IFC Positioneren met plugins)
//   ifc4-naar-ifc2x3  -> dist/ifc4-naar-ifc2x3.html (+ -test) (losse omzetter)
// Profielen met "alleenTest": true worden alleen in de tests gebouwd.
// Eén profiel bouwen: node scripts/build.js werkbank
const fs = require('fs');
const path = require('path');
const { build, profiles } = require('./bouw');

const dist = path.join(__dirname, '..', 'dist');
const all = profiles(), want = process.argv.slice(2);
fs.mkdirSync(dist, { recursive: true });
for (const [name, prof] of Object.entries(all)) {
  if (want.length ? !want.includes(name) : prof.alleenTest) continue;
  try {
    const { html, test } = build(name, prof);
    fs.writeFileSync(path.join(dist, prof.uit), html);
    console.log(`dist/${prof.uit} gebouwd (${(html.length / 1024).toFixed(0)} kB, profiel ${name}${prof.plugins.length ? ', plugins: ' + prof.plugins.join(', ') : ', zonder plugins'})`);
    if (test) { fs.writeFileSync(path.join(dist, prof.test), test); console.log(`dist/${prof.test} gebouwd (testversie)`); }
  } catch (e) { console.error(`Profiel ${name}: ${e.message}`); process.exit(1); }
}
