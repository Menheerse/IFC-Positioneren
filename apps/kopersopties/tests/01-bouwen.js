// Kopersopties: het profiel bouwt tot één zelfstandig bestand, met alleen het lettertype van buiten, met één versienummer.
const { build, profiles } = require('../../../scripts/bouw');
const app = require('../app.json');
const { assert } = require('./_hulp');

const prof = profiles().kopersopties;
assert(prof && prof.uit === 'kopersopties.html' && prof.test === 'kopersopties-test.html', 'profiel kopersopties bouwt naar kopersopties.html en een testversie');
const { html, test } = build('kopersopties');
assert(!/__FILE:|\/\*__[A-Z]+__\*\//.test(html), 'geen markeringen meer over');
const ext = html.replace(/<link [^>]*href="https:\/\/fonts\.(googleapis|gstatic)\.com[^>]*>/g, '');
assert(!/<link[^>]+href="https?:|<script[^>]+src=|fonts\.googleapis|@import\s+url\(\s*['"]?https?:/i.test(ext), 'geen externe bestanden, behalve het lettertype van Google Fonts');
assert(/<link href="https:\/\/fonts\.googleapis\.com[^>]*media="print" onload=/.test(html), 'lettertype laadt op de achtergrond');
assert((html.match(/IFC-lezer \(STEP, IFC2x3\/IFC4\) voor de kopersoptietool/g) || []).length === 2, 'IFC-lezer twee keer ingebouwd (worker-tekst en hoofdthread), uit één bron');
assert((html.match(/\/\* IFC-kern: STEP-bestand indexeren/g) || []).length === 2 && html.indexOf('/* IFC-kern: STEP-bestand indexeren') < html.indexOf('IFC-lezer (STEP, IFC2x3/IFC4) voor de kopersoptietool'), 'kern (src/core.js) staat vóór de IFC-lezer, in de worker en in de hoofdthread');
assert(/<script type="module" id="pdfw">/.test(html) && html.includes('github.com/Hopding/pdf-lib'), 'pdf.js en pdf-lib ingebouwd');
assert(html.includes('/* Kopersopties elektra — hoofdapplicatie */'), 'app ingebouwd');
assert(html.includes('/* Zip met meerdere bestanden') && html.indexOf('/* Zip met meerdere bestanden') < html.indexOf('/* Kopersopties elektra — hoofdapplicatie */'), 'gedeelde zip (src/zip.js) ingebouwd vóór de app');
const v = app.versie, esc = v.replace(/\./g, '\\.');
assert(new RegExp(`title="Versie ${esc},`).test(html) && html.includes(`>v${v}</span></h1>`) && html.includes(`font-weight:400">v${v}</span></h3>`) && html.includes(`Wat is er nieuw · v${v}<`) && html.includes(`<li><b>v${v}</b>`), `versie ${v} uit app.json staat overal in de pagina (kop, help, wat is er nieuw)`);
assert(test.includes('<title>TEST · Kopersopties elektra</title>') && test.includes('>TEST</span>'), 'testversie met TEST-label');

// scripts moeten geldig JavaScript zijn (een fout in app.js geeft anders pas in de browser een lege app)
const vm = require('vm'), fs = require('fs'), path = require('path');
for (const f of ['app.js', 'ifc-lezer.js']) {
  let ok = true; try { new vm.Script(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), { filename: f }); } catch (e) { ok = false; console.error(e.message); }
  assert(ok, `${f} is geldig JavaScript`);
}
