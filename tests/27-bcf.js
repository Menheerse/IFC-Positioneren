// src/bcf.js: BCF 2.1 volgens de schema's van buildingSMART (volgorde, verplichte velden, tekens) en een camera die het geheel in beeld heeft.
const { make, camera } = require('../src/bcf.js'), assert = require('assert');
const G = '0123456789ABCDEFGHIJKL', cam = camera([0, 0, 0], [10000, 4000, 3000], [1, 0, 0], [0, 0, 1]);
assert.deepStrictEqual(cam.dir.map(v => v + 0), [0, 1, 0], 'vooraanzicht kijkt naar het noorden');
assert(Math.abs(cam.pos[0] - 5) < 1e-9 && Math.abs(cam.pos[2] - 1.5) < 1e-9 && cam.pos[1] < -8, 'camera in meters, midden voor het model');
for (const x of [0, 10]) for (const y of [0, 4]) for (const z of [0, 3]) {   // alle hoeken binnen de openingshoek
  const v = [x - cam.pos[0], y - cam.pos[1], z - cam.pos[2]], d = v[1], a = Math.atan2(Math.hypot(v[0], v[2]), d) * 180 / Math.PI; assert(a < cam.fov / 2, 'hoek buiten beeld: ' + a);
}
const f = make({ author: 'a@b.nl', date: new Date('2026-12-28T12:00:00.123Z'), file: { name: 'model <1>.ifc', date: new Date('2026-12-01T00:00:00Z'), project: G }, topics: [
  { title: 'A & B', type: 'Error', text: 'regel 1\n"x"\u0001', labels: ['IDS'], guids: [G, 'fout'], cam, png: new Uint8Array([1]) },
  { title: 'Zonder elementen', type: 'Warning', text: '', guids: [], cam },
  { title: 'Alleen tekst', text: 't' }] });
assert.strictEqual(f[0].name, 'bcf.version'); assert(f[0].data.includes('VersionId="2.1"'));
assert.deepStrictEqual(f.slice(1).map(x => x.name.split('/')[1]), ['markup.bcf', 'viewpoint.bcfv', 'snapshot.png', 'markup.bcf', 'viewpoint.bcfv', 'markup.bcf']);
const M = f[1].data, V = f[2].data, volgorde = (s, L) => { let p = -1; for (const t of L) { const q = s.indexOf('<' + t, p + 1); assert(q > p, `${t} ontbreekt of staat verkeerd`); p = q; } };
volgorde(M, ['Header', 'File', 'Filename', 'Date', 'Topic ', 'Title', 'Index', 'Labels', 'CreationDate', 'CreationAuthor', 'Description', 'Viewpoints', 'Viewpoint>', 'Snapshot']);
volgorde(V, ['Components', 'Selection', 'Visibility', 'Exceptions', 'PerspectiveCamera', 'CameraViewPoint', 'CameraDirection', 'CameraUpVector', 'FieldOfView']);
assert(M.includes('A &amp; B') && M.includes('model &lt;1&gt;.ifc') && !M.includes('\u0001') && M.includes('2026-12-28T12:00:00Z'));
assert.strictEqual(V.split('IfcGuid=').length - 1, 2, 'ongeldige GlobalId hoort er niet in'); assert(!V.includes('fout'));
assert(f[5].data.includes('DefaultVisibility="true"') && !f[5].data.includes('Selection')); assert(!f[4].data.includes('Snapshot')); assert(!f[6].data.includes('Viewpoints'));
assert.strictEqual(M.match(/Topic Guid="([^"]+)"/)[1], f[1].name.split('/')[0], 'map en Guid gelijk'); assert(V.includes(M.match(/Viewpoints Guid="([^"]+)"/)[1]));
console.log('BCF: ok');
