/* BCF 2.1 (BIM Collaboration Format) maken: één map per melding met markup.bcf, viewpoint.bcfv en snapshot.png. Geeft de bestanden voor de zip.
   Volgorde van de elementen volgens de schema's van buildingSMART (release_2_1); controle in tests/27-bcf.js. */
(function (root) {
  'use strict';
  const X = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n', NS = 'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema"';
  const IFCGUID = /^[0-3][0-9A-Za-z_$]{21}$/;
  function uuid() {
    if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID();
    const b = new Uint8Array(16); if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.random() * 256;
    b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = [...b].map(v => v.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  const num = v => String(+(+v).toFixed(6)), pt = (n, p) => `<${n}><X>${num(p[0])}</X><Y>${num(p[1])}</Y><Z>${num(p[2])}</Z></${n}>`;
  /* Camera om punten (mm) heen, in meters: R en U zijn de schermassen (rechts en omhoog). */
  function camera(min, max, R, U, fov = 60) {
    const c = [0, 1, 2].map(k => (min[k] + max[k]) / 2000), r = Math.max(0.5, Math.hypot(...[0, 1, 2].map(k => (max[k] - min[k]) / 2000)));
    const d = [U[1] * R[2] - U[2] * R[1], U[2] * R[0] - U[0] * R[2], U[0] * R[1] - U[1] * R[0]], a = r / Math.sin(fov * Math.PI / 360) * 1.05;
    return { pos: c.map((v, k) => v - d[k] * a), dir: d, up: U, fov };
  }
  /* o: { author, date (Date), file: { name, date, project }, tool, topics: [{ title, type, text, labels, guids, cam, png (Uint8Array) }] } */
  function make(o) {
    const nu = (o.date || new Date()).toISOString().replace(/\.\d+Z$/, 'Z'), who = X(o.author || 'onbekend'), files = [{ name: 'bcf.version', data: HEAD + `<Version VersionId="2.1" ${NS}><DetailedVersion>2.1</DetailedVersion></Version>\n` }], P = o.file || {};
    o.topics.forEach((t, k) => {
      const id = uuid(), vp = uuid(), G = (t.guids || []).filter(g => IFCGUID.test(g)), comp = G.map(g => `<Component IfcGuid="${g}"/>`).join('');
      const head = P.name ? `<Header><File${IFCGUID.test(P.project || '') ? ` IfcProject="${P.project}"` : ''} isExternal="true"><Filename>${X(P.name)}</Filename>${P.date ? `<Date>${P.date.toISOString().replace(/\.\d+Z$/, 'Z')}</Date>` : ''}</File></Header>` : '';
      files.push({ name: `${id}/markup.bcf`, data: HEAD + `<Markup ${NS}>${head}<Topic Guid="${id}" TopicType="${X(t.type || 'Error')}" TopicStatus="Open"><Title>${X(t.title)}</Title><Index>${k + 1}</Index>${(t.labels || []).map(l => `<Labels>${X(l)}</Labels>`).join('')}<CreationDate>${nu}</CreationDate><CreationAuthor>${who}</CreationAuthor><Description>${X(t.text)}</Description></Topic>${t.cam ? `<Viewpoints Guid="${vp}"><Viewpoint>viewpoint.bcfv</Viewpoint>${t.png ? '<Snapshot>snapshot.png</Snapshot>' : ''}</Viewpoints>` : ''}</Markup>\n` });
      if (!t.cam) return;
      // alleen de elementen van de melding zijn zichtbaar en geselecteerd; zonder elementen het hele model
      const C = t.cam, cs = G.length ? `<Selection>${comp}</Selection><Visibility DefaultVisibility="false"><Exceptions>${comp}</Exceptions></Visibility>` : '<Visibility DefaultVisibility="true"/>';
      files.push({ name: `${id}/viewpoint.bcfv`, data: HEAD + `<VisualizationInfo Guid="${vp}" ${NS}><Components>${cs}</Components><PerspectiveCamera>${pt('CameraViewPoint', C.pos)}${pt('CameraDirection', C.dir)}${pt('CameraUpVector', C.up)}<FieldOfView>${num(C.fov)}</FieldOfView></PerspectiveCamera></VisualizationInfo>\n` });
      if (t.png) files.push({ name: `${id}/snapshot.png`, data: t.png });
    });
    return files;
  }
  const api = { make, camera, uuid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IfcBcf = api;
})(typeof self !== 'undefined' ? self : globalThis);
