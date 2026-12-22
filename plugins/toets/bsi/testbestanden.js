// Vergelijkt onze uitvoering van de buildingSMART-regels met de officiële testbestanden (pass-… en fail-…).
// Gebruik: node plugins/toets/bsi/testbestanden.js <map met een kloon van github.com/buildingSMART/ifc-gherkin-rules> [code]
const fs = require('fs'), path = require('path'), { toets, REGELS } = require('./laad.js');
const map = process.argv[2], alleen = process.argv[3];
const files = []; (function loop(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) loop(p); else if (/\.ifc$/i.test(f.name)) files.push(p); } })(path.join(map, 'test/files'));
let goed = 0; const mis = [], per = {};
for (const f of files.sort()) {
  const m = /^(pass|fail)-([a-z]{3}\d{3})/i.exec(path.basename(f)); if (!m) continue; const code = m[2].toUpperCase(); if (!REGELS.some(r => r[0] === code) || (alleen && alleen !== code)) continue;
  let r, e = ''; try { r = toets(new Uint8Array(fs.readFileSync(f))).regels.find(x => x.code === code); } catch (x) { e = String(x.message || x); }
  const vond = e ? 'fout: ' + e : r.count ? 'fail' : 'pass', ok = vond === m[1].toLowerCase(); per[code] = per[code] || [0, 0]; per[code][ok ? 0 : 1]++;
  if (ok) goed++; else mis.push(`${path.basename(f)}: verwacht ${m[1]}, gevonden ${vond}${r && r.ex.length ? ' ' + r.ex.slice(0, 2).join(' | ') : ''}${r && r.nvt ? ' (nvt)' : ''}`);
}
console.log(Object.entries(per).map(([k, v]) => `${k} ${v[0]}/${v[0] + v[1]}`).join('  ')); mis.forEach(x => console.log('AFWIJKING', x));
console.log(`${goed} van ${goed + mis.length} officiële testbestanden met dezelfde uitkomst, ${Object.keys(per).length} regels`); process.exitCode = mis.length ? 1 : 0;
