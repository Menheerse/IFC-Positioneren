# IFC Positioneren

Een browserapp om IFC-modellen te laden, ten opzichte van elkaar te positioneren, te bekijken, te meten, te filteren en samen als één IFC te exporteren. Alles gebeurt lokaal in de browser: er gaan geen bestanden naar een server.

Ontwikkeld door B-IM Menheerse voor eigen gebruik. Zie [Disclaimer](#disclaimer).

## Wat kan het

- **Laden en positioneren**: meerdere IFC's (IFC2X3 en IFC4) naast een klantmodel; verplaatsen, draaien, punt op punt, uitlijnen, punaise tegen per ongeluk verschuiven.
- **Ligging bepalen**: verschuiving en draaiing t.o.v. het klantmodel uit de site-plaatsing, een nulpuntobject (bijv. HM_Nulpunt), de georeferentie (IfcMapConversion / ePSet_MapConversion) of gelijke stramienen.
- **Project opslaan/openen**: met gekoppelde projectmap (Chrome/Edge, File System Access) laadt de app de IFC's automatisch; ontbrekende bestanden opnieuw aanwijzen of uit het project halen.
- **Exporteren**: één samengevoegde IFC, of alle modellen als losse IFC's op hun nieuwe plek in één zip, met nieuw nulpunt; de oorspronkelijke bytes blijven behouden en de georeferentie schuift mee. Vastgezette 3D-boxen met naam en eigen verschuiving (bijv. per toren); exporteer per box één samengevoegd bestand en/of elk model apart, met de boxnaam vooraan in de bestandsnaam. IFC2X3 en IFC4 samen: de IFC4-modellen worden eerst omgezet naar IFC2x3 (engine uit de app IFC4 naar IFC2x3) en daarna samengevoegd.
- **Toets ILS**: controle van een model op de BIM basis ILS (versie 2) of de ILS De Nijs bouw en ontwikkeling (fase VO/DO/TO/UO) of een eigen IDS-bestand, met selectie van de elementen die niet voldoen, een toetsrapport in Excel en een IFC met alleen de afwijkende elementen (rood/oranje).
- **Staat**: hoeveelhedenstaat of eigen kolommen uit de IFC, met groeperen en (sub)totalen; export naar Excel (.xlsx).
- **Solibri**: standaard uittrekstaten (B-IM) en import van Solibri-ITO's (`.ito`) en -classificaties (`.classification`); classificaties worden per model toegepast met de Solibri-regels (`src/solibri-std.json` bevat de standaardset).
- **Bekijken**: boven, voor, zij en 3D; gevulde weergave of lijnen; doorsnede en Doorsnedebox met arcering op het snijvlak.
- **Ordenen**: boom per bouwlaag, systeem of NL-SfB › systeemafkorting; filter op IFC-type, classificatie en systeem; eigenschappen per element.
- **Kleuren**: kleuren uit de IFC, systeemkleuren (via systeemcode of System Abbreviation), eigen kleuren per element of groep, met legenda.
- **Meten en coördinaten**: afstanden, X/Y/Z in klantmodel, export en RD.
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
npm test         # alle tests in tests/
npm run build    # bouwt dist/index.html (één zelfstandig bestand)
```

### Opbouw

| Pad | Inhoud |
|---|---|
| `src/convert.js`, `src/ifc-schemas.json` | Omzetter IFC4/IFC4.3 → IFC2x3 met de schemadata; wordt pas bij het exporteren in een eigen Web Worker gestart. |
| `src/core.js` | IFC-kern: STEP-lezer, index, geometrie (ook CSG voor openingen), eigenschappen, classificaties, systemen, materialen, georeferentie, export. Draait in een Web Worker en ook in Node (voor de tests). |
| `src/page.html` | De app: opmaak, WebGL2-weergave, bediening, help. Bevat de markering `/*__CORE__*/` waar `core.js` bij het bouwen wordt ingevoegd. |
| `scripts/build.js` | Voegt `core.js` in `page.html` en schrijft `dist/index.html`. |
| `scripts/test.js` | Draait alle bestanden in `tests/`. |
| `scripts/split-from-artifact.js` | Haalt `src/core.js` en `src/page.html` terug uit een gebouwde `index.html`. |
| `tests/` | Tests op het ingebouwde voorbeeldmodel: positioneren en samenvoegen, geometrie, opsplitsen, uitsnede, classificatie, systemen, georeferentie en meer. |

### Uitgangspunten

- Eén zelfstandig HTML-bestand, zonder externe bibliotheken of netwerkverkeer.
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
