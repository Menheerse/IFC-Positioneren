// Draait alle tests in tests/ en stopt met een fout als er één mislukt.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'tests');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort();
let failed = 0;

for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(dir, f)], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  const ok = (out.match(/^ok /gm) || []).length;
  const bad = r.status !== 0 || /^FAIL/m.test(out);
  console.log(`${bad ? 'FOUT' : 'goed'}  ${f}  (${ok} controles)`);
  if (bad) { failed++; console.log(out.split('\n').filter(l => /FAIL|Error/.test(l)).map(l => '      ' + l).join('\n')); }
}

if (failed) { console.error(`\n${failed} van ${files.length} testbestanden mislukt.`); process.exit(1); }
console.log(`\nAlle ${files.length} testbestanden geslaagd.`);
