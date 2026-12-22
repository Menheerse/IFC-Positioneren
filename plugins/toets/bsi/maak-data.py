#!/usr/bin/env python3
"""Zet de tabellen van de buildingSMART-validatieregels om naar bsi-data.json voor de plugin.
Gebruik: python3 plugins/toets/bsi/maak-data.py <map met een kloon van github.com/buildingSMART/ifc-gherkin-rules>
De regels en tabellen zijn van buildingSMART International Ltd (MIT-licentie)."""
import ast, csv, json, os, re, subprocess, sys

rep = sys.argv[1]
res = os.path.join(rep, "features", "resources")
hier = os.path.dirname(os.path.abspath(__file__))
VER = ["IFC2X3", "IFC4", "IFC4X3"]


def rows(*p):
    with open(os.path.join(res, *p), encoding="utf-8-sig", newline="") as h:
        return list(csv.DictReader(h))


def eerste_kolom(v, naam):
    for p in ((v, naam), (naam,)):
        f = os.path.join(res, *p)
        if os.path.exists(f):
            with open(f, encoding="utf-8-sig", newline="") as h:
                return [r[0].strip() for r in csv.reader(h) if r and r[0].strip()]
    return None


class Namen(ast.NodeTransformer):
    def visit_Name(self, n):
        return ast.Constant(n.id)


def veilig(t):   # alleen gegevens, geen code uitvoeren; kale namen in de bron (zonder aanhalingstekens) worden tekst
    return ast.literal_eval(Namen().visit(ast.parse(t, mode="eval")))


def sets(v, bestand):
    if not os.path.exists(os.path.join(res, v, bestand)):
        return None
    out = {}
    for r in rows(v, bestand):
        ent = [e.split("/") for e in (ast.literal_eval(r["applicable_entities"]) if r["applicable_entities"] else [])]
        atv = r.get("applicable_type_value") or ""
        if ".PredefinedType=" in atv:
            pt = atv.split(".PredefinedType=")[1].upper()
            ent = [[e[0], pt] for e in ent]
        else:
            ent = [[e[0], e[1].upper()] if len(e) == 2 else [e[0]] for e in ent]
        props = {}
        # de sub herstelt een vergeten aanhalingsteken in de bron
        for p in (veilig(re.sub(r": (?!None\b)([A-Za-z]\w*)'?", r": '\1'", r["property_definitions"])) if r["property_definitions"] else []):
            d = p.get("data_type") or {}
            if not isinstance(d, dict):
                d = {}   # samengestelde eigenschap: het datatype wordt niet getoetst
            props[p["property_name"]] = [p["property_type"], d.get("values") or (d.get("instance") or "").strip()]
        out[r["Name"]] = [r.get("template_type") or "", ent, props]
    return out


def tabel(naam):
    t = {}
    for r in rows(naam):
        t.setdefault(r["ApplicableEntity"].strip(), []).append(r["RelatingObject"].strip())
    return t


def vervallen():
    f = [x for x in os.listdir(os.path.join(rep, "features", "rules", "IFC")) if x.startswith("IFC102")][0]
    txt = open(os.path.join(rep, "features", "rules", "IFC", f), encoding="utf-8").read()
    out = {v: {"ent": [], "attr": [], "waarde": [], "expliciet": [], "reptype": []} for v in VER}
    for blok in re.split(r"\n\s*Scenario(?: Outline)?:", txt)[1:]:
        kop = blok.split("\n")[0]
        m = re.search(r"Schema 'IFC(2X3|4\.3|4)'", blok)
        v = {"2X3": "IFC2X3", "4": "IFC4", "4.3": "IFC4X3"}[m[1]]
        ex = [[c.strip() for c in r.strip().strip("|").split("|")] for r in blok.split("Examples:")[-1].split("\n") if r.strip().startswith("|")][1:]
        if "deprecated entities" in kop: out[v]["ent"] += [e[0] for e in ex]
        elif "deprecated attributes" in kop: out[v]["attr"] += [e[:2] for e in ex]
        elif "enumerated values" in kop:
            for e in ex: out[v]["waarde"].append([e[0], e[1] if len(e) > 2 else "PredefinedType", re.findall(r"'([^']+)'", e[-1])])
        elif "explicitly instantiated" in kop: out[v]["expliciet"] += [e[0] for e in ex]
        elif "attribute values" in kop: out[v]["reptype"] += re.findall(r"is not\^ '([^']+)'", blok)
    return out


commit = subprocess.run(["git", "-C", rep, "log", "-1", "--format=%h %cs"], capture_output=True, text=True).stdout.split()
data = {
    "bron": {"regels": "github.com/buildingSMART/ifc-gherkin-rules", "commit": commit[0], "datum": commit[1]},
    "pset": {v: sets(v, "pset_definitions.csv") for v in VER},
    "qto": {v: sets(v, "qto_definitions.csv") for v in VER},
    "shapeType": {v: eerste_kolom(v, "valid_ShapeRepresentationType.csv") for v in VER},
    "shapeId": {v: eerste_kolom(v, "valid_ShapeRepresentationIdentifier.csv") for v in VER},
    "topoType": {v: eerste_kolom(v, "valid_TopologyRepresentationType.csv") for v in VER},
    "ruimte": tabel("spatial_CompositionTable.csv"),
    "trap": tabel("stair_CompositionTable.csv"),
    "declaratie": eerste_kolom("IFC4", "valid_ProjectDeclaration.csv"),
    "eenheden": [[r["Name"].lower(), r["UnitType"], float(r["ConversionFactor"]), r["SIUnitPrefix"] or "", r["SIUnitName"]] for r in rows("valid_ConversionBasedUnits.csv")],
    "vervallen": vervallen(),
}
with open(os.path.join(hier, "..", "bsi-data.json"), "w", encoding="utf-8") as h:
    json.dump(data, h, ensure_ascii=False, separators=(",", ":"))
print({k: (len(v) if v else v) for k, v in data["pset"].items()}, data["bron"], os.path.getsize(os.path.join(hier, "..", "bsi-data.json")), "bytes")
print(data["shapeId"]["IFC2X3"], {k: [len(x) for x in v.values()] for k, v in data["vervallen"].items()})
