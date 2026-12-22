# Herkomst en licentie van de data

- `schemas/schemas.json`
  - IFC4 en IFC2X3: uitgelezen met `tools/parse_express.py` uit de officiële EXPRESS-bestanden `IFC4_ADD2_TC1.exp` en `IFC2X3_TC1.exp` (map `reference_schemas` van buildingSMART/IFC4.x-development).
  - IFC4X3: uitgelezen met `tools/parse_ios_schema.py` uit de schematabel van IfcOpenShell (`Ifc4x3_add2-schema.cpp`), alleen als data gelezen. Vergeleken met IFC4 EXPRESS: 0 verschillen, inclusief inverse attributen.
- `schemas/rules_data.json`: gemaakt met `tools/build_rules_data.py` uit de tabellen in `features/resources` van [buildingSMART/ifc-gherkin-rules](https://github.com/buildingSMART/ifc-gherkin-rules) (MIT, zie `../../plugins/toets/bsi/LICENTIE.md`) en de WHERE-regels uit dezelfde EXPRESS-bestanden.
- De regelcodes (IFC101, GEM111, enz.) komen uit ifc-gherkin-rules; de uitvoering is eigen code.
- `app/ids.js` is eigen code volgens de IDS 1.0-standaard. De officiële IDS-testcases (buildingSMART/IDS) en de infographic BIM basis ILS van DigiGO zijn **niet** opgenomen: die vallen (volgens een niet-nagekeken inschatting) onder CC BY-ND. De ILS-toets volgt alleen de regelnummers en de indeling.
- `test/sample_ifc4.ifc` en `test/sample_ifc43.ifc` zijn zelf gemaakte voorbeeldmodellen zonder project- of bedrijfsnamen.
