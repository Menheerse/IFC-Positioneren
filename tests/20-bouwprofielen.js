// Bouwprofielen (profiles.json): elk profiel bouwt tot één zelfstandig bestand met precies de plugins die erbij horen.
const { build, profiles, manifest } = require('../scripts/bouw');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };

const P = profiles();
assert(P.werkbank && P.werkbank.uit === 'index.html' && P.werkbank.test === 'test.html', 'werkbank bouwt naar index.html en test.html (zoals voorheen)');
for (const [name, prof] of Object.entries(P)) {
  const { html, test } = build(name, prof);
  assert(!/\/\*__[A-Z]+__\*\/|<!--__[A-Z]+__-->/.test(html), `${name}: geen markeringen meer over`);
  if (prof.pagina.startsWith('apps/')) { assert(!html.includes('window.IfcPos = {'), `${name}: eigen app, zonder plugin-register`); continue; }
  assert(html.includes('window.IfcZip') || html.includes('root.IfcZip'), `${name}: zip ingebouwd`);
  assert(html.includes('window.IfcPos = {'), `${name}: plugin-register aanwezig`);
  const n = (html.match(/IfcPos\.plugin\(/g) || []).length;
  assert(n === prof.plugins.length, `${name}: ${prof.plugins.length} plugin(s) meegebouwd (${n})`);
  for (const id of prof.plugins) {
    const m = manifest(id);
    for (const a of Object.keys(m.assets || {})) assert(html.includes(`id="plug-${id}-${a}"`), `${name}: bestand ${a} van plugin ${id} aanwezig`);
    assert(html.includes(`IfcPos.meta["${id}"] = `) && html.includes(`"versie":"${m.versie}"`), `${name}: naam en versie van plugin ${id}`);
  }
  if (prof.pagina === 'src/page.html') assert(html.includes('/* IFC-kern: STEP-bestand indexeren') && !html.includes("module.exports = IFC;"), `${name}: kern ingebouwd`);
  else assert(!html.includes('/* IFC-kern: STEP-bestand indexeren'), `${name}: zonder kern (licht)`);
  if (prof.test) assert(test && test.includes('<title>TEST · ') && test.includes('>TEST</span>'), `${name}: testversie met TEST-label`);
}
const kern = build('kern').html;
assert(!kern.includes('plug-ifc2x3-engine') && !kern.includes('IfcConverter'), 'kern: zonder plugins zit de omzetter er niet in');
assert(build('werkbank').html.length - kern.length > 500000, 'werkbank: omzetter en schemadata meegebouwd (> 500 kB extra)');
