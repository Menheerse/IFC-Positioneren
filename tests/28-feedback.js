// src/feedback.js: tekst en maillink van een melding; het onderdeel zit in beide apps met de juiste knopplek.
const F = require('../src/feedback.js'), assert = require('assert'), { build } = require('../scripts/bouw');
const m = { app: 'App', versie: '1.2', soort: 'Fout', tekst: 'Regel één & "twee"\u0001\nmeer', gegevens: { Modellen: 'a.ifc', Leeg: '', Browser: 'X' } };
assert.strictEqual(F.onderwerp(m), '[App v1.2] Fout: Regel één & "twee"');
const t = F.mailTekst(m, 'plak'); assert(t.includes('Ctrl+V') && t.includes('Modellen: a.ifc') && !t.includes('Leeg') && !t.includes('\u0001')); assert(!F.mailTekst(m, '').includes('Ctrl+V'));
const l = F.mailLink('a@b.nl', m, 'plak'); assert(l.url.startsWith('mailto:a@b.nl?subject=') && !l.kort); const u = new URL(l.url); assert.strictEqual(u.searchParams.get('subject'), F.onderwerp(m)); assert(u.searchParams.get('body').includes('&') && u.searchParams.get('body').includes('\r\n'));
const k = F.mailLink('a@b.nl', { ...m, tekst: 'é😀 '.repeat(3000) }, 'plak'); assert(k.kort && k.url.length <= 1950, 'ingekort: ' + k.url.length); decodeURIComponent(k.url);
for (const p of ['werkbank', 'kopersopties']) { const { html } = build(p); assert(html.includes('const Feedback = (() =>') && !html.includes('__FILE:src/feedback'), p); const v = html.match(/class="ver"[^>]*>v([\d.]+)</)[1]; assert(html.includes(`versie: '${v}'`), `${p}: versie in Feedback.start is niet ${v}`); }
console.log('ok feedback');
