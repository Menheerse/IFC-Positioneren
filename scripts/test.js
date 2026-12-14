// Draait alle tests in tests/ en daarna die van elke plugin (plugins/<id>/tests/) en app (apps/<id>/tests/), en stopt met een fout als er één mislukt.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const js = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js') && !f.startsWith('_')).sort().map(f => path.join(dir, f)) : [];
const sub = d => { const p = path.join(root, d); return fs.existsSync(p) ? fs.readdirSync(p).sort().flatMap(id => js(path.join(p, id, 'tests'))) : []; };
const files = [...js(path.join(root, 'tests')), ...sub('plugins'), ...sub('apps')];
let failed = 0;

for (const f of files) {
  const r = spawnSync(process.execPath, [f], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  const ok = (out.match(/^ok /gm) || []).length;
  const bad = r.status !== 0 || /^FAIL/m.test(out);
  console.log(`${bad ? 'FOUT' : 'goed'}  ${path.relative(root, f)}  (${ok} controles)`);
  if (bad) { failed++; console.log(out.split('\n').filter(l => /FAIL|Error/.test(l)).map(l => '      ' + l).join('\n')); }
}

if (failed) { console.error(`\n${failed} van ${files.length} testbestanden mislukt.`); process.exit(1); }
console.log(`\nAlle ${files.length} testbestanden geslaagd.`);
