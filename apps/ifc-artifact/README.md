# Losse app "IFC4 naar IFC2x3" (artifact)

Broncode van de losse artifact **IFC4 naar IFC2x3**, versie 1.6.1 (3 december 2026).
De app staat (privé) in Claude: https://claude.ai/artifact/YaePHSPCfUSmtCMnEpnnpA

Deze map is een archief van die artifact: tot 22 december 2026 stond de code alleen in de chat waarin hij is gemaakt.
Hij hoort niet bij de bouw van IFC Positioneren (`npm run build` / `npm test` raken deze map niet).

## Wat de app doet

Vier tabbladen, alles in de browser (Web Worker), geen upload:

1. **Converteren** — IFC4 ADD2 TC1 en IFC4.3 ADD2 → IFC2x3 TC1, met rapport (zip met .ifc en .md). Engine 1.1.0 (`app/engine.js`).
   Let op: de plugin in de repo (`plugins/ifc2x3/convert.js`, 1.3.0) is nieuwer. Gebruik die voor omzetten.
2. **buildingSMART-toets** — syntaxis, schema, WHERE-regels, normatieve regels en praktijkregels (codes uit ifc-gherkin-rules) en eigen IDS-bestanden (IDS 1.0).
3. **BIM basis ILS** — aparte toets op BIM basis ILS versie 2 (regels 3.1–3.8 en 4.1–4.8), met herstel-advies.
4. **Vergelijken** — twee modellen vergelijken op GlobalId (optioneel Tag): klasse, attributen, type, bouwlaag, classificatie, materiaal, eigenschappen, positie (per as X/Y/Z en draaiing aan of uit, tolerantie in mm) en geometrie. Met 3D-weergave (WebGL2, eigen tessellatie), filters, HTML-rapport met afbeelding en CSV.

## Bestanden

| Map | Inhoud |
|---|---|
| `app/engine.js` | STEP lezen/schrijven, schema, conversie IFC4/4.3 → IFC2x3 |
| `app/checker.js` | Model-index en buildingSMART-toets |
| `app/ids.js` | IDS 1.0 lezen en toetsen |
| `app/ils.js` | BIM basis ILS-toets |
| `app/geom.js` | Tessellatie van IFC-geometrie voor 3D |
| `app/compare.js` | Modelvergelijking en 3D-net |
| `app/viewer.js` | WebGL2-viewer voor de vergelijking |
| `app/template.html` | Pagina, opmaak, worker en alle UI; `APP.version` en versiegeschiedenis staan hier |
| `schemas/` | `schemas.json` (IFC2X3, IFC4, IFC4X3) en `rules_data.json` (tabellen voor de toets) |
| `tools/` | `build.py` (bouwt `app/index.html`), scripts die de schema- en regeldata maken, `check2x3.py` (onafhankelijke controle IFC2x3) |
| `test/` | Node-tests en twee eigen voorbeeldmodellen (`sample_ifc4.ifc`, `sample_ifc43.ifc`) |

## Bouwen en testen

```sh
cd apps/ifc-artifact
python3 tools/build.py                       # maakt app/index.html (niet in git)
node test/run.js test/sample_ifc4.ifc /tmp/uit.ifc      # omzetten
node test/check.js test/sample_ifc4.ifc                 # buildingSMART-toets
node test/ils.js test/sample_ifc4.ifc                   # ILS-toets
node test/compare.js oud.ifc nieuw.ifc                  # vergelijken
node test/cdp.js "#vergelijken" '[{"wait":800},{"shot":"x"}]'   # browser (headless Chrome)
```

`test/ids_tests.js` verwacht de officiële IDS-testcases in `../IDS/` (buildingSMART/IDS, niet meegeleverd).
De buildingSMART-voorbeeldmodellen (Sample-Test-Files) zijn ook niet meegeleverd.

Bijwerken van de artifact: `app/index.html` bouwen en publiceren naar de artifact (slug `ffbde1b7-0e1a-4231-ada8-ea44d9315e5b`).
Hoog daarbij `APP.version` op en zet een regel in `VLOG` in `app/template.html`.

## Bekende beperkingen

- 3D: sparingen worden niet uit wanden en vloeren gesneden, vrije vormen (NURBS) worden niet getekend, heel grote modellen worden ingekort.
- IFC4 tegenover IFC2x3 vergelijken geeft schijnverschillen in klasse en geometrie; de app waarschuwt daarvoor.
- De pagina laadt lettertypen van Google (past niet bij de keuze van IFC Positioneren om geen verbindingen naar buiten te maken).
- Versiegeschiedenis 1.0.0–1.2.0 is achteraf ingevuld en nog niet bevestigd.

Herkomst van de data: zie `HERKOMST.md`.
