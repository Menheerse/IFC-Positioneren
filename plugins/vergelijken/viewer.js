/* 3D-weergave van een modelvergelijking (WebGL2, zonder externe bibliotheken). */
window.IfcViewer = function (host, mesh, cb) {
 cb = cb || {};
 const cv = document.createElement('canvas');
 cv.className = 'v3c'; cv.tabIndex = 0; cv.setAttribute('aria-label', '3D-weergave van de vergelijking. Slepen om te draaien, rechts slepen of Shift om te schuiven, scrollen om te zoomen, klikken om een object te kiezen.');
 host.appendChild(cv);
 const gl = cv.getContext('webgl2', { antialias: true, preserveDrawingBuffer: false, alpha: true });
 if (!gl) { cv.remove(); return null; }
 const objs = mesh.objs, N = objs.length, TW = 2048, TH = Math.max(1, Math.ceil(N / TW));
 function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
 function prog(vs, fs) { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.bindAttribLocation(p, 1, 'id'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
 const VS = `#version 300 es
 in vec3 p; in uint id; uniform mat4 mvp; uniform sampler2D col; flat out vec4 vc; flat out uint vid; out vec3 wp;
 void main(){ vc = texelFetch(col, ivec2(int(id % ${TW}u), int(id / ${TW}u)), 0); vid = id; wp = p; gl_Position = mvp * vec4(p, 1.0); }`;
 const FS = `#version 300 es
 precision highp float; flat in vec4 vc; in vec3 wp; uniform float clipZ; uniform int pass; uniform vec3 eye; out vec4 o;
 void main(){
  if (wp.z > clipZ || vc.a < 0.004) discard;
  if (pass == 0 && vc.a < 0.995) discard; if (pass == 1 && vc.a >= 0.995) discard;
  vec3 n = normalize(cross(dFdx(wp), dFdy(wp))); vec3 v = normalize(eye - wp); if (dot(n, v) < 0.0) n = -n;
  float l = 0.36 + 0.46 * max(dot(n, normalize(vec3(0.45, 0.25, 0.85))), 0.0) + 0.12 * max(dot(n, normalize(vec3(-0.6, -0.7, 0.2))), 0.0) + 0.14 * max(dot(n, v), 0.0);
  o = vec4(vc.rgb * l, vc.a);
 }`;
 const FSP = `#version 300 es
 precision highp float; flat in vec4 vc; flat in uint vid; in vec3 wp; uniform float clipZ; out vec4 o;
 void main(){ if (wp.z > clipZ || vc.a < 0.2) discard; uint k = vid + 1u; o = vec4(float(k & 255u), float((k >> 8) & 255u), float((k >> 16) & 255u), 255.0) / 255.0; }`;
 const P = prog(VS, FS), PP = prog(VS, FSP);
 const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
 const bp = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bp); gl.bufferData(gl.ARRAY_BUFFER, mesh.pos, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
 const bi = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bi); gl.bufferData(gl.ARRAY_BUFFER, mesh.oid, gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 0, 0);
 const NV = mesh.oid.length;
 const tex = gl.createTexture(), cols = new Uint8Array(TW * TH * 4);
 gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
 gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, TW, TH, 0, gl.RGBA, gl.UNSIGNED_BYTE, cols);

 /* ---- kleuren en zichtbaarheid */
 const COL = { same: [196, 202, 208], changed: [229, 112, 42], added: [38, 160, 96], removed: [214, 64, 64], old: [214, 64, 64], sel: [40, 120, 220] };
 const st = { same: 'normal', changed: true, added: true, removed: true, old: true, spaces: false, match: null, sel: -1 };
 const isSpace = objs.map(o => /^IfcSpace$|^IfcOpeningElement$|^IfcSpatialZone$|^IfcVirtualElement$|^IfcAnnotation$/.test(o.cls));
 function colorOf(i) {
  const o = objs[i]; let s = o.s, a = 1, c;
  const selItem = st.sel >= 0 ? objs[st.sel].item : -2;
  if (i === st.sel) return COL.sel.concat(isSpace[i] ? 0.5 : 1);
  if (s === 'old') { if (o.item >= 0 && o.item === selItem) return COL.old.concat(0.35); if (!st.old || !st.changed || (st.match && !st.match(o.item))) return [0, 0, 0, 0]; return COL.old.concat(0.22); }
  if (s !== 'same' && (!st[s] || (st.match && !st.match(o.item)))) s = s === 'removed' ? null : 'same';
  if (!s) return [0, 0, 0, 0];
  c = COL[s];
  if (s === 'same') a = st.same === 'normal' ? 1 : st.same === 'ghost' ? 0.1 : 0;
  if (isSpace[i]) { if (!st.spaces) return [0, 0, 0, 0]; a = s === 'same' ? Math.min(a, 0.12) : 0.35; }
  return c.concat(a);
 }
 function recolor() { for (let i = 0; i < N; i++) { const c = colorOf(i); cols[i * 4] = c[0]; cols[i * 4 + 1] = c[1]; cols[i * 4 + 2] = c[2]; cols[i * 4 + 3] = Math.round(c[3] * 255); } gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, TH, gl.RGBA, gl.UNSIGNED_BYTE, cols); dirty(); }

 /* ---- camera */
 // beeldvullend kader: losse objecten ver van de rest (bv. een georeferentiemarker) tellen niet mee
 let bbAll = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
 const ctr = objs.map(o => [(o.bb[0] + o.bb[3]) / 2, (o.bb[1] + o.bb[4]) / 2, (o.bb[2] + o.bb[5]) / 2]);
 const cand = objs.map((o, i) => i).filter(i => !isSpace[i]); const use = cand.length ? cand : objs.map((o, i) => i);
 const medv = k => { const v = use.map(i => ctr[i][k]).sort((a, b) => a - b); return v[v.length >> 1]; }, mc = [medv(0), medv(1), medv(2)];
 const dist = use.map(i => Math.hypot(ctr[i][0] - mc[0], ctr[i][1] - mc[1], ctr[i][2] - mc[2])), md = dist.slice().sort((a, b) => a - b)[dist.length >> 1] || 0;
 const lim = Math.max(4 * md, 5);
 use.forEach((i, n) => { if (dist[n] > lim) return; const o = objs[i]; for (let k = 0; k < 3; k++) { bbAll[k] = Math.min(bbAll[k], o.bb[k]); bbAll[k + 3] = Math.max(bbAll[k + 3], o.bb[k + 3]); } });
 if (!isFinite(bbAll[0])) bbAll = [-1, -1, -1, 1, 1, 1];
 const cam = { t: [0, 0, 0], d: 10, yaw: -Math.PI * 0.62, pitch: 0.55, fov: 0.8 };
 let clipZ = 1e9;
 function fit(bb, keepAngle) { const c = [(bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2], r = Math.max(0.5, Math.hypot(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) / 2); cam.t = c; cam.d = r / Math.sin(cam.fov / 2) * 1.05; if (!keepAngle) { cam.yaw = -Math.PI * 0.62; cam.pitch = 0.55; } dirty(); }
 function eye() { const cp = Math.cos(cam.pitch); return [cam.t[0] + cam.d * cp * Math.cos(cam.yaw), cam.t[1] + cam.d * cp * Math.sin(cam.yaw), cam.t[2] + cam.d * Math.sin(cam.pitch)]; }
 function look(e, t, u) { let z = [e[0] - t[0], e[1] - t[1], e[2] - t[2]]; let l = Math.hypot(...z); z = z.map(v => v / l); let x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]]; l = Math.hypot(...x) || 1; x = x.map(v => v / l); const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]; return { m: [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1], x, y, z }; }
 function persp(f, a, n, fa) { const t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]; }
 function mm(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
 let V = null;
 function matrices() { const e = eye(), L = look(e, cam.t, [0, 0, 1]); const sz = Math.hypot(bbAll[3] - bbAll[0], bbAll[4] - bbAll[1], bbAll[5] - bbAll[2]); const near = Math.max(cam.d / 400, 0.01), far = cam.d + sz * 2 + 10; return { e, L, mvp: mm(persp(cam.fov, cv.width / cv.height, near, far), L.m) }; }

 /* ---- tekenen */
 let raf = 0, alive = true;
 function dirty() { if (!raf && alive) raf = requestAnimationFrame(draw); }
 function size() { const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
 function draw() {
  raf = 0; if (!alive) return; size(); V = matrices();
  gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(P); gl.bindVertexArray(vao); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniformMatrix4fv(gl.getUniformLocation(P, 'mvp'), false, V.mvp); gl.uniform1i(gl.getUniformLocation(P, 'col'), 0); gl.uniform1f(gl.getUniformLocation(P, 'clipZ'), clipZ); gl.uniform3fv(gl.getUniformLocation(P, 'eye'), V.e);
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
  gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1i(gl.getUniformLocation(P, 'pass'), 0); gl.drawArrays(gl.TRIANGLES, 0, NV);
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1i(gl.getUniformLocation(P, 'pass'), 1); gl.drawArrays(gl.TRIANGLES, 0, NV);
  gl.depthMask(true); gl.disable(gl.BLEND);
 }
 let fbo = null, rbC = null, rbD = null, fw = 0, fh = 0;
 function pick(cx, cy) {
  size(); V = matrices();
  if (!fbo || fw !== cv.width || fh !== cv.height) { fw = cv.width; fh = cv.height; fbo = fbo || gl.createFramebuffer(); rbC = rbC || gl.createRenderbuffer(); rbD = rbD || gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rbC); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, fw, fh); gl.bindRenderbuffer(gl.RENDERBUFFER, rbD); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, fw, fh); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rbC); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbD); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, fw, fh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(PP); gl.bindVertexArray(vao); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniformMatrix4fv(gl.getUniformLocation(PP, 'mvp'), false, V.mvp); gl.uniform1i(gl.getUniformLocation(PP, 'col'), 0); gl.uniform1f(gl.getUniformLocation(PP, 'clipZ'), clipZ);
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, NV);
  const r = cv.getBoundingClientRect(), px = new Uint8Array(4), x = Math.round((cx - r.left) / r.width * fw), y = Math.round((1 - (cy - r.top) / r.height) * fh);
  gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  dirty(); const k = px[0] + px[1] * 256 + px[2] * 65536; return k ? k - 1 : -1;
 }

 /* ---- bediening */
 const ptrs = new Map(); let drag = null, moved = 0, lastTap = 0;
 function pan(dx, dy) { const s = 2 * cam.d * Math.tan(cam.fov / 2) / cv.clientHeight, L = V ? V.L : look(eye(), cam.t, [0, 0, 1]); for (let k = 0; k < 3; k++) cam.t[k] += (-dx * L.x[k] + dy * L.y[k]) * s; }
 cv.addEventListener('contextmenu', e => e.preventDefault());
 cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; drag = { btn: e.button, shift: e.shiftKey || e.ctrlKey || e.metaKey }; });
 cv.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
  if (ptrs.size === 2) {
   const [a, b] = [...ptrs.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y); p.x = e.clientX; p.y = e.clientY; const [a2, b2] = [...ptrs.values()], d1 = Math.hypot(a2.x - b2.x, a2.y - b2.y);
   if (d0 > 0 && d1 > 0) cam.d *= d0 / d1; pan(dx / 2, dy / 2); dirty(); return;
  }
  p.x = e.clientX; p.y = e.clientY;
  if (drag && (drag.btn === 2 || drag.btn === 1 || drag.shift)) pan(dx, dy);
  else { cam.yaw -= dx * 0.008; cam.pitch = Math.max(-1.55, Math.min(1.55, cam.pitch + dy * 0.008)); }
  dirty();
 });
 function up(e) {
  const had = ptrs.delete(e.pointerId);
  if (had && moved < 6 && ptrs.size === 0 && e.type === 'pointerup') {
   const now = Date.now(), k = pick(e.clientX, e.clientY);
   if (now - lastTap < 350 && k >= 0) { const o = objs[k]; fit(o.bb, true); } else select(k, true);
   lastTap = now;
  }
  if (!ptrs.size) drag = null;
 }
 cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
 cv.addEventListener('wheel', e => { e.preventDefault(); cam.d *= Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * (e.deltaMode ? 0.05 : 0.0015)))); cam.d = Math.max(0.05, cam.d); dirty(); }, { passive: false });
 cv.addEventListener('keydown', e => {
  const k = e.key, s = 0.06;
  if (k === 'ArrowLeft') cam.yaw += s; else if (k === 'ArrowRight') cam.yaw -= s; else if (k === 'ArrowUp') cam.pitch = Math.min(1.55, cam.pitch + s); else if (k === 'ArrowDown') cam.pitch = Math.max(-1.55, cam.pitch - s);
  else if (k === '+' || k === '=') cam.d *= 0.85; else if (k === '-') cam.d /= 0.85; else if (k === 'f' || k === 'F') fit(st.sel >= 0 ? objs[st.sel].bb : bbAll, true); else if (k === 'Escape') select(-1, true); else return;
  e.preventDefault(); dirty();
 });
 const ro = new ResizeObserver(() => dirty()); ro.observe(cv);

 function select(k, fromView) { st.sel = k; recolor(); if (cb.onSelect) cb.onSelect(k >= 0 ? objs[k] : null, k, fromView); }
 fit(bbAll); recolor();
 return {
  objs, bb: bbAll,
  set(o) { Object.assign(st, o); recolor(); },
  select(k) { select(k, false); },
  selectItem(item) { const k = objs.findIndex(o => o.item === item && o.s !== 'old'); const kk = k >= 0 ? k : objs.findIndex(o => o.item === item); if (kk >= 0) { select(kk, false); fit(objs[kk].bb, true); cam.d = Math.max(cam.d * 2.5, 4); dirty(); } return kk >= 0; },
  fit() { fit(st.sel >= 0 ? objs[st.sel].bb : bbAll, true); },
  home() { st.sel >= 0 && select(-1, false); fit(bbAll); },
  view(v) { if (v === 'top') { cam.yaw = -Math.PI / 2; cam.pitch = 1.5699; } else if (v === 'front') { cam.yaw = -Math.PI / 2; cam.pitch = 0.02; } else { cam.yaw = -Math.PI * 0.62; cam.pitch = 0.55; } dirty(); },
  clip(z) { clipZ = z; dirty(); },
  snapshot() { draw(); return cv.toDataURL('image/png'); },
  destroy() { alive = false; ro.disconnect(); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); cv.remove(); }
 };
};
