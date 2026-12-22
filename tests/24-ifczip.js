// src/zip.js: IFC's lezen uit .ifczip en .zip (IFC's laden, Project openen, Omzetten en Kopersopties).
const { zipMany, ifcFiles, zipList } = require('../src/zip.js'), IFC = require('../src/core.js'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const assert = (c, msg) => { if (!c) { console.error('FAIL', msg); process.exitCode = 1; } else console.log('ok  ', msg); };
const raw = async f => Buffer.from(await f.arrayBuffer()), F = (b, n) => new File([b], n, { lastModified: 1e12 });
(async () => {
  const a = Buffer.from(IFC.demo('klant')), b = Buffer.from(IFC.demo('trap'));
  const zip = await zipMany([{ name: 'klant.ifc', data: new Uint8Array(a) }, { name: 'map/Trap é.IFC', data: new Uint8Array(b) }, { name: 'rapport_uitsnede.html', data: '<p>x</p>' }, { name: '__MACOSX/._klant.ifc', data: 'x' }]);
  let r = await ifcFiles([F(b, 'los.ifc'), F(await zip.arrayBuffer(), 'alles.ifczip')]);
  assert(!r.errs.length && r.files.map(f => f.name).join('|') === 'los.ifc|klant.ifc|Trap é.IFC', 'gewone IFC blijft staan, zip levert zijn IFC\'s op volgorde (' + r.files.map(f => f.name) + ')');
  assert(Buffer.compare(await raw(r.files[1]), a) === 0 && Buffer.compare(await raw(r.files[2]), b) === 0, 'inhoud is byte voor byte gelijk');
  assert(Math.abs(r.files[1].lastModified - Date.now()) < 120000, 'datum komt uit de zip');
  assert(IFC.load(new Uint8Array(await raw(r.files[1])), 'k').schema === IFC.load(new Uint8Array(a), 'k').schema, 'uitgepakt model is te laden');
  r = await ifcFiles([F(await zip.arrayBuffer(), 'project.zip')], { want: n => /trap/i.test(n) });
  assert(r.files.length === 1 && r.files[0].name === 'Trap é.IFC', 'alleen gevraagde IFC wordt uitgepakt');
  r = await ifcFiles([F(await zip.arrayBuffer(), 'groot.zip')], { max: a.length });
  assert(r.files.length === 1 && r.errs.length === 1 && /past niet meer/.test(r.errs[0]), 'grens op de uitgepakte grootte');
  r = await ifcFiles([F(await (await zipMany([{ name: 'A/m.ifc', data: new Uint8Array(a) }, { name: 'B/m.ifc', data: new Uint8Array(b) }])).arrayBuffer(), 'x.zip')]);
  assert(r.files.map(f => f.name).join('|') === 'A_m.ifc|B_m.ifc', 'zelfde naam in twee mappen blijft uit elkaar');
  const err = async (data, re, what) => { const q = await ifcFiles([F(data, 'fout.zip'), F(a, 'goed.ifc')]); assert(q.errs.length === 1 && re.test(q.errs[0]) && q.files.length === 1 && q.files[0].name === 'goed.ifc', what + ' (' + q.errs[0] + ')'); };
  await err(await (await zipMany([{ name: 'm.ifcxml', data: '<x/>' }])).arrayBuffer(), /ifcXML/, 'ifcXML: duidelijke melding, de rest gaat door');
  await err(await (await zipMany([{ name: 'a.txt', data: 'x' }])).arrayBuffer(), /geen IFC/, 'zip zonder IFC');
  const buf = Buffer.from(await zip.arrayBuffer());
  await err(buf.subarray(0, buf.length - 40), /beschadigd/, 'afgebroken zip');
  const kap = Buffer.from(buf); kap.fill(255, 200, 900);
  { const q = await ifcFiles([F(kap, 'kapot.zip')]); assert(q.errs.length === 1 && /beschadigd/.test(q.errs[0]), 'beschadigde inhoud (' + q.errs[0] + ')'); }
  assert(await zipList(F(a, 'x.zip')) === null, 'IFC met een verkeerde extensie wordt niet als zip gezien');
  // zip van een ander programma, met zip64-velden en een lange opmerking
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ifczip-')), out = path.join(dir, 'p.zip'); fs.writeFileSync(path.join(dir, 'k.ifc'), a);
  const py = spawnSync('python3', ['-c', `
import zipfile,sys
z=zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED); d=open(sys.argv[1],'rb').read()
with z.open('k.ifc','w',force_zip64=True) as f: f.write(d)
z.writestr('opgeslagen.ifc',d,compress_type=zipfile.ZIP_STORED); z.comment=b'c'*60000; z.close()`, path.join(dir, 'k.ifc'), out]);
  if (py.status === 0) { const q = await ifcFiles([F(fs.readFileSync(out), 'p.ifczip')]); assert(q.files.length === 2 && Buffer.compare(await raw(q.files[0]), a) === 0 && Buffer.compare(await raw(q.files[1]), a) === 0, 'zip van een ander programma, gecomprimeerd en niet gecomprimeerd'); }
  fs.rmSync(dir, { recursive: true });
})().catch(e => { console.error('FAIL', e); process.exitCode = 1; });
