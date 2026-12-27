// Kopersopties: elk symbool heeft een tekening (NEN 5152-stijl) in de pagina en een object in de ingebouwde merkloze bibliotheek,
// en de bibliotheek wordt in de gebouwde pagina meegeleverd.
const fs = require('fs'), path = require('path');
const { assert } = require('./_hulp');
const dir = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(dir, 'app.js'), 'utf8'), html = fs.readFileSync(path.join(dir, 'app.html'), 'utf8');
const lib = fs.readFileSync(path.join(dir, 'bibliotheek', 'elektra_bibliotheek.ifc'), 'utf8');
const keys = JSON.parse(js.match(/const SYMDATA = (\{.*?\});\n/s)[1]).keys;
const zonderSvg = keys.filter((k) => !html.includes(`<g id="s-${k}"`));
assert(!zonderSvg.length, `alle ${keys.length} symbolen hebben een tekening${zonderSvg.length ? ' (mist: ' + zonderSvg.join(', ') + ')' : ''}`);
const tags = new Set([...lib.matchAll(/,'([a-z0-9-]+)'\);\s*$/gm)].map((m) => m[1]).concat([...lib.matchAll(/'([a-z0-9-]+)'\)/g)].map((m) => m[1])));
const zonderObj = (keys.filter((k) => !tags.has(k))).filter((k) => !/^ap3?$/.test(k)); // ap en ap3 gebruiken het object van de loze leiding
assert(!zonderObj.length, `alle symbolen hebben een object in de ingebouwde bibliotheek${zonderObj.length ? ' (mist: ' + zonderObj.join(', ') + ')' : ''}`);
for (const k of ['wcd-2-duo', 'sch-1x2', 'lp-verhuisfitting', 'data-ll', 'ibd-brandwerend', 'aardlek', 'ev-lader', 'pv-paneel', 'pv-omvormer', 'raam-5']) assert(keys.includes(k), `symbool ${k} bestaat`);
assert(/id="libstd">\/\*__FILE:apps\/kopersopties\/bibliotheek\/elektra_bibliotheek\.ifc__\*\//.test(html), 'ingebouwde bibliotheek wordt in de pagina meegebouwd');
assert(/\/\^ifc\.\?component\//.test(js), 'optielijst: kolom IFC-component wordt gelezen');

// afdekraam als hoofdoptie
assert(/role = 'raam'/.test(js) && /function raamSync\(/.test(js) && /function raamForm\(/.test(js), 'afdekraam: rol, vakken en formulier aanwezig');
assert(/o\.kind === 'raamitem' \|\| o\.kind === 'wall'/.test(js), 'bestaand punt in een afdekraam telt niet als losse verplaatsing');
assert(/function groupSuggest\(/.test(js) && /\['groep', 'Samengestelde hoofdoptie/.test(js), 'samengestelde hoofdoptie: voorstellen en soort bij Nieuwe optie');
