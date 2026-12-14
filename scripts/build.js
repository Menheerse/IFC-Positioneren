// Bouwt elk profiel uit profiles.json naar dist/: per profiel één zelfstandig HTML-bestand, plus een testversie met TEST-label.
//   werkbank          -> dist/index.html en dist/test.html (IFC Positioneren met plugins)
//   ifc4-naar-ifc2x3  -> dist/ifc4-naar-ifc2x3.html (+ -test) (losse omzetter)
//   kopersopties      -> dist-intern/kopersopties.html (+ -test): "pages": false, dus niet op GitHub Pages;
//                        in GitHub Actions te downloaden als bestand (artifact "intern")
// Profielen met "alleenTest": true worden alleen in de tests gebouwd.
// Eén profiel bouwen: node scripts/build.js werkbank
const fs = require('fs');
const path = require('path');
const { build, profiles } = require('./bouw');

const root = path.join(__dirname, '..');
const all = profiles(), want = process.argv.slice(2);
for (const [name, prof] of Object.entries(all)) {
  if (want.length ? !want.includes(name) : prof.alleenTest) continue;
  try {
    const { html, test } = build(name, prof);
    const map = prof.pages === false ? 'dist-intern' : 'dist', dist = path.join(root, map);
    fs.mkdirSync(dist, { recursive: true });
    fs.writeFileSync(path.join(dist, prof.uit), html);
    console.log(`${map}/${prof.uit} gebouwd (${(html.length / 1024).toFixed(0)} kB, profiel ${name}${prof.plugins.length ? ', plugins: ' + prof.plugins.join(', ') : ', zonder plugins'})`);
    if (test) { fs.writeFileSync(path.join(dist, prof.test), test); console.log(`${map}/${prof.test} gebouwd (testversie)`); }
  } catch (e) { console.error(`Profiel ${name}: ${e.message}`); process.exit(1); }
}
