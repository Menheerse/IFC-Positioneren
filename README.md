# IFC Positioneren

Een browserapp om IFC-modellen te laden, ten opzichte van elkaar te positioneren, te bekijken, te meten, te filteren en samen als één IFC te exporteren. Alles gebeurt lokaal in de browser: er gaan geen bestanden naar een server.

Ontwikkeld door B-IM Menheerse voor eigen gebruik. Zie [Disclaimer](#disclaimer).

## Wat kan het

- **Laden en positioneren**: meerdere IFC's (IFC2X3 en IFC4) naast een klantmodel; verplaatsen, draaien, punt op punt, uitlijnen, punaise tegen per ongeluk verschuiven.
- **Ligging bepalen**: verschuiving en draaiing t.o.v. het klantmodel uit de site-plaatsing, een nulpuntobject (bijv. HM_Nulpunt), de georeferentie (IfcMapConversion / ePSet_MapConversion) of gelijke stramienen.
- **Project opslaan/openen**: met gekoppelde projectmap (Chrome/Edge, File System Access) laadt de app de IFC's automatisch; ontbrekende bestanden opnieuw aanwijzen of uit het project halen.
- **Exporteren**: één samengevoegde IFC, of alle modellen als losse IFC's op hun nieuwe plek in één zip, met nieuw nulpunt; de oorspronkelijke bytes blijven behouden en de georeferentie schuift mee. Vastgezette 3D-boxen met naam en eigen verschuiving (bijv. per toren); exporteer per box één samengevoegd bestand en/of elk model apart, met de boxnaam vooraan in de bestandsnaam. IFC2X3 en IFC4 samen: de IFC4-modellen worden eerst omgezet naar IFC2x3 (plugin IFC4 naar IFC2x3) en daarna samengevoegd.
- **Toets ILS**: controle van een model op de BIM basis ILS (versie 2) of een eigen IDS-bestand, met selectie van de elementen die niet voldoen, een toetsrapport in Excel, een IFC met alleen de afwijkende elementen (rood/oranje) en meldingen als BCF 2.1.
- **Staat**: hoeveelhedenstaat of eigen kolommen uit de IFC, met groeperen en (sub)totalen; export naar Excel (.xlsx).
- **Bekijken**: boven, voor, zij en 3D; gevulde weergave of lijnen; doorsnede en Doorsnedebox met arcering op het snijvlak.
- **Ordenen**: boom per bouwlaag, systeem of NL-SfB › systeemafkorting; filter op IFC-type, classificatie en systeem; eigenschappen per element.
- **Kleuren**: kleuren uit de IFC, systeemkleuren (via systeemcode of System Abbreviation), eigen kleuren per element of groep, met legenda.
- **Meten en coördinaten**: afstanden, X/Y/Z in klantmodel, export en RD.
- **Omzetten** (plugin IFC4 naar IFC2x3): losse IFC4/IFC4.3-bestanden of geladen modellen omzetten naar IFC2x3, met een kort rapport per bestand.
- **Verkleinen** (plugin IFC-toets en verkleiner): bestanden (.ifc, .ifczip, .zip) of geladen modellen toetsen aan het IFC-schema (IFC2x3, IFC4, IFC4.3) en 30 normatieve regels van buildingSMART, en verkleinen zonder informatieverlies; het nieuwe bestand wordt opnieuw ingelezen en vergeleken met het origineel. Met rapport (HTML).
- **Vergelijken** (plugin Modellen vergelijken): twee versies van een model per object vergelijken (attributen, eigenschappen, positie, vorm, ...), met 3D-weergave, rapport en CSV. Herkent een verschuiving van het hele model, dus ook geschikt om een eigen export te controleren.
- **Projectbestand** (`.ifcpos`): posities, filters, kleuren en instellingen bewaren; melding als een IFC op schijf nieuwer is.

De volledige handleiding zit in de app zelf (knop **Help**).

## Gebruiken

Open `index.html` in een recente browser (Chrome, Edge, Firefox of Safari met WebGL2). Er is geen installatie of server nodig.

Via GitHub Pages (de versie voor belanghebbenden). Zet daarvoor eenmalig in de repository **Settings › Pages › Source** op **GitHub Actions**.

### Ontwikkelen en publiceren

- **Elke push** naar `main` (of een pull request) wordt alleen getest en gebouwd; de gepubliceerde versie verandert niet.
- **Publiceren** doe je zelf, op een van twee manieren:
  - **Actions › Testen en publiceren › Run workflow** (vinkje *publiceren* aan), of
  - een versie-tag pushen: `git tag v4.22 && git push origin v4.22`. De tag geeft meteen vast welke versie de belanghebbenden hebben.
- Mislukken de tests, dan wordt er niets gepubliceerd.

## Ontwikkelen

Vereist: Node.js 18 of nieuwer. Er zijn geen afhankelijkheden.

```bash
npm test                    # alle tests in tests/ en plugins/<id>/tests/
npm run test:ifc            # controle van de exports met IfcOpenShell (zie hieronder)
npm run build               # bouwt elk profiel uit profiles.json naar dist/
node scripts/build.js kern  # alleen één profiel (hier: de app zonder plugins)
```

### Controle van de exports met IfcOpenShell

`tests/ifcopenshell/` maakt met de echte exportcode bestanden van verzonnen testmodellen (positioneren, samenvoegen, uitsnede, omzetter, verkleiner en Kopersopties) en laat IfcOpenShell die onafhankelijk beoordelen: schema en WHERE-regels, aantal velden per regel, tekencodering, unieke GlobalId's, berekenbare vormen en de plek van elk object (op 1 mm). Dit draait ook bij elke push. Vereist Python 3.10 of nieuwer; de apps zelf hebben het niet nodig.

```bash
pip install -r tests/ifcopenshell/requirements.txt
npm run test:ifc
python3 tests/ifcopenshell/controle.py mijn-export.ifc   # een eigen bestand controleren, blijft op je computer
```

Bevindingen die nog niet zijn opgelost, staan in `BEKEND` bovenaan `controle.py`. Ze worden getoond, maar laten de test niet mislukken.

### Vergelijking van de IFC-toets met buildingSMART

`npm run test:bsi` haalt de officiële bronnen op (vaste versie) en vergelijkt de plugin `toets` ermee. Dit draait ook bij elke push. Vereist internet, git en Python.

- `plugins/toets/bsi/schema-vergelijken.py`: `schemas.json` tegen de EXPRESS-schema's uit [Standards-builds](https://github.com/buildingSMART/Standards-builds); elk verschil is een fout.
- `plugins/toets/bsi/testbestanden.js`: `regels.js` op de testbestanden uit [ifc-gherkin-rules](https://github.com/buildingSMART/ifc-gherkin-rules); elke uitkomst moet gelijk zijn aan de verwachte.
- `plugins/toets/bsi/maak-data.py`: maakt `bsi-data.json` opnieuw uit een nieuwere versie van ifc-gherkin-rules. Pas dan ook de commit in `haal-bronnen.sh` en de datum in de help en `rapport.js` aan. Herkomst en licentie: `plugins/toets/bsi/LICENTIE.md`.

### Kern, plugins en bouwprofielen

De app is een **kern** (IFC lezen, tonen, positioneren, exporteren) met **plugins** die zich via een vaste API aanmelden. Uit dezelfde code bouwt `npm run build` per **profiel** één zelfstandig HTML-bestand:

| Profiel | Bestand(en) in `dist/` | Plugins |
|---|---|---|
| `werkbank` | `index.html`, `test.html` | ifc2x3, toets, vergelijken |
| `ifc4-naar-ifc2x3` | `ifc4-naar-ifc2x3.html`, `ifc4-naar-ifc2x3-test.html` | ifc2x3 (losse app zonder weergave) |
| `ifc-toets` | `ifc-toets.html`, `ifc-toets-test.html` | toets (losse app zonder weergave) |
| `kopersopties` | `dist-intern/kopersopties.html`, `kopersopties-test.html` (niet op GitHub Pages; in Actions te downloaden als *intern*) | eigen app (`apps/kopersopties/`) |
| `kern` | `kern.html` (alleen op verzoek en in de tests) | geen |

Een plugin staat in `plugins/<id>/`: `plugin.json` (id, naam, versie, bestanden), `plugin.js` en eigen tests in `tests/`. Bij het bouwen komen zijn bestanden als tekst in de pagina (`<script id="plug-<id>-<naam>">`) en daarna `plugin.js`, dat `IfcPos.plugin({ id, init(api) { … }, project: { save, load } })` aanroept. In `init` krijgt de plugin de API van de app:

| API | Waarvoor |
|---|---|
| `addTab(naam, html, opts)` | Eigen tabblad achteraan in de zijbalk; geeft het paneel terug |
| `exportStep(naam, fn)` | Stap in de exportketen; nu `schema.unify` (IFC4 omzetten bij samenvoegen) |
| `models()`, `raw(ref)`, `loadModel(bytes, naam)` | Geladen modellen, hun bytes, een tijdelijk model inlezen |
| `asset(naam, plugin)` | Een bestand van de plugin (als tekst), of van een andere plugin die in `vereist` staat |
| `saveFiles(files, zipNaam)`, `saveFile(naam, blob)`, `zipMany`, `saveZip` | Opslaan (in claude.ai via de downloadvraag); `saveFile` voor één bestand dat geen IFC is |
| `setMsg`, `paint`, `choose`, `esc`, `fmtSize`, `$` | Meldingen, dialoog, hulpjes |
| `project.save()` / `project.load(data)` (in de plugin) | Eigen deel `plugins.<id>` in het `.ifcpos`-bestand; `load(null)` bij Nieuw project |

Het versienummer van een plugin staat alleen in `plugin.json` en verschijnt bij **Over deze app**.

### Eigen apps (`apps/`)

Een app met een heel eigen pagina, zoals **Kopersopties elektra**, staat in `apps/<id>/`: `app.html` (opmaak en HTML) met `/*__FILE:pad__*/` op de plek van elk scriptbestand, de scripts zelf (`app.js`, `ifc-lezer.js`), externe bibliotheken in `vendor/` en `app.json` (naam en versie). De tests staan in `apps/<id>/tests/`.

Wordt de app nog als artifact bijgewerkt, zet die versie dan zo terug in de repo:

```bash
node scripts/split-kopersopties.js kopersopties.html   # gedownloade artifact -> apps/kopersopties/
npm test && npm run build                               # controle en dist-intern/kopersopties.html
```

Bouwen zonder wijzigingen geeft byte voor byte dezelfde pagina terug.

### Opbouw

| Pad | Inhoud |
|---|---|
| `plugins/ifc2x3/` | Plugin IFC4 naar IFC2x3: `convert.js` (engine) en `ifc-schemas.json`, `plugin.js` (tabblad Omzetten en exportstap), `standalone.html` (losse app). Start pas bij gebruik in een eigen Web Worker. |
| `plugins/toets/` | Plugin IFC-toets en verkleiner: `engine.js` (rekenkern op bytes: lezen, toetsen, samenvoegen, vergelijken), `regels.js` (normatieve regels van buildingSMART) met `bsi-data.json`, `worker.js` (zip lezen, starten), `schemas.json`, `rapport.js` (rapport als HTML), `plugin.js` (tabblad Verkleinen), `standalone.html` (losse app), `voorbeeld.txt` (testmodel met ingebouwde fouten). |
| `plugins/vergelijken/` | Plugin Modellen vergelijken: `lezer.js` (leest regels pas als ze nodig zijn), `compare.js` (vergelijken), `geom.js` en `viewer.js` (3D), `rapport.js`. Gebruikt het schema en de rapportopmaak van de plugin `toets` (`vereist` in `plugin.json`). |
| `src/core.js` | IFC-kern: STEP-lezer, index, geometrie (ook CSG voor openingen), eigenschappen, classificaties, systemen, materialen, georeferentie, export. Draait in een Web Worker en ook in Node (voor de tests). |
| `src/page.html` | De app: opmaak, WebGL2-weergave, bediening, help en de plugin-API. Markeringen: `/*__CORE__*/` (kern), `/*__ZIP__*/` (zip) en `<!--__PLUGINS__-->` (plugins). |
| `src/feedback.js` | Knop Feedback, gedeeld door IFC Positioneren en Kopersopties: maakt zelf een afbeelding van het scherm, met tekenen en onleesbaar maken. In Claude komt de melding in een lijst bij de app (`db` en `assets`), elders gaat hij per e-mail. |
| `src/zip.js` | Zip met meerdere bestanden, gedeeld door de app en de losse apps. |
| `apps/kopersopties/` | App Kopersopties elektra: `app.html`, `app.js`, `ifc-lezer.js` (IFC-lezer, draait als worker en in de hoofdthread; het bestand wordt geïndexeerd met `IFC.scan` uit de kern, die er vóór staat), `vendor/` (pdf.js, pdf-lib), `app.json` (versie). |
| `scripts/split-kopersopties.js` | Zet een gedownloade Kopersopties-pagina om naar `apps/kopersopties/`. |
| `profiles.json` | De bouwprofielen: welke pagina, welke plugins, welke bestanden in `dist/`. |
| `scripts/bouw.js`, `scripts/build.js` | Bouwen per profiel; `build.js` schrijft naar `dist/`. |
| `scripts/test.js` | Draait alle bestanden in `tests/`, `plugins/<id>/tests/` en `apps/<id>/tests/` (bestanden die met `_` beginnen zijn hulpjes). |
| `tests/ifcopenshell/` | Onafhankelijke controle van de exports met IfcOpenShell (Python). |
| `scripts/split-from-artifact.js` | Haalt `src/core.js` en `src/page.html` terug uit een gebouwde `index.html` of `test.html`. |
| `tests/` | Tests op het ingebouwde voorbeeldmodel: positioneren en samenvoegen, geometrie, opsplitsen, uitsnede, classificatie, systemen, georeferentie en meer. |

### Uitgangspunten

- Eén zelfstandig HTML-bestand per profiel, zonder externe bibliotheken. Alleen het lettertype IBM Plex komt van Google Fonts; zonder internet valt de app terug op het systeemlettertype.
- Snelheid eerst: zware analyses draaien eenmalig in de worker; grote modellen (> 500 MB) worden alleen binnen de Doorsnedebox gevuld opgebouwd.
- Export wijzigt alleen plaatsingen (en de georeferentie); de rest van het bestand blijft byte voor byte gelijk.
- Teksten in de app in het Nederlands.

## Disclaimer

IFC Positioneren is door B-IM Menheerse ontwikkeld voor eigen gebruik. De app wordt aangeboden zoals hij is, zonder garantie. Controleer exports altijd in je eigen BIM-software voordat je ze gebruikt.

Alle rechten voorbehouden, tenzij in een LICENSE-bestand anders is aangegeven.

## Testen en live zetten

Er zijn twee versies van de app:

- **Test** (`dist/test.html`, artifact *TEST · IFC Positioneren*): elke wijziging komt eerst hier, met een oranje TEST-label.
- **Live** (`dist/index.html`, artifact *IFC Positioneren* en GitHub Pages): alleen bijgewerkt na akkoord. De branch `live` wijst altijd naar de code van de live-versie; `main` is de testversie.
